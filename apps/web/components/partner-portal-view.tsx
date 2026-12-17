"use client";

/**
 * PHASE-065 (W-271 — T-04, CR-35/D-09/D-10, dated 2026-12-17) — THE
 * PARTNER PORTAL VIEW (the reseller's own read-only plane; the 060
 * customer-portal board's law, mirrored): the login (the ONE public
 * pre-session surface — the presented "{salt}.{secret}" credential
 * resolves through the BFF session route; the minted 12h session rides
 * the DEDICATED httpOnly `erp_partner_session` cookie — never a staff
 * cookie, never the customer portal's), then the READ-ONLY board:
 *
 * - THE BRAND HEADER — the partner's own white-label brand (their
 *   color/logo/tagline when set — the 0242 column; the color renders
 *   as a swatch + the border accent, the logo as an image reference);
 * - THE CONSENT-GATED TENANTS TABLE — name/plan/lifecycle stage/health
 *   band ONLY (the 0241 definer projection's own shape; the consent
 *   join inside the function is the floor) + the health band chips +
 *   THE UNCONSENTED COUNT NOTICE (a number only — no data about the
 *   unconsented tenants, the honest reseller UX);
 * - THE COMMISSION STATEMENTS LIST — the partner's own statements
 *   (statements, never payouts — CR-29), bounded max-h-96 with the
 *   overflow scroll (the house UI law);
 * - THE 401 LAW — a dead session returns the view to the login gate.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiResult } from "../lib/api-types";
import type {
  PartnerMeView,
  PartnerStatementView,
  PartnerTenantsBoardView,
} from "../lib/api-types";
import { partnerFetch, partnerLogin, partnerLogout } from "../lib/client-api";
import { formatMessage } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

/** The health band chip's tone class (the closed band vocabulary). */
function healthBandClass(band: string | null): string {
  switch (band) {
    case "HEALTHY":
      return "bg-success-weak text-success-text";
    case "WATCH":
      return "bg-warning-weak text-warning-text";
    case "AT_RISK":
      return "bg-danger-weak text-danger-text";
    default:
      return "bg-surface-sunken text-gray-600";
  }
}

function healthBandLabel(
  d: ReturnType<typeof getDictionary>,
  band: string | null,
): string {
  switch (band) {
    case "HEALTHY":
      return d.partnerPortalHealthHealthy;
    case "WATCH":
      return d.partnerPortalHealthWatch;
    case "AT_RISK":
      return d.partnerPortalHealthAtRisk;
    default:
      return d.partnerPortalHealthUnknown;
  }
}

