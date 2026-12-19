import { z } from "zod";

import { Decimal } from "@erp/domain-core";

import type { AssertionResult } from "../../application/contract";
import {
  ISO_DATE,
  LOCALE,
  assertDecl,
  bilingual,
  col,
  defineReport,
  moneyCol,
  source,
} from "../kit";
import { reportingServices } from "../services";

/**
 * PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) ·
 * `ifrs.provision-movements` — the IAS 37 provision movement
 * schedule: the tenant-wide provision_movements walk (the append-only
 * fact ledger's own rows with the provisions register's own briefs +
 * the engine's journal entry nos, moved_at in-window) BESIDE the ECL
 * charge/release lines — the EclService.movementSchedule feed VERBATIM
 * (one line per COMPLETED run with the engine's own journal entry no
 * + the run's total allowance) — the phase doc §2.10's own linkage: the
 * ECL movement is DISCLOSED in the provisions family's schedule,
 * never a second provisions ledger, never a re-post.
 *
 * THE KIND↔SIGN LAW (0249 §4's own CHECK): ADDITION positive; USE +
 * RELEASE negative; REVERSAL the negation of the reversed row (sign
 * free) — re-proven over the rendered rows at render time.
 *
 * THE WALK-TIE LAW: the ECL lines' Decimal fold (Σ charges − Σ
 * releases) equals the LAST line's totalAllowance — every run's own
 * standing-after-run figure, the walk's own consistency.
 *
 * Permission `ifrs.disclosures.read` (the 0253-seeded key, matrix
 * §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new key).
 */

const PROVISION_MOVEMENT_SIGN_LAW = assertDecl(
  "ifrs.provision-movement-sign-law",
  "Every rendered provision movement obeys the 0249 kind↔sign CHECK (ADDITION positive; USE + RELEASE negative; REVERSAL sign-free — the negation of its reversed row) — the register's own law re-proven over the read",
  "حركة مخصص تخالف قانون النوع والعلامة (0249) — التصدير محجوب",
  "A provision movement violating the kind↔sign law — export blocked",
);

function provisionMovementSignResult(
  rows: readonly { readonly kind: string; readonly amount: string }[],
): AssertionResult {
  const offenders: string[] = [];
  for (const row of rows) {
    const amount = new Decimal(row.amount);
    if (
      (row.kind === "ADDITION" && !amount.isPositive()) ||
      ((row.kind === "USE" || row.kind === "RELEASE") && !amount.isNegative())
    ) {
      offenders.push(`${row.kind}:${row.amount}`);
    }
  }
  const ok = offenders.length === 0;
  return {
    id: "ifrs.provision-movement-sign-law",
    status: ok ? "PASS" : "FAIL",
    detail: ok
      ? undefined
      : bilingual(
          `حركات تخالف قانون النوع والعلامة: ${offenders.join("، ")}`,
          `Movements violating the kind↔sign law: ${offenders.join(", ")}`,
        ),
  };
}

const ECL_MOVEMENT_WALK_TIE = assertDecl(
  "ifrs.ecl-movement-walk-tie",
  "The ECL movement lines' Decimal fold (Σ charges − Σ releases) equals the LAST line's totalAllowance — every run's own standing-after-run figure, the append-only walk's own consistency",
  "طية خطوط خسائر الائتمان لا تطابق المخصص القائم بعد آخر تشغيلة — التصدير محجوب",
  "The ECL lines' fold does not tie to the standing allowance after the last run — export blocked",
);

function eclMovementWalkTieResult(
  lines: readonly {
    readonly kind: "ECL_CHARGE" | "ECL_RELEASE";
    readonly amount: string;
    readonly totalAllowance: string;
  }[],
): AssertionResult {
  if (lines.length === 0) {
    // The honest empty walk ties at 0 = 0.
    return {
      id: "ifrs.ecl-movement-walk-tie",
      status: "PASS",
      compared: { left: "0.0000", right: "0.0000" },
    };
  }
  const fold = lines
    .reduce(
      (sum, line) =>
        sum.plus(new Decimal(line.amount).times(line.kind === "ECL_CHARGE" ? 1 : -1)),
      new Decimal(0),
    )
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
  const lastStanding = lines[lines.length - 1]!;
  const right = new Decimal(lastStanding.totalAllowance)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
  const ok = fold === right;
  return {
    id: "ifrs.ecl-movement-walk-tie",
    status: ok ? "PASS" : "FAIL",
    compared: { left: fold, right },
    detail: ok
      ? undefined
      : bilingual(
          `طية الخطوط (${fold}) لا تطابق المخصص القائم بعد آخر تشغيلة (${right})`,
          `The lines' fold (${fold}) does not tie to the standing allowance after the last run (${right})`,
        ),
  };
}

