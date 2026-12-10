"use client";

/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10, dated 2026-12-10) — THE
 * STATUS OPS CONSOLE board (the platform-OPERATOR surface over the 0193
 * trust registers): the components register (the uptime axes + the SLA
 * publication + the visibility lever) + the incidents register (D-10's
 * «manual entry» — the forward-only lifecycle ladder, the append-with-
 * stamp timeline). Every act POSTs/PATCHes through the BFF to the
 * platform.status family and lands its own platform-audit row (the
 * server's law); the board re-reads the register after every act (the
 * server's row is the truth — the response folds into the board).
 *
 * THE LADDER ACT (one button, the next rung only): INVESTIGATING →
 * IDENTIFIED → MONITORING → RESOLVED — forward-only, RESOLVED terminal
 * (the server refuses the rest; the button renders the one legal move).
 * THE TIMELINE ACT: the expanded incident's note input appends one
 * stamped entry — a past entry is never edited (the server's law, the
 * board's shape).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Checkbox, DataTable, Dialog, Input, Select, type DataTableSort } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { StatusComponentConsoleRow, StatusIncidentConsoleRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  formatMessage,
  localizedApiError,
  localizedName,
  statusComponentLabel,
  statusIncidentLabel,
  statusSeverityLabel,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

/** The 0193 ladders/vocabularies (the server's own CHECK floors). */
const COMPONENT_STATUSES = ["OPERATIONAL", "DEGRADED", "PARTIAL_OUTAGE", "OUTAGE", "MAINTENANCE"] as const;
const SEVERITIES = ["MINOR", "MAJOR", "CRITICAL"] as const;
type IncidentStatus = "INVESTIGATING" | "IDENTIFIED" | "MONITORING" | "RESOLVED";
const LADDER: readonly IncidentStatus[] = ["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"];

/** The forward-only ladder's next rung (RESOLVED is terminal — null). */
function nextRung(status: string): IncidentStatus | null {
  const index = LADDER.indexOf(status as IncidentStatus);
  return index >= 0 && index < LADDER.length - 1 ? LADDER[index + 1]! : null;
}

export function StatusConsoleBoard({
  locale,
  components,
  incidents,
}: {
  locale: Locale;
  components: readonly StatusComponentConsoleRow[];
  incidents: readonly StatusIncidentConsoleRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [boardComponents, setBoardComponents] = useState<readonly StatusComponentConsoleRow[]>(components);
  const [boardIncidents, setBoardIncidents] = useState<readonly StatusIncidentConsoleRow[]>(incidents);
  const [componentSort, setComponentSort] = useState<DataTableSort[]>([]);
  const [incidentSort, setIncidentSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [statusDraft, setStatusDraft] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [componentFormOpen, setComponentFormOpen] = useState(false);
  const [incidentFormOpen, setIncidentFormOpen] = useState(false);

  // The create-component form state.
  const [formKey, setFormKey] = useState("");
  const [formName, setFormName] = useState("");
  const [formNameAr, setFormNameAr] = useState("");
  const [formStatus, setFormStatus] = useState<string>("OPERATIONAL");
  const [formSla, setFormSla] = useState("");
  const [formSort, setFormSort] = useState("0");
  const [formPublic, setFormPublic] = useState(true);

  // The create-incident form state.
  const [formComponentId, setFormComponentId] = useState<string>("");
  const [formSeverity, setFormSeverity] = useState<string>("MINOR");
  const [formTitle, setFormTitle] = useState("");
  const [formTitleAr, setFormTitleAr] = useState("");
  const [formImpact, setFormImpact] = useState("");
  const [formImpactAr, setFormImpactAr] = useState("");
  const [formIncidentPublic, setFormIncidentPublic] = useState(true);

  async function refreshBoard(): Promise<void> {
    setBusy("refresh");
    setError(null);
    const [nextComponents, nextIncidents] = await Promise.all([
      bffFetch<readonly StatusComponentConsoleRow[]>("platform/status/components"),
      bffFetch<readonly StatusIncidentConsoleRow[]>("platform/status/incidents"),
    ]);
    setBusy(null);
    if (!nextComponents.ok) {
      setError(localizedApiError(d, nextComponents.error, nextComponents.retryAfterSeconds));
      return;
    }
    if (!nextIncidents.ok) {
      setError(localizedApiError(d, nextIncidents.error, nextIncidents.retryAfterSeconds));
      return;
    }
    setBoardComponents(nextComponents.data);
    setBoardIncidents(nextIncidents.data);
    setNotice(null);
  }

  async function createComponent(): Promise<void> {
    setBusy("create-component");
    setError(null);
    setNotice(null);
    const sla = formSla.trim() === "" ? null : formSla.trim();
    const result = await bffFetch<StatusComponentConsoleRow>("platform/status/components", {
      method: "POST",
      body: {
        key: formKey.trim(),
        name: formName.trim(),
        nameAr: formNameAr.trim(),
        status: formStatus,
        slaTargetPct: sla,
        showPublicly: formPublic,
        sortOrder: Number(formSort) || 0,
      },
    });
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoardComponents((rows) => [...rows, result.data]);
    setComponentFormOpen(false);
    setFormKey("");
    setFormName("");
    setFormNameAr("");
    setFormStatus("OPERATIONAL");
    setFormSla("");
    setFormSort("0");
    setFormPublic(true);
    setNotice(formatMessage(d.statusConsoleCreateComponentToast, { key: result.data.key }));
  }

  async function setComponentStatus(row: StatusComponentConsoleRow, target: string): Promise<void> {
    setBusy(`set:${row.id}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<StatusComponentConsoleRow>(
      `platform/status/components/${encodeURIComponent(row.id)}`,
      { method: "PATCH", body: { status: target } },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoardComponents((rows) => rows.map((item) => (item.id === row.id ? result.data : item)));
    setStatusDraft((prev) => {
      const next = { ...prev };
      delete next[row.id];
      return next;
    });
    setNotice(formatMessage(d.statusConsoleComponentUpdatedToast, { key: row.key }));
  }

  async function createIncident(): Promise<void> {
    setBusy("create-incident");
    setError(null);
    setNotice(null);
    const result = await bffFetch<StatusIncidentConsoleRow>("platform/status/incidents", {
      method: "POST",
      body: {
        componentId: formComponentId,
        severity: formSeverity,
        title: formTitle.trim(),
        titleAr: formTitleAr.trim() === "" ? null : formTitleAr.trim(),
        impact: formImpact.trim() === "" ? null : formImpact.trim(),
        impactAr: formImpactAr.trim() === "" ? null : formImpactAr.trim(),
        showPublicly: formIncidentPublic,
      },
    });
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoardIncidents((rows) => [result.data, ...rows]);
    setIncidentFormOpen(false);
    setFormTitle("");
    setFormTitleAr("");
    setFormImpact("");
    setFormImpactAr("");
    setFormSeverity("MINOR");
    setFormIncidentPublic(true);
    setNotice(formatMessage(d.statusConsoleIncidentCreatedToast, { no: result.data.incidentNo }));
  }

  async function moveIncident(row: StatusIncidentConsoleRow): Promise<void> {
    const target = nextRung(row.status);
    if (target === null) {
      return;
    }
    setBusy(`move:${row.id}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<StatusIncidentConsoleRow>(
      `platform/status/incidents/${encodeURIComponent(row.id)}`,
      { method: "PATCH", body: { status: target } },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoardIncidents((rows) => rows.map((item) => (item.id === row.id ? result.data : item)));
    setNotice(
      formatMessage(d.statusConsoleTransitionedToast, {
        no: row.incidentNo,
        status: statusIncidentLabel(d, target),
      }),
    );
  }

  async function appendUpdate(row: StatusIncidentConsoleRow): Promise<void> {
    const body = noteDraft.trim();
    if (body === "") {
      return;
    }
    setBusy(`note:${row.id}`);
    setError(null);
    setNotice(null);
    const result = await bffFetch<StatusIncidentConsoleRow>(
      `platform/status/incidents/${encodeURIComponent(row.id)}/updates`,
      { method: "POST", body: { body } },
    );
    setBusy(null);
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setBoardIncidents((rows) => rows.map((item) => (item.id === row.id ? result.data : item)));
    setNoteDraft("");
    setNotice(formatMessage(d.statusConsoleUpdateAppendedToast, { no: row.incidentNo }));
  }

  const headNotice = error !== null ? <ErrorNotice>{error}</ErrorNotice> : null;
  const toastNotice = notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null;

  const componentsTable = (
    <Card
      title={d.statusConsoleComponentsTitle}
      actions={
        <span className="flex items-center gap-2">
          <Button variant="secondary" loading={busy === "refresh"} onClick={() => void refreshBoard()}>
            {d.statusConsoleRefresh}
          </Button>
          <Button variant="primary" onClick={() => setComponentFormOpen(true)}>
            {d.statusConsoleNewComponent}
          </Button>
        </span>
      }
    >
      <DataTable
        columns={[
          {
            id: "component",
            header: activeLocaleHeader(d.statusConsoleColComponent),
            accessor: (row) => localizedName(row.name, row.nameAr, locale),
            sortable: true,
            render: (row) => (
              <span className="flex min-w-0 flex-col">
                <span dir="ltr" className="truncate font-mono text-xs text-muted-foreground">
                  {row.key}
                </span>
                <span className="truncate font-medium">{localizedName(row.name, row.nameAr, locale)}</span>
              </span>
            ),
          },
          {
            id: "status",
            header: activeLocaleHeader(d.statusConsoleColStatus),
            accessor: (row) => row.status,
            sortable: true,
            render: (row) => (
              <span className="flex items-center gap-1">
                <Badge tone="neutral">{statusComponentLabel(d, row.status)}</Badge>
                <Select
                  id={`component-status-${row.id}`}
                  options={COMPONENT_STATUSES.map((status) => ({
                    value: status,
                    label: statusComponentLabel(d, status),
                  }))}
                  value={statusDraft[row.id] ?? row.status}
                  onValueChange={(value) => setStatusDraft((prev) => ({ ...prev, [row.id]: value }))}
                  size="sm"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  loading={busy === `set:${row.id}`}
                  onClick={() => void setComponentStatus(row, statusDraft[row.id] ?? row.status)}
                >
                  {d.statusConsoleSetStatusAction}
                </Button>
              </span>
            ),
          },
          {
            id: "sla",
            header: activeLocaleHeader(d.statusConsoleColSla),
            accessor: (row) => row.slaTargetPct ?? "—",
            sortable: true,
            render: (row) => (
              <span dir="ltr" className="font-mono text-xs tabular-nums">
                {row.slaTargetPct !== null ? `${row.slaTargetPct}%` : "—"}
              </span>
            ),
          },
          {
            id: "uptime",
            header: activeLocaleHeader(d.statusConsoleColUptime),
            accessor: (row) => row.uptime90d ?? "—",
            render: (row) => (
              <span dir="ltr" className="font-mono text-xs tabular-nums">
                {row.uptime90d !== null ? `${row.uptime90d}%` : "—"}
              </span>
            ),
          },
          {
            id: "public",
            header: activeLocaleHeader(d.statusConsoleColPublic),
            accessor: (row) => (row.showPublicly ? "public" : "dark"),
            sortable: true,
            render: (row) =>
              row.showPublicly ? (
                <Badge tone="primary">{d.statusConsoleColPublic}</Badge>
              ) : (
                <Badge tone="neutral">—</Badge>
              ),
          },
          {
            id: "active",
            header: activeLocaleHeader(d.statusConsoleColActive),
            accessor: (row) => String(row.activeIncidents),
            sortable: true,
            render: (row) => (
              <span dir="ltr" className="font-mono text-xs tabular-nums">
                {row.activeIncidents > 0 ? <Badge tone="neutral">{row.activeIncidents}</Badge> : "0"}
              </span>
            ),
          },
        ]}
        rows={[...boardComponents]}
        rowKey={(row) => row.id}
        sort={componentSort}
        onSortChange={setComponentSort}
        empty={{ title: d.statusConsoleEmptyComponents }}
      />
    </Card>
  );

  const incidentsTable = (
    <Card
      title={d.statusConsoleIncidentsTitle}
      actions={
        <Button variant="primary" onClick={() => setIncidentFormOpen(true)}>
          {d.statusConsoleNewIncident}
        </Button>
      }
    >
      <DataTable
        columns={[
          {
            id: "incident",
            header: activeLocaleHeader(d.statusConsoleColComponent),
            accessor: (row) => row.incidentNo,
            sortable: true,
            render: (row) => (
              <span className="flex min-w-0 flex-col">
                <span dir="ltr" className="truncate font-mono text-xs text-muted-foreground">
                  {row.incidentNo}
                </span>
                <span className="truncate font-medium">{localizedName(row.title, row.titleAr, locale)}</span>
                <span className="truncate text-xs text-muted-foreground">{row.componentKey}</span>
              </span>
            ),
          },
          {
            id: "severity",
            header: activeLocaleHeader(d.statusConsoleFormSeverity),
            accessor: (row) => row.severity,
            sortable: true,
            render: (row) => (
              <Badge tone={row.severity === "CRITICAL" ? "neutral" : "primary"}>
                {statusSeverityLabel(d, row.severity)}
              </Badge>
            ),
          },
          {
            id: "status",
            header: activeLocaleHeader(d.statusConsoleColStatus),
            accessor: (row) => row.status,
            sortable: true,
            render: (row) => <Badge tone="neutral">{statusIncidentLabel(d, row.status)}</Badge>,
          },
          {
            id: "started",
            header: activeLocaleHeader(d.statusPageStartedAt),
            accessor: (row) => row.startedAt,
            sortable: true,
            render: (row) => (
              <span dir="ltr" className="text-xs">
                {formatDateTime(row.startedAt, locale)}
              </span>
            ),
          },
          {
            id: "public",
            header: activeLocaleHeader(d.statusConsoleColPublic),
            accessor: (row) => (row.showPublicly ? "public" : "dark"),
            sortable: true,
            render: (row) =>
              row.showPublicly ? (
                <Badge tone="primary">{d.statusConsoleColPublic}</Badge>
              ) : (
                <Badge tone="neutral">—</Badge>
              ),
          },
          {
            id: "acts",
            header: activeLocaleHeader(d.statusConsoleAppendAction),
            accessor: (row) => row.status,
            render: (row) => {
              const target = nextRung(row.status);
              return (
                <span className="flex flex-wrap items-center gap-1">
                  {target !== null ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={busy === `move:${row.id}`}
                      onClick={() => void moveIncident(row)}
                    >
                      {formatMessage(d.statusConsoleMoveToAction, {
                        status: statusIncidentLabel(d, target),
                      })}
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setExpanded(expanded === row.id ? null : row.id);
                      setNoteDraft("");
                    }}
                  >
                    {d.statusConsoleExpandTimeline} ({row.updates.length})
                  </Button>
                </span>
              );
            },
          },
        ]}
        rows={[...boardIncidents]}
        rowKey={(row) => row.id}
        sort={incidentSort}
        onSortChange={setIncidentSort}
        empty={{ title: d.statusConsoleEmptyIncidents }}
      />
      {expanded !== null ? (
        <div className="mt-4 flex flex-col gap-2 rounded-md border border-default bg-surface-sunken p-3">
          {(() => {
            const row = boardIncidents.find((item) => item.id === expanded);
            if (row === undefined) {
              return null;
            }
            return (
              <>
                <ol className="flex max-h-72 flex-col gap-2 overflow-y-auto border-s-2 border-subtle ps-3">
                  {row.updates.map((entry, index) => (
                    <li key={`${row.id}-entry-${index}`} className="flex flex-col">
                      <span dir="ltr" className="text-xs text-gray-500">
                        {formatDateTime(entry.at, locale)}
                        {entry.status !== null ? ` — ${statusIncidentLabel(d, entry.status)}` : ""}
                      </span>
                      <span className="text-sm text-gray-700">{entry.body}</span>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-60 flex-1">
                    <Input
                      id={`incident-note-${row.id}`}
                      label={d.statusConsoleFormNote}
                      value={noteDraft}
                      onValueChange={setNoteDraft}
                    />
                  </div>
                  <Button
                    variant="primary"
                    loading={busy === `note:${row.id}`}
                    onClick={() => void appendUpdate(row)}
                  >
                    {d.statusConsoleAppendAction}
                  </Button>
                  <Button variant="secondary" onClick={() => setExpanded(null)}>
                    {d.statusConsoleCloseForm}
                  </Button>
                </div>
              </>
            );
          })()}
        </div>
      ) : null}
    </Card>
  );

  return (
    <div className="flex flex-col gap-4">
      {headNotice}
      {toastNotice}
      {componentsTable}

      <Dialog
        open={componentFormOpen}
        onOpenChange={(open) => {
          if (!open) setComponentFormOpen(false);
        }}
        title={d.statusConsoleNewComponent}
      >
        <div className="flex flex-col gap-3">
          <Input
            id="component-key"
            label={d.statusConsoleFormKey}
            value={formKey}
            onValueChange={setFormKey}
            mono
            bidiIsolate
            required
            placeholder="api"
          />
          <Input id="component-name" label={d.statusConsoleFormName} value={formName} onValueChange={setFormName} required />
          <Input id="component-name-ar" label={d.statusConsoleFormNameAr} value={formNameAr} onValueChange={setFormNameAr} required />
          <Select
            label={d.statusConsoleFormStatus}
            options={COMPONENT_STATUSES.map((status) => ({
              value: status,
              label: statusComponentLabel(d, status),
            }))}
            value={formStatus}
            onValueChange={setFormStatus}
          />
          <Input id="component-sla" label={d.statusConsoleFormSla} value={formSla} onValueChange={setFormSla} mono bidiIsolate placeholder="99.9" />
          <Input
            id="component-sort"
            label={d.statusConsoleFormSort}
            value={formSort}
            onValueChange={setFormSort}
            mono
            bidiIsolate
          />
          <Checkbox
            label={d.statusConsoleFormPublic}
            checked={formPublic}
            onCheckedChange={(checked) => setFormPublic(checked === true)}
          />
          <span className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setComponentFormOpen(false)}>
              {d.statusConsoleCloseForm}
            </Button>
            <Button variant="primary" loading={busy === "create-component"} onClick={() => void createComponent()}>
              {d.statusConsoleNewComponent}
            </Button>
          </span>
        </div>
      </Dialog>

      {incidentsTable}

      <Dialog
        open={incidentFormOpen}
        onOpenChange={(open) => {
          if (!open) setIncidentFormOpen(false);
        }}
        title={d.statusConsoleNewIncident}
      >
        <div className="flex flex-col gap-3">
          <Select
            label={d.statusConsoleFormComponent}
            options={boardComponents.map((row) => ({
              value: row.id,
              label: `${row.key} — ${localizedName(row.name, row.nameAr, locale)}`,
            }))}
            value={formComponentId}
            onValueChange={setFormComponentId}
            required
          />
          <Select
            label={d.statusConsoleFormSeverity}
            options={SEVERITIES.map((severity) => ({
              value: severity,
              label: statusSeverityLabel(d, severity),
            }))}
            value={formSeverity}
            onValueChange={setFormSeverity}
            required
          />
          <Input id="incident-title" label={d.statusConsoleFormTitle} value={formTitle} onValueChange={setFormTitle} required />
          <Input id="incident-title-ar" label={d.statusConsoleFormTitleAr} value={formTitleAr} onValueChange={setFormTitleAr} />
          <Input id="incident-impact" label={d.statusConsoleFormImpact} value={formImpact} onValueChange={setFormImpact} />
          <Input id="incident-impact-ar" label={d.statusConsoleFormImpactAr} value={formImpactAr} onValueChange={setFormImpactAr} />
          <Checkbox
            label={d.statusConsoleFormPublic}
            checked={formIncidentPublic}
            onCheckedChange={(checked) => setFormIncidentPublic(checked === true)}
          />
          <span className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setIncidentFormOpen(false)}>
              {d.statusConsoleCloseForm}
            </Button>
            <Button variant="primary" loading={busy === "create-incident"} onClick={() => void createIncident()}>
              {d.statusConsoleNewIncident}
            </Button>
          </span>
        </div>
      </Dialog>

      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.statusConsoleFootnote}
      </p>
    </div>
  );
}
