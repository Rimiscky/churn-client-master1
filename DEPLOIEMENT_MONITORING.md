# Déploiement et monitoring - Soutenance Churn

## 1. État de la démonstration

| Composant | Disponible | Limite |
|---|---|---|
| Modèle | `models/churn.joblib` et `models/model_card.json` | L'API conserve la régression logistique historique |
| Prédiction | CSV et API FastAPI locale | Aucune mise en production de l'API |
| Suivi immédiat | Contrôles de lot, journal JSONL, compteurs de l'API | Compteurs en mémoire, réinitialisés au redémarrage du processus |
| Évaluation différée | Rapprochement des observations et des prédictions | Les vingt exemples proviennent du test historique |
| Dashboard | HTML autonome, route locale et publication statique via GitHub Pages | Les requêtes API ne modifient pas les graphiques historiques |
| Expériences | [Huit variantes en validation](ANALYSE_V2.md) | Aucune promotion automatique du modèle |

La page autonome propose aussi un parcours de prédiction local. Les paramètres de la régression logistique sont intégrés au HTML. Les résultats et les agrégats de session sont temporaires. Le navigateur impose des catégories connues et n’accepte que les frais cumulés manquants. L’API conserve ses propres règles d’alerte et son propre journal. L’onglet de suivi distingue les exemples historiques de la session en cours.

## 2. Scénario d'utilisation proposé

**Utilisateur :** une équipe de fidélisation disposant d'une capacité limitée de contacts.

**Fonctionnement :** une fois par semaine, l'équipe fournit un fichier de clients actifs. Un traitement produit une liste classée par score de risque. L'équipe examine cette liste avant de contacter les clients.

La fréquence hebdomadaire est une hypothèse de fonctionnement, à adapter au rythme de mise à jour des données. Elle ne définit pas à elle seule la période de churn à prédire.

### Condition préalable : définir ce qu'on prédit et à quelle date

La cible Telco décrit un départ observé dans les données historiques. Le découpage aléatoire utilisé dans ce projet ne démontre pas une capacité à anticiper les départs du mois prochain.

Avant une utilisation réelle, il faudrait définir un instant de prédiction et une période d'observation, par exemple le départ dans les 30 jours suivants. On construirait des données où les caractéristiques sont connues à cet instant, puis on évaluerait sur une période ultérieure. « 30 jours » est un exemple de contrat métier, pas une propriété démontrée du modèle actuel.

### Parcours prévu

```mermaid
flowchart TD
    A[CSV de clients actifs] --> B[Contrôle des colonnes et des valeurs]
    B --> C[Nettoyage sans apprentissage]
    C --> D[Pipeline déjà entraîné et versionné]
    D --> E[Scores et classement des clients]
    E --> F[Revue par l'équipe fidélisation]
    E --> G[Journal technique et indicateurs de données]
    F --> H[Départs réellement observés après la période prévue]
    H --> I[Évaluation des performances et du résultat métier]
    G --> J[Analyse des anomalies]
    I --> J
    J --> K[Correction ou nouveau modèle à évaluer]
```

## 3. Rejouer la démonstration

Depuis la racine du dépôt avec les dépendances installées, exécuter les deux commandes suivantes.

```bash
python -m src.inference data/examples/clients_demo.csv
python -m src.monitor runtime/predictions.csv data/examples/depart_observe_demo.csv
```

Le premier traitement vérifie les colonnes, l'absence de cible et l'unicité des identifiants. Il conserve l'ordre du fichier. Trier `rang_priorite` par ordre croissant pour commencer par le score le plus élevé. Les résultats se trouvent dans `runtime/predictions.csv` et `runtime/predictions.monitoring.json`.

Le second traitement vérifie que les deux lots ont les mêmes identifiants et écrit `runtime/performance.json`. Sur les vingt exemples de la V1, deux départs sont repérés et six alertes sont fausses. Cette taille ne permet pas de généraliser le résultat.

### API locale avec Docker

```bash
docker build -t churn-demo .
docker run --rm -p 127.0.0.1:8000:8000 churn-demo
```

Dans un autre terminal depuis la racine du dépôt, essayer les trois routes.

```bash
curl --fail http://127.0.0.1:8000/health
curl --fail -H 'Content-Type: application/json' --data-binary @data/examples/requete_api.json http://127.0.0.1:8000/predict
curl --fail http://127.0.0.1:8000/monitoring
```

