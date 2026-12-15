"""Comparer des variantes logistiques par validation croisée sur l'entraînement seul."""
import argparse
import hashlib
import json
from pathlib import Path
import platform

import numpy as np
import pandas as pd
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer

from src.segments import TENURE_BINS, TENURE_LABELS
from src.train import (DATA_PATH, RANDOM_STATE, RESULTS_DIR, TEST_SIZE, build_preprocessor,
                       clean_data, load_data, split_features_target)

# Une modification à la fois, puis les variables dérivées et la calibration ensemble.
VARIANTS = {
    "median": {},
    "zero_at_start": {"features": "zero_at_start"},
    "new_customer": {"features": "new_customer"},
    "enriched": {"features": "enriched"},
    "unweighted": {"balanced": False},
    "enriched_unweighted": {"features": "enriched", "balanced": False},
    "calibrated": {"calibrate": True},
    "enriched_calibrated": {"features": "enriched", "calibrate": True},
}
SERVICE_FLAGS = ["PhoneService", "MultipleLines", "OnlineSecurity", "OnlineBackup",
                 "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies"]


def derive_features(X, features="median"):
    """Calculer uniquement des caractéristiques disponibles sur la ligne courante."""
    if {"customerID", "Churn"}.intersection(X.columns):
        raise ValueError("Retirer l'identifiant et la cible avant les transformations.")
    if features not in {"median", "zero_at_start", "new_customer", "enriched"}:
        raise ValueError("Variante de préparation inconnue.")
    frame = X.copy()
    tenure = frame["tenure"]
    if features == "zero_at_start":
        # Hypothèse à vérifier auprès de la facturation. Ne jamais écraser un montant connu.
        frame.loc[tenure.eq(0) & frame.TotalCharges.isna(), "TotalCharges"] = 0.0
    if features in {"new_customer", "enriched"}:
        frame["is_new_customer"] = tenure.eq(0).astype(float).where(tenure.notna())
    if features == "enriched":
        # Les valeurs indéfinies restent manquantes jusqu'à l'imputation dans chaque pli.
        frame["average_monthly_spend"] = frame.TotalCharges / tenure.where(tenure > 0)
        frame["tenure_group"] = pd.cut(tenure, TENURE_BINS, labels=TENURE_LABELS).astype(object)
        flags = frame[SERVICE_FLAGS]
        internet = frame.InternetService
        count = flags.eq("Yes").sum(axis=1) + internet.isin(["DSL", "Fiber optic"]).astype(int)
        complete = flags.notna().all(axis=1) & internet.isin(["DSL", "Fiber optic", "No"])
        frame["number_of_services"] = count.astype(float).where(complete)
        frame["has_support"] = frame.TechSupport.map(
            {"Yes": 1.0, "No": 0.0, "No internet service": 0.0}
        ).astype(float)
        frame["automatic_payment"] = frame.PaymentMethod.map({
            "Bank transfer (automatic)": 1.0, "Credit card (automatic)": 1.0,
            "Mailed check": 0.0, "Electronic check": 0.0,
        }).astype(float)
    return frame


def candidate(X, features="median", balanced=True, calibrate=False):
    """Fixer C à 1 pour isoler les effets, sans reprendre la recherche sur tout le train."""
    schema = derive_features(X.iloc[:0], features)
    pipeline = Pipeline([
        ("derive", FunctionTransformer(derive_features, kw_args={"features": features})),
        ("prep", build_preprocessor(schema)),
        ("model", LogisticRegression(C=1.0, max_iter=2000, random_state=RANDOM_STATE,
                                     class_weight="balanced" if balanced else None)),
    ])
    if not calibrate:
        return pipeline
    # Le calibrateur voit des scores internes hors pli. Il ne voit jamais le pli externe.
    inner = StratifiedKFold(n_splits=3, shuffle=True, random_state=RANDOM_STATE)
    return CalibratedClassifierCV(pipeline, method="sigmoid", cv=inner, ensemble=False)


def reliability(y, scores):
    """Inclure les scores de 1 dans la dernière tranche et documenter les effectifs."""
    bins = np.minimum((scores * 10).astype(int), 9)
    rows = []
    for i in np.unique(bins):
        mask = bins == i
        rows.append({"lower": i / 10, "upper": (i + 1) / 10, "clients": int(mask.sum()),
                     "mean_score": scores[mask].mean(), "observed_rate": y[mask].mean()})
    return rows


