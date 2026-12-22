#!/usr/bin/env bash
# Puts origin/main live without taking the site down. Run on the server, detached:
#   nohup bash ~/riderzpro/deploy/release.sh >> ~/deploy-main.log 2>&1 < /dev/null &
# Then look for the RESULT line.
#
#   1. build the new version in its own folder while the old one keeps serving
#   2. start it on port 3001 and check it; nginx uses 3001 only while 3000 is away ("backup")
#   3. move the main copy on port 3000 to the new version; visitors are on 3001 meanwhile
#   4. check 3000, then stop 3001
#
# Anything that fails before step 3 changes nothing for visitors. After it, the old build comes back.
# Database changes must stay append-only: for a minute both versions use the same database.
# First time only: install deploy/nginx (it has the "backup" line) and give the server 3 GB of swap,
# because the build now shares its memory with the running site.
set -uo pipefail
LIVE="$HOME/riderzpro"
NEXT="$HOME/riderzpro-next"
stop() { echo "RESULT $1 $(date +%T)"; exit "${2:-1}"; }

exec 9> "$HOME/.release.lock"
flock -n 9 || stop "another-release-is-running"
echo "start $(date +%T)"

SWAP=$(free -m | awk '/^Swap:/{print $2}')
[ "${SWAP:-0}" -ge 2900 ] || stop "needs-3GB-swap (has ${SWAP:-0} MB)"
sudo nginx -T 2>/dev/null | grep -q '127.0.0.1:3001 backup' || stop "nginx-has-no-backup-line"
curl -sf --max-time 5 http://127.0.0.1:3001/api/health >/dev/null && stop "port-3001-is-in-use"

healthy() { for _ in $(seq 1 45); do curl -sf --max-time 5 "http://127.0.0.1:$1/api/health" | grep -q '"db":true' && return 0; sleep 2; done; return 1; }

cd "$LIVE" || stop "no-live-folder"
OLD=$(git rev-parse HEAD)
git fetch --depth 20 origin main:refs/remotes/origin/main || stop "fetch-failed"
NEW=$(git rev-parse origin/main)
[ "$OLD" != "$NEW" ] || [ "${1:-}" = "--again" ] || stop "already-live ${NEW:0:7}" 0

# 1. The new version, in its own folder. Kept between releases so installing packages is quick.
if [ ! -e "$NEXT/.git" ]; then git worktree add --detach "$NEXT" "$NEW" || stop "folder-failed"; fi
git -C "$NEXT" checkout -q --detach -f "$NEW" || stop "checkout-failed"
install -m 600 "$LIVE/.env" "$NEXT/.env" || stop "settings-failed"
if ! cmp -s "$NEXT/package-lock.json" "$NEXT/node_modules/.installed-lock"; then
  (cd "$NEXT" && npm ci --no-audit --no-fund && cp package-lock.json node_modules/.installed-lock) || stop "install-failed"
fi
(cd "$NEXT" && NODE_OPTIONS=--max-old-space-size=1800 nice -n 15 npm run build) || stop "build-failed (nothing changed)"

# 2. Try it for real, next to the old one.
pm2 delete riderzpro-next >/dev/null 2>&1
(cd "$NEXT" && pm2 start npm --name riderzpro-next -- start -- -H 127.0.0.1 -p 3001 >/dev/null)
if ! healthy 3001; then pm2 delete riderzpro-next >/dev/null; stop "new-version-unhealthy (nothing changed)"; fi

# 3. The main copy. While it restarts nginx sends everyone to 3001.
KEEP="$HOME/riderzpro-before"
mkdir -p "$KEEP"
undo() {
  git -C "$LIVE" checkout -q -f -B main "$OLD"
  [ -d "$KEEP/.next" ] && { mv "$LIVE/.next" "$KEEP/.next-failed" 2>/dev/null; mv "$KEEP/.next" "$LIVE/.next"; }
  [ -d "$KEEP/node_modules" ] && { mv "$LIVE/node_modules" "$KEEP/node_modules-failed" 2>/dev/null; mv "$KEEP/node_modules" "$LIVE/node_modules"; }
  pm2 restart riderzpro >/dev/null
  if healthy 3000; then pm2 delete riderzpro-next >/dev/null; stop "rolled-back"; fi
  stop "ROLLBACK-UNHEALTHY (3001 still serves the new version)"
}
rm -rf "${KEEP:?}/.next" "${KEEP:?}/.next-failed" "${KEEP:?}/node_modules" "${KEEP:?}/node_modules-failed" "${KEEP:?}/ready"
mkdir "$KEEP/ready"
cp -a "$NEXT/.next" "$KEEP/ready/.next" && cp -a "$NEXT/node_modules" "$KEEP/ready/node_modules" || { pm2 delete riderzpro-next >/dev/null; stop "copy-failed (nothing changed)"; }
pm2 stop riderzpro >/dev/null
mv "$LIVE/.next" "$KEEP/.next" && mv "$LIVE/node_modules" "$KEEP/node_modules" || undo
mv "$KEEP/ready/.next" "$LIVE/.next" && mv "$KEEP/ready/node_modules" "$LIVE/node_modules" || undo
git checkout -q -f -B main "$NEW" || undo
pm2 restart riderzpro --update-env >/dev/null || undo
healthy 3000 || undo

# 4. Back to one copy.
pm2 delete riderzpro-next >/dev/null
pm2 save >/dev/null
stop "ok ${NEW:0:7}" 0
