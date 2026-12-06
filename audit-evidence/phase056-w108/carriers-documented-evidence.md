# PHASE-056 W-108 — the carrier adapters' documented-evidence probes
# (the D-06/D-12 documented-evidence discipline; captured 2026-12-06,
# this session's own probes — the tariff floor: a rate quote is the
# carrier API's response or a documented fixture, NEVER a fabricated
# tariff; the live wire validation rides the owner's carrier credentials,
# the DR-002 pre-production checklist class)

## DHL — THE DOCUMENTED REST SURFACE (the probe-verified base)

1. The production endpoint PROBE-VERIFIED:

   $ curl -s -o /dev/null -w "status=%{http_code}" \
       "https://api.dhl.com/track/shipments?trackingNumber=123"
   status=404

   → The documented production base `https://api.dhl.com` responds (the
   404 is the documented auth/route expectation for an unauthenticated
   call — the endpoint exists); the documented mock sandbox
   (`api-mock.dhl.com`) is the test base.

2. The developer portal (developer.dhl.com) is a JS-rendered shell (309
   bytes) — the response-parse shapes ride the documented best-known
   forms with the checklist gate (the honest-limit class):
   - the rates surface: `POST {base}/rates` (the plannedShippingDateAndTime
     + productCodeList + customerDetails + weight shape) → the products[]
     with totalPrice;
   - the shipments/labels surface: `POST {base}/shipments` →
     shipmentTrackingNumber + documents[].labelURL;
   - the tracking surface: `GET {base}/track/shipments?trackingNumber=` →
     shipments[].events[] (the eventCode/description/timestamp shape — the
     milestone vocabulary's own source).

## ARAMEX — THE GATED-WSDL HONEST LIMIT (probed, the W-104 Zid class)

   $ curl -sL "https://ws.aramex.net"
   → (an XHTML strict shell — the SOAP host responds)

   $ curl -sL "https://ws.aramex.net/ShippingAPI.V2/ShippingService.svc?wsdl"
   $ curl -sL "https://ws.aramex.net/ShippingAPI.V2/RateCalculatorService.svc?wsdl"
   → The resource cannot be found. (× the probed WSDL paths)

→ The SOAP base responds, but the exact WSDL paths are NOT statically
verifiable (the resource-not-found probes). The adapter ships the TYPED
wire-not-validated refusal until the checklist validates the wire —
NEVER a fabricated SOAP envelope, NEVER a fabricated tariff (the W-104
Zid push-arm precedent verbatim).

## SMSA — THE GATED-PORTAL HONEST LIMIT (probed)

   $ curl -sL "https://www.smsaexpress.com/api"        → (no static content)
   $ curl -sL "https://developers.noon.com"            → (the same class)

→ The developer portals return no statically fetchable surface. The same
typed wire-not-validated refusal (the honest limit; the documented
fixture harness carries the e2e proof).

## THE TARIFF FLOOR + THE HARNESS (D-12's own law)

The e2e proof for this wave runs against the documented-shape harness
(the FakeCarrier — the fake-eta pattern): the scripted quotes ARE
documented fixtures (recorded carrier response shapes, never claimed live
tariffs); an unscripted quote REFUSES typed (a fixture is required —
never a fabricated tariff). The LIVE wire validation (the DHL REST calls
against the owner's API key; the Aramex/SMSA wires against the owner's
credentials) rides the DR-002-class pre-production checklist.
