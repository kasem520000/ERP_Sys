import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  ConsentChannelInvalidError,
  ConsentContactNotFoundError,
  ConsentNotFoundError,
  ConsentPurposeInvalidError,
  ConsentEvidenceRequiredError,
} from "../domain/consent-errors";
import * as store from "../infrastructure/consent.store";

/**
 * PHASE-058 (W-141 — T-09, CR-28/G-02, dated 2026-12-09): THE CONSENT
 * SERVICE — the marketing-consent register's own lifecycle (D-12, the
 * master plan's settled reading, binding):
 *
 * - THE GRANT: the idempotent UPSERT on (tenant, contact, purpose,
 *   channel) — the row REPLACES its own record (a fresh granted_at, the
 *   withdrawal cleared); the row is the CURRENT state, the append-only
 *   audit ledger (`consent.granted` / `consent.withdrawn`) is the
 *   history (the GDPR demonstrability law: the evidence source is
 *   REQUIRED at the grant — where and how the consent was obtained).
 *
 * - THE WITHDRAWAL: the frozen evidence — withdrawn_at stamps the row
 *   (never a delete; the grants carry none); the idempotent no-op on an
 *   already-withdrawn row (withdrawing an already-withdrawn consent is
 *   harmless — the row's shape never lies).
 *
 * - THE SUPPRESSION PROBE (D-12 — the 041 hook's own face): a send whose
 *   declared purpose is WITHDRAWN for the resolved contact + channel
 *   suppresses; a granted or ABSENT row NEVER does (the ADDITIVE filter
 *   class of the W-121 channel-declaration law: absent consent rows
 *   never widen an existing behavior — the register's only power over
 *   the existing send behavior is the explicit withdrawal).
 *
 * This service NEVER posts (ledger-free by design — the register gates
 * and records marketing permissions, it never journals; the red line
 * §6.3).
 */

/** The purpose vocabulary's shape (the DB CHECK's service-side face). */
const PURPOSE_SHAPE = /^[a-z][a-z0-9_]{1,63}$/;

export interface GrantInput {
  readonly partnerContactId: string;
  readonly purpose: string;
  readonly channel: "EMAIL" | "WHATSAPP" | "SMS";
  readonly evidenceSource: string;
  readonly notes: string | null;
}

@Injectable()
export class ConsentService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(
    tenantId: string,
    filter?: {
      readonly partnerContactId?: string;
      readonly purpose?: string;
      readonly channel?: store.ConsentRow["channel"];
    },
  ): Promise<readonly store.ConsentRow[]> {
    return withTenant(tenantId, () => store.listConsents(filter));
  }

  /** The contact's own matrix read (the register board's per-contact
   * view — the A7 floor: an unknown/foreign contact refuses typed). */
  async listForContact(
    tenantId: string,
    contactId: string,
  ): Promise<readonly store.ConsentRow[]> {
    return withTenant(tenantId, async () => {
      if (!(await store.contactExists(contactId))) {
        throw new ConsentContactNotFoundError(contactId);
      }
      return store.listConsents({ partnerContactId: contactId });
    });
  }

  /** THE GRANT (the idempotent upsert + the audited evidence). */
  async grant(
    actorId: string | null,
    tenantId: string,
    input: GrantInput,
  ): Promise<store.ConsentRow> {
    if (!PURPOSE_SHAPE.test(input.purpose)) {
      throw new ConsentPurposeInvalidError(input.purpose);
    }
    if (input.channel !== "EMAIL" && input.channel !== "WHATSAPP" && input.channel !== "SMS") {
      throw new ConsentChannelInvalidError(String(input.channel));
    }
    const evidence = input.evidenceSource.trim();
    if (evidence.length < 1 || evidence.length > 500) {
      throw new ConsentEvidenceRequiredError();
    }
    return withTenant(tenantId, async (tx) => {
      if (!(await store.contactExists(input.partnerContactId))) {
        throw new ConsentContactNotFoundError(input.partnerContactId);
      }
      const id = await store.upsertGrant(tx, {
        partnerContactId: input.partnerContactId,
        purpose: input.purpose,
        channel: input.channel,
        evidenceSource: evidence,
        notes: input.notes,
        grantedBy: actorId,
      });
      const row = await store.findConsentById(id);
      if (row === undefined) {
        throw new ConsentNotFoundError(id);
      }
      await this.audit.record({
        action: "consent.granted",
        entityType: "consent_record",
        entityId: id,
        actorId: actorId ?? undefined,
        after: {
          partnerContactId: row.partnerContactId,
          purpose: row.purpose,
          channel: row.channel,
          evidenceSource: evidence,
        },
      });
      return row;
    });
  }

  /**
   * THE WITHDRAWAL (the frozen evidence): withdrawn_at stamps the row —
   * never a delete; idempotent on an already-withdrawn row.
   */
  async withdraw(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.ConsentRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findConsentById(id);
      if (row === undefined) {
        throw new ConsentNotFoundError(id);
      }
      if (row.withdrawnAt === null) {
        await store.markWithdrawn(id, actorId);
        await this.audit.record({
          action: "consent.withdrawn",
          entityType: "consent_record",
          entityId: id,
          actorId: actorId ?? undefined,
          before: { purpose: row.purpose, channel: row.channel, grantedAt: row.grantedAt },
          after: { purpose: row.purpose, channel: row.channel, withdrawn: true },
        });
      }
      const final = await store.findConsentById(id);
      if (final === undefined) {
        throw new ConsentNotFoundError(id);
      }
      return final;
    });
  }

  /**
   * THE SUPPRESSION PROBE (D-12 — the 041 outbox's own hook): does a
   * withdrawn consent row suppress this send? A granted or ABSENT row
   * never does (the ADDITIVE law).
   */
  async suppresses(input: {
    readonly channel: "EMAIL" | "WHATSAPP" | "SMS";
    readonly recipient: string;
    readonly partnerId: string;
    readonly purpose: string;
  }): Promise<boolean> {
    return store.withdrawalSuppresses(input);
  }
}
