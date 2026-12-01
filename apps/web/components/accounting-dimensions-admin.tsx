"use client";

/**
 * PHASE-053 (W-63 — T-13, A-01/D-05) THE ANALYTIC-DIMENSIONS ADMIN —
 * the definitions register (the audited-configuration register:
 * deactivation via the status flag, never deletion) + THE INV-038
 * CONFIGURATION SURFACE (the per-account required-dimensions the
 * posting engine enforces at its 6c verification).
 *
 * THE DATA-SLOT SHAPE (the 045/048/050/051/052/063 convention): the
 * page server-fetches the register + the accounts; every act rides
 * the bffFetch client path with the typed-refusal surfaces (the full
 * localized error payload, never a silent failure). The shape laws
 * fail at the edge FIRST (the HOT/BAG XOR + the EMPLOYEE-slot law
 * client-side, the typed refusals server-side — every refusal names
 * its law).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AccountRow,
  ApiErrorBody,
  DimensionDefinitionAdminRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedAccountingError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

type HotSlot = "DEPARTMENT" | "REGION" | "CHANNEL" | "EMPLOYEE";

/** The values editor's own row shape (code + the bilingual pair). */
interface ValueDraft {
  code: string;
  name: string;
  nameAr: string;
}

/** The create/edit dialog's own draft (the XOR law enforced at the edge). */
interface DefinitionDraft {
  code: string;
  name: string;
  nameAr: string;
  kind: "HOT" | "BAG";
  hotSlot: HotSlot | "";
  values: ValueDraft[];
  status: "ACTIVE" | "INACTIVE";
}

const EMPTY_DRAFT: DefinitionDraft = {
  code: "",
  name: "",
  nameAr: "",
  kind: "HOT",
  hotSlot: "DEPARTMENT",
  values: [],
  status: "ACTIVE",
};

