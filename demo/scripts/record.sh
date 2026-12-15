#!/usr/bin/env bash
# Record a demo scenario to demo/recordings/<name>.mp4 and .gif.
#
# Runs the real Walkthrough window inside a virtual X display (Xvfb), so the
# recording is pixel-identical on every machine and never touches your own
# desktop. Requires: Xvfb, ffmpeg, node, and the window app (`bin/walkthrough
# setup`). The deck scenario also needs LibreOffice and pdftoppm.
#
#   demo/scripts/record.sh demo/scripts/site.json
#   demo/scripts/record.sh demo/scripts/deck.json
set -euo pipefail

SCENARIO=$(realpath "$1")
NAME=$(basename "$SCENARIO" .json)
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT="$ROOT/demo/recordings"
W=1500 H=940 DISP=:${WALKTHROUGH_DISPLAY:-77}

mkdir -p "$OUT"
mkdir -p "$ROOT/.walkthrough"
WORK=$(mktemp -d "$ROOT/.walkthrough/recording-XXXX")   # not /tmp: snap apps (LibreOffice) have a private /tmp
trap 'kill $XVFB 2>/dev/null || true; rm -rf "$WORK"' EXIT

Xvfb "$DISP" -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 &
XVFB=$!
sleep 1

export DISPLAY=$DISP WALKTHROUGH_DEBUG=1
# Keep the window on the virtual display, not the real (Wayland) desktop.
unset WAYLAND_DISPLAY
export XDG_SESSION_TYPE=x11 ELECTRON_OZONE_PLATFORM_HINT=x11
cd "$WORK"              # session files for the recording go here, not in the repo

# Serve the demo content over http://localhost so the recording shows short
# urls instead of local file paths.
mkdir -p "$WORK/www" && ln -s "$ROOT/demo/sites" "$WORK/www/sites"
PORT=${WALKTHROUGH_DEMO_PORT:-4173}
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$WORK/www" >/dev/null 2>&1 &
HTTP=$!
trap 'kill $XVFB $HTTP 2>/dev/null || true; rm -rf "$WORK"' EXIT
export DEMO_SERVE_URL="http://localhost:$PORT" DEMO_SERVE_ROOT="$WORK/www"
sleep 0.5

ffmpeg -y -loglevel error -f x11grab -framerate 25 -video_size ${W}x${H} -i "$DISP" \
  -c:v libx264 -preset veryfast -crf 18 -pix_fmt yuv420p "$WORK/raw.mp4" &
FFMPEG=$!

node "$ROOT/demo/scripts/play.js" "$SCENARIO"
sleep 0.5
kill -INT $FFMPEG; wait $FFMPEG || true

# Web-friendly MP4 and a lighter GIF for the README.
ffmpeg -y -loglevel error -i "$WORK/raw.mp4" -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart "$OUT/$NAME.mp4"
ffmpeg -y -loglevel error -i "$WORK/raw.mp4" -vf "fps=8,scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4" "$OUT/$NAME.gif"
ls -lh "$OUT/$NAME".*
