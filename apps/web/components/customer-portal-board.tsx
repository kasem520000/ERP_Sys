"use client";

/**
 * PHASE-060 (W-186 — T-13, CR-30/S-20, D-14, dated 2026-12-12) — THE
 * CUSTOMER PORTAL board (the contact-scoped plane): the login (the ONE
 * public pre-session surface — the presented "{salt}.{secret}" credential
 * resolves through the 0211 definer probe; the minted 12h session rides
 * the DEDICATED httpOnly `erp_portal_session` cookie — NEVER a staff
 * session cookie), then the four views — the statement (the same BR-028
 * AR read the staff console renders, scoped to the account's OWN partner
 * by construction), the invoices list + read-only detail (A7 parity: a
 * foreign invoice renders the same not-found as an unknown one), the
 * payment links (the 056 rows — RENDERED, never generated), and the
 * dispute submission (the hidden honeypot seam + the 5/hour per-account
 * budget at the server — routed to the 059 support pipeline as the typed
 * INVOICE_DISPUTE category; the SHOW-ONCE follow-up link renders once).
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, Textarea } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ApiResult } from "../lib/api-types";
import { portalFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

/** The login route's stripped payload (the raw token NEVER reaches the browser). */
interface PortalLoginPayload {
  account: { displayName: string; locale: "ar" | "en"; email: string | null };
  partner: { id: string; code: string; name: string; nameAr: string | null };
}

/** The statement wire (the API's CustomerStatement — BR-028's own shape). */
interface PortalStatement {
  customerId: string;
  customerName: string;
  customerNameAr: string | null;
  asOf: string;
  currencyCode: string;
  entries: {
    entryDate: string;
    docRef: string | null;
    memo: string | null;
    currencyCode: string;
    debit: string;
    credit: string;
    balance: string;
  }[];
  closingBalance: string;
  aging: Record<string, string>;
}

/** The invoice wire (the sales store's own row shape — read-only here). */
interface PortalInvoice {
  id: string;
  kind: string;
  invoiceNo: string | null;
  invoiceDate: string;
  dueDate: string | null;
  currencyCode: string;
  status: string;
  totalGross: string;
}

interface PortalInvoiceDetail {
  invoice: PortalInvoice;
  lines: {
    id: string;
    lineNo: number;
    description: string | null;
    descriptionAr: string | null;
    qty: string;
    unitPrice: string;
    netAmount: string;
  }[];
}

interface PortalPaymentLink {
  id: string;
  linkNo: string;
  invoiceId: string;
  invoiceNo: string | null;
  amount: string;
  currencyCode: string;
  status: string;
  providerId: string;
  url: string;
  expiresAt: string;
}

interface DisputeResult {
  ticketNo: string;
  threadPath: string;
}

type Tab = "statement" | "invoices" | "links" | "dispute";

async function portalLogin(credential: string): Promise<ApiResult<PortalLoginPayload>> {
  try {
    const response = await fetch("/api/bff/portal/session", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ credential }),
      credentials: "same-origin",
    });
    if (response.status === 204) {
      return { ok: true, data: undefined as unknown as PortalLoginPayload, meta: undefined };
    }
    const json = (await response.json().catch(() => undefined)) as
      | { data?: unknown; error?: { code: string; message: string } }
      | undefined;
    if (json !== undefined && json.data !== undefined) {
      return { ok: true, data: json.data as PortalLoginPayload, meta: undefined };
    }
    return {
      ok: false,
      status: response.status,
      error: { code: json?.error?.code ?? "INTERNAL", message: json?.error?.message ?? "login failed" },
    };
  } catch {
    return { ok: false, status: 0, error: { code: "NETWORK_ERROR", message: "network request failed" } };
  }
}

async function portalLogout(): Promise<void> {
  await fetch("/api/bff/portal/session", { method: "DELETE", credentials: "same-origin" }).catch(
    () => undefined,
  );
}

