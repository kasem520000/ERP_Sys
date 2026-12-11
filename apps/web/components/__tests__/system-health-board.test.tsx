/**
 * PHASE-059 (W-164 — T-12, D-13) THE SYSTEM-HEALTH PANEL board's
 * component specs (the status-page-board pattern): the derived payload
 * renders VERBATIM — the queues' honest aggregate (the depth axes + the
 * OLDEST-PENDING lag with its human-learned format + the failed badge),
 * the ACTIVE incident notices (the severity + ladder badges + the
 * bilingual title pair + the empty state), and the caller's own quota
 * bands (the warning-threshold tone line + the honest ABSENT shape when
 * no row is provisioned) — and the AR parity renders Arabic-first.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { SystemHealthBoard } from "../system-health-board";
import type {
  HealthIncidentRow,
  HealthQuotaArm,
  HealthQueueRow,
} from "../../lib/api-types";

afterEach(() => {
  cleanup();
});

const QUEUES: readonly HealthQueueRow[] = [
  {
    name: "platform.reports",
    pending: 4,
    active: 2,
    failed: 1,
    oldestPendingSeconds: 125,
  },
  {
    name: "sync.pull",
    pending: 0,
    active: 0,
    failed: 0,
    oldestPendingSeconds: null,
  },
];

const INCIDENTS: readonly HealthIncidentRow[] = [
  {
    id: "iiiiiiii-0000-4000-8000-000000000001",
    incidentNo: "INC-2026-000101",
    componentKey: "api",
    componentName: "REST API",
    componentNameAr: "واجهة REST",
    severity: "MAJOR",
    status: "INVESTIGATING",
    title: "Elevated 5xx on the REST plane",
    titleAr: "ارتفاع أخطاء 5xx",
    startedAt: "2026-12-10T10:00:00.000Z",
  },
];

const QUOTAS: HealthQuotaArm = {
  bands: [
    { axis: "storage_bytes", used: 41, limit: 100, pct: 41 },
    { axis: "document_count", used: 900, limit: 1000, pct: 90 },
    { axis: "api_calls_monthly", used: 1200, limit: 1000, pct: 120 },
    { axis: "report_runs_monthly", used: 5, limit: 100, pct: 5 },
  ],
  warningThresholdPct: 80,
  overagePolicy: "WARN",
  lastSweepAt: "2026-12-10T09:00:00.000Z",
};

describe("PHASE-059 W-164 — the system-health panel board", () => {
  it("renders the queues' honest aggregate verbatim: the depths + the human-learned lag + the failed badge", () => {
    render(
      <SystemHealthBoard
        locale="en"
        payload={{ queues: QUEUES, incidents: INCIDENTS, quotas: QUOTAS }}
      />,
    );

    // The queue axes: every catalog queue renders — the backlog one and
    // the idle one (all-zero counts, never a missing row).
    expect(screen.getByText("platform.reports")).toBeTruthy();
    expect(screen.getByText("sync.pull")).toBeTruthy();
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    // The lag: 125s renders as the human-learned "2m"; the idle queue
    // renders the no-backlog shape.
    expect(screen.getByText("2m")).toBeTruthy();
    expect(screen.getByText("No backlog")).toBeTruthy();
    // The failed axis badge: the failing queue names its failure count.
    expect(screen.getByText("1")).toBeTruthy();
    // The honest-aggregate note renders on the queues card.
    expect(
      screen.getByText(
        "Platform-wide aggregate numbers — no job payloads and no per-tenant breakdowns, ever.",
      ),
    ).toBeTruthy();
  });

  it("renders the incident notices + the empty state and the quota bands with the threshold tones", () => {
    render(
      <SystemHealthBoard
        locale="en"
        payload={{ queues: QUEUES, incidents: INCIDENTS, quotas: QUOTAS }}
      />,
    );

    // The notice: the severity + the ladder + the component key (the key
    // renders inside the combined "key · date" line — the regex matcher).
    expect(screen.getAllByText("Major").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Investigating").length).toBeGreaterThan(0);
    expect(screen.getByText(/^api · /)).toBeTruthy();
    expect(screen.getByText("Elevated 5xx on the REST plane")).toBeTruthy();
    // The quota bands: the caller's own axes + the utilization line.
    expect(screen.getByText("Storage")).toBeTruthy();
    expect(screen.getByText("41 / 100")).toBeTruthy();
    expect(screen.getByText("41.0%")).toBeTruthy();
    expect(screen.getByText("120.0%")).toBeTruthy();
    expect(screen.getByText("Last sweep:")).toBeTruthy();
  });

  it("the honest absent shapes: the empty incidents card and the no-quota-row notice", () => {
    render(
      <SystemHealthBoard
        locale="en"
        payload={{ queues: QUEUES, incidents: [], quotas: null }}
      />,
    );
    expect(screen.getByText(/^No active incidents/)).toBeTruthy();
    expect(
      screen.getByText(
        "Your tenant has no provisioned quota row yet — it appears automatically after the first sweep cycle.",
      ),
    ).toBeTruthy();
  });

  it("AR parity: the Arabic dictionary drives the board Arabic-first", () => {
    render(
      <SystemHealthBoard
        locale="ar"
        payload={{ queues: QUEUES, incidents: INCIDENTS, quotas: QUOTAS }}
      />,
    );
    expect(screen.getByText("طوابير المهام في الخلفية")).toBeTruthy();
    expect(screen.getByText("لا تراكم")).toBeTruthy();
    expect(screen.getByText("إشعارات الحوادث النشطة")).toBeTruthy();
    // The bilingual title pair: the AR side renders when present.
    expect(screen.getByText("ارتفاع أخطاء 5xx")).toBeTruthy();
    expect(screen.getByText("استهلاك حصصك")).toBeTruthy();
    expect(screen.getByText("التخزين")).toBeTruthy();
    expect(screen.getByText("المستندات")).toBeTruthy();
  });
});
