#!/bin/sh
# Usage : docker compose exec backup /restore.sh /backups/defis-AAAAMMJJ-HHMMSS.sql.gz
set -eu
FILE="${1:?Indiquez le fichier de sauvegarde}"
gunzip -c "$FILE" | psql -h db -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1
echo "Restauration terminée depuis $FILE"
