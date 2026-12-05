# Electric Studio Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign DocuFlow's frontend with the approved Electric Studio palette, a genuinely interactive local-first landing page, and a consistent responsive workspace across all routes.

**Architecture:** Keep Angular routes and document services intact. Replace the global design tokens and reusable component styling first, then update the shell, landing page, high-traffic workspace views, and dense viewer/editor work areas. The landing page will call existing upload and catalog interfaces; no server API or document behavior changes are required.

**Tech Stack:** Angular 22 standalone components, Tailwind CSS 4, TypeScript, GSAP 3, Playwright, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-electric-studio-frontend-redesign-design.md`

## Global Constraints

- DocuFlow is a local document workspace. Files live in the browser library; selected Office, OCR, password, reflow, and presentation features use the optional engine bound to localhost.
- Do not imply files are sent to a remote service, and do not add account, cloud storage, billing, AI, or collaboration claims.
- Preserve existing Angular routes, document operations, engine contracts, persistence behavior, and keyboard shortcuts.
- This change is frontend-only. It may add frontend interaction state, but does not change server APIs or processing behavior.
- Keep the existing Angular 22, Tailwind CSS 4, Lucide icon set, and GSAP dependencies. Do not add a UI or animation dependency.

---

### Task 1: Electric Studio tokens and shared primitives

**Files:**
- Modify: `src/styles.css`
- Modify: `src/app/core/models/file-kinds.ts`
- Modify: `src/app/shared/components/page-header.component.ts`
- Modify: `src/app/shared/components/empty-state.component.ts`
- Modify: `src/app/shared/components/tool-result.component.ts`
- Modify: `src/app/shared/components/drop-zone.component.ts`
- Modify: `src/app/shared/components/file-badge.component.ts`
- Modify: `src/app/shared/components/spinner.component.ts`
- Create: `e2e/frontend-redesign.spec.ts`

**Interfaces:**
- Consumes: the existing `@theme inline` token names in `src/styles.css` and existing component inputs/outputs.
- Produces: stable paper/ink/cobalt/citrus tokens used by Tailwind utilities and all shared visual primitives. Keep existing component APIs unchanged.

- [ ] **Step 1: Add a failing palette assertion.** Add this test to `e2e/frontend-redesign.spec.ts`:

```ts
import { test, expect } from '@playwright/test';

test('uses the Electric Studio paper and cobalt tokens', async ({ page }) => {
  await page.goto('/dashboard');
  const colors = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      canvas: root.getPropertyValue('--bg-base').trim(),
      accent: root.getPropertyValue('--accent').trim(),
      highlight: root.getPropertyValue('--highlight').trim(),
    };
  });
  expect(colors).toEqual({ canvas: '#f6f4ee', accent: '#4057e7', highlight: '#d9f06a' });
});
```

- [ ] **Step 2: Run the focused test and confirm it fails on the old palette.**

Run: `pnpm e2e --grep "Electric Studio paper and cobalt tokens"`

Expected: FAIL because `--bg-base`, `--accent`, and `--highlight` still use the emerald palette.

- [ ] **Step 3: Replace the global palette and surface rules.** In `src/styles.css`, set the spec's warm paper canvas, white/neutral work surfaces, deep charcoal-navy text, cobalt/indigo action, citrus highlight, semantic status colors, and visible focus ring. Remove the animated body aurora and blanket backdrop blur. Keep radius and shadow tokens but reduce surface elevation to a quiet border plus subtle shadow. Define a `.highlight` utility for citrus selection/decoration and keep all text on accessible foreground tokens. The core token values are:

```css
:root {
  --bg-base: #f6f4ee;
  --bg: #f8f7f2;
  --surface: #ffffff;
  --surface-2: #efeee8;
  --fg: #18212d;
  --accent: #4057e7;
  --highlight: #d9f06a;
  --ring: #4057e7;
}
```

- [ ] **Step 4: Restyle the shared primitives using only tokens.** Update the listed shared components so titles, upload sources, badges, empty states, progress indicators, and successful results use the new palette and solid surfaces. Preserve all existing labels, input/output names, event names, and file-kind distinctions. Keep PDF annotation colors in `edit-pdf.model.ts` and `pdf.service.ts` unchanged because they affect exported document content.

- [ ] **Step 5: Re-run the palette assertion and frontend unit suite.**

Run: `pnpm e2e --grep "Electric Studio paper and cobalt tokens"`

Expected: PASS with `#f6f4ee`, `#4057e7`, and `#d9f06a` returned from the root tokens.

