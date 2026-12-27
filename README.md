# Chain Scoring Simulator

Simulateur web du scoring à « chaîne » d'un jeu télévisé d'élimination. Le maître du jeu
pilote les réponses et la Banque ; il n'y a ni questions ni vote. Tout s'exécute dans le
navigateur, sans serveur ni compte.

## Installation et commandes

Node 22 ou plus récent.

```bash
npm install
```

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run test` | Tests unitaires, d'intégration et de composants (Vitest) |
| `npm run test:coverage` | Idem, avec couverture (seuil 80 %) |
| `npm run test:e2e` | Parcours utilisateur (Playwright, construit puis sert l'application) |
| `npm run typecheck` | TypeScript strict |
| `npm run build` | Build de production dans `dist/` |

Si Playwright réclame un navigateur : `npx playwright install chromium`.

## Mise en ligne sur GitHub Pages

Avec un compte GitHub gratuit, le dépôt doit être public (le code est alors visible de tous).

1. Créer un dépôt vide sur GitHub, avec la branche principale `main`.
2. Dans le dépôt, **Settings → Pages → Source** : choisir **GitHub Actions**.
3. Envoyer le contenu de ce dossier (il doit être à la racine du dépôt) :

   ```bash
   git init -b main
   git add .
   git commit -m "feat: version initiale"
   git remote add origin https://github.com/VOTRE-COMPTE/NOM-DU-DEPOT.git
   git push -u origin main
   ```

Le workflow `.github/workflows/deploy.yml` teste, construit et publie à chaque envoi sur `main`.
L'adresse est `https://VOTRE-COMPTE.github.io/NOM-DU-DEPOT/`. Toute personne qui a le lien peut
l'ouvrir ; chaque appareil garde sa propre partie.

## Utilisation

1. **Configurer** : de 2 à 20 participants (nom, couleur, ordre, premier joueur), puis les
   règles. Les règles modifiées s'appliquent avec « Appliquer les règles ».
2. **Jouer** : « Démarrer la partie », puis « Démarrer la manche » lance le chronomètre.
3. **Entre deux manches** : lire le bilan, éliminer un joueur (bouton sur sa carte), ajuster
   les réglages, choisir le premier joueur, préparer la manche suivante ou terminer la partie.
4. **Analyser** : onglets Statistiques, Graphiques, Historique, Comparaison et Données.

### Raccourcis clavier

| Touche | Action |
|---|---|
| Flèche droite | Bonne réponse |
| Flèche gauche | Mauvaise réponse |
| B | Banque |
| Espace | Démarrer, mettre en pause, reprendre |

Ils sont inactifs dans un champ de formulaire et quand une fenêtre est ouverte. Une touche
maintenue ne compte qu'une fois. Un clic à la souris ne prend pas le focus. En navigation au
clavier, un bouton ou un onglet qui a le focus garde ses touches : Espace l'active.

### Corriger une erreur

Mettre en pause, puis « Annuler la dernière action ». L'annulation peut se répéter jusqu'au
début de la manche. Le temps écoulé n'est pas rendu, et une manche close ne change plus.

## Sauvegarde

La partie est enregistrée dans `localStorage` à chaque action. Au rechargement, une manche
en cours revient **en pause**, au dernier temps enregistré. Une sauvegarde illisible est mise
de côté (`chain-scoring:save:corrompue`) et une partie neuve démarre. N'utilisez qu'un onglet
à la fois : deux onglets écrivent la même sauvegarde. Un onglet inactif n'écrase pas l'autre,
et l'application prévient quand la partie est modifiée ailleurs.

## Export et import

CSV (séparateur `;`, virgule décimale, UTF-8 avec BOM) : statistiques individuelles, collectives, historique.
JSON : partie complète ou configuration. Seule la configuration se réimporte.

## Organisation du code

```text
src/domain/        règles pures (ni React, ni DOM, ni stockage), référence pour un portage Luau
src/application/   contrôleur, sauvegarde, export, sélecteurs
src/components/    interface
src/hooks/         liaison React, raccourcis
e2e/               parcours Playwright
```

Toute modification du score passe par `reduceGame(état, action, maintenant)`
(`src/domain/game/game-reducer.ts`).

## Documentation

- [Règles de scoring](docs/regles-scoring.md)
- [Modèle statistique](docs/modele-statistique.md)
- [Arbitrages de conception](docs/conception.md)
