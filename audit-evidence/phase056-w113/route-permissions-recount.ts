import { PUBLIC_ROUTE_TABLE } from "../../apps/api/src/modules/api_platform/application/public-route-table";
import { NAV_ITEMS } from "../../packages/contracts/src/navigation";
import {
  PUBLIC_ROUTES,
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

console.log(
  `ROUTE_PERMISSIONS=${ROUTE_PERMISSIONS.length} · SESSION_ROUTES=${SESSION_ROUTES.length} · PUBLIC_ROUTES=${PUBLIC_ROUTES.length} · PUBLIC_ROUTE_TABLE=${PUBLIC_ROUTE_TABLE.length} · NAV_ITEMS=${NAV_ITEMS.length} (the tsx recount — W-113 the full gates: ROUTE_PERMISSIONS 1,428 and NAV_ITEMS 151 per the W-110 letter; PUBLIC_ROUTE_TABLE 1,349 is the true current count — the W-104…W-109 session-plane waves added mirror rows after the last recorded 1,329, and this recount is the correction of record, disclosed in the envelope)`,
);
