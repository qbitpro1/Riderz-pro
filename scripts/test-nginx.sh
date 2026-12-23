#!/usr/bin/env bash
# Tries the files of deploy/nginx on this computer: bash scripts/test-nginx.sh
#
# Real nginx in a throwaway folder, with a few lines of Node as the app. Checks compression, the photo
# cache, the queue for new photos, the sign-in limit and the headers the app relies on. Uses ports 3009,
# 3196 and 8089, which must be free. Nothing outside the folder is touched.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
command -v nginx >/dev/null || { echo "nginx is needed for this test"; exit 2; }
APP="${TEST_APP_PORT:-3196}"
for p in 3009 "$APP" 8089; do (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null && { echo "port $p is in use: not started"; exit 2; }; done
T=$(mktemp -d "${TMPDIR:-/tmp}/nginx-test.XXXXXX")
FAILED=0; NODE=
finish() { [ -n "$NODE" ] && kill "$NODE" 2>/dev/null; nginx -p "$T" -c "$T/nginx.conf" -s stop 2>/dev/null; [ "$FAILED" = 0 ] && rm -rf "$T" || echo "Left for a look: $T"; }
trap finish EXIT
mkdir -p "$T/snippets" "$T/logs" "$T/cache"

cp "$ROOT/deploy/nginx/proxy.conf" "$T/snippets/riderzpro-proxy.conf"
sed "s#/var/www/#$T/#g" "$ROOT/deploy/nginx/locations.conf" > "$T/snippets/riderzpro-locations.conf"
sed "s#/var/cache/nginx/#$T/cache/#" "$ROOT/deploy/nginx/http.conf" > "$T/http.conf"
sed -e "s/127.0.0.1:3000 /127.0.0.1:$APP /" -e '/127.0.0.1:3001 /d' -e 's/listen 80 default_server/listen 127.0.0.1:8089/' "$ROOT/deploy/nginx/riderzpro.conf" > "$T/site.conf"
echo "error_log $T/logs/error.log; pid $T/nginx.pid; events {} http { access_log off; include $T/http.conf; include $T/site.conf; }" > "$T/nginx.conf"

cat > "$T/app.js" <<'JS'
let photos = 0, busy = 0, most = 0;
require("http").createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  if (u.pathname === "/_next/image") {
    photos++; busy++; most = Math.max(most, busy);
    return setTimeout(() => {
      busy--;
      const w = u.searchParams.get("w");
      if (w === "1") { r.writeHead(400); return r.end("no"); }
      if (w === "2") { r.writeHead(308, { location: q.headers["x-forwarded-proto"] + "://" + q.headers.host + "/new" }); return r.end(); }
      r.writeHead(200, { "content-type": q.headers.accept, "cache-control": "public, max-age=2592000, must-revalidate", vary: "Accept" });
      r.end("photo " + w);
    }, 60);
  }
  if (u.pathname === "/count") return r.end(JSON.stringify({ photos, most }));
  if (u.pathname === "/headers" || u.pathname === "/api/headers") { r.writeHead(200, { "content-type": "application/json" }); return r.end(JSON.stringify(q.headers)); }
  const type = { "/page": "text/html; charset=utf-8", "/data": "text/x-component", "/script.js": "application/javascript; charset=UTF-8", "/api/list": "application/json", "/icon": "image/svg+xml", "/photo": "image/webp" }[u.pathname];
  if (type) { r.writeHead(200, { "content-type": type }); return r.end("Riderzpro ".repeat(500)); }
  if (u.pathname === "/api/account/code/verify") { r.writeHead(429, { "content-type": "application/json" }); return r.end('{"from":"app"}'); }
  r.end("ok");
}).listen(Number(process.argv[2]), "127.0.0.1");
JS
node "$T/app.js" "$APP" & NODE=$!
nginx -p "$T" -c "$T/nginx.conf" -t 2> "$T/check" || { cat "$T/check"; FAILED=1; exit 1; }
nginx -p "$T" -c "$T/nginx.conf"
S=http://127.0.0.1:8089
for _ in $(seq 50); do curl -sf -o /dev/null "$S/" && break; sleep 0.1; done

