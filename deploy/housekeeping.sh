#!/usr/bin/env bash
# Hourly clean-up (cron): releases unpaid orders and uncollected counter orders, clears expired
# sessions and codes, sends shops their daily summary. The secret goes through stdin, not the
# command line, so it never shows in the process list.
set -euo pipefail
cd "$(dirname "$0")/.."
SECRET=$(grep -E '^CRON_SECRET=' .env | head -1 | cut -d= -f2- | sed -e 's/^["'\'']//' -e 's/["'\'']$//')
printf 'Authorization: Bearer %s' "$SECRET" | curl -fsS --max-time 120 -H @- http://127.0.0.1:3000/api/cron/housekeeping
echo " $(date -u +%FT%TZ)"
