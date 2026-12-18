"use client";

/**
 * PHASE-059 (W-161 — T-09, CR-29/PL-08, dated 2026-12-10) — THE SANDBOX
 * LIFECYCLE CONSOLE board (the platform-OPERATOR surface over the 0060
 * SANDBOX plane): every sandbox tenant with its live state (the
 * server-rendered board read), the expiry axes, and the sweep's own
 * evidence badges — `expired` + `demoDataPurged` (the demo-data-purge
 * record on the platform audit ledger; the honest state machine: an
 * expired sandbox can be suspended-but-not-purged when the
 * migration-scope credential is unset — the destructive path never
 * runs on the app pool, and the board says exactly that, never a
 * silently refreshed row).
 *
 * READS ONLY: the expiry seam is the pg-boss scheduled lane
 * (infrastructure/sandbox-expiry.job.ts — the 0112 isolate class),
 * never a console button; the 040 provisioning plane stands untouched
 * (no extend act is bound; the console observes, the sweep acts).
 *
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, dated 2026-12-18):
 * THE CONVERSION WIZARD joins — the board's rows gain the "convert to
 * paid" act (a per-sandbox panel: the target-plan select + THE DRY-RUN
 * verification panel [the eligibility verdict + the honest blocker
 * list + the three quota checks + the entitlement diff preview + the
 * demo-data state + the PLACEHOLDER ⚠ OQ-002 price] + the cutover
 * button, refused honestly when the dry-run carries blockers — the
 * cutover itself rides the platform console's EXISTING provisioning
 * seam, never a second path; the acts follow the campaigns-console
 * pattern: bffFetch + toast + reload).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Select, useToast, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError, localizedStatus, statusTone } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** Hand-written wire type (ADR-0003): GET /api/v1/platform/sandboxes. */
export interface SandboxRowWire {
  tenantId: string;
  name: string;
  status: string;
  expiresAt: string;
  maxUsers: number | null;
  ownerEmail: string | null;
  templateKey: string | null;
  createdAt: string;
  expired: boolean;
  demoDataPurged: boolean;
}

/**
 * Hand-written wire type (ADR-0003): POST
 * /api/v1/platform/sandboxes/:id/convert/preview — the dry-run's
 * verification panel (W-280, D-20).
 */
export interface SandboxConversionDryRunWire {
  tenantId: string;
  name: string | null;
  eligible: boolean;
  blockers: readonly { code: string; usage?: number; limitValue?: number }[];
  quotaChecks: readonly {
    limit: "users" | "branches" | "warehouses";
    usage: number;
    limitValue: number | "unlimited";
    ok: boolean;
  }[];
  entitlementDiff: { granted: string[]; dropped: string[] };
  currentPlanKey: string | null;
  planKey: string;
  demoDataPending: boolean;
  pricePreview: { amount: string; currencyCode: string; placeholder: true };
}

/** The target plan's own pick shape (the public plans read the page
 * pre-fetches — the same rows the checkout picker renders). */
export interface SandboxPlanPick {
  key: string;
  name: string;
  nameAr: string;
  priceAmount: string;
  currencyCode: string;
}

/** The extended-tone chip (the accounting-closing-console's own local
 * pattern — @erp/ui's Badge carries neutral/primary only). */
type ChipTone = "success" | "danger" | "warning" | "info" | "neutral";
const CHIP_TONE_CLASSES: Record<ChipTone, string> = {
  success: "border-success-border bg-success-bg text-success-text",
  danger: "border-danger-border bg-danger-bg text-danger-text",
  warning: "border-warning-border bg-warning-bg text-warning-text",
  info: "border-info-border bg-info-bg text-info-text",
  neutral: "border-subtle bg-gray-100 text-gray-600",
};

