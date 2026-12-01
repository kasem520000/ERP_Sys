"use client";

/**
 * PHASE-053 (W-63 — T-13, A-09/D-08, G-69) THE PARTNER-NETTING
 * DOCUMENT UI — the dual-role partner's AR/AP open items (the
 * subledger's own grouping + the netting register's remaining — the
 * partial carry's read face) + THE PAIRS BUILDER (every pair applies
 * an AR item and an AP item together; the applied figures are the
 * document-currency amounts, the header figures the engine's own
 * G-69 stamps) + the approval-gated lifecycle (submit → approve →
 * the paired posting; reject/cancel with their own guards).
 *
 * THE DATA-SLOT SHAPE: the page server-fetches the documents; every
 * act rides the bffFetch client path with the typed-refusal surfaces.
 * The partner picker rides the partners list when the session holds
 * partners.view — otherwise the raw uuid input (the group-close
 * board's own precedent).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Dialog, Input, useToast, type DataTableColumn } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ApiErrorBody,
  NettingApplicationRow,
  NettingDocumentRow,
  NettingDocumentView,
  NettingOpenItemRow,
  PartnerRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedAccountingError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** One pairs-builder row (an AR item × an AP item × the applied amount). */
interface PairDraft {
  arKey: string;
  apKey: string;
  appliedAmount: string;
}

function itemKey(item: NettingOpenItemRow): string {
  return `${item.sourceType}:${item.sourceId}`;
}

function moneyCell(value: string): JSX.Element {
  return (
    <span className="font-mono tabular-nums" dir="ltr">
      {value}
    </span>
  );
}