export function PartnerPortalView({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [identity, setIdentity] = useState<PartnerMeView | null>(null);
  const [credential, setCredential] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [viewError, setViewError] = useState<string | null>(null);
  const [board, setBoard] = useState<PartnerTenantsBoardView | null>(null);
  const [statements, setStatements] = useState<PartnerStatementView[] | null>(null);

  /** The 401 law: a dead session returns the board to the login view. */
  const handleResult = useCallback(
    <T,>(result: ApiResult<T>): result is ApiResult<T> & { ok: true } => {
      if (result.ok) {
        return true;
      }
      if (result.status === 401) {
        setIdentity(null);
        setBoard(null);
        setStatements(null);
        setLoginError(d.partnerPortalSessionExpired);
        return false;
      }
      setViewError(d.partnerPortalBoardError);
      return false;
    },
    [d],
  );

  async function submitLogin(): Promise<void> {
    setLoginBusy(true);
    setLoginError(null);
    const result = await partnerLogin(credential.trim());
    setLoginBusy(false);
    if (result.ok) {
      setIdentity(result.data.partner as PartnerMeView);
      setCredential("");
    } else if (
      result.error.code === "PARTNER_LOGIN_INVALID" ||
      result.error.code === "PARTNER_SESSION_INVALID"
    ) {
      // THE HONEST REFUSAL — the typed uniform refusal rendered
      // verbatim (no oracle: malformed, unknown, and inactive render
      // identically).
      setLoginError(d.partnerPortalLoginRefused);
    } else if (result.status === 429) {
      setLoginError(formatMessage(d.errorsRateLimited, {
        seconds: result.retryAfterSeconds ?? 0,
      }));
    } else {
      setLoginError(d.partnerPortalBoardError);
    }
  }

  // The tenants board load (the login's own mount).
  useEffect(() => {
    if (identity === null || board !== null) {
      return;
    }
    void partnerFetch<PartnerTenantsBoardView>("tenants").then((result) => {
      if (handleResult(result)) {
        setBoard(result.data);
      }
    });
  }, [identity, board, handleResult]);

  // The statements load.
  useEffect(() => {
    if (identity === null || statements !== null) {
      return;
    }
    void partnerFetch<PartnerStatementView[]>("statements").then((result) => {
      if (handleResult(result)) {
        setStatements(result.data);
      }
    });
  }, [identity, statements, handleResult]);

  // -- the login view -------------------------------------------------------

  if (identity === null) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <Input
          id="partner-credential"
          label={d.partnerPortalCredentialLabel}
          type="password"
          value={credential}
          onValueChange={setCredential}
          placeholder="0123456789abcdef.0123456789..."
        />
        {loginError !== null ? <ErrorNotice>{loginError}</ErrorNotice> : null}
        <Button
          variant="primary"
          loading={loginBusy}
          disabled={credential.trim() === ""}
          onClick={() => void submitLogin()}
        >
          {loginBusy ? d.partnerPortalLoginBusy : d.partnerPortalLoginAction}
        </Button>
      </div>
    );
  }

  // -- the board view ------------------------------------------------------

  const brand = identity.brand;
  const brandAccent =
    brand !== null && brand.primaryColor !== null && /^#[0-9A-Fa-f]{6}$/.test(brand.primaryColor)
      ? brand.primaryColor
      : null;

  return (
    <div className="flex flex-col gap-4">
      {/* THE BRAND HEADER — the partner's own white-label brand (the
          color swatch + the accent border when set; the logo + the
          tagline as authored). */}
      <header
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-subtle bg-surface-card p-4"
        style={brandAccent !== null ? { borderTopColor: brandAccent } : undefined}
      >
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            {brandAccent !== null ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 rounded-full border border-subtle"
                style={{ backgroundColor: brandAccent }}
              />
            ) : null}
            <p className="text-md font-semibold text-gray-900">{identity.name}</p>
          </div>
          <p className="text-xs text-gray-600">
            <span dir="ltr" className="font-mono">{identity.code}</span>
            {" · "}
            {d.partnerPortalContactLabel}: {identity.contactName ?? identity.contactEmail}
            {" · "}
            {d.partnerPortalMarginLabel}: <span dir="ltr">{identity.marginPercent}%</span>
          </p>
          {brand !== null && brand.tagline !== null ? (
            <p className="text-xs text-gray-600">{brand.tagline}</p>
          ) : null}
          {brand !== null ? (
            <p className="text-xs text-gray-500">{d.partnerPortalBrandBadge}</p>
          ) : null}
        </div>
        {brand !== null && brand.logoUrl !== null ? (
          // The partner's own logo REFERENCE — the 0242 logoUrl slot (a
          // reseller-supplied URL, never a bundled asset; this repo's
          // eslint config carries no @next/next rule — the raw element
          // with the explicit alt IS the house shape).
          <img
            src={brand.logoUrl}
            alt={`${identity.name} — ${d.partnerPortalBrandBadge}`}
            className="h-10 w-auto max-w-40 object-contain"
          />
        ) : null}
        <Button
          onClick={() => {
            void partnerLogout().then(() => {
              setIdentity(null);
              setBoard(null);
              setStatements(null);
            });
          }}
        >
          {d.partnerPortalLogout}
        </Button>
      </header>

      {viewError !== null ? <ErrorNotice>{viewError}</ErrorNotice> : null}

      {/* THE CONSENT-GATED TENANTS TABLE */}
      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.partnerPortalTenantsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.partnerPortalTenantsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.partnerPortalTenantsIntro}</p>
        {board === null ? (
          <p className="text-sm text-gray-600">{d.partnerPortalLoginBusy}</p>
        ) : board.tenants.length === 0 ? (
          <p className="text-sm text-gray-600">{d.partnerPortalTenantsEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-start text-gray-700">
                  <th className="px-2 py-1 text-start">{d.partnerPortalColTenant}</th>
                  <th className="px-2 py-1 text-start">{d.partnerPortalColPlan}</th>
                  <th className="px-2 py-1 text-start">{d.partnerPortalColStage}</th>
                  <th className="px-2 py-1 text-start">{d.partnerPortalColHealth}</th>
                </tr>
              </thead>
              <tbody>
                {board.tenants.map((tenant, index) => (
                  <tr key={index} className="border-b border-subtle">
                    <td className="px-2 py-1">{tenant.tenantName}</td>
                    <td dir="ltr" className="px-2 py-1">
                      {tenant.planKey ?? "—"}
                    </td>
                    <td dir="ltr" className="px-2 py-1">
                      {tenant.lifecycleStage ?? "—"}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${healthBandClass(tenant.healthBand)}`}
                      >
                        {healthBandLabel(d, tenant.healthBand)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {board !== null && board.unconsentedCount > 0 ? (
          <div className="mt-3">
            <InfoNotice>
              {formatMessage(d.partnerPortalUnconsentedNotice, { count: board.unconsentedCount })}
            </InfoNotice>
          </div>
        ) : null}
      </section>

      {/* THE COMMISSION STATEMENTS LIST (bounded — the house UI law) */}
      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.partnerPortalStatementsTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.partnerPortalStatementsTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.partnerPortalStatementsIntro}</p>
        {statements === null ? (
          <p className="text-sm text-gray-600">{d.partnerPortalLoginBusy}</p>
        ) : statements.length === 0 ? (
          <p className="text-sm text-gray-600">{d.partnerPortalStatementsEmpty}</p>
        ) : (
          <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto">
            {statements.map((statement) => (
              <li
                key={statement.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-subtle bg-surface-card px-3 py-2"
              >
                <span dir="ltr" className="font-mono text-sm text-gray-900">
                  {statement.periodStart} → {statement.periodEnd}
                </span>
                <span className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                  <span>
                    {d.partnerPortalStatementRevenue}:{" "}
                    <strong dir="ltr">
                      {statement.attributedRevenue} {statement.currencyCode}
                    </strong>
                  </span>
                  <span>
                    {d.partnerPortalStatementMargin}: <strong dir="ltr">{statement.marginPercent}%</strong>
                  </span>
                  <span>
                    {d.partnerPortalStatementCommission}:{" "}
                    <strong dir="ltr">
                      {statement.commissionAmount} {statement.currencyCode}
                    </strong>
                  </span>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      statement.status === "FINAL"
                        ? "bg-success-weak text-success-text"
                        : "bg-surface-sunken text-gray-600"
                    }`}
                  >
                    {statement.status === "FINAL"
                      ? d.partnerPortalStatementFinal
                      : d.partnerPortalStatementDraft}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
