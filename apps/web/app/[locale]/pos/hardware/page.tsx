/**
 * /{locale}/pos/hardware — the hardware settings panel (PHASE-061 W-202 —
 * T-11/T-12, D-14): the per-station device register + the test actions +
 * the e-receipt default + the api-token admin + the scale prefix rules
 * (the tabs). The NAV group's registration lands W-203 (T-13 — the
 * SEVENTEENTH group with THREE items); this page is the panel's own
 * surface. The W-187 console conventions: every pool degrades to empty
 * (a 403 renders its forbidden state, never a crash); a 403 on a
 * settings/token pool also lowers that tab's WRITE affordances.
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";
import { AppShell } from "../../../../components/app-shell";
import { PosHardwarePanel, type ScalePrefixRuleDraft } from "../../../../components/pos-hardware-panel";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type { PosApiTokenListRow, PosHardwareProfileRow, PosTerminalRow } from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function PosHardwarePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  const [terminals, profiles, tokens, settings] = await Promise.all([
    fetchApi<readonly PosTerminalRow[]>("pos/terminals"),
    fetchApi<readonly PosHardwareProfileRow[]>("pos/hardware/profiles"),
    fetchApi<readonly PosApiTokenListRow[]>("pos/tokens"),
    fetchApi<Record<string, unknown>>("tenancy/settings"),
  ]);
  if (!terminals.ok && terminals.status === 401) {
    redirect(`/${locale}/login`);
  }

  // The settings pool's typed extraction (the D-15 rows ride the standing
  // tenancy seam; a 403 degrades to the documented defaults and lowers
  // the settings tabs' write affordances).
  const canManageSettings = settings.ok;
  const eReceiptDefaultRaw = settings.ok ? settings.data["pos.e_receipt_default"] : undefined;
  const eReceiptDefault =
    eReceiptDefaultRaw === "EMAIL" || eReceiptDefaultRaw === "WHATSAPP" || eReceiptDefaultRaw === "BOTH"
      ? eReceiptDefaultRaw
      : "NONE";
  const scaleRaw = settings.ok ? settings.data["pos.scale_prefix_rules"] : undefined;
  const scaleRules: readonly ScalePrefixRuleDraft[] = Array.isArray(scaleRaw)
    ? scaleRaw.flatMap((rule): ScalePrefixRuleDraft[] => {
        if (typeof rule !== "object" || rule === null) return [];
        const entry = rule as Record<string, unknown>;
        if (typeof entry["prefix"] !== "string") return [];
        const embedded = entry["embedded"] === "PRICE" ? "PRICE" : "WEIGHT";
        const divisor = typeof entry["divisor"] === "number" ? String(entry["divisor"]) : "1000";
        const itemCodeDigits = entry["itemCodeDigits"] === 6 ? "6" : "5";
        return [{ prefix: entry["prefix"], embedded, divisor, itemCodeDigits }];
      })
    : [];

  let content: JSX.Element;
  if (!terminals.ok) {
    const forbidden = terminals.status === 403 || terminals.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, terminals.error, terminals.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <PosHardwarePanel
        locale={localeValue}
        terminals={terminals.data}
        initialProfiles={profiles.ok ? profiles.data : []}
        initialEReceiptDefault={eReceiptDefault}
        initialTokens={tokens.ok ? tokens.data : []}
        initialScaleRules={scaleRules}
        canManageSettings={canManageSettings}
        canManageTokens={tokens.ok}
      />
    );
  }

  return (
    <AppShell locale={localeValue} pagePath="pos" title={d.posHardwareTitle}>
      {content}
    </AppShell>
  );
}
