/**
 * PHASE-061 (W-196 — T-04) · the gift-card core's typed error family (the
 * W-186 same-increment law: every typed refusal registers in the error
 * filter at the SAME wave — never the 422 silent fall-through class).
 */

export class GiftCardInvalidError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GiftCardInvalidError";
  }
}

export class GiftCardNotFoundError extends Error {
  constructor(id: string) {
    super(`gift card ${id} does not exist in this tenant`);
    this.name = "GiftCardNotFoundError";
  }
}

export class GiftCardCodeExistsError extends Error {
  constructor(code: string) {
    super(`gift card code ${code} already exists in this tenant`);
    this.name = "GiftCardCodeExistsError";
  }
}

export class GiftCardNotActiveError extends Error {
  constructor(code: string, status: string) {
    super(`gift card ${code} is ${status} — only ACTIVE cards transact`);
    this.name = "GiftCardNotActiveError";
  }
}

export class GiftCardVoidFloorError extends Error {
  constructor(id: string, balance: string) {
    super(
      `gift card ${id} carries a ${balance} balance — only zero-balance cards can be voided (the INV-044 evidence floor)`,
    );
    this.name = "GiftCardVoidFloorError";
  }
}

/** INV-044's ONLINE FLOOR — the typed refusal that keeps the balance
 * non-negative at the service boundary (the DB CHECK stands behind it as
 * the floor of last resort). */
export class GiftCardInsufficientBalanceError extends Error {
  constructor(available: string, requested: string) {
    super(
      `gift-card redemption of ${requested} exceeds the remaining balance of ${available} — INV-044's floor, never a negative balance`,
    );
    this.name = "GiftCardInsufficientBalanceError";
  }
}
