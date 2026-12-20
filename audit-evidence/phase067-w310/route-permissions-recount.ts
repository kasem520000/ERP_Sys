/** PHASE-067 (W-310 — T-09): the ROUTE_PERMISSIONS live recount (the
 * W-309 gate [10] shape, re-bound to this wave's band: 1,957 → 1,963 —
 * the NCI family's six routes on ifrs.nci.manage + the family flag
 * ifrs.ownership; PUBLIC/SESSION UNCHANGED). */
import {
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
  PUBLIC_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

const withPermission = ROUTE_PERMISSIONS.filter((row) => row.permission !== undefined);
const ifrsFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/"));
const nciFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/nci/"));

console.log(`ROUTE_PERMISSIONS rows with permission: ${withPermission.length} (expect 1963)`);
console.log(`the ifrs family route rows: ${ifrsFamily.length}`);
console.log(`the nci family route rows: ${nciFamily.length} (expect 6)`);
console.log(`SESSION_ROUTES rows: ${SESSION_ROUTES.length} (UNCHANGED)`);
console.log(`PUBLIC_ROUTES rows: ${PUBLIC_ROUTES.length} (UNCHANGED)`);
process.exit(withPermission.length === 1963 && nciFamily.length === 6 ? 0 : 1);
