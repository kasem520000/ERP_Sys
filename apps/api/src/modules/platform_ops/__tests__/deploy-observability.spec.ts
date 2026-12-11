import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  isConformantMetricName,
  METRIC_API_ERRORS_TOTAL,
  METRIC_API_REQUEST_DURATION_MS,
  METRIC_API_REQUEST_OVER_BUDGET_TOTAL,
  METRIC_API_REQUESTS_TOTAL,
  METRIC_BACKUPS_RESTORE_SMOKE_ATTEMPTS_TOTAL,
  METRIC_BACKUPS_RESTORE_SMOKE_SUCCESS_TOTAL,
  METRIC_POSTING_ATTEMPTS_TOTAL,
  METRIC_POSTING_DURATION_MS,
  METRIC_POSTING_FAILURES_TOTAL,
  METRIC_POSTING_INVARIANT_FAILURES_TOTAL,
  METRIC_POSTING_SUCCESS_TOTAL,
  METRIC_REPORTING_RENDER_ATTEMPTS_TOTAL,
  METRIC_REPORTING_RENDER_DURATION_MS,
  METRIC_REPORTING_RENDER_OVER_BUDGET_TOTAL,
  METRIC_REPORTING_RENDER_SUCCESS_TOTAL,
  METRIC_SYNC_PUSH_ATTEMPTS_TOTAL,
  METRIC_SYNC_PUSH_DEFERRED_TOTAL,
  METRIC_SYNC_PUSH_SUCCESS_TOTAL,
} from "../../../infra/observability/metrics";

/**
 * PHASE-059 (W-166 — T-14, D-16, dated 2026-12-11) — THE OBSERVABILITY
 * DEFINITIONS REGISTER: structural validation of the shipped definition
 * files (deploy/observability/ — the Grafana-compatible dashboards + alert
 * rules over the OTLP-exported surface; "definition files, the OTLP
 * standard, no vendor contract beyond it" per DR-003's amendment).
 *
 * What this spec proves (the deploy-pipelines precedent's raw-structure
 * class, over parsed JSON — JSON.parse is stdlib, no new dependency):
 *  - Every dashboard parses, carries a unique uid + title + ≥ 3 panels,
 *    and every panel target's PromQL references only metrics the
 *    registry ACTUALLY EXPORTS (the name contract — no fabricated
 *    dashboards over non-existent series).
 *  - Every alert rule's name maps to the MONITORING.md §3 catalog (the
 *    two SLOBurn ladder arms documented in the README's mapping), each
 *    rule carries the §3 threshold verbatim + a `for` window + severity +
 *    a runbook reference that RESOLVES (file exists + the § section
 *    heading matches), and the §3 threshold letters are asserted exactly
 *    (0.02/5m Api5xxSpike · per-group budgets ApiP95Breach · 2×/4× burn ·
 *    zero-tolerance PostingInvariantFail · 5%/15m/≥20 SyncPushFailSpike ·
 *    the honest NO-DATA note on RestoreSmokeFailed).
 *  - THE HONEST MAPPING TABLE (README §2): every one of the nineteen §3
 *    catalog rows appears, and every pipeline rule is claimed as
 *    PIPELINE in the table (never a rule the table calls pending).
 *
 * The repo root resolves via process.cwd() (the migrations.spec
 * precedent — the api tsconfig carries no import.meta module setting).
 */

const repoRoot = join(process.cwd(), "../..");
const observabilityRoot = join(repoRoot, "deploy", "observability");

const DASHBOARD_FILES = [
  "erp-api-golden-signals.json",
  "erp-posting-health.json",
  "erp-platform-operations.json",
] as const;

/** The alert-rules register (read once — the second + third describe blocks
 * share it). */
const rulesFile = readAlertRules();
const rules = rulesFile.groups[0]?.rules ?? [];

