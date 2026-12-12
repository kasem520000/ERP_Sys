# PHASE-060 · W-185 — T-12 — THE FORECASTING (the standing order honored — this step pushed at its own completion)

Session: 2026-12-12 (the fresh-container recovery class — the environment
purged between sessions; the fresh clone + `pnpm install --frozen-lockfile`
clean + the embedded-PG16 provisioning re-proven this session: the
delivery-scheduling smoke 4/4 GREEN before the first line, then the wave).

## The delivery

- **THE API** (the CRM module — the pipeline's own module, the D-01 path
  settlement disclosed in the controller's own letter; the routes ride the
  SALES family prefix on the sales-family key, the price-agreements
  cross-family precedent): `forecast.store.ts` (the ONLY writer/reader of
  the 0202 `sales_forecasts` register — append-only, no UPDATE path at
  all) + `forecast-service.ts` (THE CURRENT FORECAST read: the weighted
  total through INV-043's ONE shared derivation + THE HISTORY BASELINE
  through the governed `sales` dataset — D-13's settlement: the trailing 3
  fully-closed calendar months' POSTED invoiced net total, the DRAFT row
  and the current (still-open) month and the 4-months-back row never
  count; the per-month cells beside the total; THE SNAPSHOT ACT: one row
  per (tenant, period) — the duplicate refuses typed
  `FORECAST_PERIOD_ALREADY_SNAPSHOTTED` (the append-only law), the
  yearly period (month NULL) its own row, the audit event on the
  append-only substrate) + `forecasts.controller.ts` (the FOUR routes —
  current/list/snapshot/get — on the 0206-seeded `sales.forecasts` key,
  feature-gated `crm.depth`; ROUTE_PERMISSIONS 1,680 → 1,684).
- **THE KPI FEED**: the governed `sales_pipeline` dataset (the 057 KPI
  engine's only path — the registry 12 → 13; the `weighted_value` measure
  carries the pipeline store's derivation expression VERBATIM + the
  OPEN-stage exclusion as the MANDATORY scope condition; the stage join
  STRUCTURAL in the baseFrom — the C1 catch below; the OA-06 budget 1,500
  matching the W-174 P2 spec row; the ANALYTICS_DATASETS contribution row
  in the same increment).
