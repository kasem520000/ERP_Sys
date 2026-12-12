# PHASE-060 W-181 — THE FORMULA PRICING (T-08 — the `price_list_rules` register + the FORMULA level of D-08's ladder + the preview-parity law)

The wave's envelope: `audit-evidence/phase060-w181/` — every log same-session on
the W-180 head `68ca9741` + this wave's own changes. NO migration this wave (the
0203 foundation's own `price_list_rules` slot carries the register; the trace is
the 0208 jsonb — schema-free; the chain stays 208).

## The delivery

| The piece | The evidence |
|---|---|
| `inventory/api/inventory.ts` | The inventory module's PUBLIC api barrel formalized (the W-178 analytics precedent — DEPENDENCY_RULES §1): `standardItemCost(itemId)` — **the qty-weighted moving-average cost** Σ(qty × avg_cost) ÷ Σqty at the ADR-0009 6dp precision, read AT EVALUATION TIME (D-09's own letter — never a frozen copy; the 026 frozen-standard register is NOT this basis, disclosed); no positive on-hand basis → undefined (the honest SKIP, never a fabricated cost) |
| `price-rule.store.ts` | The ONLY writer of the 0203 register — the insert, the configuration update (the version + 1 stamp), the lifecycle flag flip, **THE EVALUATION HOT PATH** (`findFirstMatchingRule`): the ACTIVE rules matching the item's scope — the CONJUNCTIVE wildcard semantics (item NULL = every item, category NULL = every category, both set = both must match) — ordered **position ASC → the item-over-category-over-list specificity tie (the W-180 partner-over-tier tie's own class) → the oldest row** |
| `price-rule-service.ts` | The 0203 CHECK floors' 422 mirrors: the kind shapes (COST_PLUS_MARGIN requires the margin; FIXED_MARKUP the markup), the margin/markup floors, the rounding vocabulary (NONE\|UP\|DOWN\|NEAREST), the precision floor 0..6, the position floor, the list/item/category A7s; the rules are LIVING configuration (the update rewrites — the priced HISTORY lives in the frozen document traces, never here); the no-op lifecycle flips refuse explicitly; **THE PREVIEW** (D-09's parity law): `findFirstMatchingRule → standardItemCost → evaluatePriceRule` — the SAME derivation the engine runs |
| `pricing.ts` — the FORMULA level + `evaluatePriceRule` | **THE PURE FORMULA**: COST_PLUS_MARGIN = cost × (1 + margin/100); FIXED_MARKUP = cost + markup; the rounding — NONE keeps the 6dp internal cost precision, UP/DOWN/NEAREST round at 0..6dp; canonical decimal-string in/out. **D-08's ladder gains its level (3)**: the rules evaluated on the CUSTOMER'S CURRENT list (`partners.price_list_id`), between the channel price and the BR-003 chain — no list / no matching rule / no positive cost → the honest SKIP with the trace's own reason; the trace vocabulary gains `FORMULA`; the source vocabulary gains `PRICE_FORMULA`. The rule NEVER writes the price-list rows (D-09: the price_lists table stays the frozen register) |
| `price-rules.controller.ts` | **SEVEN routes** on the 0206-seeded `pricing.rules` key, feature-gated `crm.depth`: list/create/preview/get/update(PATCH)/activate/deactivate — the static `preview` segment BEFORE `:id` (the Nest route-order law); ROUTE_PERMISSIONS **1,661 → 1,668** (the dated note at the insertion site). The rules CONSOLE rides W-188 (the remaining-screens wave per the master plan's own ledger — this wave's row carries the API + the preview parity only); the probe console at `/pricing/agreements` renders the FORMULA trace step through the shared api-types vocabulary (the LAYER_LABELS record + the union extended in the SAME increment) |
| The domain errors | The three-class family in `sales-errors.ts` (PRICE_RULE_NOT_FOUND/INVALID/STATE — the stable API contracts, the A7 shape) |
| The canon docs | **BR-003's bracket extended** (the W-181 dated note: the FORMULA layer joins the widened ladder's third level) + **SALES_AND_CRM §4 NEW** (the D-20 canon-doc law: the register model, the never-writes law, the evaluation, the preview-parity law) + §3.2's ladder rewritten at four levels (the FORMULA delivered, the "lands with W-181" note retired) + the delivered-so-far table + the roadmap (the remaining waves) |

## The gates this session

