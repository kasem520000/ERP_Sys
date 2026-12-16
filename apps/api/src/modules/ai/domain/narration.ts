/**
 * PHASE-064 (W-261 — T-13, D-08 THE NARRATION LAW): the narration
 * family's pure composition — the report narration (DF-32: NLP summary
 * paragraphs rendered on report results, CLEARLY LABELED «سرد مولَّد»
 * beneath the numbers, which remain the contract output) + the PP-16
 * journal-entry narrative («why this entry exists» composed from the
 * SOURCE DOCUMENTS — the AI-assisted EXTENSION of the 062 PP-08
 * deterministic floor, which stays beneath it, never replaced).
 *
 * THE BINDING LAWS (the phase doc §2 item 4's own letter, restated at
 * every seam):
 *
 * 1. THE NUMBERS ARE THE CONTRACT — a narration never edits, rounds,
 *    re-computes, or augments a single figure; the excerpt feeds the
 *    model the report's OWN rendered values verbatim (the totals +
 *    the bounded top rows), and the returned paragraph renders
 *    BENEATH the numbers with the generated-narration label.
 * 2. THE BOUNDED EXCERPT — never the whole payload: the report id +
 *    the column labels + the totals + at most NARRATION_MAX_ROWS rows
 *    (the first rows in the report's own order), each row compact
 *    (≤ NARRATION_ROW_CELL_MAX characters per cell) — a deterministic
 *    excerpt the caller can reproduce by hand.
 * 3. THE GROUND-TRUTH SOURCE FACTS (PP-16): the entry's own source
 *    document's fields, fetched read-only per the supported closed
 *    source-type set — every fact a column's own value; an
 *    unsupported source type is the typed refusal (never a guessed
 *    narrative), and the deterministic PP-08 floor stays beneath.
 * 4. THE LABEL — bilingual by construction: «سرد مولَّد / Generated
 *    narration»; the AR form the phase doc's own letter.
 */
import type { ChatMessage } from "./model-adapter";

/** The bilingual generated-narration label (the phase doc §2 item 4's
 * own letter — the label itself is bilingual by law). */
export const NARRATION_LABEL_AR = "سرد مولَّد";
export const NARRATION_LABEL_EN = "Generated narration";

/** The bounded excerpt's row ceiling (the report's own first rows —
 * never the whole payload). */
export const NARRATION_MAX_ROWS = 12;

/** The bounded excerpt's per-cell character ceiling (a long cell is
 * truncated with an ellipsis — the numbers stay verbatim, only prose
 * cells can ever truncate). */
export const NARRATION_ROW_CELL_MAX = 60;

// ---------------------------------------------------------------------------
// THE REPORT NARRATION (DF-32) — the prompt pair over the bounded excerpt.
// ---------------------------------------------------------------------------

/** One stored report row's own members (the REPORT_CONTRACT §2 ReportRow
 * shape — the values keyed by the column id). */
export interface NarrationReportRow {
  readonly key: string;
  readonly values: Readonly<Record<string, string | number | null>>;
}

/** One stored report total's own members (the ReportTotal shape). */
export interface NarrationReportTotal {
  readonly id: string;
  readonly label: string;
  readonly amount: string;
}

/** The system prompt (Arabic-first; the EN mirror): the model narrates
 * ONLY from the excerpt's own figures — never invents a number, never
 * gives advice; the numbers remain the contract output. */
