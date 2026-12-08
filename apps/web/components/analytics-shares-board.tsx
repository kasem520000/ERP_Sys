"use client";

/**
 * PHASE-057 (W-127 — T-12, CR-27): the shares register board — the FULL
 * register face the W-126 boards wave deferred to this wave:
 *
 * - THE REGISTER (the DATA-SLOT law): the RS- rows render VERBATIM — the
 *   definition binding, the locale, the expiry axis, the honest revoked
 *   terminal; the token hash is NEVER rendered (not exposable material —
 *   the plaintext rode exactly once at issuance);
 * - THE REVOKE act — the honest idempotent terminal (a revoked share
 *   re-revokes to itself; the register carries NO delete — an access
 *   artifact is frozen evidence);
 * - the runtime EXPIRED reading is honest (expiresAt < now renders the
 *   expired badge — never a stored transition, the 0170 law).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Dialog, useToast, type DataTableSort } from "@erp/ui";

import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ReportShareRowView } from "../lib/api-types";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function AnalyticsSharesBoard({
  locale,
  shares,
  definitionNames,
  canRevoke,
}: {
  locale: Locale;
  shares: readonly ReportShareRowView[];
  /** The definition-name map (best-effort — the mono id renders when the
   * caller lacks the builder register's read). */
  definitionNames: Record<string, string>;
  /** analytics.shares — the revoke act's gate (the owner-template class). */
  canRevoke: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();

  const [rows, setRows] = useState<readonly ReportShareRowView[]>(shares);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<ReportShareRowView | null>(null);

  async function revokeShare(): Promise<void> {
    if (revoking === null) return;
    setBusyId(revoking.id);
    try {
      const result = await bffFetch<ReportShareRowView>(
        `analytics/shares/${revoking.id}/revoke`,
        { method: "POST" },
      );
      if (result.ok) {
        setRows((current) => current.map((r) => (r.id === revoking.id ? result.data : r)));
        toast({ tone: "success", title: d.analyticsSharesRevoked });
        setRevoking(null);
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  const now = Date.now();

  function stateBadge(row: ReportShareRowView): JSX.Element {
    if (row.revokedAt !== null) {
      return <Badge>{d.analyticsSharesStateRevoked}</Badge>;
    }
    if (Date.parse(row.expiresAt) <= now) {
      return <Badge>{d.analyticsSharesStateExpired}</Badge>;
    }
    return <Badge tone="primary">{d.analyticsSharesStateActive}</Badge>;
  }

  const columns = [
    {
      id: "shareNo",
      header: { ar: d.analyticsSharesColNo, en: d.analyticsSharesColNo },
      accessor: (row: ReportShareRowView) => row.shareNo,
      render: (row: ReportShareRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.shareNo}</span>
      ),
    },
    {
      id: "definition",
      header: { ar: d.analyticsSharesColDefinition, en: d.analyticsSharesColDefinition },
      accessor: (row: ReportShareRowView) => definitionNames[row.definitionId] ?? row.definitionId,
      render: (row: ReportShareRowView) => {
        const name = definitionNames[row.definitionId];
        return name !== undefined ? (
          <span>{name}</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">{row.definitionId}</span>
        );
      },
    },
    {
      id: "locale",
      header: { ar: d.analyticsSharesColLocale, en: d.analyticsSharesColLocale },
      accessor: (row: ReportShareRowView) => row.locale,
      render: (row: ReportShareRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.locale}</span>
      ),
    },
    {
      id: "state",
      header: { ar: d.analyticsSharesColState, en: d.analyticsSharesColState },
      accessor: (row: ReportShareRowView) =>
        row.revokedAt !== null ? "REVOKED" : Date.parse(row.expiresAt) <= now ? "EXPIRED" : "ACTIVE",
      render: stateBadge,
    },
    {
      id: "expiresAt",
      header: { ar: d.analyticsSharesColExpires, en: d.analyticsSharesColExpires },
      accessor: (row: ReportShareRowView) => row.expiresAt,
      sortable: true,
      render: (row: ReportShareRowView) => (
        <span className="text-xs">{formatDateTime(row.expiresAt, locale)}</span>
      ),
    },
    {
      id: "revokedAt",
      header: { ar: d.analyticsSharesColRevoked, en: d.analyticsSharesColRevoked },
      accessor: (row: ReportShareRowView) => row.revokedAt ?? "",
      render: (row: ReportShareRowView) =>
        row.revokedAt === null ? (
          <span className="text-muted-foreground text-xs">—</span>
        ) : (
          <span className="text-xs">{formatDateTime(row.revokedAt, locale)}</span>
        ),
    },
    {
      id: "createdAt",
      header: { ar: d.analyticsSharesColCreatedAt, en: d.analyticsSharesColCreatedAt },
      accessor: (row: ReportShareRowView) => row.createdAt,
      sortable: true,
      render: (row: ReportShareRowView) => (
        <span className="text-xs">{formatDateTime(row.createdAt, locale)}</span>
      ),
    },
  ];

  const rowActions = canRevoke
    ? [
        {
          id: "revoke",
          label: d.analyticsSharesRevokeAction,
          onSelect: (row: ReportShareRowView) => setRevoking(row),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}
      <Card title={d.analyticsSharesTitle} description={d.analyticsSharesSubtitle}>
        <DataTable
          columns={columns}
          rows={[...rows]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions}
          empty={{
            title: d.analyticsSharesEmptyTitle,
            description: d.analyticsSharesEmptyDescription,
          }}
        />
      </Card>

      {/* -- the revoke confirm (the honest idempotent terminal) -------- */}
      <Dialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        title={d.analyticsSharesRevokeTitle}
      >
        <p className="text-sm">{d.analyticsSharesRevokeBody}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRevoking(null)}>
            {d.commonCancel}
          </Button>
          <Button variant="danger" disabled={busyId !== null} onClick={() => void revokeShare()}>
            {d.analyticsSharesRevokeConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