- **THE REPORT CONTRACT** — the 060 quartet's SECOND, ALL PIN SITES
  TOGETHER (the W-148/W-157 law): `sales.pipeline-forecast` — the catalog
  row (REPORT_CATALOG §3, the registry 153 → 154; the window 60 standing
  from W-179) + `pipeline-forecast-queries.ts` (the snapshot register +
  the LIVE reads through the CRM services — the projects locator
  precedent, never another module's infrastructure) + the operational
  contract (the `pipeline-forecast-inv043-consistency` block-on-fail
  assertion: the live flat total = the by-stage fold at the register's
  4-dp scale, Decimal-folded) + the services locator + the index
  registration + the TWELVE pin copies (the eight reader files) extended
  in the SAME increment.
- **INV-043 ATOMIC** (the 056 W-101 binding-at-the-delivery law): the
  ACCOUNTING_INVARIANTS canon row (the §"Sales-value surface consistency"
  section — the five surfaces, the identical OPEN-only exclusion, the
  override-else-default rule, the snapshot rows' point-in-time law) + the
  ID_LEDGER 060-row flip (INV-043 IMPLEMENTED at W-185 — **implemented G 76
  · INV 43 · BR 108** verified against the tool, the self-test PASS) +
  SALES_AND_CRM §8 (the D-20 canon-doc law: the weighted derivation, the
  baseline settlement, the snapshot register, the operations).
- **THE WEB**: the forecast console at `/{locale}/sales/forecasts`
  (the two numbers side by side — weighted + baseline, never merged; the
  closed-month cells + the run-rate; the snapshot register; the freeze
  dialog with the duplicate's honest typed notice) + the NAV row
  `sales.forecasts` (NAV_ITEMS 185 → 186, the `trending-up`
  registry-reviewed icon — the W-176 ICON REGISTRY law honored) + the
  app-shell fallback crumb + i18n **+28 keys ×2 (10,063 → 10,091 = 10,091
  BY BOTH COUNTS)** + mobile 371 standing.

## The gates this session (the logs in this envelope)

| Gate | Result | Log |
|---|---|---|
| THE INV-043 CONSISTENCY SUITE (forecasting.db.spec — C1 the five-surface tie on a mixed fixture · C2 the baseline laws · C3 the snapshot register · C4 the report register) | 4/4 GREEN | forecasting-pipeline-w185.log |
| The pipeline regression (the store signature change covered) | 6/6 GREEN | forecasting-pipeline-w185.log |
| The reporting pin specs (golden + analytics + governance + industry-018/019 — the registry-154 pins) | 41/41 GREEN | reporting-pins-w185.log |
| identity-flows | 21/21 GREEN | identity-flows-w185.log |
| The drift CLI + the id-ledger + docs:validate | 454 = 454 · 0 errors (G 76 · INV 43 · BR 108) · 35/35 | drift-w185.log |
| The web + mobile i18n parity | 10,091 = 10,091 + 371 = 371 | i18n-w185.log |
| The FULL api unit battery | 115 files · 1,455 GREEN (the standing count) | battery-api-w185.log |
| The web unit battery | 117 files · 621 GREEN (the standing count) | battery-web-w185.log |
| The contracts battery | 56 GREEN | battery-contracts-w185.log |
| api + web + ui + contracts typecheck + lint | GREEN ×8 | (the CLI runs above; the api heap ceiling 2560 disclosed per §0a) |

## The honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE STRUCTURAL-JOIN ASSEMBLY LAW (the C1 first-run catch)** — the
   dataset's stage join was declared OPTIONAL (`joins` + a
   `requiresJoins` dimension): the assembler includes optional joins only
   when a selected dimension requires them, so the KPI grand-total query
   (no dimensions, no filters) assembled WITHOUT its ladder —
   `errorMissingRTE` on `s.probability_default`, and the whole C1 UoW
   rolled back (C3/C4 read an empty pipeline — the one root cause, three
   failing arms). The fix: the join rides the baseFrom STRUCTURALLY (every
   measure needs the ladder; the assembler's optional-join law documented
   in the dataset's own comment), the dimensions dropped their
   `requiresJoins`; the suite re-run 4/4 GREEN.
2. **THE SCALE-RENDERING TIE** — PostgreSQL's numeric division renders
   high-scale strings ("545.2500000…"); INV-043's "identical decimal" is
   the VALUE at the register's own numeric(19,4) scale, never the string
   width. The report's tie (and the suite's asserts) compare at 4dp with
   Decimal arithmetic — JS floats never touch a money fold; the
   placeholder `baseline: 0` the W-175 scaffold carried in the store's
   flat fold was REMOVED in the same increment (the baseline is not a
   pipeline read at all — it derives through the governed dataset, D-13's
   own letter).
3. **THE LOCATOR NAME COLLISION** — the reporting locator's own
   `ForecastService` is the TREASURY plane's (the 053 cash-flow forecast);
   the CRM import landed ALIASED (`CrmForecastService`) — the two families
   never meet.
4. **THE KNOWN_PERMISSIONS PARITY (the W-179 class, re-hit)** — the new
   contract's `sales.forecasts` key was missing from the TWO
   KNOWN_PERMISSIONS reader sets (reporting-unit + consolidation-contracts):
   the boot validation flagged "requires unknown permission 'sales.forecasts'";
   both copies extended with the dated notes in the SAME increment.
5. **THE WEB NARROWING + VARIANT CATCHES** — the ApiResult union ternaries
   restructured to the explicit branches (TS2339 on the mixed narrowing);
   the `variant="outline"` off-vocabulary → `ghost` (the closed
   ButtonVariant set).