export function reportNarrationSystemPrompt(locale: "ar" | "en"): string {
  if (locale === "ar") {
    return [
      "أنا مُسرد التقارير المحاسبية. مهمتي صياغة فقرة عربية موجزة تشرح ما تحرك وما يبرز في نتيجة التقرير المعطاة لي.",
      "القواعد الملزمة:",
      "١) لا أخترع رقماً ولا أعيد حساب أي قيمة — أذكر الأرقام كما وردت حرفياً فقط، أو لا أذكرها إطلاقاً.",
      "٢) لا أقدّم نصيحة مالية أو توصية أو حكماً — وصف موجز للوقائع فقط.",
      "٣) أذكر أن هذا سردٌ نصي إن اخترت الإشارة إليه، والأرقام هي المرجع النهائي.",
      "٤) فقرة واحدة مختصرة (٣ إلى ٥ أسطر) بالعربية الفصحى.",
    ].join(" ");
  }
  return [
    "I am the accounting-report narrator. My task is one concise paragraph explaining what moved and what stands out in the given report result.",
    "The binding rules:",
    "1) I never invent a number nor recompute any value — I quote figures exactly as given, or do not quote them at all.",
    "2) I never give financial advice, recommendations, or judgments — a brief factual description only.",
    "3) The numbers remain the authoritative contract output; this prose is a narration beneath them.",
    "4) One concise paragraph (3 to 5 lines).",
  ].join(" ");
}

/** The bounded user prompt (the report's own values, compact): the
 * caller feeds the STORED result envelope (the export source of truth
 * — you narrate what you saw). Pure + deterministic. */
export function reportNarrationUserPrompt(input: {
  readonly reportKey: string;
  readonly columns: readonly { readonly id: string; readonly label: string }[];
  readonly rows: readonly NarrationReportRow[];
  readonly totals: readonly NarrationReportTotal[];
}): string {
  const lines: string[] = [];
  lines.push(`التقرير: ${input.reportKey}`);
  lines.push(
    `الأعمدة: ${input.columns
      .map((column) => `${column.id}(${column.label})`)
      .join(" · ")}`,
  );
  lines.push(
    `عدد الصفوف الكلي: ${input.rows.length} (المعروض أدناه: أول ${Math.min(input.rows.length, NARRATION_MAX_ROWS)})`,
  );
  const bounded = input.rows.slice(0, NARRATION_MAX_ROWS);
  for (const row of bounded) {
    const cells = input.columns.map((column) => cellText(row.values[column.id]));
    lines.push(`- ${cells.join(" | ")}`);
  }
  if (input.totals.length > 0) {
    const totalsText = input.totals
      .map((total) => `${total.label}=${total.amount}`)
      .join(" · ");
    lines.push(`الإجماليات: ${totalsText}`);
  }
  lines.push("اكتب الفقرة السردية الآن وفقاً للقواعد.");
  return lines.join("\n");
}

/** One cell's bounded text (a compact string for the excerpt — the
 * numbers verbatim, prose cells truncated at the ceiling). */
function cellText(value: unknown): string {
  if (value === null || value === undefined) {
    return "—";
  }
  const text = String(value);
  return text.length <= NARRATION_ROW_CELL_MAX
    ? text
    : `${text.slice(0, NARRATION_ROW_CELL_MAX - 1)}…`;
}

// ---------------------------------------------------------------------------
// THE PP-16 ENTRY NARRATION — «why this entry exists» from the source
// documents (the 062 PP-08 deterministic floor stays beneath).
// ---------------------------------------------------------------------------

/** The closed supported source-type set (the core financial documents
 * the ledger entries ride; anything else is the typed refusal — never
 * a guessed narrative). */
export const NARRATION_SOURCE_TYPES = [
  "sales_invoice",
  "supplier_invoice",
  "receipt",
  "payment",
  "cash_transfer",
  "journal_entry",
] as const;

export type NarrationSourceType = (typeof NARRATION_SOURCE_TYPES)[number];

/** True when the entry's source type is narratable (the closed set). */
export function isNarratableSourceType(sourceType: string): sourceType is NarrationSourceType {
  return (NARRATION_SOURCE_TYPES as readonly string[]).includes(sourceType);
}

/** The system prompt for the entry narrative (PP-16): compose «why
 * this entry exists» from the SOURCE DOCUMENTS' own facts — the
 * ground truth stays the documents; the paragraph is the explanation,
 * never a new fact. */