/** Every `erp_*` token in an expression must be an exported, conformant name. */
function assertOnlyExportedMetrics(expr: string, context: string): void {
  const tokens = [...expr.matchAll(/(erp_[a-z0-9_]+)/g)].map((match) => match[1]!);
  expect(tokens.length, `${context}: the expr references at least one erp_ metric`).toBeGreaterThan(0);
  for (const token of tokens) {
    expect(isConformantMetricName(token), `${context}: ${token} conforms to erp_<module>_<name>_<unit>`).toBe(true);
    expect(EXPORTED_METRICS.has(token), `${context}: ${token} is exported by the registry (the name contract)`).toBe(true);
  }
}

interface GrafanaPanel {
  id: number;
  title: string;
  type: string;
  targets?: { expr: string; refId: string }[];
}

function readDashboard(name: string): { uid: string; title: string; panels: GrafanaPanel[] } {
  const path = join(observabilityRoot, "grafana", "dashboards", name);
  expect(existsSync(path), `${name} exists`).toBe(true);
  return JSON.parse(readFileSync(path, "utf8")) as { uid: string; title: string; panels: GrafanaPanel[] };
}

interface AlertRule {
  alert: string;
  expr: string;
  for: string;
  labels: { severity: string };
  annotations: Record<string, string>;
}

function readAlertRules(): { apiVersion: number; groups: { name: string; interval: string; rules: AlertRule[] }[] } {
  const path = join(observabilityRoot, "grafana", "alerting", "erp-platform-alert-rules.json");
  expect(existsSync(path), "the alert-rules file exists").toBe(true);
  return JSON.parse(readFileSync(path, "utf8")) as {
    apiVersion: number;
    groups: { name: string; interval: string; rules: AlertRule[] }[];
  };
}

/** The §3 catalog row names (the same parse shape as check-observability). */
function alertCatalogNames(): string[] {
  const monitoring = readFileSync(join(repoRoot, "docs", "operations", "MONITORING.md"), "utf8");
  const section = monitoring.split("\n## 3.")[1]?.split("\n## 4.")[0] ?? "";
  return [...section.matchAll(/^\| `([A-Za-z0-9]+)`/gm)].map((match) => match[1]!);
}

// The exported-surface set (the name contract's ONLY legal surface —
// metrics.ts's own constants, so the spec can never drift from the registry).
const EXPORTED_METRICS: ReadonlySet<string> = new Set<string>([
  METRIC_API_ERRORS_TOTAL,
  METRIC_API_REQUEST_DURATION_MS,
  METRIC_API_REQUEST_OVER_BUDGET_TOTAL,
  METRIC_API_REQUESTS_TOTAL,
  METRIC_BACKUPS_RESTORE_SMOKE_ATTEMPTS_TOTAL,
  METRIC_BACKUPS_RESTORE_SMOKE_SUCCESS_TOTAL,
  METRIC_POSTING_ATTEMPTS_TOTAL,
  METRIC_POSTING_DURATION_MS,
  METRIC_POSTING_FAILURES_TOTAL,
  METRIC_POSTING_INVARIANT_FAILURES_TOTAL,
  METRIC_POSTING_SUCCESS_TOTAL,
  METRIC_REPORTING_RENDER_ATTEMPTS_TOTAL,
  METRIC_REPORTING_RENDER_DURATION_MS,
  METRIC_REPORTING_RENDER_OVER_BUDGET_TOTAL,
  METRIC_REPORTING_RENDER_SUCCESS_TOTAL,
  METRIC_SYNC_PUSH_ATTEMPTS_TOTAL,
  METRIC_SYNC_PUSH_DEFERRED_TOTAL,
  METRIC_SYNC_PUSH_SUCCESS_TOTAL,
]);

