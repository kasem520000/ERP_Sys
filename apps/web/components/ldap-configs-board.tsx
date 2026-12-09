"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the LDAP connector
 * board (the DATA-SLOT law: the register rows render VERBATIM — the DNs,
 * filters, cron expressions render mono dir=ltr, never translated).
 *
 * THE SERVER-SIDE-ONLY LAW (D-06): the connector is SERVER-SIDE ONLY —
 * the RUN-NOW button rides the SAME server-side implementation the
 * scheduled sweep rides (`ldapts` never ships to the web; no browser
 * LDAP, ever). The honest sync state rides every row (lastSyncAt ·
 * OK | FAILED · the actionable error text — the job console's own
 * register).
 *
 * THE SEALED-CREDENTIAL LAW: the bind password never renders —
 * hasSealedCredentials is the state-only display.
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
import type { LdapConfigRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type LdapStatus = LdapConfigRowView["status"];

function statusTone(status: LdapStatus): "primary" | "neutral" {
  return status === "ACTIVE" ? "primary" : "neutral";
}

function statusLabel(
  d: ReturnType<typeof getDictionary>,
  status: LdapStatus,
): string {
  if (status === "DRAFT") return d.ldapCfgStatusDraft;
  if (status === "VERIFIED") return d.ldapCfgStatusVerified;
  if (status === "ACTIVE") return d.ldapCfgStatusActive;
  return d.ldapCfgStatusSuspended;
}

export function LdapConfigsBoard({
  locale,
  initialConfigs,
  configsError,
  canManage,
}: {
  locale: Locale;
  initialConfigs: readonly LdapConfigRowView[];
  configsError: string | null;
  /** identity.ldap — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [configs, setConfigs] = useState<readonly LdapConfigRowView[]>(initialConfigs);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(configsError);
  void setNotice;

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("389");
  const [useLdaps, setUseLdaps] = useState(false);
  const [bindDn, setBindDn] = useState("");
  const [bindPassword, setBindPassword] = useState("");
  const [searchBase, setSearchBase] = useState("");
  const [userFilter, setUserFilter] = useState("");
  const [syncCron, setSyncCron] = useState("0 */4 * * *");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The ladder + sync acts.
  const [actRow, setActRow] = useState<LdapConfigRowView | null>(null);
  const [actKind, setActKind] = useState<"test" | "activate" | "suspend" | "resume" | "sync" | null>(
    null,
  );
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function runAct(): Promise<void> {
    if (actRow === null || actKind === null) return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<LdapConfigRowView>(
      `identity/federation/ldap/${actRow.id}/${actKind}`,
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
        ? d.ldapCfgTestToast
        : actKind === "activate"
          ? d.ldapCfgActivateToast
          : actKind === "suspend"
            ? d.ldapCfgSuspendToast
            : actKind === "resume"
              ? d.ldapCfgResumeToast
              : d.ldapCfgSyncToast;
    toast({ tone: "success", title: done });
    setActRow(null);
    setActKind(null);
    router.refresh();
  }

  async function confirmCreate(): Promise<void> {
    if (
      name.trim().length < 1 ||
      host.trim().length < 1 ||
      bindDn.trim().length < 4 ||
      bindPassword.length < 1 ||
      searchBase.trim().length < 3 ||
      userFilter.trim().length < 1
    ) {
      setCreateError(d.errorsValidation);
      return;
    }
    const portNumber = Number(port);
    if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
      setCreateError(d.errorsValidation);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<LdapConfigRowView>("identity/federation/ldap", {
      method: "POST",
      body: {
        name: name.trim(),
        host: host.trim(),
        port: portNumber,
        useLdaps,
        bindDn: bindDn.trim(),
        bindPassword,
        searchBase: searchBase.trim(),
        userFilter: userFilter.trim(),
        syncCron: syncCron.trim(),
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
    setHost("");
    setPort("389");
    setUseLdaps(false);
    setBindDn("");
    setBindPassword("");
    setSearchBase("");
    setUserFilter("");
    setSyncCron("0 */4 * * *");
    toast({ tone: "success", title: d.ldapCfgCreateToast });
    router.refresh();
  }

  const columns = [
    {
      id: "configNo",
      header: { ar: d.ldapCfgColNo, en: d.ldapCfgColNo },
      accessor: (row: LdapConfigRowView) => row.configNo,
      mono: true,
      render: (row: LdapConfigRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.configNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.ldapCfgColName, en: d.ldapCfgColName },
      accessor: (row: LdapConfigRowView) => row.name,
      sortable: true,
    },
    {
      id: "host",
      header: { ar: d.ldapCfgColHost, en: d.ldapCfgColHost },
      accessor: (row: LdapConfigRowView) => `${row.host}:${row.port}`,
      render: (row: LdapConfigRowView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.useLdaps ? "ldaps" : "ldap"}://{row.host}:{row.port}
        </span>
      ),
    },
    {
      id: "bindDn",
      header: { ar: d.ldapCfgColBindDn, en: d.ldapCfgColBindDn },
      accessor: (row: LdapConfigRowView) => row.bindDn,
      render: (row: LdapConfigRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.bindDn}</span>
      ),
    },
    {
      id: "syncCron",
      header: { ar: d.ldapCfgColCron, en: d.ldapCfgColCron },
      accessor: (row: LdapConfigRowView) => row.syncCron,
      render: (row: LdapConfigRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.syncCron}</code>
      ),
    },
    {
      id: "lastSync",
      header: { ar: d.ldapCfgColLastSync, en: d.ldapCfgColLastSync },
      accessor: (row: LdapConfigRowView) => row.lastSyncAt ?? "",
      sortable: true,
      render: (row: LdapConfigRowView) => (
        <div className="flex flex-col gap-1">
          <span>{row.lastSyncAt === null ? "—" : formatDateTime(row.lastSyncAt, locale)}</span>
          {row.lastSyncStatus === "OK" ? (
            <Badge tone="primary">{d.ldapCfgSyncOk}</Badge>
          ) : row.lastSyncStatus === "FAILED" ? (
            <Badge>{d.ldapCfgSyncFailed}</Badge>
          ) : null}
        </div>
      ),
    },
    {
      id: "status",
      header: { ar: d.ldapCfgColStatus, en: d.ldapCfgColStatus },
      accessor: (row: LdapConfigRowView) => row.status,
      sortable: true,
      render: (row: LdapConfigRowView) => (
        <Badge tone={statusTone(row.status)}>{statusLabel(d, row.status)}</Badge>
      ),
    },
  ];

  const rowActions = [
    {
      id: "test",
      label: d.ldapCfgActTest,
      onSelect: (row: LdapConfigRowView) => {
        setActRow(row);
        setActKind("test");
      },
    },
    {
      id: "activate",
      label: d.ldapCfgActActivate,
      onSelect: (row: LdapConfigRowView) => {
        setActRow(row);
        setActKind("activate");
      },
    },
    {
      id: "suspend",
      label: d.ldapCfgActSuspend,
      onSelect: (row: LdapConfigRowView) => {
        setActRow(row);
        setActKind("suspend");
      },
    },
    {
      id: "resume",
      label: d.ldapCfgActResume,
      onSelect: (row: LdapConfigRowView) => {
        setActRow(row);
        setActKind("resume");
      },
    },
    {
      id: "sync",
      label: d.ldapCfgActSync,
      onSelect: (row: LdapConfigRowView) => {
        setActRow(row);
        setActKind("sync");
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.ldapCfgSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.ldapCfgTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.ldapCfgCreateButton}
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
              title: d.ldapCfgEmptyTitle,
              description: d.ldapCfgEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog — the connector profile (the credentials sealed
          at the service, never rendered on any read). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.ldapCfgCreateTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.ldapCfgFieldName}
            value={name}
            onValueChange={(value) => setName(value)}
          />
          <div className="flex gap-3">
            <div className="flex-1">
              <Input
                label={d.ldapCfgFieldHost}
                value={host}
                onValueChange={(value) => setHost(value)}
              />
            </div>
            <div className="w-28">
              <Input
                label={d.ldapCfgFieldPort}
                value={port}
                onValueChange={(value) => setPort(value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={useLdaps}
              onChange={(event) => setUseLdaps(event.target.checked)}
            />
            {d.ldapCfgFieldLdaps}
          </label>
          <Input
            label={d.ldapCfgFieldBindDn}
            value={bindDn}
            onValueChange={(value) => setBindDn(value)}
          />
          <Input
            label={d.ldapCfgFieldBindPassword}
            type="password"
            value={bindPassword}
            onValueChange={(value) => setBindPassword(value)}
          />
          <Input
            label={d.ldapCfgFieldSearchBase}
            value={searchBase}
            onValueChange={(value) => setSearchBase(value)}
          />
          <Input
            label={d.ldapCfgFieldUserFilter}
            value={userFilter}
            onValueChange={(value) => setUserFilter(value)}
          />
          <Input
            label={d.ldapCfgFieldCron}
            value={syncCron}
            onValueChange={(value) => setSyncCron(value)}
          />
          <p className="text-xs text-gray-500">{d.ldapCfgServerSideHint}</p>
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.ldapCfgCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The ladder + sync act confirms (every act deliberate). */}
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
            ? d.ldapCfgTestTitle
            : actKind === "activate"
              ? d.ldapCfgActivateTitle
              : actKind === "suspend"
                ? d.ldapCfgSuspendTitle
                : actKind === "resume"
                  ? d.ldapCfgResumeTitle
                  : d.ldapCfgSyncTitle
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
              ? d.ldapCfgTestBody
              : actKind === "activate"
                ? d.ldapCfgActivateBody
                : actKind === "suspend"
                  ? d.ldapCfgSuspendBody
                  : actKind === "resume"
                    ? d.ldapCfgResumeBody
                    : d.ldapCfgSyncBody}
          </p>
          {actRow !== null && actRow.lastSyncError !== null ? (
            <p role="note" className="rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-xs text-danger-text" dir="ltr">
              {actRow.lastSyncError}
            </p>
          ) : null}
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
              {d.ldapCfgActConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
