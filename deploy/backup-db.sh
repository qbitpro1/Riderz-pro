#!/usr/bin/env bash
# Daily copy of the live database into ~/db-backups (cron, see docs/DEPLOY.md). Keeps 14 days of its
# own daily-*.dump files and never touches any other file there. The connection string is read from
# .env and never printed.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
DIR="$HOME/db-backups"
mkdir -p "$DIR"
URL=$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//')
OUT="$DIR/daily-$(date -u +%F).dump"
pg_dump "$URL" -Fc -f "$OUT.part"
pg_restore --list "$OUT.part" >/dev/null   # readable, or it doesn't count
mv "$OUT.part" "$OUT"
find "$DIR" -maxdepth 1 -name 'daily-*.dump' -mtime +14 -delete
echo "$(date -u +%FT%TZ) backup ok $(du -h "$OUT" | cut -f1)"