Run: `pnpm test`

Expected: all existing Vitest tests pass.

- [ ] **Step 6: Commit the design system slice.**

```bash
git add src/styles.css src/app/core/models/file-kinds.ts src/app/shared/components/page-header.component.ts src/app/shared/components/empty-state.component.ts src/app/shared/components/tool-result.component.ts src/app/shared/components/drop-zone.component.ts src/app/shared/components/file-badge.component.ts src/app/shared/components/spinner.component.ts e2e/frontend-redesign.spec.ts
git commit -m "feat: add Electric Studio design system"
```

### Task 2: Workspace shell and navigation

**Files:**
- Modify: `src/app/layout/shell.component.ts`
- Modify: `src/app/layout/sidebar/sidebar.component.ts`
- Modify: `src/app/layout/topbar/topbar.component.ts`
- Modify: `src/app/layout/command-palette/command-palette.component.ts`
- Modify: `src/app/layout/toast-host.component.ts`
- Modify: `src/app/layout/confirm-host.component.ts`
- Modify: `src/app/layout/file-picker-host.component.ts`
- Modify: `src/app/layout/upload-progress.component.ts`
- Modify: `e2e/frontend-redesign.spec.ts`

**Interfaces:**
- Consumes: `UiStateService`, `UploadService`, `NAV_SECTIONS`, and the token contract from Task 1.
- Produces: ink-dark desktop/mobile navigation, a light workspace topbar, and accessible overlay/control styling without changing state/service APIs.

- [ ] **Step 1: Add a failing mobile drawer test.** Add:

```ts
test('opens the mobile workspace navigation and follows a link', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/dashboard');
  const menu = page.getByRole('button', { name: 'Open menu' });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('link', { name: 'All Files' }).click();
  await expect(page).toHaveURL(/\/files$/);
  await expect(page.getByRole('heading', { name: 'All Files' })).toBeVisible();
});
```

- [ ] **Step 2: Run the focused test and confirm the new accessibility assertion fails.**

Run: `pnpm e2e --grep "mobile workspace navigation"`

Expected: FAIL because the current mobile menu button does not expose its expanded state.

- [ ] **Step 3: Redesign the shell, sidebar, and topbar.** Apply the dark ink navigation surface, cobalt active route, restrained citrus active marker, clear logo treatment, responsive drawer, and light topbar search/action controls. Add `[attr.aria-expanded]="ui.mobileSidebarOpen()"` and state-based `aria-label` text to the mobile menu button. Preserve collapsed desktop sidebar, keyboard shortcut, upload, create, and route links.

- [ ] **Step 4: Restyle the command palette and shared overlays.** Apply the same focus, border, solid surface, empty/loading, confirmation, file-picker, toast, and upload-progress patterns to the listed host components. Preserve their existing keyboard and service behavior.

- [ ] **Step 5: Run shell regression checks.**

Run: `pnpm e2e --grep "mobile workspace navigation|command palette opens"`

Expected: both the mobile navigation test and existing command-palette test pass.

- [ ] **Step 6: Commit the shell slice.**

```bash
git add src/app/layout/shell.component.ts src/app/layout/sidebar/sidebar.component.ts src/app/layout/topbar/topbar.component.ts src/app/layout/command-palette/command-palette.component.ts src/app/layout/toast-host.component.ts src/app/layout/confirm-host.component.ts src/app/layout/file-picker-host.component.ts src/app/layout/upload-progress.component.ts e2e/frontend-redesign.spec.ts
git commit -m "feat: redesign workspace navigation"
```

### Task 3: Interactive landing page

