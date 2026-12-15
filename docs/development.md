# Development & releasing

## Run from source

```bash
git clone https://github.com/JulioLabs/walkthrough-codex
cd walkthrough
bin/walkthrough setup            # installs Electron into studio/node_modules
ln -s "$PWD" ~/.codex/skills/codex-walkthrough   # so Codex uses your checkout
```

Changes to `SKILL.md` apply to new Codex sessions. Changes to `studio/` apply the next time a window opens.

## Drive the window by hand

```bash
cd some-project
WALKTHROUGH_DEBUG=1 ~/path/to/walkthrough/bin/walkthrough open --url http://localhost:3000
W=~/path/to/walkthrough/bin/walkthrough
echo '[{"name":"Home","url":"/"},{"name":"Pricing","url":"/pricing"}]' | $W plan -
$W show 1                        # navigate + screenshot + console errors
$W say --wait "Hello from the CLI"   # now type in the window; the event prints here
$W debug-ui --shot ui.png --js "document.querySelector('#s-next').click()"
$W close
```

`debug-ui` runs JavaScript in the app's own UI and captures it. It's only available when the window was opened with `WALKTHROUGH_DEBUG=1`.

## Code map

| Path | What |
|---|---|
| `SKILL.md` | Codex's instructions. Keep it the single source of truth for behaviour. |
| `bin/walkthrough` | CLI: app discovery, `open`, the RPC client, `render`, `setup`, `doctor` |
| `studio/main.js` | window, IPC with the UI, command handlers for the CLI |
| `studio/lib/bridge.js` | Unix-socket/named-pipe server, token check, event queue, long-poll `wait` |
| `studio/lib/site.js` | left pane: navigation, screenshots (incl. full page), click/fill/press, element picker |
| `studio/lib/session.js` | `session.json` + `feedback.md` |
| `studio/ui/` | chat panel: `index.html`, `app.js`, `styles.css`, `md.js` (a tiny, safe Markdown renderer) |
| `studio/preload.js` | the only API the UI gets; never exposed to the reviewed page |
| `test/smoke.sh` | end-to-end test in a virtual display |
| `demo/` | sample site, sample deck, recordings and the scripts that make them |

## Tests

```bash
test/smoke.sh        # needs Xvfb on Linux (or a desktop session)
```

The smoke test opens the window on a local page, plans and shows a stop, simulates a user message with `debug-ui`, logs feedback, clicks Finish and checks the files on disk. CI runs it on every push.

## Demo recordings

```bash
python3 -m venv .venv && .venv/bin/pip install python-pptx
.venv/bin/python demo/scripts/make_deck.py           # regenerate the sample deck
demo/scripts/record.sh demo/scripts/site.json        # → demo/recordings/site.mp4 + .gif
demo/scripts/record.sh demo/scripts/deck.json        # → demo/recordings/deck.mp4 + .gif
```

`record.sh` runs the real window inside Xvfb, serves the demo content on `http://localhost:4173` (so the recordings don't show local paths), plays a scenario with `demo/scripts/play.js` and records it with ffmpeg. Scenarios are JSON lists of steps (`open`, `plan`, `show`, `codex`, `user` with an optional `pin`, `next`, `feedback`, `tab`, `finish`, `close`). See the existing ones.

## Building installers

```bash
cd studio
npm ci
npm run dist:linux     # AppImage + .deb   → studio/dist/
npm run dist:mac       # .dmg + .zip       (on macOS)
npm run dist:win       # NSIS .exe         (on Windows)
```

Packaging uses [electron-builder](https://www.electron.build/). The config is in `studio/package.json` under `"build"`. The packaged app takes the same arguments as the dev app, so `bin/walkthrough` can launch either.

## Releasing

1. Bump `version` in `studio/package.json`.
2. Commit, then tag and push:
   ```bash
   git tag v0.2.0 && git push origin v0.2.0
   ```
3. The **Release** workflow builds Linux, macOS and Windows installers and attaches them to a draft GitHub release. Review it and publish.

To build installers without releasing, run the **Release** workflow manually (Actions → Release → Run workflow). The files are attached to the run as artifacts.

macOS and Windows builds are **unsigned** for now. To sign them, add the electron-builder signing secrets (`CSC_LINK`, `CSC_KEY_PASSWORD`, and for notarization `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) to the repository and remove `CSC_IDENTITY_AUTO_DISCOVERY: false` from the workflow.
