/**
 * PHASE-053 (W-63 — T-14) THE VAULT REGISTERS' component tests (the
 * workflow-inbox-board pattern):
 *
 * - THE VAULTS TABLE renders the register's own faces VERBATIM (the
 *   bilingual pair + the custody assignment).
 * - THE CREATE ACT posts the exact body (the absent optionals when
 *   empty).
 * - THE DETAIL renders the multi-currency balances + the
 *   transactions' own ledger VERBATIM.
 * - THE TRANSACTION ACT posts the exact body (the counter GL account
 *   + the rate law: "1" when empty).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  VaultBalanceRow,
  VaultRow,
  VaultTransactionRow,
} from "../../lib/api-types";
import { TreasuryVaultsBoard } from "../treasury-vaults-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.spyOn(window, "confirm").mockRestore();
});

const VAULT: VaultRow = {
  id: "v-1",
  code: "MAIN-SAFE",
  name: "Main safe",
  nameAr: "الخزنة الرئيسية",
  location: "HQ",
  custodianEmployeeId: "77777777-7777-7777-7777-777777777777",
  status: "ACTIVE",
  note: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

const BALANCES: readonly VaultBalanceRow[] = [
  { currencyCode: "SAR", amount: "5000.0000", baseAmount: "5000.0000", movementCount: 8 },
  { currencyCode: "USD", amount: "100.0000", baseAmount: "375.0000", movementCount: 2 },
];

const TRANSACTIONS: readonly VaultTransactionRow[] = [
  {
    id: "tx-1",
    vaultId: "v-1",
    direction: "IN",
    amount: "5000.0000",
    currencyCode: "SAR",
    exchangeRate: "1",
    baseAmount: "5000.0000",
    valueDate: "2026-12-01",
    sourceType: "vault_adjustment",
    sourceId: "88888888-8888-8888-8888-888888888888",
    cashAccountId: null,
    memo: "Opening",
    memoAr: "افتتاحي",
    createdAt: "2026-12-01T00:00:00.000Z",
  },
];

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the vault registers board", () => {
  it("(a) the vaults table renders the register's own faces VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TreasuryVaultsBoard
          locale="en"
          initialVaults={[VAULT]}
          vaultsError={null}
          initialCashAccounts={[]}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getByText("Main safe")).toBeTruthy();
    expect(screen.getByText("HQ")).toBeTruthy();
    expect(screen.getByText("77777777…")).toBeTruthy();
  });

  it("(b) THE CREATE ACT posts the exact body (the absent optionals when empty)", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(VAULT)).mockResolvedValue(
      resultOk([VAULT]) as never,
    );
    render(
      <ToastProvider>
        <TreasuryVaultsBoard
          locale="en"
          initialVaults={[]}
          vaultsError={null}
          initialCashAccounts={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Create vault" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog's accessible textboxes: [code, name, nameAr, location,
    // custodian, note].
    fireEvent.change(textboxes[0]!, { target: { value: "MAIN-SAFE" } });
    fireEvent.change(textboxes[1]!, { target: { value: "Main safe" } });
    fireEvent.change(textboxes[2]!, { target: { value: "الخزنة الرئيسية" } });
    fireEvent.change(textboxes[3]!, { target: { value: "HQ" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/vaults", {
        method: "POST",
        body: {
          code: "MAIN-SAFE",
          name: "Main safe",
          nameAr: "الخزنة الرئيسية",
          location: "HQ",
        },
      });
    });
  });

  it("(c) THE DETAIL renders the multi-currency balances + the transactions VERBATIM", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(BALANCES))
      .mockResolvedValueOnce(resultOk(TRANSACTIONS));
    render(
      <ToastProvider>
        <TreasuryVaultsBoard
          locale="en"
          initialVaults={[VAULT]}
          vaultsError={null}
          initialCashAccounts={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Vault detail" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/vaults/v-1/balances");
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/vaults/v-1/transactions");
    });
    await waitFor(() => {
      // The balances + the transactions' rows both render the figures.
      expect(screen.getAllByText("5000.0000").length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText("375.0000")).toBeTruthy();
      expect(screen.getByText("vault_adjustment:88888888…")).toBeTruthy();
    });
  });

  it("(d) THE TRANSACTION ACT posts the exact body (the rate law: 1 when empty)", async () => {
    bffFetchMock.mockResolvedValue(resultOk(TRANSACTIONS[0]!) as never);
    render(
      <ToastProvider>
        <TreasuryVaultsBoard
          locale="en"
          initialVaults={[VAULT]}
          vaultsError={null}
          initialCashAccounts={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Vault movement" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog's accessible textboxes (no cash-account list): [cash
    // account, counter account, amount, currency, rate, memo].
    fireEvent.change(textboxes[0]!, { target: { value: "99999999-9999-9999-9999-999999999999" } });
    fireEvent.change(textboxes[1]!, { target: { value: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" } });
    fireEvent.change(textboxes[2]!, { target: { value: "500.0000" } });
    const dateInput = screen.getByLabelText("Value date");
    fireEvent.change(dateInput, { target: { value: "2026-12-04" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/vaults/v-1/transactions", {
        method: "POST",
        body: {
          direction: "IN",
          cashAccountId: "99999999-9999-9999-9999-999999999999",
          counterAccountId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
          amount: "500.0000",
          exchangeRate: "1",
          valueDate: "2026-12-04",
        },
      });
    });
  });
});
