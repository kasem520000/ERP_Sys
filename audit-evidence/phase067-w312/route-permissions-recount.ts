/** PHASE-067 (W-312 — T-11): the ROUTE_PERMISSIONS live recount (the
 * W-311 gate [10] shape, re-bound to this wave's band: 1,973 UNCHANGED —
 * the FIVE ownership disclosure contracts add ZERO routes (they render
 * through the standing reporting run seam, all on the 0253-seeded
 * ifrs.disclosures.read key — NO new key, NO new route); the ifrs family
 * 151 UNCHANGED; PUBLIC/SESSION UNCHANGED). */
import {
  ROUTE_PERMISSIONS,
  SESSION_ROUTES,
  PUBLIC_ROUTES,
} from "../../apps/api/src/infra/auth/route-permissions";

const withPermission = ROUTE_PERMISSIONS.filter((row) => row.permission !== undefined);
const ifrsFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/"));
const xbrlFamily = withPermission.filter((row) => row.path.startsWith("/api/v1/ifrs/xbrl/"));

console.log(`ROUTE_PERMISSIONS rows with permission: ${withPermission.length} (expect 1973 UNCHANGED — zero routes this wave)`);
console.log(`the ifrs family route rows: ${ifrsFamily.length} (expect 151 UNCHANGED)`);
console.log(`the xbrl family route rows: ${xbrlFamily.length} (expect 10 UNCHANGED — the W-311 ten)`);
console.log(`SESSION_ROUTES rows: ${SESSION_ROUTES.length} (UNCHANGED)`);
console.log(`PUBLIC_ROUTES rows: ${PUBLIC_ROUTES.length} (UNCHANGED)`);
process.exit(
  withPermission.length === 1973 && ifrsFamily.length === 151 && xbrlFamily.length === 10
    ? 0
    : 1,
);
