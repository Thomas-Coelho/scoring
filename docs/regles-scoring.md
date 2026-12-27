# Règles de scoring

## La chaîne

Le niveau 0 vaut 0 point. Le niveau *n* vaut la *n*-ième valeur de l'échelle ; les valeurs ne
se cumulent pas. Échelle par défaut : 100, 200, 500, 1 000, 2 000, 3 000, 5 000, 10 000.

| Action | Chaîne | Banque de manche | Tour |
|---|---|---|---|
| Bonne réponse | monte d'un niveau | inchangée | joueur suivant |
| Mauvaise réponse | revient à 0 | inchangée | joueur suivant |
| Banque | revient à 0 | + montant sécurisé | **même joueur** |

La Banque n'est pas une question. Elle est refusée sans gains potentiels, ou quand la banque
de manche a atteint le plafond.

## Dernier niveau

- **Banque automatique activée** : la chaîne complète est sécurisée et attribuée à celui qui
  la termine.
- **Désactivée** : la chaîne reste au maximum. Une bonne réponse de plus compte dans les
  statistiques, sans rien générer.

## Plafond

`sécurisé = min(potentiel, plafond − banque)`

L'excédent est « perdu sur plafond » ; aucun joueur n'en est tenu pour responsable. Les
contributions sont sécurisées dans l'ordre où elles ont été générées. Avec l'arrêt
automatique, la manche se termine dès le plafond atteint ; sinon on continue à répondre, sans
pouvoir sécuriser davantage.

## Chronomètre et fin de manche

Durée de la manche *n* : `max(minimum, initiale − (n − 1) × réduction)`, soit par défaut 90 s,
80 s, … jusqu'à 30 s. Le temps est mesuré par `performance.now()` et ne s'écoule pas en pause.

Une manche finit par expiration, plafond atteint ou arrêt manuel. Dans les trois cas :

1. les gains potentiels sont perdus, sans pénaliser un joueur ;
2. la banque de manche × le multiplicateur rejoint la cagnotte, une seule fois ;
3. les statistiques sont figées.

Une action qui arrive après l'expiration est refusée, même si l'écran n'a pas encore
rafraîchi le chronomètre.

## Multiplicateurs

×1 par manche, ×3 pour la « dernière manche collective ». La case est proposée cochée quand
une élimination a ramené la table à 2 joueurs ; le maître du jeu peut la changer tant que la
manche n'est pas démarrée. Les multiplicateurs sont des entiers et ne s'appliquent qu'à la
cagnotte et à la « contribution sécurisée × multiplicateur ».

## Actions refusées

Sans aucune modification de l'état : action déjà traitée, visant un ancien tour ou une
ancienne manche, en pause, après expiration, Banque sans gains, seconde clôture, élimination
pendant une manche, départ avec moins de 2 joueurs actifs, configuration invalide, montant
dépassant la capacité numérique.

## Exemple de référence

Joueurs A à D. A, B, C répondent juste (500 en jeu) ; D met en banque (500) puis répond
juste ; A juste ; B faux (200 perdus) ; C et D justes ; A met en banque (700) puis répond
faux. Résultat : 900 générés, 700 sécurisés, 200 perdus, cagnotte 700. Ce scénario est le
test `src/domain/game/reference-scenario.test.ts`.
