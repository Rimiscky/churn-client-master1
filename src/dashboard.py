"""Générer le tableau de bord Telco à partir des exports et du pipeline de référence."""
import csv
import json
from pathlib import Path
import re

import joblib

from src.segments import LEGACY_ORDER
from src.train import PROJECT_ROOT, RESULTS_DIR

TEMPLATES = PROJECT_ROOT / 'src/templates'


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def logistic_spec(pipeline):
    """Exporter uniquement les paramètres nécessaires au calcul local des scores."""
    prep = pipeline.named_steps["prep"]
    model = pipeline.named_steps["model"]
    if list(model.classes_) != [0, 1]:
        raise ValueError("Les classes attendues sont 0 et 1.")
    weights = iter(model.coef_[0].tolist())
    numeric, categories = {}, {}
    num = prep.named_transformers_["num"].named_steps
    cat = prep.named_transformers_["cat"].named_steps
    scaler = num["scaler"]
    for i, key in enumerate(prep.transformers_[0][2]):
        numeric[key] = dict(weight=next(weights), mean=float(scaler.mean_[i]),
                            scale=float(scaler.scale_[i]), fill=float(num["imputer"].statistics_[i]))
    for key, values in zip(prep.transformers_[1][2], cat["onehot"].categories_, strict=True):
        categories[key] = {str(value): next(weights) for value in values}
    if list(weights):
        raise ValueError("Nombre de coefficients incompatible.")
    return dict(intercept=float(model.intercept_[0]), numeric=numeric, categories=categories)


def render_dashboard(results=RESULTS_DIR):
    """Actualiser la page hors ligne sans réentraînement, après génération des rapports."""
    root = Path(results).parent
    dashboard = results / "dashboard"
    order = dashboard / "model_order.json"
    names = read(order) if order.exists() else list(LEGACY_ORDER)
    records = read(dashboard / "predictions_test.json")
    if not records or "Régression logistique" not in names or any(len(r["scores"]) != len(names) for r in records):
        raise ValueError("Vérifier les modèles et les scores disponibles.")
    # Charger seulement un artefact local provenant d'une source de confiance.
    bundle = joblib.load(root / "models/churn.joblib")
    card = read(root / "models/model_card.json")
    reports = [read(results / "monitoring" / f"{name}.json") for name in
               ("lot_normal", "lot_altere", "performance_demo")]
    if (bundle["version"] != card["model_version"]
            or any(r["version_modele"] != bundle["version"] for r in reports[:2])):
        raise ValueError("Version incohérente du modèle ou des exemples.")
    variants = []
    experiments = results / "experiments"
    if (experiments / "manifest.json").exists() and (experiments / "validation.csv").exists():
        if read(experiments / "manifest.json")["dataset_sha256"] == card["dataset_sha256"]:
            with (experiments / "validation.csv").open(encoding="utf-8") as file:
                variants = list(csv.DictReader(file))
    payload = {
        "models": names, "version": bundle["version"], "date": card["generated_at_utc"][:10],
        "rows": [[r[k] for k in ("client", "contract", "internet", "tenure", "actual", "scores")]
                 for r in records],
        "spec": logistic_spec(bundle["pipeline"]), "columns": ["customerID", *bundle["columns"]],
        "examples": read(root / "data/examples/requete_api.json")["clients"],
        "reports": reports, "variants": variants,
    }
    parts = {k: (TEMPLATES / f"dashboard.{k}").read_text(encoding="utf-8") for k in ("html", "css", "js")}
    parts["data"] = json.dumps(payload, ensure_ascii=False, allow_nan=False, separators=(",", ":")).replace("<", "\\u003c")
    html = re.sub(r"__(css|js|data)__", lambda m: parts[m[1]], parts["html"])
    path = dashboard / "index.html"
    path.write_text(html, encoding="utf-8")
    return path


def export_predictions(X_test, y_test, models, output_dir):
    """Conserver l'ordre des scores et les identifiants fictifs de l'évaluation."""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    scores = [model.predict_proba(X_test)[:, 1] for model in models.values()]
    records = []
    for i, (_, row) in enumerate(X_test.iterrows()):
        records.append({"client": f"Client test {i+1:04d}", "contract": row["Contract"],
                        "internet": row["InternetService"], "tenure": int(row["tenure"]),
                        "actual": int(y_test.iloc[i]), "scores": [float(s[i]) for s in scores]})
    (output_dir / "model_order.json").write_text(json.dumps(list(models), ensure_ascii=False) + "\n",
                                                  encoding="utf-8")
    (output_dir / "predictions_test.json").write_text(json.dumps(records, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    print(render_dashboard())
