import { Controller, Get, Header } from "@nestjs/common";

import { generateOpenApiDocument, OPENAPI_PUBLIC_PATH } from "../application/openapi-generator";

/**
 * PHASE-055 (W-87 — T-07, D-11, dated 2026-12-05): THE SERVED OPENAPI
 * DOCUMENT — `/api/public/v1/openapi.json`, a PRE-AUTH read-only route in
 * the public plane (the discovery document is public by design — the
 * routes it DESCRIBES still require a key; the document itself carries no
 * tenant data).
 *
 * The public auth guard EXEMPTS this exact path (the middleware's own
 * pre-auth branch — the key requirement never runs on the document); the
 * controller declares no permission (the PermissionsGuard's session-only
 * class); the ROUTE_REGISTRY's PUBLIC_ROUTES row declares the pre-auth
 * surface explicitly (never an implicit exemption).
 *
 * The document is served RAW (the machine-consumed artifact — the tooling
 * consumer convention: Swagger UI / Postman / the iPaaS recipe flows
 * import the document at its own URL), generated at module load from the
 * same registry walk as the enforcement table (never hand-written, never
 * stored — the parity contract pins the served document to the enforced
 * surface).
 */
@Controller("api/public/v1")
export class PublicOpenApiController {
  @Get("openapi.json")
  @Header("Content-Type", "application/json")
  serve(): unknown {
    return generateOpenApiDocument();
  }
}

/** The served route's own constant (the middleware exemption + the
 * registry row + the parity spec all pin this exact path). */
export { OPENAPI_PUBLIC_PATH };