**Files:**
- Modify: `src/app/features/landing/landing.component.ts`
- Modify: `src/app/features/landing/landing.component.html`
- Modify: `src/app/features/landing/landing.component.css`
- Modify: `e2e/frontend-redesign.spec.ts`

**Interfaces:**
- Consumes: `UploadService.importAll()` / `pickAndImport()`, `TOOLS`, `CATEGORY_LABELS`, `Router`, and existing `IconComponent`.
- Produces: a real local import action, a category-filtered workflow preview linked to tool routes, an import status live region, and a user-triggered one-shot animation with replay.

- [ ] **Step 1: Add failing landing interaction tests.** Add tests for file-picker import, real tool navigation, and reduced motion:

```ts
test('imports a file from the landing page into the local workspace', async ({ page }) => {
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /choose files/i }).click();
  await (await chooser).setFiles({
    name: 'landing-note.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Stored locally'),
  });
  await expect(page.getByRole('status')).toContainText(/import/i);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('landing-note.txt').first()).toBeVisible();
});

test('shows a useful inline error when a landing import exceeds the file limit', async ({ page }) => {
  await page.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Blob.prototype, 'size')!;
    Object.defineProperty(Blob.prototype, 'size', {
      configurable: true,
      get() {
        const blob = this as Blob & { name?: string };
        return blob.name === 'oversized.txt' ? 151 * 1024 * 1024 : descriptor.get!.call(this);
      },
    });
  });
  await page.goto('/');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /choose files/i }).click();
  await (await chooser).setFiles({
    name: 'oversized.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('small fixture'),
  });
  await expect(page.getByRole('status')).toContainText(/exceeds the 150MB limit/i);
  await expect(page).toHaveURL(/\/$/);
});

test('landing tool categories link to real routes without hover', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Convert' }).click();
  const tool = page.getByRole('link', { name: /PDF to Word/i });
  await expect(tool).toBeVisible();
  await tool.click();
  await expect(page).toHaveURL(/\/tools\/pdf-to-word$/);
});

test('reduced motion keeps the landing workflow visible and user controlled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /documents/i }).first()).toBeVisible();
  const workflow = page.getByTestId('workflow-preview');
  await expect(workflow).toHaveAttribute('data-current-step', '0');
  await page.getByRole('button', { name: /next step/i }).click();
  await expect(workflow).toHaveAttribute('data-current-step', '1');
});
```

- [ ] **Step 2: Run only these landing tests and confirm they fail against the current static page.**

Run: `pnpm e2e --grep "imports a file from the landing|landing import exceeds|landing tool categories|reduced motion keeps the landing"`

Expected: FAIL because the current page lacks the import action, inline size-limit error, category tabs, and workflow state.

- [ ] **Step 3: Replace the static landing composition.** Build a responsive hero with concise local-first copy, a CSS/HTML product preview, accessible import picker/drop affordance, real route actions, interactive tool categories from `TOOLS`, privacy/format/tool sections, and a final workspace CTA. Remove the screenshots that show the superseded interface. Add these view states in the landing component:

```ts
protected readonly importState = signal<'idle' | 'importing' | 'success' | 'error'>('idle');
protected readonly activeCategory = signal<ToolCategory>('organize');
protected readonly workflowStep = signal(0);
```

Use a `role="status"` live region for import feedback because the landing page has no shell toast host. Navigate to `/dashboard` after successful import.

- [ ] **Step 4: Add scoped GSAP motion and cleanup.** In the landing component, create one GSAP context after render, animate the hero entrance, and build a paused one-shot timeline for the workflow preview. The timeline starts only from the replay/step controls, is reverted on destroy, and is skipped when `matchMedia('(prefers-reduced-motion: reduce)')` matches. In reduced-motion mode, update the workflow signal and visible content immediately without transforms. Keep the timeline scoped to the host:

```ts
this.motionContext = gsap.context(() => {
  this.workflowTimeline = gsap.timeline({ paused: true });
  this.workflowTimeline.fromTo('.workflow-document', { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.35 });
}, this.host.nativeElement);
```

- [ ] **Step 5: Run the landing interaction tests.**

