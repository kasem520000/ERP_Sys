# Accessibility Statement (WCAG 2.1 AA)

> **Status:** PUBLISHED (the in-app statement's canonical source — PHASE-062, T-13,
> dated 2026-12-14) · **Conformance target:** WCAG 2.1 Level AA, light AND dark ·
> **Owner:** Platform UX owner (role) · **In-app reading:** `/{locale}/accessibility`
> renders the same commitment in the user's own language.

This statement explains the platform's accessibility posture for the ERP web
application (the staff app; the mobile clients carry their own platform accessibility
inheritance — the Expo/iOS accessibility APIs — and are covered at §5).

## 1. Our commitment

The platform targets **WCAG 2.1 Level AA** conformance across the whole staff
interface, in **both light and dark modes**. Accessibility is a build gate, not a
review stage: the token-contrast check (`pnpm check:token-contrast`) runs as a
**blocking CI gate** on every change — a token pair that fails AA in either mode
fails the build (TB-13's own letter).

## 2. The standing measures

- **Contrast (1.4.3/1.4.11):** the design tokens' contrast pairs are machine-checked
  on both palettes before merge; white-label brand colors are constrained to token
  slots with an **automatic accessible fallback** (a brand accent that would fail AA
  on white is never applied).
- **Keyboard (2.1.1):** every form, dialog, and tour runs fully from the keyboard —
  Enter submits, ⌘/Ctrl+Enter submits from multiline fields, Escape cancels, Tab
  walks the natural order; skip-to-content is the first tab stop on every page.
- **Motion (2.3.3):** animations reduce automatically when the OS requests reduced
  motion (`motion-reduce:` variants; skeletons degrade to static surfaces).
- **RTL (1.3.2):** Arabic-first — right-to-left is native in every component;
  directional icons mirror through the single central icon registry (never
  per-screen mirroring).
- **Screen readers (4.1.2):** semantic landmarks (`header/nav/main/footer`), aria
  labels on every icon-only control, `role="alert"` errors and `role="status"`
  successes, and loading/empty/error states announced through live regions.
- **Guidance (3.3.5):** the help center, the in-page contextual help widget, the
  keyboard-hint chips, and the product tours document the same affordances this
  statement commits to.

## 3. Known limits (the honest disclosure)

- The **print-template designer's** canvas surface (the layout editor) is the last
  area completing its full keyboard-equivalent navigation; the designer's every
  property is reachable by keyboard today, and the canvas geometry edits complete
  their keyboard floor in a coming wave.
- **Third-party documents** uploaded by tenants (PDFs, images) are out of the
  platform's conformance scope (the tenant's own content).
- The **public marketing pages** carry their own statement when they complete
  (PHASE-065); this statement covers the staff application.

## 4. Feedback and enforcement

The in-app **report-a-problem** button (`FD-34`) attaches the screen route and the
context snapshot with the description — problem reports tagged by the user as
accessibility obstacles route to the access team with priority. The status ladder
(OPEN → IN_REVIEW → RESOLVED/DISMISSED) is the register the follow-up rides.

## 5. Client applications

The desktop client is the same web application (the same conformance); the mobile
clients (Android/iOS — PHASE-062 T-15) inherit the platform accessibility APIs
(VoiceOver/TalkBack roles from the Expo primitives) with their parity test suite
carrying the access checks forward.
