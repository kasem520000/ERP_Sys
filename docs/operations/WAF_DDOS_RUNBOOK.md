# WAF/DDoS Runbook — the Layers, the Response, the Lockout Recovery

> **Status:** STABLE · **Owner:** Platform Operations · **Updated:** 2026-12-11 (PHASE-059 W-168 — T-16, CR-29/D-19)

The edge-security operational runbook (CR-29's T-16; D-19's "the WAF/DDoS runbooks + the
configuration guides"): the defense-in-depth layers for the compose reference edge, the
attack-response ladder, and **the per-tenant IP allowlist's lockout recovery path** (§3 —
the one operational act the W-168 plane adds). The header decisions + the reverse-proxy
configuration guide live in
[EDGE_SECURITY.md](EDGE_SECURITY.md); the incident severity ladder lives in
[../security/INCIDENT_RESPONSE.md](../security/INCIDENT_RESPONSE.md) §1.

## 1. The defense layers (the compose reference posture)

| Layer | The surface | The mechanism | The evidence/act |
|---|---|---|---|
| **L0 — the edge proxy** | The compose reverse proxy (EDGE_SECURITY §3) | The connection/request floors: bounded body (20m), header/body timeouts (15s/30s), per-IP connection caps, the shared-plane edge rate cap | The proxy config (EDGE_SECURITY §3's snippet); a change lands as a compose PR |
| **L1 — the WAF posture** | The edge proxy (or a cloud WAF in the hosted posture) | The request-shape refusals: malformed bodies never reach the origins; the JSON planes' CSP `default-src 'none'` + nosniff make every injection payload inert on arrival | The 055 public-plane validation floors + the 024 header set — the WAF rules are the proxy's own config; NO inline "smart" filtering at the app (the honest posture: the app validates typed, the edge cuts floods) |
| **L2 — the flood floors** | The edge + the login plane | The edge rate caps + the login/reset limiter (the 024 login limiters own the anonymous flood face) + the per-tenant burst limiter (`TENANT_RATE_LIMITED` 429s, the session plane's own budget) | `MONITORING.md`'s alert rules; the tenant limiter's counters (`api_usage_counters`' twin on the session plane) |
| **L3 — the credential planes** | The key plane + the session plane | **The per-KEY IP allowlist** (055: `API_KEY_IP_NOT_ALLOWED`) + **the per-TENANT session allowlist** (W-168: `TENANT_IP_NOT_ALLOWED`) — the exact-match law on both | The tenant register's audit trail (`tenancy.ip_allowlist_replaced`) |
| **L4 — the account floors** | The identity plane | MFA (TOTP + passkeys), the lockout ladder, the device registry, the revoked-session filter | The identity DB specs (the standing A-suite) |

**The layering law**: an edge flood is cut at L0/L2 (infrastructure); a disallowed source
is refused at L3 (the tenant's own register); the allowed-source budget is drawn at L2
(the tenant limiter); the credential floors ride L4. **No layer substitutes another** —
the tenant allowlist is NOT a WAF (it never parses ranges, EDGE_SECURITY §2), and the
edge cap is NOT a tenant policy (it never carries tenant semantics).

## 2. The HSTS preload submission (the hosted edge's deployment act)

The origins ship the preload-READY value (`max-age=63072000; includeSubDomains; preload`,
EDGE_SECURITY §1). Submitting the production domain to the HSTS preload list is a
**one-time hosted-edge deployment act** with a checklist:

1. Every subdomain of the domain serves HTTPS (the preload list is all-subdomains,
   effectively permanent).
2. The HSTS header serves the preload value on the apex domain (verified with
   `curl -sI https://<domain> | grep -i strict`).
3. Submit at the preload list's submission form; record the submission date in the
   deployment log.
4. **Self-hosted operators**: NEVER submit (a split-HTTPS topology would be bricked by
   the list's all-subdomains pinning; the header alone — without the list entry — is
   inert).

## 3. The lockout recovery path (the tenant allowlist's one operational act)

**The failure**: a tenant owner replaces the session allowlist with a list that omits
their own current address. Every session-authenticated request from that address —
including the owner's own — now refuses `TENANT_IP_NOT_ALLOWED` (403, clear and typed).
The board renders the lockout warning before the act
(`tenantIpAllowlistFootnote`); the recovery path is still required — an owner editing
from a roaming address can hit it.

**The recovery ladder** (the honest shape — no operator "unlock" exists, by design: the
register is the TENANT's own plane, never the platform's):

1. **From an allowed address**: any session from an address still on the list (a
   colleague, an office line, the VPN egress) opens
   `/{locale}/settings/ip-allowlist` and either adds the locked-out address or clears
   the list (the empty list = allow-all, the honest reset). The act audits with the
   before/after pair.
2. **From the API with the key plane**: the tenant's 055 API keys ride the KEY plane's
   own allowlist — a key whose allowlist admits the locked-out address can still call
   the key-plane routes (`/api/v1/platform/api-keys`), but the session-plane
   `ip-allowlist` routes are SESSION-gated: **the key plane cannot edit the session
   register** (the planes are separate by design — the key allowlist never gates the
   session register's management, exactly as the session register never gates the key
   plane). If NO session from an allowed address exists:
3. **Direct DB act (the last resort, the platform operator's supervised path)**: the
   tenant's platform support session (the §7 time-boxed support access, matrix §3.10)
   or the DBA path truncates the tenant's register rows
   (`DELETE FROM tenant_ip_allowlists WHERE tenant_id = '<tenant>'` — the erp_migrate
   purge path; the register is removable data by design, the 0156 §5 discipline). The
   act restores allow-all immediately (the middleware's next read). Record the act in
   the incident log with the operator's name + the tenant's request ticket.

**Never**: invent an "unlock" route (a platform-side unlock would make the tenant
register the PLATFORM's plane — the D-19 letter keeps it the tenant's own); parse CIDR
to "widen" a misconfigured list (the exact-match law, never a silent parse).

## 4. The standing review cycle

- **The edge posture review** (quarterly, with the hosted-edge operator): the header set
  against the current best practice (the W-168 matrix re-audited), the document-plane
  COEP decision re-evaluated (EDGE_SECURITY §1's recorded revisit), the edge rate caps
  against the measured traffic shape (`MONITORING.md`'s p95s).
- **The WAF rule hygiene** (with every edge change): the rules stay shape-based
  (L1's letter); a rule that grows tenant semantics moves to the register plane
  (the L3 law).
- **The drill**: the lockout recovery path (§3) is drilled once per release cycle by
  the platform operator (the act recorded in the incident log — the W-156 auto-DR
  precedent: a drilled path, never a documented-only claim).
