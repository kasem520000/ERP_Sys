/**
 * PHASE-064 (the module — the waves register their surfaces as they
 * ship; W-249 the port + the registry, W-250 the settings + usage +
 * audit plane, W-252 the copilot chat, W-253 the OCR pipeline, W-254
 * the OCR review board, W-255 the invoice-by-email intake, W-256 the
 * GL classification suggester): the AI Copilot & Intelligent
 * Automation family (CR-34 — the register-recorded reversal of the
 * documented non-goal #9).
 */
import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { CommunicationModule } from "../communication/communication.module";
import { IdentityModule } from "../identity/identity.module";
// PHASE-064 (W-257 — T-09): TreasuryModule joined the imports — the
// bank-match suggestions' ACCEPT executes the EXISTING
// BankRecService.manualMatch UNCHANGED through the module boundary
// (the W-253 purchasing precedent: the existing service is the ONLY
// creation path; treasury never imports the AI family, no circular
// edge).
import { TreasuryModule } from "../treasury/treasury.module";
// PHASE-064 (W-253 — T-06): the OCR confirmation gate creates the AP
// DRAFT through the EXISTING SupplierInvoiceService (D-05 THE STAGING
// LAW — the ONLY creation path; PurchasingModule exports the service,
// no circular edge: purchasing never imports the AI family).
import { PurchasingModule } from "../purchasing/purchasing.module";
import { AiSettingsController } from "./presentation/ai-settings.controller";
// PHASE-064 (W-252 — T-04): the copilot chat surface — the family's first
// FEATURE plane (the settings pair was the control plane).
import { CopilotController } from "./presentation/copilot.controller";
// PHASE-064 (W-253 — T-06): the OCR routes — the upload path + the
// review-queue family (the confirm gate creates the AP DRAFT).
import { OcrController } from "./presentation/ocr.controller";
// PHASE-064 (W-255 — the plan-own R-15 wave): the invoice-by-email
// intake webhook — the PUBLIC route (PUBLIC_ROUTES 33 → 34, the
// billing-webhook precedent, signature-verified) whose handoff lands
// the attachment in the OCR queue (the SAME confirmation gate).
import { IntakeController } from "./presentation/intake.controller";
// PHASE-064 (W-256 — T-08): the suggestions routes — the GL classification
// proposal + the family's SHARED review plane (the resolve + the board's
// queue). The deterministic substrate (D-06): no model adapter, no
// ai_interactions, no cost rows — the staged suggestion is the record.
import { SuggestionsController } from "./presentation/suggestions.controller";
import { AiSettingsService } from "./application/ai-settings-service";
import { AiUsageService } from "./application/ai-usage-service";
import { CopilotService } from "./application/copilot-service";
// PHASE-064 (W-253 — T-06): the OCR pipeline service.
import { OcrService } from "./application/ocr-service";
// PHASE-064 (W-256 — T-08): the GL classification suggester's service.
import { ClassificationService } from "./application/classification-service";
// PHASE-064 (W-257 — T-09): the bank-match fuzzy-suggestions service
// (the deterministic scorer + the ephemeral read + the accept through
// the EXISTING manualMatch).
import { BankMatchService } from "./application/bank-match-service";
// PHASE-064 (W-258 — T-10): the smart reorder recommendations service
// (the 063 season profiles layered on the 043 engine — the deterministic
// staging of reviewable rows pointing at the engine's own suggestions;
// D-06: no model call, no interaction row, no cost row).
import { ReorderRecommendationService } from "./application/reorder-recommendation-service";
// PHASE-064 (W-259 — T-11): the cash-flow prediction service (the
// history-calibrated advisory projection — the settlement-delay
// percentiles over the tenant's own history; D-06: no model call, no
// interaction row, no cost row).
import { CashFlowPredictionService } from "./application/cash-flow-prediction-service";
// PHASE-064 (W-260 — T-12): the anomaly detection service (the
// four-axis outlier scoring feeding the 058 fraud queue through its
// OWN case substrate; D-06: no model call, advisory only — never
// blocks a posting).
import { AnomalyService } from "./application/anomaly-service";
// PHASE-064 (W-261 — T-13): the narration service (the report
// narration + the PP-16 entry narrative — a MODEL CALL through the
// adapter port, one audited interaction + cost row per call; the
// numbers stay the contract output, the PP-08 deterministic floor
// stays beneath the entry narrative).
import { NarrationService } from "./application/narration-service";
// PHASE-064 (W-262 — T-14): the voice entry assist service (the
// transcribe act over the speech port — one audited + cost-accounted
// call; the transcript is the record, never the audio).
import { VoiceService } from "./application/voice-service";
// PHASE-064 (W-261 — T-13): the narration routes (the reports
// workspace's + the journal detail's own seams — the
// one-owner-per-surface law; NO new web surface).
import { NarrationController } from "./presentation/narration.controller";
// PHASE-064 (W-262 — T-14): the voice transcribe route (the quick
// payment form's own seam — the transcript is a SUGGESTION, the user
// confirms; no audio bytes persist).
import { VoiceController } from "./presentation/voice.controller";
// PHASE-064 (W-255 — the plan-own R-15 wave): the intake service + the
// inbound email port's default provider (the 041 channel substrate's
// INBOUND arm — the webhook payload parser).
import { IntakeService, WebhookInboundEmailProvider } from "./application/intake-service";
import { MODEL_ADAPTER_REGISTRY, resolveAdapterFamily } from "./application/model-adapter-registry";

@Module({
  imports: [AuditModule, CommunicationModule, IdentityModule, PurchasingModule, TreasuryModule],
  controllers: [
    AiSettingsController,
    CopilotController,
    OcrController,
    IntakeController,
    SuggestionsController,
    NarrationController,
    VoiceController,
  ],
  providers: [
    AiSettingsService,
    AiUsageService,
    CopilotService,
    OcrService,
    ClassificationService,
    BankMatchService,
    ReorderRecommendationService,
    CashFlowPredictionService,
    AnomalyService,
    NarrationService,
    VoiceService,
    IntakeService,
    // PHASE-064 (W-255): the inbound email port — the 041 provider-port
    // family's inbound arm. The default provider (the webhook payload
    // parser) is the registry-style single construction site; a second
    // provider replaces THIS useValue, never the feature code (the
    // BR-067 channel-port isolation law applied to inbound).
    { provide: "AI_INBOUND_EMAIL_PORT", useValue: new WebhookInboundEmailProvider() },
    { provide: "AI_MODEL_ADAPTER_REGISTRY", useValue: MODEL_ADAPTER_REGISTRY },
    { provide: "AI_ADAPTER_FAMILY_RESOLVER", useValue: resolveAdapterFamily },
  ],
  exports: [AiSettingsService, AiUsageService, "AI_MODEL_ADAPTER_REGISTRY", "AI_ADAPTER_FAMILY_RESOLVER"],
})
export class AiModule {}