function Chip({ tone, children }: { tone: ChipTone; children: string }): JSX.Element {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-sm border px-1.5 py-0.5 text-xs leading-4 ${CHIP_TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

/** The dry-run blocker's localized label (the honest code vocabulary). */
function blockerLabel(
  d: ReturnType<typeof getDictionary>,
  blocker: { code: string; usage?: number; limitValue?: number },
): string {
  switch (blocker.code) {
    case "tenant_unknown":
      return d.sandboxConvertBlockerTenantUnknown;
    case "not_sandbox":
      return d.sandboxConvertBlockerNotSandbox;
    case "not_active":
      return d.sandboxConvertBlockerNotActive;
    case "plan_unknown":
      return d.sandboxConvertBlockerPlanUnknown;
    case "quota_users":
      return `${d.sandboxConvertBlockerQuota} — ${d.checkoutLimitUsers} (${blocker.usage} > ${blocker.limitValue})`;
    case "quota_branches":
      return `${d.sandboxConvertBlockerQuota} — ${d.checkoutLimitBranches} (${blocker.usage} > ${blocker.limitValue})`;
    case "quota_warehouses":
      return `${d.sandboxConvertBlockerQuota} — ${d.checkoutLimitWarehouses} (${blocker.usage} > ${blocker.limitValue})`;
    default:
      return blocker.code;
  }
}

export function SandboxesConsoleBoard({
  locale,
  sandboxes,
  plans,
}: {
  locale: Locale;
  sandboxes: readonly SandboxRowWire[];
  plans: readonly SandboxPlanPick[];
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [board, setBoard] = useState<readonly SandboxRowWire[]>(sandboxes);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // THE WIZARD'S OWN STATE (W-280): the row under conversion + the plan
  // pick + the dry-run verdict + the act's busy flag.
  const [converting, setConverting] = useState<SandboxRowWire | null>(null);
  const [planKey, setPlanKey] = useState("");
  const [dryRun, setDryRun] = useState<SandboxConversionDryRunWire | null>(null);
  const [dryRunBusy, setDryRunBusy] = useState(false);

  async function refreshBoard(): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await bffFetch<readonly SandboxRowWire[]>("platform/sandboxes");
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoard(result.data);
  }

  /** Open the wizard for one sandbox row (the plan pick resets). */
  function openWizard(row: SandboxRowWire): void {
    setConverting(row);
    setPlanKey("");
    setDryRun(null);
    setError(null);
  }

  /** POST the dry-run preview (the pure verification read). */
  async function runDryRun(): Promise<void> {
    if (converting === null || planKey === "") {
      return;
    }
    setDryRunBusy(true);
    setError(null);
    // The body passes as the OBJECT — bffFetch owns the JSON encoding
    // (the house law).
    const result = await bffFetch<SandboxConversionDryRunWire>(
      `platform/sandboxes/${encodeURIComponent(converting.tenantId)}/convert/preview`,
      { method: "POST", body: { planKey } },
    );
    setDryRunBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setDryRun(result.data);
  }

  /** POST the cutover (the act; refused typed when blocked). */
  async function runCutover(): Promise<void> {
    if (converting === null || planKey === "") {
      return;
    }
    setBusy(true);
    setError(null);
    const result = await bffFetch<{ tenantId: string; planKey: string }>(
      `platform/sandboxes/${encodeURIComponent(converting.tenantId)}/convert`,
      { method: "POST", body: { planKey } },
    );
    setBusy(false);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    toast({
      tone: "success",
      title: `${d.sandboxConvertDone} (${result.data.planKey})`,
    });
    setConverting(null);
    setDryRun(null);
    await refreshBoard();
  }

  const headNotice = error !== null ? <ErrorNotice>{error}</ErrorNotice> : null;

  const planOptions = plans.map((plan) => ({
    value: plan.key,
    label: `${locale === "ar" ? plan.nameAr : plan.name} — ${plan.priceAmount} ${plan.currencyCode}`,
  }));

  const table = (
    <Card
      title={d.sandboxesConsoleBoardTitle}
      actions={
        <Button variant="secondary" loading={busy} onClick={() => void refreshBoard()}>
          {d.sandboxesConsoleRefresh}
        </Button>
      }
    >
      <DataTable
        columns={[
          {
            id: "name",
            header: activeLocaleHeader(d.sandboxesConsoleColName),
            accessor: (row) => row.name,
            sortable: true,
            render: (row) => (
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{row.name}</span>
                <span className="truncate text-xs text-muted-foreground" dir="ltr">
                  {row.ownerEmail ?? "—"}
                </span>
              </span>
            ),
          },
          {
            id: "status",
            header: activeLocaleHeader(d.sandboxesConsoleColStatus),
            accessor: (row) => row.status,
            sortable: true,
            render: (row) => (
              <Badge tone={statusTone(row.status)}>{localizedStatus(d, row.status)}</Badge>
            ),
          },
          {
            id: "expiry",
            header: activeLocaleHeader(d.sandboxesConsoleColExpiry),
            accessor: (row) => row.expiresAt,
            sortable: true,
            render: (row) => (
              <span dir="ltr" className={row.expired ? "text-danger-text" : undefined}>
                {formatDateTime(row.expiresAt, locale)}
              </span>
            ),
          },
          {
            id: "maxUsers",
            header: activeLocaleHeader(d.sandboxesConsoleColMaxUsers),
            accessor: (row) => String(row.maxUsers ?? "—"),
            sortable: true,
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.maxUsers ?? "—"}
              </span>
            ),
          },
          {
            id: "template",
            header: activeLocaleHeader(d.sandboxesConsoleColTemplate),
            accessor: (row) => row.templateKey ?? "—",
            render: (row) => (
              <span className="font-mono text-xs" dir="ltr">
                {row.templateKey ?? "—"}
              </span>
            ),
          },
          {
            id: "state",
            header: activeLocaleHeader(d.sandboxesConsoleColState),
            accessor: (row) => (row.expired ? "expired" : "live") + (row.demoDataPurged ? "+purged" : ""),
            render: (row) => (
              <span className="flex flex-wrap items-center gap-1">
                {row.expired ? (
                  <Badge tone="neutral">{d.sandboxesConsoleExpiredBadge}</Badge>
                ) : null}
                {row.demoDataPurged ? (
                  <Badge tone="primary">{d.sandboxesConsolePurgedBadge}</Badge>
                ) : null}
                {!row.expired && !row.demoDataPurged ? (
                  <span className="text-xs text-muted-foreground">{d.sandboxesConsoleLiveRow}</span>
                ) : null}
              </span>
            ),
          },
          {
            id: "acts",
            header: activeLocaleHeader(d.sandboxesConsoleColActs),
            accessor: (row) => row.tenantId,
            render: (row) => (
              <Button
                variant="secondary"
                disabled={busy || dryRunBusy}
                onClick={() => openWizard(row)}
              >
                {d.sandboxConvertAct}
              </Button>
            ),
          },
        ]}
        rows={[...board]}
        rowKey={(row) => row.tenantId}
        sort={sort}
        onSortChange={setSort}
        empty={{ title: d.sandboxesConsoleEmpty }}
      />
    </Card>
  );

  // THE CONVERSION WIZARD (W-280 — D-20): the plan select + the dry-run
  // verification panel + the cutover button (the honest blocker list —
  // the cutover is disabled while the dry-run carries blockers).
  const wizard =
    converting === null ? null : (
      <Card title={d.sandboxConvertTitle} description={converting.name} ariaLabel={d.sandboxConvertTitle}>
        <div className="flex flex-col gap-4 sm:max-w-lg">
          <p className="text-xs text-muted-foreground">{d.sandboxConvertIntro}</p>
          <Select
            id="sandbox-convert-plan"
            label={d.sandboxConvertPlanLabel}
            value={planKey}
            onValueChange={(value) => {
              setPlanKey(value);
              setDryRun(null);
            }}
            options={planOptions}
          />
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              loading={dryRunBusy}
              disabled={planKey === ""}
              onClick={() => void runDryRun()}
            >
              {d.sandboxConvertRunDryRun}
            </Button>
            <Button
              variant="ghost"
              disabled={busy || dryRunBusy}
              onClick={() => {
                setConverting(null);
                setDryRun(null);
              }}
            >
              {d.sandboxConvertCancel}
            </Button>
          </div>

          {dryRun !== null && (
            <div className="flex flex-col gap-3 rounded-lg border border-subtle bg-surface-sunken p-4">
              <div className="flex flex-wrap items-center gap-2">
                {dryRun.eligible ? (
                  <Chip tone="success">{d.sandboxConvertEligible}</Chip>
                ) : (
                  <Chip tone="danger">{d.sandboxConvertBlocked}</Chip>
                )}
                <span className="text-xs text-muted-foreground">
                  {d.sandboxConvertCurrentPlan}:{" "}
                  <span dir="ltr" className="font-mono">
                    {dryRun.currentPlanKey ?? "—"}
                  </span>
                </span>
              </div>

              {dryRun.blockers.length > 0 && (
                <ul className="flex flex-col gap-1">
                  {dryRun.blockers.map((blocker) => (
                    <li
                      key={blocker.code}
                      className="text-xs text-danger-text"
                      dir="auto"
                    >
                      {blockerLabel(d, blocker)}
                    </li>
                  ))}
                </ul>
              )}

              {dryRun.demoDataPending && (
                <p className="text-xs text-warning-text" lang={locale}>
                  {d.sandboxConvertDemoPending}
                </p>
              )}

              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium text-gray-700">{d.sandboxConvertQuotaTitle}</p>
                <ul className="flex flex-col gap-1">
                  {dryRun.quotaChecks.map((check) => (
                    <li key={check.limit} className="flex items-center gap-2 text-xs text-gray-700">
                      <Chip tone={check.ok ? "success" : "danger"}>
                        {check.ok ? d.sandboxConvertCheckOk : d.sandboxConvertCheckBlocked}
                      </Chip>
                      <span dir="auto">
                        {check.limit === "users"
                          ? d.checkoutLimitUsers
                          : check.limit === "branches"
                            ? d.checkoutLimitBranches
                            : d.checkoutLimitWarehouses}
                        : {check.usage} / {check.limitValue === "unlimited" ? "∞" : check.limitValue}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-col gap-1">
                <p className="text-xs font-medium text-gray-700">{d.sandboxConvertDiffTitle}</p>
                <div className="flex flex-col gap-1 text-xs text-gray-700">
                  <p>
                    {d.sandboxConvertGranted} ({dryRun.entitlementDiff.granted.length}):
                    <span dir="ltr" className="ms-1 font-mono">
                      {dryRun.entitlementDiff.granted.length > 0
                        ? dryRun.entitlementDiff.granted.slice(0, 6).join(", ") +
                          (dryRun.entitlementDiff.granted.length > 6
                            ? ` +${dryRun.entitlementDiff.granted.length - 6}`
                            : "")
                        : d.sandboxConvertEmptyDiff}
                    </span>
                  </p>
                  <p>
                    {d.sandboxConvertDropped} ({dryRun.entitlementDiff.dropped.length}):
                    <span dir="ltr" className="ms-1 font-mono">
                      {dryRun.entitlementDiff.dropped.length > 0
                        ? dryRun.entitlementDiff.dropped.slice(0, 6).join(", ") +
                          (dryRun.entitlementDiff.dropped.length > 6
                            ? ` +${dryRun.entitlementDiff.dropped.length - 6}`
                            : "")
                        : d.sandboxConvertEmptyDiff}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm text-gray-600">{d.sandboxConvertPricePreview}</span>
                <span dir="ltr" className="font-mono text-lg tabular-nums text-gray-900">
                  {dryRun.pricePreview.amount} {dryRun.pricePreview.currencyCode}
                </span>
                {dryRun.pricePreview.placeholder && (
                  <span className="inline-flex w-fit items-center rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs leading-4 text-warning-text">
                    {d.pricingPlaceholderBadge}
                  </span>
                )}
              </div>

              <Button
                variant="primary"
                loading={busy}
                disabled={!dryRun.eligible || planKey === ""}
                onClick={() => void runCutover()}
              >
                {d.sandboxConvertCutoverButton}
              </Button>
            </div>
          )}
        </div>
      </Card>
    );

  return (
    <div className="flex flex-col gap-4">
      {headNotice}
      {table}
      {wizard}
      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.sandboxesConsoleFootnote}
      </p>
    </div>
  );
}
