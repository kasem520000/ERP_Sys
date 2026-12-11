# The OPTIONAL Kubernetes chart — `deploy/k8s/` (D-15)

> **PHASE-059 (W-165 — T-13, D-15, dated 2026-12-10) — OPTIONALLY, "not a mandate":**
> **docker-compose remains the canonical reference deployment** ([../../docs/operations/DEPLOYMENT.md](../../docs/operations/DEPLOYMENT.md) §scope).
> This chart exists for the hosting operator who already runs Kubernetes; nothing in the
> runbook, the release policy, or the phase's acceptance requires it.

## What it carries

| Template | The plane |
|---|---|
| `deployment-api.yaml` | The API (stateless — the `/health/live` + `/health/ready` probes) |
| `deployment-worker.yaml` | The WORKER — the SAME image with `WORKER_MODE=1` (the topology law; the queue of record stays PostgreSQL/pg-boss — never a separate broker) |
| `deployment-web.yaml` | The WEB (Next.js — the BFF points its `ERP_API_URL` at the api service's in-cluster name) |
| `job-migrate.yaml` | **THE MIGRATION GATE** — a `pre-install`/`pre-upgrade` Helm hook under the `erp_migrate` role; non-zero exit = ABORT the release, never a DB rollback ([../../docs/database/MIGRATION_STRATEGY.md](../../docs/database/MIGRATION_STRATEGY.md) §1). The credentials ride the operator-provided `erp-migrate-credentials` Secret (`MIGRATE_DATABASE_URL`) — the W-161 sweep's own law: the destructive paths never run on the app pool |
| `statefulset-postgres-reference.yaml` | **NOT FOR PRODUCTION** — a local KIND/cluster trial reference; the production posture is a MANAGED PostgreSQL 16 with PITR + the nightly dump contract. Disabled by default (`postgresReference.enabled: false`); the `platform.erp/reference-only: "true"` label rides the workload |
| `deployment-redis.yaml` | The OPTIONAL Redis driver (ADR-0021 §1): the in-process fallback is the default; enabling it wires `REDIS_URL` for the two canon hot paths — the queue NEVER moves off PostgreSQL; `CACHE_KILL_SWITCH` stays the emergency lever. Disabled by default |
| `service.yaml` / `ingress.yaml` / `hpa.yaml` | The in-cluster services, the LB front (the operator's TLS), the horizontal-scaling floor ([MULTI_REGION.md](../../docs/operations/MULTI_REGION.md) §4) |

## The honest rules

- **Secrets never ride the chart.** The env contract mirrors `.env.example`; the secret values
  come from the operator-provided `erp-platform-secrets` Secret — provisioned from the W-160
  secrets adapter's own stores (the `secretref://` grammar's plain-value compatibility floor
  carries: a plain value NEVER changes behavior).
- **The same release images as compose.** The workflows' GHCR tags (`sha-<short>` on staging,
  `release-<tag>` on production) are the chart's `image.*.tag` values — what staging rehearsed
  is what production gets, bit-for-bit.
- **Horizontal scaling**: the api + web HPAs ride CPU; the worker rides CPU by default (a
  queue-depth custom metric is the operator's own wiring when the metrics plane exists). The
  values are the SAFE FLOOR, never a promise.

## Install (the local KIND trial shape)

```bash
# The operator's secrets first (never chart-carried):
kubectl create secret generic erp-platform-secrets --from-env-file=prod.env
kubectl create secret generic erp-migrate-credentials --from-env-file=prod-migrate.env
# prod.env + prod-migrate.env are the operator's OWN files, never committed
# and never inlined in docs (the no-secrets law): prod-migrate.env carries
# MIGRATE_DATABASE_URL in the documented dev-credentials shape
# ([../../scripts/db-dev-credentials.ts](../../scripts/db-dev-credentials.ts))
# pointing at the managed instance — create the file with your vaulted
# values, not by pasting URLs out of documentation.

helm upgrade --install erp deploy/k8s \
  --set image.api.tag=release-v1.26.10.0 \
  --set image.web.tag=release-v1.26.10.0
```

The migration hook aborts the release on failure — the forward-only expand-contract law
([../../docs/database/MIGRATION_STRATEGY.md](../../docs/database/MIGRATION_STRATEGY.md) §4)
keeps the previous release's images compatible with the evolved schema, so the application-level
rollback ([../../.github/workflows/rollback.yml](../../.github/workflows/rollback.yml)) redeploys
the previous tag WITHOUT migrations.
