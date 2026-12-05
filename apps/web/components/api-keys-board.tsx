"use client";

/**
 * PHASE-055 (W-91 — T-11, D-15, dated 2026-12-05) — the API-key manager
 * board (PAGE_ARCHETYPES §2 List+Search, the 054 board conventions — the
 * DATA-SLOT law: the register rows render VERBATIM, zero client-side
 * recomputation). THE SHOW-ONCE LAW (INV-040): the raw key exists exactly
 * once on the issue/rotation response — the warning reveal panel is the
 * ONLY surface it ever appears on; dismissed, it is gone forever (stored
 * as its SHA-256 hash only — the register renders the display prefix).
 *
 * THE SCOPE PICKER (D-07's privilege floor): the picker offers exactly
 * the issuing principal's OWN permission set (the session's resolved
 * permissions — a key can never hold a scope its issuer lacks; the
 * server re-asserts the floor on every write, the UI hint names it).
 *
 * THE ALLOWLIST EDITOR (D-10's exact-match law): one IP literal per line
 * — the empty list = allow-all; a non-empty list = the source must match
 * an entry EXACTLY (CIDR deliberately not shipped, the zod v4 union floor
 * on the server; the editor never invents a parse).
 *
 * THE USAGE PANEL (the W-85 counters' DATA-SLOT read): the tier's
 * effective pair + the ledger windows VERBATIM — never a recomputed
 * sum on the client.
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  Input,
  Select,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiKeyRegisterRow,
  ApiKeyShowOnceResult,
  ApiKeyUsageView,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  localizedName,
  localizedApiKeyStatus,
  localizedApiPlatformError,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice } from "./notices";

type Tier = "STARTER" | "BUSINESS" | "ENTERPRISE";

function tierLabel(d: ReturnType<typeof getDictionary>, tier: Tier): string {
  if (tier === "STARTER") return d.apiKeysTierStarter;
  if (tier === "ENTERPRISE") return d.apiKeysTierEnterprise;
  return d.apiKeysTierBusiness;
}

/** The scoped checkbox list (the privilege floor's own picker shape). */
function ScopePicker({
  available,
  selected,
  onToggle,
  ariaLabel,
}: {
  available: readonly string[];
  selected: ReadonlySet<string>;
  onToggle: (scope: string) => void;
  ariaLabel: string;
}): JSX.Element {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="max-h-72 overflow-y-auto rounded-md border border-subtle bg-surface-card p-3 space-y-1"
    >
      {available.map((scope) => (
        <div key={scope} className="flex items-center">
          <Checkbox
            label={<span className="font-mono text-xs" dir="ltr">{scope}</span>}
            checked={selected.has(scope)}
            onCheckedChange={() => onToggle(scope)}
          />
        </div>
      ))}
      {available.length === 0 ? (
        <p className="text-sm text-gray-600">—</p>
      ) : null}
    </div>
  );
}