Run: `pnpm e2e --grep "imports a file from the landing|landing import exceeds|landing tool categories|reduced motion keeps the landing"`

Expected: all four tests pass; the imported file appears in the workspace, oversized input stays on the landing page with a useful error, and the displayed tool follows its catalog route.

- [ ] **Step 6: Commit the landing slice.**

```bash
git add src/app/features/landing/landing.component.ts src/app/features/landing/landing.component.html src/app/features/landing/landing.component.css e2e/frontend-redesign.spec.ts
git commit -m "feat: build interactive Electric Studio landing page"
```

Keep screenshot assets if another route uses them; otherwise remove them only when the new code no longer references them.

### Task 4: Dashboard and file manager hierarchy

**Files:**
- Modify: `src/app/features/dashboard/dashboard.component.html`
- Modify: `src/app/features/dashboard/dashboard.component.ts`
- Modify: `src/app/features/files/files.component.html`
- Modify: `src/app/features/files/files.component.ts`
- Modify: `src/app/features/files/file-details.component.ts`
- Modify: `e2e/frontend-redesign.spec.ts`

**Interfaces:**
- Consumes: existing `LibraryService`, `UploadService`, `UiStateService`, existing `DocFile` and file-kind metadata.
- Produces: clearer dashboard actions/stats/recent-file layout and a file manager with distinct navigation, filters, selections, and bulk actions. Preserve all signals and existing file operation APIs.

- [ ] **Step 1: Add failing responsive workflow checks.** Extend `e2e/frontend-redesign.spec.ts` to open `/dashboard` and `/files` at 375 px and 1280 px and assert `document.documentElement.scrollWidth <= window.innerWidth`. Require a dashboard `region` named `Workspace overview`, a dashboard `region` named `Recent documents`, and a file-manager `searchbox` named `Search files`, in addition to reachable upload/create, view, and selection controls. Those accessible names are part of the redesign contract and fail before the structural hierarchy change. Use this viewport assertion:

```ts
await expect(page.getByRole('region', { name: 'Workspace overview' })).toBeVisible();
await expect(page.getByRole('region', { name: 'Recent documents' })).toBeVisible();
await expect(page.getByRole('searchbox', { name: 'Search files' })).toBeVisible();
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
expect(overflow).toBe(false);
```

- [ ] **Step 2: Run the focused tests and confirm at least the 375 px dashboard check fails on the old layout.**

Run: `pnpm e2e --grep "workspace layouts fit mobile and desktop"`

Expected: FAIL on the old workspace layout or missing named control assertion.

- [ ] **Step 3: Recompose the dashboard around real actions and data.** Keep computed stats real, make upload and new-document actions primary, align recent documents and quick tools, and give chart/activity/starred regions a deliberate secondary hierarchy. Use the approved palette and preserve file navigation behavior.

- [ ] **Step 4: Recompose file controls and rows/cards.** Separate folder/path navigation, search/filter/sort, grid/list control, selection, bulk actions, and file details. Preserve existing keyboard selection, upload, drag/drop, star, rename, move, duplicate, delete, restore, and download handlers.

- [ ] **Step 5: Run dashboard and file regressions.**

Run: `pnpm e2e --grep "dashboard loads|sidebar navigation|workspace layouts fit mobile and desktop|file manager"`

Expected: dashboard, navigation, file-manager, and viewport assertions pass without horizontal overflow at either viewport width.

- [ ] **Step 6: Commit the workspace slice.**

```bash
git add src/app/features/dashboard/dashboard.component.html src/app/features/dashboard/dashboard.component.ts src/app/features/files/files.component.html src/app/features/files/files.component.ts src/app/features/files/file-details.component.ts e2e/frontend-redesign.spec.ts
git commit -m "feat: refresh dashboard and file manager UX"
```

### Task 5: Tool catalog and shared tool workflow surfaces

