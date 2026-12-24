#!/usr/bin/env bash
# Rehearses deploy/release.sh on this computer: bash scripts/test-release.sh
#
# Everything happens in a throwaway folder that plays the server's home. git and nginx are real (nginx with
# the upstream block of deploy/nginx/riderzpro.conf); pm2, npm, sudo, free, df and flock are small stand-ins,
# and the "website" is a few lines of Node. While each release runs, a visitor loads pages through nginx the
# whole time: not one request may fail. Uses ports 3000, 3001 and 8088, which must be free.
set -uo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
command -v nginx >/dev/null || { echo "nginx is needed for this rehearsal"; exit 2; }
for p in 3000 3001 8088; do (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null && { echo "port $p is in use: not started"; exit 2; }; done

T=$(mktemp -d "${TMPDIR:-/tmp}/release-rehearsal.XXXXXX")
export HOME="$T/home" SIM="$T/sim" RELEASE_TRIES=4
export GIT_CONFIG_GLOBAL="$T/gitconfig" GIT_CONFIG_NOSYSTEM=1
mkdir -p "$HOME" "$SIM/bin" "$SIM/pm2" "$T/nginx/logs" "$T/nginx/snippets"
git config --global user.name rehearsal; git config --global user.email rehearsal@example.com; git config --global init.defaultBranch main
REAL_NGINX=$(command -v nginx)
VISITOR=
finish() {
  [ -n "$VISITOR" ] && kill "$VISITOR" 2>/dev/null
  for n in riderzpro riderzpro-next; do pm2 delete "$n" >/dev/null 2>&1; done
  "$REAL_NGINX" -p "$T/nginx" -c "$T/nginx/nginx.conf" -s stop 2>/dev/null
  if [ "${FAILED:-1}" = 0 ]; then rm -rf "$T"; else echo "Left for a look: $T"; fi
}
trap finish EXIT

# ---------------------------------------------------------------- stand-ins
tool() { cat > "$SIM/bin/$1"; chmod +x "$SIM/bin/$1"; }
tool sudo <<'X'
#!/usr/bin/env bash
exec "$@"
X
tool nginx <<X
#!/usr/bin/env bash
exec "$REAL_NGINX" -p "$T/nginx" -c "$T/nginx/nginx.conf" "\$@"
X
tool free <<'X'
#!/usr/bin/env bash
printf '       total used free\nMem: 1900 900 1000\nSwap: %s 0 0\n' "$(cat "$SIM/swap" 2>/dev/null || echo 3071)"
X
tool df <<'X'
#!/usr/bin/env bash
printf 'Filesystem 1M-blocks Used Available Capacity Mounted\n/dev/x 30000 1 %s 1%% /\n' "$(cat "$SIM/disk" 2>/dev/null || echo 9000)"
X
# The lock belongs to the open file, so a child may take it for its parent, as the real flock does.
tool flock <<'X'
#!/usr/bin/env bash
exec perl -e 'open(F, ">&=", $ARGV[1]) or exit 1; exit(flock(F, 2|4) ? 0 : 1)' -- "$@"
X
tool npm <<'X'
#!/usr/bin/env bash
case "$1" in
  ci) [ ! -f BROKEN_INSTALL ] || exit 1; rm -rf node_modules; mkdir node_modules; cp package-lock.json node_modules/installed ;;
  run) [ ! -f BROKEN_BUILD ] || { echo "build error"; exit 1; }
    rm -rf .next/static; mkdir -p .next/static .next/cache/webpack; cp VERSION .next/BUILD; echo "script" > ".next/static/$(cat VERSION).js" ;;
  start) shift 2; while [ $# -gt 0 ]; do [ "$1" = -p ] && PORT=$2; shift; done; export PORT; exec node server.js ;;
esac
X
tool pm2 <<'X'
#!/usr/bin/env node
const fs = require("fs"), { spawn } = require("child_process"), dir = process.env.SIM + "/pm2/";
const [cmd, ...rest] = process.argv.slice(2);
const cut = rest.indexOf("--"), own = cut < 0 ? rest : rest.slice(0, cut), args = cut < 0 ? [] : rest.slice(cut + 1);
const at = own.indexOf("--name"), name = at >= 0 ? own[at + 1] : own[0], file = dir + name;
const read = () => { try { return JSON.parse(fs.readFileSync(file)); } catch { console.error("[PM2] not found: " + name); process.exit(1); } };
const alive = (pid) => { try { process.kill(-pid, 0); return true; } catch { return false; } };
async function halt(p) {
  if (!p.pid || !alive(p.pid)) return;
  process.kill(-p.pid, "SIGINT");
  for (let i = 0; i < 200 && alive(p.pid); i++) await new Promise((r) => setTimeout(r, 50));
}
const run = (p) => {
  const c = spawn("npm", p.args, { cwd: p.cwd, detached: true, stdio: ["ignore", fs.openSync(dir + name + ".log", "a"), fs.openSync(dir + name + ".log", "a")] });
  c.unref();
  fs.writeFileSync(file, JSON.stringify({ ...p, pid: c.pid }));
};
(async () => {
  if (cmd === "start") run({ args, cwd: process.cwd() });
  else if (cmd === "describe") read();
  else if (cmd === "stop") { const p = read(); await halt(p); }
  else if (cmd === "restart") { const p = read(); await halt(p); run(p); }
  else if (cmd === "delete") { const p = read(); await halt(p); fs.unlinkSync(file); }
})();
X
export PATH="$SIM/bin:$PATH"

# ---------------------------------------------------------------- the server
cp "$ROOT/deploy/nginx/proxy.conf" "$T/nginx/snippets/riderzpro-proxy.conf"
{
  echo "error_log $T/nginx/logs/error.log; pid $T/nginx/nginx.pid; events {}"
  echo "http { access_log off;"
  awk '/^server \{/{exit} {print}' "$ROOT/deploy/nginx/riderzpro.conf" # the real upstream and map
  echo "server { listen 127.0.0.1:8088; location / { include snippets/riderzpro-proxy.conf; } } }"
} > "$T/nginx/nginx.conf"
nginx || exit 2

git init -q "$T/work"; cd "$T/work" || exit 2
cat > server.js <<'X'
const fs = require("fs"), http = require("http"), port = Number(process.env.PORT);
const version = fs.readFileSync(".next/BUILD", "utf8").trim();
// A copy put together from two versions is broken, and has to look it.
const whole = version === fs.readFileSync("VERSION", "utf8").trim() && fs.readFileSync("node_modules/installed", "utf8") === fs.readFileSync("package-lock.json", "utf8");
const sick = fs.existsSync("SICK") ? fs.readFileSync("SICK", "utf8").trim() : "";
const ok = whole && !(sick === "always" || (sick === "main" && port === 3000));
const s = http.createServer((q, r) => {
  if (q.url === "/api/health") { r.writeHead(ok ? 200 : 503); return r.end(JSON.stringify({ ok, db: ok })); }
  if (q.url.startsWith("/_next/static/")) { const f = ".next/static/" + q.url.slice(14); const there = fs.existsSync(f); r.writeHead(there ? 200 : 404); return r.end(); }
  setTimeout(() => r.end(version), 30); // a page takes a moment, so some are half-way when a copy stops
});
setTimeout(() => s.listen(port, "127.0.0.1"), 300);
process.on("SIGINT", () => { s.close(() => process.exit(0)); s.closeIdleConnections(); });
X
printf '.env\nnode_modules\n.next\n' > .gitignore
mkdir deploy
cp "$ROOT/deploy/release.sh" deploy/
version() { echo "$1" > VERSION; echo "packages of ${2:-$1}" > package-lock.json; git add -A; git commit -qm "$1"; git push -q origin main 2>/dev/null; }
git init -q --bare "$T/remote.git"; git remote add origin "$T/remote.git"
version v1
git clone -q --depth 20 "file://$T/remote.git" "$HOME/riderzpro"
(cd "$HOME/riderzpro" && echo "SECRET=1" > .env && npm ci && npm run build && pm2 start npm --name riderzpro -- start -- -H 127.0.0.1 -p 3000)
for _ in $(seq 50); do curl -sf -o /dev/null http://127.0.0.1:8088/ && break; sleep 0.1; done

# ---------------------------------------------------------------- the rehearsal
FAILED=0
release() { bash "$HOME/riderzpro/deploy/release.sh" "$@" > "$T/out" 2>&1; }
visit() { # loads pages until it is stopped, and notes every one that fails
  : > "$T/bad"; : > "$T/seen"
  while :; do
    v=$(curl -sf --max-time 10 http://127.0.0.1:8088/) && echo "$v" >> "$T/seen" || date +%T >> "$T/bad"
    sleep 0.02
  done
}
check() { # name, result expected, version that must be live afterwards
  local got live pages bad
  kill "$VISITOR" 2>/dev/null; wait "$VISITOR" 2>/dev/null; VISITOR=
  got=$(sed -n 's/^RESULT \(.*\) [0-9:]*$/\1/p' "$T/out"); live=$(curl -sf http://127.0.0.1:3000/)
  pages=$(wc -l < "$T/seen" | tr -d ' '); bad=$(wc -l < "$T/bad" | tr -d ' ')
  local wrong=""
  case "$got" in $2) ;; *) wrong="$wrong result '$got' wanted '$2';" ;; esac
  [ "$live" = "$3" ] || wrong="$wrong live '$live' wanted '$3';"
  [ "$(cat "$HOME/riderzpro/VERSION")" = "$3" ] || wrong="$wrong the folder holds $(cat "$HOME/riderzpro/VERSION");"
  [ "$bad" = 0 ] || wrong="$wrong $bad pages failed;"
  [ "$pages" -gt 0 ] || wrong="$wrong nobody visited;"
  if (exec 3<>/dev/tcp/127.0.0.1/3001) 2>/dev/null; then wrong="$wrong 3001 still runs;"; fi
  if [ -z "$wrong" ]; then echo "ok    $1 ($got; $pages pages loaded, none failed)"; else FAILED=1; echo "FAIL  $1:$wrong"; sed 's/^/      /' "$T/out" | tail -15; fi
}
try() { local name=$1 want=$2 live=$3; shift 3; visit & VISITOR=$!; sleep 0.3; release "$@"; sleep 0.3; check "$name" "$want" "$live"; }
also() { if eval "$2"; then echo "ok    $1"; else FAILED=1; echo "FAIL  $1"; fi; }

for i in $(seq 25); do git commit -q --allow-empty -m "small change $i"; done
version v2
try "a normal release, 26 commits on" "ok *" v2
also "the settings went along, private" '[ "$(cat "$HOME/riderzpro-next/.env")" = SECRET=1 ] && [ -n "$(find "$HOME/riderzpro-next/.env" -perm 600)" ]'
also "a page opened before the release still gets its scripts" 'curl -sf -o /dev/null http://127.0.0.1:8088/_next/static/v1.js'
also "resized photos are kept, in the folder both versions use" 'echo photo > "$HOME/riderzpro/.next/cache/images/one" && [ "$(cat "$HOME/riderzpro-photos/one")" = photo ]'
also "the build cache isn't copied to the live folder" '[ ! -e "$HOME/riderzpro/.next/cache/webpack" ] && [ -d "$HOME/riderzpro-next/.next/cache/webpack" ]'
try "nothing new" "already-live *" v2
try "the same version again" "ok *" v2 --again
also "and the photos are still there" '[ "$(cat "$HOME/riderzpro/.next/cache/images/one")" = photo ]'

touch BROKEN_BUILD; version v3
try "a build that fails" "build-failed (nothing changed)" v2
rm BROKEN_BUILD; touch BROKEN_INSTALL; version v4
try "packages that can't be installed" "install-failed" v2
rm BROKEN_INSTALL; echo always > SICK; version v5
try "a new version that doesn't work" "new-version-unhealthy (nothing changed)" v2
echo main > SICK; version v6
try "a failure after the switch: rolled back" "rolled-back" v2
also "the old packages are back too" 'grep -q "packages of v2" "$HOME/riderzpro/node_modules/installed"'

visit & VISITOR=$!
RELEASE_TRIES=30 release & R=$!
for _ in $(seq 300); do [ "$(cat "$HOME/riderzpro/VERSION")" = v6 ] && break; sleep 0.1; done
pkill -TERM -P $$ -f riderzpro/deploy/release.sh; wait $R
check "cut off in the middle of the switch: rolled back" "rolled-back" v2

rm SICK; version v7 v2
rm -rf "$HOME/riderzpro-next"
try "the build folder was deleted by hand" "ok *" v7
version v8
(cd "$HOME/riderzpro-next" && pm2 start npm --name riderzpro-next -- start -- -H 127.0.0.1 -p 3001); sleep 1
try "a test copy left over from a release that was cut off" "ok *" v8

version v9
echo 1024 > "$SIM/swap"; try "too little swap" "needs-3GB-swap-or-a-ready-build (has 1024 MB)" v8
# A build made elsewhere needs no swap, and is used only for the version and address it was made for.
ready() { # what BUILT_FROM says
  rm -rf "$T/ready"; mkdir -p "$T/ready/.next/static"; cp VERSION "$T/ready/.next/BUILD"; echo script > "$T/ready/.next/static/$(cat VERSION).js"; echo elsewhere > "$T/ready/.next/MADE"
  printf '%s' "$1" > "$T/ready/.next/BUILT_FROM"; tar -czf "$HOME/riderzpro-build-$(git rev-parse HEAD).tar.gz" -C "$T/ready" .next
}
echo 'NEXT_PUBLIC_SITE_URL="https://example.com"' >> "$HOME/riderzpro/.env"
ready "$(git rev-parse HEAD~1) https://example.com"; try "a ready build of another version" "ready-build-is-for-another-version (nothing changed)" v8
ready "$(git rev-parse HEAD) https://other.example"; try "a ready build for another address" "ready-build-is-for-another-version (nothing changed)" v8
echo rubbish > "$HOME/riderzpro-build-$(git rev-parse HEAD).tar.gz"; try "a ready build that arrived damaged" "ready-build-unreadable (nothing changed)" v8
ready "$(git rev-parse HEAD) https://example.com"; try "a ready build, on a server with little swap" "ok *" v9
also "it was the ready build, and its file is gone" '[ "$(cat "$HOME/riderzpro/.next/MADE")" = elsewhere ] && ! ls "$HOME"/riderzpro-build-* 2>/dev/null'
also "with the photos in place" '[ "$(cat "$HOME/riderzpro/.next/cache/images/one")" = photo ]'
rm "$SIM/swap"; version v10
echo 800 > "$SIM/disk"; try "too little disk" "needs-5GB-free-disk (has 800 MB)" v9; rm "$SIM/disk"
perl -e 'open(F, ">>", "$ENV{HOME}/.release.lock"); flock(F, 2); sleep 60' & HOLD=$!; sleep 0.3
try "two releases at once" "another-release-is-running" v9; kill $HOLD; wait $HOLD 2>/dev/null
sed -i.bak 's/^\( *\)server 127.0.0.1:3001 /\1# server 127.0.0.1:3001 /' "$T/nginx/nginx.conf"
try "nginx was never prepared" "nginx-has-no-backup-line" v9; mv "$T/nginx/nginx.conf.bak" "$T/nginx/nginx.conf"
try "and after all that, a normal release" "ok *" v10

[ "$FAILED" = 0 ] && echo "All good." || echo "Something failed."
exit "$FAILED"
