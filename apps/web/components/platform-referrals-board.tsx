"use client";

/**
 * PHASE-065 (W-281 — T-14, D-12) — THE REFERRALS CONSOLE BOARD (the
 * campaigns console pattern): the operator's cross-tenant register
 * over the referral codes (the 0248 definer projection — every code
 * row across the fleet with the referrer tenant's own credit-balance
 * fold; newest first) + the generate act (the W-269 engine's own
 * generateCode through the console's typed floors). The typed refusals
 * surface localized — the 404 tenant-not-found and the 422 shapes,
 * never a raw code to the operator.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiErrorBody, ReferralConsoleRegisterRow } from "../lib/api-types";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { ErrorNotice, InfoNotice } from "./notices";

const STATUS_CLASSES: Record<ReferralConsoleRegisterRow["status"], string> = {
  ACTIVE: "bg-success-weak text-success-text",
  RETIRED: "bg-danger-weak text-danger-text",
};

/** The generate act's typed refusal → the localized message (the
 * honest code vocabulary: the 404 tenant-not-found + the two 422
 * shapes; everything else walks the house localizedApiError). */
function referralActError(
  d: ReturnType<typeof getDictionary>,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "REFERRAL_TENANT_NOT_FOUND":
      return d.referralsErrTenantNotFound;
    case "REFERRAL_CODE_CONFIG_INVALID":
      return d.referralsErrCodeConfig;
    case "REFERRAL_CONSOLE_INVALID":
      return d.referralsErrConsoleInvalid;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function PlatformReferralsBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly ReferralConsoleRegisterRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tenantId, setTenantId] = useState("");
  const [label, setLabel] = useState("");
  const [maxRedemptions, setMaxRedemptions] = useState("");
  const [actError, setActError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await bffFetch<readonly ReferralConsoleRegisterRow[]>(
      "platform/growth/referrals",
    );
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  /** The client-side typed floor (the console's own belt — the API's
   * zod + service floors are the braces): a well-formed uuid, a label
   * within its 120-char cap, and an absent-or-whole ≥1 redemption cap. */
  function generate(): void {
    const tenant = tenantId.trim();
    if (
      tenant === "" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tenant)
    ) {
      setActError(d.referralsErrConsoleInvalid);
      return;
    }
    const trimmedLabel = label.trim();
    if (trimmedLabel.length > 120) {
      setActError(d.referralsErrConsoleInvalid);
      return;
    }
    let cap: number | null = null;
    const trimmedCap = maxRedemptions.trim();
    if (trimmedCap !== "") {
      const parsed = Number.parseInt(trimmedCap, 10);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setActError(d.referralsErrConsoleInvalid);
        return;
      }
      cap = parsed;
    }
    setBusy(true);
    setActError(null);
    // The body passes as the OBJECT — bffFetch owns the JSON encoding
    // (the house law).
    void (async () => {
      const result = await bffFetch<unknown>("platform/growth/referrals", {
        method: "POST",
        body: {
          tenantId: tenant,
          label: trimmedLabel === "" ? null : trimmedLabel,
          maxRedemptions: cap,
        },
      });
      setBusy(false);
      if (result.ok) {
        toast({ tone: "success", title: d.referralsGenerateDone });
        setTenantId("");
        setLabel("");
        setMaxRedemptions("");
        await load();
      } else {
        setActError(referralActError(d, result.error, result.retryAfterSeconds));
      }
    })();
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.referralsBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.referralsBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.referralsBoardIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.referralsLoading}</p>
        ) : rows.length === 0 ? (
          <InfoNotice>{d.referralsEmpty}</InfoNotice>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.referralsColCode}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColTenant}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColLabel}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColMax}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColCount}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColBalance}</th>
                  <th className="px-2 py-1 text-start">{d.referralsColCreated}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td dir="ltr" className="px-2 py-1 font-medium text-gray-900">
                      {row.code}
                    </td>
                    <td dir="ltr" className="px-2 py-1 font-mono text-xs text-gray-600">
                      {row.tenantId}
                    </td>
                    <td className="px-2 py-1 text-gray-700">{row.label ?? "—"}</td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASSES[row.status]}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.maxRedemptions ?? d.referralsUnlimited}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.redemptionCount}
                    </td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">
                      {row.creditBalance}
                    </td>
                    <td className="px-2 py-1 text-xs text-gray-600">
                      {formatDateTime(row.createdAt, locale)}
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
        aria-label={d.referralsGenerateTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.referralsGenerateTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input
            id="referral-tenant-id"
            label={d.referralsTenantLabel}
            type="text"
            value={tenantId}
            onValueChange={setTenantId}
            placeholder="00000000-0000-0000-0000-000000000000"
          />
          <Input
            id="referral-label"
            label={d.referralsLabelLabel}
            type="text"
            value={label}
            onValueChange={setLabel}
          />
          <Input
            id="referral-max"
            label={d.referralsMaxLabel}
            type="text"
            value={maxRedemptions}
            onValueChange={setMaxRedemptions}
            placeholder="10"
          />
          <Button variant="primary" disabled={busy} onClick={generate}>
            {d.referralsGenerateAct}
          </Button>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
        </div>
      </section>
    </div>
  );
}
