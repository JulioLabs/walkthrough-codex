# CLI reference

`bin/walkthrough` is what Codex runs during a walkthrough. You rarely need it yourself, but it's handy for scripting, debugging and building on top of Walkthrough.

- Run it from the project root: it keeps session state in `./.walkthrough/`.
- Every command prints JSON and exits `0` on success. The exit codes are `1` error, `2` no window open, `3` window app not installed, and `4` a document tool (LibreOffice/pdftoppm) is missing.

```text
walkthrough — drive the Walkthrough window from Codex

Setup
  setup                  Install the window app into this checkout (npm, ~100 MB).
  doctor                 Show which app will be used, sandbox state and optional tools.

Session
  open --url URL [--session DIR] [--brief TEXT] [--viewport desktop|tablet|mobile|WxH]
                         Open the window (or resume DIR). Returns when it is ready.
  hello                  Session info: target, brief, progress, current screen.
  wait [--timeout SEC]   Block until the user acts (message, next/back, pin, finish).
                         Returns {events:[...]} or {idle:true} after the timeout (default 540).
  say [--wait] [TEXT | -]
                         Show a message in the chat panel (Markdown). Use - or a
                         heredoc to read stdin. --wait: then wait for the user
                         (same output as `wait`).
  activity TEXT          Short status line ("Taking a screenshot…").
  set --focus F --scope S --brief B --changes C
  close [--message TEXT] Mark the session finished and close the window.

Screens
  show [N] [--full] [--no-navigate]
                         Make screen N current (default: the current one), go to
                         its url if needed, screenshot it and collect console
                         errors. Returns {screen, screenshot, console, site}.

Plan
  plan FILE|-            Set the screen plan: JSON array of {name, url, steps?}.
  current N [--no-navigate]
                         Make screen N current (navigates to its url).
  add-screen --name NAME [--url URL] [--after N]
  update-screen N [--status pending|visited|skipped] [--name ..] [--url ..]

Browser
  goto URL|/path   back   forward   reload   info
  screenshot [--full] [--label L] [--path P]
                         Saves into the session (or P) and prints the path.
  click SELECTOR | click --text TEXT
  fill (SELECTOR | --text LABEL) VALUE
  press KEY              Enter, Tab, Escape, ArrowDown, a, ...
  scroll up|down|top|bottom
  links [--all]          Links on the page (same origin unless --all).
  text [--max N]         Visible text of the page.
  console                JS errors/warnings since the last navigation.
  eval JS
  viewport desktop|tablet|mobile|WxH

Documents
  render FILE|FOLDER [--out DIR] [--dpi N]
                         Split a PDF, presentation (.pptx .key .odp), document
                         (.docx .odt) or a folder of images into one PNG per
                         page/slide. Prints file:// urls to use as stops.

Feedback
  feedback add --text T [--priority P1|P2|P3] [--type bug|ux|visual|copy|a11y|perf|feature|question]
               [--notes N] [--size S|M|L] [--screen N|global] [--pin-json JSON] [--screenshot PATH]
  feedback update ID [--priority ..] [--type ..] [--text ..] [--notes ..] [--size ..] [--status ..]
  feedback rm ID
  feedback list
  state                  Full session state (JSON).

Exit code is 0 on success. Output is JSON.
```

## Environment variables

| Variable | Effect |
|---|---|
| `WALKTHROUGH_APP` | path to the window app's executable (overrides discovery) |
| `WALKTHROUGH_NO_SANDBOX=1` | always start the window with `--no-sandbox` (Linux) |
| `WALKTHROUGH_DISABLE_GPU=1` | software rendering, for machines without a usable GPU (VMs, CI) |
| `WALKTHROUGH_DEBUG=1` | enables `debug-ui` (scripting and capturing the app's own UI) for windows opened with it set |
| `WALKTHROUGH_ACTIVE` | path to an `active.json`, to drive a window opened from another directory |

## Events returned by `wait` / `say --wait`

```json
{ "events": [ … ], "idle": false, "screen": { "n": 3, "of": 9, "name": "Settings", "url": "/settings" }, "url": "…", "queued": 0 }
```

| `type` | Fields | Meaning |
|---|---|---|
| `message` | `text`, `screen`, `url`, `pin?` (`selector`, `element_text`, `tag`, `screenshot`) | the user sent a chat message, optionally with a pinned element |
| `nav` | `action` (`next`/`back`/`goto`), `screen`, `navigated`, `note?` | the user moved between stops; the window has already navigated |
| `backlog_edit` | `op`, `id`, `fields` | the user changed or removed an item in the Backlog tab |
| `finish` | `reason`, `progress` | the user clicked Finish or closed the window; the chat is now locked |

`{"idle": true, "events": []}` means nothing happened before the timeout (540 s by default).

## Example: a minimal scripted session

```bash
W=~/.codex/skills/codex-walkthrough/bin/walkthrough
$W open --url https://example.com
echo '[{"name":"Home","url":"/"}]' | $W plan -
$W show 1
$W say --wait "**Screen 1/1 · Home**: what would you change?"
$W feedback add --text "Make the heading bigger" --priority P2 --type visual
$W close --message "Saved."
```
