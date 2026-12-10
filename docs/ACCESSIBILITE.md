# Audit d'accessibilité

**Outil** : axe-core 4 (règles WCAG 2.0, 2.1 et 2.2 niveaux A et AA, plus les bonnes pratiques).
**Périmètre** : 23 pages (accueil, connexion, inscription, mot de passe oublié, thèmes, fiche de cours, défis code / QCM / SQL, dashboard, classement, profil, révision, recherche, pages légales et les 8 onglets d'administration), chacune en mode clair et en mode sombre, soit 46 audits.

## Résultat

| | Avant | Après |
|---|---|---|
| Contraste insuffisant (grave) | 158 éléments sur 30 audits | 0 |
| En-tête de tableau vide (mineur) | 4 | 0 |
| Règles vérifiées sans erreur | | 1 620 |

## Corrections

- **Contrastes** : les liens et boutons à contour de Bootstrap n'atteignaient pas le ratio 4,5:1 (bleu `#0d6efd` sur gris clair : 4,26 ; boutons en mode sombre : 3,1 à 3,4). Les couleurs sont assombries en mode clair et éclaircies en mode sombre dans `public/css/app.css`.
- **Tableaux d'administration** : la colonne des boutons a un intitulé « Actions » lu par les lecteurs d'écran.

## Déjà en place

- Lien « Aller au contenu » au début de chaque page, focus déplacé sur le contenu à chaque changement de page.
- Contour de focus visible (3 px) sur tous les éléments.
- Tous les champs ont un `label` ; les erreurs ont `role="alert"`, les résultats de correction `aria-live="polite"`.
- Barres de progression avec `aria-valuenow` ; bouton favori avec `aria-pressed` ; fil d'Ariane avec `aria-current`.
- Les niveaux de difficulté ne reposent pas que sur la couleur : le texte « Facile / Moyen / Difficile » est toujours affiché.
- Animations désactivées si l'utilisateur a demandé `prefers-reduced-motion`.
- Langue de la page (`lang`) mise à jour quand on change de langue.

## Refaire l'audit

```bash
A11Y_AUDIT=1 PORT=3002 node src/dev-memory.js
```

Puis, dans la console du navigateur sur http://localhost:3002, charger `/__axe.js` et lancer `axe.run()`. Le script `/__axe.js` n'est servi qu'en mode audit de la démo, jamais en production.
