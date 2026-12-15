# Troubleshooting

Start with:

```bash
~/.codex/skills/codex-walkthrough/bin/walkthrough doctor
```

**"The Walkthrough window app is not installed"**: download a [release](https://github.com/JulioLabs/walkthrough-codex/releases/latest), or run `bin/walkthrough setup`. If the app is somewhere unusual, set `WALKTHROUGH_APP=/path/to/executable`.

**The window doesn't open / "did not start"**: the error includes the end of `.walkthrough/<session>/studio.log`. Common causes:
- *Linux, AppImage*: a FUSE error. The CLI sets `APPIMAGE_EXTRACT_AND_RUN=1`; if you start the AppImage yourself, set it too, or install `libfuse2t64`.
- *Linux, SUID sandbox error*: start it through the CLI, which adds `--no-sandbox` when needed, or install the `.deb`.
- *macOS*: right-click the app → **Open** once (unsigned build).

**Codex stopped replying / the banner says it's been quiet**: look at your terminal. Codex may be asking for a permission (for example, to start your dev server). If you pressed Esc in the terminal, the walkthrough loop was interrupted. Type *"continue the walkthrough"* in Codex to pick it up again.

**I typed in the terminal and nothing happened**: during a walkthrough, Codex is waiting on the window. Type in the window. Terminal input is queued until the current wait ends.

**"Unable to locate the app" after installing the .deb**: it installs to `/opt/Codex Walkthrough/codex-walkthrough-studio`, which the CLI checks. Run `walkthrough doctor` to confirm.

**Presentations or documents won't open**: `render` needs LibreOffice (anything that isn't a PDF or image) and `pdftoppm` (PDFs). If LibreOffice is a snap, keep the files under your home folder, because snaps can't see `/tmp`.

**Screenshots fail with `UnknownVizError`**: the machine has no usable GPU (common in VMs and CI). Run with `WALKTHROUGH_DISABLE_GPU=1` to use software rendering.

**The full-page screenshot is missing images**: `show --full` scrolls through the page first to trigger lazy loading. Very long pages are capped at 16,000 px.

**A site looks logged out**: sign in once in the window's left pane. Logins are kept in the app's own browser profile, separate from your normal browser.

**Start over**: close the window, delete `.walkthrough/active.json` if it was left behind, and start again. Earlier sessions stay in `.walkthrough/`.
