/**
 * PHASE-064 (the module — the waves register their surfaces as they
 * ship; W-249 the port + the registry, W-250 the settings + usage +
 * audit plane): the AI Copilot & Intelligent Automation family (CR-34
 * — the register-recorded reversal of the documented non-goal #9).
 */
import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { CommunicationModule } from "../communication/communication.module";
import { IdentityModule } from "../identity/identity.module";
import { AiSettingsController } from "./presentation/ai-settings.controller";
import { AiSettingsService } from "./application/ai-settings-service";
import { AiUsageService } from "./application/ai-usage-service";
import { MODEL_ADAPTER_REGISTRY, resolveAdapterFamily } from "./application/model-adapter-registry";

@Module({
  imports: [AuditModule, CommunicationModule, IdentityModule],
  controllers: [AiSettingsController],
  providers: [
    AiSettingsService,
    AiUsageService,
    { provide: "AI_MODEL_ADAPTER_REGISTRY", useValue: MODEL_ADAPTER_REGISTRY },
    { provide: "AI_ADAPTER_FAMILY_RESOLVER", useValue: resolveAdapterFamily },
  ],
  exports: [AiSettingsService, AiUsageService, "AI_MODEL_ADAPTER_REGISTRY", "AI_ADAPTER_FAMILY_RESOLVER"],
})
export class AiModule {}