describe("PHASE-059 W-166 — the dashboards register (the definition files)", () => {
  it("the three boards ship with unique uids + titles", () => {
    const uids = new Set<string>();
    for (const name of DASHBOARD_FILES) {
      const board = readDashboard(name);
      expect(board.uid, `${name} carries a uid`).toBeTruthy();
      expect(board.title, `${name} carries a title`).toContain("ERP");
      expect(uids.has(board.uid), `${name} uid ${board.uid} is unique`).toBe(false);
      uids.add(board.uid);
    }
    expect(uids.size).toBe(DASHBOARD_FILES.length);
  });

  it("every panel target references ONLY metrics the registry exports (the name contract)", () => {
    for (const name of DASHBOARD_FILES) {
      const board = readDashboard(name);
      expect(board.panels.length, `${name} has ≥ 3 panels`).toBeGreaterThanOrEqual(3);
      let exprCount = 0;
      for (const panel of board.panels) {
        expect(panel.targets?.length ?? 0, `${name} panel ${panel.id} has targets`).toBeGreaterThan(0);
        for (const target of panel.targets ?? []) {
          assertOnlyExportedMetrics(target.expr, `${name} panel "${panel.title}"`);
          exprCount += 1;
        }
      }
      expect(exprCount).toBeGreaterThanOrEqual(board.panels.length);
    }
  });

  it("the golden-signals board carries the §1 letter's own panels", () => {
    const board = readDashboard("erp-api-golden-signals.json");
    const titles = board.panels.map((panel) => panel.title);
    expect(titles.some((title) => /request rate/i.test(title))).toBe(true);
    expect(titles.some((title) => /5xx/i.test(title))).toBe(true);
    expect(titles.some((title) => /p95/i.test(title))).toBe(true);
    expect(titles.some((title) => /burn/i.test(title))).toBe(true);
  });

  it("the posting board carries the ZERO-TOLERANCE invariant panel (RISK-009)", () => {
    const board = readDashboard("erp-posting-health.json");
    const invariant = board.panels.find((panel) => /invariant/i.test(panel.title));
    expect(invariant, "the invariant-failures panel exists").toBeDefined();
    expect(invariant!.targets![0]!.expr).toContain(METRIC_POSTING_INVARIANT_FAILURES_TOTAL);
    expect(invariant!.title).toContain("zero tolerance");
  });

  it("the operations board carries the honest NO-DATA restore-smoke panel", () => {
    const board = readDashboard("erp-platform-operations.json");
    const smoke = board.panels.find((panel) => /restore-smoke/i.test(panel.title));
    expect(smoke, "the restore-smoke panel exists").toBeDefined();
    expect(smoke!.title).toContain("NO DATA");
    expect(smoke!.targets![0]!.expr).toContain(METRIC_BACKUPS_RESTORE_SMOKE_ATTEMPTS_TOTAL);
  });
});

