# Demo

Sample material for trying Walkthrough, plus the recordings in the main README and the scripts that make them.

```
demo/
├── sites/crumb-and-co/       a small fictional bakery website (4 pages)
├── presentations/
│   ├── crumb-and-co-q3-plan.pptx   a 6-slide fictional pitch deck
│   └── crumb-and-co-q3-plan.pdf    the same deck as a PDF
├── recordings/
│   ├── site.mp4 / site.gif   walking through the website
│   └── deck.mp4 / deck.gif   walking through the presentation
└── scripts/
    ├── make_deck.py          generates the .pptx (python-pptx)
    ├── play.js               plays a scripted session against the real window
    ├── record.sh             records a scenario in a virtual display (Xvfb + ffmpeg)
    ├── site.json             the website scenario
    └── deck.json             the presentation scenario
```

Crumb & Co. is made up. Its site and deck contain **deliberate problems** for a walkthrough to find:

| Sample | Planted issues |
|---|---|
| Website | low-contrast intro text, an off-brand blue "Order now" button linking to a missing page, a JavaScript console error, a price without "£", a wall-of-text "Our story" page, a contact form without labels |
| Deck | an overloaded "Strategy" slide, a slide in a different font, the typo "untill", a chart with no takeaway or units |

## Try it yourself

From a clone of this repo, in Codex:

```
$codex-walkthrough start demo/sites/crumb-and-co/index.html, focus on UX and copy
go through demo/presentations/crumb-and-co-q3-plan.pptx with me
walk through demo/presentations/crumb-and-co-q3-plan.pdf
```

See how many of the planted issues Codex spots, and what it finds that we didn't plant.

## About the recordings

The recordings are **scripted so they can be reproduced**: `play.js` types the "user" messages into the window and sends the "Codex" messages through the same CLI Codex uses. Everything else is the real app doing real work: navigation, screenshots, console errors, the element picker, the backlog and the files on disk. A live walkthrough looks the same, except that the replies come from your Codex session and depend on what you say.

To re-record (Linux, needs Xvfb, ffmpeg and the window app, plus LibreOffice for the deck):

```bash
demo/scripts/record.sh demo/scripts/site.json
demo/scripts/record.sh demo/scripts/deck.json
```
