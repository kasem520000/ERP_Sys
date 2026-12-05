import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { ApiKeyService } from "./application/api-key-service";
import { ApiKeysController } from "./presentation/api-keys.controller";

/**
 * PHASE-055 (W-83 — T-03): the Public API & Webhooks Platform module —
 * the tenant API keys (INV-040), the scopes, the rate limits, the OUTBOUND
 * webhook engine, the CDC change streams, and the BI feeds (the waves
 * land their own services; this module is the wiring point).
 *
 * Ledger-free by design (red line §6.3): the module records credentials
 * and deliveries — it NEVER posts. INV-040 is the phase's ONLY reserved
 * id (NO G, NO BR — لا كتابة خارجها).
 */
@Module({
  imports: [AuditModule],
  controllers: [ApiKeysController],
  providers: [ApiKeyService],
  exports: [ApiKeyService],
})
export class ApiPlatformModule {}
