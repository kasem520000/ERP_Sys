import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import type { TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { publishRealtimeEvent } from "../../../infra/realtime/notify";
import type { EmailService } from "./email-service";

/**
 * PHASE-014 in-app notifications center (PHASE-014 §2.8 — the
 * billing-critical subset), generalized at PHASE-015 T10
 * (FEATURE_CATALOG `platform.notifications` — the in-app leg beyond
 * billing): in-app inbox rows + per-user channel preferences. The
 * PHASE-015 categories: `stock` (reorder alerts — the BR-019 scan's
 * in-app leg) and `templates` (industry template upgrade offers — the
 * configuration module's drift job; offers are recorded, never
 * auto-applied). Everything else is unchanged: dedupe, prefs, RLS.
 *
 * Rows are tenant-scoped (RLS); a user's inbox shows rows targeted at them
 * (user_id) plus tenant broadcast rows (user_id IS NULL). Preferences
 * suppress: in-app off → the row is not created for that user; email off →
 * the email is not sent. Prefs never fabricate events.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("inbox access requires an ambient tenant scope");
  }
  return context.tx;
}

/**
 * Notification categories: the PHASE-014 billing-critical set, the
 * PHASE-015 generalization (stock reorder alerts; industry template
 * upgrade offers), the PHASE-019 crm set (task reminders — the 05:30
 * sweep's in-app leg), the PHASE-023 einvoicing set (submission
 * failures/rejections + certificate expiry + reject spikes), and the
 * PHASE-027 notes/installments set (dishonor surfacing, DEFAULTED dunning).
 */
export type NotificationCategory =
  | "limits"
  | "subscription"
  | "reconciliation"
  | "invoice_overdue"
  | "stock"
  | "templates"
  | "crm"
  | "einvoicing"
  // PHASE-027 (0038 category widening): dishonor surfacing (BR-046) and
  // installment dunning/DEFAULTED (BR-049 family).
  | "notes"
  | "installments"
  // PHASE-028 (0039 category widening): the advisory overspend warnings
  // (BR-051 — notification + banner at/over budget) and the
  // at/over-threshold sweep surface.
  | "budgeting"
  // PHASE-038 (0051 category widening): the 3-bid advisory warning
  // (BR-062 — one inbox notification when the award proceeds below the
  // configured quote floor in ADVISORY mode).
  | "purchasing"
  // PHASE-039 (0056 category widening): the collections surface (the RMA
  // completion notices) and the warranty expiry ladder (30/7/0-day).
  | "collections"
  | "warranties"
  // PHASE-047 (W-3, 0099 category widening): the talent alerts' family —
  // the hr-expiry-sweep's four probes (document-expiry,
  // certification-expiry, probation-end, review-due), the BR-091-deduped
  // inbox notifications (D-06).
  | "hr"
  // PHASE-049 (W-19, 0111 category widening): the asset-expiry sweep's
  // family — the four classes (warranty/insurance/license/inspection —
  // D-10; the inspection class is the R-10 fleet-light fourth), the
  // per-asset-per-class-per-threshold deduped inbox notifications.
  | "assets"
  // PHASE-050 (W-26 — T-08, 0118 category widening): the QMS family — the
  // `quality-calibration-due` sweep's deduped inbox notifications (D-08's
  // own dedupe axes: instrument+window+due-date). The DB domain floor
  // widened by migration 0118 (the 18-member union, the shared-scope
  // union law); this type is the writer's actual vocabulary.
  | "quality"
  // PHASE-051 (W-34 — T-06, 0123 category widening): the trade family —
  // the `trade-expiry-sweep`'s deduped inbox notifications (D-09's own
  // dedupe axes: LC+window+expiry-day, both the expiry and the
  // discrepancy alert families). The DB domain floor widened by
  // migration 0123 (the 19-member union, the shared-scope union law,
  // ordered WITH this wave's writer — the 0118 same-increment law).
  | "trade"
  // PHASE-052 (W-44 — T-03, 0131 category widening — the declared
  // additive slot ordered WITH THE WRITER, the 0118/0123 same-increment
  // law): the workflow family — the engine's step-assignment inbox
  // records (the chain's current-step assignee notifications, D-10's
  // own notification surface: the approval request lands in the
  // assignee's inbox with the document's number and amount; the
  // escalation reminders join at W-45). The DB domain floor widened by
  // migration 0131 (the 20-member union, the shared-scope union law).
  | "workflow"
  // PHASE-053 (W-60 — T-10, 0143 category widening — the declared
  // additive slot ordered WITH THE WRITER, the 0118/0123/0131
  // same-increment law): the treasury family — the guarantees expiry
  // sweep's deduped inbox notifications (D-12/D-20's own notification
  // surface: the 30/14/7/1 ladder over the ACTIVE guarantees). The DB
  // domain floor widened by migration 0143 (the 21-member union, the
  // shared-scope union law).
  | "treasury"
  // PHASE-054 (W-71 — T-07, 0155 category widening — the declared
  // additive slot ordered WITH THE WRITER, the 0118/0123/0131/0143
  // same-increment law): the tax family — the calendar reminder ladder
  // sweep's deduped inbox notifications (D-09/D-17's own dedupe axes:
  // obligation + window + due-date, the 30/7/1 ladder over the PENDING
  // obligations within the definition's reminder lead). The DB domain
  // floor widened by migration 0155 (the 22-member union, the
  // shared-scope union law).
  | "tax"
  // PHASE-057 (W-117 — T-02, 0177 category widening — the same declared
  // additive slot ordered with the substrate, the same-increment law):
  // the analytics family — the report alerts' threshold-breach inbox
  // records (the acceptance #3 law: a breach creates an alert inbox
  // entry; the dedupe window prevents repeat spam). The DB domain floor
  // widened by migration 0177 (the 23-member union, both domains).
  | "analytics"
  // PHASE-058 (W-146 — T-13b, 0191 category widening — the declared
  // additive slot ordered WITH THE WRITER, the 0118/0123/0131/0143/
  // 0155/0177 same-increment law): the governance family — the
  // contract-obligation renewal/expiry alerts' deduped inbox records
  // (CR-46 L1-19's own notification surface: the once-per-event dedupe
  // axes obligation + next-due-date, the 30-day window over the ACTIVE
  // obligations). The DB domain floor widened by migration 0191 (the
  // 26-member union, both domains).
  | "governance"
  // PHASE-059 (W-156 — T-04, 0196 category widening — the declared
  // additive slot ordered WITH THE WRITER, the 0118/0123/0131/0143/
  // 0155/0177/0191 same-increment law): the platform family — the
  // auto-DR verification drill's drift/failure alerts (D-04's own
  // notification surface: the scheduled drill's recorded drift verdict
  // lands in the SOURCE tenant's notification center, category
  // 'platform', severity critical on drift / warning on a failed
  // drill; the once-per-event dedupe key rides the drill's own jobNo).
  // The later 059 writers — the quota warnings (W-157), the sandbox
  // expiry notices (W-161), the incident publications (W-162) — ride
  // the same member (D-23). The DB domain floor widened by migration
  // 0196 (the union 24 → 25, both domains).
  | "platform"
  // PHASE-062 (W-209 — T-01, 0226 category widening — the declared
  // additive slot ordered with the substrate, the 0118/0123/0131/
  // 0143/0155/0177/0191/0196 same-increment law): the ux family — the
  // realtime/mention/bulk/digest notification plane (D-11's own
  // notification surface: the @mention deliveries, the long-operation
  // progress notices, the attention-today digest — the writer lands
  // with the W-220 realtime wave). The DB domain floor widened by
  // migration 0226 (the union 25 → 26, both domains).
  | "ux"
  // PHASE-065 (W-276 — T-09, D-16, 0245 category widening — the declared
  // additive slot ordered WITH THE WRITER, the 0118/0123/0131/0143/
  // 0155/0177/0191/0196/0226 same-increment law): the growth family —
  // the announcement campaigns' in-app inbox rows (the campaign
  // delivery's in-app leg rides THIS substrate under the category
  // 'growth'; the per-user channel preferences ride the same member —
  // an owner who turns the category off suppresses the campaign leg
  // honestly, the substrate's own prefs law). The DB domain floor
  // widened by migration 0245 (the union 26 → 27, both domains).
  | "growth";

export type NotificationSeverity = "info" | "warning" | "critical";

export interface BilingualText {
  readonly ar: string;
  readonly en: string;
}

export interface RecordNotificationInput {
  readonly category: NotificationCategory;
  readonly severity: NotificationSeverity;
  readonly title: BilingualText;
  readonly body: BilingualText;
  readonly actionLabel?: BilingualText;
  readonly actionUrl?: string;
  /** Once-per-event discipline (uq_notifications_dedupe). */
  readonly dedupeKey?: string;
  readonly userId?: string | null;
}

export interface InboxRow {
  id: string;
  tenantId: string;
  userId: string | null;
  category: string;
  severity: string;
  title: BilingualText;
  body: BilingualText;
  actionLabel: BilingualText | null;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

const INBOX_COLUMNS = sql`id, tenant_id AS "tenantId", user_id AS "userId", category, severity,
  title::jsonb AS "title", body::jsonb AS "body", action_label::jsonb AS "actionLabel",
  action_url AS "actionUrl", read_at AS "readAt", created_at AS "createdAt"`;

export class InboxService {
  /**
   * Insert one inbox row (dedupe-aware). Returns { inserted: false } when
   * the dedupe key already fired — callers treat that as success.
   */
  async record(input: RecordNotificationInput): Promise<{ inserted: boolean; row?: InboxRow }> {
    const tx = tenantTx();
    if (input.dedupeKey !== undefined) {
      const existing = await tx.execute(sql`
        SELECT ${INBOX_COLUMNS} FROM notifications
        WHERE dedupe_key = ${input.dedupeKey} LIMIT 1
      `);
      const prior = (existing.rows as unknown as InboxRow[])[0];
      if (prior !== undefined) {
        return { inserted: false, row: prior };
      }
    }
    const rows = await tx.execute(sql`
      INSERT INTO notifications (
        id, tenant_id, user_id, category, severity, title, body,
        action_label, action_url, dedupe_key
      ) VALUES (
        ${generateUuidV7()}, erp.current_tenant_id(), ${input.userId ?? null},
        ${input.category}, ${input.severity},
        ${JSON.stringify(input.title)}::jsonb, ${JSON.stringify(input.body)}::jsonb,
        ${input.actionLabel === undefined ? null : JSON.stringify(input.actionLabel)}::jsonb,
        ${input.actionUrl ?? null}, ${input.dedupeKey ?? null}
      )
      ON CONFLICT (tenant_id, dedupe_key) DO NOTHING
      RETURNING ${INBOX_COLUMNS}
    `);
    const row = (rows.rows as unknown as InboxRow[])[0];
    if (row !== undefined) {
      // PHASE-062 (W-220 — T-12, D-11): the REALTIME PUBLISH — inside
      // the row's own UoW, so the NOTIFY fires exactly at COMMIT (an
      // event and its row land atomically; a rolled-back UoW never
      // emits — the phantom-push class is impossible by construction).
      // The LISTEN bridge (API process) fans the event out to the
      // tenant room / the aimed user's sockets; a worker-side record
      // reaches the same sockets through the same channel. Delivery is
      // the enhancement, never the critical path: a publish failure
      // (the oversized-envelope class — guarded inside, never thrown)
      // leaves the row landed and the bell's poll catches it.
      await publishRealtimeEvent(tx, {
        kind: "notification",
        tenantId: row.tenantId,
        userId: row.userId,
        row: {
          id: row.id,
          category: row.category,
          severity: row.severity,
          title: row.title,
          body: row.body,
          actionUrl: row.actionUrl,
          dedupeKey: input.dedupeKey ?? null,
          createdAt: row.createdAt,
        },
      }).catch(() => undefined);
    }
    return row === undefined ? { inserted: false } : { inserted: true, row };
  }

  /** The tenant owner's user id + email + locale (first owner membership). */
  async ownerTarget(): Promise<{ userId: string; email: string; locale: string } | null> {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      SELECT u.id AS "userId", u.email, u.locale
      FROM memberships m
      JOIN users u ON u.id = m.user_id
      JOIN roles r ON r.id = m.role_id AND r.tenant_id = m.tenant_id
      WHERE m.tenant_id = erp.current_tenant_id() AND r.key = 'owner'
        AND m.status = 'ACTIVE'
      ORDER BY m.created_at
      LIMIT 1
    `);
    const row = (rows.rows as unknown as { userId: string; email: string; locale: string }[])[0];
    return row ?? null;
  }

  /** Per-user prefs for a category (absent rows = both channels on). */
  async prefsFor(userId: string, category: NotificationCategory): Promise<{ inApp: boolean; email: boolean }> {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      SELECT in_app AS "inApp", email FROM notification_prefs
      WHERE user_id = ${userId} AND category = ${category} LIMIT 1
    `);
    const row = (rows.rows as unknown as { inApp: boolean; email: boolean }[])[0];
    return row ?? { inApp: true, email: true };
  }

  /**
   * The owner-facing emit: inbox row (in-app channel) + email (email
   * channel) — each suppressed independently by the owner's prefs. The
   * email rides the pg-boss queue through EmailService (AR/EN per the
   * owner's locale).
   */
  async notifyOwner(
    email: EmailService | null,
    input: RecordNotificationInput & {
      emailTemplate:
        | "limit_warning"
        | "subscription_state"
        | "invoice_overdue"
        /** PHASE-019 (§3): the task-reminder sweep's email leg. */
        | "task_reminder";
      emailVariables: Record<string, string>;
    },
  ): Promise<{ inbox: boolean; email: boolean }> {
    const target = await this.ownerTarget();
    let inboxInserted = false;
    let emailSent = false;
    if (target !== null) {
      const prefs = await this.prefsFor(target.userId, input.category);
      if (prefs.inApp) {
        const outcome = await this.record({ ...input, userId: target.userId });
        inboxInserted = outcome.inserted;
      }
      if (prefs.email && email !== null) {
        const locale: "ar" | "en" = target.locale === "en" ? "en" : "ar";
        await email.enqueue(erpTenantIdOrZero(), {
          template: input.emailTemplate,
          locale,
          recipient: target.email,
          variables: input.emailVariables,
        });
        emailSent = true;
      }
    }
    return { inbox: inboxInserted, email: emailSent };
  }

  /** Inbox list for a user (own rows + tenant broadcasts). */
  async listForUser(
    userId: string,
    options: { unreadOnly?: boolean; limit?: number } = {},
  ): Promise<InboxRow[]> {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      SELECT ${INBOX_COLUMNS} FROM notifications
      WHERE (user_id IS NULL OR user_id = ${userId})
        AND (${options.unreadOnly ?? false} = false OR read_at IS NULL)
      ORDER BY created_at DESC
      LIMIT ${options.limit ?? 50}
    `);
    return rows.rows as unknown as InboxRow[];
  }

  async unreadCount(userId: string): Promise<number> {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      SELECT count(*)::int AS n FROM notifications
      WHERE (user_id IS NULL OR user_id = ${userId}) AND read_at IS NULL
    `);
    return (rows.rows as unknown as { n: number }[])[0]?.n ?? 0;
  }

  async markRead(id: string, userId: string): Promise<boolean> {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      UPDATE notifications SET read_at = now()
      WHERE id = ${id} AND (user_id IS NULL OR user_id = ${userId}) AND read_at IS NULL
      RETURNING id
    `);
    return rows.rows.length > 0;
  }

  /**
   * PHASE-062 (W-220 — T-12, D-11): the SURFACED stamp — seen_at marks
   * the realtime delivery plane's acknowledgment (the bell/toast
   * rendered the row); read_at stays the inbox's explicit act. The same
   * own-rows guard as markRead.
   */
  async markSeen(id: string, userId: string): Promise<boolean> {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      UPDATE notifications SET seen_at = now()
      WHERE id = ${id} AND (user_id IS NULL OR user_id = ${userId}) AND seen_at IS NULL
      RETURNING id
    `);
    return rows.rows.length > 0;
  }

  /** All prefs rows for a user (absent categories = both channels on). */
  async prefsForUser(userId: string): Promise<
    ReadonlyArray<{ category: string; inApp: boolean; email: boolean }>
  > {
    const tx = tenantTx();
    const rows = await tx.execute(sql`
      SELECT category, in_app AS "inApp", email FROM notification_prefs
      WHERE user_id = ${userId} ORDER BY category
    `);
    return rows.rows as unknown as { category: string; inApp: boolean; email: boolean }[];
  }

  /** Upsert the caller's preference for a category (self plane). */
  async upsertPref(
    userId: string,
    input: { category: NotificationCategory; inApp: boolean; email: boolean },
  ): Promise<void> {
    const tx = tenantTx();
    await tx.execute(sql`
      INSERT INTO notification_prefs (id, tenant_id, user_id, category, in_app, email)
      VALUES (
        ${generateUuidV7()}, erp.current_tenant_id(), ${userId},
        ${input.category}, ${input.inApp}, ${input.email}
      )
      ON CONFLICT (user_id, category) DO UPDATE
        SET in_app = EXCLUDED.in_app, email = EXCLUDED.email,
            updated_at = now(), version = notification_prefs.version + 1
    `);
  }
}

/** Ambient tenant id for email enqueue payloads (jobs are tenant-scoped). */
function erpTenantIdOrZero(): string {
  const context = requireTenantContext();
  return context.tenantId;
}
