# PHASE-059 W-165 (T-13) — THE CI/CD PIPELINES — the evidence envelope

The gated deployment workflows + the deployment runbooks + the OPTIONAL Helm charts + the
multi-region optionality + the SDAIA note (D-14 + D-15's letters, the phase doc §4/T-13: «CI/CD
pipelines with environment-promotion gates; deployment runbooks; Helm charts as optionality;
multi-region notes; SDAIA compliance note» — OA-03's own arm). **Deploy workflows GATED, test
workflows unchanged** — D-14's own fence.

## The delivered increments

- **`deploy-staging.yml`** (CI_CD.md §5's implementation): push-to-main → the `staging`
  **environment boundary**; the build job compiles the TWO release images (api/worker share
  ONE image — the `WORKER_MODE=1` topology law; web) with docker buildx and pushes them to
  **GHCR under the repository namespace** with `sha-<short>` + the moving `staging` tag;
  **registry auth = the workflow-scoped `GITHUB_TOKEN`** (§8's letter: no long-lived PATs);
  the immutable digests are recorded; the deploy job (environment-gated) emits the **deploy
  hand-off summary** — the DEPLOYMENT.md §2 sequence with this run's exact digests (the hosting
  seam's operator channel executes it; the run URL + the rehearsal log are §6's evidence
  artifacts). The deploy freeze: one deploy in flight per environment, `cancel-in-progress:
  false`.
- **`deploy-production.yml`** (CI_CD.md §6's implementation): **workflow_dispatch ONLY** —
  manual, tagged, evidenced. The dispatch inputs ARE the §6 evidence table: `release_tag` +
  `staging_rehearsal_run_url` (≤ 7 days old) + `rollback_tag` + the three boolean
  confirmations (backups fresh / release checklist / comms ready). The preflight verifies CI
  green on the exact tag (the checks API), **refuses unconfirmed §6 rows**, and requires the
  staging-proven digests in the registry; the promote job — held PENDING until the named
  required reviewers approve IN THE RUN (`environment: production`) — re-tags the **SAME
  immutable digests** as `:release-<tag>` (never a rebuild: what staging rehearsed is what
  production gets, bit-for-bit) and emits the production hand-off summary.
- **`rollback.yml`** (CI_CD.md §7's implementation): workflow_dispatch (`environment` +
  `image_tag` + `incident_ref`); the **registry guard** verifies the tag against GHCR (a
  previously released tag — never an unknown digest); the rollback job redeploys under **the
  SAME environment boundary as the deploy it reverses**; **migrations NEVER run** (the
  forward-only expand-contract law keeps the previous image compatible with the evolved
  schema); the hand-off routes data-level faults to the incident + PITR decision tree (never
  a rollback candidate).
- **THE HONEST NOTES (D-14's own letter, carried in the workflows' headers + CI_CD.md §10):**
  the approval-gate configuration (the required reviewers, the deployment branches) lives in
  the **REPOSITORY SETTINGS** — the workflow ENFORCES the environment boundary (nothing under
  `environment: production` starts without the settings-level approval) but does not define
  the approvers; the **hosting seam is documented, never faked** — the workflows publish real
  artifacts + the runbook's exact execution sequence as the hand-off record, and the compose
  pull/restart executes on the hosting fleet (the operator channel or a future self-hosted
  runner).
- **THE OPTIONAL HELM CHART** (`deploy/k8s/` — D-15): `Chart.yaml` + `values.yaml` +
  `README.md` + the templates — `deployment-api` (the `/health/live` + `/health/ready`
  probes), `deployment-worker` (the SAME image with `WORKER_MODE=1` — never a separate
  broker: the queue of record stays PostgreSQL/pg-boss), `deployment-web` (the BFF points at
  the api service's in-cluster name), `job-migrate` (**THE MIGRATION GATE** — a
  `pre-install`/`pre-upgrade` Helm hook under the `erp_migrate` role via the operator's
  `erp-migrate-credentials` Secret; non-zero exit = ABORT, never a DB rollback),
  `statefulset-postgres-reference` (**NOT FOR PRODUCTION** — disabled by default, the
  `platform.erp/reference-only: "true"` label rides it; the managed-PostgreSQL posture stays
  the rule), `deployment-redis` (the OPTIONAL cache driver — disabled by default; the
  in-process fallback is the posture; the queue never moves off PostgreSQL), `service` +
  `ingress` + `hpa` (the horizontal-scaling floor) + `NOTES.txt`. Secrets never ride the
  chart (the operator's `erp-platform-secrets` Secret — provisioned from the W-160 adapter's
  own stores). **Docker-compose remains the canonical reference — "not a mandate"**
  (DEPLOYMENT.md §scope's own ruling).
- **THE DOCS**: `DEPLOYMENT.md` — the §scope optionality ruling in the header + the
  PHASE-059 row in the §7 per-phase table; `CI_CD.md` — **§10 The shipped deployment
  workflows** (the three-workflow table + the honest notes + the first-run environment-setup
  checklist); **`MULTI_REGION.md` NEW** — §1 the multi-region runbook (ONE primary region
  always — PostgreSQL is single-writer; read replicas at most; the DR path stays PITR + the
  recorded drills), §2 the CDN strategy note (static + the re-validated public trust surfaces
  MAY cache; `/api/` + the BFF + the authenticated boards + **the support thread views (the
  token IS the credential — a CDN-cached thread page would be a credential leak by
  definition)** are origin-only `no-store`), §3 horizontal scaling, §4 **THE SDAIA/KSA
  DATA-RESIDENCY NOTE (OA-03)**: the system of record stays in-Kingdom for KSA
  public-sector engagements; backups/PITR/exports follow the data; the public trust surfaces
  are the only globally-cacheable planes; third-party SaaS add-ons are the operator's
  compliance item (the feature flags are the levers); **a posture statement, not a
  certification** — the hosting operator owns the SDAIA licensing + the boundary audit.

## The proofs

- `apps/api/src/modules/platform_ops/__tests__/deploy-pipelines.spec.ts` — **20 arms** (the
  desktop-release-ci precedent verbatim: raw-text ordered regexes, NO YAML dependency — the
  honest limitation documented in the spec's header): the staging gates (the push trigger +
  the build-then-deploy order, the environment boundary, the GHCR/GITHUB_TOKEN discipline
  (never a PAT), the ONE-image law, the deploy freeze) + the production gates (MANUAL-ONLY,
  the §6 inputs, the approval-gated promote order, THE DIGEST PROMOTION (re-tag, never a
  rebuild — `docker/build-push-action` ABSENT), the preflight refusals) + the rollback gates
  (the §7 shape, the registry guard BEFORE the environment-gated job, **migrations NEVER
  run** (no `db:migrate`, no `run --rm migrate`, the summary says so), the input-driven
  environment boundary) + **THE TEST-WORKFLOW FENCE** (ci.yml / ci-db.yml / ci-visual.yml
  carry NO `environment:` rows — the deploy planes and the test planes never mix) + the
  chart's register (the five planes + the hook, the ONE-image law, the migration gate, the
  NOT-FOR-PRODUCTION reference (disabled by default + the honest label), the optional
  redis's default-off posture).
- The combined regression (the platform-ops folder ×10 + jobs.db.spec + identity-flows +
  migrations + offboarding-purge): **14 files / 96 tests GREEN** (re-proven at this head —
  the wave touches no DB plane, the standing set re-proven anyway).
- THE PRE-ISOLATION MANDATE: the NINETEEN standing isolates honored — see
  `isolates-progress-w165.log` + the isolate logs.
- The api unit battery: **1,406/1,406** (111 files — 110 standing + the wave's 1). The web
  unit battery: **621/621** (117 files — unchanged).
- The drift CLI: **441 = 441** (zero new keys — the wave adds no routes). docs:validate:
  **35/35** (the new MULTI_REGION.md + the two extensions pass the link + register checks).
  id-ledger: **0 errors** (G 74 · INV 42 · BR 108 — unchanged). check:deps: **11 manifests,
  0 violations** (the workflows use ACTIONS' own first-party actions — no new manifests).
- i18n parity: **9,785 = 9,785 UNCHANGED** (the wave adds no user-facing keys) · mobile
  **371 = 371**.
- typecheck (the FULL monorepo, --concurrency=1): **8/8**. lint: **8/8**.
- ROUTE_PERMISSIONS **1,597** / SESSION_ROUTES **42** / PUBLIC_ROUTES **30** / NAV_ITEMS
  **176** — ALL unchanged (the wave adds no registry rows).

## The honest catches (self-caught, fixed in the same increment)

1. **THE REPO-ROOT CATCH:** the spec's first draft resolved the repo root via
   `import.meta.url` (the desktop-release-ci precedent's own path) — the API tsconfig carries
   no `import.meta` module setting (TS1343). Fixed to the API's own convention:
   `process.cwd()` (the migrations.spec precedent — vitest runs with cwd = apps/api).
2. **THE INPUT-KEY ORDERING CATCH:** the rollback spec's ordered assertion tripped on the
   dispatch `environment:` INPUT key (it sits before the guard job in the raw text); the
   ordered marker re-shaped to the JOB's boundary line (`name: ${{ inputs.environment }}`),
   which can only sit inside the rollback job after `needs: guard`.
3. **THE CI_GREEN-TRIGGER CATCH:** the staging workflow's first draft asserted CI completion
   via `workflow_run` — dropped in favor of the §5 letter's own shape (push-to-main; the
   CI-green gate is the PRODUCTION preflight's job per §6 row 1, not staging's).

NOT production approval — تسليم لا قبول. NEXT (W-166, T-14): THE OTEL COMPLETION — the OTLP
exporter config (traces/metrics), the dashboards + alert-rule definitions, no vendor lock
beyond OTLP.
