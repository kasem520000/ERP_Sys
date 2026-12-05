import { Inject, Injectable, type OnModuleDestroy } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";

import { ApiKeyService } from "./api-key-service";
import { PublicApiMiddleware } from "../../../infra/auth/public-api.middleware";

/**
 * PHASE-055 (W-84 — T-04, D-08/D-09): THE RAW PUBLIC GUARD REGISTRAR —
 * registers the /api/public/* plane's guard as a PATHLESS raw express
 * middleware on the adapter's instance at PROVIDER-INSTANTIATION time
 * (which runs BEFORE Nest mounts the routes in registerRouter — the only
 * hook point where the adapter is live and the routes not yet mounted).
 *
 * WHY RAW AND PATHLESS (the wave's own empirical findings, disclosed):
 * Express 5 strips the matched prefix from req.url for every path-bound
 * middleware layer (the consumer's forRoutes("*") registers such a
 * layer) AND restores it around the layer, so a URL rewrite onto the
 * session-plane twin would never reach the router — proven empirically
 * at this wave. A pathless app.use layer neither strips nor restores —
 * the rewrite propagates (the express 5 probe: 200 through the twin).
 *
 * The guard therefore runs FIRST (before the consumer middlewares): the
 * public plane needs no session — the SessionMiddleware finds no
 * x-session-token and leaves the synthetic key-principal standing; the
 * R-04 burst limiter skips the token-less request (its own pre-auth
 * class); the per-key limiter lands with W-85.
 */
@Injectable()
export class PublicApiGuardRegistrar {
  constructor(
    @Inject(HttpAdapterHost) adapterHost: HttpAdapterHost,
    @Inject(ApiKeyService) keys: ApiKeyService,
  ) {
    type ExpressLike = {
      use: (middleware: (req: Request, res: Response, next: NextFunction) => void) => void;
    };
    const instance = adapterHost.httpAdapter.getInstance() as unknown as ExpressLike;
    const guard = new PublicApiMiddleware(keys);
    instance.use((request, response, next) => {
      void guard.use(request, response, next).catch(next);
    });
  }
}

/** The DI marker keeping the registrar alive (side-effect provider). */
@Injectable()
export class PublicApiGuardLifetime implements OnModuleDestroy {
  constructor(@Inject(PublicApiGuardRegistrar) public readonly registrar: PublicApiGuardRegistrar) {}
  onModuleDestroy(): void {
    /* the express layer rides the process lifetime — nothing to tear down */
  }
}
