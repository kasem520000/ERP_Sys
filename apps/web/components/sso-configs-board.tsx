"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the SSO
 * configuration board (PAGE_ARCHETYPES §2 List+Search, the 054/055 board
 * conventions — the DATA-SLOT law: the register rows render VERBATIM, zero
 * client-side recomputation; the identifiers render mono dir=ltr, never
 * translated).
 *
 * THE LADDER (D-01/D-02): DRAFT → VERIFIED → ACTIVE → SUSPENDED (never a
 * silent skip — the TEST-THIS-CONFIGURATION button is the ladder's ONLY
 * DRAFT → VERIFIED driver; a payload change reverts VERIFIED/ACTIVE to
 * DRAFT — the tested-artifact law; SUSPENDED resumes through the same
 * conflict floor). This register has NO delete — the suspend is the
 * honest terminal.
 *
 * THE SEALED-SECRET LAW: the client secret never renders —
 * hasSealedSecret is the state-only display (the 055 sealed-credential
 * law's own class).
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
  Select,
  Textarea,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { SsoConfigRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type SsoStatus = SsoConfigRowView["status"];

function statusTone(status: SsoStatus): "primary" | "neutral" {
  return status === "ACTIVE" ? "primary" : "neutral";
}

function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: SsoStatus,
): string {
  if (status === "DRAFT") return d.ssoCfgStatusDraft;
  if (status === "VERIFIED") return d.ssoCfgStatusVerified;
  if (status === "ACTIVE") return d.ssoCfgStatusActive;
  return d.ssoCfgStatusSuspended;
}

export function SsoConfigsBoard({
  locale,
  initialConfigs,
  configsError,
  canManage,
}: {
  locale: Locale;
  initialConfigs: readonly SsoConfigRowView[];
  configsError: string | null;
  /** identity.sso — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [configs, setConfigs] = useState<readonly SsoConfigRowView[]>(initialConfigs);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(configsError);
  void setNotice;

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [protocol, setProtocol] = useState<"SAML" | "OIDC">("SAML");
  const [samlMetadata, setSamlMetadata] = useState("");
  const [oidcDiscoveryUrl, setOidcDiscoveryUrl] = useState("");
  const [oidcClientId, setOidcClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [verifiedDomains, setVerifiedDomains] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The ladder acts (the busy row's id while an act is in flight).
  const [actRow, setActRow] = useState<SsoConfigRowView | null>(null);
  const [actKind, setActKind] = useState<"test" | "activate" | "suspend" | "resume" | null>(null);
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function runAct(): Promise<void> {
    if (actRow === null || actKind === null) return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<SsoConfigRowView>(
      `identity/federation/sso/${actRow.id}/${actKind}`,
      { method: "POST", body: {} },
    );
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setConfigs((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    const done =
      actKind === "test"
        ? d.ssoCfgTestToast
        : actKind === "activate"
          ? d.ssoCfgActivateToast
          : actKind === "suspend"
            ? d.ssoCfgSuspendToast
            : d.ssoCfgResumeToast;
    toast({ tone: "success", title: done });
    setActRow(null);
    setActKind(null);
    router.refresh();
  }

  async function confirmCreate(): Promise<void> {
    if (name.trim().length < 1) {
      setCreateError(d.errorsValidation);
      return;
    }
    if (protocol === "SAML" && samlMetadata.trim().length < 10) {
      setCreateError(d.ssoCfgErrMetadataRequired);
      return;
    }
    if (protocol === "OIDC" && oidcDiscoveryUrl.trim().length < 10) {
      setCreateError(d.ssoCfgErrDiscoveryRequired);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const domains = verifiedDomains
      .split(",")
      .map((value) => value.trim())
      .filter((value) => value !== "");
    const result = await bffFetch<SsoConfigRowView>("identity/federation/sso", {
      method: "POST",
      body: {
        name: name.trim(),
        protocol,
        ...(protocol === "SAML" ? { samlMetadata: samlMetadata.trim() } : {}),
        ...(protocol === "OIDC"
          ? {
              oidcDiscoveryUrl: oidcDiscoveryUrl.trim(),
              ...(oidcClientId.trim() === "" ? {} : { oidcClientId: oidcClientId.trim() }),
              ...(clientSecret.trim() === "" ? {} : { clientSecret: clientSecret.trim() }),
            }
          : {}),
        ...(domains.length === 0 ? {} : { verifiedDomains: domains }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setConfigs((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setName("");
    setSamlMetadata("");
    setOidcDiscoveryUrl("");
    setOidcClientId("");
    setClientSecret("");
    setVerifiedDomains("");
    toast({ tone: "success", title: d.ssoCfgCreateToast });
    router.refresh();
  }

  const columns = [
    {
      id: "configNo",
      header: { ar: d.ssoCfgColNo, en: d.ssoCfgColNo },
      accessor: (row: SsoConfigRowView) => row.configNo,
      mono: true,
      render: (row: SsoConfigRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.configNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.ssoCfgColName, en: d.ssoCfgColName },
      accessor: (row: SsoConfigRowView) => row.name,
      sortable: true,
    },
    {
      id: "protocol",
      header: { ar: d.ssoCfgColProtocol, en: d.ssoCfgColProtocol },
      accessor: (row: SsoConfigRowView) => row.protocol,
      sortable: true,
      render: (row: SsoConfigRowView) => <Badge>{row.protocol}</Badge>,
    },
    {
      id: "domains",
      header: { ar: d.ssoCfgColDomains, en: d.ssoCfgColDomains },
      accessor: (row: SsoConfigRowView) => row.verifiedDomains.join(" "),
      render: (row: SsoConfigRowView) =>
        row.verifiedDomains.length === 0 ? (
          <span className="text-gray-500">—</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">
            {row.verifiedDomains.join(", ")}
          </span>
        ),
    },
    {
      id: "sealed",
      header: { ar: d.ssoCfgColSecret, en: d.ssoCfgColSecret },
      accessor: (row: SsoConfigRowView) => (row.hasSealedSecret ? "sealed" : ""),
      render: (row: SsoConfigRowView) =>
        row.hasSealedSecret ? (
          <Badge>{d.ssoCfgSecretSealed}</Badge>
        ) : (
          <span className="text-gray-500">—</span>
        ),
    },
    {
      id: "status",
      header: { ar: d.ssoCfgColStatus, en: d.ssoCfgColStatus },
      accessor: (row: SsoConfigRowView) => row.status,
      sortable: true,
      render: (row: SsoConfigRowView) => (
        <Badge tone={statusTone(row.status)}>{statusLabel(d, row.status)}</Badge>
      ),
    },
    {
      id: "updatedAt",
      header: { ar: d.ssoCfgColUpdated, en: d.ssoCfgColUpdated },
      accessor: (row: SsoConfigRowView) => row.updatedAt,
      sortable: true,
      render: (row: SsoConfigRowView) => formatDateTime(row.updatedAt, locale),
    },
  ];

  const rowActions = [
    {
      id: "test",
      label: d.ssoCfgActTest,
      onSelect: (row: SsoConfigRowView) => {
        setActRow(row);
        setActKind("test");
      },
    },
    {
      id: "activate",
      label: d.ssoCfgActActivate,
      onSelect: (row: SsoConfigRowView) => {
        setActRow(row);
        setActKind("activate");
      },
    },
    {
      id: "suspend",
      label: d.ssoCfgActSuspend,
      onSelect: (row: SsoConfigRowView) => {
        setActRow(row);
        setActKind("suspend");
      },
    },
    {
      id: "resume",
      label: d.ssoCfgActResume,
      onSelect: (row: SsoConfigRowView) => {
        setActRow(row);
        setActKind("resume");
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.ssoCfgSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.ssoCfgTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.ssoCfgCreateButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...configs]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.ssoCfgEmptyTitle,
              description: d.ssoCfgEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog — the SAML metadata import / the OIDC discovery. */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.ssoCfgCreateTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.ssoCfgFieldName}
            value={name}
            onValueChange={(value) => setName(value)}
          />
          <div className="w-56">
            <Select
              label={d.ssoCfgFieldProtocol}
              value={protocol}
              onValueChange={(value) => setProtocol((value ?? "SAML") as "SAML" | "OIDC")}
              options={[
                { value: "SAML", label: "SAML" },
                { value: "OIDC", label: "OIDC" },
              ]}
            />
          </div>
          {protocol === "SAML" ? (
            <div>
              <Textarea
                label={d.ssoCfgFieldMetadata}
                value={samlMetadata}
                onValueChange={(value) => setSamlMetadata(value)}
                rows={5}
              />
              <p className="mt-1 text-xs text-gray-500">{d.ssoCfgMetadataHint}</p>
            </div>
          ) : (
            <div className="space-y-3">
              <Input
                label={d.ssoCfgFieldDiscovery}
                value={oidcDiscoveryUrl}
                onValueChange={(value) => setOidcDiscoveryUrl(value)}
              />
              <Input
                label={d.ssoCfgFieldClientId}
                value={oidcClientId}
                onValueChange={(value) => setOidcClientId(value)}
              />
              <Input
                label={d.ssoCfgFieldSecret}
                type="password"
                value={clientSecret}
                onValueChange={(value) => setClientSecret(value)}
              />
              <p className="text-xs text-gray-500">{d.ssoCfgSecretHint}</p>
            </div>
          )}
          <Input
            label={d.ssoCfgFieldDomains}
            value={verifiedDomains}
            onValueChange={(value) => setVerifiedDomains(value)}
          />
          <p className="text-xs text-gray-500">{d.ssoCfgDomainsHint}</p>
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.ssoCfgCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The ladder act confirm (the test-this-configuration button + the
          activate/suspend/resume pair — every act deliberate). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActKind(null);
            setActError(null);
          }
        }}
        title={
          actKind === "test"
            ? d.ssoCfgTestTitle
            : actKind === "activate"
              ? d.ssoCfgActivateTitle
              : actKind === "suspend"
                ? d.ssoCfgSuspendTitle
                : d.ssoCfgResumeTitle
        }
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.configNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {actKind === "test"
              ? d.ssoCfgTestBody
              : actKind === "activate"
                ? d.ssoCfgActivateBody
                : actKind === "suspend"
                  ? d.ssoCfgSuspendBody
                  : d.ssoCfgResumeBody}
          </p>
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setActRow(null);
                setActKind(null);
                setActError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void runAct()} loading={actBusy}>
              {d.ssoCfgActConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