def compare(X_train, y_train, variants=None):
    """Chaque client reçoit exactement une prédiction hors pli par variante."""
    folds = StratifiedKFold(n_splits=5, shuffle=True, random_state=RANDOM_STATE)
    splits = list(folds.split(X_train, y_train))
    metrics, curves = [], []
    y = np.asarray(y_train)
    for name, options in (VARIANTS if variants is None else variants).items():
        model = candidate(X_train, **options)
        scores = cross_val_predict(model, X_train, y, cv=splits, method="predict_proba")[:, 1]
        alerts = scores >= 0.5
        hits = int(y[alerts].sum())
        # À budget fixe, retenir le cinquième le mieux classé de chaque pli externe.
        selected = np.concatenate([
            valid[np.argsort(-scores[valid], kind="stable")[:len(valid) // 5]]
            for _, valid in splits
        ])
        metrics.append({
            "variant": name, "clients": len(y), "observed_rate": y.mean(),
            "top_contacts": len(selected), "top_departures": int(y[selected].sum()),
            "alerts_at_05": int(alerts.sum()), "recall_at_05": hits / y.sum(),
            "mean_score": scores.mean(), "brier": brier_score_loss(y, scores),
            "roc_auc": roc_auc_score(y, scores), "average_precision": average_precision_score(y, scores),
        })
        curves.extend({"variant": name, **row} for row in reliability(y, scores))
    return pd.DataFrame(metrics), pd.DataFrame(curves)


def plot_calibration(curves, destination):
    from matplotlib.figure import Figure

    fig = Figure(figsize=(8, 6), layout="constrained")
    ax = fig.subplots()
    ax.plot([0, 1], [0, 1], "--", color="#64748b", label="Calibration idéale")
    for variant, label, color, marker in [
        ("median", "Référence pondérée", "#c44713", "s"),
        ("enriched_unweighted", "Variables ajoutées sans pondération", "#006da8", "o"),
        ("enriched_calibrated", "Variables ajoutées et calibration", "#00714f", "^"),
    ]:
        rows = curves[curves.variant == variant]
        # Une seule personne dans la dernière tranche peut créer une chute trompeuse.
        # Conserver tous les effectifs dans le CSV et signaler la règle sur le graphique.
        rates = rows.observed_rate.where(rows.clients >= 20)
        ax.plot(rows.mean_score, rates, marker=marker, label=label, color=color)
    ax.set(xlim=(0, 1), ylim=(0, 1), xlabel="Score moyen par tranche",
           ylabel="Proportion de départs observés", title="Calibration sur les cinq plis de validation")
    ax.grid(alpha=.2)
    ax.legend(loc="upper left")
    fig.supxlabel("Tranches de 0,10 avec au moins 20 clients. Toutes les tranches figurent dans le CSV.",
                  fontsize=9, color="#475569")
    fig.savefig(destination, dpi=130)


def training_data(path):
    frame = clean_data(load_data(path))
    if "customerID" not in frame or frame.customerID.isna().any() or frame.customerID.duplicated().any():
        raise ValueError("Un identifiant unique est requis par client avant la séparation.")
    X, y = split_features_target(frame)
    X_train, _, y_train, _ = train_test_split(
        X, y, stratify=y, test_size=TEST_SIZE, random_state=RANDOM_STATE
    )
    return X_train, y_train


def run(path=DATA_PATH, output=RESULTS_DIR / "experiments"):
    X_train, y_train = training_data(path)
    metrics, curves = compare(X_train, y_train)
    output.mkdir(parents=True, exist_ok=True)
    metrics.to_csv(output / "validation.csv", index=False, float_format="%.8f")
    curves.to_csv(output / "calibration.csv", index=False, float_format="%.8f")
    plot_calibration(curves, output / "calibration.png")
    manifest = {
        "dataset_sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "train_rows": len(X_train), "test_size_reserved": TEST_SIZE,
        "missing_totals_train": int(X_train.TotalCharges.isna().sum()),
        "random_state": RANDOM_STATE, "outer_folds": 5, "inner_calibration_folds": 3,
        "C": 1.0, "calibration": "sigmoid", "variants": VARIANTS,
        "versions": {"python": platform.python_version(), "numpy": np.__version__,
                     "pandas": pd.__version__, "scikit-learn": sklearn.__version__},
    }
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=DATA_PATH)
    parser.add_argument("--output", type=Path, default=RESULTS_DIR / "experiments")
    args = parser.parse_args()
    print(run(args.data, args.output).to_string(index=False))
