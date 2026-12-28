#!/usr/bin/env bash
# Switches "Continue with Google" on (or off). Run on the server, by whoever has the two values from Google
# (mobile/store/google-sign-in-setup.md, step 3):
#
#   bash ~/riderzpro/deploy/google-keys.sh          asks for the client ID and the secret
#   bash ~/riderzpro/deploy/google-keys.sh --off    empties both
#
# The secret isn't shown while it is typed, isn't printed, and never stands in a command line. Google is asked
# whether the two belong together before anything is saved. The site restarts (a few seconds of the maintenance
# page); if it doesn't come back, the old settings do.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "There is no .env here: run this on the server."; exit 1; }
SITE=$(sed -n 's/^NEXT_PUBLIC_SITE_URL=//p' .env | tail -1 | tr -d "\"'\r")
SITE=${SITE%/} # as the site itself does
TOKEN_URL="${GOOGLE_TOKEN_URL:-https://oauth2.googleapis.com/token}" # another address only in a rehearsal
ID='' SECRET=''

if [ "${1:-}" != --off ]; then
  [ "$SITE" = https://riderzpro.com ] || echo "Note: NEXT_PUBLIC_SITE_URL is \"$SITE\". Google must know $SITE/api/auth/google/callback."
  read -rp 'Client ID (ends .apps.googleusercontent.com): ' ID
  read -rsp 'Client secret (starts GOCSPX-, stays hidden): ' SECRET; echo
  ID=$(printf %s "$ID" | tr -d '[:space:]') SECRET=$(printf %s "$SECRET" | tr -d '[:space:]')
  [[ $ID =~ ^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$ ]] || { echo "That is not a client ID. Nothing was changed."; exit 1; }
  [[ $SECRET =~ ^[A-Za-z0-9_-]{20,100}$ ]] || { echo "That is not a client secret. Nothing was changed."; exit 1; }

  # A made-up code: Google refuses the code when the pair is right, and the client itself when it is wrong.
  ANSWER=$(printf 'client_id=%s&client_secret=%s&grant_type=authorization_code&code=check&redirect_uri=%s/api/auth/google/callback' "$ID" "$SECRET" "$SITE" \
    | curl -s --max-time 15 --data @- "$TOKEN_URL" || true)
  case "$ANSWER" in
    *invalid_client* | *unauthorized_client*) echo "Google doesn't know this ID and secret together. Copy both again. Nothing was changed."; exit 1 ;;
    *invalid_grant* | *redirect_uri_mismatch*) echo "Google knows this ID and secret." ;;
    *) echo "Google could not be asked just now. Nothing was changed: please try again."; exit 1 ;;
  esac
fi

OLD=$(mktemp) NEW=$(mktemp .env.new.XXXXXX)
trap 'rm -f "$OLD" "$NEW"' EXIT
cat .env > "$OLD"
rest() { grep -vE '^GOOGLE_CLIENT_(ID|SECRET)=' "$1" || true; }
{ rest .env; printf 'GOOGLE_CLIENT_ID=%s\nGOOGLE_CLIENT_SECRET=%s\n' "$ID" "$SECRET"; } > "$NEW"
[ "$(rest "$OLD")" = "$(rest "$NEW")" ] || { echo "The other settings would have changed. Nothing was changed."; exit 1; }
mv "$NEW" .env

restart() {
  pm2 restart riderzpro >/dev/null || return 1
  for _ in $(seq 1 "${TRIES:-45}"); do
    sleep 1
    curl -sf --max-time 5 http://127.0.0.1:3000/api/health | grep '"db":true' >/dev/null && return 0
  done
  return 1
}
if ! restart; then
  cat "$OLD" > .env
  restart && echo "The site didn't start with the new settings. The old ones are back." || echo "THE SITE IS DOWN: look at pm2 logs riderzpro"
  exit 1
fi
SHOWN=$(curl -s --max-time 10 -H 'X-Riderzpro-App: android/1.0.0' http://127.0.0.1:3000/api/app/v1/config | grep -oE '"google":("[^"]*"|null)' || true)
if [ -n "$ID" ] && [ "$SHOWN" = "\"google\":\"$ID\"" ]; then echo "Done: the button is on. Sign in once at $SITE/account/sign-in to try it."
elif [ -z "$ID" ] && [ "$SHOWN" = '"google":null' ]; then echo "Done: the button is off."
else echo "The settings are saved, but the site says something else (${SHOWN:-nothing}). Try: pm2 restart riderzpro"; exit 1; fi
