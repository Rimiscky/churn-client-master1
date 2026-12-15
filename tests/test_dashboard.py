"""Vérifier la page livrée, ses calculs et les principaux parcours hors ligne."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

from src.dashboard import render_dashboard, TEMPLATES
from src.train import RESULTS_DIR, PROJECT_ROOT


def payload(html):
    return json.loads(html.split('<script id="payload" type="application/json">')[1].split('</script>')[0])


class DashboardTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (RESULTS_DIR / "dashboard/index.html").read_text(encoding="utf-8")
        cls.db = payload(cls.html)

    def test_delivery_matches_templates_and_saved_model(self):
        for suffix in ("css", "js"):
            self.assertIn((TEMPLATES / f"dashboard.{suffix}").read_text(encoding="utf-8"), self.html)
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for name in ("models", "data/examples", "results/monitoring", "results/experiments"):
                shutil.copytree(PROJECT_ROOT / name, root / name)
            out = root / "results/dashboard"
            out.mkdir()
            for f in (RESULTS_DIR / "dashboard").glob("*.json"):
                shutil.copy(f, out)
            rebuilt = render_dashboard(root / "results").read_text(encoding="utf-8")
            self.assertEqual(payload(rebuilt), self.db)
            self.assertEqual(re.sub(r'<script id="payload".*?</script>', '', rebuilt, flags=re.S),
                             re.sub(r'<script id="payload".*?</script>', '', self.html, flags=re.S))

    @unittest.skipUnless(shutil.which("node"), "Node.js facultatif")
    def test_browser_calculations(self):
        # Exercer le code réellement intégré au fichier HTML, sans navigateur ni serveur.
        code = self.html.split("<script>")[-1].split("</script>")[0]
        self.assertIn("try{init()}", code)
        harness = r"""
const assert = require('node:assert/strict');
const document = {getElementById(id){
  return id === 'payload' ? {textContent:require('node:fs').readFileSync(0,'utf8')} :
    {value:id==='threshold'?50:0};
}};
""" + code.split("try{init()}")[0] + r"""
for(const [i,client] of db.examples.entries()){
  assert.ok(Math.abs(predictOne(client).score-data[i].scores[0])<1e-10);
}
assert.equal(stats(data).tp,293);
assert.equal(stats(data).fp,286);
assert.equal(total(sorted(data,0).slice(0,100)),73);
assert.equal(total(sorted(data,2).slice(0,100)),78);
assert.ok(Math.abs(curves(data,0).auc-0.8405435428453332)<1e-10);
const demo = db.examples[0];
assert.ok(predictOne({...demo,TotalCharges:''}).imputed);
assert.throws(()=>predictOne({...demo,tenure:-1}));
for (const sep of [',',';']){
  const csv = [db.columns,...db.examples.map(r=>db.columns.map(k=>r[k]))]
    .map(row=>row.map(x=>'"'+x+'"').join(sep)).join('\r\n');
  assert.equal(parseCSV(csv).length,20);
  assert.throws(()=>parseCSV(csv.replace('DEMO-002','DEMO-001')));
  assert.throws(()=>parseCSV(csv.replace('customerID','Churn')));
  assert.throws(()=>parseCSV(csv.slice(0,-1)));
}
})();
"""
        subprocess.run(["node", "-e", harness], input=json.dumps(self.db), text=True, check=True, timeout=30)

    @unittest.skipUnless(shutil.which("google-chrome") or shutil.which("chromium"), "Chrome facultatif")
    def test_navigation_and_controls(self):
        browser = shutil.which("google-chrome") or shutil.which("chromium")
        script = (Path(__file__).parent / "dashboard_browser.js").read_text(encoding="utf-8")
        with tempfile.TemporaryDirectory() as folder:
            page = Path(folder) / "dashboard.html"
            page.write_text(self.html.replace("</body>", f"<script>{script}</script></body>"), encoding="utf-8")
            for width in (1440, 390):
                with self.subTest(width=width):
                    result = subprocess.run(
                        [browser, "--headless", "--disable-gpu", "--no-first-run",
                         f"--user-data-dir={folder}/profile-{width}", f"--window-size={width},950",
                         "--dump-dom", page.as_uri()], capture_output=True, text=True, timeout=40)
                    self.assertEqual(result.returncode, 0, result.stderr[-500:])
                    state = re.search(r'<body[^>]*data-test="([^"]+)"', result.stdout)
                    self.assertIsNotNone(state, result.stderr[-500:])
                    self.assertEqual(state.group(1), "ok")