export function CustomerPortalBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [identity, setIdentity] = useState<PortalLoginPayload | null>(null);
  const [credential, setCredential] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("statement");
  const [viewError, setViewError] = useState<string | null>(null);

  // The statement view.
  const [statement, setStatement] = useState<PortalStatement | null>(null);
  const [statementBusy, setStatementBusy] = useState(false);
  // The invoices view.
  const [invoices, setInvoices] = useState<PortalInvoice[] | null>(null);
  const [invoiceDetail, setInvoiceDetail] = useState<PortalInvoiceDetail | null>(null);
  // The payment links view.
  const [links, setLinks] = useState<PortalPaymentLink[] | null>(null);
  // The dispute view.
  const [disputeInvoiceId, setDisputeInvoiceId] = useState("");
  const [disputeMessage, setDisputeMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [disputeBusy, setDisputeBusy] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [disputeResult, setDisputeResult] = useState<DisputeResult | null>(null);

  /** The 401 law: a dead session returns the board to the login view. */
  const handleResult = useCallback(<T,>(result: ApiResult<T>): result is ApiResult<T> & { ok: true } => {
    if (result.ok) {
      return true;
    }
    if (result.status === 401) {
      setIdentity(null);
      setLoginError(d.customerPortalSessionExpired);
      return false;
    }
    setViewError(localizedApiError(d, result.error, result.retryAfterSeconds));
    return false;
  }, [d, locale]);

  // The login's own submit.
  async function submitLogin(): Promise<void> {
    setLoginBusy(true);
    setLoginError(null);
    const result = await portalLogin(credential.trim());
    setLoginBusy(false);
    if (result.ok) {
      setIdentity(result.data);
      setCredential("");
      setTab("statement");
    } else {
      setLoginError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  // The statement load (the tab's own mount).
  useEffect(() => {
    if (identity === null || tab !== "statement" || statement !== null) {
      return;
    }
    setStatementBusy(true);
    void portalFetch<PortalStatement>("statement").then((result) => {
      setStatementBusy(false);
      if (handleResult(result)) {
        setStatement(result.data);
      }
    });
  }, [identity, tab, statement, handleResult]);

  // The invoices load (also feeds the dispute's invoice select).
  useEffect(() => {
    if (identity === null || tab !== "invoices" || invoices !== null) {
      return;
    }
    void portalFetch<PortalInvoice[]>("invoices?limit=100").then((result) => {
      if (handleResult(result)) {
        setInvoices(result.data);
      }
    });
  }, [identity, tab, invoices, handleResult]);

  // The dispute's invoice select needs the invoices even before the tab.
  useEffect(() => {
    if (identity === null || invoices !== null) {
      return;
    }
    void portalFetch<PortalInvoice[]>("invoices?limit=100").then((result) => {
      if (handleResult(result)) {
        setInvoices(result.data);
      }
    });
  }, [identity, invoices, handleResult]);

  // The links load.
  useEffect(() => {
    if (identity === null || tab !== "links" || links !== null) {
      return;
    }
    void portalFetch<PortalPaymentLink[]>("payment-links?limit=100").then((result) => {
      if (handleResult(result)) {
        setLinks(result.data);
      }
    });
  }, [identity, tab, links, handleResult]);

  async function openInvoice(id: string): Promise<void> {
    setViewError(null);
    const result = await portalFetch<PortalInvoiceDetail>(`invoices/${id}`);
    if (handleResult(result)) {
      setInvoiceDetail(result.data);
    }
  }

  async function submitDispute(): Promise<void> {
    setDisputeBusy(true);
    setDisputeError(null);
    setDisputeResult(null);
    const result = await portalFetch<DisputeResult>("disputes", {
      method: "POST",
      body: {
        invoiceId: disputeInvoiceId === "" ? null : disputeInvoiceId,
        message: disputeMessage,
        companyWebsite: honeypot,
      },
    });
    setDisputeBusy(false);
    if (handleResult(result)) {
      setDisputeResult(result.data);
      setDisputeMessage("");
      setHoneypot("");
    } else if (viewError !== null) {
      setDisputeError(viewError);
      setViewError(null);
    } else {
      setDisputeError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  // -- the login view ------------------------------------------------------------

  if (identity === null) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-col gap-4">
        <Input
          id="portal-credential"
          label={d.customerPortalCredentialLabel}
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
          {loginBusy ? d.customerPortalLoginBusy : d.customerPortalLoginAction}
        </Button>
      </div>
    );
  }

  // -- the portal view -----------------------------------------------------------

  const partnerName =
    locale === "ar" ? identity.partner.nameAr ?? identity.partner.name : identity.partner.name;

  const tabButton = (value: Tab, label: string): JSX.Element => (
    <button
      key={value}
      type="button"
      onClick={() => {
        setTab(value);
        setViewError(null);
      }}
      className={
        tab === value
          ? "rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white"
          : "rounded-md px-4 py-2 text-sm font-medium text-gray-700 hover:bg-surface-sunken"
      }
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-card p-3">
        <div>
          <p className="text-sm font-semibold text-gray-900">{identity.account.displayName}</p>
          <p className="text-xs text-gray-600">{partnerName}</p>
        </div>
        <Button
          onClick={() => {
            void portalLogout().then(() => {
              setIdentity(null);
              setStatement(null);
              setInvoices(null);
              setInvoiceDetail(null);
              setLinks(null);
              setDisputeResult(null);
            });
          }}
        >
          {d.customerPortalLogout}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        {tabButton("statement", d.customerPortalTabStatement)}
        {tabButton("invoices", d.customerPortalTabInvoices)}
        {tabButton("links", d.customerPortalTabPaymentLinks)}
        {tabButton("dispute", d.customerPortalTabDispute)}
      </div>

      {viewError !== null ? <ErrorNotice>{viewError}</ErrorNotice> : null}

      {tab === "statement" ? (
        <section className="rounded-lg border border-subtle bg-surface-card p-4" aria-label={d.customerPortalTabStatement}>
          {statementBusy ? (
            <p className="text-sm text-gray-600">{d.customerPortalLoginBusy}</p>
          ) : statement === null ? (
            <p className="text-sm text-gray-600">{d.customerPortalStatementEmpty}</p>
          ) : (
            <div className="flex flex-col gap-3 overflow-x-auto">
              <p className="text-sm text-gray-600">
                {d.customerPortalStatementAsOf}: <strong>{statement.asOf}</strong> ·{" "}
                {d.customerPortalStatementClosing}:{" "}
                <strong>
                  {statement.closingBalance} {statement.currencyCode}
                </strong>
              </p>
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-start text-gray-700">
                    <th className="px-2 py-1 text-start">{d.customerPortalColDate}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalColDoc}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalColDebit}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalColCredit}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalColBalance}</th>
                  </tr>
                </thead>
                <tbody>
                  {statement.entries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-2 py-2 text-gray-600">
                        {d.customerPortalStatementEmpty}
                      </td>
                    </tr>
                  ) : (
                    statement.entries.map((entry, index) => (
                      <tr key={index} className="border-b border-subtle">
                        <td className="px-2 py-1">{formatDateTime(entry.entryDate, locale)}</td>
                        <td className="px-2 py-1">{entry.docRef ?? entry.memo ?? "—"}</td>
                        <td className="px-2 py-1">{entry.debit}</td>
                        <td className="px-2 py-1">{entry.credit}</td>
                        <td className="px-2 py-1">{entry.balance}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div className="flex flex-wrap gap-3 text-xs text-gray-600">
                <span>{`${d.customerPortalAgingNotDue}: ${statement.aging["not_due"] ?? "0"}`}</span>
                <span>{`${d.customerPortalAging1_30}: ${statement.aging["1_30"] ?? "0"}`}</span>
                <span>{`${d.customerPortalAging31_60}: ${statement.aging["31_60"] ?? "0"}`}</span>
                <span>{`${d.customerPortalAging61_90}: ${statement.aging["61_90"] ?? "0"}`}</span>
                <span>{`${d.customerPortalAging90Plus}: ${statement.aging["90_plus"] ?? "0"}`}</span>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {tab === "invoices" ? (
        <section className="rounded-lg border border-subtle bg-surface-card p-4" aria-label={d.customerPortalTabInvoices}>
          {invoiceDetail !== null ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-900">
                  {d.customerPortalInvoiceNo}: {invoiceDetail.invoice.invoiceNo ?? "—"}
                </p>
                <Button onClick={() => setInvoiceDetail(null)}>{d.customerPortalInvoiceBack}</Button>
              </div>
              <p className="text-sm text-gray-600">
                {d.customerPortalInvoiceDate}: {formatDateTime(invoiceDetail.invoice.invoiceDate, locale)} ·{" "}
                {d.customerPortalInvoiceDue}:{" "}
                {invoiceDetail.invoice.dueDate === null ? "—" : formatDateTime(invoiceDetail.invoice.dueDate, locale)} ·{" "}
                {d.customerPortalInvoiceStatus}: {invoiceDetail.invoice.status} ·{" "}
                {d.customerPortalInvoiceTotal}:{" "}
                <strong>
                  {invoiceDetail.invoice.totalGross} {invoiceDetail.invoice.currencyCode}
                </strong>
              </p>
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-gray-700">
                    <th className="px-2 py-1 text-start">{d.customerPortalColDoc}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalInvoiceQty}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalInvoiceUnitPrice}</th>
                    <th className="px-2 py-1 text-start">{d.customerPortalInvoiceNet}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoiceDetail.lines.map((line) => (
                    <tr key={line.id} className="border-b border-subtle">
                      <td className="px-2 py-1">
                        {locale === "ar"
                          ? line.descriptionAr ?? line.description ?? "—"
                          : line.description ?? line.descriptionAr ?? "—"}
                      </td>
                      <td className="px-2 py-1">{line.qty}</td>
                      <td className="px-2 py-1">{line.unitPrice}</td>
                      <td className="px-2 py-1">{line.netAmount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : invoices === null ? (
            <p className="text-sm text-gray-600">{d.customerPortalLoginBusy}</p>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-gray-600">{d.customerPortalInvoicesEmpty}</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceNo}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceDate}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceDue}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceStatus}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceTotal}</th>
                  <th className="px-2 py-1" aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-b border-subtle">
                    <td className="px-2 py-1">{invoice.invoiceNo ?? "—"}</td>
                    <td className="px-2 py-1">{formatDateTime(invoice.invoiceDate, locale)}</td>
                    <td className="px-2 py-1">
                      {invoice.dueDate === null ? "—" : formatDateTime(invoice.dueDate, locale)}
                    </td>
                    <td className="px-2 py-1">{invoice.status}</td>
                    <td className="px-2 py-1">
                      {invoice.totalGross} {invoice.currencyCode}
                    </td>
                    <td className="px-2 py-1 text-end">
                      <Button onClick={() => void openInvoice(invoice.id)}>
                        {d.customerPortalInvoiceNo}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {tab === "links" ? (
        <section className="rounded-lg border border-subtle bg-surface-card p-4" aria-label={d.customerPortalTabPaymentLinks}>
          {links === null ? (
            <p className="text-sm text-gray-600">{d.customerPortalLoginBusy}</p>
          ) : links.length === 0 ? (
            <p className="text-sm text-gray-600">{d.customerPortalLinksEmpty}</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.customerPortalLinkNo}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceNo}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalLinkAmount}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalInvoiceStatus}</th>
                  <th className="px-2 py-1 text-start">{d.customerPortalLinkExpires}</th>
                  <th className="px-2 py-1" aria-hidden="true" />
                </tr>
              </thead>
              <tbody>
                {links.map((link) => (
                  <tr key={link.id} className="border-b border-subtle">
                    <td className="px-2 py-1">{link.linkNo}</td>
                    <td className="px-2 py-1">{link.invoiceNo ?? "—"}</td>
                    <td className="px-2 py-1">
                      {link.amount} {link.currencyCode}
                    </td>
                    <td className="px-2 py-1">{link.status}</td>
                    <td className="px-2 py-1">{formatDateTime(link.expiresAt, locale)}</td>
                    <td className="px-2 py-1 text-end">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md bg-primary-600 px-3 py-1 text-xs font-medium text-white hover:bg-primary-700"
                      >
                        {d.customerPortalLinkOpen}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {tab === "dispute" ? (
        <section className="rounded-lg border border-subtle bg-surface-card p-4" aria-label={d.customerPortalTabDispute}>
          {disputeResult !== null ? (
            <div className="flex flex-col gap-3">
              <SuccessNotice>
                {d.customerPortalDisputeSubmittedTitle} — {d.customerPortalDisputeTicketNo}:{" "}
                <strong>{disputeResult.ticketNo}</strong>
              </SuccessNotice>
              <InfoNotice>{d.customerPortalDisputeThreadNote}</InfoNotice>
              <a
                href={`/${locale}${disputeResult.threadPath}`}
                className="w-fit rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-700"
              >
                {d.customerPortalDisputeThreadOpen}
              </a>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-gray-600">{d.customerPortalDisputeIntro}</p>
              <Select
                id="dispute-invoice"
                label={d.customerPortalDisputeInvoice}
                placeholder={d.customerPortalDisputeInvoiceNone}
                value={disputeInvoiceId}
                onValueChange={(value: string) => setDisputeInvoiceId(value)}
                options={(invoices ?? []).map((invoice) => ({
                  value: invoice.id,
                  label: invoice.invoiceNo ?? invoice.id,
                }))}
              />
              <Textarea
                id="dispute-message"
                label={d.customerPortalDisputeMessage}
                value={disputeMessage}
                onValueChange={setDisputeMessage}
                rows={5}
              />
              {/* THE HONEYPOT SEAM — a HUMAN never sees or fills it (the 059 shape). */}
              <div className="hidden" aria-hidden="true">
                <Input
                  id="dispute-honeypot"
                  label={d.customerPortalDisputeHoneypot}
                  value={honeypot}
                  onValueChange={setHoneypot}
                />
              </div>
              {disputeError !== null ? <ErrorNotice>{disputeError}</ErrorNotice> : null}
              <Button
                variant="primary"
                loading={disputeBusy}
                disabled={disputeMessage.trim().length < 10}
                onClick={() => void submitDispute()}
              >
                {d.customerPortalDisputeSubmit}
              </Button>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