| The check | The result | The log |
|---|---|---|
| `price-rules.db.spec` — R1 the register laws (the kind shapes both arms, the floors, the rounding vocabulary, the precision/position floors, the list/item/category A7s, the row A7) · E1 **THE EVALUATION** (the qty-weighted basis 10×80 + 30×90 → 3500/40 = **87.500000** — the weighting PROVEN; every rounding mode NEAREST/UP/DOWN/NONE at 1/0/2dp + the FIXED_MARKUP 90.00 arm + the kind-switch floor + the no-op flip refusals) · E2 **THE PREVIEW PARITY** (preview === the engine's FORMULA trace step, byte-identical: 109.38 = 109.38) · E3 **THE LADDER INTERPLAY** (the channel price 70 beats the formula 109.38; the W-180 agreement 95.0000 beats every layer) · E4 **THE SCOPE LADDER** (the conjunctive item×WRONG-category never fires; the item-scoped beats the category-scoped beats the list-wide at the SAME position — 110.00; the deactivation shifts the winner to the category rule — 120.00; the position 1 beats the position 2 list-wide — 113.75) · S1 **THE HONEST SKIPS** (no current list; no active rule; the stockless item — never a fabricated cost, the honest MANUAL tail) · P1 **THE PERSISTED BREADCRUMB** (a REAL quotation freezes the FORMULA step into its line: the line's 19,6 scale "109.380000" + the trace's "109.38") | **7/7 GREEN** | `price-rules.db-w181.log` |
| the W-180 golden matrix extended in the SAME increment (the M3/M6b trace-index pins: the FORMULA SKIP step inserted between the channel price and the BR-003 chain — the pin-copy discipline) | **9/9 GREEN** | `price-agreements-extended-w181.log` |
| identity-flows (the owner holds pricing.rules from the 0206 seed, the viewer NONE, the 453 pins) | **21 GREEN** | `identity-flows-w181.log` |
| the sales golden + operations suites (the document planes' additive regression proof) | **27 GREEN** | `sales-golden-operations-w181.log` |
| the rebates suite STANDALONE (the W-179 head intact — the standing evidence protocol) | **10/10 GREEN** | `rebates-regression-w181.log` |
| the FULL api unit battery | **115 files · 1,455 GREEN (the standing count intact)** | — |
| the web unit battery (the FORMULA trace-vocabulary extension covered) | **117 files · 621 GREEN (the standing count intact)** | — |
| the contracts battery | **56 GREEN** | — |
| the permissions-drift CLI | **matrix 453 = seed 453 — OK, zero drift** | — |
| the id-ledger CLI | **0 errors — implemented G 75 · INV 42 · BR 108** (no golden flips this wave; G-76 + INV-043 stay reserved for W-184/W-185) | — |
| docs:validate | **35/35** | — |
| i18n parity (web) | **10,031 = 10,031** (NO new keys this wave — the API-only delivery; the LAYER_LABELS record is the component's own bilingual constant, never a dictionary key) | — |
| i18n parity (mobile) | **371 = 371** | — |
| api typecheck (the heap-ceiling shape 2560) + api lint | **GREEN · GREEN** | — |
| web typecheck + web lint + contracts typecheck + contracts lint | **GREEN · GREEN · GREEN · GREEN** | — |

## The wave's honest catches (each self-caught, repaired + re-proven in the same increment)

1. **THE RULESHAPE-STRING CLASS (the typecheck's own catch)**: the service's
   `RuleShape` carried `ruleKind`/`rounding` as bare strings while the store's
   insert/update inputs demand the literal unions — the **validated casts** at
   the two store call sites (the W-179 zod-validated-casts precedent:
   `validateShape` narrows the vocabulary BEFORE the call) + the unused
   `scopeCustomer` fixture removed. Re-proven: the api typecheck GREEN.
2. **THE CROSS-CONNECTION UPDATE CLASS (the E4 first draft)**: the spec's first
   draft set the scope item's category through a SUPERUSER `UPDATE items …`
   **inside the same `withTenant` transaction that inserted the row** — the
   cross-connection write never landed (the tenant transaction's own row
   visibility), and the E4 deactivation arm fell to the list-wide rule
   (130.00 ≠ 120.00 — the exact self-catch). The fix: the categories created
   FIRST, then `insertItem({ categoryId: rightCat })` carries the axis at
   creation — no UPDATE at all (the W-180 precedent's own shape: the tier
   assignment UPDATE rides OUTSIDE the tenant callback). Re-proven 7/7.
3. **THE SHARED-LOT DETERMINISM LAW (the fixture's own letter, honored)**: the
   suite's cost arms ride DEDICATED items (S-W181-COST with its own two
   warehouse positions — 10×80 + 30×90; never the shared S-A/S-B opening lot
   the other suites draw from: «Stock asserts are delta-based, never absolute»)
   — the weighted basis is deterministic standalone AND in the shared
   sequential run.
4. **THE COMBINED-RUN OBSERVATION (disclosed, never a W-181 regression)**: a
   one-off combined run (golden + operations + rebates in one embedded-PG
   session) inflates the rebates' qualifying-volume arms (+1000/+50 — the
   golden/operations suites post their own invoices for the shared fixture
   customer, and the rebate volume reads the tenant's WHOLE posted-lines
   register) — the SHARED-TENANT fixture's own cross-suite delta class, NOT a
   code defect: the rebates suite passes **10/10 STANDALONE** (the W-179/W-180
   evidence protocol, re-captured this session), and the standing isolation
   mandate (every DB suite standalone-first) is exactly the law that keeps the
   absolute-amount pins honest. Disclosed for the W-189 full-sweep wave (the
   parts.json chunk ordering keeps the suites apart).

NEXT: W-182 (T-09 — the sales channels: the governed registry + the
migration-off-free-text law + the per-channel pricing axis + the console) on
this head.
