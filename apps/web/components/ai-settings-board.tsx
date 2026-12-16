"use client";

/**
 * PHASE-064 (W-263 — T-15) THE AI SETTINGS BOARD — the owner's control
 * plane over GET/PUT /api/v1/ai/settings (the W-250 controller's own
 * pair): the opt-in toggle (DEFAULT OFF — INV-045's own floor; the
 * explicit warning text renders when flipping ON), the provider select
 * (the api's model-adapter registry ids — scripted/http-openai, the
 * labels mirrored from the descriptors), the model + baseUrl + the
 * WRITE-ONLY apiKey (the view never returns it — apiKeyConfigured
 * renders as a badge; an empty PUT key KEEPS the sealed envelope), the
 * monthly cost cap + the alert threshold + the currency, the bilingual
 * notes, and the no-training ack the live provider demands (required
 * before the save — the adapter contract clause 1).
 *
 * THE DISCIPLINE NOTES:
 * - THE ZOD MIRROR: the PUT body mirrors ai-settings.controller.ts's
 *   update schema EXACTLY (providerConfig carries model/baseUrl/apiKey
 *   only when written; the cap is the canonical decimal string with up
 *   to 4 places; the threshold 2; the currency exactly 3 letters) —
 *   the client validation is the same law, never a second one.
 * - THE SEALED-KEY LAW: the apiKey input is write-only; the saved view
 *   is re-rendered from the PUT's own response (never a local echo).
 * - THE HONEST FLOORS: a failed read/write surfaces localized (the
 *   typed provider refusal included — never a raw code).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Checkbox, Input, Select, Switch } from "@erp/ui";

import { getDictionary, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { AiSettingsView, ApiErrorBody } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

/** The api's model-adapter registry descriptors mirrored (the closed
 * catalog the settings select renders — the ids + the no-training law
 * the descriptors carry; the api re-validates either way). */
const PROVIDER_CATALOG: readonly {
  id: string;
  labelKey: keyof Dictionary;
  requiresNoTrainingAck: boolean;
}[] = [
  { id: "scripted", labelKey: "aiSettingsProviderScripted", requiresNoTrainingAck: false },
  { id: "http-openai", labelKey: "aiSettingsProviderHttpOpenai", requiresNoTrainingAck: true },
];

/** The controller's own zod floors (the client mirrors, never re-invents). */
const MONEY_RE = /^\d+(\.\d{1,4})?$/;
const PCT_RE = /^\d+(\.\d{1,2})?$/;
const CURRENCY_RE = /^[A-Za-z]{3}$/;

/** The typed AI error surfaces localized (the provider refusal is the
 * settings plane's own typed shape). */
export function mapSettingsError(
  d: Dictionary,
  error: ApiErrorBody,
  retryAfterSeconds?: number,
): string {
  switch (error.code) {
    case "AI_PROVIDER_MISCONFIGURED":
      return d.aiSettingsErrProvider;
    case "NETWORK_ERROR":
      return d.aiSettingsErrGeneric;
    case "VALIDATION_ERROR":
      return d.aiSettingsErrValidation;
    case "INTERNAL_ERROR":
    case "SERVICE_UNAVAILABLE":
      return d.aiSettingsErrGeneric;
    default:
      return localizedApiError(d, error, retryAfterSeconds);
  }
}