export function AccountingDimensionsAdmin({
  locale,
  initialDefinitions,
  definitionsError,
  initialAccounts,
  accountsError,
  canAct,
}: {
  locale: Locale;
  initialDefinitions: readonly DimensionDefinitionAdminRow[] | null;
  definitionsError: ApiErrorBody | null;
  initialAccounts: readonly AccountRow[] | null;
  accountsError: ApiErrorBody | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(definitionsError ?? accountsError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [definitions, setDefinitions] = useState<readonly DimensionDefinitionAdminRow[] | null>(
    initialDefinitions,
  );
  const [accounts] = useState<readonly AccountRow[] | null>(initialAccounts);

  // The create/edit dialog's own state.
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<DimensionDefinitionAdminRow | null>(null);
  const [draft, setDraft] = useState<DefinitionDraft>(EMPTY_DRAFT);

  // The INV-038 config panel's own state (the selected account + its
  // required-dimensions selection).
  const [accountId, setAccountId] = useState("");
  const [requiredPick, setRequiredPick] = useState<readonly string[]>([]);

  const hotSlotLabel = (slot: HotSlot): string =>
    slot === "DEPARTMENT"
      ? d.accountingDimensionsSlotDepartment
      : slot === "REGION"
        ? d.accountingDimensionsSlotRegion
        : slot === "CHANNEL"
          ? d.accountingDimensionsSlotChannel
          : d.accountingDimensionsSlotEmployee;

  function openCreate(): void {
    setEditing(null);
    setDraft(EMPTY_DRAFT);
    setEditorOpen(true);
  }

  function openEdit(row: DimensionDefinitionAdminRow): void {
    setEditing(row);
    setDraft({
      code: row.code,
      name: row.name,
      nameAr: row.nameAr,
      kind: row.kind,
      hotSlot: row.hotSlot ?? "",
      values: row.values.map((value) => ({
        code: value.code,
        name: value.name,
        nameAr: value.nameAr ?? "",
      })),
      status: row.status,
    });
    setEditorOpen(true);
  }

  /** The edge's own shape floors (the typed server refusals are the
   * authority — these are the immediate feedback laws, never a silent
   * pass past an invalid shape). */
  function draftShapeError(): string | null {
    if (draft.kind === "HOT" && draft.hotSlot === "") {
      return d.accountingErrDimensionShape;
    }
    if (draft.kind === "BAG" && draft.hotSlot !== "") {
      return d.accountingErrDimensionShape;
    }
    if (draft.name.trim() === "" || draft.nameAr.trim() === "") {
      return d.accountingErrDimensionShape;
    }
    if (editing === null && draft.code.trim() === "") {
      return d.accountingErrDimensionShape;
    }
    // THE EMPLOYEE-SLOT LAW at the edge: the employees registry is the
    // value source — a tenant-defined values list is refused.
    if (draft.kind === "HOT" && draft.hotSlot === "EMPLOYEE" && draft.values.length > 0) {
      return d.accountingDimensionsEmployeeLaw;
    }
    return null;
  }

  async function saveDefinition(): Promise<void> {
    const shapeError = draftShapeError();
    if (shapeError !== null) {
      setError({ code: "DIMENSION_SHAPE", message: shapeError });
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const values = draft.values
      .filter((value) => value.code.trim() !== "" && value.name.trim() !== "")
      .map((value) => ({
        code: value.code.trim(),
        name: value.name.trim(),
        nameAr: value.nameAr.trim() === "" ? undefined : value.nameAr.trim(),
      }));
    const body = {
      ...(editing === null ? { code: draft.code.trim() } : {}),
      name: draft.name.trim(),
      nameAr: draft.nameAr.trim(),
      kind: draft.kind,
      hotSlot: draft.kind === "HOT" ? draft.hotSlot : null,
      values,
      ...(editing !== null ? { status: draft.status, version: editing.version } : {}),
    };
    const acted = editing === null
      ? await bffFetch<DimensionDefinitionAdminRow>("accounting/dimensions", {
          method: "POST",
          body,
        })
      : await bffFetch<DimensionDefinitionAdminRow>(`accounting/dimensions/${editing.id}`, {
          method: "PATCH",
          body,
        });
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    // The register re-read keeps the engine's own ordering (by code).
    const refreshed = await bffFetch<readonly DimensionDefinitionAdminRow[]>("accounting/dimensions");
    if (refreshed.ok) {
      setDefinitions(refreshed.data);
    }
    setEditorOpen(false);
    setNotice(editing === null ? d.accountingDimensionsCreated : d.accountingDimensionsUpdated);
    toast({
      tone: "success",
      title: editing === null ? d.accountingDimensionsCreated : d.accountingDimensionsUpdated,
    });
  }

  /** The lifecycle toggle (the audited-configuration register: the
   * status flag rides the PATCH's full-replace semantics). */
  async function toggleStatus(row: DimensionDefinitionAdminRow): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<DimensionDefinitionAdminRow>(`accounting/dimensions/${row.id}`, {
      method: "PATCH",
      body: {
        name: row.name,
        nameAr: row.nameAr,
        kind: row.kind,
        hotSlot: row.hotSlot,
        values: row.values.map((value) => ({
          code: value.code,
          name: value.name,
          ...(value.nameAr !== undefined ? { nameAr: value.nameAr } : {}),
        })),
        status: row.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
        version: row.version,
      },
    });
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    setDefinitions((current) =>
      current === null
        ? current
        : current.map((row_) => (row_.id === acted.data.id ? acted.data : row_)),
    );
    setNotice(
      acted.data.status === "ACTIVE"
        ? d.accountingDimensionsReactivate
        : d.accountingDimensionsDeactivate,
    );
  }

  function pickAccount(id: string): void {
    setAccountId(id);
    const account = accounts?.find((row) => row.id === id);
    setRequiredPick(
      account !== undefined && Array.isArray(account.requiredDimensions)
        ? [...account.requiredDimensions]
        : [],
    );
  }

  async function saveRequired(): Promise<void> {
    if (accountId === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<AccountRow>(`accounting/accounts/${accountId}/required-dimensions`, {
      method: "PUT",
      body: { requiredDimensions: [...requiredPick] },
    });
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    setNotice(d.accountingDimensionsRequiredSaved);
    toast({ tone: "success", title: d.accountingDimensionsRequiredSaved });
  }

  const localizedError = error === null ? null : localizedAccountingError(d, error);
  const activeDefinitions = (definitions ?? []).filter((row) => row.status === "ACTIVE");

  const definitionColumns: DataTableColumn<DimensionDefinitionAdminRow>[] = [
    {
      id: "code",
      header: activeLocaleHeader(d.accountingDimensionsCode),
      accessor: (row) => row.code,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.code}
        </span>
      ),
    },
    {
      id: "name",
      header: activeLocaleHeader(d.accountingDimensionsName),
      accessor: (row) => row.name,
      render: (row) => (
        <span>
          {locale === "ar" ? row.nameAr : row.name}
          <span className="ms-1 font-mono text-xs text-gray-500" dir="ltr">
            v{row.version}
          </span>
        </span>
      ),
    },
    {
      id: "kind",
      header: activeLocaleHeader(d.accountingDimensionsKind),
      accessor: (row) => row.kind,
      render: (row) => (
        <span>
          {row.kind === "HOT" ? d.accountingDimensionsKindHot : d.accountingDimensionsKindBag}
          {row.hotSlot !== null ? (
            <span className="ms-1 text-xs text-gray-500">
              {`· ${hotSlotLabel(row.hotSlot as HotSlot)}`}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "values",
      header: activeLocaleHeader(d.accountingDimensionsValues),
      accessor: (row) => String(row.values.length),
      render: (row) => (
        <span className="tabular-nums" dir="ltr">
          {row.hotSlot === "EMPLOYEE" ? "—" : String(row.values.length)}
        </span>
      ),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => (
        <span
          className={
            row.status === "ACTIVE"
              ? "rounded-sm border border-success-border bg-success-bg px-1.5 py-0.5 text-xs text-success-text"
              : "rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600"
          }
        >
          {row.status === "ACTIVE" ? d.accountingDimensionsReactivate : d.accountingDimensionsDeactivate}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.status,
      render: (row) =>
        !canAct ? null : (
          <span className="flex gap-2">
            <Button variant="secondary" onClick={() => openEdit(row)} disabled={busy}>
              {d.accountingDimensionsEdit}
            </Button>
            <Button variant="secondary" onClick={() => void toggleStatus(row)} disabled={busy}>
              {row.status === "ACTIVE"
                ? d.accountingDimensionsDeactivate
                : d.accountingDimensionsReactivate}
            </Button>
          </span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card
        title={d.accountingDimensionsHeading}
        actions={
          canAct ? (
            <Button onClick={openCreate} disabled={busy}>
              {d.accountingDimensionsAdd}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={definitionColumns}
          rows={[...(definitions ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.accountingDimensionsEmpty }}
        />
      </Card>

      <Card title={d.accountingDimensionsAccountsHeading}>
        <p className="mb-3 text-sm text-gray-600">{d.accountingDimensionsRequiredHint}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.accountingDimensionsAccount}</span>
            <select
              value={accountId}
              onChange={(event) => pickAccount(event.target.value)}
              disabled={accounts === null || accounts.length === 0}
              className="min-w-64 rounded-md border border-input bg-background px-3 py-2"
            >
              <option value="">—</option>
              {(accounts ?? []).map((account) => (
                <option key={account.id} value={account.id}>
                  {`${account.code} — ${locale === "ar" ? account.nameAr : account.name}`}
                </option>
              ))}
            </select>
          </label>
        </div>
        {accountId !== "" ? (
          <div className="mt-3 flex flex-col gap-2">
            {activeDefinitions.map((definition) => (
              <label key={definition.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={requiredPick.includes(definition.code)}
                  onChange={(event) =>
                    setRequiredPick((current) =>
                      event.target.checked
                        ? [...current, definition.code]
                        : current.filter((code) => code !== definition.code),
                    )
                  }
                  disabled={!canAct || busy}
                />
                <span>
                  {locale === "ar" ? definition.nameAr : definition.name}{" "}
                  <span className="font-mono text-xs text-gray-500" dir="ltr">
                    {definition.code}
                  </span>
                </span>
              </label>
            ))}
            {canAct ? (
              <div>
                <Button onClick={() => void saveRequired()} disabled={busy}>
                  {d.commonSave}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      {editorOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setEditorOpen(false);
            }
          }}
          title={editing === null ? d.accountingDimensionsAdd : d.accountingDimensionsEdit}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            {editing === null ? (
              <Input
                label={d.accountingDimensionsCode}
                value={draft.code}
                onValueChange={(code) => setDraft((current) => ({ ...current, code }))}
                placeholder="channel"
                hint={d.accountingDimensionsCodeHint}
                mono
              />
            ) : null}
            <Input
              label={d.accountingDimensionsName}
              value={draft.name}
              onValueChange={(name) => setDraft((current) => ({ ...current, name }))}
            />
            <Input
              label={d.accountingDimensionsNameAr}
              value={draft.nameAr}
              onValueChange={(nameAr) => setDraft((current) => ({ ...current, nameAr }))}
            />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.accountingDimensionsKind}</span>
              <select
                value={draft.kind}
                onChange={(event) => {
                  const kind = event.target.value as "HOT" | "BAG";
                  setDraft((current) => ({
                    ...current,
                    kind,
                    // The XOR law at the edge: BAG wipes the slot, HOT
                    // defaults it back.
                    hotSlot: kind === "BAG" ? "" : current.hotSlot === "" ? "DEPARTMENT" : current.hotSlot,
                  }));
                }}
                className="rounded-md border border-input bg-background px-3 py-2"
              >
                <option value="HOT">{d.accountingDimensionsKindHot}</option>
                <option value="BAG">{d.accountingDimensionsKindBag}</option>
              </select>
            </label>
            {draft.kind === "HOT" ? (
              <label className="flex flex-col gap-1 text-sm">
                <span>{d.accountingDimensionsHotSlot}</span>
                <select
                  value={draft.hotSlot}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      hotSlot: event.target.value as HotSlot,
                      // THE EMPLOYEE-SLOT LAW at the edge: choosing the
                      // employees registry's slot wipes the values list.
                      values:
                        event.target.value === "EMPLOYEE" ? [] : current.values,
                    }))
                  }
                  className="rounded-md border border-input bg-background px-3 py-2"
                >
                  <option value="DEPARTMENT">{d.accountingDimensionsSlotDepartment}</option>
                  <option value="REGION">{d.accountingDimensionsSlotRegion}</option>
                  <option value="CHANNEL">{d.accountingDimensionsSlotChannel}</option>
                  <option value="EMPLOYEE">{d.accountingDimensionsSlotEmployee}</option>
                </select>
                {draft.hotSlot === "EMPLOYEE" ? (
                  <span className="text-xs text-gray-500">{d.accountingDimensionsEmployeeLaw}</span>
                ) : null}
              </label>
            ) : null}
            {draft.kind === "HOT" && draft.hotSlot === "EMPLOYEE" ? null : (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">{d.accountingDimensionsValues}</span>
                {draft.values.length === 0 ? (
                  <p className="text-sm text-gray-500">{d.accountingDimensionsValuesEmpty}</p>
                ) : null}
                {draft.values.map((value, index) => (
                  <div key={index} className="flex flex-wrap items-end gap-2">
                    <Input
                      label={d.accountingDimensionsValueCode}
                      value={value.code}
                      onValueChange={(code) =>
                        setDraft((current) => ({
                          ...current,
                          values: current.values.map((row, i) => (i === index ? { ...row, code } : row)),
                        }))
                      }
                      mono
                    />
                    <Input
                      label={d.accountingDimensionsValueName}
                      value={value.name}
                      onValueChange={(name) =>
                        setDraft((current) => ({
                          ...current,
                          values: current.values.map((row, i) => (i === index ? { ...row, name } : row)),
                        }))
                      }
                    />
                    <Input
                      label={d.accountingDimensionsValueNameAr}
                      value={value.nameAr}
                      onValueChange={(nameAr) =>
                        setDraft((current) => ({
                          ...current,
                          values: current.values.map((row, i) =>
                            i === index ? { ...row, nameAr } : row,
                          ),
                        }))
                      }
                    />
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          values: current.values.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      {d.accountingDimensionsRemoveValue}
                    </Button>
                  </div>
                ))}
                <div>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        values: [...current.values, { code: "", name: "", nameAr: "" }],
                      }))
                    }
                  >
                    {d.accountingDimensionsAddValue}
                  </Button>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditorOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button onClick={() => void saveDefinition()} disabled={busy}>
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
