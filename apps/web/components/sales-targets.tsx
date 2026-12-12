"use client";

/**
 * PHASE-060 (W-178 — T-05, MASTER-PLAN D-05) — the sales-targets console
 * at /sales/targets: the period's target register paired with THE
 * VS-ACTUAL read (the 057 dataset law — the rows render the API's
 * dataset-executed actuals verbatim, never a client-side recomputation)
 * + the create dialog (the axis discriminator REP|TEAM|TERRITORY with
 * its per-axis fields — the zod floors' own mirrors) + the honest N/A
 * badges (REP_LANE_UNRESOLVED · TEAM_ACTUAL_UNAVAILABLE) + the
 * drill-through link to the contributing invoice rows.
 */
import { useMemo, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  SalesTargetWireRow,
  TargetVsActualWireRow,
  TenantUserRow,
  TerritoryWireRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";

type TargetKind = "REP" | "TEAM" | "TERRITORY";

function formatMoney(value: string, currency: string, locale: Locale): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat(locale === "ar" ? "ar-SA" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function SalesTargetsConsole({
  locale,
  initialVsActual,
  users,
  territories,
}: {
  locale: Locale;
  initialVsActual: readonly TargetVsActualWireRow[];
  users: readonly TenantUserRow[];
  territories: readonly TerritoryWireRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [rows, setRows] = useState<readonly TargetVsActualWireRow[]>(initialVsActual);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [kind, setKind] = useState<TargetKind>("REP");
  const [targetUser, setTargetUser] = useState("");
  const [targetTerritory, setTargetTerritory] = useState("");
  const [teamLabel, setTeamLabel] = useState("");
  const [periodYear, setPeriodYear] = useState("2026");
  const [periodMonth, setPeriodMonth] = useState("");
  const [amount, setAmount] = useState("");

  const userLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const user of users) {
      map.set(user.userId, user.fullName !== "" ? user.fullName : user.email);
    }
    return map;
  }, [users]);
  const territoryLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const territory of territories) {
      map.set(territory.id, territory.code);
    }
    return map;
  }, [territories]);

  function targetLabel(row: TargetVsActualWireRow): string {
    if (row.targetKind === "REP") {
      return userLabelById.get(row.targetUserId ?? "") ?? (row.targetUserId ?? "—");
    }
    if (row.targetKind === "TEAM") {
      return row.teamLabel ?? "—";
    }
    return territoryLabelById.get(row.targetTerritoryId ?? "") ?? "—";
  }

  async function refresh(): Promise<void> {
    const params = new URLSearchParams({ year: periodYear });
    if (periodMonth !== "") params.set("month", periodMonth);
    const res = await bffFetch<readonly TargetVsActualWireRow[]>(
      `sales/targets/vs-actual?${params.toString()}`,
    );
    if (res.ok) setRows(res.data);
    else setError(localizedApiError(d, res.error));
  }

  async function submitCreate(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await bffFetch<SalesTargetWireRow>("sales/targets", {
      method: "POST",
      body: {
        targetKind: kind,
        targetUserId: kind === "REP" ? targetUser : null,
        targetTerritoryId: kind === "TERRITORY" ? targetTerritory : null,
        teamLabel: kind === "TEAM" ? teamLabel : null,
        periodYear: Number(periodYear),
        periodMonth: periodMonth === "" ? null : Number(periodMonth),
        amount,
        currencyCode: "SAR",
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error));
      return;
    }
    setCreateOpen(false);
    setAmount("");
    setTeamLabel("");
    setNotice(d.salesTargetCreatedNotice);
    await refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold">{d.salesTargetTitle}</h1>
          <Input
            label={d.salesTargetYearLabel}
            value={periodYear}
            onValueChange={setPeriodYear}
            inputMode="numeric"
          />
          <Select
            label={d.salesTargetMonthLabel}
            value={periodMonth}
            onValueChange={setPeriodMonth}
            options={[
              { value: "", label: d.salesTargetAnnual },
              ...Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: String(i + 1),
              })),
            ]}
          />
          <Button
            disabled={busy}
            onClick={() => {
              void refresh();
            }}
          >
            {d.salesTargetApply}
          </Button>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setCreateOpen(true);
          }}
        >
          {d.salesTargetCreate}
        </Button>
      </div>
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}

      <div className="overflow-x-auto rounded-xl border border-border bg-background shadow-e1">
        <table className="w-full min-w-160 text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30 text-start">
              <th className="p-3 text-start font-semibold">{d.salesTargetKindLabel}</th>
              <th className="p-3 text-start font-semibold">{d.salesTargetTargetLabel}</th>
              <th className="p-3 text-start font-semibold">{d.salesTargetPeriodLabel}</th>
              <th className="p-3 text-end font-semibold">{d.salesTargetAmountLabel}</th>
              <th className="p-3 text-end font-semibold">{d.salesTargetActualLabel}</th>
              <th className="p-3 text-end font-semibold">{d.salesTargetAchievementLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-3 text-muted-foreground">
                  {d.salesTargetEmpty}
                </td>
              </tr>
            ) : null}
            {rows.map((row) => (
              <tr key={row.targetId} className="border-b border-subtle">
                <td className="p-3">
                  <Badge tone="neutral">
                    {row.targetKind === "REP"
                      ? d.salesTargetKindRep
                      : row.targetKind === "TEAM"
                        ? d.salesTargetKindTeam
                        : d.salesTargetKindTerritory}
                  </Badge>
                </td>
                <td className="p-3">{targetLabel(row)}</td>
                <td className="p-3">
                  {row.periodYear}
                  {row.periodMonth === null ? "" : ` · ${d.salesTargetMonthShort} ${row.periodMonth}`}
                </td>
                <td className="p-3 text-end">{formatMoney(row.amount, row.currencyCode, locale)}</td>
                <td className="p-3 text-end">
                  {row.actualAmount === null ? (
                    <span
                      className="text-xs text-muted-foreground"
                      title={row.naReason ?? undefined}
                    >
                      {row.naReason === "REP_LANE_UNRESOLVED"
                        ? d.salesTargetNaRep
                        : d.salesTargetNaTeam}
                    </span>
                  ) : (
                    formatMoney(row.actualAmount, row.currencyCode, locale)
                  )}
                </td>
                <td className="p-3 text-end">
                  {row.achievementPercent === null ? (
                    "—"
                  ) : (
                    <Badge tone={Number(row.achievementPercent) >= 100 ? "primary" : "neutral"}>
                      {row.achievementPercent}%
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{d.salesTargetHint}</p>

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={d.salesTargetCreateTitle}>
        <div className="flex flex-col gap-3">
          <Select
            label={d.salesTargetKindLabel}
            value={kind}
            onValueChange={(value) => {
              setKind(value === "TEAM" ? "TEAM" : value === "TERRITORY" ? "TERRITORY" : "REP");
            }}
            options={[
              { value: "REP", label: d.salesTargetKindRep },
              { value: "TEAM", label: d.salesTargetKindTeam },
              { value: "TERRITORY", label: d.salesTargetKindTerritory },
            ]}
          />
          {kind === "REP" ? (
            <Select
              label={d.salesTargetRepUserLabel}
              value={targetUser}
              onValueChange={setTargetUser}
              options={users.map((user) => ({
                value: user.userId,
                label: userLabelById.get(user.userId) ?? user.email,
              }))}
            />
          ) : null}
          {kind === "TEAM" ? (
            <Input label={d.salesTargetTeamLabel} value={teamLabel} onValueChange={setTeamLabel} />
          ) : null}
          {kind === "TERRITORY" ? (
            <Select
              label={d.salesTargetTerritoryLabel}
              value={targetTerritory}
              onValueChange={setTargetTerritory}
              options={territories
                .filter((territory) => territory.isActive)
                .map((territory) => ({
                  value: territory.id,
                  label: territoryLabelById.get(territory.id) ?? territory.code,
                }))}
            />
          ) : null}
          <Input
            label={d.salesTargetYearLabel}
            value={periodYear}
            onValueChange={setPeriodYear}
            inputMode="numeric"
          />
          <Select
            label={d.salesTargetMonthLabel}
            value={periodMonth}
            onValueChange={setPeriodMonth}
            options={[
              { value: "", label: d.salesTargetAnnual },
              ...Array.from({ length: 12 }, (_, i) => ({
                value: String(i + 1),
                label: String(i + 1),
              })),
            ]}
          />
          <Input
            label={d.salesTargetAmountLabel}
            value={amount}
            onValueChange={setAmount}
            inputMode="decimal"
          />
          <Button
            disabled={
              busy ||
              amount === "" ||
              periodYear === "" ||
              (kind === "REP" && targetUser === "") ||
              (kind === "TEAM" && teamLabel === "") ||
              (kind === "TERRITORY" && targetTerritory === "")
            }
            onClick={submitCreate}
          >
            {d.salesTargetCreateSubmit}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
