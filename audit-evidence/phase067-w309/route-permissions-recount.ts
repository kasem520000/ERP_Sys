/** PHASE-067 (W-309 — T-08): the ROUTE_PERMISSIONS live recount (the
 * W-308 gate [10] shape, re-bound to this wave's band: 1,949 → 1,957 —
 * the hyperinflation family's eight routes on ifrs.hyperinflation.manage
 * + the family flag ifrs.ownership; PUBLIC/SESSION UNCHANGED). */
import {
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
  PUBLIC_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

const withPermission = ROUTE_PERMISSIONS.filter((row) => row.permission !== undefined);
const ifrsFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/"));
const hyperinflationFamily = withPermission.filter((row) =>
  row.path.startsWith("/api/v1/ifrs/hyperinflation/"),
);

console.log(`ROUTE_PERMISSIONS rows with permission: ${withPermission.length} (expect 1957)`);
console.log(`the ifrs family route rows: ${ifrsFamily.length}`);
console.log(
  `the hyperinflation family route rows: ${hyperinflationFamily.length} (expect 8)`,
);
console.log(`SESSION_ROUTES rows: ${SESSION_ROUTES.length} (UNCHANGED)`);
console.log(`PUBLIC_ROUTES rows: ${PUBLIC_ROUTES.length} (UNCHANGED)`);
process.exit(withPermission.length === 1957 && hyperinflationFamily.length === 8 ? 0 : 1);
