import { SubscribeMessage, WebSocketGateway } from "@nestjs/websockets";
import type { OnModuleDestroy } from "@nestjs/common";
import type { IncomingMessage } from "node:http";
import type { WebSocket } from "ws";

import { getRealtimeHub } from "../../../infra/realtime/hub";
import { childLogger } from "../../../infra/observability/logger";
import { SessionService } from "../../identity/application/session-service";
import * as identityStore from "../../identity/infrastructure/identity.store";
import {
  getRealtimeTicketStore,
  resumeAfterCursor,
  type ResumeRow,
} from "../application/realtime-service";

/**
 * PHASE-062 (W-220 — T-12, D-11; TB-05/UX-07): THE REALTIME GATEWAY —
 * the WebSocket channel over @nestjs/websockets + the ws adapter,
 * riding the API's OWN HTTP server (the same port as REST; the adapter
 * matches the exact `/realtime` upgrade path — never a second listener).
 *
 * THE SESSION-AUTHENTICATED HANDSHAKE (the plan's own law — the same
 * session plane as HTTP, NEVER a second auth):
 * - the desktop/server clients present the SAME `X-Session-Token`
 *   header the BFF presents on every HTTP call;
 * - the BROWSER (whose only credential is the httpOnly web-origin
 *   cookie — ADR-0003) presents the ONE-TIME, 60-second ticket minted
 *   through the BFF at POST /api/v1/ux/realtime/ticket — the ticket
 *   derives from the caller's own validated session, authorizes nothing
 *   but the handshake, and dies at first use;
 * - the gateway then re-resolves the FULL session exactly as the HTTP
 *   plane does (SessionService.validate + the user row + the ACTIVE
 *   membership's tenant) — anonymous/deactivated/tenant-less handshakes
 *   are refused with close code 4001 and the client degrades to the
 *   polling fallback (the phase doc's own law: the app stays
 *   functional behind restrictive proxies).
 *
 * THE FRAME CONTRACT: one JSON object per send, `{ type, data }` —
 * server-originated: `hello` (the session + presence snapshot + the
 * cursor seed), `presence` (the tenant room's join/leave diffs),
 * `notification` (the realtime delivery plane), `bulk-progress` (PP-31
 * the long-operation pushes), `resumed` (PP-30 the replay window);
 * client-originated (the ws adapter's `{ event, data }` envelope):
 * `ping`, `resume { cursor }`.
 *
 * THE ROOM LAW: every connection joins exactly ONE tenant room (the
 * session's ACTIVE membership tenant — the same scoping the HTTP GUC
 * enforces); presence is EPHEMERAL (the hub's in-memory registry,
 * never persisted — the plan's own law).
 */

const log = childLogger({ module: "realtime-gateway" });

interface ConnectionIdentity {
  readonly connectionId: string;
  readonly tenantId: string;
  readonly userId: string;
}

@WebSocketGateway({ path: "/realtime" })
export class RealtimeGateway implements OnModuleDestroy {
  private readonly hub = getRealtimeHub();
  private readonly sessions = new SessionService();
  private readonly tickets = getRealtimeTicketStore();
  /** client → the connection's identity (the room law's own registry). */
  private readonly identities = new WeakMap<WebSocket, ConnectionIdentity>();

  /** The presence broadcasts ride the hub's own listener plane. */
  private readonly presenceUnsubscribe = this.hub.onPresence((tenantId, members) => {
    this.hub.broadcast(tenantId, { type: "presence", data: { members } });
  });

  onModuleDestroy(): void {
    // The hub outlives the gateway (the bridge keeps it); only the
    // gateway's own listener plane detaches.
    this.presenceUnsubscribe();
  }

  /** THE HANDSHAKE — session-authenticated, tenant-scoped, fail-closed. */
  async handleConnection(client: WebSocket, request: IncomingMessage): Promise<void> {
    try {
      const identity = await this.resolveHandshake(request);
      if (identity === undefined) {
        client.close(4001, "unauthenticated");
        return;
      }
      const connection = this.hub.register(client, {
        tenantId: identity.tenantId,
        userId: identity.userId,
        fullName: identity.fullName,
      });
      this.identities.set(client, {
        connectionId: connection.connectionId,
        tenantId: identity.tenantId,
        userId: identity.userId,
      });
      // The hello frame: the connection's own identity + the room's
      // presence snapshot + the cursor seed (the resume key — the
      // client persists it locally and replays from it).
      client.send(
        JSON.stringify({
          type: "hello",
          data: {
            userId: identity.userId,
            tenantId: identity.tenantId,
            presence: this.hub.presenceSnapshot(identity.tenantId),
            cursor: new Date().toISOString(),
          },
        }),
      );
      // The join diff reaches the room (this member included — the
      // hello's own snapshot above is the same truth).
      this.hub.emitPresence(identity.tenantId);
    } catch (error) {
      log.warn({ err: error }, "realtime handshake failed (client refused)");
      client.close(4001, "unauthenticated");
    }
  }

