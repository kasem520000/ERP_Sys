import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

/**
 * PHASE-024 T9 — API-origin security headers (SECURITY_TEST_PLAN §8): a
 * fixed set on EVERY response this origin emits. A JSON API serves no
 * documents, no scripts, no frames — the CSP is `default-src 'none'` plus
 * the frame/base denials, deliberately stricter than the web origin's
 * nonce'd document CSP (apps/web/middleware.ts owns that one).
 *
 * Registered BEFORE any middleware that can short-circuit a response
 * (SessionMiddleware's 423 gate, the tenant limiter's 429) — headers set
 * before `next()` survive on every short-circuited response too.
 *
 * PHASE-059 (W-168 — T-16, D-19): THE HEADER COMPLETION against the
 * current best practice — every decision RECORDED in
 * docs/operations/EDGE_SECURITY.md §1 (the decision matrix; the WAF/DDoS
 * posture + the reverse-proxy guide live in WAF_DDOS_RUNBOOK.md):
 *
 * - HSTS gains `preload` — the preload-READY value (max-age 2y +
 *   includeSubDomains + preload qualifies for submission); the
 *   submission itself is the hosted edge's deployment act, documented
 *   in the runbook — self-hosted operators behind split-HTTPS topologies
 *   simply never submit (the directive without the list entry is inert).
 * - COOP `same-origin` — every response is a cross-origin open risk for
 *   a JSON origin's caller pages otherwise; same-origin is the
 *   documented default for API planes.
 * - COEP `require-corp` — the JSON origin embeds NO subresources by
 *   construction (CSP `default-src 'none'`), so the policy costs nothing
 *   and closes the cross-origin embedding channel.
 * - CORP `same-origin` — the origin's responses are its own callers'
 *   reads, never a third-party `<script>`/`<img>` datasource.
 */

const SECURITY_HEADERS: readonly (readonly [string, string])[] = [
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ["Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"],
  ["Cross-Origin-Opener-Policy", "same-origin"],
  ["Cross-Origin-Embedder-Policy", "require-corp"],
  ["Cross-Origin-Resource-Policy", "same-origin"],
];

@Injectable()
export class SecurityHeadersMiddleware implements NestMiddleware {
  use(_request: Request, response: Response, next: NextFunction): void {
    for (const [name, value] of SECURITY_HEADERS) {
      response.header(name, value);
    }
    next();
  }
}
