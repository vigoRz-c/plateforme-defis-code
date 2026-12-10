# CodeDéfis : plateforme de défis de code

Projet de Programmation Avancée (BUT 3, groupe G1). Une plateforme d'apprentissage où l'on lit une fiche de cours, voit un exemple, relève des QCM et des défis de code corrigés automatiquement, affronte un boss pour valider la notion, gagne des points et des badges, et obtient un certificat par thème.

## Démarrage rapide

### Démo sans installation de base (données en mémoire)

```bash
npm install
npm run dev:memory
```

Ouvrir http://localhost:3000. Un compte administrateur de démo est créé (`admin@demo.local` / `admindemo123`). Les données sont perdues à l'arrêt.

### Avec Docker (PostgreSQL, nginx, sauvegardes)

```bash
cp .env.example .env      # puis changer tous les mots de passe et JWT_SECRET
docker compose up -d --build
```

Ouvrir http://localhost:8080.

| Environnement | Commande |
|---|---|
| Production | `docker compose up -d --build` |
| Développement (rechargement à chaud, base exposée) | `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build` |
| Tests | `docker compose -f docker-compose.test.yml run tests` ou `npm test` |

## Fonctionnalités

**Apprentissage** : 4 thèmes (Web, Programmation, SQL, Réseau) et 15 sous-thèmes, fiche de cours et exemple de code avant chaque défi, parcours conseillé, révision des défis anciens, défi aléatoire par niveau, recherche.

**Défis** : trois types (code JavaScript, requête SQL, QCM), niveaux de difficulté en couleur (vert, orange, rouge), défis chronométrés, boss de fin de notion, indices qui retirent des points, historique des tentatives, favoris, signalements.

**Points** : base selon la difficulté (10 / 20 / 40, ×2 pour un boss), multipliée par un facteur de rapidité pour les défis chronométrés et par un facteur de temps d'exécution, moins la pénalité d'indice. Seul le meilleur score de chaque défi compte au classement.

**Motivation** : dashboard (points, niveau, rang, série de jours, progression par thème, notions en cours), classement, badges, certificats vérifiables par code, partage de progression.

**Administration** : utilisateurs et rôles, créateur de défis sans modifier le code, statistiques par défi (trop facile ou trop difficile), signalements, certificats délivrés, traductions modifiables, verrouillage de l'application, journal des actions, monitoring (mémoire, requêtes, file d'exécution, cache).

**Interface** : HTML, CSS, JavaScript et Bootstrap, responsive, mode sombre, français et anglais, PWA installable avec leçons consultables hors ligne, navigation au clavier, lien d'évitement, contrastes et `aria-live` pour les résultats.

## Architecture

```
public/               Interface (application monopage, Bootstrap, service worker)
src/app.js            Application Express (sécurité, routes, fichiers statiques)
src/routes/           API : auth, apprentissage, dashboard, admin, traductions
src/services/runner/  Correction automatique isolée (JS, SQL, QCM), file d'attente et cache
src/services/         Points, badges, certificats, journal, réglages, monitoring
src/db/               Migrations SQL, contenus initiaux
docker/               nginx, sauvegarde et restauration
tests/                Tests unitaires et d'intégration (node:test, supertest, pg-mem)
```

### Exécution du code des élèves

- Chaque soumission JavaScript tourne dans un **processus enfant séparé**, sans variables d'environnement, avec une **limite mémoire** (`--max-old-space-size`), une **limite de temps** par test et la génération de code depuis des chaînes désactivée (`eval`, `Function`).
- Le code s'exécute dans un contexte `vm` vide : pas de `require`, pas de `process`, pas d'accès au réseau ou aux fichiers.
- Les requêtes SQL tournent sur une base **en mémoire créée pour chaque correction** (pg-mem). Seul un `SELECT` unique est accepté : la vraie base n'est jamais touchée.
- Une **file d'attente** limite le nombre de corrections simultanées et un **cache LRU** évite de recalculer une même soumission.
- En production, le conteneur de l'application est en lecture seule, sans privilèges, avec un plafond de CPU et de mémoire.

### Sécurité

- Requêtes SQL toutes paramétrées (pas d'injection), validation de chaque entrée.
- Mots de passe hachés avec bcrypt, jeton JWT dans un cookie `HttpOnly`, `SameSite=Strict`, `Secure` en production.
- Contrôle d'accès par rôle (visiteur, utilisateur, administrateur).
- Anti-DDoS : limitation de débit dans nginx (par IP, plus stricte sur la connexion) et dans l'application, tailles de requête et délais limités.
- En-têtes de sécurité avec helmet (CSP stricte sans script inline).
- RGPD : un seul cookie strictement nécessaire, export des données et suppression du compte depuis le profil, pages légales.

### Scalabilité

L'application est sans état (session dans le JWT) : on peut lancer plusieurs instances derrière nginx avec `docker compose up -d --scale app=3`. La base reste unique ; le cache de correction est propre à chaque instance.

### Sauvegardes

Le service `backup` fait un `pg_dump` compressé toutes les 24 h dans `./backups` et garde 7 jours. Restauration :

```bash
docker compose exec backup /restore.sh /backups/defis-AAAAMMJJ-HHMMSS.sql.gz
```

## Tests

```bash
npm test
```

61 tests : calcul des points, séries et certificats ; isolation de l'exécution (boucle infinie, mémoire, accès à `process`, SQL en écriture) ; authentification, hachage, récupération de mot de passe, injection, limitation de débit, en-têtes ; défis, correction, classement, badges, certificats, RGPD ; administration, verrouillage, traductions, monitoring, journal.

## Équipe

Projet réalisé en équipe dans le cadre du BUT Informatique.
