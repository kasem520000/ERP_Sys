# Edge Security — the Header Decisions & the Reverse-Proxy Posture

> **Status:** STABLE · **Owner:** Platform Security · **Updated:** 2026-12-11 (PHASE-059 W-168 — T-16, CR-29/D-19)

The edge-security plane (CR-29's T-16; the master plan's D-19 letter): the security-header
completion audited against the current best practice — **every decision recorded here, the
shipped values pinned by the unit specs** (`apps/api/src/infra/http/security-headers.spec.ts`
+ the DB-level E3 arm in `apps/api/src/__db__/platform-ops/tenant-ip-allowlist.db.spec.ts`) —
the reverse-proxy posture for the compose edge, and the per-tenant session-plane IP allowlist
(the exact-match law). The operational runbook — the WAF/DDoS layers, the attack response,
and the lockout recovery path — lives in
[WAF_DDOS_RUNBOOK.md](WAF_DDOS_RUNBOOK.md).

## 1. The header decision matrix (the shipped values, the recorded reasons)

| Header | API origin (JSON) | Web BFF (JSON) | Web document plane | The decision |
|---|---|---|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | same | same | **PRELOAD-READY** (2y + includeSubDomains + preload qualifies for submission). The submission to the HSTS preload list is the HOSTED EDGE's deployment act (the runbook §2) — the directive without the list entry is inert; self-hosted operators behind split-HTTPS topologies simply never submit. |
| `X-Content-Type-Options` | `nosniff` | `nosniff` | `nosniff` | Unchanged (PHASE-005). |
| `X-Frame-Options` | `DENY` | `DENY` | `DENY` | Unchanged (PHASE-005). |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | same | same | Unchanged (PHASE-005). |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | same | same | Unchanged (PHASE-024). |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'; base-uri 'none'` | `default-src 'none'; frame-ancestors 'none'` | the nonce'd document CSP (`apps/web/middleware.ts`) | Unchanged (PHASE-005/024): the JSON origins stay stricter than the document origin. |
| `Cross-Origin-Opener-Policy` | `same-origin` | `same-origin` | `same-origin` | **NEW (W-168)**: every origin's windows isolate from cross-origin openers (the login surface's own defense; the documented default for API + document planes alike). |
| `Cross-Origin-Embedder-Policy` | `require-corp` | `require-corp` | **NOT SHIPPED — recorded below** | **NEW (W-168), the JSON planes only**: a JSON origin embeds no subresources by construction (CSP `default-src 'none'`), so `require-corp` costs nothing and closes the cross-origin embedding channel. |
| `Cross-Origin-Resource-Policy` | `same-origin` | `same-origin` | `same-origin` | **NEW (W-168)**: this origin's responses are its own callers' reads, never a third-party `<script>`/`<img>` datasource. |

