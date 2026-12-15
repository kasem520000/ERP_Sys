/**
 * PHASE-063 (W-244 — T-14, dated 2026-12-15): THE SEASON-STATUS LEAF —
 * the season pack's lifecycle vocabulary, extracted from season-packs.ts
 * as THE EXTRACTION PRECEDENT (the W-157/PHASE-060 class). The W-236
 * wave typed SeasonPackStateError's payload with SeasonStatus, welding
 * the edge localization-errors → season-packs; with season-packs →
 * umm-alqura (the derivation) and umm-alqura → localization-errors (the
 * range refusals) that closed a §2.1 CYCLE the depcruise gate caught
 * at this wave's full local gates (tsPreCompilationDeps: true — a
 * type-only edge counts). THE EXTRACTION LAW (DEPENDENCY_RULES.md §2.1):
 * a cyclic need moves the shared responsibility DOWN — the vocabulary
 * both sides need becomes its own leaf, importing nothing first-party.
 *
 * THE SINGLE-SOURCE LAW: this file is the ONE definition of the frozen
 * lifecycle union — NEVER duplicate the literal. season-packs.ts
 * re-exports from here (its own API surface unchanged — every importer
 * keeps working), and localization-errors.ts imports from here (the
 * cyclic edge dies). The transitions machine itself (SEASON_TRANSITIONS)
 * stays in season-packs.ts — it belongs to the register's domain law,
 * not to the vocabulary leaf.
 */

/** The pack lifecycle (the 0229 CHECK re-expressed — the single source
 * of the frozen draft → active → archived machine's vocabulary). */
export const SEASON_STATUSES = ["draft", "active", "archived"] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];
