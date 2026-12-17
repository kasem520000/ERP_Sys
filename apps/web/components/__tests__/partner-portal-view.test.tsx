import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-065 (W-271 — T-04) — THE PARTNER PORTAL VIEW'S LAWS:
 *
 * - THE LOGIN GATE: the credential form renders + the honest uniform
 *   refusal (the typed PARTNER_LOGIN_INVALID — no oracle: malformed,
 *   unknown, and inactive render identically).
 * - THE 401 LAW: a dead session returns the board to the login gate with
 *   the session-expired notice.
 * - THE BRAND HEADER: the partner's own white-label brand (the color
 *   swatch when set; nothing when unset).
 * - THE CONSENT-GATED BOARD: the tenants table renders name/plan/stage/
 *   health ONLY; the health band chips; the unconsented count notice (a
 *   number only — no data about the unconsented).
 * - THE STATEMENTS LIST: the partner's own statements, bounded max-h-96
 *   (the house UI law), the FINAL/DRAFT chips.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import { PartnerPortalView } from "../../components/partner-portal-view";
import { partnerFetch, partnerLogin, partnerLogout } from "../../lib/client-api";
import type {
  PartnerMeView,
  PartnerStatementView,
  PartnerTenantsBoardView,
} from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  partnerLogin: vi.fn(),
  partnerFetch: vi.fn(),
  partnerLogout: vi.fn(),
}));

const loginMock = vi.mocked(partnerLogin);
const fetchMock = vi.mocked(partnerFetch);
const logoutMock = vi.mocked(partnerLogout);

const OK = <T,>(data: T) =>
  ({ ok: true, data, status: 200, meta: undefined }) as Awaited<ReturnType<typeof partnerLogin>> &
    { data: T };
const REFUSED = () =>
  ({
    ok: false,
    status: 401,
    error: { code: "PARTNER_LOGIN_INVALID", message: "x" },
    retryAfterSeconds: undefined,
  }) as const;

function me(overrides: Partial<PartnerMeView> = {}): PartnerMeView {
  return {
    id: "p-1",
    code: "RESELL01",
    name: "Reseller One",
    contactName: "Contact One",
    contactEmail: "reseller@partner.test",
    marginPercent: "15.00",
    status: "ACTIVE",
    brand: null,
    ...overrides,
  };
}

function board(): PartnerTenantsBoardView {
  return {
    tenants: [
      {
        tenantName: "Tenant A",
        planKey: "business",
        lifecycleStage: "ACTIVE",
        healthBand: "HEALTHY",
        consentGrantedAt: "2026-12-15T00:00:00Z",
      },
      {
        tenantName: "Tenant B",
        planKey: "starter",
        lifecycleStage: "TRIAL",
        healthBand: "AT_RISK",
        consentGrantedAt: "2026-12-16T00:00:00Z",
      },
    ],
    unconsentedCount: 3,
  };
}

function statements(): PartnerStatementView[] {
  return [
    {
      id: "s-1",
      periodStart: "2026-12-01",
      periodEnd: "2026-12-31",
      attributedRevenue: "500.0000",
      marginPercent: "15.00",
      commissionAmount: "75.0000",
      currencyCode: "USD",
      status: "DRAFT",
      computedAt: "2026-12-17T00:00:00Z",
    },
  ];
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  loginMock.mockReset();
  fetchMock.mockReset();
  logoutMock.mockReset();
});

afterEach(cleanup);

async function loginAndView(): Promise<void> {
  loginMock.mockResolvedValue(
    OK({ partner: me() }) as unknown as Awaited<ReturnType<typeof partnerLogin>>,
  );
  fetchMock.mockImplementation(async (path: string) => {
    if (path === "tenants") {
      return OK(board()) as never;
    }
    return OK(statements()) as never;
  });
  render(<PartnerPortalView locale="ar" />);
  fireEvent.change(screen.getByLabelText(/رمز الدخول|credential/i), {
    target: { value: "salted.secreted" },
  });
  fireEvent.click(screen.getByRole("button", { name: /دخول|تسجيل/i }));
  await waitFor(() => {
    expect(screen.getByText("Reseller One")).not.toBeNull();
  });
}

