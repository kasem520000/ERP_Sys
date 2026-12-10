# PHASE-059 W-160 (T-08) — THE SECRETS ADAPTER — the evidence envelope

The boot-time `secretref://` resolution plane (D-08's letter; **ADR-0021 §2's
ruling, implemented**): a `SecretsPort` resolves `secretref://{driver}/{path}[#{field}]`
references at BOOT through FOUR drivers — `env` (the standing fallback: the
deployment that keeps secrets in the environment needs ZERO new infrastructure)
· `file` (the sealed local vault file — the dev/test harness) · `vault` (the KV v2
HTTP API through fetch + token, **no vendor SDK**) · `awssm`
(`@aws-sdk/client-secrets-manager`, the S3 client precedent) — with **the
compatibility floor** (a plain value NEVER changes behavior; a zero-reference
deployment boots byte-identically), **the fail-fast law** (an unresolvable
reference fails the boot with the env KEY named — never a silently empty secret),
**the circularity guard** (the resolver's own four config keys must never
themselves be references), and **THE ROTATION RUNBOOK §7 (S-16)** — the
adapter-plane rotation procedure, **executed ONCE on the file mode as the
acceptance #7's evidence** (the timings in the drill log row). The acceptance #7's
own proof: «The secrets adapter resolves references at boot from Vault/AWS SM with
env fallback proven in both modes; rotation runbook executed once as evidence.»
Every log same-session at the wave's head (this session's fresh clone:
`/home/z/ERP_Sys` — the FIFTH-occurrence fresh-container recovery, §"the honest
catches" #1).

## The delivered increments

- **THE PORT + THE GRAMMAR** (`infra/secrets/secrets.port.ts`): the one prefix
  `secretref://` · the manual split (driver to the first `/`, path the
  remainder, field after `#` — paths carry `/` themselves: the KV v2 mount and
  the AWS secret id) · the `KNOWN_SECRET_DRIVERS` route set (an unknown driver
  fails at BOOT, never at first use) · the typed error family
  (`SecretsParseError` · `SecretsDriverConfigError` · `SecretsNotFoundError` —
  the A7 honest class · `SecretsUnresolvableError` · `SecretsCircularConfigError`)
  · **THE VALUE DISCIPLINE**: resolved values never ride the logs (the boot line
  records the KEY NAMES + the count).
- **THE ENV DRIVER** (`env-secrets.driver.ts`): the standing fallback —
  `secretref://env/{NAME}` materializes the variable's whole value (a `#field`
  selector on an env ref is a typed refusal: the whole-variable law); the source
  seam (default `process.env`, injectable) is the tests' deterministic harness.
- **THE FILE DRIVER** (`file-secrets.driver.ts`): the sealed local vault file
  (SECRETS_VAULT_FILE) — a flat JSON string map, mode 0600, never committed;
  **THE SNAPSHOT LAW**: the file reads ONCE at construction, a restart IS the
  pickup, never a live watching; the construction fail-fast family (unreadable ·
  bad JSON · non-flat shapes — the env contract's own rule, never silently
  coerced).
