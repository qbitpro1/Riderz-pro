#!/usr/bin/env bash
# Puts origin/main live without taking the site down. Run on the server, detached:
#   nohup bash ~/riderzpro/deploy/release.sh >> ~/deploy-main.log 2>&1 < /dev/null &
# Then look for the RESULT line. "--again" rebuilds the version that is live, after a change in .env.
#
#   1. build the new version in its own folder while the old one keeps serving, or unpack one that was
#      built elsewhere and copied here (deploy/build-for-server.sh)
#   2. start it on port 3001 and check it; nginx uses 3001 only while 3000 is away ("backup")
#   3. move the main copy on port 3000 to the new version; visitors are on 3001 meanwhile
#   4. check 3000, then stop 3001
#
# Anything that fails before step 3 changes nothing for visitors. After it, the old build comes back.
# Database changes must stay append-only: for a minute both versions use the same database, and a
# version that is rolled back has already applied its changes.
# First time only: prepare the server (docs/DEPLOY.md, section 6). Rehearse changes to this script with
# scripts/test-release.sh, never on the server.
set -uo pipefail
LIVE="$HOME/riderzpro"
NEXT="$HOME/riderzpro-next"
KEEP="$HOME/riderzpro-before"
PHOTOS="$HOME/riderzpro-photos" # photos in the sizes screens ask for; every version uses this one folder
TRIES="${RELEASE_TRIES:-45}" # health checks, 2 seconds apart; the rehearsal waits less

stop() { echo "RESULT $1 $(date +%T)"; exit "${2:-1}"; }
# Without the lock (9): pm2's background process may start here and would hold the lock for ever.
pm() { pm2 "$@" 9>&- >/dev/null; }

# "grep >/dev/null", not "grep -q": -q stops reading early, and with pipefail that can look like a failure.
healthy() {
  for _ in $(seq 1 "$TRIES"); do
    curl -sf --max-time 5 "http://127.0.0.1:$1/api/health" | grep '"db":true' >/dev/null \
      && curl -sf --max-time 15 -o /dev/null "http://127.0.0.1:$1/" && return 0
    sleep 2
  done
  return 1
}
in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
drop_next() { pm delete riderzpro-next 2>/dev/null; }

# A new build starts without the photos the old one had already resized, and every visitor would wait for
# them again. So they live in one folder outside the builds, which never has to be copied either.
share_photos() {
  mkdir -p "$PHOTOS" "$1/.next/cache" && rm -rf "$1/.next/cache/images" && ln -s "$PHOTOS" "$1/.next/cache/images"
}
# The build without its cache: what the next build wants to reuse stays in its own folder.
copy_build() {
  local f
  mkdir -p "$2/.next" || return 1
  for f in "$1/.next"/*; do
    [ "${f##*/}" = cache ] || cp -a "$f" "$2/.next/" || return 1
  done
  share_photos "$2"
}

# After the switch has begun: back to the old build, whatever had been moved by then.
undo() {
  trap '' INT TERM HUP
  git -C "$LIVE" checkout -q -f -B main "$OLD"
  for d in .next node_modules; do
    [ -d "$KEEP/$d" ] || continue
    mv "$LIVE/$d" "$KEEP/$d-failed" 2>/dev/null
    mv "$KEEP/$d" "$LIVE/$d"
  done
  pm restart riderzpro
  if healthy 3000; then drop_next; stop "rolled-back"; fi
  stop "ROLLBACK-UNHEALTHY (3001 still serves the new version)"
}

