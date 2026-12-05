"""Regression tests for complete, inert local document processing.

Run from the repository root with: server/.venv/Scripts/python -m unittest discover -s server -v
"""

import io
import json
import os
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pymupdf as fitz
from PIL import Image
from pptx import Presentation
from pptx.util import Inches
import openpyxl

import app as engine


def pdf_fixture(text="Original searchable text", *, width=300, height=200):
    with fitz.open() as doc:
        page = doc.new_page(width=width, height=height)
        if text:
            page.insert_text((30, 60), text, fontsize=12)
        return doc.tobytes()


def pptx_fixture(shape_text, table_text):
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    box = slide.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(1))
    box.text_frame.text = shape_text
    table = slide.shapes.add_table(1, 1, Inches(1), Inches(3), Inches(6), Inches(1)).table
    table.cell(0, 0).text = table_text
    out = io.BytesIO()
    prs.save(out)
    return out.getvalue()


class HtmlContent(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags = []
        self.text = []

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)

    def handle_data(self, data):
        self.text.append(data)


class EngineSafetyTests(unittest.TestCase):
    def setUp(self):
        self.client = engine.app.test_client()

    def post_file(self, route, data, options=None):
        return self.client.post(route, data={
            "file": (io.BytesIO(data), "input.pdf"),
            "options": json.dumps(options or {}),
        })

    def test_pptx_html_preserves_literal_text_without_creating_active_elements(self):
        examples = [
            ('<script>window.hacked=1</script>', '<img src=x onerror="window.hacked=2">'),
            ('</div><svg onload="window.hacked=3">', '<iframe src="file:///private"></iframe>'),
            ('Sales < forecast & "actual" > target', 'Literal &lt;script&gt; and <b>text</b>'),
        ]
        for shape_text, table_text in examples:
            with self.subTest(shape_text=shape_text):
                html = engine._pptx_to_html_deck(pptx_fixture(shape_text, table_text))
                parsed = HtmlContent()
                parsed.feed(html)
                self.assertTrue(set(parsed.tags).isdisjoint({"script", "svg", "iframe", "img", "b"}))
                self.assertIn(shape_text, parsed.text)
                self.assertIn(table_text, parsed.text)

    def test_html_renderer_disables_scripts_keeps_sandbox_and_uses_file_uri(self):
        observed = {}

        def render(command, **kwargs):
            observed["command"] = command
            uri = command[-1]
            from urllib.parse import unquote, urlparse
            from urllib.request import url2pathname
            observed["html"] = Path(url2pathname(unquote(urlparse(uri).path))).read_text(encoding="utf-8")
            target = next(arg.split("=", 1)[1] for arg in command if arg.startswith("--print-to-pdf="))
            Path(target).write_bytes(pdf_fixture("Rendered output"))
            return SimpleNamespace(returncode=0)

        with tempfile.TemporaryDirectory(prefix="document spaces # ") as parent:
            with patch.object(engine, "find_chrome", return_value="chrome"), \
                    patch("tempfile.tempdir", parent), patch("subprocess.run", side_effect=render):
                out = engine.print_html_to_pdf('<html><head></head><body><script>bad()</script>Normal</body></html>')
        self.assertIsNotNone(out)
        command = observed["command"]
        self.assertNotIn("--no-sandbox", command)
        self.assertIn('http-equiv="Content-Security-Policy"', observed["html"])
        self.assertIn("script-src 'none'", observed["html"])
        self.assertLess(observed["html"].index("Content-Security-Policy"), observed["html"].index("<script>"))
        self.assertTrue(command[-1].startswith("file:///"))
        self.assertNotIn(" ", command[-1])
        self.assertIn("%23", command[-1])

    @unittest.skipUnless(os.environ.get("DOCUFLOW_TEST_CHROME"), "Set DOCUFLOW_TEST_CHROME for real-browser rendering")
    def test_real_renderer_preserves_text_and_blocks_document_scripts(self):
        html = '''<!DOCTYPE html><html><head><style>p { color: red; }</style></head><body>
<p>Visible ordinary text &amp; literal &lt;script&gt;</p>
<script>document.body.innerHTML='SCRIPT EXECUTED'</script>
<img src=x onerror="document.body.innerHTML='HANDLER EXECUTED'"></body></html>'''
        with patch.object(engine, "find_chrome", return_value=os.environ["DOCUFLOW_TEST_CHROME"]):
            data = engine.print_html_to_pdf(html)
        self.assertIsNotNone(data, "Sandboxed renderer must still produce the ordinary document")
        with fitz.open(stream=data, filetype="pdf") as doc:
            text = "".join(page.get_text() for page in doc)
        self.assertIn("Visible ordinary text & literal <script>", text)
        self.assertNotIn("SCRIPT EXECUTED", text)
        self.assertNotIn("HANDLER EXECUTED", text)

    def test_replace_reports_insertion_failure_instead_of_returning_redacted_pdf(self):
        data = pdf_fixture()
        with patch.object(fitz.Page, "insert_text", side_effect=RuntimeError("font insertion unavailable")):
            response = self.post_file("/api/replace", data, {"find": "Original", "replace": "Revised"})
        self.assertEqual(response.status_code, 500)
        self.assertIn("insertion", response.get_json()["error"])
        with fitz.open(stream=data, filetype="pdf") as original:
            self.assertIn("Original", original[0].get_text())

    def test_replace_reports_zero_insertions_instead_of_returning_redacted_pdf(self):
        data = pdf_fixture()
        with patch.object(fitz.Page, "insert_text", return_value=0):
            response = self.post_file("/api/replace", data, {"find": "Original", "replace": "Revised"})
        self.assertEqual(response.status_code, 500)
        self.assertIn("error", response.get_json())

    def test_cross_span_replace_reports_insertion_failure(self):
        with fitz.open() as doc:
            page = doc.new_page(width=300, height=200)
            page.insert_text((30, 60), "Split ", fontsize=12)
            x = 30 + fitz.get_text_length("Split ", fontsize=12)
            page.insert_text((x, 60), "phrase", fontsize=12, fontname="hebo")
            data = doc.tobytes()
        with patch.object(fitz.Page, "insert_text", side_effect=RuntimeError("font insertion unavailable")):
            response = self.post_file("/api/replace", data, {"find": "Split phrase", "replace": "Revised"})
        self.assertEqual(response.status_code, 500)
        self.assertIn("insertion", response.get_json()["error"])

    def test_replace_and_explicit_deletion_still_succeed(self):
        for replacement in ("Revised", ""):
            with self.subTest(replacement=replacement):
                response = self.post_file("/api/replace", pdf_fixture(), {"find": "Original", "replace": replacement})
                self.assertEqual(response.status_code, 200)
                with fitz.open(stream=response.data, filetype="pdf") as result:
                    text = result[0].get_text()
                    self.assertNotIn("Original", text)
                    self.assertIn(replacement + " searchable text", text)

    def test_reflow_reports_overflow_instead_of_returning_empty_replacement(self):
        response = self.post_file("/api/reflow", pdf_fixture(), {"edits": [{
            "page": 1, "rect": [30, 45, 55, 65], "text": "too many words " * 100, "fontSize": 11,
        }]})
        self.assertEqual(response.status_code, 500)
        self.assertIn("fit", response.get_json()["error"].lower())

    def test_reflow_rejects_out_of_range_page_instead_of_ignoring_edit(self):
        response = self.post_file("/api/reflow", pdf_fixture(), {"edits": [{
            "page": 2, "rect": [30, 40, 250, 80], "text": "Replacement",
        }]})
        self.assertEqual(response.status_code, 500)
        self.assertIn("page", response.get_json()["error"].lower())

    def test_reflow_preserves_replacement_and_explicit_deletion(self):
        for replacement in ("Revised paragraph", ""):
            with self.subTest(replacement=replacement):
                response = self.post_file("/api/reflow", pdf_fixture(), {"edits": [{
                    "page": 1, "rect": [25, 40, 270, 90], "text": replacement, "fontSize": 11,
                }]})
                self.assertEqual(response.status_code, 200)
                with fitz.open(stream=response.data, filetype="pdf") as doc:
                    self.assertNotIn("Original", doc[0].get_text())
                    self.assertIn(replacement, doc[0].get_text())

    def test_ocr_reports_missing_language_instead_of_returning_unsearchable_success(self):
        with patch.object(fitz.Pixmap, "pdfocr_tobytes", side_effect=RuntimeError("missing language data")):
            response = self.post_file("/api/ocr", pdf_fixture(""), {"language": "missing"})
        self.assertEqual(response.status_code, 500)
        self.assertIn("missing language data", response.get_json()["error"])

    def test_ocr_allows_successfully_processed_blank_pages(self):
        with patch.object(fitz.Pixmap, "pdfocr_tobytes", return_value=pdf_fixture("")):
            response = self.post_file("/api/ocr", pdf_fixture(""))
        self.assertEqual(response.status_code, 200)

    def test_ocr_keeps_existing_text_and_counts_only_successful_ocr(self):
        data = pdf_fixture("Existing searchable document text")
        out, pages = engine.ocr_pdf(data)
        self.assertEqual(pages, 0)
        with fitz.open(stream=out, filetype="pdf") as doc:
            self.assertIn("Existing searchable document text", doc[0].get_text())
        with patch.object(fitz.Pixmap, "pdfocr_tobytes", return_value=pdf_fixture("Recognized document text")):
            out, pages = engine.ocr_pdf(pdf_fixture(""))
        self.assertEqual(pages, 1)
        with fitz.open(stream=out, filetype="pdf") as doc:
            self.assertIn("Recognized document text", doc[0].get_text())

    def test_excel_reports_oversized_sheet_instead_of_clipping_tail_cells(self):
        for row, column in ((2001, 1), (1, 41)):
            with self.subTest(row=row, column=column):
                wb = openpyxl.Workbook()
                wb.active.title = "Important totals"
                wb.active.cell(row, column, "TAIL MUST SURVIVE")
                data = io.BytesIO()
                wb.save(data)
                with self.assertRaisesRegex(ValueError, "Important totals"):
                    engine.excel_to_pdf(data.getvalue())

    def test_excel_checks_worksheet_size_before_loading_workbook(self):
        wb = openpyxl.Workbook()
        wb.active.title = "Large worksheet"
        wb.active.cell(2001, 1, "OUTSIDE LIMIT")
        data = io.BytesIO()
        wb.save(data)
        with patch("openpyxl.load_workbook", side_effect=AssertionError("workbook was loaded before preflight")) as load:
            with self.assertRaisesRegex(ValueError, "extends beyond"):
                engine.excel_to_pdf(data.getvalue())
            load.assert_not_called()

    def test_excel_keeps_ordinary_sheet_cells(self):
        wb = openpyxl.Workbook()
        wb.active.append(["Revenue", "Tail value"])
        data = io.BytesIO()
        wb.save(data)
        out = engine.excel_to_pdf(data.getvalue())
        with fitz.open(stream=out, filetype="pdf") as doc:
            text = "".join(page.get_text() for page in doc)
            self.assertIn("Revenue", text)
            self.assertIn("Tail value", text)

    def test_pdf_to_ppt_background_keeps_graphics_and_removes_editable_text(self):
        with fitz.open() as doc:
            page = doc.new_page(width=300, height=200)
            page.draw_rect(fitz.Rect(20, 100, 80, 150), fill=(1, 0, 0), color=(1, 0, 0))
            page.insert_text((30, 60), "EDITABLE ORIGINAL", fontsize=12)
            data = doc.tobytes()
        prs = Presentation(io.BytesIO(engine.pdf_to_ppt(data)))
        slide = prs.slides[0]
        self.assertIn("EDITABLE ORIGINAL", " ".join(s.text for s in slide.shapes if s.has_text_frame))
        background = Image.open(io.BytesIO(slide.shapes[0].image.blob)).convert("RGB")
        scale = background.width / 300
        text_crop = background.crop(tuple(round(v * scale) for v in (25, 40, 200, 70)))
        self.assertEqual(text_crop.getextrema(), ((255, 255), (255, 255), (255, 255)))
        red = background.getpixel((round(50 * scale), round(125 * scale)))
        self.assertEqual(red, (255, 0, 0))

    def test_file_cap_is_enforced_separately_from_multipart_overhead(self):
        # A small cap exercises the same byte boundary without allocating 150 MiB.
        with patch.object(engine, "MAX_UPLOAD", 1024), patch.dict(engine.app.config, {"MAX_CONTENT_LENGTH": 2048}), \
                patch.object(engine, "ocr_pdf", return_value=(pdf_fixture(), 0)), \
                patch.object(engine, "replace_in_pdf", return_value=(pdf_fixture(), 1, 1)):
            for route in ("/api/ocr", "/api/replace"):
                with self.subTest(route=route):
                    accepted = self.post_file(route, b"x" * 1024, {"find": "Original"})
                    rejected = self.post_file(route, b"x" * 1025, {"find": "Original"})
                    self.assertEqual(accepted.status_code, 200)
                    self.assertEqual(rejected.status_code, 413)
                    self.assertIn("error", rejected.get_json())

    def test_library_supported_150_mib_file_fits_with_multipart_overhead(self):
        # Multipart encoding spills to disk; only the engine's bounded read
        # allocates the complete file. This checks the public limit itself.
        with tempfile.TemporaryFile() as upload:
            upload.seek(150 * 1024 * 1024 - 1)
            upload.write(b"x")
            upload.seek(0)
            with patch.object(engine, "ocr_pdf", return_value=(pdf_fixture(), 0)):
                response = self.client.post("/api/ocr", data={
                    "file": (upload, "library-limit.pdf"), "options": "{}",
                })
                self.addCleanup(response.request.input_stream.close)
                self.addCleanup(response.close)
        self.assertEqual(response.status_code, 200)

    def test_request_body_limit_returns_json_and_local_cors_headers(self):
        with patch.dict(engine.app.config, {"MAX_CONTENT_LENGTH": 100}):
            response = self.client.post("/api/replace", data={"file": (io.BytesIO(b"x" * 101), "large.pdf")},
                                        headers={"Origin": "http://localhost:4200"})
        self.assertEqual(response.status_code, 413)
        self.assertTrue(response.is_json)
        self.assertIn("error", response.get_json())
        self.assertEqual(response.headers["Access-Control-Allow-Origin"], "http://localhost:4200")


if __name__ == "__main__":
    unittest.main()
