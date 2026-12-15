"use client";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASONAL SHIFT PATTERN — the pack
 * card's shift tab (the pattern authoring + the apply plane):
 *
 * 1. THE PATTERN READOUT: the pack's 7-entry weekly pattern (the 045
 *    roster engine's own applyRotation contract — Monday…Sunday, each a
 *    shift-template id or null = a rostered day off) rendered with the
 *    engine's own slots.
 * 2. THE UN-AUTHORED FLOOR: the shipped all-days-off DEFAULT pattern
 *    (never authored) renders the honest note — the apply act refuses
 *    it (the api's own typed SeasonShiftPatternError — the seam's
 *    floor, never a whole window of guessed day-off cells).
 * 3. THE IN-STATE AUTHORING LAW: a PURE shiftPattern patch stays legal
 *    on an ACTIVE pack (the roster's live working config); every other
 *    member froze at activation. An archived pack's pattern is
 *    read-only (history).
 * 4. THE APPLY: the 045 engine applies the pattern VERBATIM over the
 *    pack window (its own validations, typed refusals, MANUAL-cell
 *    preservation, and audit ride unchanged — never a second roster
 *    engine). The employee picker is the payroll register's own rows;
 *    an unavailable read degrades to the manual-ids input (the
 *    print-studio precedent).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { bffFetch } from "../lib/client-api";
import type {
  EmployeeListRow,
  HrShiftRow,
  SeasonPackView,
  SeasonShiftApplied,
} from "../lib/api-types";
import { localizedName } from "../lib/messages";
import { seasonPatternDayLabels } from "../lib/season-packs-labels";

export function SeasonPackShift({
  locale,
  pack,
  shiftTemplates,
  employees,
  canManage,
}: {
  locale: Locale;
  pack: SeasonPackView;
  shiftTemplates: readonly HrShiftRow[];
  employees: readonly EmployeeListRow[];
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const dayLabels = seasonPatternDayLabels(d);
  const pattern = pack.shiftPattern;
  const unauthored =
    !Array.isArray(pattern) || pattern.length !== 7 || pattern.every((entry) => entry === null);
  const archived = pack.status === "archived";

  const [draft, setDraft] = useState<readonly string[]>(() =>
    Array.from({ length: 7 }, (_, index) => pattern[index] ?? ""),
  );
  const [employeeIds, setEmployeeIds] = useState<ReadonlySet<string>>(new Set());
  const [manualEmployeeIds, setManualEmployeeIds] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SeasonShiftApplied | null>(null);

  const shiftLabel = (shiftId: string): string => {
    const shift = shiftTemplates.find((candidate) => candidate.id === shiftId);
    if (shift === undefined) {
      return shiftId;
    }
    return `${shift.code} — ${localizedName(shift.name, shift.nameAr, locale)}`;
  };

  function setSlot(index: number, value: string): void {
    setDraft((current) => current.map((entry, i) => (i === index ? value : entry)));
  }

  function toggleEmployee(employeeId: string): void {
    setEmployeeIds((current) => {
      const next = new Set(current);
      if (next.has(employeeId)) {
        next.delete(employeeId);
      } else {
        next.add(employeeId);
      }
      return next;
    });
  }

  async function savePattern(): Promise<void> {
    setSaving(true);
    setNotice(null);
    setError(null);
    // THE PURE PATTERN PATCH — the only non-draft edit the frozen
    // machine admits (the in-state operations law).
    const response = await bffFetch<SeasonPackView>(`localization/season-packs/${pack.id}`, {
      method: "PATCH",
      body: {
        shiftPattern: draft.map((entry) => (entry === "" ? null : entry)),
      },
    });
    setSaving(false);
    if (!response.ok) {
      // The typed refusals (the pattern floor; the frozen-machine
      // refusal on any other member) surface with their status.
      setError(`${d.seasonPacksActionFailed} (${response.status})`);
      return;
    }
    setNotice(d.seasonPacksShiftSavedNotice);
  }

  async function applyPattern(): Promise<void> {
    setSaving(true);
    setNotice(null);
    setError(null);
    setResult(null);
    const selected =
      employees.length > 0
        ? [...employeeIds]
        : manualEmployeeIds
            .split(/[\s,]+/)
            .map((entry) => entry.trim())
            .filter((entry) => entry !== "");
    const response = await bffFetch<SeasonShiftApplied>(
      `localization/season-packs/${pack.id}/shift-pattern`,
      { method: "POST", body: { employeeIds: selected } },
    );
    setSaving(false);
    if (!response.ok) {
      // The seam's own floors (the un-authored pattern; the engine's
      // own typed refusals) surface with their status — never a
      // guessed roster.
      setError(`${d.seasonPacksActionFailed} (${response.status})`);
      return;
    }
    setResult(response.data);
    setNotice(d.seasonPacksShiftAppliedNotice);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.seasonPacksShiftTitle} description={d.seasonPacksPatternHint}>
        {unauthored ? <InfoNotice>{d.seasonPacksShiftPatternUnauthored}</InfoNotice> : null}
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="season-shift-readout">
          {dayLabels.map((label, index) => {
            const entry = pattern[index];
            return (
              <li
                key={label}
                data-testid={`season-shift-slot-${index}`}
                className="flex flex-col gap-0.5 rounded-md border border-subtle bg-surface px-3 py-2"
              >
                <span className="text-xs text-gray-500">{label}</span>
                <span className="text-sm text-gray-900">
                  {entry === null || entry === undefined
                    ? d.seasonPacksPatternDayOff
                    : shiftLabel(entry)}
                </span>
              </li>
            );
          })}
        </ol>
        {canManage && !archived ? (
          <div className="mt-3 flex flex-col gap-2 border-t border-subtle pt-3">
            <h3 className="text-sm font-semibold text-gray-900">{d.seasonPacksShiftAuthorTitle}</h3>
            <p className="text-xs text-gray-600">{d.seasonPacksShiftAuthorHint}</p>
            <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="season-shift-editor">
              {dayLabels.map((label, index) =>
                shiftTemplates.length > 0 ? (
                  <li key={label}>
                    <Select
                      id={`season-shift-slot-${index}`}
                      label={label}
                      value={draft[index] ?? ""}
                      onValueChange={(value) => setSlot(index, value)}
                      options={[
                        { value: "", label: d.seasonPacksPatternDayOff },
                        ...shiftTemplates.map((shift) => ({
                          value: shift.id,
                          label: `${shift.code} — ${localizedName(shift.name, shift.nameAr, locale)}`,
                        })),
                      ]}
                    />
                  </li>
                ) : (
                  <li key={label}>
                    <Input
                      label={label}
                      value={draft[index] ?? ""}
                      onValueChange={(value) => setSlot(index, value)}
                      placeholder={d.seasonPacksPatternDayOff}
                      hint={d.seasonPacksManualIdHint}
                      mono
                    />
                  </li>
                ),
              )}
            </ol>
            <div>
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => void savePattern()}
              >
                {d.seasonPacksShiftSaveAction}
              </Button>
            </div>
          </div>
        ) : null}
        {archived ? <InfoNotice>{d.seasonPacksShiftArchivedNote}</InfoNotice> : null}
      </Card>

      {canManage && !archived ? (
        <Card title={d.seasonPacksShiftApplyTitle} description={d.seasonPacksShiftApplyHint}>
          {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
          {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
          {employees.length > 0 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-sm text-gray-700">{d.seasonPacksShiftEmployeesLabel}</legend>
              <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3" data-testid="season-shift-employees">
                {employees.map((employee) => (
                  <li key={employee.id}>
                    <label className="flex items-center gap-2 rounded-sm px-1 py-1 text-sm hover:bg-surface-sunken">
                      <input
                        type="checkbox"
                        checked={employeeIds.has(employee.id)}
                        onChange={() => toggleEmployee(employee.id)}
                      />
                      <span className="truncate">
                        {employee.code} — {localizedName(employee.name, employee.nameAr, locale)}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          ) : (
            <div className="w-full max-w-md">
              <Input
                label={d.seasonPacksShiftEmployeesLabel}
                value={manualEmployeeIds}
                onValueChange={setManualEmployeeIds}
                hint={d.seasonPacksManualIdHint}
                mono
              />
            </div>
          )}
          <div className="mt-3">
            <Button
              disabled={
                saving ||
                unauthored ||
                (employees.length > 0 ? employeeIds.size === 0 : manualEmployeeIds.trim() === "")
              }
              onClick={() => void applyPattern()}
            >
              {d.seasonPacksShiftApplyAction}
            </Button>
          </div>
          {result !== null ? (
            <div
              data-testid="season-shift-result"
              className="mt-3 flex flex-col gap-1 rounded-md border border-default bg-surface-card px-3 py-2"
            >
              <p className="text-sm text-gray-900">
                {d.seasonPacksShiftResultCells}:{" "}
                <span className="font-mono tabular-nums" dir="ltr">
                  {result.cellsWritten}
                </span>
              </p>
              <p className="text-sm text-gray-900">
                {d.seasonPacksShiftResultManual}:{" "}
                <span className="font-mono tabular-nums" dir="ltr">
                  {result.manualPreserved}
                </span>
              </p>
              <p className="text-sm text-gray-900">
                {d.seasonPacksShiftResultDays}:{" "}
                <span className="font-mono tabular-nums" dir="ltr">
                  {result.days}
                </span>
              </p>
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
