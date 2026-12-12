"use client";

/**
 * PHASE-060 (W-182 — T-09, MASTER-PLAN D-10) — the sales-channel registry
 * console at /pricing/channels: the governed channel register (the
 * immutable URL-safe code — the registry key the bound documents' id axis
 * never moves under; the bilingual names; the per-channel price-list link
 * the resolution engine's channel-price layer reads) + the create dialog +
 * the update dialog (NO code field — the key is immutable after create) +
 * the lifecycle actions (activate/deactivate — the no-op flips refuse
 * explicitly at the API; the deactivated channel refuses NEW document
 * bindings).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { SalesChannelWireRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

export function SalesChannelsConsole({
  locale,
  initialRows,
  priceLists,
}: {
  locale: Locale;
  initialRows: readonly SalesChannelWireRow[];
  priceLists: readonly { id: string; name: string }[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly SalesChannelWireRow[]>(initialRows);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [createPriceListId, setCreatePriceListId] = useState("");

  // The update dialog (NO code field — the registry key is immutable).
  const [updateOpen, setUpdateOpen] = useState(false);
  const [updateId, setUpdateId] = useState("");
  const [updateName, setUpdateName] = useState("");
  const [updateNameAr, setUpdateNameAr] = useState("");
  const [updatePriceListId, setUpdatePriceListId] = useState("");

  const priceListNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const list of priceLists) {
      map.set(list.id, list.name);
    }
    return map;
  }, [priceLists]);

  async function refresh(): Promise<void> {
    const result = await bffFetch<readonly SalesChannelWireRow[]>("sales/channels?limit=200");
    if (result.ok) {
      setRows(result.data);
    }
  }

  async function create(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await bffFetch<SalesChannelWireRow>("sales/channels", {
      method: "POST",
      body: {
        code,
        name,
        nameAr: nameAr === "" ? null : nameAr,
        priceListId: createPriceListId === "" ? null : createPriceListId,
        note: null,
        noteAr: null,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setCreateOpen(false);
    setCode("");
    setName("");
    setNameAr("");
    setCreatePriceListId("");
    setNotice(d.salesChannelCreatedNotice);
    await refresh();
  }

  async function update(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    // The update schema carries NO code field — the registry key is
    // immutable after create (D-10: the bound documents' id axis never
    // moves under them).
    const result = await bffFetch<SalesChannelWireRow>(`sales/channels/${updateId}`, {
      method: "PATCH",
      body: {
        name: updateName,
        nameAr: updateNameAr === "" ? null : updateNameAr,
        priceListId: updatePriceListId === "" ? null : updatePriceListId,
        note: null,
        noteAr: null,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setUpdateOpen(false);
    setNotice(d.salesChannelUpdatedNotice);
    await refresh();
  }

  async function lifecycle(id: string, action: "activate" | "deactivate"): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await bffFetch<SalesChannelWireRow>(`sales/channels/${id}/${action}`, {
      method: "POST",
      body: {},
    });
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(action === "activate" ? d.salesChannelActivatedNotice : d.salesChannelDeactivatedNotice);
    await refresh();
  }

  function openUpdate(row: SalesChannelWireRow): void {
    setUpdateId(row.id);
    setUpdateName(row.name);
    setUpdateNameAr(row.nameAr ?? "");
    setUpdatePriceListId(row.priceListId ?? "");
    setUpdateOpen(true);
  }

  const priceListSelect = (
    value: string,
    onChange: (next: string) => void,
  ): JSX.Element => (
    <select
      className="border rounded p-2 bg-background"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="">{d.salesChannelNoPriceList}</option>
      {priceLists.map((list) => (
        <option key={list.id} value={list.id}>
          {list.name}
        </option>
      ))}
    </select>
  );

  return (
    <section className="flex flex-col gap-6">
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{d.salesChannelTitle}</h2>
        <Button onClick={() => setCreateOpen(true)}>{d.salesChannelCreate}</Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">{d.salesChannelEmpty}</p>
      ) : (
        <div className="border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="p-2 text-start">{d.salesChannelCodeLabel}</th>
                <th className="p-2 text-start">{d.salesChannelNameLabel}</th>
                <th className="p-2 text-start">{d.salesChannelPriceListLabel}</th>
                <th className="p-2 text-start"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="p-2 font-mono">{row.code}</td>
                  <td className="p-2">
                    {locale === "ar" ? row.nameAr ?? row.name : row.name}
                  </td>
                  <td className="p-2">
                    {row.priceListId !== null ? priceListNameById.get(row.priceListId) ?? "—" : "—"}
                  </td>
                  <td className="p-2 flex items-center gap-2">
                    <Badge tone={row.isActive ? "primary" : "neutral"}>
                      {row.isActive ? d.salesChannelActive : d.salesChannelInactive}
                    </Badge>
                    {row.isActive ? (
                      <Button variant="secondary" disabled={busy} onClick={() => lifecycle(row.id, "deactivate")}>
                        {d.salesChannelDeactivate}
                      </Button>
                    ) : (
                      <Button variant="secondary" disabled={busy} onClick={() => lifecycle(row.id, "activate")}>
                        {d.salesChannelActivate}
                      </Button>
                    )}
                    <Button variant="secondary" disabled={busy} onClick={() => openUpdate(row)}>
                      {d.salesChannelUpdate}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* The create dialog. */}
      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={d.salesChannelCreateTitle}
      >
        <div className="flex flex-col gap-3 min-w-80">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelCodeLabel}</span>
            <Input value={code} onValueChange={setCode} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelNameLabel}</span>
            <Input value={name} onValueChange={setName} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelNameArLabel}</span>
            <Input value={nameAr} onValueChange={setNameAr} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelPriceListLabel}</span>
            {priceListSelect(createPriceListId, setCreatePriceListId)}
          </label>
          <Button disabled={busy || code === "" || name === ""} onClick={create}>
            {d.salesChannelCreateSubmit}
          </Button>
        </div>
      </Dialog>

      {/* The update dialog (NO code field — the registry key is immutable). */}
      <Dialog
        open={updateOpen}
        onOpenChange={setUpdateOpen}
        title={d.salesChannelUpdateTitle}
      >
        <div className="flex flex-col gap-3 min-w-80">
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelNameLabel}</span>
            <Input value={updateName} onValueChange={setUpdateName} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelNameArLabel}</span>
            <Input value={updateNameAr} onValueChange={setUpdateNameAr} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span>{d.salesChannelPriceListLabel}</span>
            {priceListSelect(updatePriceListId, setUpdatePriceListId)}
          </label>
          <Button disabled={busy || updateName === ""} onClick={update}>
            {d.salesChannelUpdate}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
