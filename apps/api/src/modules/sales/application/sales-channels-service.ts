import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/sales-channels.store";
import type { SalesChannelRow } from "../infrastructure/sales-channels.store";
import * as itemsStore from "../../items/infrastructure/items.store";
import { SalesChannelInvalidError, SalesChannelNotFoundError, SalesChannelStateError } from "../domain/sales-errors";

/**
 * Sales-channels service (PHASE-060 W-182 — T-09; migration 0203 §3 —
 * the master plan's D-10 shape): the governed channel registry — the
 * URL-safe code (UNIQUE per tenant, IMMUTABLE after create — the
 * registry key the bound documents' id axis never moves under), the
 * bilingual names, the per-channel price-list link (the
 * channel-price layer D-08's ladder reads through
 * resolveSalesPriceTraced's own probe — never a second resolution
 * implementation), the note pair, and the single is_active lifecycle
 * flag (the deactivated channel refuses NEW document bindings).
 *
 * THE MIGRATION-OFF-FREE-TEXT LAW (D-10): NEW documents bind the
 * registry by id; existing documents keep their historical
 * `channel` text verbatim (the 0209 seed maps the two standing
 * STANDARD/POS values to registry rows — the seed's own note records
 * the mapping). The registry rows are LIVING configuration: the
 * update rewrites with the version + 1 stamp (the W-181 rules
 * precedent); the priced HISTORY lives in the frozen registers +
 * document traces, never here.
 */

const CODE_RE = /^[\w-]{1,64}$/;

type ChannelShape = {
  name: string;
  nameAr: string | null;
  priceListId: string | null;
  note: string | null;
  noteAr: string | null;
};

@Injectable()
export class SalesChannelsService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The 0203 CHECK floors' service mirrors (the clear 422s). */
  private validateShape(input: ChannelShape): void {
    if (input.name.length < 1 || input.name.length > 200) {
      throw new SalesChannelInvalidError(
        `name must be 1..200 characters (the 0203 CHECK floor): ${input.name.length}`,
      );
    }
  }

  private async validateReferences(input: ChannelShape): Promise<void> {
    if (input.priceListId !== null) {
      const list = await itemsStore.findPriceListById(input.priceListId);
      if (list === undefined) {
        throw new SalesChannelInvalidError(`price list ${input.priceListId} does not exist in this tenant`);
      }
    }
  }

  async create(input: {
    code: string;
    name: string;
    nameAr: string | null;
    priceListId: string | null;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<SalesChannelRow> {
    if (!CODE_RE.test(input.code)) {
      throw new SalesChannelInvalidError(
        `code ${JSON.stringify(input.code)} must be 1..64 URL-safe word characters (the registry key)`,
      );
    }
    this.validateShape(input);
    await this.validateReferences(input);
    const existing = await store.findChannelByCode(input.code);
    if (existing !== undefined) {
      throw new SalesChannelInvalidError(
        `sales channel code ${JSON.stringify(input.code)} already exists — one registry row per code per tenant`,
      );
    }
    const created = await store.insertChannel(input);
    await this.audit.record({
      action: "sales.sales_channel_created",
      entityType: "sales_channel",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: {
        code: created.code,
        name: created.name,
        priceListId: created.priceListId,
        isActive: created.isActive,
      },
    });
    return created;
  }

  async find(id: string): Promise<SalesChannelRow> {
    const row = await store.findChannelById(id);
    if (row === undefined) throw new SalesChannelNotFoundError(id);
    return row;
  }

  async list(filter: { activeOnly?: boolean; limit: number }): Promise<SalesChannelRow[]> {
    return store.listChannels(filter);
  }

  /** The configuration rewrite (the full shape MINUS code — the registry
   * key is IMMUTABLE after create; the version + 1 stamp). */
  async update(id: string, input: ChannelShape & { actorId: string | null }): Promise<SalesChannelRow> {
    const row = await this.find(id);
    this.validateShape(input);
    await this.validateReferences(input);
    await store.updateChannel(id, {
      name: input.name,
      nameAr: input.nameAr,
      priceListId: input.priceListId,
      note: input.note,
      noteAr: input.noteAr,
    });
    await this.audit.record({
      action: "sales.sales_channel_updated",
      entityType: "sales_channel",
      entityId: id,
      actorId: input.actorId ?? undefined,
      before: {
        name: row.name,
        priceListId: row.priceListId,
        isActive: row.isActive,
      },
      after: {
        name: input.name,
        priceListId: input.priceListId,
        isActive: row.isActive,
      },
    });
    return this.find(id);
  }

  async activate(id: string, actorId: string | null): Promise<SalesChannelRow> {
    const row = await this.find(id);
    if (row.isActive) {
      throw new SalesChannelStateError(`sales channel ${id} (${row.code}) is already active — the no-op flip refuses`);
    }
    await store.flipChannelActive(id, true);
    await this.audit.record({
      action: "sales.sales_channel_activated",
      entityType: "sales_channel",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { isActive: false },
      after: { isActive: true, code: row.code },
    });
    return this.find(id);
  }

  async deactivate(id: string, actorId: string | null): Promise<SalesChannelRow> {
    const row = await this.find(id);
    if (!row.isActive) {
      throw new SalesChannelStateError(
        `sales channel ${id} (${row.code}) is already inactive — the no-op flip refuses`,
      );
    }
    await store.flipChannelActive(id, false);
    await this.audit.record({
      action: "sales.sales_channel_deactivated",
      entityType: "sales_channel",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { isActive: true },
      after: { isActive: false, code: row.code },
    });
    return this.find(id);
  }
}
