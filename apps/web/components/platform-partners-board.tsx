"use client";

/**
 * PHASE-065 (W-281 — T-14, D-12) — THE PARTNER PROGRAM CONSOLE BOARD
 * (the campaigns console pattern): the operator's plane over the W-270
 * API — the partners register (list + search over code/name/email) +
 * the create act (THE ONE-TIME PORTAL CREDENTIAL returns in the
 * response and NEVER again — the board renders it exactly once, the
 * show-once law) + the status ladder (suspend/reactivate/retire —
 * RETIRED terminal) + the attribution & RECORDED-CONSENT board + the
 * commission statements (the compute act over a period pair —
 * statements, NEVER payouts).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type {
  PartnerConsoleAccount,
  PartnerConsoleCreateResult,
  PartnerConsoleLinkRow,
  PartnerConsoleStatementRow,
} from "../lib/api-types";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<PartnerConsoleAccount["status"], string> = {
  ACTIVE: "bg-success-weak text-success-text",
  SUSPENDED: "bg-warning-weak text-warning-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

const PERIOD_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

export function PlatformPartnersBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly PartnerConsoleAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  // The create act's own state + THE ONE-TIME CREDENTIAL (rendered
  // exactly once — the show-once law; only its digest persists).
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [marginPercent, setMarginPercent] = useState("");
  const [credential, setCredential] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  // The selected partner's own boards (the links + the statements).
  const [selected, setSelected] = useState<PartnerConsoleAccount | null>(null);
  const [links, setLinks] = useState<readonly PartnerConsoleLinkRow[] | null>(null);
  const [statements, setStatements] = useState<readonly PartnerConsoleStatementRow[] | null>(null);
  const [attributeTenant, setAttributeTenant] = useState("");
  const [attributeConsentBy, setAttributeConsentBy] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [detailError, setDetailError] = useState<string | null>(null);

  const load = useCallback(
    async (term: string) => {
      const path =
        term.trim() === ""
          ? "platform/growth/partners"
          : `platform/growth/partners?search=${encodeURIComponent(term.trim())}`;
      const result = await bffFetch<readonly PartnerConsoleAccount[]>(path);
      if (result.ok) {
        setRows(result.data);
        setError(null);
      } else {
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    },
    [d],
  );

  useEffect(() => {
    void load("");
  }, [load]);

  /** The selected partner's two boards (the links + the statements); a
   * failed board read surfaces the localized error, never a hung
   * loading row (the honest-board law). */
  const selectPartner = useCallback(async (partner: PartnerConsoleAccount): Promise<void> => {
    setSelected(partner);
    setLinks(null);
    setStatements(null);
    setDetailError(null);
    const [linksResult, statementsResult] = await Promise.all([
      bffFetch<readonly PartnerConsoleLinkRow[]>(
        `platform/growth/partners/${encodeURIComponent(partner.id)}/links`,
      ),
      bffFetch<readonly PartnerConsoleStatementRow[]>(
        `platform/growth/partners/${encodeURIComponent(partner.id)}/statements`,
      ),
    ]);
    if (linksResult.ok) {
      setLinks(linksResult.data);
    } else {
      setLinks([]);
      setDetailError(localizedApiError(d, linksResult.error, linksResult.retryAfterSeconds));
    }
    if (statementsResult.ok) {
      setStatements(statementsResult.data);
    } else {
      setStatements([]);
      setDetailError(localizedApiError(d, statementsResult.error, statementsResult.retryAfterSeconds));
    }
  }, [d]);

  /** The status-ladder act (PATCH — suspend/reactivate/retire; the
   * service owns the ladder's own typed floors). */
  async function patchStatus(
    partner: PartnerConsoleAccount,
    status: PartnerConsoleAccount["status"],
  ): Promise<void> {
    setBusy(true);
    // The body passes as the OBJECT — bffFetch owns the JSON encoding
    // (the house law).
    const result = await bffFetch<unknown>(
      `platform/growth/partners/${encodeURIComponent(partner.id)}`,
      { method: "PATCH", body: { status } },
    );
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.partnersActDone });
      await load(search);
    } else {
      toast({ tone: "danger", title: d.partnersActFailed });
    }
  }

  /** THE CREATE ACT — the one-time portal credential returns in the
   * response and NEVER again (the board renders it exactly once). */
  function create(): void {
    const margin = Number.parseFloat(marginPercent.trim());
    if (name.trim() === "" || contactEmail.trim() === "" || !Number.isFinite(margin)) {
      setCreateError(d.partnersCreateFailed);
      return;
    }
    setBusy(true);
    setCreateError(null);
    void (async () => {
      const result = await bffFetch<PartnerConsoleCreateResult>("platform/growth/partners", {
        method: "POST",
        body: {
          code: code.trim() === "" ? null : code.trim(),
          name: name.trim(),
          contactName: contactName.trim() === "" ? null : contactName.trim(),
          contactEmail: contactEmail.trim(),
          marginPercent: margin,
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.partnersCreateDone });
        // THE SHOW-ONCE LAW: the credential renders here and never
        // again — only its sha256 digest persists on the row.
        setCredential(result.data.credential);
        setCode("");
        setName("");
        setContactName("");
        setContactEmail("");
        setMarginPercent("");
        await load(search);
      } else {
        setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  /** THE ATTRIBUTION ACT (idempotent per partner × tenant; the optional
   * operator-recorded consent lands WITH the link). */
  function attribute(): void {
    if (selected === null) {
      return;
    }
    const tenant = attributeTenant.trim();
    if (
      tenant === "" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenant)
    ) {
      toast({ tone: "danger", title: d.partnersActFailed });
      return;
    }
    const consentBy = attributeConsentBy.trim();
    setBusy(true);
    void (async () => {
      const result = await bffFetch<unknown>(
        `platform/growth/partners/${encodeURIComponent(selected.id)}/links`,
        {
          method: "POST",
          body: {
            tenantId: tenant,
            consent: consentBy === "" ? null : { grantedBy: consentBy, scope: "STATUS_ONLY" },
          },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.partnersActDone });
        setAttributeTenant("");
        setAttributeConsentBy("");
        await selectPartner(selected);
      } else {
        toast({ tone: "danger", title: d.partnersActFailed });
      }
    })();
  }

  /** THE COMPUTE ACT — the attributed revenue fold × the margin → one
   * DRAFT statement on the uq (partner, period) pair. */
  function computeStatement(): void {
    if (selected === null) {
      return;
    }
    if (!PERIOD_SHAPE.test(periodStart.trim()) || !PERIOD_SHAPE.test(periodEnd.trim())) {
      toast({ tone: "danger", title: d.partnersActFailed });
      return;
    }
    setBusy(true);
    void (async () => {
      const result = await bffFetch<unknown>(
        `platform/growth/partners/${encodeURIComponent(selected.id)}/statements`,
        {
          method: "POST",
          body: { periodStart: periodStart.trim(), periodEnd: periodEnd.trim() },
        },
      );
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.partnersActDone });
        setPeriodStart("");
        setPeriodEnd("");
        await selectPartner(selected);
      } else {
        toast({ tone: "danger", title: d.partnersActFailed });
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.partnersBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.partnersBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.partnersBoardIntro}</p>
        <div className="mb-3 flex max-w-xl items-end gap-2">
          <div className="flex-1">
            <Input
              id="partners-search"
              label={d.partnersSearchLabel}
              type="text"
              value={search}
              onValueChange={setSearch}
            />
          </div>
          <Button disabled={busy} onClick={() => void load(search)}>
            {d.partnersSearchAct}
          </Button>
        </div>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.partnersLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.partnersConsoleEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.partnersConsoleColCode}</th>
                  <th className="px-2 py-1 text-start">{d.partnersColName}</th>
                  <th className="px-2 py-1 text-start">{d.partnersColContact}</th>
                  <th className="px-2 py-1 text-start">{d.partnersColMargin}</th>
                  <th className="px-2 py-1 text-start">{d.partnersColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.partnersColActs}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-medium text-gray-900">
                      {row.code}
                    </td>
                    <td className="px-2 py-1 text-gray-700">{row.name}</td>
                    <td className="px-2 py-1 text-xs text-gray-600">
                      {row.contactName ?? "—"}
                      <span dir="ltr" className="block truncate">
                        {row.contactEmail}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.marginPercent}
                    </td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="flex flex-wrap gap-2">
                        <Button
                          disabled={busy}
                          onClick={() => {
                            setAttributeTenant("");
                            setAttributeConsentBy("");
                            setPeriodStart("");
                            setPeriodEnd("");
                            void selectPartner(row);
                          }}
                        >
                          {d.partnersLinksTitle}
                        </Button>
                        {row.status === "ACTIVE" ? (
                          <Button
                            disabled={busy}
                            onClick={() => void patchStatus(row, "SUSPENDED")}
                          >
                            {d.partnersSuspend}
                          </Button>
                        ) : null}
                        {row.status === "SUSPENDED" ? (
                          <Button disabled={busy} onClick={() => void patchStatus(row, "ACTIVE")}>
                            {d.partnersReactivate}
                          </Button>
                        ) : null}
                        {row.status !== "RETIRED" ? (
                          <Button disabled={busy} onClick={() => void patchStatus(row, "RETIRED")}>
                            {d.partnersRetire}
                          </Button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.partnersCreateTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.partnersCreateTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="partner-code"
            label={d.partnersCodeLabel}
            type="text"
            value={code}
            onValueChange={setCode}
          />
          <Input
            id="partner-name"
            label={d.partnersNameLabel}
            type="text"
            value={name}
            onValueChange={setName}
          />
          <Input
            id="partner-contact-name"
            label={d.partnersContactNameLabel}
            type="text"
            value={contactName}
            onValueChange={setContactName}
          />
          <Input
            id="partner-contact-email"
            label={d.partnersContactEmailLabel}
            type="text"
            value={contactEmail}
            onValueChange={setContactEmail}
          />
          <Input
            id="partner-margin"
            label={d.partnersMarginLabel}
            type="text"
            value={marginPercent}
            onValueChange={setMarginPercent}
            placeholder="10"
          />
          <Button
            variant="primary"
            disabled={busy || name.trim() === "" || contactEmail.trim() === ""}
            onClick={create}
          >
            {d.partnersCreateAct}
          </Button>
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          {credential !== null ? (
            <InfoNotice>
              <span className="block font-semibold">{d.partnersCredentialTitle}</span>
              <span className="mt-1 block font-mono text-xs" dir="ltr">
                {credential}
              </span>
              <span className="mt-1 block text-xs">{d.partnersCredentialNote}</span>
            </InfoNotice>
          ) : null}
        </div>
      </section>

      {selected !== null ? (
        <section
          className="rounded-lg border border-subtle bg-surface-card p-4"
          aria-label={d.partnersLinksTitle}
        >
          <h2 className="mb-2 text-md font-semibold text-gray-900">
            {d.partnersLinksTitle} — {selected.code}
          </h2>
          {detailError !== null ? <ErrorNotice>{detailError}</ErrorNotice> : null}
          {links === null ? (
            <p className="text-sm text-gray-600">{d.partnersLoading}</p>
          ) : links.length === 0 ? (
            <InfoNotice>{d.partnersLinksEmpty}</InfoNotice>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-gray-700">
                    <th className="px-2 py-1 text-start">{d.partnersLinksColTenant}</th>
                    <th className="px-2 py-1 text-start">{d.partnersLinksColAttributed}</th>
                    <th className="px-2 py-1 text-start">{d.partnersLinksColConsent}</th>
                  </tr>
                </thead>
                <tbody>
                  {links.map((link) => (
                    <tr key={link.id} className="border-b border-subtle">
                      <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                        {link.tenantId}
                      </td>
                      <td className="px-2 py-1 text-xs text-gray-600">
                        {formatDateTime(link.attributedAt, locale)}
                      </td>
                      <td className="px-2 py-1 text-xs">
                        {link.consentGrantedAt !== null ? (
                          <span className="text-success-text">
                            {d.partnersConsentRecorded}
                            {link.consentGrantedBy !== null ? ` — ${link.consentGrantedBy}` : ""}
                          </span>
                        ) : (
                          <span className="text-gray-600">{d.partnersConsentNone}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex max-w-xl flex-col gap-3">
            <h3 className="text-sm font-semibold text-gray-900">{d.partnersAttributeTitle}</h3>
            <Input
              id="partner-attribute-tenant"
              label={d.partnersAttributeTenantLabel}
              type="text"
              value={attributeTenant}
              onValueChange={setAttributeTenant}
              placeholder="00000000-0000-0000-0000-000000000000"
            />
            <Input
              id="partner-attribute-consent"
              label={d.partnersAttributeConsentByLabel}
              type="text"
              value={attributeConsentBy}
              onValueChange={setAttributeConsentBy}
            />
            <Button disabled={busy} onClick={attribute}>
              {d.partnersAttributeAct}
            </Button>
          </div>

          <h3 className="mt-6 mb-2 text-sm font-semibold text-gray-900">
            {d.partnersStatementsTitle} — {selected.code}
          </h3>
          {statements === null ? (
            <p className="text-sm text-gray-600">{d.partnersLoading}</p>
          ) : statements.length === 0 ? (
            <InfoNotice>{d.partnersStatementsEmpty}</InfoNotice>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-gray-700">
                    <th className="px-2 py-1 text-start">{d.partnersStatementsColPeriod}</th>
                    <th className="px-2 py-1 text-start">{d.partnersStatementsColRevenue}</th>
                    <th className="px-2 py-1 text-start">{d.partnersStatementsColMargin}</th>
                    <th className="px-2 py-1 text-start">{d.partnersStatementsColCommission}</th>
                    <th className="px-2 py-1 text-start">{d.partnersStatementsColStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {statements.map((statement) => (
                    <tr key={statement.id} className="border-b border-subtle">
                      <td dir="ltr" className="px-2 py-1 text-xs">
                        {statement.periodStart} → {statement.periodEnd}
                      </td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {statement.attributedRevenue} {statement.currencyCode}
                      </td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {statement.marginPercent}
                      </td>
                      <td dir="ltr" className="px-2 py-1 tabular-nums">
                        {statement.commissionAmount} {statement.currencyCode}
                      </td>
                      <td dir="ltr" className="px-2 py-1 text-xs">
                        {statement.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex max-w-xl flex-col gap-3">
            <h3 className="text-sm font-semibold text-gray-900">{d.partnersComputeTitle}</h3>
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-48">
                <Input
                  id="partner-period-start"
                  label={d.partnersPeriodStartLabel}
                  type="text"
                  value={periodStart}
                  onValueChange={setPeriodStart}
                  placeholder="2026-01-01"
                />
              </div>
              <div className="w-48">
                <Input
                  id="partner-period-end"
                  label={d.partnersPeriodEndLabel}
                  type="text"
                  value={periodEnd}
                  onValueChange={setPeriodEnd}
                  placeholder="2026-01-31"
                />
              </div>
              <Button
                disabled={
                  busy ||
                  !PERIOD_SHAPE.test(periodStart.trim()) ||
                  !PERIOD_SHAPE.test(periodEnd.trim())
                }
                onClick={computeStatement}
              >
                {d.partnersComputeAct}
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
