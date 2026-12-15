# Getting started

## What you need

- Codex, signed in the way you normally use it.
- **Node.js 18+**, which runs the `walkthrough` CLI that Codex calls.
- The **Codex Walkthrough window app**: a release download, or built from this checkout.
- Optional: **LibreOffice** (presentations and Word documents) and **pdftoppm** from poppler-utils (PDFs).

## 1. Install the skill

Codex loads personal skills from `~/.codex/skills/`. This repository *is* the skill folder:

```bash
git clone https://github.com/JulioLabs/walkthrough-codex ~/.codex/skills/codex-walkthrough
```

To install it for one project only, clone or copy it into `<project>/.codex/skills/codex-walkthrough`.

## 2. Install the window app

### Option A: download a release (recommended)

Go to [Releases](https://github.com/JulioLabs/walkthrough-codex/releases/latest) and download the file for your system:

| System | File | Notes |
|---|---|---|
| Ubuntu / Debian | `Codex-Walkthrough-x.y.z-linux-amd64.deb` | `sudo apt install ./Codex-Walkthrough-*.deb`. Sets up the Chromium sandbox properly. |
| Other Linux | `Codex-Walkthrough-x.y.z-linux-x86_64.AppImage` | `chmod +x` it and put it in `~/Applications` or `~/.local/bin`. |
| macOS | `Codex-Walkthrough-x.y.z-mac-*.dmg` | Drag it to Applications. Builds are unsigned for now, so right-click → Open the first time. |
| Windows | `Codex-Walkthrough-x.y.z-win-x64.exe` | Per-user installer, no admin needed. |

The CLI finds the installed app on its own. To point it at an app somewhere else, set `WALKTHROUGH_APP=/path/to/executable`.

### Option B: run it from the checkout

```bash
~/.codex/skills/codex-walkthrough/bin/walkthrough setup
```

This installs Electron (about 100 MB) into `studio/node_modules`. Use this if you want to change the app itself.

### Check

```bash
~/.codex/skills/codex-walkthrough/bin/walkthrough doctor
```

This shows which app will be used, whether the Chromium sandbox is on, and which optional tools were found.

## 3. First walkthrough

In Codex, in any project:

```
$codex-walkthrough start https://example.com
```

1. Codex opens the **Codex Walkthrough** window and suggests a plan of screens in the chat.
2. **Switch to the window.** Everything happens there; the terminal just shows Codex working.
3. Type feedback, 📌 pin elements, and press **›** to move on.
4. Click **Finish**. Codex writes `summary.md`, the window closes, and the terminal is yours again.

The files are in `.walkthrough/<date>-<target>/` in your project. Add `.walkthrough/` to `.gitignore`, or commit it if your team wants the reviews in the repo.

## Platform notes

**Linux (Ubuntu 24.04+).** Ubuntu restricts the Chromium sandbox for apps that aren't installed as packages. The `.deb` sets it up. With the AppImage or a checkout, the CLI detects the restriction and starts the window with `--no-sandbox`, and prints a warning. For a checkout you can enable the sandbox with:

```bash
sudo chown root:root ~/.codex/skills/codex-walkthrough/studio/node_modules/electron/dist/chrome-sandbox
sudo chmod 4755 ~/.codex/skills/codex-walkthrough/studio/node_modules/electron/dist/chrome-sandbox
```

AppImages normally need `libfuse2`. The CLI runs them with `APPIMAGE_EXTRACT_AND_RUN=1`, so they work without it.

**macOS.** Unsigned builds need a right-click → **Open** the first time.

**Windows.** Works the same way. The CLI uses a named pipe instead of a Unix socket.

## Updating

```bash
cd ~/.codex/skills/codex-walkthrough && git pull
```

Also download the new app release, or run `bin/walkthrough setup` again for a checkout.
