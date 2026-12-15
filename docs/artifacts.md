# Presentations, documents and other artifacts

If a browser can show it, you can walk through it. Codex picks stops so that **one stop = one thing you'd comment on**: a slide, a page, a section or a frame.

## Files

| Artifact | What Codex runs | Stops |
|---|---|---|
| PowerPoint / Keynote / ODP (`.pptx .ppt .key .odp`) | `walkthrough render deck.pptx`: LibreOffice converts it to a PDF, then one PNG per slide | one per slide |
| PDF | `walkthrough render report.pdf` | one per page |
| Word / ODT / RTF (`.docx .doc .odt .rtf`) | `walkthrough render spec.docx` | one per page (or per section for dense pages) |
| Spreadsheets (`.xlsx .ods`) | `walkthrough render model.xlsx` | one per printed page |
| A folder of images (mockups, exported frames) | `walkthrough render ./mockups/` | one per image, in name order |
| A single image | `walkthrough render screen.png` | one |
| Local HTML (a built site, a prototype export) | `file:///abs/path/index.html` | per page |

`render` writes the images into the session folder (`.walkthrough/<session>/pages/…`) and prints a `file://` URL for each page. Codex names the stops from the slide or page titles, for example *"Slide 3 – Pricing"*.

**Requirements:** LibreOffice (`libreoffice` or `soffice`) for anything that isn't a PDF or an image, and `pdftoppm` (poppler-utils) to split PDFs. Run `walkthrough doctor` to check. If a tool is missing, Codex will say so and suggest exporting the file to PDF or images yourself.

```
go through ~/Downloads/q3-plan.pptx with me, focus on clarity
walk through this PDF: docs/proposal.pdf
review the mockups in design/exports/
```

## Links

| Artifact | How | Stops |
|---|---|---|
| Google Slides | the share link (`…/edit#slide=id.<id>` or `…/present`) | one per slide |
| Google Docs, Notion, Confluence | the share link | per section (Codex scrolls) |
| Figma, Canva, Pitch, Miro | the share or prototype link | per frame, screen or board area |
| Storybook, a design-system site | the URL | per component or story |
| Codex artifacts and other hosted pages | the URL | per screen or section |

The left pane is a real browser. If something needs a login, sign in once in the window. The login is kept for future walkthroughs.

## What Codex looks for

Codex adjusts its first impressions to the kind of artifact:

- **Slides**: one message per slide, density, visual hierarchy, consistency (fonts, colours, alignment), typos, charts without a takeaway or units.
- **Documents**: structure, clarity, claims that need support, missing sections, consistency of terms.
- **Designs and mockups**: layout, spacing, consistency between screens, missing states (empty, error, loading).
- **Sites and apps**: UX, copy, visual polish, accessibility, broken links and console errors.

It all goes into the same backlog format, so *"implement F-1 to F-4"* works afterwards too. Codex edits the source deck or doc where it can, or tells you what to change where it can't.

## Native apps

For Android, iOS simulators and desktop apps, you drive the device or app. Codex captures each screen:

- Android: `adb exec-out screencap -p > …`
- iOS simulator: `xcrun simctl io booted screenshot …`
- Anything else: screenshots you take, or a folder of them

Each capture is shown on the left, and the walkthrough works the same way.