**THE WEB-DOCUMENT COEP DECISION, RECORDED** (deliberately not shipped on the document
plane): `require-corp` on the DOCUMENT plane would force CORP/`crossorigin` onto every
subresource the SPA embeds — the desktop webview bridge and the presigned file-preview
embeds ride this origin's document tree, and a blanket `require-corp` risks breaking both
for zero isolation gain the nonce CSP + COOP do not already carry. **Revisit recorded:**
the hosted-edge posture review (the runbook §4's standing review cycle) re-evaluates the
document-plane COEP once the desktop bridge's embed surface is measured.

**The API-origin set lives in** `apps/api/src/infra/http/security-headers.middleware.ts`
(registered BEFORE any short-circuiting middleware — the headers ride 423/429/403
responses too; asserted on the 403 path in the wave's DB spec E3). **The web-origin sets
live in** `apps/web/middleware.ts` (the BFF JSON plane now mirrors the API origin's FULL
set — it served the short-form set since PHASE-024; the parity is the honest completion).

## 2. The per-tenant session-plane IP allowlist (D-19's own letter)

The register: `tenant_ip_allowlists` (migration **0200**, the ENTITY_CATALOG's row 448) —
the 055 `api_ip_allowlists` exact-match precedent **EXTENDED from the per-KEY plane to the
whole tenant SESSION plane**:

- **THE EXACT-MATCH LAW**: the empty register = **allow-all** (the optional plane — a
  tenant with no rows never sees a refusal); a non-empty register requires the session
  request's source IP to match one entry **EXACTLY**. **CIDR parsing is deliberately NOT
  shipped** — a range entry refuses at the controller's zod floor (`z.ipv4()`/`z.ipv6()`,
  the 055 `allowlistSchema` precedent verbatim: never a silent parse, never a silent
  broadening); the 0200 CHECK is the direct-DB-tamper floor.
- **THE GATE**: `TenantIpAllowlistMiddleware` (registered between SessionMiddleware and
  the tenant rate limiter — a refused source is not a caller: the 403 lands **before any
  tenant budget draws**, asserted by the absent `X-RateLimit-*` headers on the refusal).
  It resolves the session's active tenant with its OWN token-hash indexed lookup
  (order-independent, the limiter's own law) and reads the register under the TENANT GUC
  in its own short UoW (`readTenantAllowlistIps` — RLS honored, never bypassed; ONE
  indexed lookup per session-authenticated request, the accepted server-side cost).
- **THE CLEAR 403**: `TENANT_IP_NOT_ALLOWED` — the typed envelope written at the
  middleware short-circuit (the same-envelope-shape law the tenant limiter's 429 rides).
- **THE DEGRADED-READ LAW, DISCLOSED**: a register-read failure degrades the gate to
  allow-all (the tenant limiter's own fail-open class — the register is the tenant's OWN
  opted-in restriction layered over the standing platform defenses; a transient read
  error must not 403 the tenant's whole session plane).
- **THE MANAGEMENT PLANE**: `GET/PUT /api/v1/tenancy/ip-allowlist` — the whole-list PUT
  replacement in ONE tenant UoW (delete-then-insert, the 0156 §5 grants discipline), the
  before/after pair audited (`tenancy.ip_allowlist_replaced`); the owner console at
  `/{locale}/settings/ip-allowlist`. **The permission is its own key** —
  `tenancy.ip_allowlist.manage` (matrix §3.9, the 0158 integration-admin class: owner
  only): the allowlist is **the lockout plane** (a mistyped list refuses the tenant's
  whole session traffic), hence its own key, never folded into `tenancy.settings.manage`.
- **THE SOURCE-IP CONVENTION**: the FIRST `x-forwarded-for` value behind the trusted
  proxy, else the socket's own remote address (the sessions-controller `clientIp`
  convention, AUTHENTICATION's own record; the reverse proxy is the trust boundary — §3).

## 3. The reverse-proxy posture (the compose reference edge)

The compose stack (`docker-compose.yml`) terminates TLS at the edge proxy in front of the
two origins (`api` + `web`). The edge proxy is **the trust boundary** for the source
address: it MUST stamp `X-Forwarded-For` with the client's address (append, never
overwrite the chain) and the origins read only the FIRST value (§2's convention). The
hardening floors for the reference edge (nginx-class syntax; any equivalent proxy applies):

```nginx
# The request floors (the WAF/DDoS runbook §1's L1/L2 posture):
client_max_body_size 20m;          # bounded uploads; larger bodies refuse at the edge
client_body_timeout 30s;           # slow-body floods cut at the edge
client_header_timeout 15s;          # slowloris headers cut at the edge
keepalive_timeout 45s;
limit_conn addr 40;                 # per-IP connection cap (the runbook's L2)
limit_req zone=perip burst=60 nodelay;  # edge rate cap (the platform's OWN tenant
                                        # limiter stays the per-tenant budget — the
                                        # edge cap is the SHARED plane's flood floor)
```

- **The proxy MUST NOT be configured to trust `X-Forwarded-For` from the client directly**
  when a second proxy layer exists — the chain appends and the FIRST value is the client.
- **The HSTS preload submission** (the hosted edge's deployment act): submit the
  production domain at the preload list ONLY after confirming every subdomain serves
  HTTPS (the runbook §2's checklist); self-hosted operators never submit.
- The **per-tenant IP allowlist is NOT an edge concern** — it is the SESSION plane's own
  gate at the API boundary (§2); the edge's per-IP caps (the runbook §1) are the
  infrastructure layer's flood defense. The two layers compose: the edge cuts floods, the
  tenant register refuses the disallowed source, the tenant limiter budgets the rest.

## 4. The proof sites

| The claim | The pin |
|---|---|
| The API-origin header set (the exact values, all nine) | `apps/api/src/infra/http/security-headers.spec.ts` |
| The BFF/document-plane header sets | `apps/web/middleware.ts` (this wave's completion) |
| The 403 gate + the no-budget law + the headers on the short-circuit | `tenant-ip-allowlist.db.spec.ts` E3 |
| The zod floor (CIDR/cap/malformed) + the no-half-write law | `tenant-ip-allowlist.db.spec.ts` E2 |
| The RLS isolation + the grants + the CHECK/unique tamper floors | `tenant-ip-allowlist.db.spec.ts` E5 |
| The OA-06 hot-path budget (the indexed middleware read) | `tenant-ip-allowlist.db.spec.ts` E6 |
| The middleware decision logic (12 arms, deterministic) | `apps/api/src/infra/http/tenant-ip-allowlist.spec.ts` |
| The permissions drift (matrix 442 = seed 442) | `check:permissions-drift` + `permissions-drift.spec.ts` |