  /** The leave side of presence (the disconnect's own diff). */
  handleDisconnect(client: WebSocket): void {
    const identity = this.identities.get(client);
    if (identity === undefined) {
      return;
    }
    const connection = this.hub.deregister(identity.connectionId);
    if (connection !== undefined) {
      this.hub.emitPresence(connection.tenantId);
    }
  }

  /** The keepalive — the client's own liveness probe. */
  @SubscribeMessage("ping")
  async onPing(): Promise<{ type: string; data: { at: string } }> {
    return { type: "pong", data: { at: new Date().toISOString() } };
  }

  /**
   * THE RESUME-AFTER-RECONNECT REPLAY (PP-30): the client's cursor —
   * the created_at watermark of the last frame it holds — replays the
   * missed window from the notifications table (the 0226 index's own
   * ordered scan); the client deduplicates by id (the dedupe_key law).
   */
  @SubscribeMessage("resume")
  async onResume(client: WebSocket, data: unknown): Promise<void> {
    const identity = this.identities.get(client);
    if (identity === undefined) {
      return;
    }
    const cursor =
      typeof data === "object" && data !== null && "cursor" in data
        ? (data as { cursor?: unknown }).cursor
        : undefined;
    const cursorIso =
      typeof cursor === "string" && !Number.isNaN(Date.parse(cursor)) ? cursor : null;
    let rows: readonly ResumeRow[] = [];
    try {
      rows = await resumeAfterCursor(identity.tenantId, identity.userId, cursorIso);
    } catch (error) {
      log.warn({ err: error }, "realtime resume replay failed (the client refetches)");
    }
    // The replay window rides the SAME frame shape as the live pushes —
    // one frame per row, oldest first (the created_at order the client
    // folds under the cursor law), then the terminal ack.
    for (const row of [...rows].reverse()) {
      client.send(JSON.stringify({ type: "notification", data: { row } }));
    }
    client.send(
      JSON.stringify({ type: "resumed", data: { count: rows.length, cursor: cursorIso } }),
    );
  }

  /**
   * THE HANDSHAKE RESOLUTION (the same session plane as HTTP — the
   * SessionMiddleware's own sequence, on the upgrade request): the
   * X-Session-Token header first (the BFF/desktop shape), then the
   * one-time ticket (the browser shape). The ACTIVE membership's
   * tenant resolves the room — a session with no active tenant never
   * joins one (the HTTP plane's own refusal law).
   */
  private async resolveHandshake(
    request: IncomingMessage,
  ): Promise<
    | { tenantId: string; userId: string; fullName: string; sessionId: string }
    | undefined
  > {
    const headerToken = request.headers["x-session-token"];
    let sessionId: string | undefined;
    let userId: string | undefined;
    let tenantId: string | null | undefined;
    if (typeof headerToken === "string" && headerToken !== "") {
      const validation = await this.sessions.validate(headerToken).catch(() => undefined);
      if (validation === undefined) {
        return undefined;
      }
      sessionId = validation.sessionId;
      userId = validation.userId;
      tenantId = validation.activeTenantId;
    } else {
      const url = new URL(request.url ?? "/", "http://localhost");
      const ticket = url.searchParams.get("ticket");
      if (ticket === null) {
        return undefined;
      }
      const consumed = this.tickets.consume(ticket);
      if (consumed === undefined) {
        return undefined;
      }
      sessionId = consumed.sessionId;
      userId = consumed.userId;
      tenantId = consumed.tenantId;
    }
    if (sessionId === undefined || userId === undefined || tenantId === undefined || tenantId === null) {
      return undefined;
    }
    const user = await identityStore.findUserById(userId).catch(() => undefined);
    if (user === undefined || user.status === "DEACTIVATED") {
      return undefined;
    }
    // The tenant law: the ACTIVE membership holds the room (a suspended
    // membership or tenant never joins — the HTTP floors' own letter).
    const options = await identityStore
      .membershipOptions(userId)
      .catch(() => [] as identityStore.MembershipOption[]);
    const membership = options.find(
      (option) =>
        option.tenantId === tenantId &&
        option.membershipStatus === "ACTIVE" &&
        option.tenantStatus === "ACTIVE",
    );
    if (membership === undefined) {
      return undefined;
    }
    return { tenantId, userId, fullName: user.fullName, sessionId };
  }
}
