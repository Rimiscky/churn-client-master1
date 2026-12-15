# Quels clients contacter en priorité ?

Sur les 5 634 clients d'entraînement, l'ajout de six variables fait passer le nombre de départs identifiés de **749 à 765 pour 1 125 contacts simulés**. La calibration améliore l'estimation des risques mais, à capacité fixe, elle ne change pas ces deux effectifs.

La démonstration conserve son modèle historique. Pour décider d'un remplacement, il faudra confirmer le gain sur une nouvelle période. Même une prédiction correcte ne dit pas si un appel aurait empêché le départ.

## 1. Où la démonstration se trompe-t-elle ?

Sur le [test historique](results/dashboard/predictions_test.json), la régression logistique pondérée de la V1 signale 579 personnes au seuil de 0,50. Elle repère 293 des 374 départs, soit un rappel global de 78,3 %. Les résultats varient selon le contrat et le service Internet.

| Groupe | Clients | Départs | Détectés | Manqués | Fausses alertes | Rappel |
|---|---:|---:|---:|---:|---:|---:|
| Contrat mensuel | 773 | 329 | 285 | 44 | 263 | 86,6 % |
| Contrat d'un an | 300 | 36 | 8 | 28 | 23 | 22,2 % |
| Contrat de deux ans | 336 | 9 | 0 | 9 | 0 | 0 % |
| Fibre | 613 | 252 | 228 | 24 | 200 | 90,5 % |
| DSL | 484 | 97 | 65 | 32 | 84 | 67,0 % |
| Sans Internet | 312 | 25 | 0 | 25 | 2 | 0 % |

Les groupes de contrats et de services se recoupent. Chaque client apparaît une fois par dimension. Ne pas additionner les six lignes. Le groupe des contrats de deux ans n'a que neuf départs. Une seule détection changerait son rappel de 11,1 points. Aucune alerte n'y a été émise, donc sa précision est indéfinie.

Le [détail des erreurs](results/segments/errors.csv) couvre trois modèles et trois dimensions, dont l'ancienneté. Les colonnes `tp`, `fp`, `fn` et `tn` comptent les vrais positifs, faux positifs, faux négatifs et vrais négatifs. Un taux sans dénominateur reste vide.

### Si l'équipe peut appeler 100 clients

Parmi les 100 scores les plus élevés sur ce test, on compte 73 départs pour la régression logistique et 78 pour la forêt. À 200 contacts, les effectifs passent à 142 et 141. Le classement des modèles dépend du budget et de l'échantillon.

Le [tableau de ciblage](results/segments/targeting.csv) compare cinq capacités. Le lift divise la précision de la sélection par le taux de départ global. Les scores identiques sont départagés dans l'ordre du fichier. La colonne `tie_at_cutoff` signale quand un autre ordre pourrait modifier le résultat. Cette exploration ne fixe aucun seuil opérationnel.

## 2. Que changent les nouvelles variables ?

Les expériences suivantes utilisent uniquement les 5 634 clients d'entraînement. Le test historique décrit plus haut reste à l'écart de ces calculs. La référence expérimentale fixe `C=1` pour toutes les variantes. Le modèle livré en V1 utilise `C=10` après optimisation. Leurs scores ne sont donc pas directement comparables.

| Variante | Départs parmi 1 125 | Brier ↓ | ROC-AUC ↑ | Rappel au seuil de 0,50 |
|---|---:|---:|---:|---:|
| Référence pondérée, médiane | 749 | 0,1653 | 0,8455 | 80,1 % |
| Zéro si ancienneté nulle et cumul absent | 750 | 0,1653 | 0,8455 | 80,1 % |
| Indicateur de nouveau client | 751 | 0,1652 | 0,8456 | 80,2 % |
| Six variables, pondération | 765 | 0,1634 | 0,8470 | 79,4 % |
| Sans pondération | 757 | 0,1351 | 0,8456 | 54,3 % |
| Six variables, sans pondération | 762 | 0,1344 | 0,8471 | 53,4 % |
| Référence pondérée et calibrée | 749 | 0,1353 | 0,8455 | 53,9 % |
| Six variables, pondération et calibration | 765 | 0,1345 | 0,8471 | 52,4 % |

Les [mesures complètes](results/experiments/validation.csv) incluent la précision moyenne sur la courbe précision-rappel (`average_precision`), le nombre d'alertes et le score moyen.