export function AiSettingsBoard({
  locale,
  initialView,
}: {
  locale: Locale;
  initialView: AiSettingsView;
}): JSX.Element {
  const d = getDictionary(locale);
  const [view, setView] = useState<AiSettingsView>(initialView);
  const [optIn, setOptIn] = useState(initialView.optIn);
  const [providerId, setProviderId] = useState(initialView.providerId);
  const [model, setModel] = useState(initialView.model);
  const [baseUrl, setBaseUrl] = useState(initialView.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [monthlyCostCap, setMonthlyCostCap] = useState(initialView.monthlyCostCap);
  const [alertThresholdPct, setAlertThresholdPct] = useState(initialView.alertThresholdPct);
  const [costCurrency, setCostCurrency] = useState(initialView.costCurrency);
  const [note, setNote] = useState(initialView.note ?? "");
  const [noteAr, setNoteAr] = useState(initialView.noteAr ?? "");
  const [noTrainingAck, setNoTrainingAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const provider = PROVIDER_CATALOG.find((entry) => entry.id === providerId);
  const requiresAck = provider?.requiresNoTrainingAck ?? false;

  // The client-side zod mirror (the same law, never a second one).
  const capInvalid = monthlyCostCap !== "" && !MONEY_RE.test(monthlyCostCap);
  const thresholdInvalid = alertThresholdPct !== "" && !PCT_RE.test(alertThresholdPct);
  const currencyInvalid = !CURRENCY_RE.test(costCurrency);
  const baseUrlInvalid = baseUrl !== "" && !/^https?:\/\/.+\..+/.test(baseUrl);
  const ackMissing = requiresAck && !noTrainingAck;
  const saveDisabled =
    busy ||
    capInvalid ||
    thresholdInvalid ||
    currencyInvalid ||
    baseUrlInvalid ||
    ackMissing ||
    monthlyCostCap === "" ||
    alertThresholdPct === "";

  async function save(): Promise<void> {
    if (saveDisabled) {
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    // THE ZOD MIRROR — the PUT body mirrors the controller's update
    // schema exactly: providerConfig's members ride only when written
    // (an empty apiKey KEEPS the sealed envelope at the api).
    const body = {
      optIn,
      providerId,
      providerConfig: {
        ...(model !== "" ? { model } : {}),
        ...(baseUrl !== "" ? { baseUrl } : {}),
        ...(apiKey !== "" ? { apiKey } : {}),
      },
      monthlyCostCap,
      alertThresholdPct,
      costCurrency: costCurrency.toUpperCase(),
      noTrainingAck,
      ...(note.trim() !== "" ? { note: note.trim() } : {}),
      ...(noteAr.trim() !== "" ? { noteAr: noteAr.trim() } : {}),
    };
    const result = await bffFetch<AiSettingsView>("ai/settings", {
      method: "PUT",
      body,
    });
    setBusy(false);
    if (!result.ok) {
      setError(mapSettingsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    // The saved view re-renders from the PUT's own response (the
    // sealed key never echoes; the badge reflects the api's truth).
    setView(result.data);
    setOptIn(result.data.optIn);
    setProviderId(result.data.providerId);
    setModel(result.data.model);
    setBaseUrl(result.data.baseUrl ?? "");
    setApiKey("");
    setMonthlyCostCap(result.data.monthlyCostCap);
    setAlertThresholdPct(result.data.alertThresholdPct);
    setCostCurrency(result.data.costCurrency);
    setNote(result.data.note ?? "");
    setNoteAr(result.data.noteAr ?? "");
    setNoTrainingAck(false);
    setSaved(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.aiSettingsTitle} description={d.aiSettingsSubtitle}>
        <div className="mt-2">
          <InfoNotice>{d.aiSettingsOptInOffNote}</InfoNotice>
        </div>
      </Card>

      <Card title={d.aiSettingsOptInLabel}>
        <Switch
          label={d.aiSettingsOptInLabel}
          description={d.aiSettingsOptInOffNote}
          checked={optIn}
          disabled={busy}
          onCheckedChange={(next) => {
            setOptIn(next);
            setSaved(false);
          }}
        />
        {optIn ? (
          <div className="mt-3" role="note">
            <p className="rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-sm text-warning-text">
              {d.aiSettingsOptInWarning}
            </p>
          </div>
        ) : null}
      </Card>

      <Card title={d.aiSettingsProviderLabel}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label={d.aiSettingsProviderLabel}
            value={providerId}
            onValueChange={(value) => {
              setProviderId(value);
              setSaved(false);
            }}
            options={PROVIDER_CATALOG.map((entry) => ({
              value: entry.id,
              label: d[entry.labelKey],
            }))}
            hint={d.aiSettingsProviderHint}
            disabled={busy}
          />
          <Input
            id="ai-settings-model"
            label={d.aiSettingsModelLabel}
            value={model}
            onValueChange={(value) => {
              setModel(value);
              setSaved(false);
            }}
            mono
            disabled={busy}
          />
          <Input
            id="ai-settings-base-url"
            label={d.aiSettingsBaseUrlLabel}
            value={baseUrl}
            onValueChange={(value) => {
              setBaseUrl(value);
              setSaved(false);
            }}
            error={baseUrlInvalid ? d.aiSettingsBaseUrlInvalid : undefined}
            bidiIsolate
            disabled={busy}
          />
          <div className="flex flex-col gap-1">
            <Input
              id="ai-settings-api-key"
              type="password"
              label={d.aiSettingsApiKeyLabel}
              value={apiKey}
              onValueChange={(value) => {
                setApiKey(value);
                setSaved(false);
              }}
              hint={d.aiSettingsApiKeyHint}
              autoComplete="off"
              disabled={busy}
            />
            {view.apiKeyConfigured ? (
              <span>
                <Badge tone="primary">{d.aiSettingsApiKeyConfiguredBadge}</Badge>
              </span>
            ) : (
              <span>
                <Badge>{d.aiSettingsApiKeyMissingBadge}</Badge>
              </span>
            )}
          </div>
        </div>
        <div className="mt-3">
          <Checkbox
            label={d.aiSettingsNoTrainingLabel}
            checked={noTrainingAck}
            disabled={busy}
            onCheckedChange={(next) => {
              setNoTrainingAck(next === true);
              setSaved(false);
            }}
            error={ackMissing ? d.aiSettingsNoTrainingRequired : undefined}
          />
        </div>
      </Card>

      <Card title={d.aiSettingsMonthlyCapLabel}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input
            id="ai-settings-cap"
            label={d.aiSettingsMonthlyCapLabel}
            value={monthlyCostCap}
            onValueChange={(value) => {
              setMonthlyCostCap(value);
              setSaved(false);
            }}
            hint={d.aiSettingsMonthlyCapHint}
            error={capInvalid ? d.aiSettingsMonthlyCapInvalid : undefined}
            mono
            inputMode="decimal"
            disabled={busy}
          />
          <Input
            id="ai-settings-threshold"
            label={d.aiSettingsThresholdLabel}
            value={alertThresholdPct}
            onValueChange={(value) => {
              setAlertThresholdPct(value);
              setSaved(false);
            }}
            hint={d.aiSettingsThresholdHint}
            error={thresholdInvalid ? d.aiSettingsThresholdInvalid : undefined}
            mono
            inputMode="decimal"
            disabled={busy}
          />
          <Input
            id="ai-settings-currency"
            label={d.aiSettingsCurrencyLabel}
            value={costCurrency}
            onValueChange={(value) => {
              setCostCurrency(value.toUpperCase());
              setSaved(false);
            }}
            error={currencyInvalid ? d.aiSettingsCurrencyInvalid : undefined}
            mono
            disabled={busy}
          />
        </div>
      </Card>

      <Card title={d.aiSettingsNoteLabel}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            id="ai-settings-note"
            label={d.aiSettingsNoteLabel}
            value={note}
            onValueChange={(value) => {
              setNote(value);
              setSaved(false);
            }}
            disabled={busy}
          />
          <Input
            id="ai-settings-note-ar"
            label={d.aiSettingsNoteArLabel}
            value={noteAr}
            onValueChange={(value) => {
              setNoteAr(value);
              setSaved(false);
            }}
            disabled={busy}
          />
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" disabled={saveDisabled} onClick={() => void save()}>
            {busy ? d.aiSettingsSaving : d.aiSettingsSaveAction}
          </Button>
        </div>
        {saved ? (
          <div className="mt-3">
            <SuccessNotice>{d.aiSettingsSavedNotice}</SuccessNotice>
          </div>
        ) : null}
        {error !== null ? (
          <div className="mt-3" role="alert">
            <p className="text-sm font-semibold text-gray-900">{d.aiSettingsErrorTitle}</p>
            <div className="mt-1">
              <ErrorNotice>{error}</ErrorNotice>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
