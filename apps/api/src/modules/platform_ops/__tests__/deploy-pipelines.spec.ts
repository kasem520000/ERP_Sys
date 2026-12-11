import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * PHASE-059 (W-165 — T-13, D-14, dated 2026-12-10) — structural validation
 * of the three shipped deployment workflows + the OPTIONAL Helm chart
 * (D-15). The desktop-release-ci precedent verbatim:
 *
 * HONEST LIMITATION (documented, deliberate): this spec does NOT parse
 * YAML into a document model — the repo has no YAML dependency and gains
 * none for this. It asserts on the RAW TEXT with ordered/shape regexes:
 * the gates (the environment boundaries), the trigger shapes (production
 * is MANUAL-ONLY), the registry discipline (GHCR + the workflow-scoped
 * GITHUB_TOKEN — never a long-lived PAT), the migration law (the
 * rollback workflow NEVER runs migrations), and the TEST-WORKFLOW FENCE
 * (ci/ci-db/ci-visual carry NO environment gates — the deploy planes and
 * the test planes never mix). The repo root resolves via process.cwd()
 * (the migrations.spec precedent — the api tsconfig carries no
 * import.meta module setting).
 */

const repoRoot = join(process.cwd(), "../..");
const workflows = (name: string): string =>
  readFileSync(join(repoRoot, ".github/workflows", name), "utf8");

const staging = workflows("deploy-staging.yml");
const production = workflows("deploy-production.yml");
const rollback = workflows("rollback.yml");
const ci = workflows("ci.yml");
const ciDb = workflows("ci-db.yml");
const ciVisual = workflows("ci-visual.yml");

/** The workflow minus its comment lines (the desktop precedent: ordered
 * assertions match STEP CONTENT, never the prose comments). */
function stepsOf(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");
}

/** Ordered marker assertion: finds `marker` AFTER the previous (or throws). */
function assertOrdered(text: string, markers: readonly string[]): void {
  let position = -1;
  let previous = "<start>";
  for (const marker of markers) {
    const index = text.indexOf(marker);
    expect(index, `marker "${marker}" must exist`).toBeGreaterThanOrEqual(0);
    expect(index, `marker "${marker}" must come AFTER "${previous}"`).toBeGreaterThan(position);
    position = index;
    previous = marker;
  }
}

describe("PHASE-059 W-165 — deploy-staging.yml (the staging half of the promotion pair)", () => {
  const steps = stepsOf(staging);

  it("push-to-main trigger + the build-then-deploy job order (the §5 letter)", () => {
    expect(staging).toContain("name: deploy-staging");
    assertOrdered(steps, [
      "branches: [main]",
      "build-publish:",
      "docker/setup-buildx-action",
      "docker/login-action",
      "deploy:",
      "needs: build-publish",
    ]);
  });

  it("THE ENVIRONMENT BOUNDARY: the deploy job runs under the staging environment", () => {
    expect(steps).toContain("environment:");
    expect(steps).toMatch(/name: staging/);
  });

  it("the registry discipline: GHCR via the workflow-scoped GITHUB_TOKEN (never a PAT)", () => {
    expect(steps).toContain("registry: ghcr.io");
    expect(steps).toContain("username: ${{ github.actor }}");
    expect(steps).toContain("password: ${{ secrets.GITHUB_TOKEN }}");
    expect(steps).not.toContain("secrets.GH_PAT");
  });

  it("the ONE-image law: the worker is api with WORKER_MODE=1 — the api Dockerfile is the shared build", () => {
    expect(steps).toContain("file: apps/api/Dockerfile");
    expect(steps).not.toContain("file: apps/worker/Dockerfile");
  });

  it("the deploy freeze: one deploy in flight, never cancelled mid-run", () => {
    expect(staging).toContain("group: deploy-staging");
    expect(staging).toContain("cancel-in-progress: false");
  });
});

describe("PHASE-059 W-165 — deploy-production.yml (the approval-gated promotion)", () => {
  const steps = stepsOf(production);

  it("MANUAL-ONLY: workflow_dispatch is the sole trigger (production never moves on a push)", () => {
    expect(steps).toContain("workflow_dispatch:");
    expect(steps).not.toMatch(/push:\s*\n\s*branches/);
  });

  it("the §6 evidence table IS the dispatch inputs (tag + rehearsal + rollback + the three confirmations)", () => {
    expect(steps).toContain("release_tag:");
    expect(steps).toContain("staging_rehearsal_run_url:");
    expect(steps).toContain("rollback_tag:");
    expect(steps).toContain("backups_fresh_confirmed:");
    expect(steps).toContain("release_checklist_complete:");
    expect(steps).toContain("comms_ready:");
  });

  it("THE APPROVAL GATE: the promote job runs under the production environment, after the preflight", () => {
    assertOrdered(steps, ["preflight:", "promote:", "needs: preflight", "environment:", "name: production"]);
  });

  it("THE DIGEST PROMOTION: the staging-proven digests re-tag, never a rebuild", () => {
    assertOrdered(steps, [
      "docker buildx imagetools inspect",
      "docker buildx imagetools create",
      ":release-${{ inputs.release_tag }}",
    ]);
    expect(steps).not.toContain("docker/build-push-action");
  });

  it("the preflight refuses unconfirmed §6 rows + verifies CI green on the exact tag", () => {
    expect(steps).toContain("check-runs");
    expect(steps).toContain("production promotion refused");
  });
});

