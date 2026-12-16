/**
 * PHASE-064 (the module — the waves register their surfaces as they
 * ship; W-249 the port + the registry, W-250 the settings + usage +
 * audit plane, W-252 the copilot chat, W-253 the OCR pipeline): the AI
 * Copilot & Intelligent Automation family (CR-34 — the
 * register-recorded reversal of the documented non-goal #9).
 */
import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { CommunicationModule } from "../communication/communication.module";
import { IdentityModule } from "../identity/identity.module";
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
import { AiSettingsService } from "./application/ai-settings-service";
import { AiUsageService } from "./application/ai-usage-service";
import { CopilotService } from "./application/copilot-service";
// PHASE-064 (W-253 — T-06): the OCR pipeline service.
import { OcrService } from "./application/ocr-service";
import { MODEL_ADAPTER_REGISTRY, resolveAdapterFamily } from "./application/model-adapter-registry";

@Module({
  imports: [AuditModule, CommunicationModule, IdentityModule, PurchasingModule],
  controllers: [AiSettingsController, CopilotController, OcrController],
  providers: [
    AiSettingsService,
    AiUsageService,
    CopilotService,
    OcrService,
    { provide: "AI_MODEL_ADAPTER_REGISTRY", useValue: MODEL_ADAPTER_REGISTRY },
    { provide: "AI_ADAPTER_FAMILY_RESOLVER", useValue: resolveAdapterFamily },
  ],
  exports: [AiSettingsService, AiUsageService, "AI_MODEL_ADAPTER_REGISTRY", "AI_ADAPTER_FAMILY_RESOLVER"],
})
export class AiModule {}
