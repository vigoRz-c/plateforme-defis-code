#!/bin/sh
set -eu
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
mkdir -p /backups
while true; do
  FILE="/backups/defis-$(date +%Y%m%d-%H%M%S).sql.gz"
  if pg_dump -h db -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > "$FILE.part"; then
    mv "$FILE.part" "$FILE"
    echo "Sauvegarde créée : $FILE"
  else
    echo "Échec de la sauvegarde" >&2
  fi
  find /backups -name 'defis-*' -mtime +"$RETENTION_DAYS" -delete
  sleep "$INTERVAL"
done