export function entryNarrationSystemPrompt(locale: "ar" | "en"): string {
  if (locale === "ar") {
    return [
      "أنا مُسرد القيود المحاسبية. مهمتي شرح «لماذا وُجد هذا القيد» بفقرة عربية واحدة مختصرة، انطلاقاً من حقائق المستند المصدر المعطاة لي.",
      "القواعد الملزمة:",
      "١) لا أخترع حقاً ولا رقماً — كل ما أذكره يجب أن يكون موجوداً حرفياً في الحقائق المعطاة (المستند المصدر أو بنود القيد).",
      "٢) أشرح المنطق المحاسبي الظاهر من الحقائق نفسها (بيع، شراء، تحصيل، سداد، تحويل نقدي، قيد يدوي) دون تأويل خارجها.",
      "٣) لا أقدّم نصيحة أو حكماً على صحة القيد — شرح وجوده فقط.",
      "٤) فقرة واحدة مختصرة (٣ إلى ٥ أسطر) بالعربية الفصحى.",
    ].join(" ");
  }
  return [
    "I am the journal-entry narrator. My task is explaining 'why this entry exists' in one concise paragraph, grounded in the given source-document facts.",
    "The binding rules:",
    "1) I never invent a fact or a number — everything I mention must appear verbatim in the given facts (the source document or the entry's lines).",
    "2) I explain only the accounting logic evident from the facts themselves (a sale, a purchase, a receipt, a payment, a cash transfer, a manual entry) with no interpretation beyond them.",
    "3) I never advise or judge the entry's correctness — I explain why it exists.",
    "4) One concise paragraph (3 to 5 lines).",
  ].join(" ");
}

/** One source document's own facts (the read arms' shape — every
 * member a column's own value, never a computed gloss). */
export interface NarrationSourceFacts {
  readonly sourceType: NarrationSourceType;
  /** The doc's own bilingual descriptor line (e.g. "فاتورة مبيعات SI-0001"). */
  readonly docLine: string;
  /** The doc's own facts as bounded key–value lines (the prompt's body). */
  readonly factLines: readonly string[];
}

/** The bounded PP-16 user prompt: the entry's own fields + its lines +
 * the source document's own facts — the ground-truth block the model
 * narrates from. Pure + deterministic. */
export function entryNarrationUserPrompt(input: {
  readonly entryNo: string | null;
  readonly entryDate: string;
  readonly currencyCode: string;
  readonly description: string | null;
  readonly lines: readonly {
    readonly accountCode: string;
    readonly direction: string;
    readonly amount: string;
    readonly memo: string | null;
  }[];
  readonly source: NarrationSourceFacts | null;
}): string {
  const lines: string[] = [];
  lines.push("القيد المحاسبي:");
  lines.push(
    `- الرقم: ${input.entryNo ?? "—"} · التاريخ: ${input.entryDate} · العملة: ${input.currencyCode}`,
  );
  if (input.description !== null && input.description !== "") {
    lines.push(`- الوصف: ${input.description}`);
  }
  lines.push("- البنود:");
  for (const line of input.lines.slice(0, NARRATION_MAX_ROWS)) {
    const memo = line.memo === null || line.memo === "" ? "" : ` — ${line.memo}`;
    lines.push(
      `  ${line.accountCode} ${line.direction === "DEBIT" ? "مدين" : "دائن"} ${line.amount}${memo}`,
    );
  }
  if (input.source !== null) {
    lines.push("المستند المصدر (الحقيقة المرجعية):");
    lines.push(`- ${input.source.docLine}`);
    for (const fact of input.source.factLines) {
      lines.push(`  ${fact}`);
    }
  } else {
    lines.push("المستند المصدر: لا يوجد مستند مصدر مدعوم لهذا القيد.");
  }
  lines.push("اشرح الآن «لماذا وُجد هذا القيد» وفقاً للقواعد.");
  return lines.join("\n");
}

/** The composed messages pair for a narration call (the service's
 * single adapter input — system + user, never a tool loop). */
export function narrationMessages(
  systemPrompt: string,
  userPrompt: string,
): readonly ChatMessage[] {
  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
}
