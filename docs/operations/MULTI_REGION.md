# Multi-Region, CDN & Scaling — Optionality Notes

> **Status:** OPTIONAAL — optionality, "not a mandate" · **Owner:** Platform Operations ·
> **Updated:** 2026-12-10 (PHASE-059 W-165 — T-13, D-15/OA-03)
>
> **The canonical posture stays single-region docker-compose**
> ([DEPLOYMENT.md](DEPLOYMENT.md) §scope): a managed PostgreSQL 16 + the compose stack behind an
> LB. Everything on this page is OPTIONAL guidance for the operator whose business case demands
> it — none of it is a phase acceptance, none of it changes the runbook's gates.

## 1. The multi-region runbook (the ACTIVE-ACTIVE truth table)

| Dimension | The rule | The reason |
|---|---|---|
| **Database** | **ONE primary region, always.** PostgreSQL is the system of record — a multi-writer posture is NOT supported (no BDR, no galera — the journal + the pg-boss queue both assume one authoritative cluster). A second region runs READ REPLICAS at most (streaming replication), never a write plane. | The posting engine, the quota counters, the boss queue, and the sequence allocators (the `nextPartnerCode` class) all assume single-writer semantics. |
| **Failover** | The documented DR path is PITR + restore ([DISASTER_RECOVERY.md](DISASTER_RECOVERY.md), [BACKUP_RESTORE_RUNBOOK.md](BACKUP_RESTORE_RUNBOOK.md)) — the recorded drills are the evidence. A cross-region standby, if the operator builds one, FAILS OVER by DNS cutover after the restore gate, never by promoting a lagging replica mid-incident. | H-19's law: a failover without a recorded drill is a claim, not evidence. |
| **Stateless planes** | `api` / `web` / `worker` may run in any region that reaches the primary database within the latency budget (the OA-06 budgets) — they hold no local state (sessions are opaque tokens in PostgreSQL; the cache layer's in-process fallback is per-pod and never authoritative). | The topology law: everything stateful lives in PostgreSQL. |
| **The CDN** | See §2 — the CDN fronts STATIC + PUBLIC surfaces only, never the API plane. | The BFF's session cookie + the CSRF double-submit are origin-bound by design. |

## 2. The CDN strategy note

What MAY sit on a CDN (cacheable, public, static):

- `/_next/static/*` (the web build's fingerprinted assets),
- the marketing/public pages' static media,
- the public trust surfaces' RE-VALIDATED reads if a stale-while-revalidate window is
  configured (`/{locale}/status`, `/{locale}/kb` — a short TTL is acceptable because the pages
  disclose their own evidence dates; a hard `Cache-Control: no-store` stays the default
  shipped).

What MUST NOT sit on a CDN (origin-only, `Cache-Control: no-store`):

- **EVERYTHING under `/api/` and the BFF's `/api/bff/*`** — the session cookie, the CSRF
  double-submit, and the Idempotency-Key semantics are origin-bound by construction
  (ADR-0003/M-03);
- the authenticated app surfaces (the tenant boards render per-session derived data —
  BR-039);
- the support portal's thread views (`/{locale}/support?t=…` — the token IS the credential:
  a CDN-cached thread page would be a credential leak by definition).

## 3. Horizontal scaling (single region)

- `api` + `web` are stateless — scale behind the LB to the OA-06 budgets; the compose
  reference scales by node count, the optional chart by its HPAs
  ([../../deploy/k8s/README.md](../../deploy/k8s/README.md)).
- `worker` scales by fleet size; pg-boss's own locking keeps one job one execution across
  workers (the dedupe contract) — a bigger fleet drains a bigger backlog, it never
  double-executes.
- PostgreSQL connection COUNT scales with the fleet: the pooler/bouncer seam is a hosting
  item; the app's pool budget per pod stays the config contract.

## 4. The SDAIA / KSA data-residency note (OA-03)

> **For KSA public-sector engagements the hosting posture must satisfy SDAIA's cloud
> hosting requirements (الامتثال لمتطلبات استضافة الجهات الحكومية — ج.م.):**

- **The system of record stays in-Kingdom.** The primary PostgreSQL cluster — and therefore
  every tenant's business data (journals, documents, PII) — must run on in-KSA infrastructure
  (SDAIA-licensed cloud or government-approved zones). A read-replica abroad would move PII
  out of jurisdiction and is NOT supported for these engagements.
- **Backups + PITR follow the data.** The nightly dumps, the DR region (if any), and the
  export bundles ([DATA_EXPORT_SCHEMA.md](DATA_EXPORT_SCHEMA.md)) all land on in-Kingdom
  storage; the offboarding substrate's PII anonymization ([DEPLOYMENT.md](DEPLOYMENT.md)) is
  the tenant-exit path, never a cross-border copy.
- **The public trust surfaces are the only globally-cacheable planes** (§2) — and even they
  render from the in-Kingdom origin.
- **Third-party SaaS add-ons are the operator's compliance item.** The product's own
  e-invoicing (ZATCA), notifications, and integration channels call provider endpoints by
  configuration; an SDAIA-scoped deployment must keep those providers in-Kingdom or disable
  the channel — the feature flags are the levers, and the choice is RECORDED in the
  deployment's environment configuration sheet ([ENVIRONMENT_CONFIGURATION.md](ENVIRONMENT_CONFIGURATION.md)).
- **This note is a posture statement, not a certification.** The product ships the
  residency-preserving topology; the hosting operator owns the SDAIA licensing, the
  boundary-network audit, and the compliance evidence for their specific deal.
