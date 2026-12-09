import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { createHash } from "node:crypto";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SignatureService } from "../../modules/governance/application/signature-service";
import { V31RegistersService } from "../../modules/governance/application/v31-registers-service";
import { runObligationAlertSweep } from "../../modules/governance/infrastructure/obligation-alert.job";
import {
  AuthorityOutsideMatrixError,
  ObligationDueRuleInvalidError,
  ObligationFamilyInvalidError,
  ObligationPenaltyInvalidError,
  ObligationStatusTransitionError,
  ResolutionDatesInvalidError,
  ResolutionStatusTransitionError,
} from "../../modules/governance/domain/v31-errors";
import {
  AuthorityRuleNotFoundError,
  ObligationNotFoundError,
  ResolutionNotFoundError,
} from "../../modules/governance/domain/v31-errors";

/**
 * PHASE-058 (W-146 — T-13b, dated 2026-12-09) · `v31-registers.db.spec`
 * — THE V3.1 REGISTERS (D-18 — the CR-46 consolidated registers) over
 * real PG16 (the chain 191 from zero by the suite's own boot — the
 * 0191 governance notification-category widening rides this wave):
 *
 * - THE SIGNING-AUTHORITY MATRIX (L1-13): the create floors + THE
 *   EVALUATION ("who may sign what up to how much" — PASS within the
 *   ceiling · REJECTED over · REJECTED on a covered type without a rule
 *   · NOT_APPLICABLE on an uncovered type) + THE TIME-BOXED DELEGATION
 *   (the delegatee resolves through an ACTIVE delegation; an EXPIRED
 *   delegation never matches — the auto-expiring law).
 * - THE E-SIGNATURE BINDING (the acceptance #8 law): the matrix-covered
 *   document type + the signer's role → PASS recorded with the rule;
 *   the role outside the matrix → the typed AUTHORITY_OUTSIDE_MATRIX
 *   rejection at signature time; the uncovered type → NOT_APPLICABLE.
 * - THE BOARD RESOLUTIONS (L1-17): the register + THE APPEND-ONLY
 *   AMENDMENT act + the ladder DRAFT → ADOPTED → RESIDED.
 * - THE CONTRACT OBLIGATIONS (L1-19): the due/recurrence closed shape +
 *   the penalty pair + the ladder + THE RENEWAL ALERT SWEEP (the
 *   'governance' notification category the 0191 widening added; the
 *   once-per-event dedupe + last_alert_at).
 * - The tenant isolation (RLS + the A7 detail).
 */

const audit = new AuditService(new DrizzleAuditStore());
const registers = new V31RegistersService(audit);
const signatures = new SignatureService(audit);

let su: Client;
let tenantId: string;
let actorId: string;
let signerUserId: string;
let membershipId: string;

const HASH = createHash("sha256").update("the v3.1 fixture document").digest("hex");

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'V31 Registers Tenant', 'مستأجر سجلات الإصدار الثالث', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  const run = Date.now().toString(36);
  const actor = await su.query<{ id: string }>(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'V31 Actor', 'x-v31-fixture-not-a-real-hash', 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), `v31-actor-${run}@fixture.test`],
  );
  actorId = actor.rows[0]!.id;
  const signer = await su.query<{ id: string }>(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'V31 Signer', 'x-v31-fixture-not-a-real-hash', 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), `v31-signer-${run}@fixture.test`],
  );
  signerUserId = signer.rows[0]!.id;
  // The tenant's own roles: the signer's contract_signer + the
  // procurement_officer (the delegation's delegator).
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'contract_signer', 'Contract Signer', 'موقّع العقود', false),
            ($3, $2, 'procurement_officer', 'Procurement Officer', 'مسؤول المشتريات', false)`,
    [generateUuidV7(), tenantId, generateUuidV7()],
  );
  const membership = await su.query<{ id: string }>(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id, status)
     VALUES ($1, $2, $3,
       (SELECT id FROM roles WHERE tenant_id = $2 AND key = 'contract_signer' LIMIT 1),
       'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), tenantId, signerUserId],
  );
  membershipId = membership.rows[0]!.id;
  // The entitlement (the alert sweep's own gate).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ($1, $2, 'governance.suite', 'MANUAL')`,
    [generateUuidV7(), tenantId],
  );
});

