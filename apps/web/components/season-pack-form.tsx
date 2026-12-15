"use client";

/**
 * PHASE-063 (W-236 — T-06, DF-02): THE SEASON PACK CREATE FORM — the
 * seasonal register's own authoring editor:
 *
 * 1. THE WINDOW LAW (the fiscal machinery stays Gregorian — D-02): the
 *    window is two ISO dates the owner types; the HIJRI DERIVATION is
 *    a SUGGESTION the Umm al-Qura service computes (GET
 *    localization/season-windows — the single source, never a
 *    fabricated season window). The readout renders the derived window
 *    through the DUAL-DATE discipline (the per-user calendar
 *    preference) with the REQUIRES_VERIFICATION disclosure VERBATIM
 *    (the payload's own noteEn/noteAr + the chip — the tabular
 *    approximation can diverge from official moon-sighting
 *    announcements near month boundaries); applying it only fills the
 *    two inputs (the owner stays the author).
 * 2. THE CUSTOM FLOOR: a custom-kind window is NEVER derived (the
 *    domain's own law — the owner types it); the form renders the
 *    honest note instead of the readout.
 * 3. THE TEMPLATE LAW: budget_template + shift_pattern are PAYLOADS
 *    the existing engines consume — the budget template is the
 *    ACCOUNTS-scope seasonal amount set (bounded lines, money
 *    non-negative ≤ 4dp); the shift pattern is EXACTLY seven entries
 *    Monday…Sunday, each a shift-template id or a rostered day off
 *    (the 045 applyRotation contract verbatim).
 * 4. THE HONEST PICKER FALLBACKS: when the picker register read was
 *    unavailable (the account/shift reads' own 403 floors), the form
 *    degrades to the manual-id input (the print-studio manual run-id
 *    precedent) — never a fabricated picker.
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { DualDate } from "./dual-date";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { bffFetch } from "../lib/client-api";
import { formatMessage } from "../lib/messages";
import type {
  AccountRow,
  HrShiftRow,
  SeasonKind,
  SeasonPackView,
  SeasonWindowSuggestion,
} from "../lib/api-types";
import type { CalendarPreference } from "../lib/hijri-calendar";
import { seasonKindOptions, seasonPatternDayLabels } from "../lib/season-packs-labels";

/** One budget-template draft line (the form's own working shape). */
interface TemplateLineDraft {
  accountId: string;
  amount: string;
}

const EMPTY_LINE: TemplateLineDraft = { accountId: "", amount: "" };