export const ifrsProvisionMovementsContract = defineReport({
  id: "ifrs.provision-movements",
  version: 1,
  title: bilingual(
    "حركات المخصصات (مع خطوط خسائر الائتمان المتوقعة)",
    "Provision Movements (with the ECL lines)",
  ),
  category: "ifrs",
  description: bilingual(
    "جدول حركات المخصصات لمعيار IAS 37 خلال الفترة: مسير سجل الحركات الملحق فقط لكل مخصص (إضافة واستخدام وتحرير وتراجع بالعلامة الموافقة للنوع، مع رقم القيد المحاسبي للمحرك نفسه) إلى جانب خطوط تكلفة/تحرير خسائر الائتمان المتوقعة — تغذية EclService.movementSchedule نفسها، سطر لكل تشغيلة مكتملة برقم قيدها ومخصصها القائم — ربط الفقرة 2.10: الحركة مفصح عنها في جدول عائلة المخصصات، لا سجل مخصصات ثانياً ولا إعادة ترحيل",
    "The IAS 37 provision movement schedule over the period: the append-only movement ledger's own walk per provision (addition/use/release/reversal with the kind↔sign law, the engine's own journal entry no riding) BESIDE the expected-credit-loss charge/release lines — the EclService.movementSchedule feed itself, one line per COMPLETED run with its journal entry no + its standing allowance — the §2.10 linkage: the movement disclosed in the provisions family's schedule, never a second provisions ledger, never a re-post",
  ),
  parameters: z
    .object({
      dateFrom: ISO_DATE,
      dateTo: ISO_DATE,
      locale: LOCALE,
    })
    .refine((params) => params.dateTo >= params.dateFrom, {
      message: "dateTo must be on or after dateFrom (the inclusive period law)",
    }),
  requiredPermission: "ifrs.disclosures.read",
  dataSources: [
    source(
      "ifrs_provisions",
      "IfrsDisclosureQueriesService.provisionMovementSchedule (the tenant-wide provision_movements walk — the append-only fact ledger's own rows with the provisions register's briefs + the engine's journal entry nos, moved_at in-window — BESIDE EclService.movementSchedule, the W-294 feed the §2.10 letter discloses in the provisions family's schedule; never a second provisions ledger)",
      ["provisions", "provision_movements", "ecl_runs", "journal_entries"],
      "مسير سجل حركات المخصصات مع خطوط خسائر الائتمان المتوقعة بجانبه",
      "The provision movement ledger walk with the ECL charge/release lines beside it",
    ),
  ],
  scopeRules: { asOf: "forbidden" },
  currencyPresentation: "base",
  aggregation: {
    groupBy: ["provisionCode"],
    measures: [{ id: "amount", kind: "sum", source: "provision_movements.amount" }],
    sorting: [{ by: "movedAt", dir: "asc" }],
    zeroSuppression: "rows",
  },
  totals: { rowTotals: false, grandTotals: "sum", subTotalsByGroup: false },
  freshness: { semantics: "current", cacheTtlSeconds: 0, invalidationEvents: [] },
  assertions: [PROVISION_MOVEMENT_SIGN_LAW, ECL_MOVEMENT_WALK_TIE],
  run: async (_ctx, params) => {
    const { ifrsDisclosureQueries } = reportingServices();
    const read = await ifrsDisclosureQueries.provisionMovementSchedule({
      dateFrom: params.dateFrom!,
      dateTo: params.dateTo!,
    });

    const provisionGroups = [
      ...new Set(read.movements.map((row) => row.provisionCode ?? "unknown")),
    ];

    // The Decimal folds — JS floats never touch a money fold (the
    // W-185 scale-honesty law).
    const movementFold = read.movements
      .reduce((sum, row) => sum.plus(new Decimal(row.amount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const eclChargeFold = read.eclLines
      .filter((line) => line.kind === "ECL_CHARGE")
      .reduce((sum, line) => sum.plus(new Decimal(line.amount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const eclReleaseFold = read.eclLines
      .filter((line) => line.kind === "ECL_RELEASE")
      .reduce((sum, line) => sum.plus(new Decimal(line.amount)), new Decimal(0))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    const eclStanding = new Decimal(eclChargeFold).minus(new Decimal(eclReleaseFold))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);

    return {
      columns: [
        col("provisionCode", "رمز المخصص", "Provision code"),
        col("provisionType", "نوع المخصص", "Provision type"),
        col("kind", "نوع الحركة", "Movement kind"),
        moneyCol("amount", "المبلغ (بالعلامة)", "Amount (signed)"),
        col("journalEntryNo", "رقم القيد", "Journal entry no"),
        col("movedAt", "تاريخ الحركة", "Moved at", "date"),
        col("note", "البيان", "Note"),
      ],
      groups: [
        ...provisionGroups.map((code) => ({
          key: code,
          label: bilingual(code, code),
        })),
        {
          key: "ecl",
          label: bilingual(
            "خطوط خسائر الائتمان المتوقعة (تشغيلات IFRS 9 المكتملة)",
            "The ECL lines (the COMPLETED IFRS 9 runs)",
          ),
        },
      ],
      rows: [
        ...read.movements.map((row) => ({
          key: row.id,
          groupKey: row.provisionCode ?? "unknown",
          values: {
            provisionCode: row.provisionCode,
            provisionType: row.provisionType,
            kind: row.kind,
            amount: row.amount,
            journalEntryNo: row.journalEntryNo,
            movedAt: row.movedAt.slice(0, 10),
            note: row.note,
          },
        })),
        ...read.eclLines.map((line) => ({
          key: `ecl:${line.runId}`,
          groupKey: "ecl",
          values: {
            provisionCode: line.runCode,
            provisionType: "ecl_allowance",
            kind: line.kind,
            amount: line.kind === "ECL_CHARGE" ? line.amount : `-${line.amount}`,
            journalEntryNo: line.journalEntryNo,
            movedAt: line.asOf,
            note:
              line.kind === "ECL_CHARGE"
                ? `ECL charge — standing ${line.totalAllowance}`
                : `ECL release — standing ${line.totalAllowance}`,
          },
        })),
      ],
      totals: [
        {
          id: "provision-movements-count",
          label: bilingual("عدد حركات المخصصات", "Provision movements rendered"),
          amount: String(read.movements.length),
          kind: "sum",
        },
        {
          id: "provision-movement-fold",
          label: bilingual("طية رصيد المخصصات (الجبر القائم)", "The provision balance fold (the standing algebra)"),
          amount: movementFold,
          kind: "sum",
        },
        {
          id: "ecl-charge-total",
          label: bilingual("مجموع تكاليف خسائر الائتمان المتوقعة", "ECL charges grand total"),
          amount: eclChargeFold,
          kind: "sum",
        },
        {
          id: "ecl-release-total",
          label: bilingual("مجموع تحريرات خسائر الائتمان المتوقعة", "ECL releases grand total"),
          amount: eclReleaseFold,
          kind: "sum",
        },
        {
          id: "ecl-standing-allowance",
          label: bilingual("المخصص القائم لخسائر الائتمان المتوقعة", "The standing ECL allowance"),
          amount: eclStanding,
          kind: "sum",
        },
      ],
      assertionResults: [
        provisionMovementSignResult(read.movements),
        eclMovementWalkTieResult(read.eclLines),
      ],
      notes: [
        bilingual(
          "خطوط خسائر الائتمان المتوقعة هي تغذية EclService.movementSchedule نفسها — سطر لكل تشغيلة مكتملة، بمبلغ موجب للتكلفة وسالب للتحرير، ومخصصها القائم بعد التشغيلة في البيان؛ لا سجل مخصصات ثانياً ولا إعادة ترحيل (ربط الفقرة 2.10)",
          "The ECL lines are the EclService.movementSchedule feed itself — one line per COMPLETED run, the charge positive + the release negative, the standing allowance after the run in the note; never a second provisions ledger, never a re-post (the §2.10 linkage)",
        ),
        bilingual(
          "مسير السجلات الخام يُعرض بحد ٥٠٠ صف لكل سجل (قانون السجل المحدود) — الطيات طيات الصفوف المعروضة",
          "The raw register walks render at the disclosed 500-row cap per register (the bounded register law) — the folds are the rendered rows' own",
        ),
      ],
    };
  },
});
