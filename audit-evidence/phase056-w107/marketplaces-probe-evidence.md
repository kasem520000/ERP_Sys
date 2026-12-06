# PHASE-056 W-107 — the marketplace SP-API documented-paths probes
# (the D-14 documented-evidence discipline; captured 2026-12-06, this
# session's own probes — the placeholder-port law until verified partner
# credentials exist: no live connector, no fabricated endpoints)

## AMAZON SP-API — DOCUMENTED (fetched whole, the §4 rule 1 citation)

1. The connection model (the LWA credential surface):

   developer-docs.amazon.com/sp-api/docs/registering-your-application
   (fetched 2026-12-06 — 810,959 bytes): the LWA (Login with Amazon)
   credential model — the developer app's LWA client credentials, the
   seller authorization through Seller Central, the credential rotation
   surfaces, and the SP-API role mappings (the PII role gates the
   buyer-info surfaces).

2. The order-ingestion surface (the Orders v0 operations):

   developer-docs.amazon.com/sp-api/docs/orders-api-v0-reference
   (fetched 2026-12-06 — 942,406 bytes): the documented Orders v0
   operations list verbatim — getOrders · getOrder · getOrderBuyerInfo ·
   getOrderAddress · getOrderItems · getOrderItemsBuyerInfo ·
   updateShipmentStatus (the §3.11.2 mapping's own subjects).

3. The live endpoint probe (the endpoint EXISTS and speaks):

   $ curl -sL "https://sellingpartnerapi-eu.amazon.com/"
   {"timestamp": "2026-12-06T23:07:24.024Z"}

   → The SP-API EU endpoint responds (the unauthenticated probe returns
   the timestamp envelope — the endpoint exists; the authenticated wire
   validation rides the owner's partner credentials).

## NOON PARTNER API — THE GATED-PORTAL HONEST LIMIT (probed, no static surface)

   $ curl -sL "https://seller.noon.com"
   Your IP is temporarily blocked by the server. Please try again shortly.

   $ curl -sL "https://api.noon.partners"
   fault filter abort

   $ curl -sL "https://developers.noon.com"     → (no static content)
   $ curl -sL "https://noon.docs.apiary.io"     → 502 Bad Gateway

→ Noon's partner/seller portals are not statically fetchable (the
seller portal blocks probes; the developer portals return no static
surface). The connection model is documented at the pattern level
(§3.11.3) and the exact wire validation rides the owner's partner
credentials — NO Noon endpoint is committed as verified (the AS2/SFTP
placeholder-port law verbatim; §4's rule 2 class).

## THE PLACEHOLDER-PORT LAW (D-14, binding)

No live marketplace connector ships this wave: the registry row stays
DOCUMENTED until the owner's partner credentials exist and the wire is
sandbox-validated through the SAME staging pipeline the commerce
connectors ride (§3.7 — the natural-key upsert, the item match rules,
the never-auto-post review queue).
