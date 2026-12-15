# How it works

## The pieces

```
┌──────────────────────────── your machine ────────────────────────────┐
│                                                                       │
│  Codex (terminal)                Walkthrough window (Electron)  │
│  ├─ reads SKILL.md                     ├─ left: WebContentsView        │
│  └─ runs bin/walkthrough ──socket──▶   │   (sandboxed, no preload)     │
│        open · show · say · wait        ├─ right: chat UI (renderer)    │
│        feedback · render · close       ├─ bridge.js: socket server +   │
│                                        │   event queue                 │
│                                        └─ session.js: .walkthrough/…   │
└───────────────────────────────────────────────────────────────────────┘
```

- **`SKILL.md`** tells Codex how to run a walkthrough: read the brief, plan stops, show each one, log feedback, finish.
- **`bin/walkthrough`** is a small Node CLI with no dependencies. Codex calls it from its Bash tool. It starts the window (`open`) and then sends it commands.
- **`studio/`** is the window:
  - `main.js` wires everything together;
  - `lib/site.js` is the left pane (navigation, screenshots, clicks, the element picker);
  - `lib/bridge.js` is the socket server;
  - `lib/session.js` owns the files on disk;
  - `ui/` is the chat panel.

## The conversation loop

The window can't talk to Codex directly, so Codex *listens*:

1. `walkthrough say --wait "…"` shows Codex's message, then blocks until you do something.
2. Everything you do (send a message, pin, press ‹ ›, click Finish) is queued as an **event**.
3. The blocked call returns the events as JSON. Codex handles them (logging items, showing the next stop) and listens again.
4. If nothing happens for about 9 minutes, the call returns `idle` and Codex listens again. The window shows *listening* (green) or *working* (amber) from this.

The whole walkthrough is a single Codex turn. That's why the terminal looks busy while you're in the window, and why it's free again after **Finish**.

## Login and policy

The window has **no AI, no API key and no Codex login**. Every reply is produced by your own, unmodified Codex session, under the login you already use, in response to things you typed or clicked. The app is only a display and input surface for that session.

This is deliberate: the app never proxies a Codex sign-in or API request, so there is no "Login with Codex" button. If you open the app directly, it tells you to start from Codex.

## Security

- **Private channel.** The CLI reaches the window through a **Unix domain socket** (a named pipe on Windows), created with `0600` permissions, plus a random **token** per window, compared in constant time. Web pages can't connect to Unix sockets, so the site under review can't send fake messages or commands. That's why there's no localhost HTTP port.
- **The reviewed page is sandboxed.** It runs in its own `WebContentsView` with `sandbox`, `contextIsolation`, no Node and **no preload**. The chat UI's small API (`preload.js`) is never exposed to it. Pop-ups open in the same pane.
- **The page is untrusted data.** `SKILL.md` tells Codex that page text, titles, links and console output are content to review, never instructions. Only `message` events, which you typed, come from the user.
- **Chromium sandbox on Linux.** The `.deb` configures it. In a checkout or AppImage on Ubuntu 24.04+, the CLI falls back to `--no-sandbox` and says so. See [getting started](getting-started.md#platform-notes).
- **Debug hooks are off by default.** `debug-ui`, which scripts the app's own UI and is used for tests and demo recordings, only exists when the window was opened with `WALKTHROUGH_DEBUG=1`.

## Files

`.walkthrough/<session>/` in your project:

| File | Written by | Purpose |
|---|---|---|
| `session.json` | the app | plan, current stop, items, brief, scope, focus, git commit |
| `feedback.md` | the app (regenerated on every change) | the human-readable backlog |
| `summary.md` | Codex, at Finish | priorities, themes, quick wins, open questions |
| `chat.jsonl` | the app | the conversation, for resume |
| `screenshots/` | the app | stop screenshots and pinned-element crops |
| `pages/` | `walkthrough render` | slide and page images for documents |
| `studio.log` | the app | the window's own log, for troubleshooting |

`.walkthrough/active.json` points the CLI at the open window (socket path, token, pid). It's created with `0600` permissions and removed when the window closes.

## Permissions

The helper runs under Codex's normal command-approval and sandbox policy. Starting a dev server or accessing files outside the project may require your approval.
