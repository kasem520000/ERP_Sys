import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import {
  ANOMALY_RULE_NAME,
  ANOMALY_SOURCE,
  AnomalyService,
} from "../../modules/ai/application/anomaly-service";

/**
 * PHASE-064 (W-260 — T-12) · `anomaly-detection.db.spec` — THE ANOMALY
 * DETECTION over the REAL posting engine + the REAL 058 queue (D-06
 * THE DETERMINISTIC SUBSTRATE; the phase doc §2 item 5 + G-07 +
 * acceptance #6):
 *
 * - (i) THE RUN: the posted history (30 familiar lines on the account
 *   with the same partner) + the anomalous newest line (a brand-new
 *   partner — the partner-axis novelty 1.0) → the run scores the
 *   newest 25 against the baseline, opens ONE case on the account
 *   through the 058 queue's OWN substrate (insertCase) referencing the
 *   find-or-created AI rule (kind DEVIATION, target GL), with the
 *   detail carrying the source + the per-axis scores + the lines.
 * - (ii) THE DEDUPE LAW: a second run (the same ACTIVE-state case for
 *   the rule + subject) opens NOTHING (skipped, counted); the rule is
 *   never re-created.
 * - (iii) THE D-06 PROOF: no ai_interactions row, no ai_cost_ledgers
 *   row (the deterministic scoring is not a model call); ADVISORY ONLY
 *   — the run never wrote a journal line of its own (the anomaly line
 *   was the FIXTURE's own posting; the run only read).
 */
const TENANT_AN = "640b0000-0000-4000-8000-000000000001";
const AN_ACTOR = "640b0000-0000-4000-8000-000000000064";
const AN_CUST_A = "640b0000-0000-4000-8000-0000000000c1";
const AN_CUST_NEW = "640b0000-0000-4000-8000-0000000000c2";

const audit = new AuditService(new DrizzleAuditStore());
const guardedPosting = new PostingService(
  audit,
  new PartnerSubledgerService(),
  new PostingBudgetGuard(audit),
);
const anomaly = new AnomalyService(audit);

let suClient: Awaited<ReturnType<typeof superuserClient>>;
let arControlId = "";
let revenueGlId = "";

beforeAll(async () => {
  ensureTestDb();
  suClient = await superuserClient();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Anomaly (test)', 'كشف الشذوذ (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_AN],
  );
  await suClient.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'an-actor@testerp.local', 'AI Anomaly Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [AN_ACTOR],
  );

  await withTenant(TENANT_AN, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const revenue = await findAccountByCode("4100");
    if (ar === undefined || revenue === undefined) {
      throw new Error("AN fixture purposes/accounts missing");
    }
    arControlId = ar.accountId;
    revenueGlId = revenue.id;

    await insertBranch({
      code: "AN-HQ",
      name: "AN Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });

    await suClient.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
         ($1, $2, 'CUSTOMER', 'AN-CUST-A', 'AN Customer A', 'عميل أ', 'ACTIVE'),
         ($3, $2, 'CUSTOMER', 'AN-CUST-NEW', 'AN Customer New', 'عميل جديد', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [AN_CUST_A, TENANT_AN, AN_CUST_NEW],
    );

    // The fiscal year + the periods (the postings' own floor).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(AN_ACTOR, {
      name: "AN-FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    // THE HISTORY: 30 familiar posted lines (the account + the same
    // partner, the same amount) — the baseline.
    for (let index = 0; index < 30; index += 1) {
      await guardedPosting.post({
        source: { docType: "an_history", docId: generateUuidV7(), operation: "post" },
        entryDate: "2026-03-02",
        description: { en: `AN history ${index}`, ar: "سجل" },
        currency: "SAR",
        lines: [
          { accountId: arControlId, direction: "DEBIT", amount: "100.0000", partnerId: AN_CUST_A },
          { accountId: revenueGlId, direction: "CREDIT", amount: "100.0000" },
        ],
      });
    }
    // THE ANOMALY: the newest line with the brand-new partner (the
    // partner-axis novelty — the account's 30-line history never saw
    // this partner) — still a REGULAR posting the run only READS.
    await guardedPosting.post({
      source: { docType: "an_anomaly", docId: generateUuidV7(), operation: "post" },
      entryDate: "2026-03-09",
      description: { en: "AN anomaly line", ar: "بند شاذ" },
      currency: "SAR",
      lines: [
        { accountId: arControlId, direction: "DEBIT", amount: "100.0000", partnerId: AN_CUST_NEW },
        { accountId: revenueGlId, direction: "CREDIT", amount: "100.0000" },
      ],
    });
  });
}, 240_000);