**Files:**
- Modify: `src/app/features/pdf-tools/tools-home.component.ts`
- Modify: `src/app/features/pdf-tools/tools.catalog.ts`
- Modify: `src/app/features/converters/converters.component.ts`
- Modify: `src/app/features/image-tools/image-tools.component.ts`
- Modify: `src/app/features/settings/settings.component.ts`
- Modify: `src/app/features/pdf-tools/engine-gate.component.ts`
- Modify: `src/app/features/pdf-tools/compress.component.ts`
- Modify: `src/app/features/pdf-tools/extract-text.component.ts`
- Modify: `src/app/features/pdf-tools/images-to-pdf.component.ts`
- Modify: `src/app/features/pdf-tools/merge.component.ts`
- Modify: `src/app/features/pdf-tools/office-convert.component.ts`
- Modify: `src/app/features/pdf-tools/organize.component.ts`
- Modify: `src/app/features/pdf-tools/page-numbers.component.ts`
- Modify: `src/app/features/pdf-tools/pdf-to-images.component.ts`
- Modify: `src/app/features/pdf-tools/pdf-to-word.component.ts`
- Modify: `src/app/features/pdf-tools/ppt-editor.component.ts`
- Modify: `src/app/features/pdf-tools/protect.component.ts`
- Modify: `src/app/features/pdf-tools/rotate.component.ts`
- Modify: `src/app/features/pdf-tools/sheet-editor.component.ts`
- Modify: `src/app/features/pdf-tools/split.component.ts`
- Modify: `src/app/features/pdf-tools/watermark.component.ts`
- Modify: `src/app/features/pdf-tools/word-to-pdf.component.ts`
- Modify: `e2e/frontend-redesign.spec.ts`

**Interfaces:**
- Consumes: `TOOLS`, `CATEGORY_LABELS`, existing tool routes and `EngineGateComponent` behavior.
- Produces: searchable/filterable tool discovery using real catalog entries, clear engine requirement labels, and consistent page/operation/result states across tool routes without changing processing handlers.

- [ ] **Step 1: Add a failing catalog filter and engine disclosure test.** Add this test to `e2e/frontend-redesign.spec.ts`; no assertion may depend on hover:

```ts
test('tool catalog filters real routes and discloses local engine requirements', async ({ page }) => {
  await page.goto('/tools');
  await page.getByRole('tab', { name: 'Convert' }).click();
  const wordTool = page.getByRole('link', { name: /PDF to Word/i });
  await expect(wordTool).toBeVisible();
  await expect(wordTool).toContainText(/local engine/i);
  await page.getByRole('tab', { name: 'Edit' }).click();
  await expect(page.getByRole('link', { name: 'Edit PDF' })).toBeVisible();
});
```

- [ ] **Step 2: Run the focused catalog test and confirm it fails on the grouped static catalog.**

Run: `pnpm e2e --grep "tool catalog filters real routes"`

Expected: FAIL because the catalog currently has no interactive filter/search controls.

- [ ] **Step 3: Make the catalog use the existing route metadata.** Add keyboard-operable category filters and search over `TOOLS`; retain implemented/unimplemented semantics; show `tool.note` for engine-backed entries before navigation; use real route links for cards. Keep the existing tool list and descriptions accurate.

- [ ] **Step 4: Restyle non-editor tool surfaces.** Align converters, image tools, settings, engine gate, and individual PDF tool upload/configuration/result states with the shared tokens and primitives. Keep engine unavailable/error messages distinct and preserve every existing action and route.

- [ ] **Step 5: Verify catalog and representative tools.**

Run: `pnpm e2e --grep "tool catalog|PDF tools catalog|PDF to Excel through the UI|Password-protect a PDF through the UI"`

Expected: category/search interaction and existing engine-backed controls render and behave as before.

- [ ] **Step 6: Commit the tools slice.**

