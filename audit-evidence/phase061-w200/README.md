# PHASE-061 W-200 (T-08+T-09) — THE ESC/POS + DRAWER + DISPLAY — the evidence envelope

The wave's own gates, every log same-session at this wave's head
(`2064ed01` — the W-199 head). The consolidated wave of the plan's §2
ledger row: the hardware family is ONE console (the W-188
honest-consolidation precedent), so T-08 (the ESC/POS printer service)
and T-09 (the drawer kick + the display line + the capability detection)
land TOGETHER — the first WEB wave of the phase (every wave before this
one touched the api plane).

## The delivery (the wave ledger's own letter)

- **THE WEB-LOCAL ESC/POS BUILDERS** (`apps/web/lib/hardware/escpos-builders.ts`):
  the plan's D-08 letter — a NEW web-local copy, NEVER an import of
  `apps/desktop` (the depcruise `clients-never-import-other-clients` rule
  cuts both ways; the bridge-contract duplication law): `init` (ESC @) ·
  `justify` (ESC a) · `feedLines` (ESC d, the 021 clamp law carried
  verbatim) · `cut` (GS V full/partial) · `textLine` + `wrapText` (THE
  ARABIC WRAPPING LAW VERBATIM: an Arabic token is never split mid-word,
  the driver owns shaping + RTL layout, Latin hard-breaks at the width,
  newlines honored) · `drawerKick` · the pole-display plane ·
  `renderReceiptBytes` + `renderTestReceiptBytes`. Money discipline
  (ADR-0009): every amount is the DECIMAL STRING the server emitted,
  never a float. The receipt bytes render from the SAME
  **`ReceiptPayload`** contract the server HTML templates consume — the
  import is TYPE-ONLY (`@erp/ui/print`, inside the web import allowlist;
  zero ui runtime code enters the client bundle): one data path, screen
  and thermal cannot diverge on CONTENT.
