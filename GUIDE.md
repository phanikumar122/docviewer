# DocuFlow — Testing & Run Guide

This guide walks you through running **DocuFlow** and verifying that every part of it
actually works. Follow it top to bottom. No prior setup knowledge is assumed.

DocuFlow is an in-browser document workspace — by default nothing is uploaded to a server,
all files live in your browser's IndexedDB. On first launch it seeds a few **real demo
documents** so every viewer and tool is testable immediately.

> Office conversion, OCR, password protection/unlock, presentation editing, PDF reflow
> and true PDF text replacement use an **optional local engine** (see §8). It binds to
> `127.0.0.1`; files stay on your machine. Some conversions create temporary files that
> are removed afterward. The browser library remains in IndexedDB.

---

## 1. Prerequisites

| Requirement | Version | Check with |
|-------------|---------|------------|
| Node.js    | `^22.22.3` / `^24.15.0` / `≥26`; tested with 24.21 | `node --version` |
| pnpm       | 11.x    | `pnpm --version` |
| Browser    | Any modern Chromium / Firefox / Safari | — |
| Python (optional engine) | ≥ 3.10, with venv and pip | `python --version` (Windows) / `python3 --version` (Unix) |

> This project uses **pnpm**. If it is missing, run `npm install -g pnpm@11.28.5`,
> the version pinned by `package.json`.

---

## 2. Install dependencies

From the cloned project root (the directory containing `package.json`):

```bash
pnpm install
```

This installs everything listed in `package.json` and reads the pinned
`pnpm-lock.yaml`. It should finish with no errors.

---

## 3. Run the app (dev server)

```bash
pnpm start
```

- Wait for the line `➜ Local: http://localhost:4200/`.
- Open **http://localhost:4200** in your browser.
- Stop the server any time with `Ctrl-C`.

**✅ Pass:** the dashboard loads with a greeting, stats, a file-type donut chart, and a few
demo documents already present.

---

## 4. Production build

```bash
pnpm build
```

**✅ Pass:** exits with code `0` and writes the static bundle to `dist/docuflow/browser`.
A bundle-size budget warning is fine; an **error** is not.

To preview the production build like a real static deploy:

```bash
pnpm dlx http-server dist/docuflow/browser -p 8080
# then open http://localhost:8080
```

---

## 5. Automated tests

Run these to confirm the core logic is healthy before manual testing.

```bash
pnpm test     # unit tests (Vitest)   — expect all passing
pnpm e2e      # end-to-end (Playwright) — expect all passing
pnpm test:engine  # Python processing regressions; installs engine if necessary
node --test server/engine-process.test.mjs  # cross-platform startup regressions
```

> **First e2e run only**, install the browser once:
> ```bash
> pnpm exec playwright install chromium
> ```

For full E2E coverage, run `pnpm engine` once before `pnpm e2e` to install the engine.
Stop it with Ctrl-C or leave it running: E2E starts an installed engine automatically
or reuses a healthy one. Windows and Unix virtualenv layouts are supported. If
`server/.venv` is absent, engine tests explicitly skip; this is a browser-only run.
A broken virtualenv, startup failure or health timeout fails setup with diagnostics.
An engine that crashes after setup fails its tests rather than turning them into skips.

**✅ Pass:** all selected tests finish green. The E2E suite covers dashboard/demo
seeding, navigation, command palette, viewers, editors, PDF tools and engine conversions.
It starts Angular on port 4280 and limits parallelism to two workers so compilation
and document conversion do not contend with an unrestricted number of browsers.
Setup waits for a rendered Angular dashboard before starting the timed tests.
`pnpm e2e --workers=1` is available for a constrained machine.
Run one E2E invocation at a time: separate runs share ports 4280 and 8787 and
can otherwise stop a server another run is still using.

---

## 6. Manual test checklist

Do these in the running app (`pnpm start`). Each item is "do X → expect Y".

### Shell & navigation
- [ ] Sidebar collapses/expands and every nav link routes correctly.
- [ ] Press **⌘K / Ctrl-K** → command palette opens; type and jump to a page.

### Dashboard
- [ ] Stats, the file-type **donut chart**, recent & starred documents render.
- [ ] Drag a file from your desktop onto the dashboard → upload progress → file appears.

