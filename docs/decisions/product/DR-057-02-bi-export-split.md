# DR-057-02 — The BI export split (R-13): export artifacts ship; live connector feeds stay with PHASE-055 (IN-23)

> **Status:** ACCEPTED (decided in-phase at PHASE-057 W-128 — T-13, dated
> 2026-12-08; the boundary recorded with the phase's docs wave) · **Domain:**
> product/BI scope boundary · **Phase:**
> [PHASE-057](../../implementation/phases/PHASE-057.md) (BI & Analytics, CR-27)
> **Owner:** Product Owner · **Approver:** Product Owner · **Source:**
> [PHASE-057](../../implementation/phases/PHASE-057.md) §2 item 10 (the
> boundary decision records) + §3 (the 055/057 sibling resolution) ·
> **Related:**
> [DR-057-01](DR-057-01-no-olap-server.md) (the OLAP boundary),
> [MASTER_ROADMAP.md](../../planning/MASTER_ROADMAP.md) (IN-23 — the public-API
> feeds assignment), [ANALYTICS_DATASETS.md](../../reporting/ANALYTICS_DATASETS.md)

## Context

The roadmap assigns the live external-BI connector feeds (Power BI / Tableau
class, IN-23) to the public-API phase (055), while the BI phase (057) owns
the analytical surfaces. The two phases are Wave-3 siblings with no edge in
the dependency graph; their overlap — "get governed data OUT to analysis
tools" — needed an explicit split so neither phase silently claims the other's
half. The phase doc's own prerequisite table records the posture: "PHASE-055
is NOT a prerequisite: 057 and 055 are Wave-3 siblings …; their overlap (BI
export) is resolved by decision record DR-057-02 rather than by ordering."

## Options

| Option | Consequences |
|--------|--------------|
| **A. 057 ships the live connector feeds too** | Grows 057 past its own scope (the phase doc's out-of-scope fence: "live BI connector feeds (055)"); duplicates the 055 public-API substrate's gateway/quota/key surface; the owner's dispatch ordering (057 executing now, 055 already delivered at its tag) would be contradicted by re-opening a closed phase's plane |
| **B. THE SPLIT: 057 ships the EXPORT ARTIFACTS over the governed datasets; the LIVE feeds stay 055's** | Each surface lands with its owning plane: artifacts (CSV/XLSX/PDF over governed builder results, the W-126 export wave) with the BI engine, live feeds with the public-API platform; the boundary is decision-recorded, not assumed |
| **C. Defer both until demand** | Leaves 057's acceptance #7 (the export + shares pack) undelivered and the roadmap's IN-23 assignment unrecorded — a silent gap, the anti-pattern the phase doc's boundary records exist to prevent |

## Decision

**Option B** — the BI export split, recorded as the standing boundary:

1. **057's arm — the export artifacts:** the builder reports export through
   the reporting module's own renderers (CSV/XLSX via exceljs, PDF via the
   Chromium pipeline — the W-126 export wave), over the governed datasets'
   own rows (the DATA-SLOT law), with the scoped, expiring, read-only share
   tokens (acceptance #7). No external tool protocol ships here.
2. **055's arm — the live connector feeds:** the external-BI live feeds (a
   Power BI/Tableau class connector speaking an external protocol against
   governed data) remain the public-API platform's assignment (IN-23) —
   they ride the gateway's keys, quotas, and scopes when the owner opens
   that demand. No 057 surface pre-empts them.
3. **No cross-phase re-opening:** this record does not reopen the delivered
   055 phase; it records that the feeds, WHEN the owner opens them, land on
   the 055 plane with the governed datasets as their read surface (the
   W-115 master plan's D-22 fence: "Live BI connector feeds stay with 055
   (DR-057-02 records the split)").

## Consequences

- The phase doc's out-of-scope list ("live BI connector feeds (055)") and
  prerequisite note both resolve to this record.
- A future connector-feed proposal consumes this record's §2: the surface is
  055's, the data contract is 057's governed registry
  ([ANALYTICS_DATASETS.md](../../reporting/ANALYTICS_DATASETS.md) — the
  contribution contract the feeds must respect: whitelists, budgets, the
  DATA-SLOT law).
- The AI copilot analytics boundary (064) is untouched by this split — a
  separate fence (D-14's deep-prediction honesty).

## References

- [PHASE-057](../../implementation/phases/PHASE-057.md) §2 item 10 + §3 — the
  split slot and the sibling-resolution posture this record executes.
- [MASTER_ROADMAP.md](../../planning/MASTER_ROADMAP.md) IN-23 — the feeds'
  assignment.
- [DR-057-01](DR-057-01-no-olap-server.md) — the sibling boundary (no OLAP
  server): the two records together fence the phase's analytical surface.
