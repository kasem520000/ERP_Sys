import { Controller, Get, Inject, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { OutboxService } from "../application/outbox/outbox-service";

/**
 * PHASE-062 (W-220 — T-12; UX-09 — the user-visible integration logs):
 * the 041 channel message log surfaced READ-ONLY in the settings/commu-
 * nications hub — the outbound_messages ledger's own window (status,
 * provider, attempts, the retry schedule, the last error) so the admin
 * watches channel health without leaving the app. The ANALYST path
 * stays the reporting module's delivery-log report (the registry
 * contract — this read NEVER duplicates it: same ledger, same rows,
 * the settings tab's own window over the same store).
 *
 * Permission decision (the providers controller's own documented
 * precedent): the message log rides `communication.templates.manage` —
 * the settings/communications back-office key (recipients' contact
 * data + rendered bodies are visible to the settings family only); the
 * write surface stays sealed (this controller is GET-only, read-only
 * by construction).
 */

const listQuery = z
  .object({
    status: z.enum(["QUEUED", "SENT", "DELIVERED", "FAILED"]).optional(),
    channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

@Controller("api/v1/communication/messages")
export class MessagesController {
  constructor(@Inject(OutboxService) private readonly outbox: OutboxService) {}

  /** The channel message log (read-only — the ledger's own window). */
  @Get()
  @RequirePermissions("communication.templates.manage")
  async list(@Req() _request: Request, @Query() query: unknown): Promise<unknown> {
    const filter = listQuery.parse(query ?? {});
    const rows = await this.outbox.list({
      status: filter.status,
      channel: filter.channel,
      limit: filter.limit,
    });
    return envelope(
      rows.map((row) => ({
        id: row.id,
        channel: row.channel,
        status: row.status,
        recipient: row.recipient,
        module: row.module,
        templateKey: row.templateKey,
        locale: row.locale,
        subject: row.subject,
        provider: row.provider,
        attempts: row.attempts,
        maxAttempts: row.maxAttempts,
        nextAttemptAt: row.nextAttemptAt,
        lastError: row.lastError,
        sentAt: row.sentAt,
        deliveredAt: row.deliveredAt,
        createdAt: row.createdAt,
      })),
    );
  }
}