```bash
git add src/app/features/pdf-tools/tools-home.component.ts src/app/features/pdf-tools/tools.catalog.ts src/app/features/converters/converters.component.ts src/app/features/image-tools/image-tools.component.ts src/app/features/settings/settings.component.ts src/app/features/pdf-tools/engine-gate.component.ts src/app/features/pdf-tools/compress.component.ts src/app/features/pdf-tools/extract-text.component.ts src/app/features/pdf-tools/images-to-pdf.component.ts src/app/features/pdf-tools/merge.component.ts src/app/features/pdf-tools/office-convert.component.ts src/app/features/pdf-tools/organize.component.ts src/app/features/pdf-tools/page-numbers.component.ts src/app/features/pdf-tools/pdf-to-images.component.ts src/app/features/pdf-tools/pdf-to-word.component.ts src/app/features/pdf-tools/ppt-editor.component.ts src/app/features/pdf-tools/protect.component.ts src/app/features/pdf-tools/rotate.component.ts src/app/features/pdf-tools/sheet-editor.component.ts src/app/features/pdf-tools/split.component.ts src/app/features/pdf-tools/watermark.component.ts src/app/features/pdf-tools/word-to-pdf.component.ts e2e/frontend-redesign.spec.ts
git commit -m "feat: refresh tool discovery and workflows"
```

### Task 6: Viewer, document editor, and PDF editor work areas

**Files:**
- Modify: `src/app/features/viewer/viewer.component.html`
- Modify: `src/app/features/viewer/pdf-viewer.component.html`
- Modify: `src/app/features/viewer/pdf-viewer.component.css`
- Modify: `src/app/features/editor/editor.component.html`
- Modify: `src/app/features/editor/editor.component.css`
- Modify: `src/app/features/pdf-tools/edit/edit-pdf.component.html`
- Modify: `src/app/features/pdf-tools/edit/edit-pdf.component.css`
- Modify: `e2e/frontend-redesign.spec.ts`

**Interfaces:**
- Consumes: existing document state, editor save guards, PDF canvas/annotation state, and shared token/primitives from prior tasks.
- Produces: consistent editor/viewer chrome while preserving editing density, canvas coordinates, selection, save/export, and keyboard semantics.

- [ ] **Step 1: Add failing viewport and keyboard-focus checks for work areas.** Reuse the seeded PDF and editor routes to assert the PDF canvas, viewer controls, editor input, and PDF-edit toolbar remain visible at desktop and 375 px. Require the viewer toolbar to expose `role="toolbar"` with accessible name `PDF viewing tools`, and the PDF edit toolbar to expose `role="toolbar"` with accessible name `PDF editing tools`; these new labels make this check fail before the work-area redesign. After focusing with the keyboard, read the ring through computed styles:

```ts
await expect(page.getByRole('toolbar', { name: 'PDF viewing tools' })).toBeVisible();
await expect(page.getByRole('toolbar', { name: 'PDF editing tools' })).toBeVisible();
await page.keyboard.press('Tab');
const outline = await page.locator(':focus').evaluate((el) => getComputedStyle(el).outlineStyle);
expect(outline).not.toBe('none');
```

- [ ] **Step 2: Run the focused work-area checks and confirm any existing overflow/focus gaps.**

Run: `pnpm e2e --grep "viewer and editors remain usable"`

Expected: record the current failure before changing layout.

- [ ] **Step 3: Restyle viewer and editors without changing document rendering.** Improve toolbar grouping, selected states, title/metadata panels, editor page spacing, and mobile overflow. Leave PDF annotation color constants and canvas coordinate logic untouched.

- [ ] **Step 4: Run existing edit/viewer workflows and the new layout checks.**

Run: `pnpm e2e --grep "viewer and editors remain usable|opening a demo PDF|click existing PDF text to edit|edit a PDF: whiteout|find & replace existing PDF text|navigation saves a last text edit"`

Expected: canvas, click-to-edit, find/replace, editor persistence, and responsive assertions pass.

- [ ] **Step 5: Commit the viewer/editor slice.**

```bash
git add src/app/features/viewer/viewer.component.html src/app/features/viewer/pdf-viewer.component.html src/app/features/viewer/pdf-viewer.component.css src/app/features/editor/editor.component.html src/app/features/editor/editor.component.css src/app/features/pdf-tools/edit/edit-pdf.component.html src/app/features/pdf-tools/edit/edit-pdf.component.css e2e/frontend-redesign.spec.ts
git commit -m "feat: refresh document work area UX"
```

