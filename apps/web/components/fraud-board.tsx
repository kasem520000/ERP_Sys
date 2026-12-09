"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the fraud console
 * (the DATA-SLOT law: the FR-YYYY-NNNNNN rule numbers, the FC- case
 * numbers, the heuristic params render VERBATIM — the deterministic-only
 * law (the 064 fence); the identifiers render mono dir=ltr, never
 * translated).
 *
 * THE CASE QUEUE: the investigation states (OPEN → INVESTIGATING →
 * ESCALATED → DISPOSED) + the disposition ladder render as the engine
 * recorded them; the manual rule evaluation rides the SAME server-side
 * evaluation the scheduled sweep rides.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  Select,
  Tabs,
  useToast,
  type DataTableSort,
  type TabItem,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { FraudCaseRowView, FraudRuleRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function FraudBoard({
  locale,
  initialRules,
  initialCases,
  boardError,
  canManage,
}: {
  locale: Locale;
  initialRules: readonly FraudRuleRowView[];
  initialCases: readonly FraudCaseRowView[];
  boardError: string | null;
  /** governance.fraud — the console family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [rules, setRules] = useState<readonly FraudRuleRowView[]>(initialRules);
  const [cases, setCases] = useState<readonly FraudCaseRowView[]>(initialCases);
  const [notice, setNotice] = useState<string | null>(boardError);
  const [rulesSort, setRulesSort] = useState<DataTableSort[]>([]);
  const [casesSort, setCasesSort] = useState<DataTableSort[]>([]);
  const [tab, setTab] = useState<"rules" | "cases">("rules");

  // The case status filter.
  const [caseStatusFilter, setCaseStatusFilter] = useState("ALL");

  // The rule create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"THRESHOLD" | "DEVIATION">("THRESHOLD");
  const [target, setTarget] = useState<"GL" | "USER_BEHAVIOR">("GL");
  const [paramsText, setParamsText] = useState("{}");
  const [scheduleCron, setScheduleCron] = useState("0 */4 * * *");
  const [severity, setSeverity] = useState<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL">("MEDIUM");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The rule evaluation act + the case acts.
  const [evalRow, setEvalRow] = useState<FraudRuleRowView | null>(null);
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [caseRow, setCaseRow] = useState<FraudCaseRowView | null>(null);
  const [caseStatus, setCaseStatus] = useState<string>("");
  const [caseDisposition, setCaseDisposition] = useState<string>("");
  const [caseBusy, setCaseBusy] = useState(false);
  const [caseError, setCaseError] = useState<string | null>(null);

  async function refreshCases(): Promise<void> {
    const suffix = caseStatusFilter === "ALL" ? "" : `?status=${caseStatusFilter}`;
    const result = await bffFetch<readonly FraudCaseRowView[]>(`governance/fraud/cases${suffix}`);
    if (result.ok) {
      setCases(result.data);
      setNotice(null);
    } else {
      setNotice(localizedApiError(d, result.error, result.retryAfterSeconds));
    }
  }

  async function confirmCreate(): Promise<void> {
    if (name.trim().length < 1) {
      setCreateError(d.errorsValidation);
      return;
    }
    let params: Record<string, unknown> = {};
    try {
      params = JSON.parse(paramsText) as Record<string, unknown>;
    } catch {
      setCreateError(d.fraudRegErrParamsJson);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<FraudRuleRowView>("governance/fraud/rules", {
      method: "POST",
      body: {
        name: name.trim(),
        kind,
        target,
        params,
        scheduleCron: scheduleCron.trim(),
        severity,
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRules((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setName("");
    setParamsText("{}");
    toast({ tone: "success", title: d.fraudRegCreateToast });
    router.refresh();
  }

  async function confirmEvaluate(): Promise<void> {
    if (evalRow === null) return;
    setEvalBusy(true);
    setEvalError(null);
    const result = await bffFetch<unknown>(`governance/fraud/rules/${evalRow.id}/evaluate`, {
      method: "POST",
      body: {},
    });
    setEvalBusy(false);
    if (!result.ok) {
      setEvalError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    // The evaluation's own honest result — the register re-read carries
    // the lastEvaluatedAt stamp (never a client-side computation).
    const refreshed = await bffFetch<readonly FraudRuleRowView[]>("governance/fraud/rules");
    if (refreshed.ok) {
      setRules(refreshed.data);
    }
    const casesRefreshed = await bffFetch<readonly FraudCaseRowView[]>("governance/fraud/cases");
    if (casesRefreshed.ok) {
      setCases(casesRefreshed.data);
    }
    toast({ tone: "success", title: d.fraudRegEvalToast });
    setEvalRow(null);
    router.refresh();
  }

  async function confirmCase(): Promise<void> {
    if (caseRow === null || caseStatus === "") return;
    setCaseBusy(true);
    setCaseError(null);
    const result = await bffFetch<FraudCaseRowView>(`governance/fraud/cases/${caseRow.id}/status`, {
      method: "POST",
      body: {
        status: caseStatus,
        ...(caseDisposition === "" ? {} : { disposition: caseDisposition }),
      },
    });
    setCaseBusy(false);
    if (!result.ok) {
      setCaseError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setCases((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.fraudRegCaseToast });
    setCaseRow(null);
    setCaseStatus("");
    setCaseDisposition("");
    router.refresh();
  }

  const ruleColumns = [
    {
      id: "ruleNo",
      header: { ar: d.fraudRegColRuleNo, en: d.fraudRegColRuleNo },
      accessor: (row: FraudRuleRowView) => row.ruleNo,
      mono: true,
      render: (row: FraudRuleRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.ruleNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.fraudRegColName, en: d.fraudRegColName },
      accessor: (row: FraudRuleRowView) => row.name,
      sortable: true,
    },
    {
      id: "kind",
      header: { ar: d.fraudRegColKind, en: d.fraudRegColKind },
      accessor: (row: FraudRuleRowView) => row.kind,
      sortable: true,
      render: (row: FraudRuleRowView) => <Badge>{row.kind}</Badge>,
    },
    {
      id: "target",
      header: { ar: d.fraudRegColTarget, en: d.fraudRegColTarget },
      accessor: (row: FraudRuleRowView) => row.target,
      sortable: true,
      render: (row: FraudRuleRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.target}</code>
      ),
    },
    {
      id: "severity",
      header: { ar: d.fraudRegColSeverity, en: d.fraudRegColSeverity },
      accessor: (row: FraudRuleRowView) => row.severity,
      sortable: true,
      render: (row: FraudRuleRowView) => <Badge>{row.severity}</Badge>,
    },
    {
      id: "params",
      header: { ar: d.fraudRegColParams, en: d.fraudRegColParams },
      accessor: (row: FraudRuleRowView) => JSON.stringify(row.params),
      render: (row: FraudRuleRowView) => (
        <code dir="ltr" className="font-mono text-xs">
          {JSON.stringify(row.params)}
        </code>
      ),
    },
    {
      id: "lastFiredAt",
      header: { ar: d.fraudRegColLastFired, en: d.fraudRegColLastFired },
      accessor: (row: FraudRuleRowView) => row.lastFiredAt ?? "",
      sortable: true,
      render: (row: FraudRuleRowView) =>
        row.lastFiredAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.lastFiredAt, locale)
        ),
    },
    {
      id: "active",
      header: { ar: d.fraudRegColActive, en: d.fraudRegColActive },
      accessor: (row: FraudRuleRowView) => (row.active ? "1" : ""),
      sortable: true,
      render: (row: FraudRuleRowView) =>
        row.active ? <Badge tone="primary">{d.fraudRegActive}</Badge> : <Badge>{d.fraudRegInactive}</Badge>,
    },
  ];

  const caseColumns = [
    {
      id: "caseNo",
      header: { ar: d.fraudRegColCaseNo, en: d.fraudRegColCaseNo },
      accessor: (row: FraudCaseRowView) => row.caseNo,
      mono: true,
      render: (row: FraudCaseRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.caseNo}</span>
      ),
    },
    {
      id: "ruleId",
      header: { ar: d.fraudRegColRule, en: d.fraudRegColRule },
      accessor: (row: FraudCaseRowView) => row.ruleId,
      render: (row: FraudCaseRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.ruleId.slice(0, 8)}</code>
      ),
    },
    {
      id: "subject",
      header: { ar: d.fraudRegColSubject, en: d.fraudRegColSubject },
      accessor: (row: FraudCaseRowView) => row.subjectRef,
      render: (row: FraudCaseRowView) => (
        <div className="flex flex-col gap-1">
          <Badge>{row.subjectType}</Badge>
          <code dir="ltr" className="font-mono text-xs">{row.subjectRef.slice(0, 8)}</code>
        </div>
      ),
    },
    {
      id: "summary",
      header: { ar: d.fraudRegColSummary, en: d.fraudRegColSummary },
      accessor: (row: FraudCaseRowView) => row.summary,
    },
    {
      id: "status",
      header: { ar: d.fraudRegColStatus, en: d.fraudRegColStatus },
      accessor: (row: FraudCaseRowView) => row.status,
      sortable: true,
      render: (row: FraudCaseRowView) => <Badge>{row.status}</Badge>,
    },
    {
      id: "disposition",
      header: { ar: d.fraudRegColDisposition, en: d.fraudRegColDisposition },
      accessor: (row: FraudCaseRowView) => row.disposition ?? "",
      render: (row: FraudCaseRowView) =>
        row.disposition === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <Badge>{row.disposition}</Badge>
        ),
    },
    {
      id: "openedAt",
      header: { ar: d.fraudRegColOpened, en: d.fraudRegColOpened },
      accessor: (row: FraudCaseRowView) => row.openedAt,
      sortable: true,
      render: (row: FraudCaseRowView) => formatDateTime(row.openedAt, locale),
    },
  ];

  const ruleActions = [
    {
      id: "evaluate",
      label: d.fraudRegActEvaluate,
      onSelect: (row: FraudRuleRowView) => {
        setEvalRow(row);
      },
    },
  ];

  const caseActions = [
    {
      id: "status",
      label: d.fraudRegActCaseStatus,
      onSelect: (row: FraudCaseRowView) => {
        setCaseRow(row);
        setCaseStatus(row.status);
        setCaseDisposition(row.disposition ?? "");
      },
    },
  ];

  const tabs: TabItem[] = [
    { value: "rules", label: d.fraudRegTabRules },
    { value: "cases", label: d.fraudRegTabCases },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.fraudRegSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.fraudRegTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.fraudRegCreateButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <Tabs items={tabs} value={tab} onValueChange={(value) => setTab(value as "rules" | "cases")}>
            {tab === "rules" ? (
              <DataTable
                columns={ruleColumns}
                rows={[...rules]}
                rowKey={(row) => row.id}
                sort={rulesSort}
                onSortChange={setRulesSort}
                rowActions={ruleActions}
                empty={{
                  title: d.fraudRegEmptyRulesTitle,
                  description: d.fraudRegEmptyRulesDescription,
                }}
              />
            ) : (
              <div className="space-y-3">
                <div className="flex items-end gap-2">
                  <div className="w-44">
                    <Select
                      label={d.fraudRegFilterStatus}
                      value={caseStatusFilter}
                      onValueChange={(value) => setCaseStatusFilter(value ?? "ALL")}
                      options={[
                        { value: "ALL", label: d.fraudRegFilterAll },
                        { value: "OPEN", label: "OPEN" },
                        { value: "INVESTIGATING", label: "INVESTIGATING" },
                        { value: "ESCALATED", label: "ESCALATED" },
                        { value: "DISPOSED", label: "DISPOSED" },
                      ]}
                    />
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => void refreshCases()}>
                    {d.fraudRegRefreshButton}
                  </Button>
                </div>
                <DataTable
                  columns={caseColumns}
                  rows={[...cases]}
                  rowKey={(row) => row.id}
                  sort={casesSort}
                  onSortChange={setCasesSort}
                  rowActions={caseActions}
                  empty={{
                    title: d.fraudRegEmptyCasesTitle,
                    description: d.fraudRegEmptyCasesDescription,
                  }}
                />
              </div>
            )}
          </Tabs>
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The rule create dialog (the deterministic heuristics). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.fraudRegCreateTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.fraudRegFieldName}
            value={name}
            onValueChange={(value) => setName(value)}
          />
          <div className="flex gap-3">
            <div className="w-44">
              <Select
                label={d.fraudRegFieldKind}
                value={kind}
                onValueChange={(value) => setKind((value ?? "THRESHOLD") as typeof kind)}
                options={[
                  { value: "THRESHOLD", label: "THRESHOLD" },
                  { value: "DEVIATION", label: "DEVIATION" },
                ]}
              />
            </div>
            <div className="flex-1">
              <Select
                label={d.fraudRegFieldTarget}
                value={target}
                onValueChange={(value) => setTarget((value ?? "GL") as typeof target)}
                options={[
                  { value: "GL", label: "GL" },
                  { value: "USER_BEHAVIOR", label: "USER_BEHAVIOR" },
                ]}
              />
            </div>
          </div>
          <div className="w-56">
            <Select
              label={d.fraudRegFieldSeverity}
              value={severity}
              onValueChange={(value) => setSeverity((value ?? "MEDIUM") as typeof severity)}
              options={[
                { value: "LOW", label: "LOW" },
                { value: "MEDIUM", label: "MEDIUM" },
                { value: "HIGH", label: "HIGH" },
                { value: "CRITICAL", label: "CRITICAL" },
              ]}
            />
          </div>
          <Input
            label={d.fraudRegFieldCron}
            value={scheduleCron}
            onValueChange={(value) => setScheduleCron(value)}
            mono
          />
          <div>
            <label htmlFor="fraud-params" className="block text-sm font-medium">
              {d.fraudRegFieldParams}
            </label>
            <textarea
              id="fraud-params"
              dir="ltr"
              rows={4}
              className="mt-1 w-full rounded-md border border-subtle bg-surface-card px-3 py-2 font-mono text-xs"
              value={paramsText}
              onChange={(event) => setParamsText(event.target.value)}
            />
            <p className="mt-1 text-xs text-gray-500">{d.fraudRegParamsHint}</p>
          </div>
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.fraudRegCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The manual rule evaluation confirm (the SAME server-side
          evaluation the scheduled sweep rides). */}
      <Dialog
        open={evalRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEvalRow(null);
            setEvalError(null);
          }
        }}
        title={d.fraudRegEvalTitle}
        description={
          evalRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{evalRow.ruleNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.fraudRegEvalBody}</p>
          {evalError !== null ? <ErrorNotice>{evalError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEvalRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmEvaluate()} loading={evalBusy}>
              {d.fraudRegEvalConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The case status act (the investigation states + the disposition). */}
      <Dialog
        open={caseRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCaseRow(null);
            setCaseStatus("");
            setCaseDisposition("");
            setCaseError(null);
          }
        }}
        title={d.fraudRegCaseTitle}
        description={
          caseRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{caseRow.caseNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.fraudRegCaseBody}</p>
          <div className="w-56">
            <Select
              label={d.fraudRegFieldStatus}
              value={caseStatus}
              onValueChange={(value) => setCaseStatus(value ?? "OPEN")}
              options={[
                { value: "OPEN", label: "OPEN" },
                { value: "INVESTIGATING", label: "INVESTIGATING" },
                { value: "ESCALATED", label: "ESCALATED" },
                { value: "DISPOSED", label: "DISPOSED" },
              ]}
            />
          </div>
          <div className="w-72">
            <Select
              label={d.fraudRegFieldDisposition}
              value={caseDisposition}
              onValueChange={(value) => setCaseDisposition(value ?? "")}
              options={[
                { value: "", label: "—" },
                { value: "SUBSTANTIATED", label: "SUBSTANTIATED" },
                { value: "UNSUBSTANTIATED", label: "UNSUBSTANTIATED" },
                { value: "POLICY_ACTION", label: "POLICY_ACTION" },
                { value: "ESCALATED_EXTERNAL", label: "ESCALATED_EXTERNAL" },
              ]}
            />
          </div>
          {caseError !== null ? <ErrorNotice>{caseError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCaseRow(null);
                setCaseStatus("");
                setCaseDisposition("");
                setCaseError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCase()} loading={caseBusy}>
              {d.fraudRegCaseConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
