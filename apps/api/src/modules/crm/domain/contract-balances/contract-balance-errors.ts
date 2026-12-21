import { DomainError } from "@erp/domain-core";

/**
 * PHASE-068 (W-328 — T-10, CR-44): the IFRS-15 contract-balance
 * derivation's typed error taxonomy (the posting-errors + the
 * subscription-errors conventions: the codes are STABLE CONTRACTS,
 * ERROR_MODEL §4 — code is the enum, message bilingual display-only,
 * details machine-readable). The 048 progress-certificate mismatch
 * surfaces the W-322 hook's own typed error (consumed, never
 * re-implemented — the D-15 interface contract); this file owns only the
 * W-328-specific refusals.
 */

/** The authoring floors: a malformed derivation payload (422). */
export class ContractBalanceInputInvalidError extends DomainError {
  constructor(detail: string, details?: Readonly<Record<string, unknown>>) {
    super(
      "CONTRACT_BALANCE_INPUT_INVALID",
      `The contract-balance derivation input is invalid: ${detail} / إدخال احتساب أصول والتزامات العقود غير صالح`,
      details ?? { detail },
    );
  }
}

/** The honest not-found (A7 parity — unknown and foreign contract ids
 * render identically under RLS; 404). */
export class ContractBalanceNotFoundError extends DomainError {
  constructor(contractId: string) {
    super(
      "CONTRACT_BALANCE_NOT_FOUND",
      `No contract-balance stamp exists for contract ${contractId} in this tenant (unknown and foreign ids are indistinguishable) / لا يوجد احتساب لأصول والتزامات هذا العقد`,
      { contractId },
    );
  }
}

/** The append-only stamp's code-sequence race (the register's own
 * uq (tenant, code) floor — a concurrent derivation run minted the same
 * ordinal first; the run refuses typed, zero residue, the retry
 * re-anchors the sequence base — never a silently dropped stamp). */
export class ContractBalanceCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "CONTRACT_BALANCE_CODE_CONFLICT",
      `A contract-balance stamp with code ${code} already exists in this tenant (a concurrent derivation run minted the ordinal first — retry the run; the register is append-only and never drops a stamp silently) / يوجد ختم احتساب بهذا الرمز — أعد التشغيل`,
      { code },
    );
  }
}