also() { if eval "$2"; then echo "ok    $1"; else FAILED=1; echo "FAIL  $1"; fi; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
head_of() { curl -s -D - -o /dev/null "$@" | tr -d '\r'; }
photo() { echo "$S/_next/image?url=%2Fapi%2Ffiles%2F$1&w=${2:-640}&q=75"; }
made() { curl -s "http://127.0.0.1:$APP/count" | node -pe "JSON.parse(require('fs').readFileSync(0)).$1"; }

for path in /page /data /script.js /api/list /icon; do also "$path is compressed" "head_of -H 'Accept-Encoding: gzip' $S$path | grep -qi '^content-encoding: gzip'"; done
also "a photo isn't compressed again" "! head_of -H 'Accept-Encoding: gzip' $S/photo | grep -qi '^content-encoding'"
also "without gzip support a page comes plain" "! head_of $S/page | grep -qi '^content-encoding'"

W="Accept: image/avif,image/webp,*/*"
curl -s -o /dev/null -H "$W" "$(photo a)"
also "a photo comes from nginx's copy the second time" "head_of -H '$W' '$(photo a)' | grep -q '^X-Photo-Cache: HIT'"
also "another browser gets the same copy" "head_of -H 'Accept: image/webp' '$(photo a)' | grep -q '^X-Photo-Cache: HIT'"
also "a browser without WebP gets a JPEG" "head_of -H 'Accept: image/png' '$(photo a)' | grep -qi '^content-type: image/jpeg'"
also "extra text in the address makes no new copy" "head_of -H '$W' '$(photo a)&x=1' | grep -q '^X-Photo-Cache: HIT'"
also "a refused size isn't kept" "[ \$(code '$(photo a 1)') = 400 ] && ! head_of '$(photo a 1)' | grep -q 'Cache: HIT'"
also "an old size is sent on within the site's own scheme and name" "head_of -H 'Host: riderzpro.com' '$(photo a 2)' | grep -qi '^location: http://riderzpro.com/new'"
before=$(made photos)
seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -H "$W" "$(photo same)"
also "30 people asking for one new photo: one conversion" "[ \$(( \$(made photos) - $before )) = 1 ]"
start=$(date +%s)
seq 60 | xargs -P 60 -I{} curl -s -o /dev/null -w '%{http_code}\n' -H "$W" "$S/_next/image?url=new{}&w=640&q=75" > "$T/codes" &
QUEUE=$!; sleep 1
page=$(curl -s -o /dev/null -w '%{time_total}' "$S/page"); wait $QUEUE; took=$(( $(date +%s) - start ))
also "60 new photos at once all arrive ($took s, at most $(made most) at a time)" "[ \$(grep -c 200 '$T/codes') = 60 ] && [ $took -ge 4 ] && [ $took -le 9 ] && [ \$(made most) -le 20 ]"
also "and a page isn't held up meanwhile ($page s)" "[ \$(echo '$page < 0.3' | bc) = 1 ]"
seq 300 | xargs -P 50 -I{} curl -s -o /dev/null -w '%{http_code}\n' -H "$W" "$(photo a)" > "$T/codes"
also "300 known photos at once from one address: none refused" "[ \$(grep -c 200 '$T/codes') = 300 ]"

J="-H Origin:$S -H Content-Type:application/json -d {}"
seq 35 | xargs -P 35 -I{} curl -s -o /dev/null -w '%{http_code}\n' $J "$S/api/app/v1/auth/code/send" > "$T/codes"
also "35 people behind one address ask for a code at once: none refused" "[ \$(grep -c 200 '$T/codes') = 35 ]"
seq 80 | xargs -P 40 -I{} curl -s -o /dev/null -w '%{http_code}\n' $J "$S/api/account/password/sign-in" > "$T/codes"
also "a flood of sign-ins is cut off" "[ \$(grep -c 429 '$T/codes') -ge 60 ]"
also "with an answer the site and app can show" "curl -s $J $S/api/account/password/sign-in | grep -q 'rate_limited.*wait a minute'"
also "opening those pages, and everything else sent, still works" "[ \$(code $S/api/auth/google) = 200 ] && [ \$(code $J $S/api/orders) = 200 ]"
sleep 3
also "the app's own refusal passes unchanged" "curl -s $J $S/api/account/code/verify | grep -q '\"from\":\"app\"'"

H=$(curl -s -H "Host: riderzpro.com" -H "X-Real-IP: 6.6.6.6" -H "X-Forwarded-Host: evil.example" "$S/api/headers")
also "a visitor can't fake the address or the site's name" "echo '$H' | grep -q '\"x-real-ip\":\"127.0.0.1\"' && echo '$H' | grep -q '\"x-forwarded-host\":\"riderzpro.com\"' && ! echo '$H' | grep -q evil"

kill "$NODE"; wait "$NODE" 2>/dev/null; NODE=
also "photos nginx has keep coming while the app is away" "[ \$(code -H '$W' '$(photo a)') = 200 ]"
also "and calls get the maintenance answer" "[ \$(code $S/api/orders) = 503 ] && [ \$(code $J $S/api/account/code/send) = 503 ]"
[ "$FAILED" = 0 ] && echo "All good." || echo "Something failed."
exit "$FAILED"
