import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";

import { identityOf } from "../../../infra/context/session-context";
import { ScimPatchUnsupportedError, ScimSchemaInvalidError } from "../domain/scim-errors";
import { ScimProvisioningService, type ScimProvisionedUser } from "../application/scim-provisioning-service";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): THE SCIM 2.0
 * PLANE (RFC 7644) — the provisioning surface the enterprise IdP drives:
 *
 * - POST   /scim/v2/Users — the create (201 + Location per RFC 7644 §3.3);
 * - GET    /scim/v2/Users — the list (the ListResponse §3.4.2 + the
 *   `userName eq "…"` / `active eq true|false` filter subset — the closed
 *   grammar this wave ships, disclosed in ServiceProviderConfig);
 * - GET    /scim/v2/Users/:id — the resource read (A7 parity: unknown and
 *   foreign ids render the IDENTICAL 404 — no existence oracle);
 * - PATCH  /scim/v2/Users/:id — the closed patch set (active · userName ·
 *   name.givenName · name.familyName — RFC 7644 §3.5.2's PatchOp shape
 *   translated at the seam; `active: false` is the honest deactivate);
 * - DELETE /scim/v2/Users/:id — the deactivate (RFC 7644's own terminal —
 *   204, the row survives, the memberships go REVOKED, the sessions die);
 * - GET    /scim/v2/Groups — the READ surface over the tenant's configured
 *   group→role rules (the settings plane's own vocabulary rendered as
 *   Group resources — the rules are NEVER SCIM-mutated);
 * - GET    /scim/v2/ServiceProviderConfig — the RFC 7644 §4 discovery
 *   document (the honest capability statement: the closed patch set, the
 *   filter subset, no bulk, no sort, no changePassword).
 *
 * THE BEARER PLANE (D-05/D-20): every request arrives through the SCIM
 * auth middleware — the presented token IS the credential (NEVER a
 * session, NEVER PUBLIC_ROUTES — the 055 public-api middleware's class).
 * The synthetic principal carries the resolved tenant (RLS preserved);
 * the audit actor is the TOKEN's own id (never a fabricated user).
 *
 * THE WIRE LAW: this plane renders SCIM resources verbatim (the RFC's own
 * shapes — User §4.1, Group §4.2, ListResponse §3.4.2) — NEVER the
 * platform envelope; the errors ride the SCIM error envelope §3.12 (the
 * error filter's own /scim/v2 branch). Idempotency-exempt per the
 * credential-plane class (the 055 letter). This controller NEVER posts
 * (ledger-free by design — the red line §6.3).
 */

const SCIM_USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User";
const SCIM_GROUP_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:Group";
const SCIM_LIST_RESPONSE_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:ListResponse";
const SCIM_SERVICE_PROVIDER_SCHEMA =
  "urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig";
const SCIM_ERROR_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:Error";
const SCIM_PATCH_OP_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:PatchOp";

/** The create face (RFC 7644 §4.1's closed shape: userName + name + active
 * + externalId + the enterprise `groups` extension the provisioning rules
 * consume — the IdP's group memberships at creation). */
const createUserSchema = z.object({
  userName: z.string().min(3).max(320),
  active: z.boolean().default(true),
  externalId: z.string().min(1).max(200).nullish(),
  name: z
    .object({
      givenName: z.string().min(1).max(200).nullish(),
      familyName: z.string().min(1).max(200).nullish(),
    })
    .nullish(),
  groups: z.array(z.string().min(1).max(200)).max(50).default([]),
});

/** RFC 7644 §3.5.2's PatchOp array — the closed path set translated at the
 * seam (anything else refuses TYPED, never a silent ignore). */
const patchUserSchema = z.object({
  Operations: z
    .array(
      z.object({
        op: z.literal("replace"),
        path: z.string().min(1).max(120),
        value: z.union([z.string(), z.boolean()]),
      }),
    )
    .min(1)
    .max(20),
});

function renderUser(user: ScimProvisionedUser): Record<string, unknown> {
  return {
    schemas: [SCIM_USER_SCHEMA],
    id: user.id,
    userName: user.userName,
    externalId: user.externalId,
    name: {
      givenName: user.givenName,
      familyName: user.familyName,
    },
    active: user.active,
    groups: user.groups.map((displayName) => ({ display: displayName })),
    meta: { resourceType: "User" },
  };
}

@Controller("scim/v2")
export class ScimController {
  constructor(
    @Inject(ScimProvisioningService) private readonly provisioning: ScimProvisioningService,
  ) {}

  /** The resolved tenant + the token actor (the synthetic principal's own
   * faces — the middleware set them; a missing identity is the 401 class
   * the guard already refused upstream). */
  private tenantOf(request: Request): string {
    const identity = identityOf(request);
    if (identity === undefined || identity.activeTenantId === null) {
      throw new ScimSchemaInvalidError("(request)", "the scim principal carries no tenant");
    }
    return identity.activeTenantId;
  }

  /** THE AUDIT ACTOR (the 055 key-principal class): the audit trails
   * carry the TOKEN's own id — never a fabricated user. */
  private actorOf(request: Request): string {
    const identity = identityOf(request);
    return identity?.userId ?? "scim-token";
  }

  /** GET /scim/v2/ServiceProviderConfig — RFC 7644 §4's discovery document
   * (the honest capability statement — the closed sets disclosed). */
  @Get("ServiceProviderConfig")
  @HttpCode(HttpStatus.OK)
  serviceProviderConfig(): Record<string, unknown> {
    return {
      schemas: [SCIM_SERVICE_PROVIDER_SCHEMA],
      patch: { supported: true },
      bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
      filter: { supported: true, maxResults: 200 },
      changePassword: { supported: false },
      sort: { supported: false },
      etag: { supported: false },
      authenticationSchemes: [
        {
          type: "oauthbearertoken",
          name: "SCIM Bearer Token",
          description:
            "The tenant's SCIM token presented as `Authorization: Bearer erp_scim_…` (issued and rotated in the token console).",
        },
      ],
      meta: { resourceType: "ServiceProviderConfig" },
    };
  }

  /** POST /scim/v2/Users — the create (201 + the Location header, RFC 7644
   * §3.3's own letter). */
  @Post("Users")
  @HttpCode(HttpStatus.CREATED)
  async create(@Req() request: Request, @Res({ passthrough: true }) response: Response,
    @Body() body: unknown): Promise<Record<string, unknown>> {
    const tenantId = this.tenantOf(request);
    const actor = this.actorOf(request);
    const input = createUserSchema.parse(body);
    const user = await this.provisioning.createUser(actor, tenantId, {
      userName: input.userName,
      givenName: input.name?.givenName ?? null,
      familyName: input.name?.familyName ?? null,
      active: input.active,
      externalId: input.externalId ?? null,
      groups: input.groups,
    });
    response.setHeader("Location", `/scim/v2/Users/${user.id}`);
    return renderUser(user);
  }

  /** GET /scim/v2/Users — the ListResponse (§3.4.2) with the closed filter
   * subset: `userName eq "…"` and `active eq true|false` (the exact forms
   * the provisioning IdPs actually send — anything else refuses TYPED,
   * never a silently-widened grammar). */
  @Get("Users")
  @HttpCode(HttpStatus.OK)
  async list(@Req() request: Request, @Query() query: unknown): Promise<Record<string, unknown>> {
    const tenantId = this.tenantOf(request);
    const parsed = z
      .object({
        filter: z.string().min(3).max(500).optional(),
        startIndex: z.coerce.number().int().min(1).max(10_000).optional(),
        count: z.coerce.number().int().min(1).max(200).optional(),
      })
      .parse(query);
    let filter: { active?: boolean; userName?: string } = {};
    if (parsed.filter !== undefined) {
      const userNameMatch = /^userName\s+eq\s+"([^"]{3,320})"$/.exec(parsed.filter);
      const activeMatch = /^active\s+eq\s+(true|false)$/.exec(parsed.filter);
      if (userNameMatch !== null) {
        filter = { userName: userNameMatch[1] };
      } else if (activeMatch !== null) {
        filter = { active: activeMatch[1] === "true" };
      } else {
        throw new ScimSchemaInvalidError(
          "filter",
          'the closed filter subset is `userName eq "…"` or `active eq true|false`',
        );
      }
    }
    const result = await this.provisioning.listUsers(tenantId, {
      active: filter.active,
      count: parsed.count,
      startIndex: parsed.startIndex,
    });
    const users = filter.userName === undefined ? result.users : result.users.filter((u) => u.userName === filter.userName);
    return {
      schemas: [SCIM_LIST_RESPONSE_SCHEMA],
      totalResults: users.length,
      startIndex: parsed.startIndex ?? 1,
      itemsPerPage: users.length,
      Resources: users.map(renderUser),
    };
  }

  /** GET /scim/v2/Users/:id — the resource read (A7 parity at the resource
   * plane: unknown and foreign ids render the IDENTICAL 404). */
  @Get("Users/:id")
  @HttpCode(HttpStatus.OK)
  async get(@Req() request: Request, @Param("id") id: string): Promise<Record<string, unknown>> {
    const tenantId = this.tenantOf(request);
    const user = await this.provisioning.getUser(tenantId, id);
    return renderUser(user);
  }

  /** PATCH /scim/v2/Users/:id — the closed patch set (RFC 7644 §3.5.2's
   * PatchOp translated at the seam: active · userName · name.givenName ·
   * name.familyName — anything else refuses TYPED). */
  @Patch("Users/:id")
  @HttpCode(HttpStatus.OK)
  async patch(@Req() request: Request, @Param("id") id: string,
    @Body() body: unknown): Promise<Record<string, unknown>> {
    const tenantId = this.tenantOf(request);
    const actor = this.actorOf(request);
    const input = patchUserSchema.parse(body);
    const patch: {
      active?: boolean;
      userName?: string;
      givenName?: string;
      familyName?: string;
    } = {};
    for (const operation of input.Operations) {
      switch (operation.path) {
        case "active":
          if (typeof operation.value !== "boolean") {
            throw new ScimSchemaInvalidError("active", "the value must be a boolean");
          }
          patch.active = operation.value;
          break;
        case "userName":
          if (typeof operation.value !== "string") {
            throw new ScimSchemaInvalidError("userName", "the value must be a string");
          }
          patch.userName = operation.value;
          break;
        case "name.givenName":
          if (typeof operation.value !== "string") {
            throw new ScimSchemaInvalidError("name.givenName", "the value must be a string");
          }
          patch.givenName = operation.value;
          break;
        case "name.familyName":
          if (typeof operation.value !== "string") {
            throw new ScimSchemaInvalidError("name.familyName", "the value must be a string");
          }
          patch.familyName = operation.value;
          break;
        default:
          throw new ScimPatchUnsupportedError(operation.path);
      }
    }
    const user = await this.provisioning.patchUser(actor, tenantId, id, patch);
    return renderUser(user);
  }

  /** DELETE /scim/v2/Users/:id — RFC 7644's deactivate terminal (204; the
   * row survives, the memberships go REVOKED, the sessions die — the same
   * honest terminal the admin console rides). */
  @Delete("Users/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async deactivate(@Req() request: Request, @Param("id") id: string): Promise<void> {
    const tenantId = this.tenantOf(request);
    const actor = this.actorOf(request);
    await this.provisioning.patchUser(actor, tenantId, id, { active: false });
  }

  /** GET /scim/v2/Groups — the READ surface over the tenant's configured
   * group→role rules (the settings plane's own vocabulary — the rules are
   * NEVER SCIM-mutated; the register read is the settings screen's own
   * act). */
  @Get("Groups")
  @HttpCode(HttpStatus.OK)
  async groups(@Req() request: Request): Promise<Record<string, unknown>> {
    const tenantId = this.tenantOf(request);
    const rules = await this.provisioning.listGroups(tenantId);
    return {
      schemas: [SCIM_LIST_RESPONSE_SCHEMA],
      totalResults: rules.length,
      startIndex: 1,
      itemsPerPage: rules.length,
      Resources: rules.map((rule) => ({
        schemas: [SCIM_GROUP_SCHEMA],
        id: rule.id,
        displayName: rule.displayName,
        meta: { resourceType: "Group" },
      })),
    };
  }
}

export const SCIM_SCHEMA_URNS = {
  user: SCIM_USER_SCHEMA,
  group: SCIM_GROUP_SCHEMA,
  listResponse: SCIM_LIST_RESPONSE_SCHEMA,
  serviceProviderConfig: SCIM_SERVICE_PROVIDER_SCHEMA,
  error: SCIM_ERROR_SCHEMA,
  patchOp: SCIM_PATCH_OP_SCHEMA,
} as const;
