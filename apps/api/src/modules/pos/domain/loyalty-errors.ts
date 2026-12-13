/**
 * PHASE-061 (W-194 — T-02) · the loyalty core's typed error family (the
 * W-186 same-increment law: every typed refusal registers in the error
 * filter at the SAME wave — never the 422 silent fall-through class).
 */

export class LoyaltyProgramInvalidError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoyaltyProgramInvalidError";
  }
}

export class LoyaltyProgramNotFoundError extends Error {
  constructor(id: string) {
    super(`loyalty program ${id} does not exist in this tenant`);
    this.name = "LoyaltyProgramNotFoundError";
  }
}

export class LoyaltyAccountExistsError extends Error {
  constructor(programId: string, partnerId: string) {
    super(`an ACTIVE loyalty account already exists for partner ${partnerId} on program ${programId}`);
    this.name = "LoyaltyAccountExistsError";
  }
}

export class LoyaltyAccountNotFoundError extends Error {
  constructor(id: string) {
    super(`loyalty account ${id} does not exist in this tenant`);
    this.name = "LoyaltyAccountNotFoundError";
  }
}

export class LoyaltyAccountSuspendedError extends Error {
  constructor(id: string) {
    super(`loyalty account ${id} is SUSPENDED — earn and redeem are refused until reactivated`);
    this.name = "LoyaltyAccountSuspendedError";
  }
}

export class LoyaltyRedeemInsufficientError extends Error {
  constructor(available: number, requested: number) {
    super(
      `loyalty redemption of ${requested} points exceeds the outstanding balance of ${available} points — G-77's floor, never a negative balance`,
    );
    this.name = "LoyaltyRedeemInsufficientError";
  }
}

export class LoyaltyEarnInvalidError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LoyaltyEarnInvalidError";
  }
}
