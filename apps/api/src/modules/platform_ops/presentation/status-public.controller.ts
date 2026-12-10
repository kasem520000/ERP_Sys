import { Controller, Get, HttpCode, HttpStatus } from "@nestjs/common";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { StatusService } from "../application/status-service";

/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10/D-01 — the acceptance #5
 * public arm; dated 2026-12-10): THE PUBLIC STATUS PAGE'S DATA SOURCE —
 * `GET /api/v1/public/status`: the anonymous reader's uptime +
 * incidents + the published SLA table (the pricing-page pattern
 * verbatim: public, bilingual, rate-limited, tenant-data-free — the
 * page reads ONLY the published rows through the 0198 pre-session
 * SECURITY DEFINER projections; a dark component or an internal
 * incident NEVER renders).
 *
 * THE SOFT-EDGE DISCLOSURE (the phase doc §3, recorded): the incidents
 * feed accepts MANUAL ENTRY now (the operator console — the
 * platform.status family); the 055 event/webhook feed joins when the
 * event plane carries incident automation — the page reads the
 * register either way, the source is the register's own record.
 *
 * The route is PUBLIC (PUBLIC_ROUTES 22 → 23 — the registry-declared
 * surface, never an implicit exemption); rate-limited per the
 * public-plans precedent (60/min — a status flood enumerates nothing).
 */
const LIMITER = new RateLimiter(systemClock, 60, 60 * 1000);

@Controller("api/v1/public")
export class PublicStatusController {
  constructor(private readonly status: StatusService) {}

  /**
   * The public page payload: the published components (uptime + the
   * SLA publication rows) + the incidents feed (active-first, the
   * 30-slot window).
   */
  @Get("status")
  @HttpCode(HttpStatus.OK)
  async page(): Promise<{ data: unknown; meta: { requestId: string } }> {
    LIMITER.consume("anon:public-status");
    const page = await this.status.publicPage();
    return envelope({
      components: page.components,
      incidents: page.incidents,
    });
  }
}