describe("PHASE-064 W-260 — the anomaly detection over the REAL engine + the REAL queue", () => {
  it("(i) THE RUN: the novelty hit opens ONE case on the account through the 058 substrate with the find-or-created rule", async () => {
    const result = await withTenant(TENANT_AN, () => anomaly.run({ actorId: AN_ACTOR }));
    // The evaluated window: the newest 25 lines (the anomaly + 24
    // familiar); the baseline: the older 5 familiar lines... the
    // history read is newest-first: [anomaly, hist-29…hist-1] — the
    // evaluate = the first 25 (the anomaly + 24 history), the baseline
    // = the remaining 6 — the partner axis needs the account's ≥ 5
    // baseline lines to fire (6 ✓).
    expect(result.anomalies).toBe(1);
    expect(result.casesOpened).toBe(1);
    expect(result.anomaliesByAccount).toHaveLength(1);
    expect(result.anomaliesByAccount[0]?.accountId).toBe(arControlId);

    const su = await superuserClient();
    // The rule (find-or-created, kind DEVIATION).
    const rules = await su.query<{ id: string; name: string; kind: string }>(
      `SELECT id, name, kind FROM fraud_rules WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(rules.rows).toHaveLength(1);
    expect(rules.rows[0]?.name).toBe(ANOMALY_RULE_NAME);
    expect(rules.rows[0]?.kind).toBe("DEVIATION");
    // The case (the 058 queue's own substrate).
    const cases = await su.query<{
      case_no: string;
      rule_id: string;
      subject_type: string;
      subject_ref: string;
      status: string;
      detail: { source: string; lines: { partnerId: string | null }[] };
    }>(
      `SELECT * FROM fraud_cases WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(cases.rows).toHaveLength(1);
    const row = cases.rows[0]!;
    expect(row.rule_id).toBe(rules.rows[0]?.id);
    expect(row.subject_type).toBe("ACCOUNT");
    expect(row.subject_ref).toBe(arControlId);
    expect(row.status).toBe("OPEN");
    expect(row.detail.source).toBe(ANOMALY_SOURCE);
    expect(row.detail.lines).toHaveLength(1);
    expect(row.detail.lines[0]?.partnerId).toBe(AN_CUST_NEW);
    await su.end();
  });

  it("(ii) THE DEDUPE LAW: a second run opens NOTHING (the ACTIVE-state case for the rule + subject never duplicates); the rule never re-created", async () => {
    const result = await withTenant(TENANT_AN, () => anomaly.run({ actorId: AN_ACTOR }));
    expect(result.anomalies).toBe(1);
    expect(result.casesOpened).toBe(0);
    expect(result.skippedOpen).toBe(1);

    const su = await superuserClient();
    const cases = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM fraud_cases WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(cases.rows[0]?.n).toBe("1");
    const rules = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM fraud_rules WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(rules.rows[0]?.n).toBe("1");
    await su.end();
  });

  it("(iii) THE D-06 PROOF + THE ADVISORY LAW: no interactions/costs rows; the run never wrote a journal line of its own", async () => {
    const su = await superuserClient();
    const interactions = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(interactions.rows[0]?.n).toBe("0");
    const costs = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(costs.rows[0]?.n).toBe("0");
    // ADVISORY: the run only READ — the fixture's own postings are the
    // whole journal (31 lines × 2 = 62; the run added none).
    const lines = await su.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM journal_lines WHERE tenant_id = $1`,
      [TENANT_AN],
    );
    expect(lines.rows[0]?.n).toBe("62");
    await su.end();
  });
});
