/**
 * PHASE-063 (W-240 — T-10, D-08 + DF-06/IN-05): THE JOFOTARA (JORDAN)
 * E-INVOICING STUB ROUTES — the country-pack family's THIRD route
 * plane (the plan's own ROUTE_PERMISSIONS budget line: "the JoFotara
 * draft endpoints"):
 *
 * - POST  /api/v1/localization/jofotara/drafts — the GENERATION side:
 *   assemble the well-formed draft payload (the UBL payload shapes +
 *   the counter-chain stamp + the QR block over the 037 real-QR
 *   substrate — pure computation, nothing persisted: the GATE law's
 *   zero-tables letter)
 * - GET   /api/v1/localization/jofotara/gate — the GATE record read:
 *   the stub's own honest status (the four unmet gate items + the
 *   documented integration path — the owner's on-site
 *   credentials/endpoint, the TestFlight-class law)
 * - POST  /api/v1/localization/jofotara/clearance — the clearance
 *   attempt: ALWAYS the typed REQUIRES_VERIFICATION refusal failing
 *   CLOSED (the acceptance criterion's own letter — provable through
 *   the API, never a live call)
 *
 * THE GATES: every route rides the family flag localization.jofotara
 * (W-230's closed catalog, CONSUMED never re-registered — an
 * unflagged tenant gets the typed feature refusal, never a
 * half-family) + the country-pack family's single 0231-seeded key
 * localization.country-packs.manage (the plan's own family-key
 * reading, the sales.rebates precedent — consumed never
 * re-registered). The family has NO second key: the stub's only
 * acts are the draft computation + the gate read + the refused
 * clearance attempt — no financial act exists to separate (the SoD
 * law has no poster plane here).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { z } from "zod";

import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { JofotaraStubService } from "../application/jofotara-service";
import {
  JOFOTARA_COUNTRY_PACKS_MANAGE_KEY,
  JOFOTARA_FEATURE_FLAG,
} from "../domain/jofotara";

const NAME = z.string().min(1).max(200);
const TEXT = z.string().min(1).max(2_000).nullable();
const MONEY = z.string().regex(/^\d+(\.\d{1,4})?$/, "a non-negative decimal (≤ 4dp)");
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const ISO_INSTANT = z.string().regex(
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/,
  "an ISO-8601 Z instant",
);
const CURRENCY = z.string().regex(/^[A-Z]{3}$/, "a 3-letter currency code");

const draftLineSchema = z.object({
  lineNo: z.coerce.number().int().min(1),
  description: NAME,
  qty: MONEY,
  unitPrice: MONEY,
  netAmount: MONEY,
  taxAmount: MONEY,
});

const draftSourceSchema = z.object({
  invoiceNo: NAME,
  issueDate: ISO_DATE,
  issueInstant: ISO_INSTANT,
  currencyCode: CURRENCY,
  sellerName: NAME,
  sellerTaxNumber: NAME,
  buyerName: TEXT,
  buyerTaxNumber: TEXT,
  lines: z.array(draftLineSchema).min(1),
  totalNet: MONEY,
  totalTax: MONEY,
  totalGross: MONEY,
  counter: z.coerce.number().int().min(0),
  previousInvoiceHash: z.string().min(1).nullable(),
});

const clearanceAttemptSchema = z.object({
  invoiceNo: NAME,
  draftDigest: z.string().min(1),
});

@Controller("api/v1/localization/jofotara")
export class JofotaraController {
  constructor(private readonly jofotara: JofotaraStubService) {}

  /** The GENERATION side — the well-formed draft payload (pure
   * computation; nothing persisted, the caller holds the artifact). */
  @Post("drafts")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(JOFOTARA_FEATURE_FLAG)
  @RequirePermissions(JOFOTARA_COUNTRY_PACKS_MANAGE_KEY)
  async buildDraft(@Body() body: unknown) {
    const input = draftSourceSchema.parse(body);
    return envelope(
      this.jofotara.buildDraft({
        ...input,
        buyerName: input.buyerName ?? null,
        buyerTaxNumber: input.buyerTaxNumber ?? null,
        previousInvoiceHash: input.previousInvoiceHash ?? null,
      }),
    );
  }

  /** The GATE record read — the stub's own honest status. */
  @Get("gate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(JOFOTARA_FEATURE_FLAG)
  @RequirePermissions(JOFOTARA_COUNTRY_PACKS_MANAGE_KEY)
  async gate() {
    return envelope(this.jofotara.gate());
  }

  /** The clearance attempt — ALWAYS the typed fail-closed refusal
   * (the error filter's 422 fall-through, the family's documented
   * path; zero residue, never a live call). */
  @Post("clearance")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(JOFOTARA_FEATURE_FLAG)
  @RequirePermissions(JOFOTARA_COUNTRY_PACKS_MANAGE_KEY)
  async submitForClearance(@Body() body: unknown) {
    const input = clearanceAttemptSchema.parse(body);
    return envelope(await this.jofotara.submitForClearance(input));
  }
}