- **THE HARDWARE SERVICE** (`apps/web/lib/hardware/hardware-service.ts`):
  the capability probe (`detectHardwareCapabilities`: the lazy
  `navigator.usb`/`navigator.serial` presence booleans + the bridge's
  `capabilities.print` — jsdom-safe, no top-level navigator access, the
  browser-safety law mirrored from lib/shell/bridge.ts) · the
  **WebUSB transport** (requestDevice with the profile's vendor/product
  filter → open → selectConfiguration(1) → claim the first interface
  carrying a bulk-OUT endpoint → transferOut; a device with no bulk-OUT
  refuses typed, never a silent write) · the **WebSerial transport**
  (requestPort → open at the profile's baud — printers default 19200,
  displays 9600 — per-write writer lock taken + released around every
  write) · the **BRIDGE fallback** (`print.printRaw`, the EXISTING 021
  contract member, capability-gated; the contract NOT extended this
  wave) · the **retained-connection singletons** (the panel's W-202
  connect act retains ONE printer + ONE display — requestDevice prompts
  on every call by the browser's own gesture law, so the counter's hot
  path rides the retained handle and never re-prompts) · the acts:
  `printReceiptThroughHardware` (retained device → bridge → the
  WINDOW_PRINT marker, D-08's degradation ladder verbatim) ·
  `kickDrawer` (the ONLINE completion act: retained plane → bridge →
  the typed NOT_CONNECTED refusal, never a throw into the posted sale) ·
  `kickDrawerThroughBridge` (the OFFLINE act: BRIDGE ONLY, the plan's
  honest boundary — the spec PROVES the retained browser device is
  never the offline act's counterparty) · `updateDisplay` (the
  retained serial display; the clear + two exact-width rows rewrite the
  whole frame — a stale half-frame can never bleed) · **the W-202 test
  actions** (`runTestPrint` / `runTestDrawerKick` / `runTestDisplay` —
  typed ack reports {ok, transport, bytes, detail}; they connect FRESH
  from the profile, write, and close — an explicit gesture per test) ·
  `asReceiptPayload` (the structural guard over the BFF's
  `Record<string, unknown>` — a malformed payload refuses to null and
  the counter takes the window.print floor: never a half receipt on
  thermal paper).
- **THE CHECKOUT HOOKS** (`apps/web/components/pos-counter.tsx`, the
  three pin sites): the **drawer kick on sale completion** (the online
  posted sale hooks `kickDrawer` — best-effort, the sale already stands;
  the OFFLINE queue + the edit-and-resend path hook
  `kickDrawerThroughBridge` — the bridge-only boundary) · **the customer
  display line** (the cart effect renders the running total + the last
  cart line; the completion card owns the PAID/THANK-YOU frame until
  New Sale — `saleResult !== null` is the ownership switch) · **the
  receipt print path** (the print button now prefers the raw bytes on
  the retained device → the bridge → the standing
  `printHtmlDocument` floor — D-08's ladder wired at the counter).

## The honest corrections (the plan's own spellings, repaired in-increment)

- **THE DRAWER KICK IS `ESC p m t1 t2` (0x1B 0x70), NOT `GS p`**: the
  ESC/POS reference's generate-pulse command is ESC p (m: 0/48 → kick
  connector pin 2 · 1/49 → pin 5; on/off the pulse times in 2 ms units
  — the common driver defaults 25/250 ride the profile's pin-map
  overrides at W-202). `GS p` does not exist in the reference; the
  master plan's spelling is a slip, corrected here and pinned by the
  golden byte specs (`1b 70 00 19 fa` / `1b 70 01 19 fa`).
- **THE POLE-DISPLAY PLANE IS THE CLR (0x0C) + TEXT FRAME, NOT `ESC !`**:
  ESC ! is the printer print-mode selector, not a display command. The
  display frame is `clear + line1 padded/trimmed to the columns + line2
  padded/trimmed` — over-long rows TRIM (wrapping would scroll the
  two-line hardware), and exact-width writes overwrite the whole row.

## The honest boundaries (disclosed, never smuggled)

- **THE BRIDGE HAS NO DISPLAY MEMBER**: the 021 contract's
  `print.printRaw` routes the SHELL'S CONFIGURED PRINTER — pushing
  display bytes through it would print text on receipt paper. The
  display is a WebSerial-plane device (WebView2 exposes Web Serial, so
  the shell covers it too); a BRIDGE display profile refuses typed
  (`NOT_SUPPORTED`, proven by spec). Extending the bridge contract
  belongs to its own decision.
- **THE PHYSICAL ACKS RIDE THE OWNER'S ON-SITE CHECKLIST** (the
  acceptance #6's own honest class, the plan's §3.6 letter): this
  sandbox proves the byte builders (golden-pinned), the routing ladder,
  and the bridge path end-to-end with mock transports; the physical
  drawer pulse, the printed test receipt, and the pole-display frame
  are verified on the owner's hardware through the W-202 panel's test
  actions.
- **THE RAW QR CLASS**: the thermal plane prints the QR payload as TEXT
  (no GS v 0 image rastering this wave); the scannable QR rides the
  HTML/window.print path — and the BR-060 legality floor is settled
  SERVER-SIDE before the payload ever reaches the builder (the render
  endpoint's fail-closed guard).
- **THE 2×20 ASCII POLE DISPLAY RENDERS THE LATIN PLANE**: no Arabic
  shaping exists on the serial display hardware — the Arabic surface
  stays the printed receipt + the web UI (the display bytes are device
  content, NOT web i18n keys — the dictionary counts are UNCHANGED by
  this wave: 10,214 = 10,214, mobile 371 = 371).
- **THE CONNECTION LIFECYCLE**: `requestDevice`/`requestPort` demand a
  user gesture and prompt EVERY call — the W-202 panel's connect act
  retains the handle; until the panel lands, the counter's hooks ride
  the retained-plane-or-bridge ladder and the typed refusals are the
  no-op floor (the code paths + the specs exist now; the pairing UI is
  the next wave's own surface).
- **NO NEW IDs, ROUTES, OR TABLES**: implemented G 78 · INV 44 · BR 108
  unchanged; the drift 459 = 459 (no new route keys — the W-202 panel's
  admin routes belong to that wave); the catalog 472 unchanged; zero
  schema, zero migrations, zero i18n keys.

## The gates this session (every log in this envelope)

- **the hardware family TOGETHER** 2 files · **65/65 GREEN**
  (`hardware-family-w200.log` — the builders' golden bytes: the
  primitives, the corrected drawer kick, the Arabic wrapping law, the
  display frame; the service: the capability probe, the WebUSB/WebSerial
  transports with mocked navigator seams, the bridge fallback (the
  validated `__erpDesktop` injection, cleaned up every case), the
  retained-connection lifecycle, the degradation ladder (retained →
  bridge → WINDOW_PRINT), the offline bridge-only kick (the retained
  device provably untouched), the display frame, the three test-action
  ack reports, the structural payload guard).
- **the FULL web battery 120 files · 692 GREEN EXACT**
  (`web-battery-w200.log` — the standing 627 + the 65 new; the counter's
  hooks typecheck- and lint-proven, the counter keeps no component spec
  by the W-198-before precedent — its surface is the posted-sale
  contract, covered by the e2e-and-bff family).
- **web typecheck GREEN (exit 0)** (`typecheck-web-w200.log`) · **web
  lint GREEN (exit 0)** (`lint-web-w200.log`) · **the boundary proof:
  depcruise 3,102 modules, 23,364 dependencies, ZERO violations**
  (`depcruise-w200.log` — the new lib/hardware plane imports only
  `@erp/ui/print` types + lib/shell/bridge + its own builders: the
  desktop-no-web rule holds verbatim on the duplicated copy).
- **the standing fast CLIs**: docs:validate **35/35**
  (`docs-validate-w200.log`) · the id-ledger **0 errors** — implemented
  G 78 · INV 44 · BR 108 unchanged (`id-ledger-w200.log`) · the drift
  **459 = 459** (`drift-w200.log`) · i18n **10,214 = 10,214**
  (`i18n-w200.log`) · the mobile parity **371 = 371**
  (`mobile-i18n-w200.log`).
- **Environmental note (the W-195/W-197/W-199 catch, re-hit)**: `pnpm`
  rides `corepack pnpm` at the packageManager pin pnpm@9.15.9 (the
  PATH has no pnpm binary — every gate ran in the repaired shape).

NOT production approval — تسليم لا قبول.

NEXT (W-201 — T-10): THE SCALE — the per-tenant EAN-13 weight-barcode
prefix rules on the settings rows (D-12/D-15) + the PURE parse service
(the unit matrix: weight-embedded · price-embedded · the check-digit
rejection · the unknown-prefix refusal — typed, never silent) + the
checkout integration (the scanned 13-digit barcode that matches a
configured prefix parses to a line, never a raw item) + the parse
endpoint (`POST /api/v1/pos/scale/parse` gated `pos.sales.sell`) + the
DB spec.