export function AccountingNettingBoard({
  locale,
  initialDocuments,
  documentsError,
  initialPartners,
  canAct,
}: {
  locale: Locale;
  initialDocuments: readonly NettingDocumentRow[] | null;
  documentsError: ApiErrorBody | null;
  initialPartners: readonly PartnerRow[] | null;
  canAct: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [error, setError] = useState<ApiErrorBody | null>(documentsError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [documents, setDocuments] = useState<readonly NettingDocumentRow[] | null>(
    initialDocuments,
  );
  const [partners] = useState<readonly PartnerRow[] | null>(initialPartners);

  // The open-items read (per the partner picker's own load act).
  const [partnerId, setPartnerId] = useState("");
  const [openItems, setOpenItems] = useState<readonly NettingOpenItemRow[] | null>(null);
  const [itemsError, setItemsError] = useState<ApiErrorBody | null>(null);

  // The create dialog's own state.
  const [createOpen, setCreateOpen] = useState(false);
  const [entryDate, setEntryDate] = useState("");
  const [description, setDescription] = useState("");
  const [pairs, setPairs] = useState<PairDraft[]>([{ arKey: "", apKey: "", appliedAmount: "" }]);

  // The detail dialog's own state.
  const [detail, setDetail] = useState<NettingDocumentView | null>(null);

  const arItems = (openItems ?? []).filter((item) => item.side === "AR");
  const apItems = (openItems ?? []).filter((item) => item.side === "AP");

  async function loadOpenItems(): Promise<void> {
    if (partnerId === "") return;
    setBusy(true);
    setItemsError(null);
    const items = await bffFetch<readonly NettingOpenItemRow[]>(
      `accounting/netting/open-items?partnerId=${partnerId}`,
    );
    setBusy(false);
    if (!items.ok) {
      setItemsError(items.error);
      setOpenItems(null);
      return;
    }
    setOpenItems(items.data);
  }

  async function refreshDocuments(): Promise<void> {
    const refreshed = await bffFetch<readonly NettingDocumentRow[]>("accounting/netting/documents");
    if (refreshed.ok) {
      setDocuments(refreshed.data);
    }
  }

  async function createDocument(): Promise<void> {
    if (partnerId === "" || entryDate === "") return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const body = {
      partnerId,
      entryDate,
      ...(description.trim() === "" ? {} : { description: description.trim() }),
      pairs: pairs
        .filter((pair) => pair.arKey !== "" && pair.apKey !== "" && pair.appliedAmount.trim() !== "")
        .map((pair) => {
          const [arType, arId] = pair.arKey.split(":");
          const [apType, apId] = pair.apKey.split(":");
          return {
            ar: { sourceType: arType, sourceId: arId, appliedAmount: pair.appliedAmount.trim() },
            ap: { sourceType: apType, sourceId: apId, appliedAmount: pair.appliedAmount.trim() },
          };
        }),
    };
    const created = await bffFetch<NettingDocumentRow>("accounting/netting/documents", {
      method: "POST",
      body,
    });
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    await refreshDocuments();
    setCreateOpen(false);
    setPairs([{ arKey: "", apKey: "", appliedAmount: "" }]);
    setDescription("");
    setNotice(d.accountingNettingCreated);
    toast({ tone: "success", title: d.accountingNettingCreated });
  }

  async function lifecycleAct(row: NettingDocumentRow, action: string, body?: unknown): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    const acted = await bffFetch<NettingDocumentRow>(`accounting/netting/documents/${row.id}/${action}`, {
      method: "POST",
      body: body ?? {},
    });
    setBusy(false);
    if (!acted.ok) {
      setError(acted.error);
      return;
    }
    await refreshDocuments();
    if (detail !== null && detail.document.id === acted.data.id) {
      setDetail({ ...detail, document: acted.data });
    }
    setNotice(acted.data.status);
  }

  async function openDetail(row: NettingDocumentRow): Promise<void> {
    setBusy(true);
    setError(null);
    const view = await bffFetch<NettingDocumentView>(`accounting/netting/documents/${row.id}`);
    setBusy(false);
    if (!view.ok) {
      setError(view.error);
      return;
    }
    setDetail(view.data);
  }

  const localizedError = error === null ? null : localizedAccountingError(d, error);
  const localizedItemsError = itemsError === null ? null : localizedAccountingError(d, itemsError);

  const itemColumns = (): DataTableColumn<NettingOpenItemRow>[] => [
    {
      id: "source",
      header: activeLocaleHeader(d.accountingNettingSource),
      accessor: (item) => item.sourceType,
      render: (item) => (
        <span className="font-mono text-xs" dir="ltr">
          {`${item.sourceType}:${item.sourceId.slice(0, 8)}…`}
        </span>
      ),
    },
    {
      id: "currency",
      header: activeLocaleHeader(d.accountingNettingOpenAmount),
      accessor: (item) => item.currencyCode,
      render: (item) => (
        <span>
          {moneyCell(item.openAmount)}{" "}
          <span className="text-xs text-gray-500" dir="ltr">
            {item.currencyCode}
          </span>
        </span>
      ),
    },
    {
      id: "carriedBase",
      header: activeLocaleHeader(d.accountingNettingCarriedBase),
      accessor: (item) => item.carriedBase,
      render: (item) => moneyCell(item.carriedBase),
    },
    {
      id: "applied",
      header: activeLocaleHeader(d.accountingNettingApplied),
      accessor: (item) => item.appliedBase,
      render: (item) => moneyCell(item.appliedBase),
    },
    {
      id: "remaining",
      header: activeLocaleHeader(d.accountingNettingRemaining),
      accessor: (item) => item.remainingBase,
      render: (item) => moneyCell(item.remainingBase),
    },
    {
      id: "lastEntry",
      header: activeLocaleHeader(d.accountingNettingLastEntry),
      accessor: (item) => item.lastEntryDate,
      render: (item) => (
        <span className="text-xs" dir="ltr">
          {formatDateTime(item.lastEntryDate, locale)}
        </span>
      ),
    },
  ];

  const documentColumns: DataTableColumn<NettingDocumentRow>[] = [
    {
      id: "docNo",
      header: activeLocaleHeader(d.accountingNettingDocNo),
      accessor: (row) => row.docNo,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.docNo}
        </span>
      ),
    },
    {
      id: "entryDate",
      header: activeLocaleHeader(d.accountingNettingEntryDate),
      accessor: (row) => row.entryDate,
      render: (row) => (
        <span className="text-xs" dir="ltr">
          {formatDateTime(row.entryDate, locale)}
        </span>
      ),
    },
    {
      id: "currency",
      header: activeLocaleHeader(d.accountingNettingOpenAmount),
      accessor: (row) => row.currencyCode,
      render: (row) => (
        <span dir="ltr">
          {row.currencyCode} · <span className="font-mono">{row.exchangeRate}</span>
        </span>
      ),
    },
    {
      id: "arApplied",
      header: activeLocaleHeader(d.accountingNettingArApplied),
      accessor: (row) => row.arApplied,
      render: (row) => moneyCell(row.arApplied),
    },
    {
      id: "apApplied",
      header: activeLocaleHeader(d.accountingNettingApApplied),
      accessor: (row) => row.apApplied,
      render: (row) => moneyCell(row.apApplied),
    },
    {
      id: "status",
      header: activeLocaleHeader(d.colStatus),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">
          {row.status}
        </span>
      ),
    },
    {
      id: "actions",
      header: activeLocaleHeader(""),
      accessor: (row) => row.status,
      render: (row) => (
        <span className="flex gap-2">
          <Button variant="secondary" onClick={() => void openDetail(row)} disabled={busy}>
            {d.accountingNettingDetail}
          </Button>
          {!canAct ? null : row.status === "DRAFT" ? (
            <Button variant="secondary" onClick={() => void lifecycleAct(row, "submit")} disabled={busy}>
              {d.accountingSubmit}
            </Button>
          ) : row.status === "PENDING_APPROVAL" ? (
            <>
              <Button variant="secondary" onClick={() => void lifecycleAct(row, "approve")} disabled={busy}>
                {d.accountingApprove}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const reason = window.prompt(d.accountingReject);
                  if (reason !== null && reason.trim().length >= 3) {
                    void lifecycleAct(row, "reject", { reason: reason.trim() });
                  }
                }}
                disabled={busy}
              >
                {d.accountingReject}
              </Button>
            </>
          ) : row.status === "APPROVED" ? (
            <Button onClick={() => void lifecycleAct(row, "post")} disabled={busy}>
              {d.accountingPost}
            </Button>
          ) : null}
          {!canAct || (row.status !== "DRAFT" && row.status !== "PENDING_APPROVAL") ? null : (
            <Button variant="secondary" onClick={() => void lifecycleAct(row, "cancel")} disabled={busy}>
              {d.accountingCancel}
            </Button>
          )}
        </span>
      ),
    },
  ];

  const applicationColumns: DataTableColumn<NettingApplicationRow>[] = [
    {
      id: "side",
      header: activeLocaleHeader(d.accountingNettingSource),
      accessor: (row) => row.side,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {`${row.side} · ${row.sourceType}:${row.sourceId.slice(0, 8)}…`}
        </span>
      ),
    },
    {
      id: "appliedAmount",
      header: activeLocaleHeader(d.accountingNettingAppliedAmount),
      accessor: (row) => row.appliedAmount,
      render: (row) => moneyCell(row.appliedAmount),
    },
    {
      id: "appliedBase",
      header: activeLocaleHeader(d.accountingNettingCarriedBase),
      accessor: (row) => row.appliedBase,
      render: (row) => moneyCell(row.appliedBase),
    },
    {
      id: "rate",
      header: activeLocaleHeader(d.accountingIcRate),
      accessor: (row) => row.exchangeRate,
      render: (row) => moneyCell(row.exchangeRate),
    },
    {
      id: "pairKey",
      header: activeLocaleHeader(d.accountingNettingPairs),
      accessor: (row) => row.pairKey,
      render: (row) => (
        <span className="font-mono text-xs" dir="ltr">
          {row.pairKey.slice(0, 8)}…
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {localizedError !== null ? <ErrorNotice>{localizedError}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <Card
        title={d.accountingNettingOpenItems}
        actions={
          canAct ? (
            <Button
              onClick={() => {
                setCreateOpen(true);
              }}
              disabled={busy || openItems === null}
            >
              {d.accountingNettingCreate}
            </Button>
          ) : null
        }
      >
        <div className="flex flex-wrap items-end gap-3">
          {partners !== null && partners.length > 0 ? (
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.accountingNettingPickPartner}</span>
              <select
                value={partnerId}
                onChange={(event) => setPartnerId(event.target.value)}
                className="min-w-64 rounded-md border border-input bg-background px-3 py-2"
              >
                <option value="">—</option>
                {partners.map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {`${partner.code} — ${locale === "ar" ? partner.nameAr ?? partner.name : partner.name}`}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <Input
              label={d.accountingNettingPartnerInput}
              value={partnerId}
              onValueChange={setPartnerId}
              placeholder="00000000-0000-0000-0000-000000000000"
              mono
            />
          )}
          <Button variant="secondary" onClick={() => void loadOpenItems()} disabled={busy || partnerId === ""}>
            {d.accountingNettingLoadPartner}
          </Button>
        </div>
        {localizedItemsError !== null ? (
          <div className="mt-3">
            <ErrorNotice>{localizedItemsError}</ErrorNotice>
          </div>
        ) : null}
        {openItems !== null ? (
          <div className="mt-3 flex flex-col gap-4">
            <DataTable
              columns={itemColumns()}
              rows={[...arItems]}
              rowKey={(item) => `${item.side}:${item.sourceType}:${item.sourceId}`}
              empty={{ title: d.accountingNettingEmpty }}
            />
            <DataTable
              columns={itemColumns()}
              rows={[...apItems]}
              rowKey={(item) => `${item.side}:${item.sourceType}:${item.sourceId}`}
              empty={{ title: d.accountingNettingEmpty }}
            />
          </div>
        ) : null}
      </Card>

      <Card title={d.accountingNettingHeading}>
        <DataTable
          columns={documentColumns}
          rows={[...(documents ?? [])]}
          rowKey={(row) => row.id}
          empty={{ title: d.accountingNettingEmpty }}
        />
      </Card>

      {createOpen ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setCreateOpen(false);
            }
          }}
          title={d.accountingNettingCreate}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.accountingNettingEntryDate}</span>
              <input
                type="date"
                value={entryDate}
                onChange={(event) => setEntryDate(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
              />
            </label>
            <Input
              label={d.accountingDescription}
              value={description}
              onValueChange={setDescription}
            />
            <span className="text-sm font-medium">{d.accountingNettingPairs}</span>
            {pairs.map((pair, index) => (
              <div key={index} className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-sm">
                  <span>{d.accountingNettingArItem}</span>
                  <select
                    value={pair.arKey}
                    onChange={(event) =>
                      setPairs((current) =>
                        current.map((row, i) => (i === index ? { ...row, arKey: event.target.value } : row)),
                      )
                    }
                    className="min-w-56 rounded-md border border-input bg-background px-3 py-2"
                  >
                    <option value="">—</option>
                    {arItems.map((item) => (
                      <option key={itemKey(item)} value={itemKey(item)}>
                        {`${item.sourceType}:${item.sourceId.slice(0, 8)}… (${item.openAmount} ${item.currencyCode})`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span>{d.accountingNettingApItem}</span>
                  <select
                    value={pair.apKey}
                    onChange={(event) =>
                      setPairs((current) =>
                        current.map((row, i) => (i === index ? { ...row, apKey: event.target.value } : row)),
                      )
                    }
                    className="min-w-56 rounded-md border border-input bg-background px-3 py-2"
                  >
                    <option value="">—</option>
                    {apItems.map((item) => (
                      <option key={itemKey(item)} value={itemKey(item)}>
                        {`${item.sourceType}:${item.sourceId.slice(0, 8)}… (${item.openAmount} ${item.currencyCode})`}
                      </option>
                    ))}
                  </select>
                </label>
                <Input
                  label={d.accountingNettingAppliedAmount}
                  value={pair.appliedAmount}
                  onValueChange={(appliedAmount) =>
                    setPairs((current) =>
                      current.map((row, i) => (i === index ? { ...row, appliedAmount } : row)),
                    )
                  }
                  mono
                />
                <Button
                  variant="secondary"
                  onClick={() => setPairs((current) => current.filter((_, i) => i !== index))}
                  disabled={pairs.length === 1}
                >
                  {d.accountingNettingRemovePair}
                </Button>
              </div>
            ))}
            <div>
              <Button
                variant="secondary"
                onClick={() => setPairs((current) => [...current, { arKey: "", apKey: "", appliedAmount: "" }])}
              >
                {d.accountingNettingAddPair}
              </Button>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                {d.commonCancel}
              </Button>
              <Button
                onClick={() => void createDocument()}
                disabled={busy || entryDate === "" || pairs.every((pair) => pair.arKey === "" || pair.apKey === "")}
              >
                {d.commonSave}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}

      {detail !== null ? (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) {
              setDetail(null);
            }
          }}
          title={`${d.accountingNettingDetail} — ${detail.document.docNo}`}
        >
          <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-sm border border-subtle bg-gray-100 px-1.5 py-0.5 text-xs">
                {detail.document.status}
              </span>
              {detail.document.journalEntryId !== null ? (
                <span className="font-mono text-xs text-gray-500" dir="ltr">
                  {`${d.accountingNettingJournal}: ${detail.document.journalEntryId}`}
                </span>
              ) : null}
            </p>
            <p className="text-sm">
              {`${d.accountingNettingArApplied}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {detail.document.arApplied}
              </span>
              {" · "}
              {`${d.accountingNettingApApplied}: `}
              <span className="font-mono tabular-nums" dir="ltr">
                {detail.document.apApplied}
              </span>
            </p>
            <DataTable
              columns={applicationColumns}
              rows={[...detail.applications]}
              rowKey={(row) => row.id}
              empty={{ title: d.accountingNettingEmpty }}
            />
            <div className="flex justify-end">
              <Button variant="secondary" onClick={() => setDetail(null)}>
                {d.commonCancel}
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
