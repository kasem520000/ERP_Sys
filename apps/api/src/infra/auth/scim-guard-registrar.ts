import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";

import { ScimTokenService } from "../../modules/identity/application/scim-token-service";
import { ScimAuthMiddleware } from "./scim-auth.middleware";

/**
 * PHASE-058 (W-136 — T-04, dated 2026-12-08): THE RAW SCIM GUARD
 * REGISTRAR — the 055 public-api guard registrar's own class (the
 * pathless raw express middleware on the adapter's instance at
 * PROVIDER-INSTANTIATION time — the only hook point where the adapter is
 * live and the routes not yet mounted; the express-5 path-stripping
 * finding disclosed at W-84 carries verbatim).
 */
@Injectable()
export class ScimGuardRegistrar {
  constructor(
    @Inject(HttpAdapterHost) adapterHost: HttpAdapterHost,
    @Inject(ScimTokenService) tokens: ScimTokenService,
  ) {
    type ExpressLike = {
      use: (middleware: (req: Request, res: Response, next: NextFunction) => void) => void;
    };
    const instance = adapterHost.httpAdapter.getInstance() as unknown as ExpressLike;
    const guard = new ScimAuthMiddleware(tokens);
    instance.use((request, response, next) => {
      void guard.use(request, response, next).catch(next);
    });
  }
}

/** The DI marker keeping the registrar alive (side-effect provider). */
@Injectable()
export class ScimGuardLifetime implements OnModuleDestroy {
  constructor(@Inject(ScimGuardRegistrar) public readonly registrar: ScimGuardRegistrar) {}
  onModuleDestroy(): void {
    /* the express layer rides the process lifetime — nothing to tear down */
  }
}
