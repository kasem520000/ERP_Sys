# UI Redesign Notes — Before / After

> **Branch:** `ui-redesign` · **Executed:** 2026-12-23 · **Blueprint:**
> the 9-phase prompts package (evaluation 5.5/10 → target 9/10).
> All changes are additive to the functional/accounting logic — zero
> behavioral regressions by design; every phase gated (tests, typecheck,
> lint, token contrast, catalog coverage, i18n parity).

## Phase ledger

| # | Commit | Scope |
|---|--------|-------|
| 1 | `f8f734e` | Tokens: accent scale, chart palette, primary-foreground, hairline, radius-xl/2xl, leading-heading, elevation + golden rules documented |
| 2 | `1237980` | Button hierarchy, Badge tones+dot, Input focus rings, Card family, KpiStatCard, +4 icons |
| 3 | `71d54cb` | App Shell: 264/72px sidebar + collapse persistence, active nav bar, 56px header w/ scroll shadow, PageHeader, dialog radii |
| 4 | `7e84a0f` + `7b63fe7` | DataTable (radius/hover/header), renderAmountSemantic, MoneySummaryBar repair, bidi by-line fix, stale-class sweep |
| 5 | `c3bc47e` | Charts layer: recharts 3.11, six components, token-driven theming, RTL, stories |
| 6 | `99ff20c` | Landing hero (product mock + gradients), split auth screens, login upgrade, register retry panel, hero copy repair |
| 7 | `461d094` | Responsive: mobile nav drawer, mobile search button, 90rem content cap |
| 8 | `1aae0d2` | Motion: 200/250ms tokens + decision record, designed EmptyState, kpi skeleton, KPI count-up + flash |

## Before / after

| ID | Before (evaluation finding) | After |
|----|------------------------------|-------|
| R-01 | Buttons stretch to container width; no `lg`; missing hierarchy | Content-width default + `block` opt-in; 5 variants; sm/md/lg; e1→e2 hover; 98% press; keyboard ring restored (outline-none removed) |
| R-02 | Emoji (⏳) inside status badges | Registry SVG icons + 6px dots; emoji-free package (verified by unicode-range scan; print ✔/✘ dingbats exempt — paper documents) |
| R-03 | Shadows nearly absent (flat 1px borders everywhere) | Elevation law: e1 buttons / e2 cards / e3 hover+dropdown / e4 dialogs; hairline edges; dark-mode light edge |
| R-04 | Teal used for everything (success/info indistinct) | Golden rule documented + enforced: teal = identity+actions; accent (sky) for charts/quiet emphasis; §3 families independent |
| R-05 | bidi chaos in mixed by-lines ("By : سارة · 2026-06-28") | Name isolated + LTR mono date run (RTL §5); the drift class eliminated in approvals-queue |
| R-06 | Tables: no hover, weak header separation | Sticky header w/ border-default + e1; teal-4% row hover (selection wins); zebra kept; container radius-xl + hairline + e2 |
| R-07 | No chart library at all | recharts 3.11 + 6 token-driven components; fixed series order; RTL-aware; custom e4 tooltip; empty-data frames |
| R-08 | Landing 100% text — no product proof | 7/5 hero with pure CSS/SVG browser mock (sidebar, KPIs, area chart, floating proof badges) + teal wash + grid pattern |
| R-09 | Login/register cold isolated cards | Split-screen: e4 form card + logomark + icon fields + password reveal + lg CTA, beside teal-950 identity panel (weave SVG, quote, trust points) |
| R-10 | Zero renders "0.00" in tables; negatives minus-only | `renderAmountSemantic`: zero = em-dash gray; negative = accounting parens red (MoneySummaryBar ships it) |
| R-11 | Typography: card titles ≈ body size | Explicit ladder: PageHeader 2xl/600, CardHeader base/600, Arabic leading-heading 1.3 token |
| R-12 | Motion cap 150ms (weightless overlays) | 200/250ms scoped tokens + MOTION_GUIDELINES decision record; KPI count-up/flash exception; reduced-motion honored |
| R-13 | Empty states: bare icon + text | 64px sunken icon circle + human copy + one primary + optional secondary link |
| R-14 | Mobile nav = centered dialog | Start-side drawer (overlay + outside close) from header menu + tab-bar More; mobile search icon; 90rem content cap |
| R-15 | MoneySummaryBar carried unmapped classes (`text-muted-foreground`, `bg-surface`, `success/40`) | Repaired to real token utilities (a genuine pre-existing bug); e3 sticky bar + semantic difference |
| R-16 | Hero copy "صارمة المحاسبة" (awkward) | "محاسبة دقيقة، تشغيل كامل — منصة واحدة لكل ما يخص نشاطك" / "Precise accounting, complete operations" |

## Deviations from the blueprint (documented decisions)

1. **Trust-numbers bar on the landing** — the blueprint suggests 4 big mono
   numbers, but the repo's own law is "live platform data — no invented
   numbers". No honest cross-product counts exist yet, so the hero keeps the
   live registry/plan counts inline instead of a fabricated stats strip.
   Revisit when real platform metrics exist.
2. **No ZATCA-compliance badge on the auth panel** — the JoFotara gate is
   an open item in the repo; claiming compliance would be dishonest. The
   panel quotes product pillars instead.
3. **Table card-mode on <md** (stacked definition rows) deferred — the
   project's PAGE_ARCHETYPES already degrades sub-lg screens to
   read-mostly with horizontal scroll; the mobile companion app (Expo)
   owns field data entry. A `display="card"` DataTable mode remains a
   clean follow-up.
4. **Playwright viewport-overflow test** not added in this pass — the ui
   visual harness already iterates viewports via globals; a dedicated
   3-viewport overflow spec for the five key web pages belongs to the next
   harness batch (needs the visual baseline re-record cycle anyway).
5. **Visual baselines** — component visuals changed intentionally
   (elevation, badges, radii, shell). The Playwright baseline suite needs a
   re-record (`test:visual` with update flag) as part of the merge review.

## Gates at close

| Gate | Result |
|------|--------|
| `@erp/ui` tests | 48/48 PASS |
| `web` tests | 1186/1186 PASS |
| typecheck (ui + web) | PASS |
| lint (ui + web) | PASS |
| `check:token-contrast` (both modes) | PASS |
| `check:ui-catalog` | 45↔69 green |
| `docs:validate` | 35/35 |
| `check:i18n-parity` | 12,450 = 12,450 |
| `check:mobile-tokens` | 159/159 parity + 52/52 derivations |
| typecheck (mobile, desktop) | PASS |
| `build:storybook` | PASS — 55 stories (8 new: charts suite + cards) |
| VLM visual review (P9) | PASS after QA loop — fixed: chart axis tick overlap in RTL (LTR plot wrappers), recharts legend overlap (custom RTL-safe legend), flat-delta chip (clean gray 0%), DataTable mixed-script cell bidi isolation, story header locale |