**Comment lire le tableau ?** À budget égal, ajouter les variables fait ici gagner 16 détections, soit une précision de 68,0 % contre 66,6 %. Calibrer la référence rapproche son score moyen de 41,4 % du taux observé de 26,5 %, avec une moyenne recalibrée de 26,5 %. Au seuil fixe de 0,50, les alertes passent alors de 2 320 à 1 230 et le rappel baisse. Un seuil doit être revu si l'échelle des scores change.

### Les six variables

| Variable | Définition |
|---|---|
| `is_new_customer` | L'ancienneté est nulle. |
| `average_monthly_spend` | Cumul divisé par le nombre de mois lorsque celui-ci est positif. |
| `tenure_group` | Ancienneté en mois regroupée en 0 à 6, 7 à 12, 13 à 24, 25 à 48 et 49 ou plus. |
| `number_of_services` | Téléphone, lignes multiples, accès Internet et six options actives. |
| `has_support` | Assistance technique souscrite. |
| `automatic_payment` | Paiement automatique par carte ou virement. |

Les deux dernières variables reformulent des catégories déjà présentes. Il faudra isoler leurs contributions avant de leur attribuer le gain. Les valeurs indéfinies sont imputées dans chaque pli. L'expérience avec zéro concerne seulement huit cumuls absents dans l'entraînement. Elle ne justifie pas une nouvelle règle de facturation.

## 3. Peut-on lire le score comme une probabilité ?

La courbe compare les scores aux fréquences observées. Sur la référence pondérée, 576 personnes ont un score entre 0,70 inclus et 0,80 exclu. Leur score moyen vaut 0,755 pour 50,9 % de départs. Pour la variante enrichie et calibrée, cette tranche regroupe 298 personnes avec un score moyen de 0,748 et 74,8 % de départs. Les deux groupes n'ont pas nécessairement les mêmes membres.

![Courbe de calibration des trois variantes sur les prédictions de validation](results/experiments/calibration.png)

Les tranches de moins de 20 clients sont omises du graphique pour éviter qu'un cas isolé domine la lecture. Le [tableau des tranches](results/experiments/calibration.csv) conserve tous les effectifs non nuls. Le Brier est la moyenne des erreurs au carré entre le score et la cible 0 ou 1. Plus il est faible, mieux c'est. Il mesure à la fois la calibration et la capacité à distinguer les profils.

## 4. Protocole et reproductibilité

1. Reprendre la séparation stratifiée 80/20 de la V1, avec la graine 42. Réserver les 1 409 lignes de test.
2. Sur les 5 634 autres lignes, utiliser cinq plis stratifiés mélangés identiques pour les huit variantes. Chaque personne reçoit un score calculé par un modèle qui ne l'a pas vue. Les transformations apprises sont ajustées dans les plis.
3. Pour chaque variante calibrée, apprendre une correction sigmoïde sur les prédictions de trois plis internes, sans accès au pli externe. Réajuster le pipeline sur la partie apprentissage du pli externe.
4. Regrouper les scores de validation pour calculer les métriques. Pour le budget, prendre le premier cinquième de chaque pli externe, arrondi à l'entier inférieur, soit 225 personnes par pli.
5. Conserver les seuls résultats agrégés. Aucun modèle expérimental ne remplace le fichier utilisé par l'API.

```bash
python -m src.segments
python -m src.experiments
```

La première commande utilise le dashboard et les métriques de la même exécution. La seconde exige le CSV Telco. Le [manifeste](results/experiments/manifest.json) consigne les versions et l'empreinte du fichier. La comparaison locale utilise Python 3.13.9 et scikit-learn 1.7.2. La démonstration historique utilise Python 3.14 et scikit-learn 1.9.1. Une réexécution locale a reproduit la régression et l'arbre, mais le rappel de la forêt est passé de 79,4 % à 77,5 %. Les résultats historiques du dépôt ont été conservés.

**Décision à confirmer.** Comparer les variantes enrichies sans pondération et avec calibration sur une période ultérieure, au budget réellement disponible. Le petit écart de Brier entre elles ne démontre pas une supériorité durable. Vérifier de nouveau les départs manqués chez les clients sans Internet et les contrats longs. Évaluer l'effet des appels avec un groupe témoin avant d'estimer un gain de rétention.
