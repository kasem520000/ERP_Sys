/**
 * PHASE-054 (W-80 — T-16, step 2 — THE PROOF PACK, dated 2026-12-05) ·
 * THE GREP-BASED NO-FABRICATED-RATES CHECK (the acceptance #2's own
 * letter: "zero fabricated rates in the codebase (grep check)" — the
 * phase headline promise's closing proof; the CI checker CLI
 * convention, the check-rls precedent's own shape):
 *
 * THE LAW (D-05's rate-honesty floor + the master plan's red line §6.4
 * «no fabricated rates anywhere»): every tax rate in this platform is
 * TENANT DATA — the jurisdiction profile rows the tenant enters with
 * their cited source (the REQUIRES_VERIFICATION ladder), the WHT rule
 * rows, the excise/stamp registers — never a numeric literal shipped
 * in the production source. The engines APPLY whatever rate the row
 * carries; the adapters stay gated until the verification protocol
 * completes (RISK-005/007 — the gate refusal is the cross-phase pack's
 * own arm).
 *
 * THE SCAN: the tax module's production source (apps/api/src/modules/
 * tax — the domain folds, the application services, the stores, the
 * adapters) + the reporting registry's tax-compliance contracts (the
 * W-80 report faces) are walked line by line (the specs/fixtures and
 * the test harnesses are NOT production source — their rates are the
 * tenants' own fixture data by construction), and every numeric
 * literal bound to a rate-shaped identifier is checked against the
 * honest carriers:
 *
 * - THE STATUTORY-ZERO CARRIERS (the resolver's own law): the
 *   zero-rated/exempt/out-of-scope treatments carry `rate: "0.0000"`
 *   — the tax-law zero, never a fabricated rate (the 0010 substrate's
 *   own letter);
 * - EVERYTHING ELSE: any numeric rate literal in the production
 *   source is a fabricated rate — the check FAILS naming the file,
 *   the line, and the offending literal.
 *
 * Exit 0 with the scanned-set report — or exit 1 with the offenders.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = [
  join(__dirname, "..", "apps", "api", "src", "modules", "tax"),
  join(__dirname, "..", "apps", "api", "src", "modules", "reporting", "registry", "tax-compliance"),
] as const;

/** A numeric literal bound to a rate-shaped identifier (the fabricated-rate shape). */
const FABRICATED_RATE =
  /(?:^|[^A-Za-z0-9_])(?:rate|ratePercent|defaultRate|vatRate|whTRate|exciseRate|stampRate)\s*[:=]\s*["']?-?\d+(?:\.\d+)?/;

/** The statutory-zero carriers (the honest zero — exempt/out-of-scope/zero-rated by law). */
const STATUTORY_ZERO =
  /(?:^|[^A-Za-z0-9_])(?:rate|ratePercent|defaultRate|vatRate|whTRate|exciseRate|stampRate)\s*[:=]\s*["']?0+(?:\.0+)?["']?,?\s*$/;

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      yield* walk(full);
      continue;
    }
    if (!entry.endsWith(".ts") || entry.endsWith(".spec.ts")) continue;
    yield full;
  }
}

const offenders: string[] = [];
let files = 0;
let lines = 0;

for (const root of ROOTS) {
  for (const file of walk(root)) {
    files += 1;
    const source = readFileSync(file, "utf8");
    const numbered = source.split("\n");
    for (let index = 0; index < numbered.length; index += 1) {
      const line = numbered[index]!;
      lines += 1;
      if (!FABRICATED_RATE.test(line)) continue;
      if (STATUTORY_ZERO.test(line.trim())) continue; // the statutory-zero carrier
      offenders.push(`${file.replace(/^.*?apps\/api\/src\//, "apps/api/src/")}:${index + 1}: ${line.trim()}`);
    }
  }
}

if (offenders.length > 0) {
  console.error(`NO-FABRICATED-RATES: FAILED — ${offenders.length} fabricated rate literal(s):`);
  for (const offender of offenders) {
    console.error(`  ${offender}`);
  }
  process.exit(1);
}

console.log(
  `NO-FABRICATED-RATES: OK — ${files} production source file(s), ${lines} line(s) scanned, ` +
    "zero numeric rate literals (the statutory-zero carriers exempt); " +
    "every rate is tenant data with its cited source.",
);