Le dashboard statique est aussi accessible sur [la route locale](http://127.0.0.1:8000/dashboard/). La requête accepte 1 à 5 000 clients et un seuil entre 0 et 1. Le journal des lots traités contient des agrégats. Sans volume persistant, les fichiers de ce conteneur disparaissent après son arrêt.

### Alertes et cycle du modèle

Une catégorie inconnue, une hausse de plus de cinq points de la part de données manquantes ou un écart de plus de dix points du score moyen entraînent une alerte. Ces règles pédagogiques sont à réévaluer sur une période représentative. Une alerte de qualité ne mesure pas directement une perte de rappel.

La reconstruction avec `python -m src.build_delivery` nécessite le CSV brut. Elle écrit le pipeline de référence et les rapports dans la copie de travail. Les nouvelles versions utilisent les empreintes des données et du pipeline ajusté. Les variantes V2 restent dans un parcours séparé.

## 4. Suivi recommandé en production

Le monitoring consiste à suivre le fonctionnement du système après sa mise à disposition. Il faut distinguer ce qu'on peut mesurer immédiatement et ce qui attend les départs réellement observés.

| Domaine | Indicateurs | Quand les lire ? | Réaction prévue |
|---|---|---|---|
| Fonctionnement | Succès du traitement, durée, nombre de lignes reçues et exportées | À chaque fichier | Arrêter une sortie incomplète, expliquer l'échec et corriger la cause |
| Structure | Colonnes manquantes, types incompatibles, identifiants répétés | Avant le calcul | Rejeter un fichier structurellement incompatible ; conserver un rapport d'erreurs |
| Qualité des valeurs | Proportions de cellules vides, montants invalides et catégories inconnues | À chaque fichier | Comparer à une référence saine ; vérifier une évolution métier ou un défaut de collecte |
| Profils et scores | Distributions d'ancienneté, contrats et scores ; part des clients signalés | À chaque fichier, avec synthèse périodique | Analyser un changement persistant, sans conclure immédiatement à une baisse de performance |
| Qualité prédictive | Rappel, précision, ROC-AUC et matrice de confusion | Lorsque la période cible est achevée et les résultats connus | Comparer par période et par version, avec les effectifs et l'incertitude |
| Utilité métier | Clients contactés, coût des contacts, départs observés, résultat de la campagne | Après observation de la campagne | Évaluer le bénéfice réel ; une prédiction correcte ne prouve pas une rétention réussie |

Une catégorie inconnue ne fait pas nécessairement échouer le pipeline actuel, grâce à `handle_unknown="ignore"`. Cela reste un signal à suivre : le système peut continuer à calculer tout en devenant moins adapté aux données.

### Règles d'alerte à définir

- **Blocage immédiat :** fichier illisible, colonne requise absente ou impossibilité d'associer les scores aux clients.
- **Alerte de données :** évolution inhabituelle du taux de valeurs manquantes ou de catégories inconnues. Le seuil serait fixé après observation d'une période saine, et non présenté comme une norme universelle.
- **Alerte de performance :** recul persistant sur plusieurs périodes dont les résultats sont complets, avec suffisamment de départs observés pour interpréter la mesure.
- **Action :** le responsable des données vérifie la collecte ; le responsable du modèle analyse les écarts ; l'équipe métier décide de poursuivre ou suspendre l'utilisation de la liste.

Les 78,3 % de rappel et 50,6 % de précision actuels sont des résultats de test historiques, pas des objectifs contractuels de production.

## 5. Quand et comment réentraîner ?

Un changement de distribution n'impose pas automatiquement un réentraînement. Il peut venir d'un fichier erroné, d'une offre nouvelle, de la saisonnalité ou d'une modification de la clientèle.

Le parcours proposé serait :

1. Identifier la cause de l'alerte et corriger d'abord les problèmes de données.
2. Constituer une nouvelle période d'entraînement avec des résultats clients suffisamment observés.
3. Comparer l'ancien et le nouveau modèle sur une période ultérieure réservée à l'évaluation.
4. Vérifier les métriques, le volume d'alertes et l'intérêt métier.
5. Faire valider le remplacement et conserver l'ancienne version pour pouvoir revenir en arrière.

Si une campagne de fidélisation modifie le comportement des clients contactés, elle modifie aussi les départs observés. Pour mesurer son efficacité, il faudrait un dispositif d'évaluation adapté, par exemple une comparaison contrôlée lorsque cela convient au contexte métier.

## 6. Texte oral (environ 90 secondes)

> Pour utiliser ce projet en entreprise, je proposerais un traitement hebdomadaire de fichiers clients. La démonstration charge le pipeline sauvegardé et l'applique à un lot sans réentraînement.
>
> La sortie serait une liste classée par score avec l'identifiant du client, la date du calcul et la version du modèle. L'équipe de fidélisation pourrait examiner les clients prioritaires selon sa capacité de contact.
>
> Avant une utilisation réelle, il faudrait définir précisément la période de départ à prédire et vérifier le modèle sur des données plus récentes. Le test historique actuel ne suffit pas à démontrer une anticipation des départs futurs.
>
> Pour le suivi, je contrôlerais immédiatement les erreurs de traitement, les valeurs manquantes, les nouvelles catégories et la distribution des scores. Une fois les départs réellement connus, je recalculerais le rappel, la précision et la matrice de confusion.
>
> En cas de dégradation persistante, j'analyserais d'abord la cause. Un nouveau modèle serait comparé à l'ancien avant remplacement. La surveillance automatisée en production reste à organiser.

## 7. Questions possibles du professeur

**Pourquoi sauvegarder le pipeline complet ?**

Pour appliquer exactement les transformations apprises à l'entraînement. Le modèle seul ne suffit pas si les colonnes encodées ou l'échelle des nombres changent.

**Peut-on surveiller le rappel tous les jours ?**

Seulement si les vrais départs correspondant à la période prévue sont déjà connus. Sans cette information, on peut suivre les entrées et les scores, mais pas calculer le rappel réel.

**Qu'est-ce qu'une dérive des données ?**

Un changement des données reçues par rapport à une référence, par exemple davantage de contrats mensuels. Cela mérite une analyse, mais ne prouve pas à lui seul que les prédictions sont devenues mauvaises.

**Pourquoi ne pas réentraîner automatiquement chaque semaine ?**

Les nouveaux résultats clients peuvent être incomplets et un problème peut venir de la collecte. Je proposerais un réentraînement justifié et comparé à une référence avant remplacement.

**Le score de 0,80 signifie-t-il 80 % de chances de partir ?**

Pas sans vérification de calibration sur des données représentatives. Dans ce projet, je le présente d'abord comme un score de classement.

**Le modèle réduit-il déjà le churn ?**

Non. Il détecte des profils associés au churn historique. Il faudrait tester une action de fidélisation et mesurer son efficacité pour démontrer une baisse des départs.

**Le système est-il déjà en ligne ?**

La publication du dashboard statique a réussi pour la V1. La prédiction et le suivi fonctionnent localement. Un service de production nécessiterait des contrôles d'accès, des règles de conservation des données et une validation temporelle.
