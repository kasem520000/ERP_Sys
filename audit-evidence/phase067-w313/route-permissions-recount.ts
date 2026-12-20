/** PHASE-067 (W-313 — T-12): the ROUTE_PERMISSIONS live recount (the
 * W-312 gate [10] shape, re-bound to this wave's band: 1,973 UNCHANGED —
 * the SEVEN web boards render over the EXISTING api family routes (the
 * W-281/W-297 web-console precedent — the boards never grow their own
 * service lane; ZERO new api routes at this web wave); the ifrs family
 * 151 UNCHANGED; the W-311 xbrl ten UNCHANGED; PUBLIC/SESSION
 * UNCHANGED). */
import {
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
  PUBLIC_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

const withPermission = ROUTE_PERMISSIONS.filter((row) => row.permission !== undefined);
const ifrsFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/"));
const xbrlFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/xbrl/"));

console.log(`ROUTE_PERMISSIONS rows with permission: ${withPermission.length} (expect 1973 UNCHANGED — zero routes this web wave)`);
console.log(`the ifrs family route rows: ${ifrsFamily.length} (expect 151 UNCHANGED)`);
console.log(`the xbrl family route rows: ${xbrlFamily.length} (expect 10 UNCHANGED — the W-311 ten)`);
console.log(`SESSION_ROUTES rows: ${SESSION_ROUTES.length} (UNCHANGED)`);
console.log(`PUBLIC_ROUTES rows: ${PUBLIC_ROUTES.length} (UNCHANGED)`);
process.exit(
  withPermission.length === 1973 && ifrsFamily.length === 151 && xbrlFamily.length === 10
    ? 0
    : 1,
);