afterAll(async () => {
  await su.end();
});

describe("THE SIGNING-AUTHORITY MATRIX (L1-13 — who may sign what up to how much)", () => {
  it("the create floors + THE EVALUATION (PASS within · REJECTED over · REJECTED uncovered-role · NOT_APPLICABLE uncovered-type)", async () => {
    // The create floors: the window, the delegation's future expiry.
    const rule = await registers.createAuthorityRule(actorId, tenantId, {
      roleKey: "contract_signer",
      documentType: "service_contract",
      amountCeiling: "500000.0000",
      currency: "SAR",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: null,
      delegation: null,
      sourcePolicyRef: "BR-034/service-contracts",
      notes: "the consolidated matrix generalizing the per-doc-type policies",
    });
    expect(rule.ruleNo).toMatch(/^SA-\d{4}-\d{6}$/);
    // THE EVALUATION: PASS within the ceiling.
    const within = await registers.resolveAuthority(
      tenantId,
      "contract_signer",
      "service_contract",
      "499999.9999",
    );
    expect(within.outcome).toBe("PASS");
    expect(within.ruleNo).toBe(rule.ruleNo);
    // REJECTED over the ceiling.
    const over = await registers.resolveAuthority(
      tenantId,
      "contract_signer",
      "service_contract",
      "500000.0001",
    );
    expect(over.outcome).toBe("REJECTED");
    // REJECTED on a COVERED type without a rule for the role (another
    // role on the same covered type would pass; this role has none).
    const outside = await registers.resolveAuthority(
      tenantId,
      "procurement_officer",
      "service_contract",
      null,
    );
    expect(outside.outcome).toBe("REJECTED");
    // NOT_APPLICABLE on an UNCOVERED type (the matrix governs where it
    // exists, never a blanket block).
    const uncovered = await registers.resolveAuthority(
      tenantId,
      "contract_signer",
      "some_uncovered_doc",
      null,
    );
    expect(uncovered.outcome).toBe("NOT_APPLICABLE");
  });

  it("THE TIME-BOXED DELEGATION: the delegatee resolves through an ACTIVE delegation; an EXPIRED delegation never matches", async () => {
    // The delegator's rule covers the procurement type.
    const delegatorRule = await registers.createAuthorityRule(actorId, tenantId, {
      roleKey: "procurement_officer",
      documentType: "purchase_order",
      amountCeiling: "250000.0000",
      currency: "SAR",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: null,
      delegation: {
        delegatorRole: "procurement_officer",
        delegateeRole: "contract_signer",
        scope: "purchase_order",
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
      sourcePolicyRef: null,
      notes: null,
    });
    expect(delegatorRule.delegation).not.toBeNull();
    // The delegatee (contract_signer) resolves through the ACTIVE
    // delegation — within the delegator's ceiling.
    const through = await registers.resolveAuthority(
      tenantId,
      "contract_signer",
      "purchase_order",
      "100000.0000",
    );
    expect(through.outcome).toBe("PASS");
    expect(through.throughDelegation).toBe(true);
    // Over the delegator's ceiling → REJECTED.
    const overDelegated = await registers.resolveAuthority(
      tenantId,
      "contract_signer",
      "purchase_order",
      "300000.0000",
    );
    expect(overDelegated.outcome).toBe("REJECTED");
    // THE AUTO-EXPIRING LAW: backdate the delegation (the superuser
    // data-repair path) — the expired delegation NEVER matches.
    await su.query(
      `UPDATE signing_authority_rules
       SET delegation = jsonb_set(delegation, '{expiresAt}', $2::jsonb)
       WHERE id = $1`,
      [delegatorRule.id, JSON.stringify(new Date(Date.now() - 86_400_000).toISOString())],
    );
    const expired = await registers.resolveAuthority(
      tenantId,
      "contract_signer",
      "purchase_order",
      "100000.0000",
    );
    expect(expired.outcome).toBe("REJECTED");
  });
});

describe("THE E-SIGNATURE BINDING (the acceptance #8 law — the matrix at signature time)", () => {
  it("the covered type + the signer's role → PASS recorded; the role outside the matrix → the typed rejection; the uncovered type → NOT_APPLICABLE", async () => {
    const evidence = {
      ip: "192.168.1.10",
      userAgent: "v31-fixture-agent/1.0",
      currentHash: HASH,
      note: null,
    };
    // The COVERED type with the signer's rule → PASS + the rule no
    // recorded on the request.
    const covered = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the service contract",
      documentHash: HASH,
      signerType: "USER",
      signerUserId,
      signerPartnerContactId: null,
      expiresAt: null,
      notes: null,
    });
    // NOTE: the signature axis maps DOCUMENT → 'document' (the
    // lowercase key); the matrix covers 'service_contract' — a DIFFERENT
    // key — so this first probe records NOT_APPLICABLE (the honest
    // reading: the matrix governs where it exists).
    const signedUncovered = await signatures.sign(tenantId, covered.id, evidence);
    expect(signedUncovered.authorityOutcome).toBe("NOT_APPLICABLE");
    // The COVERED axis probe: a rule for the signer's role ON the
    // 'document' key → PASS with the rule recorded.
    await registers.createAuthorityRule(actorId, tenantId, {
      roleKey: "contract_signer",
      documentType: "document",
      amountCeiling: null,
      currency: "SAR",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: null,
      delegation: null,
      sourcePolicyRef: null,
      notes: "the signature-axis rule",
    });
    const passRequest = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the second contract",
      documentHash: HASH,
      signerType: "USER",
      signerUserId,
      signerPartnerContactId: null,
      expiresAt: null,
      notes: null,
    });
    const signedPass = await signatures.sign(tenantId, passRequest.id, evidence);
    expect(signedPass.authorityOutcome).toBe("PASS");
    expect(signedPass.authorityRuleNo).toMatch(/^SA-\d{4}-\d{6}$/);
    // THE TYPED REJECTION: a role OUTSIDE the matrix on the covered
    // 'document' axis. The signer holds contract_signer — suspend the
    // pass rule's coverage for a moment? NO — the honest probe: move the
    // signer to procurement_officer (the sod-assignment seam), sign a
    // fresh request → REJECTED typed.
    await su.query(
      `UPDATE memberships SET role_id =
         (SELECT id FROM roles WHERE tenant_id = $1 AND key = 'procurement_officer' LIMIT 1)
       WHERE id = $2`,
      [tenantId, membershipId],
    );
    const outsideRequest = await signatures.create(actorId, tenantId, {
      docType: "DOCUMENT",
      docRef: generateUuidV7(),
      docLabel: "the outside-matrix probe",
      documentHash: HASH,
      signerType: "USER",
      signerUserId,
      signerPartnerContactId: null,
      expiresAt: null,
      notes: null,
    });
    await expect(signatures.sign(tenantId, outsideRequest.id, evidence)).rejects.toBeInstanceOf(
      AuthorityOutsideMatrixError,
    );
    // The refusal rendered AFTER the SIGNED hop committed (the ladder's
    // terminal floor proves the hop landed; the authority record stays
    // unstamped for the refused signer).
    const afterRefusal = await signatures.get(tenantId, outsideRequest.id);
    expect(afterRefusal.status).toBe("SIGNED");
    expect(afterRefusal.authorityOutcome).toBeNull();
    // Restore the signer's role for the later arms.
    await su.query(
      `UPDATE memberships SET role_id =
         (SELECT id FROM roles WHERE tenant_id = $1 AND key = 'contract_signer' LIMIT 1)
       WHERE id = $2`,
      [tenantId, membershipId],
    );
  });
});