describe("PHASE-059 W-166 — the alert-rules register (the §3 pipeline subset)", () => {

  it("the provisioning shape (apiVersion 1 + the erp-platform group)", () => {
    expect(rulesFile.apiVersion).toBe(1);
    expect(rulesFile.groups[0]?.name).toBe("erp-platform");
    expect(rules.length).toBeGreaterThanOrEqual(6);
  });

  it("every rule name maps to the §3 catalog (the SLOBurn ladder's two documented arms)", () => {
    const catalog = new Set<string>(alertCatalogNames());
    expect(catalog.size, "the §3 catalog parse found the nineteen rows").toBe(19);
    const ladder = new Set(["SLOBurn2x", "SLOBurn4x"]);
    for (const rule of rules) {
      expect(
        catalog.has(rule.alert) || ladder.has(rule.alert),
        `rule ${rule.alert} is a §3 catalog row (or the documented SLOBurn ladder arm)`,
      ).toBe(true);
    }
    // The ladder maps back to the catalog row SLOBurn.
    expect(rules.some((rule) => rule.alert === "SLOBurn2x")).toBe(true);
    expect(rules.some((rule) => rule.alert === "SLOBurn4x")).toBe(true);
  });

  it("every rule: conformant exported metrics only + a `for` window + a severity + the annotation set", () => {
    for (const rule of rules) {
      assertOnlyExportedMetrics(rule.expr, `rule ${rule.alert}`);
      expect(rule.for, `rule ${rule.alert} carries a for window`).toBeTruthy();
      expect(["warning", "critical"], `rule ${rule.alert} severity`).toContain(rule.labels.severity);
      expect(rule.annotations.summary, `rule ${rule.alert} summary`).toBeTruthy();
      expect(rule.annotations.runbook, `rule ${rule.alert} runbook`).toBeTruthy();
      expect(rule.annotations.catalogRef, `rule ${rule.alert} catalogRef`).toContain("MONITORING.md §3");
    }
  });

  it("the §3 threshold letters verbatim", () => {
    const byName = new Map(rules.map((rule) => [rule.alert, rule]));
    // Api5xxSpike: > 2% for 5 min; the > 10% Sev-1 escalation documented.
    const api5xx = byName.get("Api5xxSpike")!;
    expect(api5xx.expr).toContain("> 0.02");
    expect(api5xx.for).toBe("5m");
    expect(api5xx.annotations.escalation).toContain("0.10");
    // ApiP95Breach: the per-group NFR-006 budgets, for 10 min.
    const p95 = byName.get("ApiP95Breach")!;
    for (const [group, budget] of [
      ["identity", "1500"],
      ["sync", "3000"],
      ["platform", "2000"],
      ["accounting", "500"],
    ] as const) {
      expect(p95.expr).toContain(`route_group="${group}"`);
      expect(p95.expr).toContain(`> ${budget}`);
    }
    expect(p95.for).toBe("10m");
    // SLOBurn: the 2×/4× ladder against the api_availability allowed rate.
    expect(byName.get("SLOBurn2x")!.expr).toContain("/ 0.001 > 2");
    expect(byName.get("SLOBurn4x")!.expr).toContain("/ 0.001 > 4");
    // PostingInvariantFail: any occurrence, zero tolerance, immediate.
    const invariant = byName.get("PostingInvariantFail")!;
    expect(invariant.expr).toContain(METRIC_POSTING_INVARIANT_FAILURES_TOTAL);
    expect(invariant.expr).toContain("> 0");
    expect(invariant.for).toBe("0m");
    expect(invariant.labels.severity).toBe("critical");
    // SyncPushFailSpike: > 5% over 15 min with the ≥ 20 volume guard.
    const sync = byName.get("SyncPushFailSpike")!;
    expect(sync.expr).toContain("> 0.05");
    expect(sync.expr).toContain("15m");
    expect(sync.expr).toContain(">= 20");
    // RestoreSmokeFailed: the honest NO-DATA note rides the rule.
    const smoke = byName.get("RestoreSmokeFailed")!;
    expect(smoke.annotations.honestNote).toContain("NO DATA");
  });

  it("every rule's runbook reference resolves (the file exists + the § section heading matches)", () => {
    for (const rule of rules) {
      const runbook = rule.annotations.runbook ?? "";
      // Shape: "docs/operations/<FILE>.md §<ref>" (the §3 cell's own form).
      const match = /^(docs\/operations\/[A-Za-z0-9_./-]+\.md)\s+§([A-Za-z0-9-]+(?:,\s*§[A-Za-z0-9-]+)*)$/.exec(runbook);
      expect(match, `rule ${rule.alert}: runbook "${runbook}" has the file+§ shape`).not.toBeNull();
      const path = join(repoRoot, match![1]!);
      expect(existsSync(path), `rule ${rule.alert}: the runbook file exists (${match![1]})`).toBe(true);
      const target = readFileSync(path, "utf8");
      for (const refToken of match![2]!.split(/\s*,\s*§/)) {
        if (/^\d+$/.test(refToken)) {
          expect(
            target,
            `rule ${rule.alert}: §${refToken} is a numbered heading of ${match![1]}`,
          ).toMatch(new RegExp(`^## ${refToken}\\.\\s`, "m"));
        } else {
          const words = refToken.split("-").filter((word) => word.length >= 3);
          const headings = [...target.matchAll(/^## (?:\d+\. )?(.+)$/gm)].map((row) => row[1]!.toLowerCase());
          expect(
            headings.some((title) => words.every((word) => title.includes(word))),
            `rule ${rule.alert}: §${refToken} resolves to a heading of ${match![1]}`,
          ).toBe(true);
        }
      }
    }
  });
});

describe("PHASE-059 W-166 — THE HONEST MAPPING TABLE (README §2)", () => {
  it("every §3 catalog row appears in the mapping table", () => {
    const readme = readFileSync(join(observabilityRoot, "README.md"), "utf8");
    const tableBody = readme.split("## 2.")[1]?.split("## 3.")[0] ?? "";
    for (const name of alertCatalogNames()) {
      expect(tableBody, `the mapping table covers §3 row ${name}`).toContain(`\`${name}\``);
    }
  });

  it("every pipeline rule in the file is claimed PIPELINE in the table (never a pending rule)", () => {
    const readme = readFileSync(join(observabilityRoot, "README.md"), "utf8");
    const tableBody = readme.split("## 2.")[1]?.split("## 3.")[0] ?? "";
    const catalog = new Set<string>(alertCatalogNames());
    for (const rule of rules) {
      const row = tableBody.split("\n").find((line) => line.startsWith(`| \`${rule.alert}\``));
      if (row === undefined) {
        // The SLOBurn ladder arms map through the SLOBurn row.
        const burn = tableBody.split("\n").find((line) => line.startsWith("| `SLOBurn`"));
        expect(burn, `the ladder arm ${rule.alert} maps through the SLOBurn row`).toBeDefined();
        expect(burn!).toContain("SLOBurn2x");
        expect(burn!).toContain("SLOBurn4x");
        expect(burn!).toContain("PIPELINE");
      } else {
        expect(
          row,
          `rule ${rule.alert} is claimed PIPELINE (or the documented NO-DATA pipeline-ready form)`,
        ).toMatch(/PIPELINE/);
      }
      expect(catalog.has(rule.alert === "SLOBurn2x" || rule.alert === "SLOBurn4x" ? "SLOBurn" : rule.alert)).toBe(true);
    }
  });
});

describe("PHASE-059 W-166 — the wiring documentation (the configuration contract)", () => {
  it("every new env knob is documented in .env.example + ENVIRONMENT_CONFIGURATION.md §2.1", () => {
    const envExample = readFileSync(join(repoRoot, ".env.example"), "utf8");
    const envConfigDoc = readFileSync(
      join(repoRoot, "docs", "operations", "ENVIRONMENT_CONFIGURATION.md"),
      "utf8",
    );
    for (const knob of [
      "OTEL_ENABLED",
      "OTEL_EXPORTER_OTLP_ENDPOINT",
      "OTEL_EXPORTER_OTLP_HEADERS",
      "OTEL_TRACES_SAMPLER",
      "OTEL_TRACES_SAMPLER_ARG",
      "OTEL_METRIC_EXPORT_INTERVAL_MS",
      "OTEL_EXPORTER_OTLP_TIMEOUT_MS",
      "OTEL_SERVICE_NAME",
      "OTEL_DEPLOYMENT_ENVIRONMENT",
    ]) {
      expect(envExample, `.env.example documents ${knob}`).toContain(knob);
      expect(envConfigDoc, `ENVIRONMENT_CONFIGURATION.md documents ${knob}`).toContain(knob);
    }
  });

  it("the compose stack wires the OTLP knobs for BOTH planes (api + worker — the ONE-image law)", () => {
    const compose = readFileSync(join(repoRoot, "docker-compose.yml"), "utf8");
    for (const knob of ["OTEL_ENABLED", "OTEL_EXPORTER_OTLP_ENDPOINT"]) {
      const occurrences = compose.split(knob).length - 1;
      expect(occurrences, `${knob} appears for both the api and the worker planes`).toBeGreaterThanOrEqual(2);
    }
  });

  it("the k8s chart's generic env map lets the knobs flow (no chart change needed — the D-15 posture)", () => {
    const values = readFileSync(join(repoRoot, "deploy", "k8s", "values.yaml"), "utf8");
    expect(values, "the values file carries the generic env map").toMatch(/^env:\s*$/m);
    expect(
      readFileSync(join(repoRoot, "deploy", "k8s", "templates", "_helpers.tpl"), "utf8"),
      "the envFrom helper renders the env map",
    ).toContain("range $key, $value := .Values.env");
  });
});