### Task 7: Route matrix, responsive checks, and final review

**Files:**
- Create: `e2e/frontend-routes.spec.ts`
- Modify: `e2e/frontend-redesign.spec.ts`
- If review identifies a regression, modify only the responsible files from Tasks 1–6.

**Interfaces:**
- Consumes: the completed Electric Studio UI and all routes in `src/app/app.routes.ts`.
- Produces: route rendering, viewport, reduced-motion, and focus evidence for the full frontend redesign.

- [ ] **Step 1: Add a route rendering matrix.** Visit `/`, `/dashboard`, `/files`, `/recent`, `/starred`, `/trash`, `/tools`, `/converters`, `/image-tools`, `/settings`, and each static tool route: `/tools/merge`, `/tools/split`, `/tools/organize`, `/tools/rotate`, `/tools/images-to-pdf`, `/tools/pdf-to-images`, `/tools/extract-text`, `/tools/watermark`, `/tools/page-numbers`, `/tools/compress`, `/tools/protect`, `/tools/pdf-to-word`, `/tools/word-to-pdf`, `/tools/excel-to-pdf`, `/tools/pdf-to-excel`, `/tools/ppt-to-pdf`, `/tools/pdf-to-ppt`, `/tools/ocr`, `/tools/edit-sheet`, `/tools/edit-ppt`, and `/tools/edit`. For each path, assert the URL is stable, `main` is visible, and no `pageerror` fired. Verify viewer/editor dynamic routes through real UI navigation. Implement the static sweep as:

```ts
const routes = [
  '/', '/dashboard', '/files', '/recent', '/starred', '/trash', '/tools', '/converters', '/image-tools', '/settings',
  '/tools/merge', '/tools/split', '/tools/organize', '/tools/rotate', '/tools/images-to-pdf', '/tools/pdf-to-images',
  '/tools/extract-text', '/tools/watermark', '/tools/page-numbers', '/tools/compress', '/tools/protect',
  '/tools/pdf-to-word', '/tools/word-to-pdf', '/tools/excel-to-pdf', '/tools/pdf-to-excel', '/tools/ppt-to-pdf',
  '/tools/pdf-to-ppt', '/tools/ocr', '/tools/edit-sheet', '/tools/edit-ppt', '/tools/edit',
];

for (const route of routes) {
  test(`renders ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(route);
    expect(new URL(page.url()).pathname).toBe(route);
    await expect(page.locator('main')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
```

- [ ] **Step 2: Add mobile overflow coverage.** At 375×812, visit `/`, `/dashboard`, `/files`, `/tools`, `/viewer/<seeded-id>` via UI, and `/tools/edit` and assert `document.documentElement.scrollWidth <= window.innerWidth`. Open the mobile navigation and confirm the drawer links can be reached and selected.

- [ ] **Step 3: Add reduced-motion coverage.** Emulate `reducedMotion: 'reduce'` before opening `/`; assert hero and workflow content is visible, workflow stays on step `0` until clicked, computed content opacity is `1` with no translate transform, then click Next and confirm the content changes immediately. Repeat a visibility check on `/dashboard`.

- [ ] **Step 4: Run the full frontend checks.**

Run: `pnpm test`

Expected: all Vitest tests pass.

Run: `pnpm build`

Expected: Angular production build exits with code 0.

Run: `pnpm e2e`

Expected: all Playwright tests pass, including the route matrix, file import, tool navigation, mobile overflow, reduced motion, and existing document workflows.

- [ ] **Step 5: Run 21st visual review and inspect the final diff.** Run `21st review` on changed frontend files. Apply only deterministic, low-risk findings. If the review endpoint returns the same HTTP 401 as `21st search`, record that the service was unavailable and complete the local route/responsive checks instead. Then run `git diff --check` and confirm no backend/server files changed in this frontend implementation.

- [ ] **Step 6: Report the completed scope and verification.** List the shared visual system, responsive shell, animated landing interactions, workspace/tool screen updates, exact test counts, and any remaining limitations. Keep the work on `codex/audit-fixes`; do not push or merge.