describe("THE BOARD RESOLUTIONS (L1-17 — the append-only amendments)", () => {
  it("the register create + THE APPEND-ONLY AMENDMENT act + the ladder DRAFT → ADOPTED → RESIDED", async () => {
    const resolution = await registers.createResolution(actorId, tenantId, {
      meetingDate: "2027-03-15",
      title: "The dividend distribution resolution",
      titleAr: "قرار توزيع الأرباح",
      resolutionText: "The general assembly resolves to distribute SAR 2,000,000 in dividends.",
      resolutionTextAr: "تقر الجمعية العامة توزيع ٢٠٠٠٠٠٠ ريال أرباحاً.",
      effectiveDate: "2027-04-01",
      notes: null,
    });
    expect(resolution.resolutionNo).toMatch(/^BRV-\d{4}-\d{6}$/);
    expect(resolution.status).toBe("DRAFT");
    // THE APPEND-ONLY AMENDMENT: the first entry lands.
    const amended = await registers.amendResolution(
      actorId,
      tenantId,
      resolution.id,
      "the distribution ratio corrected to 60/40",
    );
    expect(amended.amendments.length).toBe(1);
    expect(amended.amendments[0]!.text).toContain("60/40");
    // A second amendment ADDS — never rewrites.
    const twice = await registers.amendResolution(
      actorId,
      tenantId,
      resolution.id,
      "the record date moved to April 10",
    );
    expect(twice.amendments.length).toBe(2);
    // THE LADDER: DRAFT → ADOPTED → RESIDED; the illegal moves refuse.
    const adopted = await registers.transitionResolution(
      actorId,
      tenantId,
      resolution.id,
      "ADOPTED",
    );
    expect(adopted.status).toBe("ADOPTED");
    await expect(
      registers.transitionResolution(actorId, tenantId, resolution.id, "ADOPTED"),
    ).rejects.toBeInstanceOf(ResolutionStatusTransitionError);
    const resided = await registers.transitionResolution(
      actorId,
      tenantId,
      resolution.id,
      "RESIDED",
    );
    expect(resided.status).toBe("RESIDED");
    // The dates floor (effective before meeting refuses).
    await expect(
      registers.createResolution(actorId, tenantId, {
        meetingDate: "2027-03-15",
        title: "bad dates",
        titleAr: null,
        resolutionText: "the text",
        resolutionTextAr: null,
        effectiveDate: "2027-03-14",
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ResolutionDatesInvalidError);
  });
});

describe("THE CONTRACT OBLIGATIONS (L1-19 — the due/recurrence + the renewal alerts)", () => {
  it("the closed shapes + the penalty pair + the ladder + THE RENEWAL ALERT SWEEP", async () => {
    // The floors: the family, the due rule, the penalty pair.
    await expect(
      registers.createObligation(actorId, tenantId, {
        contractFamily: "EMPLOYMENT",
        contractRef: generateUuidV7(),
        counterpartyRef: generateUuidV7(),
        duty: "bad family",
        dutyAr: null,
        dueRule: { kind: "ONE_OFF", due: "2027-06-30" },
        penaltyExposure: null,
        penaltyCurrency: null,
        evidenceRef: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ObligationFamilyInvalidError);
    await expect(
      registers.createObligation(actorId, tenantId, {
        contractFamily: "SERVICE",
        contractRef: generateUuidV7(),
        counterpartyRef: generateUuidV7(),
        duty: "bad due rule",
        dutyAr: null,
        dueRule: { kind: "WHENEVER" },
        penaltyExposure: null,
        penaltyCurrency: null,
        evidenceRef: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ObligationDueRuleInvalidError);
    await expect(
      registers.createObligation(actorId, tenantId, {
        contractFamily: "SERVICE",
        contractRef: generateUuidV7(),
        counterpartyRef: generateUuidV7(),
        duty: "bad penalty pair",
        dutyAr: null,
        dueRule: { kind: "ONE_OFF", due: "2027-06-30" },
        penaltyExposure: "1000.0000",
        penaltyCurrency: null,
        evidenceRef: null,
        notes: null,
      }),
    ).rejects.toBeInstanceOf(ObligationPenaltyInvalidError);
    // The legal obligation: RECURRING with the next due axis computed.
    const obligation = await registers.createObligation(actorId, tenantId, {
      contractFamily: "SERVICE",
      contractRef: generateUuidV7(),
      counterpartyRef: generateUuidV7(),
      duty: "The quarterly SLA review",
      dutyAr: "مراجعة اتفاقية مستوى الخدمة الربعية",
      dueRule: { kind: "RECURRING", everyDays: 90, next: "2027-01-15" },
      penaltyExposure: "50000.0000",
      penaltyCurrency: "SAR",
      evidenceRef: "SLA-2027-§4.2",
      notes: null,
    });
    expect(obligation.obligationNo).toMatch(/^CO-\d{4}-\d{6}$/);
    expect(obligation.nextDueAt).toBe("2027-01-15");
    // THE LADDER: ACTIVE → FULFILLED; the illegal moves refuse.
    const fulfilled = await registers.transitionObligation(
      actorId,
      tenantId,
      obligation.id,
      "FULFILLED",
    );
    expect(fulfilled.status).toBe("FULFILLED");
    await expect(
      registers.transitionObligation(actorId, tenantId, obligation.id, "ACTIVE"),
    ).rejects.toBeInstanceOf(ObligationStatusTransitionError);
    // THE RENEWAL ALERT SWEEP: an ACTIVE obligation due within 30 days
    // records ONE 'governance' notification (the 0191 category) + the
    // last_alert_at stamp; the re-run NEVER duplicates (the dedupe).
    const dueSoon = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const nearObligation = await registers.createObligation(actorId, tenantId, {
      contractFamily: "PURCHASING",
      contractRef: generateUuidV7(),
      counterpartyRef: generateUuidV7(),
      duty: "The supplier-contract renewal",
      dutyAr: "تجديد عقد المورد",
      dueRule: { kind: "ONE_OFF", due: dueSoon },
      penaltyExposure: null,
      penaltyCurrency: null,
      evidenceRef: null,
      notes: null,
    });
    await runObligationAlertSweep();
    const alerts = await su.query(
      `SELECT count(*)::int AS n FROM notifications
       WHERE tenant_id = $1 AND category = 'governance'`,
      [tenantId],
    );
    expect(alerts.rows[0]!.n).toBe(1);
    const stamp = await su.query<{ last_alert_at: string | null }>(
      `SELECT last_alert_at FROM contract_obligations WHERE id = $1`,
      [nearObligation.id],
    );
    expect(stamp.rows[0]!.last_alert_at).not.toBeNull();
    // The re-run never duplicates (the once-per-event dedupe key).
    await runObligationAlertSweep();
    const alertsAfter = await su.query(
      `SELECT count(*)::int AS n FROM notifications
       WHERE tenant_id = $1 AND category = 'governance'`,
      [tenantId],
    );
    expect(alertsAfter.rows[0]!.n).toBe(1);
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the registers' rows; the foreign details render the A7 not-founds", async () => {
    const authority = await registers.listAuthorityRules(tenantId);
    expect(authority.length).toBeGreaterThan(0);
    const inB = await registers.listAuthorityRules(TENANT_B);
    const ownIds = new Set(authority.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(
      registers.resolveAuthority(TENANT_B, "contract_signer", "document", null),
    ).resolves.toMatchObject({ outcome: "NOT_APPLICABLE" });
    const resolutions = await registers.listResolutions(tenantId);
    await expect(
      registers.transitionResolution(actorId, TENANT_B, resolutions[0]!.id, "RESIDED"),
    ).rejects.toBeInstanceOf(ResolutionNotFoundError);
    const obligations = await registers.listObligations(tenantId);
    await expect(
      registers.transitionObligation(actorId, TENANT_B, obligations[0]!.id, "FULFILLED"),
    ).rejects.toBeInstanceOf(ObligationNotFoundError);
    const authorityRule = authority[0]!;
    await expect(
      registers.setDelegation(actorId, TENANT_B, authorityRule.id, {
        delegatorRole: "procurement_officer",
        delegateeRole: "contract_signer",
        scope: "*",
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(AuthorityRuleNotFoundError);
  });
});
