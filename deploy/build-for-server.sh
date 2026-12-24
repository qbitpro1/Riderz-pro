#!/usr/bin/env bash
# Builds origin/main on this computer and copies the result to the server, where deploy/release.sh uses it.
# The live server is small: building there takes many minutes and slows the site.
#
#   bash deploy/build-for-server.sh <ssh target> [ssh options]      e.g. user@host -i key.pem
#   bash deploy/build-for-server.sh --only-build <folder>           just make the file
#
# It works in a temporary copy, so nothing you are editing gets in, and reads no .env. Settings that are fixed
# in a build are the site's address (SITE_URL, default https://riderzpro.com), CSP_MODE and NEXT_PUBLIC_*: set
# those in this shell exactly as in the server's .env. Node must have the server's major version (NODE_MAJOR).
set -euo pipefail
SITE_URL="${SITE_URL:-https://riderzpro.com}"
REF="${REF:-origin/main}"
cd "$(dirname "$0")/.."
[ $# -ge 1 ] || { sed -n '2,12p' "$0"; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" = "${NODE_MAJOR:-22}" ] || { echo "Use Node ${NODE_MAJOR:-22}, the server's version (this is $(node -v)), e.g. npx -y -p node@22 bash $0 ..."; exit 1; }
[ "$REF" != origin/main ] || git fetch -q origin main
COMMIT=$(git rev-parse "$REF")
WORK=$(mktemp -d "${TMPDIR:-/tmp}/riderzpro-build.XXXXXX")
trap 'rm -rf "${WORK:?}"' EXIT
FILE="riderzpro-build-$COMMIT.tar.gz"
echo "building ${COMMIT:0:7} for $SITE_URL"
mkdir "$WORK/src"
git archive "$COMMIT" | tar -x -C "$WORK/src"
cd "$WORK/src"
npm ci --include=dev --no-audit --no-fund >/dev/null
# A clean set of variables: a key or setting of this computer must not end up in the site.
FIXED=()
while IFS= read -r line; do FIXED+=("$line"); done < <(env | grep -E '^(CSP_MODE|NEXT_PUBLIC_[A-Z0-9_]+)=' | grep -v '^NEXT_PUBLIC_SITE_URL=' || true)
[ ${#FIXED[@]} -eq 0 ] || printf 'with %s\n' "${FIXED[@]}"
env -i PATH="$PATH" HOME="$HOME" LANG="${LANG:-en_US.UTF-8}" CI=1 NEXT_TELEMETRY_DISABLED=1 ${FIXED[@]+"${FIXED[@]}"} NEXT_PUBLIC_SITE_URL="$SITE_URL" npm run build
printf '%s %s' "$COMMIT" "$SITE_URL" > .next/BUILT_FROM
# Without the Mac's own file labels: the server's tar would warn about every file.
COPYFILE_DISABLE=1 tar --no-xattrs --exclude '.next/cache' -czf "$WORK/$FILE" .next
if [ "$1" = --only-build ]; then
  mkdir -p "$2" && mv "$WORK/$FILE" "$2/" && echo "RESULT built $2/$FILE"
  exit
fi
TARGET=$1
shift
# Under another name first, so release.sh never sees half a file.
scp -q "$@" "$WORK/$FILE" "$TARGET:$FILE.part"
ssh "$@" "$TARGET" "mv '$FILE.part' '$FILE'"
echo "RESULT copied $FILE. Now run deploy/release.sh on the server."