# Everything is in one function, so bash has read all of it before git replaces this very file.
main() {
  exec 9> "$HOME/.release.lock"
  flock -n 9 || stop "another-release-is-running"
  echo "start $(date +%T)"

  # The new version, the copy that is moved in, and the old one kept for a rollback.
  DISK=$(df -Pm "$HOME" | awk 'NR==2{print $4}')
  [ "${DISK:-0}" -ge 5000 ] || stop "needs-5GB-free-disk (has ${DISK:-0} MB)"
  sudo nginx -T 2>/dev/null | grep -E '^[^#]*127\.0\.0\.1:3001 +backup +max_fails=0' >/dev/null || stop "nginx-has-no-backup-line"
  pm describe riderzpro 2>/dev/null || stop "pm2-has-no-riderzpro"
  # Left over from a release that was cut off. It may go only while the main copy is serving.
  if curl -sf --max-time 5 -o /dev/null http://127.0.0.1:3000/api/health; then drop_next; sleep 1; fi
  in_use 3001 && stop "port-3001-is-in-use"

  cd "$LIVE" || stop "no-live-folder"
  OLD=$(git rev-parse HEAD) || stop "no-live-folder"
  # "+": with a short history git can't see that a version more than 20 commits on is a newer one, and refuses.
  git fetch --depth 20 origin +main:refs/remotes/origin/main || stop "fetch-failed"
  NEW=$(git rev-parse origin/main)
  [ "$OLD" != "$NEW" ] || [ "${1:-}" = "--again" ] || stop "already-live ${NEW:0:7}" 0

  # A build made elsewhere (deploy/build-for-server.sh) saves this small server the hardest work of a release.
  BUILT="$HOME/riderzpro-build-$NEW.tar.gz"
  if [ ! -f "$BUILT" ]; then
    SWAP=$(free -m | awk '/^Swap:/{print $2}')
    [ "${SWAP:-0}" -ge 2900 ] || stop "needs-3GB-swap-or-a-ready-build (has ${SWAP:-0} MB)"
  fi

  # 1. The new version, in its own folder. Kept between releases so installing packages is quick.
  git worktree prune # forgets the folder if somebody deleted it
  if [ ! -e "$NEXT/.git" ]; then git worktree add --detach "$NEXT" "$NEW" || stop "folder-failed"; fi
  git -C "$NEXT" checkout -q --detach -f "$NEW" || stop "checkout-failed"
  install -m 600 "$LIVE/.env" "$NEXT/.env" || stop "settings-failed"
  if ! cmp -s "$NEXT/package-lock.json" "$NEXT/node_modules/.installed-lock"; then
    # The build needs the dev packages, even if this shell has NODE_ENV=production.
    (cd "$NEXT" && npm ci --include=dev --no-audit --no-fund && cp package-lock.json node_modules/.installed-lock) || stop "install-failed"
  fi
  if [ -f "$BUILT" ]; then
    rm -rf "$NEXT/.next" && tar -xzf "$BUILT" -C "$NEXT" || stop "ready-build-unreadable (nothing changed)"
    # Made from exactly this version and for this site's address, or it isn't used.
    SITE=$(sed -n 's/^NEXT_PUBLIC_SITE_URL=//p' "$LIVE/.env" | tail -1 | tr -d "\"'\r")
    [ "$(cat "$NEXT/.next/BUILT_FROM" 2>/dev/null)" = "$NEW $SITE" ] || stop "ready-build-is-for-another-version (nothing changed)"
  else
    (cd "$NEXT" && NODE_OPTIONS=--max-old-space-size=1800 nice -n 15 npm run build) || stop "build-failed (nothing changed)"
  fi
  # Pages that are open right now still ask for the old version's scripts. They stay for two weeks.
  if [ -d "$LIVE/.next/static" ]; then
    cp -a "$LIVE/.next/static/." "$NEXT/.next/static/" || stop "copy-failed (nothing changed)"
    find "$NEXT/.next/static" -type f -mtime +14 -delete
  fi
  share_photos "$NEXT" || stop "copy-failed (nothing changed)"

  # 2. Try it for real, next to the old one.
  (cd "$NEXT" && pm start npm --name riderzpro-next --kill-timeout 20000 -- start -- -H 127.0.0.1 -p 3001)
  if ! healthy 3001; then drop_next; stop "new-version-unhealthy (nothing changed)"; fi

  # 3. The main copy. While it restarts nginx sends everyone to 3001.
  rm -rf "${KEEP:?}"
  if ! { mkdir -p "$KEEP/ready" && copy_build "$NEXT" "$KEEP/ready" && cp -a "$NEXT/node_modules" "$KEEP/ready/node_modules"; }; then
    rm -rf "${KEEP:?}"
    drop_next
    stop "copy-failed (nothing changed)"
  fi
  trap undo INT TERM HUP
  pm stop riderzpro
  mv "$LIVE/.next" "$KEEP/.next" && mv "$LIVE/node_modules" "$KEEP/node_modules" || undo
  mv "$KEEP/ready/.next" "$LIVE/.next" && mv "$KEEP/ready/node_modules" "$LIVE/node_modules" || undo
  git checkout -q -f -B main "$NEW" || undo
  pm restart riderzpro --update-env || undo
  healthy 3000 || undo
  trap - INT TERM HUP

  # 4. Back to one copy.
  drop_next
  pm save
  rm -f "$HOME"/riderzpro-build-*.tar.gz
  stop "ok ${NEW:0:7}" 0
}

main "$@"
