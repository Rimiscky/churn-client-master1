"""Contrôles des segments, des variantes et de la séparation des données."""
import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from src.build_delivery import model_version
from src.experiments import compare, derive_features, reliability, training_data
from src.segments import analyze, export_history
from src.train import PROJECT_ROOT


class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            {"client": str(i), "tenure": t, "internet": "DSL", "contract": c,
             "actual": y, "scores": [s]}
            for i, (t, c, y, s) in enumerate([
                (0, "A", 0, .5), (6, "A", 1, .5), (7, "B", 0, .2), (50, "C", 1, .1)
            ])
        ]

    def test_denominators_boundary_and_ties(self):
        table, top = analyze(self.rows, ["test"], capacities=[1, 2, 5])
        contracts = table[table.dimension == "contract"].set_index("segment")
        self.assertEqual(contracts.at["A", "tp"], 1)
        self.assertEqual(contracts.at["A", "fp"], 1)
        self.assertTrue(np.isnan(contracts.at["B", "recall"]))
        self.assertTrue(np.isnan(contracts.at["C", "precision"]))
        self.assertEqual(contracts.at["C", "recall"], 0)
        self.assertEqual(top.departures.tolist(), [0, 1])
        self.assertEqual(top.tie_at_cutoff.tolist(), [True, False])
        self.assertEqual(table.groupby("dimension").clients.sum().tolist(), [4, 4, 4])
        self.assertEqual(table[table.segment == "0-6"].clients.item(), 2)

    def test_invalid_scores(self):
        for value in (float("nan"), -1, 1.1):
            self.rows[0]["scores"] = [value]
            with self.assertRaises(ValueError):
                analyze(self.rows, ["test"])

    def test_historical_alignment_and_totals(self):
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)
            (out / "dashboard").mkdir()
            (out / "dashboard/predictions_test.json").write_text(json.dumps(self.rows))
            (out / "dashboard/model_order.json").write_text('["test"]')
            metrics = out / "metrics.csv"
            metrics.write_text("model,roc_auc\ntest,0.9\n")
            with self.assertRaisesRegex(ValueError, "ordre"):
                export_history(out)
            self.assertFalse((out / "segments").exists())
            metrics.write_text("model,roc_auc\ntest,0.375\n")
            segments, _ = export_history(out)
            self.assertEqual(segments[segments.dimension == "contract"].fn.sum(), 1)
            self.assertTrue((out / "segments/errors.csv").exists())


class ExperimentTests(unittest.TestCase):
    def setUp(self):
        examples = pd.read_csv(PROJECT_ROOT / "data/examples/clients_demo.csv")
        self.X = examples.drop(columns="customerID")
        self.X.loc[:2, "tenure"] = [0, 0, 2]
        self.X.loc[:2, "TotalCharges"] = [np.nan, 20., np.nan]
        self.y = pd.Series([0, 1] * 10)

    def test_zero_only_when_missing_at_start(self):
        raw = self.X.copy()
        changed = derive_features(raw, "zero_at_start")
        self.assertEqual(changed.at[0, "TotalCharges"], 0)
        self.assertEqual(changed.at[1, "TotalCharges"], 20)
        self.assertTrue(pd.isna(changed.at[2, "TotalCharges"]))
        pd.testing.assert_frame_equal(raw, self.X)

    def test_six_features_and_undefined_average(self):
        self.X.loc[3, ["tenure", "TotalCharges"]] = [5, 125.]
        self.X.loc[4, "OnlineBackup"] = np.nan
        enriched = derive_features(self.X, "enriched")
        self.assertEqual(enriched.shape[1], self.X.shape[1] + 6)
        self.assertTrue(enriched.loc[:2, "average_monthly_spend"].isna().all())
        self.assertEqual(enriched.at[3, "average_monthly_spend"], 25)
        self.assertEqual(enriched.is_new_customer.iloc[:3].tolist(), [1, 1, 0])
        self.assertTrue(pd.isna(enriched.at[4, "number_of_services"]))
        self.assertEqual(enriched.at[0, "number_of_services"], 9)
        for key in ["Churn", "customerID"]:
            with self.assertRaises(ValueError):
                derive_features(self.X.assign(**{key: "x"}))

    def test_only_training_rows_enter_validation(self):
        with tempfile.TemporaryDirectory() as folder:
            csv = Path(folder) / "train.csv"
            df = self.X.assign(customerID=range(20), Churn=self.y.map({1: "Yes", 0: "No"}))
            df.to_csv(csv, index=False)
            X, y = training_data(csv)
            self.assertEqual(len(X), 16)
            self.assertTrue({"customerID", "Churn"}.isdisjoint(X.columns))
            df.loc[1, "customerID"] = 0
            df.to_csv(csv, index=False)
            with self.assertRaisesRegex(ValueError, "unique"):
                training_data(csv)

    def test_out_of_fold_metrics_and_reliability(self):
        X, y = pd.concat([self.X, self.X], ignore_index=True), pd.concat([self.y, self.y], ignore_index=True)
        metrics, curves = compare(X, y)
        self.assertEqual(len(metrics), 8)
        self.assertTrue(metrics.brier.between(0, 1).all())
        self.assertTrue(metrics.roc_auc.between(0, 1).all())
        self.assertTrue((curves.groupby("variant").clients.sum() == len(X)).all())
        self.assertTrue(metrics.top_contacts.eq(5).all())
        self.assertTrue((metrics.top_departures <= metrics.top_contacts).all())
        rows = reliability(np.array([0, 1, 1]), np.array([0., .1, 1.]))
        self.assertEqual([r["lower"] for r in rows], [0., .1, .9])

    def test_version_changes_even_when_data_does_not(self):
        model = LogisticRegression().fit(self.X[["tenure"]], self.y)
        version = model_version(model, "abc")
        self.assertEqual(version, model_version(model, "abc"))
        model.coef_[0, 0] += .2
        self.assertNotEqual(version, model_version(model, "abc"))

    def test_notebook_reserves_test_for_final_evaluation(self):
        notebook = json.loads((PROJECT_ROOT / "notebooks/02_modelisation_evaluation.ipynb").read_text())
        for cell in notebook["cells"]:
            if cell["cell_type"] != "code":
                continue
            tags = cell["metadata"].get("tags", [])
            if "export" in tags:
                break
            if "split" not in tags:
                for variable in ("X_test", "y_test"):
                    self.assertNotIn(variable, "".join(cell["source"]))


if __name__ == "__main__":
    unittest.main()
