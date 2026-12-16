/**
 * PHASE-064 (T-02 — the module skeleton; the waves register their
 * controllers/providers as they ship): the AI Copilot & Intelligent
 * Automation family (CR-34 — the register-recorded reversal of the
 * documented non-goal #9). The module wires the model-adapter
 * registry (the port law — the features import the PORT only).
 */
import { Module } from "@nestjs/common";

import { MODEL_ADAPTER_REGISTRY, resolveAdapterFamily } from "./application/model-adapter-registry";

@Module({
  providers: [
    { provide: "AI_MODEL_ADAPTER_REGISTRY", useValue: MODEL_ADAPTER_REGISTRY },
    { provide: "AI_ADAPTER_FAMILY_RESOLVER", useValue: resolveAdapterFamily },
  ],
  exports: ["AI_MODEL_ADAPTER_REGISTRY", "AI_ADAPTER_FAMILY_RESOLVER"],
})
export class AiModule {}
