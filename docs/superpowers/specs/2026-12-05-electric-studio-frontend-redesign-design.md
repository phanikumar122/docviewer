# Electric Studio Frontend Redesign

**Status:** Draft for user review. Implementation has not started.

## Goal

Give DocuFlow a coherent, polished SaaS-style frontend that makes its local-first document workflows easy to discover and pleasant to use. Replace the current emerald glass visual language with the user-selected Electric Studio direction: warm paper surfaces, ink-dark navigation, cobalt/indigo actions, and a restrained citrus highlight. Make the landing page more animated and interactive, and carry the same visual system through every workspace and tool route.

## Product facts and constraints

- DocuFlow is a local document workspace. Files live in the browser library; selected Office, OCR, password, reflow, and presentation features use the optional engine bound to localhost.
- Do not imply files are sent to a remote service, and do not add account, cloud storage, billing, AI, or collaboration claims.
- Preserve existing Angular routes, document operations, engine contracts, persistence behavior, and keyboard shortcuts.
- This change is frontend-only. It may add frontend interaction state, but does not change server APIs or processing behavior.
- Keep the existing Angular 22, Tailwind CSS 4, Lucide icon set, and GSAP dependencies. Do not add a UI or animation dependency.

## Visual system

Use the global tokens in `src/styles.css` as the single palette source. The proposed palette is:

| Role | Direction |
|---|---|
| Main canvas | Warm paper, around `#F6F4EE` |
| Work surfaces | Clean white with quiet neutral secondary surfaces |
| Main text | Deep charcoal navy, around `#18212D` |
| Muted text | Cool gray with readable contrast |
| Primary action | Cobalt/indigo, around `#4057E7` |
| Highlight | Soft citrus, around `#D9F06A`, used sparingly for decorative or selected-state emphasis |
| Semantic status | Distinct accessible success, warning, danger, and info colors |

Use solid, clearly separated surfaces instead of applying blur to every card. The app shell gets an ink-dark sidebar and a light workspace canvas. Use color, border, and typography consistently across every route. Citrus is not used for small text unless contrast has been verified. Keep visible keyboard focus, clear disabled states, and comfortable hit areas.

## Landing page

Replace the current screenshot-led hero and static feature blocks with a responsive, product-led page:

- The hero pairs a concise value statement and clear actions with a CSS/HTML product preview that reflects the redesigned workspace.
- A real drop area and file picker import files through the existing `UploadService`. Show inline importing, success, and error feedback because the landing route does not use the workspace shell's upload and toast hosts. On success, open the workspace.
- Add an interactive workflow preview that switches among real product capabilities and links directly to existing routes. Add category controls that browse actual tool catalog entries rather than invented capabilities.
- Explain privacy accurately: browser-based files stay in the local library, while specific advanced conversions use the optional local engine.
- Retain useful privacy, format, tools, and workspace sections, but replace repeated card grids with stronger visual hierarchy and clear section pacing.
- Remove stale static product screenshots when they conflict with the new interface; prefer code-built previews that stay aligned with the real UI.

## Workspace and tool screens

Apply the refreshed tokens and shared component styling across all routes. Redesign the shared shell, sidebar, topbar, buttons, fields, chips, cards, page headers, empty states, dialogs, menus, and toast/progress states. Use those shared components to carry the system into every tool page.

Give the highest-traffic surfaces a deliberate hierarchy pass:

- Dashboard: make upload/create the primary actions, surface real library stats and recent files clearly, and keep quick tools easy to reach.
- Files: improve the distinction between search/filter controls, file navigation, selection, and bulk actions while preserving grid/list behavior.
- Tools catalog: make categories and search easier to scan and show engine requirements before users start engine-backed tasks.
- Viewer, editors, and individual tools: preserve work-area density and all controls, but align their chrome, focus states, feedback, and responsive behavior with the new system.

## Motion and interaction

- Use a GSAP timeline for the landing hero's initial reveal. The document workflow is a user-triggered, one-shot animation with a clear replay control; it never starts by itself. Use short hover/press/focus feedback and staggered reveals where they help explain hierarchy.
- Scope animations to component lifecycles and clean them up on destroy.
- Respect `prefers-reduced-motion`: do not autoplay the workflow or apply scroll/reveal transforms when motion is reduced. Content remains visible, and the workflow can still be stepped through with immediate, non-animated state changes.
- Do not make hover the only way to discover or operate a control. Keep interactions usable by keyboard, touch, and screen readers.
- Avoid continuous motion in the editing workspace; use brief state feedback only.

## Responsive and accessibility behavior

- Support narrow mobile, tablet, and desktop widths without horizontal page overflow.
- Keep navigation reachable on mobile and make the landing file import usable by touch and keyboard.
- Use semantic buttons/links, labels, `aria-expanded` for toggles, and live status announcements for import progress/results.
- Preserve visible focus and test high-contrast text against the final palette.
- Verify the landing and workspace with reduced motion enabled.

## Implementation boundaries

- Keep business logic and service contracts unchanged except for wiring existing upload/catalog actions into the landing page.
- Reuse the global theme and shared components rather than creating page-specific parallel design systems.
- Do not remove file actions, editor controls, tool routes, or engine state messages to simplify the design.
- Use existing brand assets only when they match the revised UI; do not introduce remote assets.

## Acceptance checks

1. `pnpm build` succeeds. An E2E route smoke matrix visits the landing page, shell pages, viewer/editor, and every tool route to confirm each renders without uncaught errors.
2. The landing page presents an accurate product story and has a working file drop/picker flow with visible progress and error feedback.
3. Landing tool/workflow controls navigate to real supported routes and work without hover.
4. At 375 px and 1280 px viewport widths, the landing page, shell, dashboard, file manager, and tool catalog have no horizontal overflow; primary actions and navigation remain reachable.
5. Keyboard focus is visible, buttons and links retain semantic behavior, and reduced-motion E2E assertions confirm all content remains visible, the workflow does not autoplay, and reveal transforms are disabled.
6. Existing document operations and backend behavior remain unchanged.
7. `pnpm build`, `pnpm test`, and `pnpm e2e` pass, with mandatory E2E coverage for landing import interaction, tool navigation, mobile overflow, and reduced-motion behavior.

## Design references

- Existing product behavior and structure: `src/app/app.routes.ts`, `src/app/features/landing/`, `src/app/features/dashboard/`, `src/app/features/files/`, and `src/app/features/pdf-tools/`.
- Existing shared token entry point: `src/styles.css`.
- The 21st inspiration endpoint returned HTTP 401 in this workspace, so this design is grounded in the repository's real UI and the user's selected direction.
