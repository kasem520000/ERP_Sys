# PHASE-056 W-104 — the commerce platform adapters' documented-evidence probes
# (the D-06 documented-evidence discipline, the DR-002 candidates-evidence
# precedent; captured 2026-12-06, this session's own probes — the exact wire
# validation of the non-verified surfaces rides the DR-002-class
# pre-production checklist, the placeholder-port law)

## SALLA — PROBE-VERIFIED (the OAuth token endpoint + the orders surface)

1. The OAuth token endpoint (the RFC 6749 form shape):

   $ curl -sL -X POST -d "grant_type=refresh_token" \
       "https://accounts.salla.sa/oauth2/token"
   {"error":"invalid_request","error_description":"The request is missing a
   required parameter, includes an invalid parameter value, includes a
   parameter more than once, or is otherwise malformed. Client credentials
   missing or malformed in both HTTP Aut[h...]

   → The endpoint EXISTS and speaks the RFC 6749 error vocabulary (the
   documented authorization-code + refresh_token form exchange).

2. The orders surface (the Admin API):

   $ curl -sL "https://api.salla.dev/admin/v2/orders"
   {"status":401,"success":false,"error":{"code":"Invalid-token","message":
   "please provide a valid API Key"}}

   → The documented orders list endpoint EXISTS and demands the bearer
   API key (the documented convention).

   The docs portal (docs.salla.dev) is a JS-rendered shell (every page
   returns the same 408,375-byte apidog shell) — the product-push wire
   paths ride the documented best-known shapes against the env-configured
   base; the exact wire-field validation rides the pre-production checklist
   (the honest-limit record).

## ZID — THE DOCS-SHELL HONEST LIMIT (the HyperPay/PayTabs precedent class)

   $ curl -sL "https://api.zid.sa/v1/orders"
   {"status":"error","message":{"type":"error","code":"ERROR_POPUP_OK",
   "name":"عذرًا","description":"لم نعثر على هذه الصفحة"}}

   The docs portal (docs.zid.sa) is an apidog JS-rendered shell (109KB) that
   discloses the base `https://api.zid.sa/` (extracted from the shell) but
   renders no statically fetchable path surface. The adapter rides the
   env-configured bases (INTEGRATION_ZID_OAUTH_BASE_URL/INTEGRATION_ZID_API_BASE_URL)
   with the documented RFC 6749 authorization-code shapes; the order/product
   wire paths and their exact validation ride the pre-production checklist —
   the push arms return {accepted: 0} until the checklist validates the
   wire (never a fabricated accepted count).

## SHOPIFY — DOCUMENTED (the OAuth exchange + the Admin REST surface)

1. The Admin REST orders surface:

   $ curl -sL "https://test-store.myshopify.com/admin/api/2025-01/orders.json"
   {"errors":"[API] Invalid API key or access token (unrecognized login or
   wrong password)"}

   → The documented orders.json endpoint EXISTS on the shop's own domain.

2. The order resource's documented shape — fetched whole (3,946,683 bytes)
   from https://shopify.dev/docs/api/admin-rest/latest/resources/order:
   `"total_price"`, `"currency"`, `"line_items"[{ "quantity" }]`,
   `"created_at"` — the order resource schema documented verbatim (the
   mapper's own subject).

## WOOCOMMERCE — DOCUMENTED IN FULL (the fetched REST API docs)

   The REST API docs fetched whole (4,400,931 bytes) from
   https://woocommerce.github.io/woocommerce-rest-api-docs/:

   - `GET /wp-json/wc/v3/orders` with HTTP Basic
     (consumer_key:consumer_secret — the docs' own auth letter: "the REST
     API Consumer Key as the username and the REST API Consumer Secret as
     the password");
   - the order schema documented verbatim: `line_items` ("Line items data."),
     `date_created`, `currency`, `total`, `billing`;
   - the products surface (`GET /products?sku=` · `PUT /products/{id}` with
     `regular_price`/`stock_quantity` — the push arms' documented wire);
   - the consumer keys are ADMIN-CREATED in the store (the documented key
     shape — "Generate API key" in the store admin): NO OAuth exchange
     exists; the keys arrive at connect, never through a fabricated
     exchange.

## THE HONESTY FLOOR (D-06/D-10)

The e2e proof for this wave runs against the documented-shape harness (the
FakeCommerceAdapter — the fake-eta pattern): the recorded fixtures speak
the adapters' own interface with NO live-endpoint knowledge; the LIVE
sandbox validation (Salla/Zid/Shopify OAuth against the owner's account
credentials; the WooCommerce keys against a real store) rides the
DR-002-class pre-production checklist — never a fabricated live call, never
a fabricated healthy face.
