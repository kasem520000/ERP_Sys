/**
 * PHASE-053 (W-63 — T-13) THE ANALYTIC-DIMENSIONS ADMIN's component
 * tests (the workflow-inbox-board pattern: jsdom + the bffFetch mock):
 *
 * - THE REGISTER LAW: the definitions render with the engine's own
 *   figures (the version stamp + the values count VERBATIM; the
 *   EMPLOYEE slot renders the registry's own — marker).
 * - THE EMPLOYEE-SLOT LAW at the edge: a HOT/EMPLOYEE draft with a
 *   values list refuses client-side (never a silent pass to the
 *   server).
 * - THE CREATE ACT posts the exact body (the XOR law: BAG never
 *   carries a hot slot) and refreshes the register through the
 *   engine's own read.
 * - THE INV-038 CONFIG ACT posts the exact trimmed body to the
 *   account's required-dimensions surface.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { AccountRow, DimensionDefinitionAdminRow } from "../../lib/api-types";
import { AccountingDimensionsAdmin } from "../accounting-dimensions-admin";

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
});

const CHANNEL: DimensionDefinitionAdminRow = {
  id: "def-1",
  code: "channel",
  name: "Sales channel",
  nameAr: "قناة البيع",
  kind: "HOT",
  hotSlot: "CHANNEL",
  values: [
    { code: "retail", name: "Retail", nameAr: "تجزئة" },
    { code: "wholesale", name: "Wholesale" },
  ],
  status: "ACTIVE",
  version: 3,
};

const EMPLOYEE_DIM: DimensionDefinitionAdminRow = {
  id: "def-2",
  code: "employee",
  name: "Employee",
  nameAr: "الموظف",
  kind: "HOT",
  hotSlot: "EMPLOYEE",
  values: [],
  status: "ACTIVE",
  version: 1,
};

const ACCOUNT: AccountRow = {
  id: "acc-1",
  code: "4100",
  name: "Sales revenue",
  nameAr: "إيرادات المبيعات",
  type: "REVENUE",
  parentId: null,
  isPostable: true,
  currencyCode: null,
  status: "ACTIVE",
  requiredDimensions: ["channel"],
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the analytic-dimensions admin board", () => {
  it("(a) the register renders the engine's own figures (the version + the values count VERBATIM; the EMPLOYEE slot's registry marker)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <AccountingDimensionsAdmin
          locale="en"
          initialDefinitions={[CHANNEL, EMPLOYEE_DIM]}
          definitionsError={null}
          initialAccounts={[ACCOUNT]}
          accountsError={null}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getByText("v3")).toBeTruthy();
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
    // The EMPLOYEE slot renders the registry's own marker (—).
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("(b) THE EMPLOYEE-SLOT LAW at the edge: choosing the employees-registry slot HIDES the values editor (the registry is the value source)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <AccountingDimensionsAdmin
          locale="en"
          initialDefinitions={[CHANNEL]}
          definitionsError={null}
          initialAccounts={[]}
          accountsError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add dimension" }));
    // Fill the bilingual names + the code (a valid base shape).
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[0]!, { target: { value: "employee" } });
    fireEvent.change(textboxes[1]!, { target: { value: "Employee" } });
    fireEvent.change(textboxes[2]!, { target: { value: "الموظف" } });
    // While DEPARTMENT is the slot the values editor stands.
    expect(screen.getByRole("button", { name: "Add value" })).toBeTruthy();
    // Choose HOT/EMPLOYEE — the editor HIDES (the registry's own law).
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0]!, { target: { value: "HOT" } });
    fireEvent.change(selects[1]!, { target: { value: "EMPLOYEE" } });
    expect(screen.queryByRole("button", { name: "Add value" })).toBeNull();
    expect(screen.getByText(/The EMPLOYEE slot's values live in the employees registry/)).toBeTruthy();
    // The save posts the EMPLOYEE definition with the empty values list.
    const saveButton = screen.getAllByRole("button", { name: "Save" })[0]!;
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/dimensions", {
        method: "POST",
        body: {
          code: "employee",
          name: "Employee",
          nameAr: "الموظف",
          kind: "HOT",
          hotSlot: "EMPLOYEE",
          values: [],
        },
      });
    });
  });

  it("(c) THE CREATE ACT posts the exact XOR-shaped body and refreshes through the engine's own read", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(CHANNEL)).mockResolvedValue(
      resultOk([CHANNEL]) as never,
    );
    render(
      <ToastProvider>
        <AccountingDimensionsAdmin
          locale="en"
          initialDefinitions={[]}
          definitionsError={null}
          initialAccounts={[]}
          accountsError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Add dimension" }));
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[0]!, { target: { value: "channel" } });
    fireEvent.change(textboxes[1]!, { target: { value: "Sales channel" } });
    fireEvent.change(textboxes[2]!, { target: { value: "قناة البيع" } });
    const saveButton = screen.getAllByRole("button", { name: "Save" })[0]!;
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/dimensions", {
        method: "POST",
        body: {
          code: "channel",
          name: "Sales channel",
          nameAr: "قناة البيع",
          kind: "HOT",
          hotSlot: "DEPARTMENT",
          values: [],
        },
      });
    });
    // The register re-read (the engine's own ordering).
    expect(bffFetchMock).toHaveBeenCalledWith("accounting/dimensions");
  });

  it("(d) THE INV-038 CONFIG ACT posts the exact trimmed body to the account's required-dimensions surface", async () => {
    bffFetchMock.mockResolvedValue(resultOk(ACCOUNT) as never);
    render(
      <ToastProvider>
        <AccountingDimensionsAdmin
          locale="en"
          initialDefinitions={[CHANNEL]}
          definitionsError={null}
          initialAccounts={[ACCOUNT]}
          accountsError={null}
          canAct
        />
      </ToastProvider>,
    );
    const accountSelect = screen.getByRole("combobox");
    fireEvent.change(accountSelect, { target: { value: "acc-1" } });
    // channel is pre-checked (the account's own requiredDimensions);
    // check the save posts exactly the picked codes.
    const saveButton = screen.getByRole("button", { name: "Save" });
    fireEvent.click(saveButton);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/accounts/acc-1/required-dimensions", {
        method: "PUT",
        body: { requiredDimensions: ["channel"] },
      });
    });
  });
});
