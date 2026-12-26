#!/bin/sh
# Nightly database backup. Keeps the last 14 days.
# Cron (as root):  15 3 * * * /opt/brainboxreviews/deploy/backup.sh >> /var/log/brainbox-backup.log 2>&1
set -eu
# Backups hold customer emails and store access tokens: only root may read them.
umask 077
cd "$(dirname "$0")"
mkdir -p backups
file="backups/brainbox-$(date +%Y%m%d-%H%M).sql.gz"
docker compose -f docker-compose.yml exec -T db pg_dump -U brainbox brainbox | gzip > "$file"
find backups -name 'brainbox-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) backup ok: $file ($(du -h "$file" | cut -f1))"
