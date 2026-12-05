import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { ApiKeyService } from "./application/api-key-service";
import { ApiKeysController } from "./presentation/api-keys.controller";
import { PublicOpenApiController } from "./presentation/public-openapi.controller";
import { PublicApiMiddleware } from "../../infra/auth/public-api.middleware";
import {
  PublicApiGuardLifetime,
  PublicApiGuardRegistrar,
} from "./application/public-api-guard-registrar";

/**
 * PHASE-055 (W-83 — T-03): the Public API & Webhooks Platform module —
 * the tenant API keys (INV-040), the scopes, the rate limits, the OUTBOUND
 * webhook engine, the CDC change streams, and the BI feeds (the waves
 * land their own services; this module is the wiring point).
 *
 * Ledger-free by design (red line §6.3): the module records credentials
 * and deliveries — it NEVER posts. INV-040 is the phase's ONLY reserved
 * id (NO G, NO BR — لا كتابة خارجها).
 *
 * PHASE-055 (W-84 — T-04, D-08/D-09): the raw public guard registration —
 * see application/public-api-guard-registrar.ts (the /api/public/* plane's
 * pathless raw middleware, registered ahead of the routes; the consumer's
 * forRoutes path-bound layers cannot carry a URL rewrite under express 5).
 *
 * PHASE-055 (W-87 — T-07, D-11): the served OpenAPI document —
 * presentation/public-openapi.controller.ts (the pre-auth read-only
 * /api/public/v1/openapi.json route; the document generated from the same
 * registry walk as the enforcement table, the parity contract pinning the
 * served surface to the enforced surface).
 */
@Module({
  imports: [AuditModule],
  controllers: [ApiKeysController, PublicOpenApiController],
  providers: [ApiKeyService, PublicApiMiddleware, PublicApiGuardRegistrar, PublicApiGuardLifetime],
  exports: [ApiKeyService],
})
export class ApiPlatformModule {}
