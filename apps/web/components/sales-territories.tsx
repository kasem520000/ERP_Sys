"use client";

/**
 * PHASE-060 (W-178 — T-05, MASTER-PLAN D-06) — the territories console at
 * /sales/territories: the geographic/rule tree (the code-ordered register
 * with the parent links + the active/inactive badges + the soft-disable
 * note) + the selected territory's assignment windows (the partner/rep
 * lanes with the validity window; the add dialog enforces the
 * exactly-one-target law + the window order at the zod floor; THE
 * OVERLAP LAW renders the service's clear error) + the partner's
 * territory resolution read.
 */
import { useEffect, useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  PartnerRow,
  TenantUserRow,
  TerritoryAssignmentWireRow,
  TerritoryWireRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName, localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

export function SalesTerritoriesConsole({
  locale,
  initialTerritories,
  partners,
  users,
}: {
  locale: Locale;
  initialTerritories: readonly TerritoryWireRow[];
  partners: readonly PartnerRow[];
  users: readonly TenantUserRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [territories, setTerritories] = useState<readonly TerritoryWireRow[]>(initialTerritories);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(initialTerritories[0]?.id ?? null);
  const [assignments, setAssignments] = useState<readonly TerritoryAssignmentWireRow[]>([]);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [parent, setParent] = useState("");

  // The assignment dialog.
  const [assignOpen, setAssignOpen] = useState(false);
  const [lane, setLane] = useState<"PARTNER" | "REP">("PARTNER");
  const [assignPartner, setAssignPartner] = useState("");
  const [assignUser, setAssignUser] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validTo, setValidTo] = useState("");

  const selected = useMemo(
    () => territories.find((row) => row.id === selectedId) ?? null,
    [territories, selectedId],
  );
  const territoryLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const territory of territories) {
      map.set(
        territory.id,
        `${territory.code} · ${localizedName(territory.name, territory.nameAr, locale)}`,
      );
    }
    return map;
  }, [territories, locale]);
  const partnerLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const partner of partners) {
      map.set(partner.id, `${partner.code} · ${localizedName(partner.name, partner.nameAr, locale)}`);
    }
    return map;
  }, [partners, locale]);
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

  async function refreshTerritories(): Promise<void> {
    const res = await bffFetch<readonly TerritoryWireRow[]>("sales/territories");
    if (res.ok) setTerritories(res.data);
    else setError(localizedApiError(d, res.error));
  }

  async function loadAssignments(id: string): Promise<void> {
    const res = await bffFetch<readonly TerritoryAssignmentWireRow[]>(
      `sales/territories/${id}/assignments`,
    );
    if (res.ok) setAssignments(res.data);
    else setError(localizedApiError(d, res.error));
  }

  useEffect(() => {
    if (selectedId === null) return;
    void loadAssignments(selectedId);
  }, [selectedId]);

  async function submitCreate(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<TerritoryWireRow>("sales/territories", {
      method: "POST",
      body: {
        code,
        name,
        nameAr: nameAr === "" ? null : nameAr,
        parentId: parent === "" ? null : parent,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setCreateOpen(false);
    setCode("");
    setName("");
    setNameAr("");
    setParent("");
    setNotice(d.salesTerritoryCreatedNotice);
    await refreshTerritories();
  }

  async function submitAssignment(): Promise<void> {
    if (selectedId === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<TerritoryAssignmentWireRow>(
      `sales/territories/${selectedId}/assignments`,
      {
        method: "POST",
        body: {
          partnerId: lane === "PARTNER" ? assignPartner : null,
          userId: lane === "REP" ? assignUser : null,
          validFrom,
          validTo: validTo === "" ? null : validTo,
        },
      },
    );
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setAssignOpen(false);
    setValidFrom("");
    setValidTo("");
    setNotice(d.salesTerritoryAssignedNotice);
    await loadAssignments(selectedId);
  }

  async function removeAssignment(assignmentId: string): Promise<void> {
    if (selectedId === null) return;
    setBusy(true);
    setError(null);
    const res = await bffFetch<{ deleted: boolean }>(
      `sales/territories/${selectedId}/assignments/${assignmentId}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setNotice(d.salesTerritoryUnassignedNotice);
    await loadAssignments(selectedId);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{d.salesTerritoryTitle}</h1>
        <Button
          disabled={busy}
          onClick={() => {
            setCreateOpen(true);
          }}
        >
          {d.salesTerritoryCreate}
        </Button>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        {/* The tree register. */}
        <div className="flex max-h-[70vh] flex-col gap-2 overflow-y-auto">
          {territories.length === 0 ? (
            <p className="text-sm text-muted-foreground">{d.salesTerritoryEmpty}</p>
          ) : null}
          {territories.map((territory) => (
            <button
              key={territory.id}
              type="button"
              className={`rounded-xl border p-3 text-start shadow-e1 ${
                territory.id === selectedId
                  ? "border-primary bg-muted/40"
                  : "border-border bg-background hover:bg-muted/20"
              }`}
              onClick={() => {
                setSelectedId(territory.id);
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">
                  {territory.code} · {localizedName(territory.name, territory.nameAr, locale)}
                </span>
                <Badge tone={territory.isActive ? "primary" : "neutral"}>
                  {territory.isActive ? d.salesTerritoryActive : d.salesTerritoryInactive}
                </Badge>
              </div>
              {territory.parentId !== null &&
              territoryLabelById.get(territory.parentId) !== undefined ? (
                <div className="mt-1 text-xs text-muted-foreground">
                  ↳ {territoryLabelById.get(territory.parentId)}
                </div>
              ) : null}
            </button>
          ))}
        </div>

        {/* The selected territory's assignment windows. */}
        <div className="flex flex-col gap-3">
          {selected === null ? (
            <p className="text-sm text-muted-foreground">{d.salesTerritoryNoneSelected}</p>
          ) : (
            <div className="rounded-xl border border-border bg-background p-4 shadow-e1">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">
                  {d.salesTerritoryAssignmentsTitle} ({assignments.length})
                </h2>
                <Button
                  disabled={busy || !selected.isActive}
                  onClick={() => {
                    setLane("PARTNER");
                    setAssignOpen(true);
                  }}
                >
                  {d.salesTerritoryAssign}
                </Button>
              </div>
              {!selected.isActive ? (
                <p className="mb-2 text-xs text-muted-foreground">{d.salesTerritoryDisabledHint}</p>
              ) : null}
              <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
                {assignments.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{d.salesTerritoryNoAssignments}</p>
                ) : null}
                {assignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-card p-2"
                  >
                    <div className="text-xs">
                      <Badge tone={assignment.partnerId !== null ? "primary" : "neutral"}>
                        {assignment.partnerId !== null
                          ? d.salesTerritoryLanePartner
                          : d.salesTerritoryLaneRep}
                      </Badge>
                      <span className="ms-2">
                        {assignment.partnerId !== null
                          ? (partnerLabelById.get(assignment.partnerId) ?? assignment.partnerId)
                          : (userLabelById.get(assignment.userId ?? "") ?? assignment.userId)}
                      </span>
                      <span className="ms-2 text-muted-foreground">
                        {assignment.validFrom} → {assignment.validTo ?? "∞"}
                      </span>
                    </div>
                    <Button
                      variant="danger"
                      disabled={busy}
                      onClick={() => {
                        void removeAssignment(assignment.id);
                      }}
                    >
                      {d.salesTerritoryUnassign}
                    </Button>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{d.salesTerritoryOverlapHint}</p>
            </div>
          )}
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={d.salesTerritoryCreateTitle}>
        <div className="flex flex-col gap-3">
          <Input label={d.salesTerritoryCodeLabel} value={code} onValueChange={setCode} />
          <Input label={d.salesTerritoryNameLabel} value={name} onValueChange={setName} />
          <Input label={d.salesTerritoryNameArLabel} value={nameAr} onValueChange={setNameAr} />
          <Select
            label={d.salesTerritoryParentLabel}
            value={parent}
            onValueChange={setParent}
            options={[
              { value: "", label: d.salesTerritoryNoParent },
              ...territories
                .filter((row) => row.isActive && row.id !== selectedId)
                .map((row) => ({
                  value: row.id,
                  label: territoryLabelById.get(row.id) ?? row.code,
                })),
            ]}
          />
          <Button disabled={busy || code === "" || name === ""} onClick={submitCreate}>
            {d.salesTerritoryCreateSubmit}
          </Button>
        </div>
      </Dialog>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen} title={d.salesTerritoryAssignTitle}>
        <div className="flex flex-col gap-3">
          <Select
            label={d.salesTerritoryLaneLabel}
            value={lane}
            onValueChange={(value) => {
              setLane(value === "REP" ? "REP" : "PARTNER");
            }}
            options={[
              { value: "PARTNER", label: d.salesTerritoryLanePartner },
              { value: "REP", label: d.salesTerritoryLaneRep },
            ]}
          />
          {lane === "PARTNER" ? (
            <Select
              label={d.salesTerritoryLanePartner}
              value={assignPartner}
              onValueChange={setAssignPartner}
              options={customerPartners.map((partner) => ({
                value: partner.id,
                label: partnerLabelById.get(partner.id) ?? partner.code,
              }))}
            />
          ) : (
            <Select
              label={d.salesTerritoryLaneRep}
              value={assignUser}
              onValueChange={setAssignUser}
              options={users.map((user) => ({
                value: user.userId,
                label: userLabelById.get(user.userId) ?? user.email,
              }))}
            />
          )}
          <Input
            label={d.salesTerritoryFromLabel}
            value={validFrom}
            onValueChange={setValidFrom}
            bidiIsolate
          />
          <Input
            label={d.salesTerritoryToLabel}
            value={validTo}
            onValueChange={setValidTo}
            bidiIsolate
          />
          <Button
            disabled={
              busy ||
              validFrom === "" ||
              (lane === "PARTNER" ? assignPartner === "" : assignUser === "")
            }
            onClick={submitAssignment}
          >
            {d.salesTerritoryAssignSubmit}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