- **THE VAULT DRIVER** (`vault-secrets.driver.ts`): the KV v2 HTTP API —
  `GET {addr}/v1/{mount}/data/{path}` (the `/data/` infix is KV v2's own law)
  with `X-Vault-Token` + `X-Vault-Request` headers; the record `data.data[field
  ?? "value"]`; the honest status family (404 → not-found; other non-200 ·
  network failure → unresolvable with the cause named; **NEVER a silent env
  fallback for a ref that NAMES vault** — the drift law). The wire shapes proven
  against the recording fake fetch (U4).
- **THE AWSSM DRIVER** (`awssm-secrets.driver.ts`): `GetSecretValue({SecretId})`
  verbatim (ids carry `/`); the whole SecretString without a field, the JSON
  record + field with one (the vault driver's own shape); the SDK's STANDARD
  credential chain (AWS_SM_REGION only overrides the region — the adapter never
  re-invents AWS credentials); `ResourceNotFoundException` → the honest
  not-found; binary-only · non-JSON · missing field → the typed family. The
  request shape proven against the recording fake sender (U5).
- **THE RESOLUTION** (`infra/secrets/secrets.ts`): the registry build law (env
  ALWAYS · file when SECRETS_VAULT_FILE · vault when VAULT_ADDR+VAULT_TOKEN —
  ONE without the other is a construction refusal · awssm always constructible)
  + `resolveEnvSecretRefs` — the BOOT WALK (main.ts, before the app's first
  consumer reads the container): the circularity guard FIRST, the container's
  STRING-typed keys walked (a ref in a numeric/boolean key already failed the
  zod parse at import — the env contract's own gate), every reference
  materialized INTO the container, **THE ONE-LEVEL LAW** (a ref resolving to
  another ref is a typed refusal naming the env key — the aliasing chain is a
  drift-hiding smell).
- **THE BOOT INTEGRATION** (`main.ts`): `await resolveEnvSecretRefs()` after
  `loadDotenv()` — the fail-fast law surfaces as a typed bootstrap failure with
  the env KEY named; the compatibility floor holds by construction (the walk
  touches only `secretref://` values).
- **THE ENV CONTRACT** (`config/env.ts` + `.env.example`): the four resolver
  config keys (SECRETS_VAULT_FILE · VAULT_ADDR · VAULT_TOKEN · AWS_SM_REGION)
  with the circularity law documented at the schema; `.env.example`'s dated
  block documents the whole grammar with the file-mode sealing discipline.
- **THE ROTATION RUNBOOK §7 (S-16)** (`docs/operations/SECRETS_ROTATION_RUNBOOK.md`):
  the adapter-plane rotation procedure — the VALUE rotates IN THE STORE under
  the standing key, the reference NEVER changes; the cadence is the UNDERLYING
  class's own (S-16 is a transport, not a new cadence); the consumption classes
  have no dual-accept window (the cutover is the restart); the drill executed
  ONCE on the file mode (`file-rotation-drill.spec.ts`: provision 0600 → boot 1
  → rotate → boot 2 → the canary, timings printed) + the §6 drill log row dated
  2026-12-10 + the header's SECRETS_MANAGEMENT §7 disambiguation.
- **SECRETS_MANAGEMENT.md**: the S-16 inventory row (the reference-vs-value
  law) + the §3 rotation-policy row (the runbook §7 pointer).

## The proofs

- `infra/secrets/__tests__/secrets.spec.ts` — **25 arms**: U1 the grammar (the
  four drivers' refs · the typed refusals: prefix/empty driver/empty path/empty
  field/UNKNOWN DRIVER at boot) · U2 the env driver BOTH source modes (the
  explicit source + the live process.env default; the not-found; the
  whole-variable law) · U3 the file driver END-TO-END (the 0600 roundtrip; the
  construction fail-fast family ×4; **THE SNAPSHOT LAW** — a rewritten file
  never changes a constructed driver's answers) · U4 the vault wire shapes (the
  `/data/` infix URL + the token headers asserted VERBATIM; the default `value`
  field; 404/non-200/network/malformed-record ×4; the half-config construction
  refusal; the no-mount path refusal) · U5 the awssm wire shapes
  (`GetSecretValue({SecretId})` verbatim; the JSON field selection;
  ResourceNotFound; the binary-only/non-JSON/non-object/missing-field family) ·
  U6 the resolution law (the registry build — env always, file/vault gated,
  **vault both-or-refused**; **env + file BOTH modes in ONE walk** — D-08's
  letter; plain values never enter the walk; the unconfigured-driver refusal
  names the fix; THE ONE-LEVEL LAW) · U7 the boot walk (materializes INTO the
  container; **THE COMPATIBILITY FLOOR** — a zero-reference container resolves
  NOTHING, byte-identical; THE CIRCULARITY GUARD).
- `infra/secrets/__tests__/file-rotation-drill.spec.ts` — **2 arms**: the drill
  (provision → boot 1 → rotate → boot 2 → the canary, timings printed — the §6
  row's evidence) + the reference-stability arm (the SAME reference materializes
  the OLD value at boot 1 and the NEW value at boot 2 — the rotation's whole
  point: the declaration surface is immutable).

## The honest catches (self-caught, fixed/disclosed in the same increment)

1. **THE FRESH-CONTAINER RECOVERY (the 056/057/058/059 §0a class, THE FIFTH
   occurrence, disclosed in full):** the sandbox purged between sessions — the
   previous clone gone, node_modules gone, the pnpm shim gone, Playwright's
   headless chromium gone. Repaired before the first code line: the fresh clone
   on the owner's credentials to `/home/z/ERP_Sys` → the pnpm shim
   (`/usr/lib/node_modules/corepack/dist/pnpm.js` → `~/.local/bin/pnpm`, no
   root) → `pnpm install --frozen-lockfile` (clean, 24 s) → the battery's first
   run failed ONE file (`zatca-qr-decode.spec.ts` — the plan §0a's own
   documented catch reproduced verbatim): `pnpm exec playwright install
   chromium` (Chrome Headless Shell 156.0.8078.4), the battery re-proven whole.
2. **THE PATH CATCH (this session's own environmental class — disclosed, never
   a repo defect):** the DB harness's `globalSetup` spawns
   `spawnSync("pnpm", …)` BY NAME — invoked with the full path but WITHOUT the
   exported PATH, the spawned `pnpm` was ENOENT → "drizzle-kit migrate failed
   (exit null)" + a confusably-attributed "No test files found" exit. Root-caused
   (the child's PATH, never the repo), repaired by exporting the shim's PATH
   for every DB-suite invocation (the runner script carries it); the combined
   regression + every isolate then green. The isolate runner script at this
   envelope documents the law inline.
3. **THE TYPECHECK-OOM CATCH (the W-156/W-158/W-159 class, sixth occurrence —
   intermittent SIGKILL/SIGABRT in this 3 GB-class sandbox):** the api
   typecheck OOM'd twice before landing green on the raised-heap + fresh-run
   law (`NODE_OPTIONS=--max-old-space-size=2048`; the api standalone, then the
   FULL monorepo turbo pass 8/8 at the captured log — `typecheck-w160.log`).
   The SECOND try surfaced the real type errors first (the OOM after the
   semantic pass): the unused import · the array-shape fixture typing · the
   `noUncheckedIndexedAccess` indexed-access chains (`?.` on the fake's call
   records) · the awssm `defaultSender`'s unused region param · the
   `SecretsUnresolvableError` constructor-property override (restructured
   through `super`'s details argument). Each fixed in the same increment; the
   specs re-proven green after.
4. **THE S-NUMBERING CATCH:** the first draft of the runbook §7 named the new
   class S-13 — TAKEN (TLS certificates, SECRETS_MANAGEMENT §1); the inventory
   runs to S-15. Corrected to **S-16** across the runbook + the inventory +
   the rotation-policy row in the same increment, and the runbook header's
   pre-existing "§7 revoke-first" reference disambiguated to
   "SECRETS_MANAGEMENT §7" (the new §7's collision).

## The gates at this wave's head

| Check | Result | Log |
|---|---|---|
| The wave's own unit proof (the 25-arm spec) | **25/25 GREEN** | `secrets-unit-w160.log` |
| The rotation drill (the acceptance #7 evidence) | **2/2 GREEN** — timings: provision 1.22 · boot1 6.65 · rotate 0.35 · boot2 0.95 · total 9.42 ms | `rotation-drill-w160.log` |
| The api unit battery | **1,386/1,386** (110 files — 108 standing + the wave's 2) | `battery-w160.log` |
| The combined regression (the platform-ops folder ×6 + jobs.db.spec + identity-flows + migrations — the W-159 set re-proven at this head) | **9 files / 71 tests GREEN** | `regression-w160.log` |
| THE PRE-ISOLATION MANDATE (the NINETEEN standing isolates, standalone-first — the parsed `Tests N passed` lines the gate) | **19/19 GREEN** (see the progress log + the 19 isolate logs) | `isolates-progress-w160.log` + the isolate logs |
| The drift CLI | **441 = 441** (zero new keys, zero new routes) | (run inline) |
| docs:validate | **35/35** | (run inline) |
| id-ledger | **0 errors** (G 74 · INV 42 · BR 108 — unchanged) | (run inline) |
| check:deps (the new `@aws-sdk/client-secrets-manager` rides the lockfile) | **11 manifests, 0 prod violations, 0 dev warnings** | (run inline) |
| i18n parity | **9,586 = 9,586 + mobile 371 = 371** (unchanged — the wave adds NO user-facing keys) | (run inline) |
| typecheck (the FULL monorepo; the raised-heap law — catch #3) | **8/8** | `typecheck-w160.log` |
| lint (the FULL monorepo) | **8/8** | `lint-w160.log` |
| ROUTE_PERMISSIONS / SESSION_ROUTES / PUBLIC_ROUTES | **1,581 / 41 / 22** (unchanged) | (counted inline) |
| NAV_ITEMS | **171** (unchanged) | (counted inline) |
