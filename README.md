# Prédiction du Churn Client

Projet #3 - Introduction au Machine Learning - L'École Multimédia.

**[Étude V2 sur les erreurs et la calibration](ANALYSE_V2.md)** · [Résultats V1](RESULTATS.md) · [Version académique complète](https://github.com/Rimiscky/churn-client-master1/tree/f49a343306210b0f130cb64241be3c73cc8387d7)

Le modèle de démonstration reste la régression logistique de la V1. La V2 compare huit variantes sur les seuls clients d'entraînement et mesure les départs détectés à nombre de contacts égal.

## Objectif

L'objectif est de prédire si un client d'une entreprise de télécommunications risque de résilier son abonnement (`Churn = Yes`).

Le projet reste volontairement simple et pédagogique : trois modèles classiques sont comparés afin de comprendre leurs différences et de pouvoir expliquer les résultats facilement à l'oral.

- Régression logistique
- Arbre de décision
- Random Forest

## Données

Le jeu **Telco Customer Churn** est aussi disponible chez [IBM](https://github.com/IBM-Labs/telco-customer-churn-on-icp4d/blob/master/data/Telco-Customer-Churn.csv). L'empreinte enregistrée dans [la fiche du modèle](models/model_card.json) correspond au fichier avec fins de ligne CRLF.

Le fichier contient 7 043 clients et 21 colonnes. Le taux de churn est d'environ 26,5 %.

Le CSV brut n'est pas versionné dans GitHub. Il doit être placé dans :

```text
data/raw/WA_Fn-UseC_-Telco-Customer-Churn.csv
```

## Explorer le tableau de bord

Ouvrir `results/dashboard/index.html` après clonage ou utiliser la route locale `/dashboard/`. Le fichier contient toutes les ressources de la page. Ni CDN, ni requête de prédiction distante. Le tableau de bord fonctionne également lorsque l'ordinateur est déconnecté.

| Vue | Ce que l’on peut vérifier |
|---|---|
| Vue d’ensemble | Courbe de gains, part des alertes correctes, taux par segment et cinq clients prioritaires |
| Performances | ROC, précision-rappel, calibration, distribution des scores et matrice de confusion. Les variantes V2 restent sur leur propre jeu de validation. |
| Clients | Recherche, tri, filtres par décision, comparaison des scores et export de la sélection entière |
| Prédiction | Profil individuel ou CSV Telco sans cible, calcul local par la régression logistique historique au seuil de 0,50 |
| Simulation | Classement à capacité égale, coûts et marge nette hypothétique. Les résultats ne mesurent pas l’effet d’une campagne. |
| Suivi du modèle | Rapports historiques normaux et altérés, vingt derniers calculs manuels ou imports de la session |

Le formulaire et le CSV utilisent le modèle livré, même si la forêt ou l’arbre ont été choisis dans les vues historiques. Les catégories doivent correspondre au format de l’exemple téléchargeable. Les identifiants doivent être uniques. Seul le cumul des frais peut être vide, auquel cas la médiane apprise est utilisée. Le navigateur limite l’import à 5 000 clients et 5 Mo. Les fichiers exportés restent sur l’appareil.

Pour reproduire le ciblage, ouvrir Simulation et fixer la capacité à 100. Sur le test complet de la V1, la régression identifie 73 départs et la forêt 78. Ce sont des départs observés parmi les personnes ciblées. Le taux de rétention saisi dans la simulation est une hypothèse.

### Modifier la page

Éditer les trois sources `src/templates/dashboard.html`, `dashboard.css` et `dashboard.js`, puis exécuter `python -m src.dashboard` dans l’environnement de la démonstration. La commande met à jour le fichier HTML autonome à partir des exports et du modèle de confiance du dépôt. Elle ne requiert ni le CSV brut ni un nouvel entraînement. Commiter aussi le HTML généré, car GitHub Pages publie ce fichier.

Les tests vérifient la concordance avec les paramètres du modèle. En présence de Node et Chrome, ils contrôlent également les calculs, les CSV et la navigation à deux largeurs de fenêtre.

## Accès rapide

| Besoin | Point d'entrée |
|---|---|
| Ouvrir le tableau de bord hors ligne | Ouvrir `results/dashboard/index.html` dans un navigateur après clonage |
| Consulter les erreurs et le ciblage | [Analyse V2](ANALYSE_V2.md) et [tableaux](results/segments/) |
| Comprendre les transformations et la calibration | [Code des expériences](src/experiments.py) et [résultats](results/experiments/) |
| Entraîner et comparer les trois classifieurs | [Script commun](src/train.py) et [notebooks](notebooks/) |
| Générer la démonstration complète | [Construction des livrables](src/build_delivery.py) |
| Tester le modèle sauvegardé | [Prédiction CSV](src/inference.py), [API](src/api.py) et [suivi](src/monitor.py) |
| Préparer la soutenance | [Rapport](RAPPORT_FINAL.md), [guide oral](GUIDE_ORAL.md) et [revue du code](REVUE_CODE.md) |

## Installation

Utiliser Python 3.14 pour l'environnement de démonstration et les versions de `requirements-runtime.txt`. Les commandes ci-dessous partent de la racine du dépôt.



```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Sous Windows PowerShell :

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

## Démonstration sans le CSV brut

```bash
python -m src.segments
python -m src.inference data/examples/clients_demo.csv
python -m src.monitor runtime/predictions.csv data/examples/depart_observe_demo.csv
python -m uvicorn src.api:app --host 127.0.0.1 --port 8000
```

Ouvrir [le dashboard local](http://127.0.0.1:8000/dashboard/) ou [la documentation de l'API](http://127.0.0.1:8000/docs). Les vingt exemples proviennent du test historique. Ils servent à vérifier le parcours de prédiction. Charger uniquement un modèle de provenance vérifiée.

## Expériences V2 et entraînement avec le CSV brut

```bash
python -m src.experiments
```

Cette commande écrit les tableaux, la courbe de calibration et le manifeste dans `results/experiments/`. Elle laisse le modèle livré intact. Pour reconstruire ensemble les modèles, les figures, le dashboard, les exemples et les rapports, utiliser `python -m src.build_delivery` dans une copie de travail. Cette commande remplace les artefacts correspondants.

### Entraînement seul

```bash
python src/train.py
```

Cette commande actualise seulement les métriques et les hyperparamètres. Si le dashboard provient d'une autre exécution, la commande de segmentation refuse des ROC-AUC incohérents. Le script lance la recherche d'hyperparamètres sur cinq plis, puis évalue les modèles optimisés. Le notebook 2 réutilise ces mêmes fonctions et lit directement le CSV brut. Après une modification de `src/train.py`, redémarrer le noyau du notebook et réexécuter les cellules pour recharger le code.

## Tests de cohérence

```bash
python -m unittest discover -s tests -v
```

Les tests fonctionnent sans le CSV brut. Ils vérifient le nettoyage, les exports du notebook et du script, les figures, l'API, la prédiction, les segments et les variantes expérimentales. Le workflow vérifie aussi le conteneur Docker. La publication du dashboard sur GitHub Pages reste désactivée pour les pull requests.

## Préparation des données

Les étapes principales sont :

1. supprimer les doublons exacts en conservant `customerID` lors de la comparaison ;
2. convertir `TotalCharges` en nombre ;
3. retirer `customerID` des variables explicatives et convertir la cible ;
4. séparer les données en 80 % entraînement / 20 % test, avec stratification ;
5. apprendre l'imputation, l'encodage et la standardisation dans le pipeline, sur les seules données d'entraînement de chaque pli.

Deux clients distincts avec le même profil sont conservés. Sans colonne `customerID`, aucune déduplication automatique n'est appliquée.

## Pourquoi plusieurs métriques ?

Le dataset est déséquilibré : environ trois clients sur quatre ne churnent pas.

L'Accuracy seule n'est donc pas suffisante. On regarde aussi :

- **Precision** : parmi les clients prédits comme churners, combien le sont vraiment ?
- **Recall** : parmi les vrais churners, combien sont détectés ?
- **F1-score** : compromis entre Precision et Recall ;
- **ROC-AUC** : capacité globale du modèle à séparer churners et non-churners.

## Résultats reproductibles

Le script et le notebook 2 utilisent les mêmes fonctions pour nettoyer les données, construire les modèles, rechercher les hyperparamètres et exporter les résultats.

Après exécution :

- `results/metrics.csv` contient les métriques sur le jeu de test ;
- `results/best_parameters.json` contient les paramètres sélectionnés et le ROC-AUC de validation croisée.

Les résultats ont été recalculés sur le CSV retrouvé le 15 septembre 2026. `RESULTATS.md` contient les chiffres actuels ; `RESULTATS_ARCHIVE.md` conserve les anciens chiffres. La régression logistique est privilégiée pour sa simplicité, avec un ROC-AUC de 0,841 contre 0,842 pour la Random Forest.

## Hyperparamètres testés

Les grilles sont définies dans `get_searches()` de `src/train.py`, utilisé aussi par le notebook :

- Régression logistique : `C = 0.1, 1, 10`.
- Arbre : `max_depth = 3, 5, 7` et `min_samples_leaf = 10, 20, 40`.
- Random Forest : `n_estimators = 200, 300`, `max_depth = 8, None` et `min_samples_leaf = 1, 3`.

Les meilleurs réglages sont déterminés par validation croisée à cinq plis sur l'entraînement, avec le ROC-AUC comme critère. Ils sont exportés dans `results/best_parameters.json`.

## Visuels pour la soutenance

```bash
python -m src.visualize
```

Cette commande réentraîne les modèles avec les grilles communes, actualise les résultats et exporte quatre figures en PNG et PDF dans `results/figures/` : répartition du churn, comparaison avec la référence naïve, matrice de confusion et coefficients de la régression logistique.

La dernière section du notebook 2 utilise les modèles déjà entraînés pour produire les mêmes graphiques. Le guide `VISUELS_SOUTENANCE.md` explique quoi dire à l'oral et comment interpréter les coefficients sans conclure à une causalité.

Le manifeste `results/visualisation_manifest.json` est créé par la commande ci-dessus et identifie son exécution (CSV, versions et paramètres). Les cellules du notebook exportent les figures ; elles ne réécrivent pas ce manifeste.

## Démonstration locale et suivi

La [procédure de démonstration](DEPLOIEMENT_MONITORING.md) explique le lancement par Docker, les alertes de qualité par lot et l'évaluation après observation des départs. Le tableau de bord présente les données historiques et conserve les derniers calculs en mémoire pour la durée de la session. L'API dispose de ses propres compteurs, séparés de la page. Un service de production et une surveillance planifiée restent à mettre en place.

## Conclusion simple

Le projet montre qu'il est possible d'identifier une partie importante des clients susceptibles de résilier leur abonnement.

La régression logistique est privilégiée pour sa simplicité. Ses performances recalculées sont proches de celles de la Random Forest sur ce découpage.

Dans un contexte réel, l'entreprise pourrait utiliser ce score de risque pour contacter en priorité les clients les plus susceptibles de partir.

## Documents du rendu

- `notebooks/01_exploration_preparation.ipynb` : qualité des données, statistiques, visualisations et nettoyage ;
- `notebooks/02_modelisation_evaluation.ipynb` : modèles, comparaison, optimisation simple et validation ;
- `RAPPORT_FINAL.md` : synthèse du projet ;
- `GUIDE_ORAL.md` : aide pour présenter le projet simplement ;
- `REVUE_CODE.md` : revue de code en deux minutes, outils, tests et questions du professeur ;
- `RESULTATS.md` : résultats chiffrés recalculés ;
- `VISUELS_SOUTENANCE.md` : les quatre figures et leurs explications pour l’oral ;
- `DEPLOIEMENT_MONITORING.md` : démonstration locale et suites proposées pour la production.

## Conventions Git

Les commits suivent Conventional Commits : `feat:`, `fix:`, `docs:`, `chore:`.
