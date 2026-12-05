# Audit Fixes Implementation Plan

**Goal:** Fix the twelve reported defects and the related test setup issues without changing the product's feature scope.

**Architecture:** Keep processing in the existing Angular services and Python engine. Fail operations atomically when output would lose content, persist editor changes before navigation, and enforce input limits before allocation.

**Tech Stack:** Angular 22, TypeScript, Vitest, Playwright, Flask, PyMuPDF, python-pptx, openpyxl.

**Spec:** The audit and the user's authorization to fix all findings in this chat.

## Constraints

- Work only in this attached worktree. Preserve the original checkout and unrelated edits.
- Keep successful API response shapes compatible; return useful errors for unsafe or incomplete conversions.
- Add meaningful regression cases for data loss and security boundaries, and run them against the pre-fix behavior where practical.
- No deployment, push, or merge.

## Task 1: Python engine safety and complete conversion

- [x] Reproduce redaction followed by failed insertion, reflow overflow, OCR failure, spreadsheet clipping, and duplicated PDF-to-PPT text with in-memory fixtures.
- [x] Escape all presentation text before rendering HTML; disable scripting in the renderer and remove the sandbox bypass.
- [x] Abort failed replacement/reflow atomically instead of returning an incomplete document.
- [x] Report OCR failures and oversized spreadsheets explicitly; render PDF-to-PPT background without its editable text.
- [x] Align file limits, preserve ordinary conversion controls, and run Python regression tests.

Files: `server/app.py`, `server/test_app.py`, engine documentation as needed.

## Task 2: Frontend persistence, source limits, and file operations

- [x] Reproduce editor navigation loss and draft reload loss.
- [x] Flush pending saves before route changes; restore sanitized drafts and keep independent new documents distinct.
- [x] Validate tool-source size before reading bytes, reject invalid folder destinations, remove duplicate open logging, and use unique sidebar keys.
- [x] Keep engine errors distinct from engine unavailability and run focused component/service regression tests.

Files: editor and routes, library/upload helpers, PDF source, files/details/viewer, sidebar, backend service; corresponding spec files.

## Task 3: Patched spreadsheet dependency and reliable test setup

- [x] Verify vendor-distributed SheetJS release and replace the affected dependency while preserving existing imports.
- [x] Refresh the lockfile and verify XLSX/CSV parsing and output.
- [x] Use platform-aware engine Python discovery, surface failed engine startup, wait for Angular before keyboard tests, and bound E2E worker count.
- [x] Add a cross-platform engine launcher and update startup/test documentation if necessary.

Files: `package.json`, `pnpm-lock.yaml`, Playwright/E2E configuration and fixtures, engine launcher, README/GUIDE.

## Task 4: Combined verification and independent review

- [x] Run unit tests, production build, engine regressions, and all E2E tests with the engine installed.
- [x] Review the complete diff independently for security bypasses, normal behavior regressions, and coverage of every audit item.
- [x] Fix confirmed review findings and repeat affected checks.
- [x] Report exact results and any remaining environment limitations with the change location.
