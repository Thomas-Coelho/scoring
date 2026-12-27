# Modèle statistique

## Deux axes pour les mêmes points

**Générer** (faire monter la chaîne) et **sécuriser** (appuyer sur Banque) sont deux analyses
d'un même montant. Ils ne s'additionnent jamais.

| Action | Potentiel | A généré | B généré | C généré | D banqué |
|---|---|---|---|---|---|
| A juste | 100 | 100 | | | |
| B juste | 200 | | 100 | | |
| C juste | 500 | | | 300 | |
| D Banque | 0 | | | | 500 |

La banque collective gagne 500, pas 1 000.

## Contributions

Le moteur garde la part de chacun dans la chaîne. Chaque part finit dans un seul état :

`généré = contribution sécurisée + contribution perdue + contribution en attente`

Sur une mauvaise réponse, le fautif reçoit tout le montant en « points perdus », et chaque
auteur voit sa part en « contribution perdue ».

## Par joueur

| Statistique | Calcul |
|---|---|
| Questions résolues | bonnes + mauvaises |
| Réussite, échec | part des questions ; « — » sans réponse |
| Temps moyen | temps de jeu actif des tours résolus / questions (pauses exclues) |
| Meilleure série | bonnes réponses personnelles d'affilée dans une même manche |
| Banques | manuelles + automatiques |
| Banque moyenne | total banqué / nombre de Banques |
| Sécurisée × mult. | contribution sécurisée après le multiplicateur de sa manche |

Sauf la dernière, les valeurs sont en points bruts, pour comparer les manches entre elles.
Seules les données brutes sont stockées ; taux, moyennes et totaux sont recalculés.

## Collectif

| Statistique | Calcul |
|---|---|
| Perdus sur erreur | chaînes détruites par une mauvaise réponse |
| Perdus à la clôture | gains non sécurisés au chrono ou à l'arrêt manuel |
| Perdus sur plafond | excédent non sécurisable |
| Efficacité | points sécurisés / points générés |
| Objectif atteint | banque / plafond (somme des manches pour la partie) |
| Points par minute | points sécurisés / temps de jeu actif |
| Chaîne maximale | plus haut niveau atteint, hors actions annulées |

Identité vérifiée à chaque transition des tests :

`générés = sécurisés + perdus (erreur + clôture + plafond) + en attente`

## Classements

Chaque colonne du tableau se trie indépendamment. Aucune note globale n'est calculée.
