# Conception — Chain Scoring Simulator

Le cahier des charges fait foi (stack, architecture, modèle de données, tests).
Ce document ne consigne que les arbitrages pris là où il est muet ou ambigu.

## Approches envisagées

| Approche | Avantage | Inconvénient |
|---|---|---|
| **Réducteur pur + contrôleur (retenue)** | Testable sans React, portable en Luau, transactions atomiques naturelles | Un peu plus de code de liaison |
| Store externe (Zustand, Redux Toolkit) | Liaison React plus courte | Dépendance non demandée, logique moins portable |
| Machine à états (XState) | Transitions explicites | Lourd pour ce volume, difficile à porter en Luau |

## Arbitrages

| Sujet | Décision |
|---|---|
| Arrêt manuel d'une manche | Les gains non sécurisés comptent dans « perdus à la clôture », avec le chrono (§7). L'historique garde la cause exacte. |
| Banque alors que le plafond est atteint | Refusée : rien n'est sécurisable. |
| Banque automatique alors que le plafond est atteint | La chaîne repart à zéro, les gains sont perdus sur plafond, aucune Banque n'est comptée. |
| « Dernière manche collective » | Case à cocher sur la manche prête. Précochée quand une élimination a ramené la table à 2 joueurs. |
| Série personnelle | Elle repart à zéro à chaque manche ; la partie retient la meilleure. |
| Ajout / suppression de joueurs | Avant la partie seulement. Ensuite : élimination, renommage, couleur, ordre. |
| Élimination | Entre deux manches, avec confirmation, et jamais en dessous de 2 actifs. |
| « Entre deux manches » | Après une manche terminée, tant que la suivante n'est pas démarrée. |
| Annulation | Multiniveau, sur la manche en cours, en pause. Les entrées annulées restent dans l'historique, barrées. |
| Double clic | Le second clic d'un même geste (`event.detail > 1`) est ignoré. Aucune temporisation propre à l'application. |
| Multiplicateurs | Entiers ≥ 1, pour que tous les montants restent entiers. |
| Comparer des équilibrages (§1) | Tableau comparatif des manches, plus une archive locale des parties terminées. |
| Actions ajoutées au type `GameAction` | Gestion des joueurs, premier joueur, manche finale, `TICK`, annulation. |
| CSV | Séparateur `;`, virgule décimale, UTF-8 avec BOM (Excel en français), cellules protégées contre l'injection de formules. |

## Découpage

- `src/domain/` : règles pures, sans React, DOM ni stockage. Le temps est passé en paramètre.
- `src/application/` : contrôleur, horloge injectée, sélecteurs, sauvegarde, export, import.
- `src/components/`, `src/hooks/` : affichage et saisie. Ils n'écrivent jamais de score.