export function ApiKeysBoard({
  locale,
  initialKeys,
  keysError,
  canManage,
  canRotate,
  canManageScopes,
  canManageAllowlists,
  canViewUsage,
  sessionPermissions,
}: {
  locale: Locale;
  initialKeys: readonly ApiKeyRegisterRow[];
  keysError: string | null;
  /** api.keys.manage — the issue + revoke family's gate. */
  canManage: boolean;
  /** api.keys.rotate — the successor pair's own gate. */
  canRotate: boolean;
  /** api.scopes.manage — the scope picker's edit family. */
  canManageScopes: boolean;
  /** api.allowlists.manage — the exact-IP editor's gate. */
  canManageAllowlists: boolean;
  /** api.usage.view — the counters' DATA-SLOT read. */
  canViewUsage: boolean;
  /** The issuing principal's own permission set (the picker's source — D-07). */
  sessionPermissions: readonly string[];
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [keys, setKeys] = useState<readonly ApiKeyRegisterRow[]>(initialKeys);
  const [sort, setSort] = useState<DataTableSort[]>([]);

  // The issue dialog (the show-once reveal is the response's own face).
  const [issueOpen, setIssueOpen] = useState(false);
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [tier, setTier] = useState<Tier>("BUSINESS");
  const [expiresAt, setExpiresAt] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [issueBusy, setIssueBusy] = useState(false);
  const [issueError, setIssueError] = useState<string | null>(null);

  // The show-once reveal (INV-040 — dismissed, gone forever).
  const [revealed, setRevealed] = useState<ApiKeyShowOnceResult | null>(null);
  const [revealedCopied, setRevealedCopied] = useState(false);

  // The rotation confirm (the successor pair inherits name/scopes/expiry —
  // the server's own law; the dialog names it).
  const [rotateRow, setRotateRow] = useState<ApiKeyRegisterRow | null>(null);
  const [rotateBusy, setRotateBusy] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  // The revocation confirm (immediate, danger).
  const [revokeRow, setRevokeRow] = useState<ApiKeyRegisterRow | null>(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // The scope editor (the same picker, preloaded with the row's own set).
  const [scopesRow, setScopesRow] = useState<ApiKeyRegisterRow | null>(null);
  const [scopesPicked, setScopesPicked] = useState<ReadonlySet<string>>(new Set());
  const [scopesBusy, setScopesBusy] = useState(false);
  const [scopesError, setScopesError] = useState<string | null>(null);

  // The allowlist editor (one exact IP per line — the empty list = allow-all).
  const [allowlistRow, setAllowlistRow] = useState<ApiKeyRegisterRow | null>(null);
  const [allowlistText, setAllowlistText] = useState("");
  const [allowlistBusy, setAllowlistBusy] = useState(false);
  const [allowlistError, setAllowlistError] = useState<string | null>(null);

  // The usage panel (the counters' DATA-SLOT read).
  const [usageRow, setUsageRow] = useState<ApiKeyRegisterRow | null>(null);
  const [usage, setUsage] = useState<ApiKeyUsageView | null>(null);
  const [usageBusy, setUsageBusy] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);

  // The privilege floor's own source — the issuing principal's set, sorted.
  const availableScopes = useMemo(
    () => [...new Set(sessionPermissions)].sort(),
    [sessionPermissions],
  );

  async function copyRaw(): Promise<void> {
    if (revealed === null) return;
    try {
      await navigator.clipboard.writeText(revealed.rawKey);
      setRevealedCopied(true);
    } catch {
      setIssueError(d.errorsGeneric);
    }
  }

  function togglePicked(scope: string): void {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(scope)) {
        next.delete(scope);
      } else {
        next.add(scope);
      }
      return next;
    });
  }

  function toggleScopesPicked(scope: string): void {
    setScopesPicked((prev) => {
      const next = new Set(prev);
      if (next.has(scope)) {
        next.delete(scope);
      } else {
        next.add(scope);
      }
      return next;
    });
  }

  async function confirmIssue(): Promise<void> {
    if (name.trim() === "") {
      setIssueError(d.apiKeysErrNameRequired);
      return;
    }
    if (picked.size === 0) {
      setIssueError(d.apiKeysErrScopesRequired);
      return;
    }
    setIssueBusy(true);
    setIssueError(null);
    const result = await bffFetch<ApiKeyShowOnceResult>("platform/api-keys", {
      method: "POST",
      body: {
        name: name.trim(),
        nameAr: nameAr.trim() === "" ? undefined : nameAr.trim(),
        scopes: [...picked],
        rateLimitTier: tier,
        expiresAt: expiresAt.trim() === "" ? undefined : expiresAt.trim(),
        description: description.trim() === "" ? undefined : description.trim(),
        descriptionAr: descriptionAr.trim() === "" ? undefined : descriptionAr.trim(),
      },
    });
    setIssueBusy(false);
    if (!result.ok) {
      setIssueError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setKeys((rows) => [result.data.key, ...rows]);
    setIssueOpen(false);
    setName("");
    setNameAr("");
    setDescription("");
    setDescriptionAr("");
    setTier("BUSINESS");
    setExpiresAt("");
    setPicked(new Set());
    setRevealed(result.data);
    setRevealedCopied(false);
    toast({ tone: "success", title: d.apiKeysIssueToast });
    router.refresh();
  }

  async function confirmRotate(): Promise<void> {
    if (rotateRow === null) return;
    setRotateBusy(true);
    setRotateError(null);
    const result = await bffFetch<ApiKeyShowOnceResult>(
      `platform/api-keys/${rotateRow.id}/rotate`,
      { method: "POST", body: {} },
    );
    setRotateBusy(false);
    if (!result.ok) {
      setRotateError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setKeys((rows) => [
      result.data.key,
      ...rows.filter((row) => row.id !== rotateRow.id && row.id !== result.data.key.id),
    ]);
    setRotateRow(null);
    setRevealed(result.data);
    setRevealedCopied(false);
    toast({ tone: "success", title: d.apiKeysRotateToast });
    router.refresh();
  }

  async function confirmRevoke(): Promise<void> {
    if (revokeRow === null) return;
    setRevokeBusy(true);
    setRevokeError(null);
    const result = await bffFetch<{ revoked: string }>(
      `platform/api-keys/${revokeRow.id}/revoke`,
      { method: "POST", body: {} },
    );
    setRevokeBusy(false);
    if (!result.ok) {
      setRevokeError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setKeys((rows) =>
      rows.map((row) =>
        row.id === revokeRow.id
          ? { ...row, status: "REVOKED" as const }
          : row,
      ),
    );
    setRevokeRow(null);
    toast({ tone: "success", title: d.apiKeysRevokeToast });
    router.refresh();
  }

  async function openAllowlist(row: ApiKeyRegisterRow): Promise<void> {
    setAllowlistRow(row);
    setAllowlistError(null);
    const result = await bffFetch<{ keyId: string; ips: readonly string[] }>(
      `platform/api-keys/${row.id}/allowlist`,
    );
    if (!result.ok) {
      setAllowlistText("");
      setAllowlistError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setAllowlistText(result.data.ips.join("\n"));
  }

  async function confirmAllowlist(): Promise<void> {
    if (allowlistRow === null) return;
    const ips = allowlistText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
    setAllowlistBusy(true);
    setAllowlistError(null);
    const result = await bffFetch<{ keyId: string; ips: readonly string[] }>(
      `platform/api-keys/${allowlistRow.id}/allowlist`,
      { method: "PUT", body: { ips } },
    );
    setAllowlistBusy(false);
    if (!result.ok) {
      setAllowlistError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setAllowlistRow(null);
    toast({ tone: "success", title: d.apiKeysAllowlistToast });
    router.refresh();
  }

  async function openUsage(row: ApiKeyRegisterRow): Promise<void> {
    setUsageRow(row);
    setUsage(null);
    setUsageError(null);
    setUsageBusy(true);
    const result = await bffFetch<ApiKeyUsageView>(`platform/api-keys/${row.id}/usage`);
    setUsageBusy(false);
    if (!result.ok) {
      setUsageError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setUsage(result.data);
  }

  async function confirmScopes(): Promise<void> {
    if (scopesRow === null) return;
    if (scopesPicked.size === 0) {
      setScopesError(d.apiKeysErrScopesRequired);
      return;
    }
    setScopesBusy(true);
    setScopesError(null);
    const result = await bffFetch<ApiKeyRegisterRow>(
      `platform/api-keys/${scopesRow.id}/scopes`,
      { method: "PUT", body: { scopes: [...scopesPicked] } },
    );
    setScopesBusy(false);
    if (!result.ok) {
      setScopesError(localizedApiPlatformError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setKeys((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    setScopesRow(null);
    toast({ tone: "success", title: d.apiKeysScopesToast });
    router.refresh();
  }

  const columns = [
    {
      id: "keyNo",
      header: { ar: d.apiKeysColKeyNo, en: d.apiKeysColKeyNo },
      accessor: (row: ApiKeyRegisterRow) => row.keyNo,
      mono: true,
      sortable: true,
      width: "8rem",
    },
    {
      id: "name",
      header: { ar: d.apiKeysColName, en: d.apiKeysColName },
      accessor: (row: ApiKeyRegisterRow) => localizedName(row.name, row.nameAr, locale),
      sortable: true,
    },
    {
      id: "keyPrefix",
      header: { ar: d.apiKeysColPrefix, en: d.apiKeysColPrefix },
      accessor: (row: ApiKeyRegisterRow) => row.keyPrefix,
      mono: true,
      render: (row: ApiKeyRegisterRow) => (
        <code dir="ltr" className="font-mono text-xs">{row.keyPrefix}</code>
      ),
    },
    {
      id: "tier",
      header: { ar: d.apiKeysColTier, en: d.apiKeysColTier },
      accessor: (row: ApiKeyRegisterRow) => tierLabel(d, row.rateLimitTier),
      sortable: true,
    },
    {
      id: "scopes",
      header: { ar: d.apiKeysColScopes, en: d.apiKeysColScopes },
      accessor: (row: ApiKeyRegisterRow) => String(row.scopes.length),
      render: (row: ApiKeyRegisterRow) => (
        <Badge mono>{row.scopes.length}</Badge>
      ),
    },
    {
      id: "status",
      header: { ar: d.apiKeysColStatus, en: d.apiKeysColStatus },
      accessor: (row: ApiKeyRegisterRow) => localizedApiKeyStatus(d, row.status),
      sortable: true,
      render: (row: ApiKeyRegisterRow) =>
        row.status === "ACTIVE" ? (
          <Badge tone="primary">{d.apiKeysStatusActive}</Badge>
        ) : (
          <Badge>{d.apiKeysStatusRevoked}</Badge>
        ),
    },
    {
      id: "expiresAt",
      header: { ar: d.apiKeysColExpiresAt, en: d.apiKeysColExpiresAt },
      accessor: (row: ApiKeyRegisterRow) =>
        row.expiresAt === null ? d.apiKeysExpiresNever : row.expiresAt,
      sortable: true,
      render: (row: ApiKeyRegisterRow) =>
        row.expiresAt === null ? (
          <span className="text-gray-500">{d.apiKeysExpiresNever}</span>
        ) : (
          formatDateTime(row.expiresAt, locale)
        ),
    },
    {
      id: "lastUsedAt",
      header: { ar: d.apiKeysColLastUsedAt, en: d.apiKeysColLastUsedAt },
      accessor: (row: ApiKeyRegisterRow) => row.lastUsedAt ?? "",
      sortable: true,
      render: (row: ApiKeyRegisterRow) => formatDateTime(row.lastUsedAt, locale),
    },
    {
      id: "createdAt",
      header: { ar: d.apiKeysColCreatedAt, en: d.apiKeysColCreatedAt },
      accessor: (row: ApiKeyRegisterRow) => row.createdAt,
      sortable: true,
      render: (row: ApiKeyRegisterRow) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    ...(canRotate
      ? [
          {
            id: "rotate",
            label: d.apiKeysRotateButton,
            onSelect: (row: ApiKeyRegisterRow) => {
              // The server's own pair law is the authority (a REVOKED key
              // refuses typed API_KEY_ROTATION_PAIR_INVALID on confirm) —
              // the dialog never invents a client-side state rule.
              setRotateError(null);
              setRotateRow(row);
            },
          },
        ]
      : []),
    ...(canManage
      ? [
          {
            id: "revoke",
            label: d.apiKeysRevokeButton,
            danger: true,
            onSelect: (row: ApiKeyRegisterRow) => {
              setRevokeError(null);
              setRevokeRow(row);
            },
          },
        ]
      : []),
    ...(canManageScopes
      ? [
          {
            id: "scopes",
            label: d.apiKeysScopesButton,
            onSelect: (row: ApiKeyRegisterRow) => {
              setScopesError(null);
              setScopesPicked(new Set(row.scopes));
              setScopesRow(row);
            },
          },
        ]
      : []),
    ...(canManageAllowlists
      ? [
          {
            id: "allowlist",
            label: d.apiKeysAllowlistButton,
            onSelect: (row: ApiKeyRegisterRow) => {
              void openAllowlist(row);
            },
          },
        ]
      : []),
    ...(canViewUsage
      ? [
          {
            id: "usage",
            label: d.apiKeysUsageButton,
            onSelect: (row: ApiKeyRegisterRow) => {
              void openUsage(row);
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.apiKeysSubtitle}</p>

      {keysError !== null ? <ErrorNotice>{keysError}</ErrorNotice> : null}

      {revealed !== null ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text"
        >
          <p className="font-semibold">{d.apiKeysShowOnceTitle}</p>
          <p>{d.apiKeysShowOnceBody}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code
              dir="ltr"
              className="max-w-full overflow-x-auto rounded border border-warning-border bg-surface-card px-2 py-1 font-mono text-xs text-gray-900"
            >
              {revealed.rawKey}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void copyRaw()}>
              {revealedCopied ? d.apiKeysCopyDone : d.apiKeysCopyAction}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setRevealed(null);
                setRevealedCopied(false);
              }}
            >
              {d.apiKeysShowOnceDismiss}
            </Button>
          </div>
        </div>
      ) : null}

      <Card
        title={d.apiKeysSettingsTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setIssueOpen(true)}>
              {d.apiKeysIssueButton}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={columns}
          rows={[...keys]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions.length > 0 ? rowActions : undefined}
          empty={{
            title: d.apiKeysEmptyTitle,
            description: d.apiKeysEmptyDescription,
          }}
        />
      </Card>

      {/* The issue dialog — the show-once reveal is the response's face. */}
      <Dialog
        open={issueOpen}
        onOpenChange={(open) => {
          if (!open) setIssueOpen(false);
        }}
        title={d.apiKeysIssueTitle}
      >
        <div className="space-y-3">
          <Input
            id="apikey-name"
            label={d.apiKeysFieldName}
            value={name}
            onValueChange={setName}
            required
          />
          <Input
            id="apikey-name-ar"
            label={d.apiKeysFieldNameAr}
            value={nameAr}
            onValueChange={setNameAr}
          />
          <Input
            id="apikey-description"
            label={d.apiKeysFieldDescription}
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="apikey-description-ar"
            label={d.apiKeysFieldDescriptionAr}
            value={descriptionAr}
            onValueChange={setDescriptionAr}
          />
          <div className="w-56">
            <Select
              label={d.apiKeysFieldTier}
              value={tier}
              onValueChange={(value) => setTier((value as Tier) ?? "BUSINESS")}
              options={[
                { value: "STARTER", label: d.apiKeysTierStarter },
                { value: "BUSINESS", label: d.apiKeysTierBusiness },
                { value: "ENTERPRISE", label: d.apiKeysTierEnterprise },
              ]}
            />
          </div>
          <Input
            id="apikey-expires-at"
            label={d.apiKeysFieldExpiresAt}
            value={expiresAt}
            onValueChange={setExpiresAt}
            mono
            bidiIsolate
            placeholder="2027-12-31T23:59:59Z"
          />
          <div className="space-y-1">
            <p className="text-sm font-medium">{d.apiKeysFieldScopes}</p>
            <ScopePicker
              available={availableScopes}
              selected={picked}
              onToggle={togglePicked}
              ariaLabel={d.apiKeysFieldScopes}
            />
            <p className="text-xs text-gray-500">{d.apiKeysScopesHint}</p>
          </div>
          {issueError !== null ? <ErrorNotice>{issueError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIssueOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmIssue()} loading={issueBusy}>
              {d.apiKeysIssueConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The rotation confirm — the pair inherits name/scopes/expiry. */}
      <Dialog
        open={rotateRow !== null}
        onOpenChange={(open) => {
          if (!open) setRotateRow(null);
        }}
        title={d.apiKeysRotateTitle}
        description={
          rotateRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{rotateRow.keyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.apiKeysRotateBody}</p>
          {rotateError !== null ? <ErrorNotice>{rotateError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRotateRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmRotate()} loading={rotateBusy}>
              {d.apiKeysRotateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The revocation confirm — immediate, danger. */}
      <Dialog
        open={revokeRow !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeRow(null);
        }}
        title={d.apiKeysRevokeTitle}
        description={
          revokeRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{revokeRow.keyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.apiKeysRevokeBody}</p>
          {revokeError !== null ? <ErrorNotice>{revokeError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRevokeRow(null)}>
              {d.commonCancel}
            </Button>
            <Button variant="danger" onClick={() => void confirmRevoke()} loading={revokeBusy}>
              {d.apiKeysRevokeConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The scope editor — the same privilege-floor picker. */}
      <Dialog
        open={scopesRow !== null}
        onOpenChange={(open) => {
          if (!open) setScopesRow(null);
        }}
        title={d.apiKeysScopesTitle}
        description={
          scopesRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{scopesRow.keyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <ScopePicker
            available={availableScopes}
            selected={scopesPicked}
            onToggle={toggleScopesPicked}
            ariaLabel={d.apiKeysScopesTitle}
          />
          <p className="text-xs text-gray-500">{d.apiKeysScopesHint}</p>
          {scopesError !== null ? <ErrorNotice>{scopesError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setScopesRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmScopes()} loading={scopesBusy}>
              {d.apiKeysScopesSave}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The allowlist editor — the exact-match law. */}
      <Dialog
        open={allowlistRow !== null}
        onOpenChange={(open) => {
          if (!open) setAllowlistRow(null);
        }}
        title={d.apiKeysAllowlistTitle}
        description={
          allowlistRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{allowlistRow.keyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="apikey-allowlist" className="text-sm font-medium">
              {d.apiKeysAllowlistField}
            </label>
            <textarea
              id="apikey-allowlist"
              dir="ltr"
              rows={5}
              className="mt-1 w-full rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs text-gray-900"
              value={allowlistText}
              onChange={(event) => setAllowlistText(event.target.value)}
              placeholder={"203.0.113.7\n2001:db8::1"}
            />
          </div>
          <InfoNotice>{d.apiKeysAllowlistHint}</InfoNotice>
          {allowlistError !== null ? <ErrorNotice>{allowlistError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAllowlistRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmAllowlist()} loading={allowlistBusy}>
              {d.apiKeysAllowlistConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The usage panel — the counters' DATA-SLOT read. */}
      <Dialog
        open={usageRow !== null}
        onOpenChange={(open) => {
          if (!open) setUsageRow(null);
        }}
        title={d.apiKeysUsageTitle}
        description={
          usageRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">{usageRow.keyNo}</span>
          )
        }
      >
        <div className="space-y-3">
          {usageBusy ? <p className="text-sm text-gray-600">{d.loading}</p> : null}
          {usageError !== null ? <ErrorNotice>{usageError}</ErrorNotice> : null}
          {usage !== null ? (
            <>
              <p className="text-sm text-gray-600">
                {d.apiKeysUsageLimits}: {d.apiKeysUsagePerMinute}{" "}
                <span className="font-mono tabular-nums" dir="ltr">
                  {usage.limits.perMinute}
                </span>{" "}
                · {d.apiKeysUsagePerHour}{" "}
                <span className="font-mono tabular-nums" dir="ltr">
                  {usage.limits.perHour}
                </span>
              </p>
              <div className="max-h-72 overflow-y-auto rounded-md border border-subtle">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-subtle bg-surface-muted text-start">
                      <th className="px-3 py-2 text-start font-medium">
                        {d.apiKeysUsageColWindowStart}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {d.apiKeysUsageColWindowSeconds}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {d.apiKeysUsageColCalls}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.windows.map((window) => (
                      <tr key={window.windowStart + window.windowSeconds} className="border-b border-subtle last:border-b-0">
                        <td className="px-3 py-2" dir="ltr">
                          {formatDateTime(window.windowStart, locale)}
                        </td>
                        <td className="px-3 py-2 font-mono tabular-nums" dir="ltr">
                          {window.windowSeconds}
                        </td>
                        <td className="px-3 py-2 text-end font-mono tabular-nums" dir="ltr">
                          {window.callCount}
                        </td>
                      </tr>
                    ))}
                    {usage.windows.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-3 py-2 text-center text-gray-500">
                          —
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setUsageRow(null)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
