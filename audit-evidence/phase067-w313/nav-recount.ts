/** PHASE-067 (W-313 — T-12): the NAV registry live recount (the W-297
 * gate [7] shape, re-bound to this wave's band: NAV_ITEMS 219 → 226 ·
 * NAV_GROUPS 19 → 20 — the TWENTIETH group `ownership` after `ifrs`
 * carrying the D-15 bind's own SEVEN rows, the count bound at this
 * wave's authoring). */
import { NAV_GROUPS, NAV_ITEMS } from "../../packages/contracts/src/navigation";

const ownershipRows = NAV_ITEMS.filter((item) => item.parentGroup === "ownership");
const ids = NAV_GROUPS.map((group) => group.id);

console.log(`NAV_ITEMS: ${NAV_ITEMS.length} (expect 226 — 219 + the SEVEN ownership rows)`);
console.log(`NAV_GROUPS: ${NAV_GROUPS.length} (expect 20 — the TWENTIETH group \`ownership\`)`);
console.log(`the ownership rows: ${ownershipRows.length} (expect 7) → ${ownershipRows.map((row) => row.id).join(" · ")}`);
console.log(`the binding order: ownership after ifrs, before reports → ${ids.indexOf("ifrs")} < ${ids.indexOf("ownership")} < ${ids.indexOf("reports")}`);
process.exit(
  NAV_ITEMS.length === 226 && NAV_GROUPS.length === 20 && ownershipRows.length === 7
      && ids.indexOf("ownership") === ids.indexOf("ifrs") + 1
      && ids.indexOf("reports") === ids.indexOf("ownership") + 1
    ? 0
    : 1,
);
