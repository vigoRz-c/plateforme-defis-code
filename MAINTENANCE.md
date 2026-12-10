# Guide de maintenance

## Avant chaque mise en production

La CI GitHub Actions (`.github/workflows/ci.yml`) se lance à chaque push et pull request sur `main` :

1. **Tests** : les tests unitaires et d'intégration (`npm test`).
2. **PostgreSQL** : migrations et contenus initiaux sur un vrai PostgreSQL, démarrage du serveur et vérification de `/api/health`.
3. **Docker** : validation des fichiers Compose et construction de l'image.

On ne déploie que si les trois tâches sont vertes. En cas d'échec, GitHub envoie un e-mail au compte qui a poussé le commit.

## Déployer une nouvelle version

```bash
git pull
docker compose up -d --build
docker compose ps            # tous les services doivent être "Up", l'appli "healthy"
```

Les migrations SQL s'appliquent automatiquement au démarrage de l'application (table `schema_migrations`).

## Mode maintenance

Dans **Administration › Monitoring**, l'interrupteur « Verrouiller l'application » bloque l'accès aux élèves (réponse 503 et page de maintenance). Les administrateurs gardent l'accès.

## Sauvegardes et restauration

- Une sauvegarde compressée est créée toutes les 24 h dans `./backups` et gardée 7 jours (`BACKUP_RETENTION_DAYS`).
- Restaurer une sauvegarde :

```bash
docker compose exec backup /restore.sh /backups/defis-AAAAMMJJ-HHMMSS.sql.gz
```

Pensez à verrouiller l'application avant une restauration.

## Ajouter une migration

Créer `src/db/migrations/00X_description.sql`. Les fichiers sont appliqués une seule fois, dans l'ordre du nom.

## Surveiller

- **Administration › Monitoring** : mémoire, requêtes, erreurs, file d'exécution, cache.
- **Administration › Journal** : connexions, créations et suppressions.
- Logs : `docker compose logs -f app`.

## Mettre à jour les dépendances

```bash
npm outdated
npm update
npm audit
npm test
```
