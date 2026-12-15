#!/usr/bin/env bash
# End-to-end smoke test: open the real window on a local page, walk one stop,
# simulate a user message, log feedback, finish, and check the files on disk.
#
# Runs inside Xvfb when available (CI, or locally without touching your
# desktop); otherwise uses the current display.
set -euo pipefail

ROOT=$(cd "$(dirname "$0")/.." && pwd)
W="$ROOT/bin/walkthrough"
WORK=$(mktemp -d)
cleanup() {
  local rc=$?
  if [ $rc -ne 0 ]; then
    echo "--- smoke test failed (exit $rc); app log:" >&2
    tail -40 "$WORK"/.walkthrough/*/studio.log 2>/dev/null >&2 || true
  fi
  kill ${XVFB:-} 2>/dev/null || true
  "$W" close >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

if command -v Xvfb >/dev/null && [ "$(uname)" = Linux ]; then
  DISP=:${SMOKE_DISPLAY:-79}
  Xvfb "$DISP" -screen 0 1500x940x24 -nolisten tcp >/dev/null 2>&1 &
  XVFB=$!
  sleep 1
  export DISPLAY=$DISP XDG_SESSION_TYPE=x11 ELECTRON_OZONE_PLATFORM_HINT=x11
  unset WAYLAND_DISPLAY
fi
export WALKTHROUGH_DEBUG=1

cat > "$WORK/index.html" <<'HTML'
<!doctype html><title>Smoke</title><h1>Hello</h1><a href="two.html">Two</a>
<script>console.error('smoke-error')</script>
HTML
echo '<!doctype html><title>Two</title><h1>Two</h1>' > "$WORK/two.html"
cd "$WORK"

ok() { echo "✓ $*"; }
fail() { echo "✗ $*" >&2; exit 1; }
json() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const j=JSON.parse(d);console.log(eval('j.'+process.argv[1]))})" "$1"; }

"$W" doctor >/dev/null && ok doctor

R=$("$W" open --url "file://$WORK/index.html")
[ "$(echo "$R" | json site.title)" = "Smoke" ] && ok "open → title Smoke" || fail "open: $R"

echo '[{"name":"One","url":"file://'"$WORK"'/index.html"},{"name":"Two","url":"file://'"$WORK"'/two.html"}]' | "$W" plan - >/dev/null && ok plan

R=$("$W" show 1) || fail "show: $R"
[ -s "$(echo "$R" | json screenshot)" ] && ok "show → screenshot" || fail "show: $R"
echo "$R" | grep -q smoke-error && ok "show → console error captured" || fail "console: $R"

( sleep 1; "$W" debug-ui --js "document.querySelector('#input').value='make it pop'; document.querySelector('#send').click(); 1" >/dev/null ) &
R=$("$W" say --wait --timeout 20 "Screen 1/2 · One")
[ "$(echo "$R" | json 'events[0].text')" = "make it pop" ] && ok "say --wait → user message" || fail "wait: $R"

"$W" feedback add --text "Make it pop" --priority P2 --type visual >/dev/null && ok "feedback add"

( sleep 1; "$W" debug-ui --js "document.querySelector('#s-next').click(); 1" >/dev/null ) &
R=$("$W" wait --timeout 20)
[ "$(echo "$R" | json 'events[0].action')" = "next" ] && ok "nav next event" || fail "nav: $R"
[ "$("$W" show | json screen.name)" = "Two" ] && ok "show → screen Two"

( sleep 1; "$W" debug-ui --js "window.confirm=()=>true; document.querySelector('#finish').click(); 1" >/dev/null ) &
R=$("$W" wait --timeout 20)
[ "$(echo "$R" | json 'events[0].type')" = "finish" ] && ok "finish event" || fail "finish: $R"
R=$("$W" debug-ui --js "document.querySelector('#input').disabled")
[ "$(echo "$R" | json result)" = "true" ] && ok "chat locked after finish" || fail "lock: $R"

"$W" close --message done >/dev/null && ok close
sleep 2
S=$(ls -d .walkthrough/*/ | head -1)
grep -q "F-1" "$S/feedback.md" && ok "feedback.md has F-1" || fail "feedback.md"
grep -q '"finished": "' "$S/session.json" && ok "session marked finished" || fail "session.json"
[ ! -e .walkthrough/active.json ] && ok "active.json cleaned up" || fail "active.json left behind"

echo "All smoke checks passed."
