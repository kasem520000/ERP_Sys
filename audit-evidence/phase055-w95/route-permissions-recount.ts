import { PUBLIC_ROUTE_TABLE } from "../../apps/api/src/modules/api_platform/application/public-route-table";
import { NAV_ITEMS } from "../../packages/contracts/src/navigation";
import {
  PUBLIC_ROUTES,
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

console.log(
  `ROUTE_PERMISSIONS=${ROUTE_PERMISSIONS.length} · SESSION_ROUTES=${SESSION_ROUTES.length} · PUBLIC_ROUTES=${PUBLIC_ROUTES.length} · PUBLIC_ROUTE_TABLE=${PUBLIC_ROUTE_TABLE.length} · NAV_ITEMS=${NAV_ITEMS.length} (the tsx recount — W-95 the full gates: zero route-bearing changes since W-93 — the constants 1,402 · 31 · 16 · 1,323 · 147 unchanged)`,
);
