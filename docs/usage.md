# Using Walkthrough

## Starting

Start with `$codex-walkthrough start` and a **brief** in plain words, or just ask in conversation. Codex works out:

| | Examples | Default |
|---|---|---|
| **target** | a URL, *"run the app locally"*, *"staging"*, a file path or share link | your running dev server, or it starts one |
| **scope** | whole site, *"the settings screen"*, *"signup flow"* | everything |
| **granularity** | *"screen by screen"*, or *"step by step"* (every tab, dialog, form step and state is a stop) | screen by screen |
| **focus** | *"UX"*, *"copy"*, *"accessibility"*, *"mobile"*, *"compare with stripe.com"* | everything |
| **viewport** | *"on mobile"*, *"tablet"* | desktop |
| **changes** | *"the new changes"*, *"this branch"*, *"PR 42"*, *"since the last walkthrough"* | not a change review |

```
$codex-walkthrough start https://staging.example.com/pricing, focus on copy
$codex-walkthrough start run the app locally and go through settings step by step
$codex-walkthrough start the signup flow on mobile
let's review the new website changes
go through docs/q3-plan.pptx with me
$codex-walkthrough resume
```

Codex only asks about what it can't work out. If the brief is clear, it goes straight in.

## The window

```
┌──────────────────────────────────────┬────────────────────────────┐
│ ‹ › ⟳  address bar   Desktop Tablet Mobile│ ◧ Walkthrough      Finish │
│                                      │  ‹   SCREEN 3 OF 9   ›     │
│                                      │ Chat · Backlog 12 · Plan   │
│        the thing being reviewed      │  Codex: …                 │
│        (a real browser)              │  You: …                    │
│                                      │  ●●● Looking at the screen…│
│                                      │ [ type feedback…   ] Send │
└──────────────────────────────────────┴────────────────────────────┘
```

- **Chat**: type feedback, questions or instructions ("next", "show it on mobile", "add the 404 page"). Enter sends; Shift+Enter adds a new line.
- **📌 Pin element**: click anything on the left. The element's selector and a cropped screenshot are attached to your next message. Esc cancels.
- **‹ ›** or **Alt+← / Alt+→**: previous or next stop. Click the title to see the whole plan, then click any stop to jump to it.
- **Backlog**: every logged item. Click a priority to cycle P1 → P2 → P3; hover to remove an item.
- **Desktop / Tablet / Mobile**: resize the page.
- **The left side is a real browser.** Click, scroll, log in, follow links. Say "look at this one" and Codex reviews whatever is showing. Logins are kept between walkthroughs.
- **Status line**: *listening* (green) means Codex is waiting for you; *working* (amber) means it's busy. If a banner says Codex has gone quiet, look at your terminal, where Codex may be asking for a permission.
- **Finish** locks the chat, Codex writes the summary, and the window closes. Closing the window does the same; close it twice to quit straight away.

## What Codex does on each stop

1. It shows the stop and looks at the screenshot and console errors.
2. It posts two to four short first impressions. These are prompts, not backlog items.
3. It waits. Each point you make is split into separate changes, clarified if needed, and logged with a priority (P1 must / P2 should / P3 nice), a type (`bug ux visual copy a11y perf feature question`) and a rough size (S/M/L). It may add a note with an alternative or where the code lives.
4. You decide when to move on.

You can edit the log any time: *"make F-3 P1"*, *"drop F-5"*, *"merge F-2 into F-4"*, *"F-6 applies to every form"*.

**Codex doesn't change your product during a walkthrough.** It may read code (to explain something or estimate its size) and start your dev server. If you really want something fixed on the spot, say so ("fix that now"). Codex will pause the walkthrough, and you may need to approve steps in the terminal.

## Reviewing changes

Ask for a change review and the plan only covers what changed:

- **What counts as "changed"**: what you named (a branch, a PR, a commit or a date), or the commit the last walkthrough recorded, or your branch compared with `main`, or uncommitted work.
- **How files become stops**: route and page files are their own stops, and new pages come first. A shared component maps to the pages that import it. Global CSS or a layout maps to two or three typical pages. A changed dialog, form or error state becomes its own stop.
- **On each stop**, Codex points out *what changed* before giving general impressions.
- **A deployed site with no code**: Codex uses the sitemap's `lastmod` dates since the last walkthrough.

## Output

```
.walkthrough/<YYYYMMDD-HHMM>-<target>/
├── feedback.md     # items grouped by stop, with screenshots, pinned elements and notes
├── summary.md      # P1/P2/P3, themes, quick wins, open questions, not-reviewed stops
├── session.json    # plan, progress, items, brief, git commit (used by resume and change reviews)
├── chat.jsonl      # the conversation
└── screenshots/
```

`feedback.md` is rewritten after every change, so it's always current, even if something crashes.

## Acting on it later

In any Codex session:

```
implement F-1, F-4 and F-7 from the last walkthrough
turn the P1 items from the last walkthrough into GitHub issues
what's left open from the pricing walkthrough?
```

## Resuming

`$codex-walkthrough resume` reopens the newest walkthrough you haven't finished, with its chat, plan and backlog, on the stop you were on.
