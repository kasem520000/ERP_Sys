# DR-053-02 — The dual-book book-tag shape (IFRS the default — the NULL tag IS the IFRS pillar)

> **Status:** APPROVED BY THE OWNER'S DATED RULING (د) 2026-11-30 (recorded at
> the PHASE-053 master plan's §1a; the structural shape lands with the 0141
> slot at W-58) · **Domain:** product/accounting · **Phase:**
> [PHASE-053](../../implementation/phases/PHASE-053.md)

## Context

The v3.2/CR-50 scope growth added the dual-book layer (R-02): a tenant
keeping a ZAKAT book alongside its IFRS books needs the statements to
render per book without a parallel ledger copy — the 048
one-schedule-one-truth law (the planning-snapshot precedent) forbids a
second journal. The plan's D-14 proposed the minimal shape: a book tag on
the reconciling entries themselves, and the §7 open input (د) asked the
owner to rule the default.

## Decision

The owner's explicit, dated ruling (2026-11-30, the PHASE-053 approval
dispatch §1a ruling (د)): «أعتمد الشكل المقترح: IFRS هي القاعدة
الافتراضية (وسم NULL = ركيزة IFRS — لا فعل من المستأجر لرؤية قوائم
IFRS)، وقيود ZAKAT قيود تسوية يكتبها المستأجر فقط (لا إنشاء تلقائي
أبداً)، وتقرير مطابقة الكتب سطح الفروق».

1. **The NULL tag is the IFRS substrate**: every untagged journal line
   IS the IFRS book — no tenant act is ever needed to see the IFRS
   statements (the consolidated default). The tag column is additive
   (`journal_lines.book`, NULL-able) with the 0141 CHECK floor
   (`ck_journal_lines_book_shape`: the tag is NULL or 'ZAKAT' — the
   IFRS pillar carries no tag value at all).
2. **ZAKAT rows are tenant-authored reconciling adjusting journals
   ONLY, never auto-created**: the ZAKAT book is the set of
   tenant-authored reconciling entries (the book-tagged journals a
   qualified user writes); no engine, sweep, or posting surface ever
   creates a ZAKAT row on its own.
3. **The book reconciliation report is the difference-line surface**:
   the books' agreement is read as the per-line differences (the
   W-64 `accounting.segment-pnl`/`accounting.cash-flow-indirect`
   book clause — the statement pickers carry the book clause; absent
   = IFRS).

## Consequences

- One journal, one truth: the IFRS statements read the untagged book;
  the ZAKAT statements read the untagged book + the tenant's ZAKAT
  reconciling rows — the same `journal_lines`, never a copy.
- The book pickers on the statements surfaces carry the two-state
  clause (absent = IFRS; 'ZAKAT' = the base + the tenant's
  reconciling entries) — the W-63 boards' rendering law.
- A tenant with no ZAKAT rows needs no act at all: the IFRS default
  stands (the ruling's own letter).
