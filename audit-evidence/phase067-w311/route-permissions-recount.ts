/** PHASE-067 (W-311 — T-10): the ROUTE_PERMISSIONS live recount (the
 * W-310 gate [10] shape, re-bound to this wave's band: 1,963 → 1,973 —
 * the XBRL family's ten routes [nine on ifrs.xbrl.manage + the export
 * act on ifrs.xbrl.export] + the family flag ifrs.structured-reporting;
 * PUBLIC/SESSION UNCHANGED). */
import {
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
  PUBLIC_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

const withPermission = ROUTE_PERMISSIONS.filter((row) => row.permission !== undefined);
const ifrsFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/"));
const xbrlFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/xbrl/"));

console.log(`ROUTE_PERMISSIONS rows with permission: ${withPermission.length} (expect 1973)`);
console.log(`the ifrs family route rows: ${ifrsFamily.length}`);
console.log(`the xbrl family route rows: ${xbrlFamily.length} (expect 10)`);
console.log(`SESSION_ROUTES rows: ${SESSION_ROUTES.length} (UNCHANGED)`);
console.log(`PUBLIC_ROUTES rows: ${PUBLIC_ROUTES.length} (UNCHANGED)`);
process.exit(withPermission.length === 1973 && xbrlFamily.length === 10 ? 0 : 1);
