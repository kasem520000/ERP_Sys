/**
 * Purchasing module PUBLIC api surface (the barrel formalized at
 * PHASE-060 W-184; DEPENDENCY_RULES §1: "application/ may import other
 * modules' api/ surfaces"): the ONLY shapes other modules'
 * application/ layers may import.
 *
 * THE FIRST cross-module consumer is the sales drop-ship chain (W-184 —
 * MASTER-PLAN D-12: «an order line flagged DROP_SHIP generates the
 * supplier PO through the EXISTING purchasing plane — never a second
 * PO path»): the link's creation act calls
 * `PurchaseOrderService.create` — the SAME DRAFT → (the BR-010
 * threshold ladder) → ISSUED lifecycle every hand-written PO runs
 * (the approved-vendor gate, the price resolution, the numbering, the
 * audit — all the standing floors, verbatim). The PO line reads ride
 * the service's own `find`/`findWithLines` — never the store.
 */

export { PurchaseOrderService } from "../application/orders";
