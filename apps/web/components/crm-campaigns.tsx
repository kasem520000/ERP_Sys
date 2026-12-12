"use client";

/**
 * PHASE-060 (W-177 — T-04, MASTER-PLAN D-04) — the campaigns console at
 * /crm/campaigns:
 *
 * - the register (the campaign cards: name, the status badge, the
 *   window, the note; the create + edit dialogs — the zod floors' own
 *   mirrors);
 * - the attribution members (the LEAD|PARTNER register: add by lead or
 *   partner, remove; the exactly-one-target law rides the API);
 * - the memo costs (the dated register: add/remove — never auto-posted,
 *   the honest boundary the phase doc records);
 * - the ROI read (D-04's attribution window law: the attributed
 *   posted-invoice revenue versus Σ costs; NULL renders as the honest
 *   dash, never an Infinity).
 *
 * The members/costs/ROI loads are lazy per selected campaign (the
 * register list stays one read; the detail planes fetch on selection —
 * the lead board's own shape). The wire rows are the campaign store's
 * rows verbatim.
 */
import { useEffect, useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  CampaignCostWireRow,
  CampaignMemberWireRow,
  CampaignRoiWireRow,
  CampaignWireRow,
  LeadRow,
  PartnerRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

const STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const;
type CampaignStatus = (typeof STATUSES)[number];

function formatMoney(value: string, currency: string, locale: Locale): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function CrmCampaignsConsole({
  locale,
  initialCampaigns,
  partners,
  leads,
}: {
  locale: Locale;
  initialCampaigns: readonly CampaignWireRow[];
  partners: readonly PartnerRow[];
  leads: readonly LeadRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [campaigns, setCampaigns] = useState<readonly CampaignWireRow[]>(initialCampaigns);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The selected campaign's detail planes (lazy on selection).
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCampaigns[0]?.id ?? null,
  );
  const [members, setMembers] = useState<readonly CampaignMemberWireRow[]>([]);
  const [costs, setCosts] = useState<readonly CampaignCostWireRow[]>([]);
  const [roi, setRoi] = useState<CampaignRoiWireRow | null>(null);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createNameAr, setCreateNameAr] = useState("");
  const [createStartsOn, setCreateStartsOn] = useState("");
  const [createEndsOn, setCreateEndsOn] = useState("");
  const [createNote, setCreateNote] = useState("");

  // The edit dialog.
  const [editTarget, setEditTarget] = useState<CampaignWireRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editStatus, setEditStatus] = useState<CampaignStatus>("DRAFT");
  const [editStartsOn, setEditStartsOn] = useState("");
  const [editEndsOn, setEditEndsOn] = useState("");

  // The member dialog.
  const [memberOpen, setMemberOpen] = useState(false);
  const [memberType, setMemberType] = useState<"LEAD" | "PARTNER">("PARTNER");
  const [memberLead, setMemberLead] = useState("");
  const [memberPartner, setMemberPartner] = useState("");
  const [memberNote, setMemberNote] = useState("");

  // The cost dialog.
  const [costOpen, setCostOpen] = useState(false);
  const [costDate, setCostDate] = useState("");
  const [costAmount, setCostAmount] = useState("");
  const [costCurrency, setCostCurrency] = useState("SAR");
  const [costCategory, setCostCategory] = useState("");

  const selected = useMemo(
    () => campaigns.find((row) => row.id === selectedId) ?? null,
    [campaigns, selectedId],
  );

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
  const leadLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const lead of leads) {
      map.set(lead.id, localizedName(lead.name, lead.nameAr, locale));
    }
    return map;
  }, [leads, locale]);

  async function refreshCampaigns(): Promise<void> {
    const res = await bffFetch<readonly CampaignWireRow[]>("crm/campaigns?limit=200");
    if (res.ok) setCampaigns(res.data);
    else setError(localizedApiError(d, res.error));
  }

  async function loadDetail(id: string): Promise<void> {
    const [membersRes, costsRes, roiRes] = await Promise.all([
      bffFetch<readonly CampaignMemberWireRow[]>(`crm/campaigns/${id}/members`),
      bffFetch<readonly CampaignCostWireRow[]>(`crm/campaigns/${id}/costs`),
      bffFetch<CampaignRoiWireRow>(`crm/campaigns/${id}/roi`),
    ]);
    if (membersRes.ok) setMembers(membersRes.data);
    else setError(localizedApiError(d, membersRes.error));
    if (costsRes.ok) setCosts(costsRes.data);
    else setError(localizedApiError(d, costsRes.error));
    if (roiRes.ok) setRoi(roiRes.data);
    else setError(localizedApiError(d, roiRes.error));
  }

  useEffect(() => {
    if (selectedId === null) return;
    void loadDetail(selectedId);
    // The lazy per-selection detail load (the register list stays one
    // read; the planes fetch on selection — the lead board's shape;
    // loadDetail closes over only stable setters + the dictionary).
  }, [selectedId]);

  function statusBadgeTone(status: CampaignStatus): "neutral" | "primary" {
    // The closed Badge tone set (neutral | primary — the primitive's own
    // law): ACTIVE rides primary, everything else the neutral rail.
    return status === "ACTIVE" ? "primary" : "neutral";
  }

  function statusLabel(status: CampaignStatus): string {
    if (status === "ACTIVE") return d.crmCampaignStatusActive;
    if (status === "COMPLETED") return d.crmCampaignStatusCompleted;
    if (status === "CANCELLED") return d.crmCampaignStatusCancelled;
    return d.crmCampaignStatusDraft;
  }

  async function submitCreate(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<CampaignWireRow>("crm/campaigns", {
      method: "POST",
      body: {
        name: createName,
        nameAr: createNameAr === "" ? null : createNameAr,
        startsOn: createStartsOn === "" ? null : createStartsOn,
        endsOn: createEndsOn === "" ? null : createEndsOn,
        note: createNote === "" ? null : createNote,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setCreateOpen(false);
    setCreateName("");
    setCreateNameAr("");
    setCreateStartsOn("");
    setCreateEndsOn("");
    setCreateNote("");
    setNotice(d.crmCampaignCreatedNotice);
    await refreshCampaigns();
  }

  async function submitEdit(): Promise<void> {
    if (editTarget === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<CampaignWireRow>(`crm/campaigns/${editTarget.id}`, {
      method: "PUT",
      body: {
        name: editName,
        status: editStatus,
        startsOn: editStartsOn === "" ? null : editStartsOn,
        endsOn: editEndsOn === "" ? null : editEndsOn,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setEditTarget(null);
    setNotice(d.crmCampaignUpdatedNotice);
    await refreshCampaigns();
    if (selectedId !== null) await loadDetail(selectedId);
  }

  async function submitMember(): Promise<void> {
    if (selectedId === null) return;
    if (memberType === "LEAD" && memberLead === "") return;
    if (memberType === "PARTNER" && memberPartner === "") return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<CampaignMemberWireRow>(`crm/campaigns/${selectedId}/members`, {
      method: "POST",
      body: {
        memberType,
        ...(memberType === "LEAD" ? { leadId: memberLead } : { partnerId: memberPartner }),
        note: memberNote === "" ? null : memberNote,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setMemberOpen(false);
    setMemberLead("");
    setMemberPartner("");
    setMemberNote("");
    setNotice(d.crmCampaignMemberAddedNotice);
    if (selectedId !== null) await loadDetail(selectedId);
  }

  async function removeMember(memberId: string): Promise<void> {
    if (selectedId === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<{ deleted: boolean }>(
      `crm/campaigns/${selectedId}/members/${memberId}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setNotice(d.crmCampaignMemberRemovedNotice);
    if (selectedId !== null) await loadDetail(selectedId);
  }

  async function submitCost(): Promise<void> {
    if (selectedId === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<CampaignCostWireRow>(`crm/campaigns/${selectedId}/costs`, {
      method: "POST",
      body: {
        incurredOn: costDate,
        amount: costAmount,
        currencyCode: costCurrency,
        category: costCategory === "" ? null : costCategory,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setCostOpen(false);
    setCostDate("");
    setCostAmount("");
    setCostCategory("");
    setNotice(d.crmCampaignCostAddedNotice);
    if (selectedId !== null) await loadDetail(selectedId);
  }

  async function removeCost(costId: string): Promise<void> {
    if (selectedId === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<{ deleted: boolean }>(
      `crm/campaigns/${selectedId}/costs/${costId}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setNotice(d.crmCampaignCostRemovedNotice);
    if (selectedId !== null) await loadDetail(selectedId);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{d.crmCampaignTitle}</h1>
        <Button
          disabled={busy}
          onClick={() => {
            setCreateOpen(true);
          }}
        >
          {d.crmCampaignCreate}
        </Button>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        {/* The register list. */}
        <div className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto">
          {campaigns.length === 0 ? (
            <p className="text-sm text-muted-foreground">{d.crmCampaignEmpty}</p>
          ) : null}
          {campaigns.map((campaign) => (
            <button
              key={campaign.id}
              type="button"
              className={`rounded-xl border p-3 text-start shadow-e1 ${
                campaign.id === selectedId
                  ? "border-primary bg-muted/40"
                  : "border-border bg-background hover:bg-muted/20"
              }`}
              onClick={() => {
                setSelectedId(campaign.id);
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">
                  {localizedName(campaign.name, campaign.nameAr, locale)}
                </span>
                <Badge tone={statusBadgeTone(campaign.status)}>{statusLabel(campaign.status)}</Badge>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                {campaign.startsOn ?? "—"} → {campaign.endsOn ?? "—"}
              </div>
            </button>
          ))}
        </div>

        {/* The selected campaign's planes. */}
        <div className="flex flex-col gap-4">
          {selected === null ? (
            <p className="text-sm text-muted-foreground">{d.crmCampaignNoneSelected}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background p-4 shadow-e1">
                <div className="flex flex-col gap-1">
                  <span className="text-base font-bold">
                    {localizedName(selected.name, selected.nameAr, locale)}
                  </span>
                  {selected.note !== null ? (
                    <span className="text-xs text-muted-foreground">{selected.note}</span>
                  ) : null}
                </div>
                <Button
                  disabled={busy}
                  onClick={() => {
                    setEditTarget(selected);
                    setEditName(selected.name);
                    setEditStatus(selected.status);
                    setEditStartsOn(selected.startsOn ?? "");
                    setEditEndsOn(selected.endsOn ?? "");
                  }}
                >
                  {d.crmCampaignEdit}
                </Button>
              </div>

              {/* The ROI read (D-04's window law; NULL renders as the honest dash). */}
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-background p-4 shadow-e1 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-muted-foreground">{d.crmCampaignRoiRevenue}</div>
                  <div className="text-sm font-semibold">
                    {roi === null ? "—" : formatMoney(roi.attributedRevenue, "SAR", locale)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{d.crmCampaignRoiCost}</div>
                  <div className="text-sm font-semibold">
                    {roi === null ? "—" : formatMoney(roi.totalCost, "SAR", locale)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{d.crmCampaignRoiPercent}</div>
                  <div className="text-sm font-semibold">
                    {roi === null || roi.roiPercent === null ? "—" : `${roi.roiPercent}%`}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">{d.crmCampaignRoiInvoices}</div>
                  <div className="text-sm font-semibold">
                    {roi === null ? "—" : roi.attributedInvoiceCount}
                  </div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{d.crmCampaignRoiHint}</p>

              {/* The members. */}
              <div className="rounded-xl border border-border bg-background p-4 shadow-e1">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    {d.crmCampaignMembersTitle} ({members.length})
                  </h2>
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setMemberType("PARTNER");
                      setMemberOpen(true);
                    }}
                  >
                    {d.crmCampaignMemberAdd}
                  </Button>
                </div>
                <div className="flex max-h-56 flex-col gap-2 overflow-y-auto">
                  {members.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{d.crmCampaignMembersEmpty}</p>
                  ) : null}
                  {members.map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-card p-2"
                    >
                      <div className="text-xs">
                        <Badge tone={member.memberType === "LEAD" ? "neutral" : "primary"}>
                          {member.memberType === "LEAD"
                            ? d.crmCampaignMemberLead
                            : d.crmCampaignMemberPartner}
                        </Badge>
                        <span className="ms-2">
                          {member.memberType === "LEAD"
                            ? (leadLabelById.get(member.leadId ?? "") ?? member.leadId)
                            : (partnerLabelById.get(member.partnerId ?? "") ?? member.partnerId)}
                        </span>
                      </div>
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() => {
                          void removeMember(member.id);
                        }}
                      >
                        {d.crmCampaignRemove}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {/* The costs. */}
              <div className="rounded-xl border border-border bg-background p-4 shadow-e1">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">
                    {d.crmCampaignCostsTitle} ({costs.length})
                  </h2>
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setCostOpen(true);
                    }}
                  >
                    {d.crmCampaignCostAdd}
                  </Button>
                </div>
                <div className="flex max-h-56 flex-col gap-2 overflow-y-auto">
                  {costs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{d.crmCampaignCostsEmpty}</p>
                  ) : null}
                  {costs.map((cost) => (
                    <div
                      key={cost.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-card p-2"
                    >
                      <div className="text-xs">
                        <span className="font-medium">
                          {formatMoney(cost.amount, cost.currencyCode, locale)}
                        </span>
                        <span className="ms-2 text-muted-foreground">{cost.incurredOn}</span>
                        {cost.category !== null ? (
                          <Badge tone="neutral">{cost.category}</Badge>
                        ) : null}
                      </div>
                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() => {
                          void removeCost(cost.id);
                        }}
                      >
                        {d.crmCampaignRemove}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={d.crmCampaignCreateTitle}>
        <div className="flex flex-col gap-3">
          <Input label={d.crmCampaignNameLabel} value={createName} onValueChange={setCreateName} />
          <Input
            label={d.crmCampaignNameArLabel}
            value={createNameAr}
            onValueChange={setCreateNameAr}
          />
          <Input
            label={d.crmCampaignStartsLabel}
            value={createStartsOn}
            onValueChange={setCreateStartsOn}
            bidiIsolate
          />
          <Input
            label={d.crmCampaignEndsLabel}
            value={createEndsOn}
            onValueChange={setCreateEndsOn}
            bidiIsolate
          />
          <Input label={d.crmCampaignNoteLabel} value={createNote} onValueChange={setCreateNote} />
          <Button disabled={busy || createName.trim() === ""} onClick={submitCreate}>
            {d.crmCampaignCreateSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        title={d.crmCampaignEditTitle}
      >
        <div className="flex flex-col gap-3">
          <Input label={d.crmCampaignNameLabel} value={editName} onValueChange={setEditName} />
          <Select
            label={d.crmCampaignStatusLabel}
            value={editStatus}
            onValueChange={(value) => {
              setEditStatus(value as CampaignStatus);
            }}
            options={STATUSES.map((status) => ({
              value: status,
              label: statusLabel(status),
            }))}
          />
          <Input
            label={d.crmCampaignStartsLabel}
            value={editStartsOn}
            onValueChange={setEditStartsOn}
            bidiIsolate
          />
          <Input
            label={d.crmCampaignEndsLabel}
            value={editEndsOn}
            onValueChange={setEditEndsOn}
            bidiIsolate
          />
          <Button disabled={busy || editName.trim() === ""} onClick={submitEdit}>
            {d.crmCampaignEditSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog open={memberOpen} onOpenChange={setMemberOpen} title={d.crmCampaignMemberTitle}>
        <div className="flex flex-col gap-3">
          <Select
            label={d.crmCampaignMemberTypeLabel}
            value={memberType}
            onValueChange={(value) => {
              setMemberType(value === "LEAD" ? "LEAD" : "PARTNER");
            }}
            options={[
              { value: "PARTNER", label: d.crmCampaignMemberPartner },
              { value: "LEAD", label: d.crmCampaignMemberLead },
            ]}
          />
          {memberType === "PARTNER" ? (
            <Select
              label={d.crmCampaignMemberPartner}
              value={memberPartner}
              onValueChange={setMemberPartner}
              options={customerPartners.map((partner) => ({
                value: partner.id,
                label: partnerLabelById.get(partner.id) ?? partner.code,
              }))}
            />
          ) : (
            <Select
              label={d.crmCampaignMemberLead}
              value={memberLead}
              onValueChange={setMemberLead}
              options={leads.map((lead) => ({
                value: lead.id,
                label: leadLabelById.get(lead.id) ?? lead.id,
              }))}
            />
          )}
          <Input label={d.crmCampaignNoteLabel} value={memberNote} onValueChange={setMemberNote} />
          <Button
            disabled={
              busy ||
              (memberType === "LEAD" ? memberLead === "" : memberPartner === "")
            }
            onClick={submitMember}
          >
            {d.crmCampaignMemberSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog open={costOpen} onOpenChange={setCostOpen} title={d.crmCampaignCostTitle}>
        <div className="flex flex-col gap-3">
          <Input
            label={d.crmCampaignCostDateLabel}
            value={costDate}
            onValueChange={setCostDate}
            bidiIsolate
          />
          <Input
            label={d.crmCampaignCostAmountLabel}
            value={costAmount}
            onValueChange={setCostAmount}
            inputMode="decimal"
          />
          <Input
            label={d.crmCampaignCostCurrencyLabel}
            value={costCurrency}
            onValueChange={setCostCurrency}
            bidiIsolate
          />
          <Input
            label={d.crmCampaignCostCategoryLabel}
            value={costCategory}
            onValueChange={setCostCategory}
          />
          <Button disabled={busy || costDate === "" || costAmount === ""} onClick={submitCost}>
            {d.crmCampaignCostSubmit}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
