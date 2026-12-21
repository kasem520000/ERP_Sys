/** PHASE-067 (W-315 — T-13, the full local gates): the ROUTE_PERMISSIONS
 * live recount (the W-313/W-315 shape, re-bound to this gates wave: 1,973
 * UNCHANGED — the gates + the docs canon + the 0266 key-shape correction
 * touch ZERO route files, ZERO permission keys, ZERO api service surfaces;
 * the ifrs family 151 UNCHANGED; the W-311 xbrl ten UNCHANGED;
 * PUBLIC/SESSION UNCHANGED). */
import {
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
  PUBLIC_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

const withPermission = ROUTE_PERMISSIONS.filter((row) => row.permission !== undefined);
const ifrsFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/"));
const xbrlFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/xbrl/"));

console.log(`ROUTE_PERMISSIONS rows with permission: ${withPermission.length} (expect 1973 UNCHANGED — zero routes this canon wave)`);
console.log(`the ifrs family route rows: ${ifrsFamily.length} (expect 151 UNCHANGED)`);
console.log(`the xbrl family route rows: ${xbrlFamily.length} (expect 10 UNCHANGED — the W-311 ten)`);
console.log(`SESSION_ROUTES rows: ${SESSION_ROUTES.length} (UNCHANGED)`);
console.log(`PUBLIC_ROUTES rows: ${PUBLIC_ROUTES.length} (UNCHANGED)`);
process.exit(
  withPermission.length === 1973 && ifrsFamily.length === 151 && xbrlFamily.length === 10
    ? 0
    : 1,
);
