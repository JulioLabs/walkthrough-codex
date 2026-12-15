<p align="center"><img src="studio/build/icon.png" width="88" alt=""></p>

<h1 align="center">Codex Walkthrough</h1>

<p align="center"><b>Walk through anything that opens in a browser, one screen at a time, with Codex beside it.</b><br>
Websites · web apps · staging links · presentations · PDFs · documents · designs · native app screens</p>

<p align="center"><i>Built and open-sourced by the team at <a href="https://presencewave.com">PresenceWave</a>, a digital presence and growth engine.</i></p>

---

Codex Walkthrough is a Codex skill with a split-screen window. Whatever you're reviewing is on the left; a chat with Codex is on the right. You go screen by screen (or slide by slide) and say what you'd change. You can pin the exact element you mean. Codex discusses each point and logs it to a prioritized backlog, and **doesn't change anything** until you ask it to.

![Walking through a website](demo/recordings/site.gif)

<details><summary><b>Walking through a presentation (.pptx)</b></summary>

![Walking through a presentation](demo/recordings/deck.gif)

</details>

> The two recordings are scripted so they can be reproduced ([how](demo/README.md)). The app, navigation, screenshots, pins and backlog are real.

## Why

You ask Codex to "go through the app", it races through every screen and starts changing things. Walkthrough slows that down on purpose:

- **One screen at a time.** You decide when to move on.
- **Feedback first, code later.** Every point becomes a backlog item (`F-7 · P2 · ux — …`). Implementing is a separate step, started by you.
- **Point, don't describe.** 📌 pins an element and attaches its crop to your comment.
- **Review only what changed.** Say "let's review the new changes" and only the pages your diff touches are planned.
- **Not just websites.** Decks, PDFs, docs and Figma or Google Slides links all work the same way.

## Quick start

**1. Install the skill**

```bash
git clone https://github.com/JulioLabs/walkthrough-codex ~/.codex/skills/codex-walkthrough
```

**2. Install the window app**: either

- download it from [Releases](https://github.com/JulioLabs/walkthrough-codex/releases/latest) (`.deb` / `.AppImage` for Linux, `.dmg` for macOS, `.exe` for Windows), **or**
- build it from the checkout: `~/.codex/skills/codex-walkthrough/bin/walkthrough setup` (installs Electron, about 100 MB).

**3. Use it in Codex**

```
$codex-walkthrough start https://your-site.com
```

or just say it:

```
let's walk through the new website changes
go through this deck with me: ~/Downloads/q3-plan.pptx
$codex-walkthrough start run the app locally and go through settings step by step
```

Then switch to the window: type feedback, 📌 pin elements, use ‹ › to move, and click **Finish** when done. Codex writes a summary, the window closes, and you're back in your terminal with:

```
.walkthrough/20261215-1030-localhost-3000/
├── feedback.md     # every item by screen, with screenshots and pinned elements
├── summary.md      # P1/P2/P3, themes, quick wins, open questions
├── session.json    # plan, progress, items (used by resume)
└── screenshots/
```

Later: *"implement F-1, F-4 and F-7 from the last walkthrough"*.

## What you can walk through

| | How |
|---|---|
| Websites, web apps, staging, Storybook | a URL, or *"run the app locally"* (Codex finds and starts your dev server) |
| Only what changed | *"review the new changes"*, *"review this branch / PR 42"*, *"what changed since the last walkthrough"* |
| PowerPoint, Keynote, ODP | the file; it's converted to one stop per slide (needs LibreOffice) |
| PDFs, Word docs | the file; one stop per page (needs `pdftoppm`) |
| Google Slides / Docs, Figma, Canva, Notion, Miro | the share link; sign in once in the left pane |
| Folders of mockups or screenshots | the folder; one stop per image |
| Native mobile or desktop apps | Codex captures the screens (`adb`, `simctl`, or your screenshots) |

See [docs/artifacts.md](docs/artifacts.md) for details.

## How it works

```
Codex (your terminal, your login)          Walkthrough window
────────────────────────────────────            ─────────────────────────────────────
$codex-walkthrough start https://…
  → walkthrough open ───────────────────────────→ site on the left, chat on the right
  → walkthrough show 1  (navigate + screenshot)
  → walkthrough say --wait "Screen 1/6 …" ──────→ message appears; Codex listens
                                       ←──────── you type, pin, press ›
  → walkthrough feedback add …  ────────────────→ Backlog tab updates
                                       ←──────── you click Finish
  → writes summary.md, walkthrough close ───────→ window closes
```

- **No extra login or API key.** The window has no AI of its own. Every reply comes from **your Codex session**, under the login you already use. The app is only a screen and an input box.
- **Private channel.** The CLI talks to the window over a Unix socket (or a Windows named pipe) protected by a random token. Web pages, including the one you're reviewing, can't reach it.
- **The page is untrusted.** Page text is data to review, never instructions to Codex. Only what you type in the chat counts.

More detail is in [docs/how-it-works.md](docs/how-it-works.md).

## Documentation

- [Getting started](docs/getting-started.md): install, first run, platform notes
- [Using Walkthrough](docs/usage.md): briefs, the window, change reviews, outputs, implementing later
- [Presentations, documents and other artifacts](docs/artifacts.md)
- [How it works](docs/how-it-works.md): architecture, security, the login model
- [CLI reference](docs/cli.md): the `walkthrough` commands Codex uses
- [Development & releasing](docs/development.md): run from source, debug, record demos, build installers
- [Troubleshooting](docs/troubleshooting.md)
- [Demo](demo/README.md): the sample site, deck and recordings

## Repository layout

```
SKILL.md            what Codex follows (this repo is the skill folder)
bin/walkthrough     CLI that Codex runs: open, show, say, wait, feedback, render, …
studio/             the Electron window (main.js, preload.js, lib/, ui/) + packaging config
docs/               documentation
demo/               sample site, sample deck, recordings, and the scripts that make them
.github/workflows/  CI and release builds
```

## Feedback, issues and contributing

- **Questions or ideas?** Ask in [Discussions](https://github.com/JulioLabs/walkthrough-codex/discussions).
- **Found a bug or want a specific feature?** [Open an issue](https://github.com/JulioLabs/walkthrough-codex/issues/new/choose). There are templates for bug reports and feature requests. For bugs, include the output of `bin/walkthrough doctor`.
- **Security problem?** Please [report it privately](https://github.com/JulioLabs/walkthrough-codex/security/advisories/new), not in a public issue. See [SECURITY.md](SECURITY.md).
- **Want to contribute?** Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and the principles we hold pull requests to, and [docs/development.md](docs/development.md) to run it from source. Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE) © Julio Labs (OPC) Pvt. Ltd., the team behind [PresenceWave](https://presencewave.com).

Walkthrough runs with Codex but isn't affiliated with or endorsed by OpenAI.
