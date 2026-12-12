import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import * as store from "../infrastructure/campaign.store";
import { CampaignInputInvalidError, CampaignMemberError, CampaignNotFoundError } from "../domain/crm-errors";

/**
 * Campaign service (PHASE-060 T-04; MASTER-PLAN D-04): the campaign
 * register + the LEAD|PARTNER attribution + the memo cost register + the
 * ROI computation. The honest boundary (the phase doc §2 item 2): the
 * marketing cost accrual is NOT auto-posted — the costs are a memo
 * register; the ROI reads it + the attributed posted-invoice revenue
 * through the documented 30-day window.
 */

const STATUSES = new Set(["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value: string | null | undefined): boolean {
  return value === null || value === undefined || DATE.test(value);
}

@Injectable()
export class CampaignService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async create(input: {
    name: string;
    nameAr: string | null;
    startsOn: string | null;
    endsOn: string | null;
    channelId: string | null;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
  }): Promise<store.CampaignRow> {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 200) {
      throw new CampaignInputInvalidError("campaign name is required (1..200 characters)");
    }
    if (!validDate(input.startsOn) || !validDate(input.endsOn)) {
      throw new CampaignInputInvalidError("campaign dates must be YYYY-MM-DD");
    }
    if (
      input.startsOn !== null &&
      input.endsOn !== null &&
      input.startsOn > input.endsOn
    ) {
      throw new CampaignInputInvalidError("the campaign window must be ordered (starts_on ≤ ends_on)");
    }
    const row = await store.insertCampaign({
      name,
      nameAr: input.nameAr,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      channelId: input.channelId,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "crm.campaign.created",
      entityType: "campaign",
      entityId: row.id,
      actorId: input.actorId ?? undefined,
      after: { name, status: row.status, startsOn: row.startsOn, endsOn: row.endsOn },
    });
    return row;
  }

  async find(id: string): Promise<store.CampaignRow> {
    const row = await store.findCampaignById(id);
    if (row === undefined) throw new CampaignNotFoundError(id);
    return row;
  }

  async list(filter: { status?: string; limit: number }): Promise<store.CampaignRow[]> {
    return store.listCampaigns(filter);
  }

  async update(
    id: string,
    patch: {
      name?: string;
      nameAr?: string | null;
      status?: string;
      startsOn?: string | null;
      endsOn?: string | null;
      channelId?: string | null;
      note?: string | null;
      noteAr?: string | null;
    },
    actorId: string | null,
  ): Promise<store.CampaignRow> {
    const before = await this.find(id);
    if (patch.status !== undefined && !STATUSES.has(patch.status)) {
      throw new CampaignInputInvalidError(
        `campaign status must be DRAFT | ACTIVE | COMPLETED | CANCELLED (got ${patch.status})`,
      );
    }
    if (!validDate(patch.startsOn) || !validDate(patch.endsOn)) {
      throw new CampaignInputInvalidError("campaign dates must be YYYY-MM-DD");
    }
    const startsOn = patch.startsOn ?? before.startsOn;
    const endsOn = patch.endsOn ?? before.endsOn;
    if (startsOn !== null && endsOn !== null && startsOn > endsOn) {
      throw new CampaignInputInvalidError("the campaign window must be ordered (starts_on ≤ ends_on)");
    }
    await store.patchCampaign(id, {
      name: patch.name?.trim(),
      nameAr: patch.nameAr,
      status: patch.status as store.CampaignPatch["status"],
      startsOn: patch.startsOn,
      endsOn: patch.endsOn,
      channelId: patch.channelId,
      note: patch.note,
      noteAr: patch.noteAr,
    });
    const after = await this.find(id);
    await this.audit.record({
      action: "crm.campaign.updated",
      entityType: "campaign",
      entityId: id,
      actorId: actorId ?? undefined,
      before: { name: before.name, status: before.status },
      after: { name: after.name, status: after.status },
    });
    return after;
  }

  // -- the attribution + costs (D-04) ---------------------------------------

  async addMember(
    campaignId: string,
    input: { memberType: "LEAD" | "PARTNER"; leadId: string | null; partnerId: string | null; note: string | null },
    actorId: string | null,
  ): Promise<store.CampaignMemberRow> {
    await this.find(campaignId);
    if (input.memberType === "LEAD" && input.leadId === null) {
      throw new CampaignMemberError("a LEAD member requires the lead id");
    }
    if (input.memberType === "PARTNER" && input.partnerId === null) {
      throw new CampaignMemberError("a PARTNER member requires the partner id");
    }
    const row = await store.insertCampaignMember({
      campaignId,
      memberType: input.memberType,
      leadId: input.memberType === "LEAD" ? input.leadId : null,
      partnerId: input.memberType === "PARTNER" ? input.partnerId : null,
      note: input.note,
    });
    await this.audit.record({
      action: "crm.campaign.member_added",
      entityType: "campaign",
      entityId: campaignId,
      actorId: actorId ?? undefined,
      after: { memberType: input.memberType, leadId: row.leadId, partnerId: row.partnerId },
    });
    return row;
  }

  async listMembers(campaignId: string): Promise<store.CampaignMemberRow[]> {
    await this.find(campaignId);
    return store.listCampaignMembers(campaignId);
  }

  async removeMember(campaignId: string, memberId: string, actorId: string | null): Promise<void> {
    await this.find(campaignId);
    const members = await store.listCampaignMembers(campaignId);
    const target = members.find((member) => member.id === memberId);
    if (target === undefined) throw new CampaignMemberError(`member ${memberId} is not on this campaign`);
    await store.deleteCampaignMember(memberId);
    await this.audit.record({
      action: "crm.campaign.member_removed",
      entityType: "campaign",
      entityId: campaignId,
      actorId: actorId ?? undefined,
      before: { memberType: target.memberType, leadId: target.leadId, partnerId: target.partnerId },
    });
  }

  async addCost(
    campaignId: string,
    input: {
      incurredOn: string;
      amount: string;
      currencyCode: string;
      category: string | null;
      note: string | null;
      noteAr: string | null;
    },
    actorId: string | null,
  ): Promise<store.CampaignCostRow> {
    await this.find(campaignId);
    if (!DATE.test(input.incurredOn)) {
      throw new CampaignInputInvalidError("the cost date must be YYYY-MM-DD");
    }
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new CampaignInputInvalidError("the cost amount must be a non-negative number");
    }
    const row = await store.insertCampaignCost({ campaignId, ...input });
    await this.audit.record({
      action: "crm.campaign.cost_added",
      entityType: "campaign",
      entityId: campaignId,
      actorId: actorId ?? undefined,
      after: { incurredOn: input.incurredOn, amount: input.amount, currencyCode: input.currencyCode },
    });
    return row;
  }

  async listCosts(campaignId: string): Promise<store.CampaignCostRow[]> {
    await this.find(campaignId);
    return store.listCampaignCosts(campaignId);
  }

  async removeCost(campaignId: string, costId: string, actorId: string | null): Promise<void> {
    await this.find(campaignId);
    const costs = await store.listCampaignCosts(campaignId);
    if (!costs.some((cost) => cost.id === costId)) {
      throw new CampaignInputInvalidError(`cost ${costId} is not on this campaign`);
    }
    await store.deleteCampaignCost(costId);
    await this.audit.record({
      action: "crm.campaign.cost_removed",
      entityType: "campaign",
      entityId: campaignId,
      actorId: actorId ?? undefined,
    });
  }

  // -- the ROI (D-04 — the attribution window law) ---------------------------

  async roi(campaignId: string): Promise<store.CampaignRoiRow> {
    await this.find(campaignId);
    return store.campaignRoi(campaignId);
  }
}