describe("PHASE-059 W-165 — rollback.yml (the §7 application-level rollback)", () => {
  const steps = stepsOf(rollback);

  it("the §7 shape: workflow_dispatch with environment + image_tag + the incident anchor", () => {
    expect(steps).toContain("workflow_dispatch:");
    expect(steps).toContain("environment:");
    expect(steps).toContain("image_tag:");
    expect(steps).toContain("incident_ref:");
  });

  it("THE REGISTRY GUARD runs before the environment-gated rollback job", () => {
    // (the `environment:` INPUT key appears earlier in the dispatch block —
    // the ordered marker is the JOB's boundary line, which can only sit
    // inside the rollback job after its `needs: guard`).
    assertOrdered(steps, ["guard:", "needs: guard", "name: ${{ inputs.environment }}"]);
    expect(steps).toContain("rollback refuses an unknown tag");
  });

  it("MIGRATIONS NEVER RUN (the forward-only law — no migrate step, and the summary says so)", () => {
    expect(steps).not.toContain("db:migrate");
    expect(steps).not.toContain("run --rm migrate");
    expect(steps).toContain("NOT RUN");
    expect(steps).toContain("no migrations");
  });

  it("the same environment boundary as the deploy it reverses (the input-driven name)", () => {
    expect(steps).toContain("name: ${{ inputs.environment }}");
  });
});

describe("PHASE-059 W-165 — THE TEST-WORKFLOW FENCE (D-14's own law)", () => {
  it("ci.yml / ci-db.yml / ci-visual.yml carry NO environment gates — the test planes stay untouched", () => {
    for (const [name, text] of [["ci.yml", ci], ["ci-db.yml", ciDb], ["ci-visual.yml", ciVisual]] as const) {
      expect(text, `${name} must not gate`).not.toContain("environment:");
      expect(text, `${name} must not deploy`).not.toContain("deploy-staging");
      expect(text, `${name} must not deploy`).not.toContain("deploy-production");
    }
  });
});

describe("PHASE-059 W-165 — the OPTIONAL Helm chart (D-15)", () => {
  const chartRoot = join(repoRoot, "deploy/k8s");
  const chart = readFileSync(join(chartRoot, "Chart.yaml"), "utf8");
  const values = readFileSync(join(chartRoot, "values.yaml"), "utf8");
  const templates: Record<string, string> = {
    api: readFileSync(join(chartRoot, "templates/deployment-api.yaml"), "utf8"),
    worker: readFileSync(join(chartRoot, "templates/deployment-worker.yaml"), "utf8"),
    web: readFileSync(join(chartRoot, "templates/deployment-web.yaml"), "utf8"),
    migrate: readFileSync(join(chartRoot, "templates/job-migrate.yaml"), "utf8"),
    postgres: readFileSync(join(chartRoot, "templates/statefulset-postgres-reference.yaml"), "utf8"),
    redis: readFileSync(join(chartRoot, "templates/deployment-redis.yaml"), "utf8"),
  };

  it("the five planes + the migration hook all ship (the D-15 register)", () => {
    expect(chart).toContain("name: erp-platform");
    expect(chart).toContain("not a mandate");
    for (const key of ["api", "worker", "web", "migrate", "postgres", "redis"]) {
      expect(templates[key], `${key} template must exist`).toBeTruthy();
    }
  });

  it("THE ONE-IMAGE LAW: the worker rides the api image with WORKER_MODE=1", () => {
    expect(templates.worker).toContain("erp-platform.apiImage");
    expect(templates.worker).toContain("WORKER_MODE");
    expect(templates.worker).toContain('value: "1"');
  });

  it("THE MIGRATION GATE: the pre-upgrade hook under erp_migrate — non-zero = abort", () => {
    expect(templates.migrate).toContain("helm.sh/hook");
    expect(templates.migrate).toContain("db:migrate");
    expect(templates.migrate).toContain("erp-migrate-credentials");
  });

  it("the postgres reference is NOT FOR PRODUCTION: disabled by default + the honest label", () => {
    expect(values).toContain("postgresReference:");
    expect(values).toContain("enabled: false");
    expect(templates.postgres).toContain("reference-only");
    expect(templates.postgres).toContain("NOT FOR");
  });

  it("the optional redis is disabled by default (the in-process fallback is the posture)", () => {
    expect(values).toMatch(/redis:\s*\n\s*enabled: false/);
    expect(templates.redis).toContain("if .Values.redis.enabled");
  });
});
