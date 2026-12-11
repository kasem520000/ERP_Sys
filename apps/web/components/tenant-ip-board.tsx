"use client";

/**
 * PHASE-059 (W-168 — T-16, D-19, dated 2026-12-11) — THE TENANT
 * SESSION-PLANE IP ALLOWLIST BOARD (the tenant-owner security surface
 * over the 0200 register): the current entries rendered verbatim (the
 * register's own deterministic order — created_at, then the IP), the
 * one-exact-IP-per-line editor (the 055 api-keys allowlist editor
 * pattern verbatim), and THE PUT REPLACEMENT ACT (the whole list in ONE
 * transaction — the empty submission is the honest allow-all reset).
 *
 * THE EXACT-MATCH LAW (D-19's own letter): the empty list = allow-all
 * (the optional plane); a non-empty list requires the session request's
 * source IP to match one entry EXACTLY — CIDR is refused at the API's
 * zod floor (never a silent parse) and the editor renders the law in
 * the hint. THE LOCKOUT FOOTNOTE: a list that omits the operator's own
 * current address 403s the whole session plane — the recovery path is
 * the documented runbook act (docs/operations/WAF_DDOS_RUNBOOK.md §3).
 *
 * Permission-gated on tenancy.ip_allowlist.manage (the 0158
 * integration-admin class: owner only — the server enforces; the board
 * renders the gate's verdict). Every replacement audited server-side
 * (`tenancy.ip_allowlist_replaced`, the before/after pair).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, Textarea } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedTenancyIpError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

/** Hand-written wire type (ADR-0003): GET/PUT tenancy/ip-allowlist. */
export interface TenantIpAllowlistWire {
  tenantId: string;
  ips: readonly string[];
}

/** The editor's client-side shape floor (the API's zod floor is the law;
 * this is the editor's own courtesy hint, never the enforcer). */
const EXACT_IP_LINE = /^\s*(\d{1,3}(\.\d{1,3}){3}|[0-9A-Fa-f:]{2,45})\s*$/;

export function TenantIpBoard({
  locale,
  initial,
  canManage,
}: {
  locale: Locale;
  initial: TenantIpAllowlistWire;
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const [ips, setIps] = useState<readonly string[]>(initial.ips);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(): Promise<void> {
    // One exact IP per line — blank lines drop; the editor never
    // rewrites what the operator typed (the API's zod floor is the law).
    const lines = draft
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
    const malformed = lines.find((line) => !EXACT_IP_LINE.test(line));
    if (malformed !== undefined) {
      setError(formatMessage(d.tenantIpAllowlistErrLiteral, { entry: malformed }));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await bffFetch<TenantIpAllowlistWire>("tenancy/ip-allowlist", {
      method: "PUT",
      body: { ips: lines },
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedTenancyIpError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setIps(result.data.ips);
    setDraft("");
    setNotice(
      result.data.ips.length === 0
        ? d.tenantIpAllowlistSavedEmptyToast
        : formatMessage(d.tenantIpAllowlistSavedToast, { count: result.data.ips.length }),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-gray-600">{d.tenantIpAllowlistSubtitle}</p>

      <Card title={d.tenantIpAllowlistCurrentTitle}>
        <div className="flex flex-col gap-3">
          {ips.length === 0 ? (
            <InfoNotice>{d.tenantIpAllowlistEmpty}</InfoNotice>
          ) : (
            <ul className="flex flex-wrap gap-2" dir="ltr">
              {ips.map((ip) => (
                <li
                  key={ip}
                  className="rounded-sm border border-subtle bg-gray-100 px-2 py-1 font-mono text-sm text-gray-900"
                >
                  {ip}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-gray-600">
            {formatMessage(d.tenantIpAllowlistEntryCount, { count: ips.length })}
          </p>
        </div>
      </Card>

      <Card title={d.tenantIpAllowlistEditorTitle}>
        <div className="flex flex-col gap-3">
          <Textarea
            id="tenant-ip-allowlist-draft"
            label={d.tenantIpAllowlistEditorLabel}
            hint={d.tenantIpAllowlistEditorHint}
            value={draft}
            onValueChange={setDraft}
            rows={5}
            disabled={!canManage}
            placeholder={"203.0.113.7\n2001:db8::1"}
          />
          <span className="flex items-center gap-2">
            <Button onClick={() => void save()} loading={busy} disabled={!canManage}>
              {d.tenantIpAllowlistSaveAction}
            </Button>
            {ips.length > 0 && canManage ? (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setDraft("");
                  setError(null);
                  setNotice(null);
                }}
              >
                {d.tenantIpAllowlistClearDraftAction}
              </Button>
            ) : null}
          </span>
          {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
          {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
          {!canManage ? <ErrorNotice>{d.tenantIpAllowlistGateNotice}</ErrorNotice> : null}
        </div>
      </Card>

      <InfoNotice>{d.tenantIpAllowlistFootnote}</InfoNotice>
    </div>
  );
}
