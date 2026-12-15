"""Décrire les erreurs historiques, sans entraîner ni sélectionner un modèle."""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

from src.train import RESULTS_DIR

# L'export historique du dashboard suit l'ordre d'entraînement, pas celui de metrics.csv.
LEGACY_ORDER = ("Régression logistique", "Arbre de décision", "Random Forest")
TENURE_BINS = [-1, 6, 12, 24, 48, np.inf]
TENURE_LABELS = ["0-6", "7-12", "13-24", "25-48", "49+"]


def ratio(a, b):
    """Un taux sans dénominateur reste vide dans le CSV."""
    return a / b if b else np.nan


def errors(group):
    real = group["actual"].eq(1)
    alert = group["score"].ge(0.5)
    tp = int((real & alert).sum())
    fp = int((~real & alert).sum())
    fn = int((real & ~alert).sum())
    return {
        "clients": len(group), "departures": tp + fn, "alerts": tp + fp,
        "tp": tp, "fp": fp, "fn": fn, "tn": len(group) - tp - fp - fn,
        "recall": ratio(tp, tp + fn), "precision": ratio(tp, tp + fp),
    }


def analyze(records, names, capacities=(50, 100, 200, 300, 500)):
    """Calculer les effectifs par segment et les résultats à capacité égale."""
    df = pd.DataFrame(records)
    required = {"client", "actual", "contract", "internet", "tenure", "scores"}
    if df.empty or not required.issubset(df) or df["client"].duplicated().any():
        raise ValueError("Lot de test vide, incomplet ou dupliqué.")
    if df[list(required)].isna().any().any() or not df["actual"].isin([0, 1]).all():
        raise ValueError("Valeur manquante ou cible invalide.")
    scores = np.asarray(df.pop("scores").tolist(), dtype=float)
    if (not names or len(set(names)) != len(names) or scores.shape != (len(df), len(names))
            or not np.isfinite(scores).all() or ((scores < 0) | (scores > 1)).any()):
        raise ValueError("Modèles ou scores invalides.")
    if not np.isfinite(df.tenure).all() or (df.tenure < 0).any():
        raise ValueError("Ancienneté invalide.")
    df["tenure_months"] = pd.cut(df.tenure, TENURE_BINS, labels=TENURE_LABELS)
    segments, targeting = [], []
    positives = int(df.actual.sum())
    for i, name in enumerate(names):
        df["score"] = scores[:, i]
        for dimension in ("contract", "internet", "tenure_months"):
            for value, group in df.groupby(dimension, observed=True):
                segments.append({"model": name, "dimension": dimension,
                                 "segment": str(value), **errors(group)})

        # Ne jamais départager les ex æquo à partir de la cible réelle.
        ranked = df.sort_values("score", ascending=False, kind="stable")
        for k in capacities:
            if k <= 0 or k > len(ranked):
                continue
            hits = int(ranked.actual.iloc[:k].sum())
            tie = k < len(df) and ranked.score.iloc[k - 1] == ranked.score.iloc[k]
            targeting.append({
                "model": name, "contacts": k, "departures": hits, "precision": hits / k,
                "recall": ratio(hits, positives), "lift": ratio(hits * len(df), k * positives),
                "tie_at_cutoff": bool(tie),
            })
    return pd.DataFrame(segments), pd.DataFrame(targeting)


def export_history(results=RESULTS_DIR):
    results = Path(results)
    dashboard = results / "dashboard"
    records = json.loads((dashboard / "predictions_test.json").read_text(encoding="utf-8"))
    order_path = dashboard / "model_order.json"
    names = json.loads(order_path.read_text(encoding="utf-8")) if order_path.exists() else LEGACY_ORDER
    segments, targeting = analyze(records, names)

    # La V1 ne nommait pas les colonnes de scores. Vérifier leur identité avant publication.
    metrics = pd.read_csv(results / "metrics.csv").set_index("model")
    if set(names) != set(metrics.index) or not metrics.index.is_unique:
        raise ValueError("Modèles différents entre les prédictions et les métriques.")
    for i, name in enumerate(names):
        auc = roc_auc_score([r["actual"] for r in records], [r["scores"][i] for r in records])
        if not np.isclose(auc, metrics.at[name, "roc_auc"], rtol=0, atol=1e-8):
            raise ValueError(f"Vérifier l'ordre des scores et la version du dashboard pour {name}.")
    out = results / "segments"
    out.mkdir(parents=True, exist_ok=True)
    segments.to_csv(out / "errors.csv", index=False, float_format="%.6f")
    targeting.to_csv(out / "targeting.csv", index=False, float_format="%.6f")
    return segments, targeting


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--results", type=Path, default=RESULTS_DIR)
    segments, _ = export_history(parser.parse_args().results)
    print(segments.to_string(index=False, float_format=lambda x: f"{x:.3f}"))


if __name__ == "__main__":
    main()