### File manager (**Files**)
- [ ] Switch grid/list, search, filter by type, and sort.
- [ ] Create a folder, move a file into it, rename, duplicate, and star a file.
- [ ] Select multiple files → bulk action works.
- [ ] Delete a file → it lands in **Trash** → restore it → it comes back.
- [ ] Reload the page → everything persists (it's in IndexedDB).

### Universal viewer (click a demo file to open)
- [ ] **PDF**: page nav, zoom, fit width/page, rotate, thumbnails, select text, in-doc
      search, print, download, fullscreen.
- [ ] **Image / SVG**: zoom + rotate (SVG renders sanitized).
- [ ] **DOCX**: opens read-only via mammoth.
- [ ] **XLSX / CSV**: table renders, sheet tabs switch.
- [ ] **Markdown / JSON / XML / Text**: render correctly.

### PDF tools (**Tools**) — all produce a real downloadable result
- [ ] **Merge** two PDFs into one.
- [ ] **Split** by per-page / ranges / fixed chunks.
- [ ] **Organize**: drag to reorder, duplicate, and delete pages.
- [ ] **Rotate**, **Images→PDF**, **PDF→Images**, **PDF→Text**.
- [ ] **Add page numbers**, **Add watermark**, **Compress** (lossless re-save).

### Edit PDF — change existing content (see §7 for the full how-to)
- [ ] Open **Edit PDF** (viewer toolbar button, sidebar nav, or `/tools/edit`).
- [ ] **Whiteout + text box**: cover locked text, retype on top → export → the change is burned in.
- [ ] **Find & Replace** panel (`replace` button): replace a word that appears in the demo PDF →
      old glyphs are covered, replacement stamped on top.
- [ ] Text box / highlight / rectangle / line / pen / insert image & signature all add and export.
- [ ] Undo/redo, per-page clear, and keyboard (Del / Ctrl-Z / Ctrl-Shift-Z / Esc) work.

### Image tools
- [ ] Convert an image between PNG / JPEG / WEBP with a quality slider.

### Engine-backed tools (start `pnpm engine` first)
- [ ] PDF⇄Word, PDF⇄Excel and PDF⇄PowerPoint produce downloadable outputs.
- [ ] Protect a PDF with a password, then unlock it with that password.
- [ ] Edit a paragraph with Reflow; edit/reorder/delete presentation slides.
- [ ] OCR an image-only PDF when Tesseract and its language data are installed;
      missing dependencies or processing failures show an error.

### Editor
- [ ] Rich-text: headings, bold/italic/underline, lists, alignment, links, undo/redo.
- [ ] Code editor (Markdown/JSON/XML) shows live Markdown preview.
- [ ] **Autosave** works; leaving with unsaved changes warns you.
- [ ] Export to HTML / Markdown / plain text saves back into the library.

### Settings
- [ ] Storage usage shows a real number.
- [ ] Clear activity, empty trash, and **Delete all data** each work (the last wipes
      everything and re-seeds demo files on next load).

Uploads and tool sources accept at most **150 MiB per file**. The engine additionally
allows 1 MiB of multipart request overhead. Excel→PDF accepts up to 2,000 rows and
40 columns per sheet, and checks expanded XLSX XML against a 256 MiB limit before
loading it. A larger sheet reports its dimensions instead of silently discarding
rows or columns.

---

## 7. Editing existing PDF content

PDFs don't store editable "documents" — text is baked into the page. DocuFlow gives you
**two ways** to change existing content, depending on how real you need the edit to be.

### A. Browser-only (default, no setup)

Open the **Edit PDF** tool — the `Edit PDF` button in the PDF viewer toolbar, the sidebar
nav entry, or go to `/tools/edit` (or `/tools/edit/:id` for a file already in your library).

- **Find & Replace** (toolbar `replace` button) — type the text to find and its replacement.
  It scans every page with pdf.js, matches **across split runs** with glyph-accurate boxes,
  covers the old glyphs with whiteout, and stamps the replacement on top. Leave the
  replacement blank to **redact** (cover only). Closest thing to in-place editing with no setup.
- **Manual whiteout + text box** — draw a whiteout cover over the locked text, add a text box
  on top, and retype. Best for one-off tweaks. Also available: highlight, rectangle, line,
  freehand pen, and insert image / signature.

Click **Export** to burn the overlays into a fresh PDF, or **Save** to overwrite the library original.

> **How this actually works:** the browser path *covers and restamps* — it does not rewrite
> the PDF's text runs. The original glyphs still exist underneath the white cover, so text
> extraction or copy-paste can still surface them. Fonts are StandardFonts/WinAnsi only, so
> non-Latin characters are sanitized to `?`. Rotated / scanned text won't match in Find & Replace.
> For a true removal, use path B.

### B. True in-place edit (optional local engine)

If you need the old text **actually removed** from the file (not covered), start the local
engine (§8), then in the Edit PDF Find & Replace panel tick **"Server engine"** (the status
dot shows running / offline). The button changes to **"Replace in document"** — the file is
sent to your local engine, which removes the matched glyphs via redactions and re-inserts
the replacement at the original baseline and size, then re-opens the edited result. Export /
Save then persist that server edit. The engine selects the closest Base-14 font;
unsupported non-Latin glyphs remain a limitation. A replacement that cannot fit
returns an error and leaves the input PDF unchanged.

### What neither path does

The engine's separate **Reflow** panel rewrites one paragraph inside its existing box.
It reports an error if the replacement cannot fit at the supported minimum font size.
Full reflow across pages, with surrounding content moved like a word processor, is
not implemented.

---

## 8. Optional local document engine

The browser tools work without the engine. Start it to enable true PDF replacement,
paragraph reflow, Office conversions, OCR, encryption/unlock and presentation editing.
It is a local Flask/PyMuPDF service, not a remote upload service.

```bash
pnpm engine
```

- **First run** finds Python ≥ 3.10 (`py -3` / `python` on Windows, `python3` / `python`
  on Unix), creates `server/.venv`, and installs `server/pyproject.toml` dependencies
  with pip. No Bash, virtualenv activation or `uv` is required.
- Serves on **http://127.0.0.1:8787** only. It has no persistent file library;
  temporary conversion files are cleaned up after each operation.
- **Scanned-page OCR** additionally needs Tesseract and language data installed on
  your machine. Set `TESSDATA_PREFIX` if PyMuPDF cannot find the language data.
- Chrome/Chromium on PATH is optional for HTML printing; without a usable browser,
  the available conversion fallback is used and output layout can differ.
- Leave it running in its own terminal; use the app as normal and toggle **Server engine** in
  the Edit PDF panel. Stop it with `Ctrl-C`.

**✅ Pass:** `pnpm engine` prints that it's serving on `127.0.0.1:8787`; in the Edit PDF panel
the engine status dot turns to **running**; a "Replace in document" run reports matches replaced
and the edited PDF re-opens with the old text genuinely gone.

Check [http://127.0.0.1:8787/api/health](http://127.0.0.1:8787/api/health) for
`{ok,engine,version,features}`. See [server/README.md](server/README.md) for endpoints,
conversion limits and setup repair commands. CORS allows localhost origins only.

> `pnpm test:engine` installs/reuses the same virtualenv and runs Python unittest
> discovery. Engine-backed E2E tests skip only when no virtualenv and no healthy
> engine exist. If an installed engine cannot start, fix the reported setup error.

---

## 9. Expected "not a bug" items

**Now available via the local engine** (`pnpm engine`): PDF→Word, Word→PDF,
Excel⇄PDF, PowerPoint⇄PDF, OCR (searchable scanned PDFs), password protect/unlock,
paragraph **reflow** in Edit PDF, and **Edit Presentation** (slide text + reorder/
delete). **Edit Spreadsheet** (Excel/CSV grid) runs in the browser, no engine.
Each engine tool shows a status pill; when the engine is off they prompt you to
start it rather than failing silently.

Still intentionally **not** implemented — do **not** report as failures:

- Graphical **layout** editing of spreadsheets/slides (we edit cell values and
  slide text, not shape positions, charts or animations).
- Full multi-page document **reflow** (reflow re-wraps one paragraph box).

---

## 10. Troubleshooting

| Symptom | Fix |
|---------|-----|
| `pnpm: command not found` | `npm install -g pnpm@11.28.5` |
| Port 4200 already in use | `pnpm exec ng serve --port 4300` |
| PDF viewer blank | Confirm `pdf.worker.min.mjs` is served (it's copied to the app root by the build); hard-refresh. |
| e2e fails to launch a browser | Run `pnpm exec playwright install chromium` once. |
| Weird state after testing | **Settings → Delete all data**, then reload. |
| "Server engine" stays **offline** | Start it with `pnpm engine` in a separate terminal; confirm it's serving on `127.0.0.1:8787`. The browser cover+restamp still works without it. |
| E2E engine setup fails | Read the captured engine error. Run `pnpm engine` directly; reinstall dependencies with the repair commands in `server/README.md` if needed. |
| OCR returns a missing language error | Install Tesseract language data and set `TESSDATA_PREFIX` to its tessdata directory if necessary. |

---

**Quick summary for a reviewer:**

```bash
pnpm install        # 1. deps
pnpm test           # 2. unit tests  (green)
pnpm test:engine    # 3. engine setup + regressions (requires Python ≥ 3.10)
pnpm exec playwright install chromium
pnpm e2e            # 4. full E2E; starts installed engine + Angular automatically
pnpm start          # 5. run → http://localhost:4200 → walk section 6 checklist
pnpm build          # 6. prod build (exit 0)
pnpm engine         # 7. local document engine for manual engine-backed tools (§8)
```
