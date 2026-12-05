# DocuFlow PDF engine (optional backend)

A small **local** service that powers DocuFlow's engine-backed tools:

- **True in-place find & replace** — removes matched glyphs and re-inserts the
  replacement (not a cover box).
- **Password protect / unlock** — AES-256 encryption with permissions, and
  password removal (pdf-lib can't encrypt, so this needs the engine).
- **PDF → Word** — editable `.docx` (or legacy `.doc`) via `pdf2docx`, with a
  PyMuPDF fallback. Fidelity depends on source layout.
- **Word → PDF** — headless Chrome + semantic HTML (`mammoth`), with a ReportLab
  fallback; supports `.docx`, `.doc`, and RTF. Available renderers affect fidelity.
- **Excel ⇄ PDF** — `.xlsx` → PDF (openpyxl + reportlab, grid/merges) and PDF
  tables → `.xlsx` (PyMuPDF `find_tables`). Excel→PDF checks worksheet bounds
  before loading and limits expanded workbook XML to 256 MiB.
- **PowerPoint → PDF** — slide rendering via headless Chrome or ReportLab;
  supports `.pptx` and `.ppt`, with format/layout limitations.
- **PDF → PowerPoint** — rendered slide backgrounds plus editable text overlays
  (`.pptx` / `.ppt`). Text is removed from the background before adding the
  overlays, so moving/deleting text does not reveal a duplicate underneath.
- **OCR** — make a scanned PDF searchable (Tesseract via PyMuPDF); pages that
  already have text are kept, image pages get an invisible text layer.
- **Reflow** — rewrite a whole paragraph and re-wrap it inside its box.
- **Presentation editing** — read a `.pptx`'s text outline, then apply text
  edits + slide delete/reorder.

- Engine: PyMuPDF + pdf2docx + reportlab. LibreOffice is not required.
- Binds to `127.0.0.1:8787` only. Files stay on the machine. Some conversion
  paths use temporary files that are removed after processing; the engine has
  no persistent document library.
- Entirely optional: the browser-only tools work without it.

## Run

Install Node/pnpm for the app, plus **Python ≥ 3.10 with venv/pip** for the engine.
Then, from the project root on Windows, macOS or Linux:

```sh
pnpm install
pnpm engine        # node server/run.mjs
```

The launcher creates `server/.venv` if absent, installs the project and its
dependencies from `pyproject.toml`, and starts `app.py`. It finds `py -3`, `python`
or `python3` as appropriate; no Bash or manual virtualenv activation is needed.
Later runs reuse the installation. `server/run.sh` remains a Unix wrapper for
the same Node launcher.

- **OCR:** install Tesseract and the needed language data separately. Tesseract
  must be on PATH. Set `TESSDATA_PREFIX` to the tessdata directory if language
  discovery fails. A scanned-page OCR failure returns an error; it does not
  return an unchanged PDF as a successful result.
- **HTML printing:** Chrome/Chromium on PATH is optional. The engine also checks
  its supported Playwright cache locations on Linux; use PATH for a portable
  setup. A fallback renderer is used when Chrome cannot print.
- **Health:** open [the health endpoint](http://127.0.0.1:8787/api/health) to
  inspect the engine version and available features. This does not guarantee
  that a particular OCR language is installed.

Stop the service with Ctrl-C. To update/repair dependencies after changing
`pyproject.toml`, use the virtualenv's own Python from the project root:

```powershell
# Windows PowerShell
& server/.venv/Scripts/python.exe -m pip install -e ./server
```

```sh
# macOS / Linux
server/.venv/bin/python -m pip install -e ./server
```

An existing `.venv` without its platform's interpreter is reported as a broken
installation. Recreate that virtualenv with Python before trying again.

Then in the app open **Edit PDF → Find & replace**, tick **Server engine**
(the status dot turns green), type your find/replace and hit **Replace in
document**. The edited PDF re-opens in the editor; download it or **Save** to
overwrite the library original.

## Tests

```sh
pnpm test:engine    # creates/reuses .venv, runs unittest discovery for test*.py
node --test server/engine-process.test.mjs  # interpreter/startup/teardown regressions
pnpm exec playwright install chromium      # first E2E run only
pnpm e2e           # starts Angular and the installed engine, or reuses a healthy engine
```

Playwright waits for the rendered Angular dashboard and uses two workers by default.
With neither a virtualenv nor a healthy
running engine, engine-backed tests explicitly skip. Once an engine is installed,
startup failure fails global setup with captured process output. A reused engine
is left running; only an engine started by the suite is stopped at teardown.
Run one E2E invocation at a time because separate runs share the same local ports.

## API

| Method | Path           | Body                                                  | Response |
|--------|----------------|-------------------------------------------------------|----------|
| GET    | `/api/health`  | —                                                     | `{ ok, engine, version, features }` |
| POST   | `/api/replace` | multipart: `file` (pdf) + `options` (JSON)            | edited `application/pdf`; `X-Matches`, `X-Pages` |
| POST   | `/api/protect` | `file` (pdf) + `options` `{userPassword, ownerPassword?, allowPrint?, allowCopy?, allowModify?}` | encrypted `application/pdf`; `X-Encrypted` |
| POST   | `/api/unlock`  | `file` (pdf) + `options` `{password}`                 | decrypted `application/pdf`; `X-Was-Encrypted` (400 on wrong password) |
| POST   | `/api/pdf-to-word` | `file` (pdf) + `options` `{password?, format?}`   | `.docx` or `.doc`                      |
| POST   | `/api/word-to-pdf` | `file` (docx / doc / rtf)                         | `application/pdf`                      |
| POST   | `/api/excel-to-pdf` | `file` (xlsx)                                    | `application/pdf`                      |
| POST   | `/api/pdf-to-excel` | `file` (pdf)                                     | `.xlsx`; `X-Tables` (tables found)     |
| POST   | `/api/ppt-to-pdf`  | `file` (pptx / ppt)                               | `application/pdf`                      |
| POST   | `/api/pdf-to-ppt`  | `file` (pdf)                                       | `.pptx` (high-res slides + textboxes)  |
| POST   | `/api/ocr`         | `file` (pdf) + `options` `{language?}`             | searchable `application/pdf`; `X-Ocr-Pages` |
| POST   | `/api/reflow`      | `file` (pdf) + `options` `{edits:[{page,rect,text,fontSize?,font?,align?}]}` | `application/pdf` |
| POST   | `/api/pptx-outline`| `file` (pptx)                                      | JSON `{slides:[{index,paras:[{id,text}]}]}` |
| POST   | `/api/pptx-apply`  | `file` (pptx) + `options` `{edits:[{id,text}],delete:[i],order:[i]}` | `.pptx` |

`replace` options:

```json
{ "find": "Acme", "replace": "Globex", "matchCase": false, "wholeWord": false }
```

## How it works

For every **text span** (a run of same-style text, usually a whole line) that
contains the term, the engine redacts the entire span and re-inserts its text
with the substitution applied *inline*. Because the whole span is re-laid-out in
one pass, the characters after the match flow naturally after the replacement —
a longer or shorter replacement no longer collides with, or leaves a gap before,
the following text. The replacement is drawn in the Base-14 face that best
matches the original span's family (sans / serif / mono), weight and slant, and
keeps the original colour and size, so the line's look is preserved. Matches that
straddle two spans fall back to a stamp at the match origin.

## Notes & limits

- Maximum upload size is **150 MiB per file**. Requests allow an additional
  1 MiB for multipart fields and options; oversized files/bodies return HTTP 413.
- Excel→PDF supports up to **2,000 rows and 40 columns per worksheet**, with a
  **256 MiB expanded workbook XML** limit checked before loading. Larger inputs
  return an explicit error identifying the limit or sheet dimensions.
- Replacement and paragraph reflow are atomic: an insertion failure or text
  that cannot fit at the supported minimum size (5 pt) returns an error instead
  of a PDF with removed/missing content. The original input remains available.
- Replacement glyphs come from the Base-14 fonts (Helvetica / Times / Courier,
  with bold & italic). The engine picks the closest match to the original, but
  glyphs those fonts can't encode (most non-Latin scripts) are dropped —
  embedding a Unicode font is a possible follow-up. A span re-rendered this way
  uses the matched Base-14 face, so a document set in an unusual font will show
  the edited line(s) in the nearest standard face.
- Find & replace re-flows text *within* each matched line, but does not re-wrap the surrounding
  paragraph. The separate Reflow endpoint re-wraps a single paragraph inside
  its box. Neither provides full document reflow across pages.
- The port is overridable in the browser via `window.DOCUFLOW_ENGINE_URL`.
