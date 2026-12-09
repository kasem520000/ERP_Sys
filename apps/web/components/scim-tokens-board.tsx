"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the SCIM token
 * console (the 055 api-keys console's class verbatim — the DATA-SLOT
 * law: the register rows render VERBATIM; the tokenPrefix is the only
 * display fragment of the credential).
 *
 * THE SEALED-TOKEN LAW: the raw token (`erp_scim_` + 256 bits
 * base64url) returns EXACTLY ONCE on the issuance/rotation — the ONE-TIME
 * REVEAL dialog shows it with a copy affordance; it is never stored
 * client-side beyond the dialog session; the ONLY stored form is the
 * SHA-256 hash (rendered never). The revoke is the honest terminal (the
 * row survives as frozen evidence); this register has NO delete.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { ScimIssuanceView, ScimTokenRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function ScimTokensBoard({
  locale,
  initialTokens,
  tokensError,
  canManage,
}: {
  locale: Locale;
  initialTokens: readonly ScimTokenRowView[];
  tokensError: string | null;
  /** identity.scim — the console family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [tokens, setTokens] = useState<readonly ScimTokenRowView[]>(initialTokens);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(tokensError);

  // The issue dialog.
  const [issueOpen, setIssueOpen] = useState(false);
  const [tokenName, setTokenName] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);

  // THE ONE-TIME REVEAL (the sealed-token law).
  const [reveal, setReveal] = useState<ScimIssuanceView | null>(null);

  // The rotation pair + the revoke confirm.
  const [rotateRow, setRotateRow] = useState<ScimTokenRowView | null>(null);
  const [rotateBusy, setRotateBusy] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [revokeRow, setRevokeRow] = useState<ScimTokenRowView | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const result = await bffFetch<{ tokens: readonly ScimTokenRowView[] }>(
      "identity/federation/scim/tokens",
    );
    if (result.ok) {
      setTokens(result.data.tokens);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmIssue(): Promise<void> {
    if (tokenName.trim().length < 1) {
      setIssueError(d.errorsValidation);
      return;
    }
    setIssueBusy(true);
    setIssueError(null);
    const result = await bffFetch<ScimIssuanceView>("identity/federation/scim/tokens", {
      method: "POST",
      body: {
        name: tokenName.trim(),
        ...(expiresAt.trim() === "" ? {} : { expiresAt: new Date(expiresAt.trim()).toISOString() }),
      },
    });
    setIssueBusy(false);
    if (!result.ok) {
      setIssueError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setTokens((rows) => [result.data.token, ...rows]);
    setIssueOpen(false);
    setTokenName("");
    setExpiresAt("");
    // THE ONE-TIME REVEAL — the raw token shows exactly here, never again.
    setReveal(result.data);
    toast({ tone: "success", title: d.scimTokIssueToast });
    router.refresh();
  }

  async function confirmRotate(): Promise<void> {
    if (rotateRow === null) return;
    setRotateBusy(true);
    setRotateError(null);
    const result = await bffFetch<ScimIssuanceView>(
      `identity/federation/scim/tokens/${rotateRow.id}/rotate`,
      { method: "POST", body: { name: rotateRow.name } },
    );
    setRotateBusy(false);
    if (!result.ok) {
      setRotateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    await refresh();
    setRotateRow(null);
    setReveal(result.data);
    toast({ tone: "success", title: d.scimTokRotateToast });
    router.refresh();
  }

  async function confirmRevoke(): Promise<void> {
    if (revokeRow === null) return;
    setRevokeBusy(true);
    setRevokeError(null);
    const result = await bffFetch<{ revoked: boolean }>(
      `identity/federation/scim/tokens/${revokeRow.id}/revoke`,
      { method: "POST", body: {} },
    );
    setRevokeBusy(false);
    if (!result.ok) {
      setRevokeError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    await refresh();
    setRevokeRow(null);
    toast({ tone: "success", title: d.scimTokRevokeToast });
    router.refresh();
  }

  const columns = [
    {
      id: "name",
      header: { ar: d.scimTokColName, en: d.scimTokColName },
      accessor: (row: ScimTokenRowView) => row.name,
      sortable: true,
    },
    {
      id: "tokenPrefix",
      header: { ar: d.scimTokColPrefix, en: d.scimTokColPrefix },
      accessor: (row: ScimTokenRowView) => row.tokenPrefix,
      mono: true,
      render: (row: ScimTokenRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.tokenPrefix}…</code>
      ),
    },
    {
      id: "rotatedFrom",
      header: { ar: d.scimTokColRotatedFrom, en: d.scimTokColRotatedFrom },
      accessor: (row: ScimTokenRowView) => row.rotatedFrom ?? "",
      render: (row: ScimTokenRowView) =>
        row.rotatedFrom === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <code dir="ltr" className="font-mono text-xs">{row.rotatedFrom.slice(0, 8)}</code>
        ),
    },
    {
      id: "expiresAt",
      header: { ar: d.scimTokColExpires, en: d.scimTokColExpires },
      accessor: (row: ScimTokenRowView) => row.expiresAt ?? "",
      sortable: true,
      render: (row: ScimTokenRowView) =>
        row.expiresAt === null ? (
          <span className="text-gray-500">{d.scimTokNeverExpires}</span>
        ) : (
          formatDateTime(row.expiresAt, locale)
        ),
    },
    {
      id: "lastUsedAt",
      header: { ar: d.scimTokColLastUsed, en: d.scimTokColLastUsed },
      accessor: (row: ScimTokenRowView) => row.lastUsedAt ?? "",
      sortable: true,
      render: (row: ScimTokenRowView) =>
        row.lastUsedAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.lastUsedAt, locale)
        ),
    },
    {
      id: "revokedAt",
      header: { ar: d.scimTokColState, en: d.scimTokColState },
      accessor: (row: ScimTokenRowView) => row.revokedAt ?? "",
      sortable: true,
      render: (row: ScimTokenRowView) =>
        row.revokedAt === null ? (
          <Badge tone="primary">{d.scimTokStateActive}</Badge>
        ) : (
          <Badge>{d.scimTokStateRevoked}</Badge>
        ),
    },
    {
      id: "createdAt",
      header: { ar: d.scimTokColCreated, en: d.scimTokColCreated },
      accessor: (row: ScimTokenRowView) => row.createdAt,
      sortable: true,
      render: (row: ScimTokenRowView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    {
      id: "rotate",
      label: d.scimTokActRotate,
      onSelect: (row: ScimTokenRowView) => {
        setRotateRow(row);
      },
    },
    {
      id: "revoke",
      label: d.scimTokActRevoke,
      onSelect: (row: ScimTokenRowView) => {
        setRevokeRow(row);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.scimTokSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.scimTokTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setIssueOpen(true)}>
              {d.scimTokIssueButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...tokens]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.scimTokEmptyTitle,
              description: d.scimTokEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The issue dialog. */}
      <Dialog
        open={issueOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIssueOpen(false);
            setIssueError(null);
          }
        }}
        title={d.scimTokIssueTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.scimTokFieldName}
            value={tokenName}
            onValueChange={(value) => setTokenName(value)}
          />
          <Input
            label={d.scimTokFieldExpires}
            type="text"
            value={expiresAt}
            onValueChange={(value) => setExpiresAt(value)}
          />
          <p className="text-xs text-gray-500">{d.scimTokExpiresHint}</p>
          {issueError !== null ? <ErrorNotice>{issueError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIssueOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmIssue()} loading={issueBusy}>
              {d.scimTokIssueConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* THE ONE-TIME REVEAL — the raw token shows exactly once (the
          sealed-token law); the copy affordance copies it verbatim. */}
      <Dialog
        open={reveal !== null}
        onOpenChange={(open) => {
          if (!open) setReveal(null);
        }}
        title={d.scimTokRevealTitle}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.scimTokRevealBody}</p>
          <pre
            dir="ltr"
            className="max-h-40 overflow-auto rounded-md border border-subtle bg-surface-card p-3 font-mono text-xs text-gray-900"
          >
            {reveal === null ? "" : reveal.rawToken}
          </pre>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                if (reveal !== null) {
                  void navigator.clipboard.writeText(reveal.rawToken);
                  toast({ tone: "success", title: d.scimTokCopyToast });
                }
              }}
            >
              {d.scimTokCopyButton}
            </Button>
            <Button onClick={() => setReveal(null)}>{d.scimTokRevealDone}</Button>
          </div>
        </div>
      </Dialog>

      {/* The rotation pair confirm. */}
      <Dialog
        open={rotateRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRotateRow(null);
            setRotateError(null);
          }
        }}
        title={d.scimTokRotateTitle}
        description={
          rotateRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{rotateRow.tokenPrefix}…</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.scimTokRotateBody}</p>
          {rotateError !== null ? <ErrorNotice>{rotateError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRotateRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmRotate()} loading={rotateBusy}>
              {d.scimTokRotateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The revoke confirm (the honest terminal). */}
      <Dialog
        open={revokeRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeRow(null);
            setRevokeError(null);
          }
        }}
        title={d.scimTokRevokeTitle}
        description={
          revokeRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{revokeRow.tokenPrefix}…</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.scimTokRevokeBody}</p>
          {revokeError !== null ? <ErrorNotice>{revokeError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRevokeRow(null)}>
              {d.commonCancel}
            </Button>
            <Button variant="danger" onClick={() => void confirmRevoke()} loading={revokeBusy}>
              {d.scimTokRevokeConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