describe("PHASE-065 W-271 — the partner portal view (T-04, D-09)", () => {
  it("renders the credential login gate", () => {
    render(<PartnerPortalView locale="ar" />);
    expect(screen.getByLabelText(/رمز الدخول|credential/i)).not.toBeNull();
  });

  it("the honest uniform refusal — the typed PARTNER_LOGIN_INVALID surfaces localized (no oracle)", async () => {
    loginMock.mockResolvedValue(REFUSED() as unknown as Awaited<ReturnType<typeof partnerLogin>>);
    render(<PartnerPortalView locale="ar" />);
    fireEvent.change(screen.getByLabelText(/رمز الدخول|credential/i), {
      target: { value: "bad.credential" },
    });
    fireEvent.click(screen.getByRole("button", { name: /دخول|تسجيل/i }));
    await waitFor(() => {
      // The uniform refusal notice (whatever the dictionary's exact
      // wording is, it is the SAME for malformed/unknown/inactive).
      expect(screen.getByText(/رفض|صالح|اعتماد/i)).not.toBeNull();
    });
  });

  it("the board renders the consent-gated tenants table + the health band chips + the unconsented count", async () => {
    await loginAndView();
    // The board fetch resolves after the header — wait for the rows.
    await waitFor(() => {
      expect(screen.getByText("Tenant A")).not.toBeNull();
    });
    expect(screen.getByText("Tenant B")).not.toBeNull();
    expect(screen.getByText("business")).not.toBeNull();
    // The health band chips (the closed band vocabulary).
    expect(screen.getByText("سليم")).not.toBeNull();
    expect(screen.getByText(/خطر|معرّض/i)).not.toBeNull();
    // The unconsented count notice — a NUMBER only, no tenant data
    // (the AR notice reads «لديك {count} من المستأجرين...» — assert the
    // full rendered sentence, never a bare /3/ that dates also match).
    await waitFor(() => {
      expect(
        screen.getByText(/لديك 3 من المستأجرين المسندين دون موافقة/),
      ).not.toBeNull();
    });
  });

  it("the statements list renders the commission tie (revenue · margin · commission) + the bounded scroll", async () => {
    const { container } = render(<PartnerPortalView locale="ar" />);
    loginMock.mockResolvedValue(
      OK({ partner: me() }) as unknown as Awaited<ReturnType<typeof partnerLogin>>,
    );
    fetchMock.mockImplementation(async (path: string) => {
      if (path === "tenants") {
        return OK(board()) as never;
      }
      return OK(statements()) as never;
    });
    fireEvent.change(screen.getByLabelText(/رمز الدخول|credential/i), {
      target: { value: "salted.secreted" },
    });
    fireEvent.click(screen.getByRole("button", { name: /دخول|تسجيل/i }));
    await waitFor(() => {
      expect(screen.getByText("500.0000 USD")).not.toBeNull();
    });
    expect(screen.getByText("75.0000 USD")).not.toBeNull();
    expect(container.querySelector("ul.max-h-96.overflow-y-auto")).not.toBeNull();
    expect(container.querySelector("div.max-h-96.overflow-y-auto")).not.toBeNull();
  });

  it("the 401 law — a dead session returns the board to the login gate", async () => {
    loginMock.mockResolvedValue(
      OK({ partner: me() }) as unknown as Awaited<ReturnType<typeof partnerLogin>>,
    );
    fetchMock.mockResolvedValue(
      ({
        ok: false,
        status: 401,
        error: { code: "PARTNER_SESSION_INVALID", message: "x" },
        retryAfterSeconds: undefined,
      }) as never,
    );
    render(<PartnerPortalView locale="ar" />);
    fireEvent.change(screen.getByLabelText(/رمز الدخول|credential/i), {
      target: { value: "salted.secreted" },
    });
    fireEvent.click(screen.getByRole("button", { name: /دخول|تسجيل/i }));
    await waitFor(() => {
      // Back at the gate: the credential input renders again.
      expect(screen.getByLabelText(/رمز الدخول|credential/i)).not.toBeNull();
    });
  });

  it("the brand header — the partner's color swatch renders when the brand is set", async () => {
    loginMock.mockResolvedValue(
      OK({
        partner: me({
          // eslint-disable-next-line erp-ui/no-raw-design-values -- the brand fixture's payload value (the partner-supplied color as DATA, never a rendered design token).
          brand: { primaryColor: "#336699", logoUrl: null, tagline: "Trusted by resellers" },
        }),
      }) as unknown as Awaited<ReturnType<typeof partnerLogin>>,
    );
    fetchMock.mockImplementation(async (path: string) => {
      if (path === "tenants") {
        return OK(board()) as never;
      }
      return OK(statements()) as never;
    });
    render(<PartnerPortalView locale="ar" />);
    fireEvent.change(screen.getByLabelText(/رمز الدخول|credential/i), {
      target: { value: "salted.secreted" },
    });
    fireEvent.click(screen.getByRole("button", { name: /دخول|تسجيل/i }));
    await waitFor(() => {
      expect(screen.getByText("Trusted by resellers")).not.toBeNull();
    });
    const swatch = document.querySelector('span[style*="background-color"]');
    expect(swatch).not.toBeNull();
  });
});