export function SeasonPackForm({
  locale,
  calendar,
  accounts,
  shiftTemplates,
  onCreated,
}: {
  locale: Locale;
  calendar: CalendarPreference;
  accounts: readonly AccountRow[];
  shiftTemplates: readonly HrShiftRow[];
  onCreated?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [kind, setKind] = useState<SeasonKind>("ramadan");
  const [windowStart, setWindowStart] = useState("");
  const [windowEnd, setWindowEnd] = useState("");
  const [note, setNote] = useState("");
  const [noteAr, setNoteAr] = useState("");
  // The Hijri derivation read's own state — the AH input + the derived
  // suggestion (never applied until the owner applies it).
  const [ah, setAh] = useState("1447");
  const [suggestion, setSuggestion] = useState<SeasonWindowSuggestion | null>(null);
  const [deriving, setDeriving] = useState(false);
  const [deriveError, setDeriveError] = useState<string | null>(null);
  const [templateLines, setTemplateLines] = useState<readonly TemplateLineDraft[]>([EMPTY_LINE]);
  const [pattern, setPattern] = useState<readonly string[]>(Array<string>(7).fill(""));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dayLabels = seasonPatternDayLabels(d);
  const derived = kind !== "custom";

  const deriveWindow = useCallback(async (): Promise<void> => {
    setDeriving(true);
    setDeriveError(null);
    const result = await bffFetch<SeasonWindowSuggestion>(
      `localization/season-windows?kind=${encodeURIComponent(kind)}&ah=${encodeURIComponent(ah)}`,
    );
    setDeriving(false);
    if (result.ok) {
      setSuggestion(result.data);
    } else {
      // The typed refusal (an AH outside the shipped tabular range, a
      // malformed year) surfaces honestly — never a fabricated window.
      setSuggestion(null);
      setDeriveError(`${d.seasonPacksDerivationFailed} (${result.status})`);
    }
  }, [ah, kind, d.seasonPacksDerivationFailed]);

  function applySuggestion(): void {
    if (suggestion === null) {
      return;
    }
    setWindowStart(suggestion.startIso);
    setWindowEnd(suggestion.endIso);
  }

  function setPatternSlot(index: number, value: string): void {
    setPattern((current) => current.map((entry, i) => (i === index ? value : entry)));
  }

  async function submit(): Promise<void> {
    setSaving(true);
    setNotice(null);
    setError(null);
    const lines = templateLines
      .filter((line) => line.accountId !== "" && line.amount !== "")
      .map((line) => ({ accountId: line.accountId, amount: line.amount }));
    const result = await bffFetch<SeasonPackView>("localization/season-packs", {
      method: "POST",
      body: {
        name,
        nameAr: nameAr === "" ? null : nameAr,
        kind,
        windowStart,
        windowEnd,
        budgetTemplate: { lines },
        // The 7-entry contract: "" (the day-off slot) becomes null — the
        // applyRotation payload's own law.
        shiftPattern: pattern.map((entry) => (entry === "" ? null : entry)),
        note: note === "" ? null : note,
        noteAr: noteAr === "" ? null : noteAr,
      },
    });
    setSaving(false);
    if (!result.ok) {
      // The typed refusal (the name/window/template/pattern floors)
      // surfaces with its status — the honest shape, never a guess.
      setError(`${d.seasonPacksActionFailed} (${result.status})`);
      return;
    }
    setNotice(d.seasonPacksCreatedNotice);
    // The honest reset — the created pack is the register's own row now.
    setName("");
    setNameAr("");
    setKind("ramadan");
    setWindowStart("");
    setWindowEnd("");
    setNote("");
    setNoteAr("");
    setSuggestion(null);
    setTemplateLines([EMPTY_LINE]);
    setPattern(Array<string>(7).fill(""));
    await onCreated?.();
  }

  const canSubmit =
    name.trim() !== "" && windowStart !== "" && windowEnd !== "" && !saving;

  return (
    <Card title={d.seasonPacksCreateTitle} description={d.seasonPacksSubtitle}>
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Input
            label={d.seasonPacksNameLabel}
            value={name}
            onValueChange={setName}
            required
          />
          <Input label={d.seasonPacksNameArLabel} value={nameAr} onValueChange={setNameAr} />
          <div className="w-44">
            <Select
              id="season-pack-kind"
              label={d.seasonPacksKindLabel}
              value={kind}
              onValueChange={(value) => {
                setKind(value as SeasonKind);
                setSuggestion(null);
              }}
              options={seasonKindOptions(d)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.seasonPacksWindowStartLabel}</span>
              <input
                type="date"
                value={windowStart}
                onChange={(event) => setWindowStart(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
                data-testid="season-pack-window-start"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.seasonPacksWindowEndLabel}</span>
              <input
                type="date"
                value={windowEnd}
                onChange={(event) => setWindowEnd(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
                data-testid="season-pack-window-end"
              />
            </label>
          </div>
          <Input label={d.seasonPacksNoteLabel} value={note} onValueChange={setNote} />
          <Input label={d.seasonPacksNoteArLabel} value={noteAr} onValueChange={setNoteAr} />
        </div>

        <div className="flex flex-col gap-3" data-testid="season-window-derivation">
          <h3 className="text-sm font-semibold text-gray-900">{d.seasonPacksDerivationTitle}</h3>
          <p className="text-xs text-gray-600">{d.seasonPacksDerivationHint}</p>
          {derived ? (
            <>
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-32">
                  <Input
                    label={d.seasonPacksDerivationAhLabel}
                    value={ah}
                    onValueChange={setAh}
                    inputMode="numeric"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={deriving}
                  onClick={() => void deriveWindow()}
                >
                  {d.seasonPacksDerivationLoadAction}
                </Button>
              </div>
              {deriveError !== null ? <ErrorNotice>{deriveError}</ErrorNotice> : null}
              {suggestion !== null ? (
                <div
                  data-testid="season-window-suggestion"
                  className="flex flex-col gap-2 rounded-md border border-default bg-surface-card px-3 py-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-gray-600">{d.seasonPacksDerivationWindowLabel}:</span>
                    <span className="inline-flex flex-col gap-0" data-testid="season-window-suggestion-dates">
                      <DualDate iso={suggestion.startIso} calendar={calendar} locale={locale} />
                      <DualDate iso={suggestion.endIso} calendar={calendar} locale={locale} />
                    </span>
                    <span
                      data-testid="season-window-verification"
                      title={locale === "ar" ? suggestion.noteAr : suggestion.noteEn}
                      className="rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs text-warning-text"
                    >
                      {d.seasonPacksDerivationChip}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600">
                    {d.seasonPacksDerivationHijriMonthLabel}:{" "}
                    {locale === "ar" ? suggestion.hijriMonth.nameAr : suggestion.hijriMonth.nameEn}
                  </p>
                  <p className="text-xs text-gray-600">
                    {d.seasonPacksDerivationLengthLabel}:{" "}
                    {formatMessage(d.seasonPacksWindowDays, { count: suggestion.lengthDays })}
                  </p>
                  <p className="text-xs text-gray-500" data-testid="season-window-disclosure">
                    {locale === "ar" ? suggestion.noteAr : suggestion.noteEn}
                  </p>
                  <div>
                    <Button variant="secondary" size="sm" onClick={applySuggestion}>
                      {d.seasonPacksDerivationApplyAction}
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <InfoNotice>{d.seasonPacksDerivationCustomNote}</InfoNotice>
          )}
        </div>
      </div>

      {/* THE SEASONAL BUDGET TEMPLATE — the ACCOUNTS-scope amount set the
          existing budgeting planes materialize (never a parallel engine). */}
      <div className="mt-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{d.seasonPacksTemplateTitle}</h3>
        {templateLines.length === 0 ? (
          <p className="text-xs text-gray-500">{d.seasonPacksTemplateEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="season-template-lines">
            {templateLines.map((line, index) => (
              <li key={index} className="flex flex-wrap items-end gap-2">
                {accounts.length > 0 ? (
                  <div className="w-64">
                    <Select
                      id={`season-template-account-${index}`}
                      label={d.seasonPacksTemplateAccountLabel}
                      value={line.accountId}
                      onValueChange={(value) =>
                        setTemplateLines((current) =>
                          current.map((entry, i) =>
                            i === index ? { ...entry, accountId: value } : entry,
                          ),
                        )
                      }
                      options={accounts.map((account) => ({
                        value: account.id,
                        label: `${account.code} — ${locale === "ar" && account.nameAr !== null ? account.nameAr : account.name}`,
                      }))}
                    />
                  </div>
                ) : (
                  <div className="w-64">
                    <Input
                      label={d.seasonPacksTemplateAccountLabel}
                      value={line.accountId}
                      onValueChange={(value) =>
                        setTemplateLines((current) =>
                          current.map((entry, i) =>
                            i === index ? { ...entry, accountId: value } : entry,
                          ),
                        )
                      }
                      hint={d.seasonPacksManualIdHint}
                    />
                  </div>
                )}
                <div className="w-40">
                  <Input
                    label={d.seasonPacksTemplateAmountLabel}
                    value={line.amount}
                    onValueChange={(value) =>
                      setTemplateLines((current) =>
                        current.map((entry, i) =>
                          i === index ? { ...entry, amount: value } : entry,
                        ),
                      )
                    }
                    inputMode="decimal"
                    mono
                  />
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setTemplateLines((current) => current.filter((_, i) => i !== index))
                  }
                >
                  {d.seasonPacksTemplateRemoveLine}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setTemplateLines((current) => [...current, { ...EMPTY_LINE }])}
          >
            {d.seasonPacksTemplateAddLine}
          </Button>
        </div>
      </div>

      {/* THE WEEKLY SHIFT PATTERN — seven slots, Monday…Sunday, each a
          shift-template id or a rostered day off (the 045 applyRotation
          contract verbatim). */}
      <div className="mt-4 flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{d.seasonPacksPatternTitle}</h3>
        <p className="text-xs text-gray-600">{d.seasonPacksPatternHint}</p>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="season-pattern-slots">
          {dayLabels.map((label, index) => (
            <li key={label} className="flex flex-col gap-1">
              {shiftTemplates.length > 0 ? (
                <Select
                  id={`season-pattern-slot-${index}`}
                  label={label}
                  value={pattern[index] ?? ""}
                  onValueChange={(value) => setPatternSlot(index, value)}
                  options={[
                    { value: "", label: d.seasonPacksPatternDayOff },
                    ...shiftTemplates.map((shift) => ({
                      value: shift.id,
                      label: `${shift.code} — ${locale === "ar" && shift.nameAr !== null ? shift.nameAr : shift.name}`,
                    })),
                  ]}
                />
              ) : (
                <Input
                  label={label}
                  value={pattern[index] ?? ""}
                  onValueChange={(value) => setPatternSlot(index, value)}
                  placeholder={d.seasonPacksPatternDayOff}
                  hint={d.seasonPacksManualIdHint}
                  mono
                />
              )}
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Button disabled={!canSubmit} onClick={() => void submit()}>
          {d.seasonPacksCreateAction}
        </Button>
      </div>
    </Card>
  );
}
