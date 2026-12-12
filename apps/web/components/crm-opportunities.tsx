"use client";

/**
 * PHASE-060 (W-176 — T-03, D-01/D-02/D-03) — the opportunity pipeline
 * board at /crm/opportunities:
 *
 * - the stage columns (the tenant's configurable ladder — the OPEN
 *   columns first-class, the WON/LOST columns the closed rails);
 * - drag-between-stages (HTML5 DnD — the drop calls the audited move
 *   endpoint; a drop on a LOST column opens the reason dialog; the WON
 *   drop freezes the card — INV-043's exclusion law renders the frozen
 *   rows outside the weighted header);
 * - the weighted header per OPEN column (INV-043's shared derivation —
 *   the /opportunities/weighted rows verbatim, never a client-side
 *   recomputation);
 * - the create dialog (title, stage, partner, owner, value, probability
 *   override, expected close, note);
 * - the edit dialog (while OPEN only — the frozen guard's own law);
 * - the summary bar: the weighted total + the open count (the KPI feed
 *   the 057 engine's opportunity surfaces read at their own wave).
 *
 * The wire rows are the pipeline store's rows verbatim (the stage join
 * carries the closed-set derivation on every read).
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  OpportunityWireRow,
  PartnerRow,
  PipelineStageWireRow,
  TenantUserRow,
  WeightedPipelineWireRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

function formatMoney(value: string, currency: string, locale: Locale): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function CrmOpportunitiesBoard({
  locale,
  initialStages,
  initialRows,
  initialWeighted,
  users,
  partners,
}: {
  locale: Locale;
  initialStages: readonly PipelineStageWireRow[];
  initialRows: readonly OpportunityWireRow[];
  initialWeighted: readonly WeightedPipelineWireRow[];
  users: readonly TenantUserRow[];
  partners: readonly PartnerRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [stages, setStages] = useState<readonly PipelineStageWireRow[]>(initialStages);
  const [rows, setRows] = useState<readonly OpportunityWireRow[]>(initialRows);
  const [weighted, setWeighted] = useState<readonly WeightedPipelineWireRow[]>(initialWeighted);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The drag state + the LOST-reason dialog.
  const [dragId, setDragId] = useState<string | null>(null);
  const [lostTarget, setLostTarget] = useState<OpportunityWireRow | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [lostStageId, setLostStageId] = useState("");

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createStage, setCreateStage] = useState("");
  const [createPartner, setCreatePartner] = useState("");
  const [createOwner, setCreateOwner] = useState("");
  const [createValue, setCreateValue] = useState("");
  const [createProbability, setCreateProbability] = useState("");
  const [createCloseDate, setCreateCloseDate] = useState("");
  const [createNote, setCreateNote] = useState("");

  // The edit dialog (OPEN rows only).
  const [editTarget, setEditTarget] = useState<OpportunityWireRow | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editValue, setEditValue] = useState("");
  const [editProbability, setEditProbability] = useState("");
  const [editCloseDate, setEditCloseDate] = useState("");

  const openStages = useMemo(() => stages.filter((stage) => stage.kind === "OPEN"), [stages]);
  const closedStages = useMemo(() => stages.filter((stage) => stage.kind !== "OPEN"), [stages]);

  const userLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const user of users) {
      map.set(user.userId, user.fullName !== "" ? user.fullName : user.email);
    }
    return map;
  }, [users]);

  const customerPartners = useMemo(
    () =>
      partners.filter(
        (partner) =>
          (partner.kind === "CUSTOMER" || partner.kind === "BOTH") && partner.deletedAt === null,
      ),
    [partners],
  );
  const partnerLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const partner of partners) {
      map.set(partner.id, `${partner.code} · ${localizedName(partner.name, partner.nameAr, locale)}`);
    }
    return map;
  }, [partners, locale]);

  const byStage = useMemo(() => {
    const map = new Map<string, OpportunityWireRow[]>();
    for (const row of rows) {
      const list = map.get(row.stageId) ?? [];
      list.push(row);
      map.set(row.stageId, list);
    }
    return map;
  }, [rows]);

  const weightedByStage = useMemo(() => {
    const map = new Map<string, WeightedPipelineWireRow>();
    for (const row of weighted) map.set(row.stageId, row);
    return map;
  }, [weighted]);

  const weightedTotal = useMemo(
    () => weighted.reduce((sum, row) => sum + Number(row.weightedValue), 0),
    [weighted],
  );
  const currency = rows[0]?.currencyCode ?? "SAR";

  async function refresh(): Promise<void> {
    const [stagesRes, rowsRes, weightedRes] = await Promise.all([
      bffFetch<readonly PipelineStageWireRow[]>("crm/pipeline-stages"),
      bffFetch<readonly OpportunityWireRow[]>("crm/opportunities?limit=200"),
      bffFetch<readonly WeightedPipelineWireRow[]>("crm/opportunities/weighted"),
    ]);
    if (stagesRes.ok) setStages(stagesRes.data);
    else setError(localizedApiError(d, stagesRes.error));
    if (rowsRes.ok) setRows(rowsRes.data);
    else setError(localizedApiError(d, rowsRes.error));
    if (weightedRes.ok) setWeighted(weightedRes.data);
    else setError(localizedApiError(d, weightedRes.error));
  }

  async function moveOpportunity(id: string, stageId: string, reason?: string): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<OpportunityWireRow>(`crm/opportunities/${id}/move`, {
      method: "POST",
      body: reason === undefined ? { stageId } : { stageId, reason },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setNotice(d.crmOppMovedNotice);
    await refresh();
  }

  function onDropStage(stage: PipelineStageWireRow): void {
    const id = dragId;
    setDragId(null);
    if (id === null) return;
    const row = rows.find((candidate) => candidate.id === id);
    if (row === undefined) return;
    if (row.stageId === stage.id) return;
    if (stage.kind === "LOST") {
      // The reason dialog (the D-02 law — a LOST move requires a reason).
      setLostTarget(row);
      setLostStageId(stage.id);
      setLostReason("");
      return;
    }
    void moveOpportunity(id, stage.id);
  }

  async function submitLost(): Promise<void> {
    if (lostTarget === null) return;
    await moveOpportunity(lostTarget.id, lostStageId, lostReason);
    setLostTarget(null);
  }

  async function submitCreate(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<OpportunityWireRow>("crm/opportunities", {
      method: "POST",
      body: {
        title: createTitle,
        stageId: createStage,
        partnerId: createPartner === "" ? null : createPartner,
        ownerUserId: createOwner === "" ? null : createOwner,
        value: createValue,
        currencyCode: currency,
        probabilityOverride: createProbability === "" ? null : Number(createProbability),
        expectedCloseDate: createCloseDate === "" ? null : createCloseDate,
        note: createNote === "" ? null : createNote,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setCreateOpen(false);
    setCreateTitle("");
    setCreateValue("");
    setCreateProbability("");
    setCreateCloseDate("");
    setCreateNote("");
    setNotice(d.crmOppCreatedNotice);
    await refresh();
  }

  async function submitEdit(): Promise<void> {
    if (editTarget === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<OpportunityWireRow>(`crm/opportunities/${editTarget.id}`, {
      method: "PUT",
      body: {
        title: editTitle,
        value: editValue,
        probabilityOverride: editProbability === "" ? null : Number(editProbability),
        expectedCloseDate: editCloseDate === "" ? null : editCloseDate,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setEditTarget(null);
    setNotice(d.crmOppUpdatedNotice);
    await refresh();
  }

  function stageColumn(stage: PipelineStageWireRow, closed: boolean): JSX.Element {
    const stageRows = byStage.get(stage.id) ?? [];
    const weightedRow = weightedByStage.get(stage.id);
    return (
      <div
        key={stage.id}
        onDragOver={(event) => {
          if (!closed) event.preventDefault();
        }}
        onDrop={() => {
          if (!closed) onDropStage(stage);
        }}
        className={`flex min-w-[260px] flex-1 flex-col gap-3 rounded-xl border p-3 ${
          closed ? "border-border/40 bg-muted/20" : "border-border bg-background"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold">
              {localizedName(stage.name, stage.nameAr, locale)}
            </div>
            <div className="text-xs text-muted-foreground">
              {stage.kind === "OPEN"
                ? `${d.crmOppStageProbability} ${stage.probabilityDefault}%`
                : stage.kind === "WON"
                  ? d.crmOppStageWon
                  : d.crmOppStageLost}
            </div>
          </div>
          <Badge tone={stage.kind === "WON" ? "primary" : "neutral"}>{stageRows.length}</Badge>
        </div>
        {stage.kind === "OPEN" && weightedRow !== undefined ? (
          <div className="rounded-lg bg-muted/50 px-2 py-1 text-xs">
            {formatMoney(weightedRow.weightedValue, currency, locale)} · {d.crmOppWeighted}
          </div>
        ) : null}
        <div className="flex max-h-[62vh] flex-col gap-2 overflow-y-auto">
          {stageRows.map((row) => (
            // A plain draggable surface (the catalog Card is presentational
            // only — the token classes composed per DESIGN_SYSTEM §4).
            // eslint-disable-next-line jsx-a11y/no-static-element-interactions
            <div
              key={row.id}
              role="button"
              tabIndex={0}
              className={`cursor-pointer rounded-lg border border-subtle bg-surface-card p-2 shadow-e1 ${
                row.stageKind === "OPEN" ? "" : "opacity-70"
              }`}
              draggable={row.stageKind === "OPEN"}
              onDragStart={() => {
                setDragId(row.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  if (row.stageKind !== "OPEN") return;
                  setEditTarget(row);
                  setEditTitle(row.title);
                  setEditValue(row.value);
                  setEditProbability(row.probabilityOverride?.toString() ?? "");
                  setEditCloseDate(row.expectedCloseDate ?? "");
                }
              }}
              onClick={() => {
                if (row.stageKind !== "OPEN") return;
                setEditTarget(row);
                setEditTitle(row.title);
                setEditValue(row.value);
                setEditProbability(row.probabilityOverride?.toString() ?? "");
                setEditCloseDate(row.expectedCloseDate ?? "");
              }}
            >
              <div className="text-sm font-medium">{row.title}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {formatMoney(row.value, row.currencyCode, locale)}
                {" · "}
                {row.probabilityOverride ?? row.stageProbability}%
              </div>
              {row.ownerUserId !== null && userLabelById.get(row.ownerUserId) !== undefined ? (
                <div className="text-xs text-muted-foreground">
                  {userLabelById.get(row.ownerUserId)}
                </div>
              ) : null}
              {row.stageKind === "LOST" && row.lostReason !== null ? (
                <div className="mt-1 text-xs text-destructive">{row.lostReason}</div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold">{d.crmOppBoardTitle}</h1>
          <Badge tone="primary">
            {d.crmOppWeightedTotal}: {formatMoney(weightedTotal.toString(), currency, locale)}
          </Badge>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setCreateStage(openStages[0]?.id ?? "");
            setCreateOpen(true);
          }}
        >
          {d.crmOppCreate}
        </Button>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      <div className="flex gap-3 overflow-x-auto pb-2">
        {openStages.map((stage) => stageColumn(stage, false))}
        {closedStages.map((stage) => stageColumn(stage, true))}
      </div>
      <p className="text-xs text-muted-foreground">{d.crmOppDragHint}</p>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={d.crmOppCreateTitle}>
        <div className="flex flex-col gap-3">
          <Input label={d.crmOppTitleLabel} value={createTitle} onValueChange={setCreateTitle} />
          <Select
            label={d.crmOppStageLabel}
            value={createStage}
            onValueChange={setCreateStage}
            options={openStages.map((stage) => ({
              value: stage.id,
              label: localizedName(stage.name, stage.nameAr, locale),
            }))}
          />
          <Select
            label={d.crmOppPartnerLabel}
            value={createPartner}
            onValueChange={setCreatePartner}
            options={[
              { value: "", label: d.crmOppNoPartner },
              ...customerPartners.map((partner) => ({
                value: partner.id,
                label: partnerLabelById.get(partner.id) ?? partner.code,
              })),
            ]}
          />
          <Select
            label={d.crmOppOwnerLabel}
            value={createOwner}
            onValueChange={setCreateOwner}
            options={[
              { value: "", label: d.crmOppNoOwner },
              ...users.map((user) => ({
                value: user.userId,
                label: userLabelById.get(user.userId) ?? user.email,
              })),
            ]}
          />
          <Input label={d.crmOppValueLabel} value={createValue} onValueChange={setCreateValue} inputMode="decimal" />
          <Input
            label={d.crmOppProbabilityLabel}
            value={createProbability}
            onValueChange={setCreateProbability}
            inputMode="numeric"
          />
          <Input
            label={d.crmOppCloseDateLabel}
            value={createCloseDate}
            onValueChange={setCreateCloseDate}
            bidiIsolate
          />
          <Input label={d.crmOppNoteLabel} value={createNote} onValueChange={setCreateNote} />
          <Button disabled={busy || createTitle === "" || createValue === ""} onClick={submitCreate}>
            {d.crmOppCreateSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        title={d.crmOppEditTitle}
      >
        <div className="flex flex-col gap-3">
          <Input label={d.crmOppTitleLabel} value={editTitle} onValueChange={setEditTitle} />
          <Input label={d.crmOppValueLabel} value={editValue} onValueChange={setEditValue} inputMode="decimal" />
          <Input
            label={d.crmOppProbabilityLabel}
            value={editProbability}
            onValueChange={setEditProbability}
            inputMode="numeric"
          />
          <Input
            label={d.crmOppCloseDateLabel}
            value={editCloseDate}
            onValueChange={setEditCloseDate}
            bidiIsolate
          />
          <Button disabled={busy || editTitle === "" || editValue === ""} onClick={submitEdit}>
            {d.crmOppEditSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={lostTarget !== null}
        onOpenChange={(open) => {
          if (!open) setLostTarget(null);
        }}
        title={d.crmOppLostTitle}
      >
        <div className="flex flex-col gap-3">
          <Input
            label={d.crmOppLostReasonLabel}
            value={lostReason}
            onValueChange={setLostReason}
          />
          <Button disabled={busy || lostReason.trim() === ""} onClick={submitLost}>
            {d.crmOppLostSubmit}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
