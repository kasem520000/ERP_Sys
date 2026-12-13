/**
 * PHASE-057 (W-127 — T-12, CR-27; D-10 of the master plan): the saved-view
 * service — the per-user named URL-filter sets (private by default,
 * explicitly shareable).
 *
 * THE LAWS:
 *
 * 1. THE VIEW NEVER WRITES THE BOARD (D-10): a view is a named set of URL
 *    filter params for a list surface (a dotted surface key) or a builder
 *    report (builder:<definition id>); applying navigates with the params —
 *    the DATA-SLOT boards stay verbatim renders. The service stores the
 *    object verbatim and never interprets it (the DB's own jsonb-object
 *    CHECK is the shape law; the surface-key regex is the 0176 CHECK
 *    re-expressed at the seam — additive-only, never narrowed).
 * 2. THE PER-USER ISOLATION (acceptance #6): every read is the caller's
 *    OWN rows plus the surface's explicitly shared rows — another user's
 *    private row is never visible (the seam's own WHERE; the tenant axis
 *    is the RLS policy's). The register's tenant isolation rides the
 *    identity-isolation spec's OWN_ROW/MISMATCHED_INSERT proofs (W-117).
 * 3. THE OWNERSHIP GATE (the honest no-oracle reading): an unknown view
 *    AND another user's PRIVATE view render the IDENTICAL 404 (an
 *    invisible row is a nonexistent row); another user's SHARED view is
 *    visible in the register but NEVER modifiable or deletable — the
 *    typed 403 owns the honest distinction.
 * 4. THE EXPLICIT SHARE: shared defaults to false (private by default);
 *    the share is an explicit act of the owner (the flag flip), never a
 *    side effect of any other write.
 * 5. THE CLOSED CATALOG AT THE BUILDER SEAM: a builder:<definition id>
 *    surface key must resolve on the definitions register (the W-124
 *    dashboard closed-catalog law — a view never pins a dead report);
 *    a dotted list-surface key is shape-checked only (the surface's own
 *    gates own the reachability — the view only writes URLs).
 */

import { generateUuidV7, DomainError } from "@erp/domain-core";
import { z } from "zod";

import type { BuilderService } from "./builder-service";
import * as store from "../infrastructure/analytics.store";

/** The surface-key law — the 0176 CHECK verbatim (a list surface's dotted
 * key or builder:<definition id>; shape-checked, additive-only). */
const VIEW_SURFACE_KEY_PATTERN = "^(builder:[0-9a-f-]{36}|[a-z][a-z0-9_.]{1,63})$";

/** The builder-report surface prefix (the definition-id binding). */
const BUILDER_SURFACE_PREFIX = "builder:";

export const createViewSchema = z
  .object({
    surfaceKey: z.string().min(1).max(72).regex(new RegExp(VIEW_SURFACE_KEY_PATTERN)),
    name: z.string().min(1).max(120),
    /** The named URL-filter set (a jsonb object — the DB's own shape law;
     * the service never interprets the params, the view only writes URLs). */
    filters: z.record(z.string(), z.unknown()),
    /** Private by default (D-10) — the explicit share is the owner's act. */
    shared: z.boolean().optional(),
    /** PHASE-062 (W-213 — T-05, D-06): THE COLUMN-CHOOSER STATE — the
     * per-list hidden/order map (columnId → state), stored verbatim in
     * report_views.columns (the 0221 column); never interpreted. */
    columns: z.record(z.string(), z.unknown()).optional(),
    /** PHASE-062 (W-213 — T-05, D-06): THE MULTI-COLUMN SORT ORDER — the
     * ordered (columnId, direction) entries riding report_views.sort
     * (the 0221 column; ≤ 10 entries — the DataTable's own interactive
     * multi-sort shape). */
    sort: z
      .array(
        z
          .object({ columnId: z.string().min(1).max(80), direction: z.enum(["asc", "desc"]) })
          .strict(),
      )
      .max(10)
      .optional(),
    /** PHASE-062 (W-213 — T-05, D-06): THE DEFAULT-VIEW FLAG — the
     * applied-on-entry view (ONE per (user, surface) — the one-default
     * law cleared server-side in the same UoW). */
    isDefault: z.boolean().optional(),
  })
  .strict();

export const updateViewSchema = z
  .object({
    name: z.string().min(1).max(120).optional(),
    filters: z.record(z.string(), z.unknown()).optional(),
    shared: z.boolean().optional(),
    columns: z.record(z.string(), z.unknown()).optional(),
    sort: z
      .array(
        z
          .object({ columnId: z.string().min(1).max(80), direction: z.enum(["asc", "desc"]) })
          .strict(),
      )
      .max(10)
      .optional(),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const listViewsQuerySchema = z.object({
  surfaceKey: z.string().min(1).max(72),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export class ViewNotFoundError extends DomainError {
  constructor() {
    // The IDENTICAL shape for the unknown and the invisible-private (the
    // no-existence-oracle discipline at the ownership seam).
    super(
      "analytics/view-not-found",
      "The saved view does not exist (unknown, or another user's private view).",
      {},
    );
  }
}

export class ViewNotOwnedError extends DomainError {
  constructor() {
    super(
      "analytics/view-not-owned",
      "The saved view is another user's shared view — only the owner may change or delete it.",
      {},
    );
  }
}

export class ViewNameExistsError extends DomainError {
  constructor() {
    super(
      "analytics/view-name-exists",
      "A saved view with this name already exists on this surface.",
      {},
    );
  }
}

/** 23505 = unique_violation (PostgreSQL SQLSTATE); unwraps driver causes
 * (the bom-service helper — the uq_report_views_tenant_user_surface_name
 * race backstop). */
function isUniqueViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate !== null && candidate !== undefined; depth += 1) {
    if (typeof candidate === "object" && (candidate as { code?: string }).code === "23505") {
      return true;
    }
    candidate = (candidate as { cause?: unknown }).cause;
  }
  return false;
}

/** The register's wire row — the caller's ownership flag rides the render
 * (own vs shared-of-another), never an exposure concern (the row carries
 * the owner's user id — the same register shape the schedules carry).
 *
 * PHASE-062 (W-213 — T-05, D-06): the row extends with the list plane —
 * columns (the column-chooser state) · sort (the multi-column order) ·
 * isDefault (the applied-on-entry flag). */
export interface SavedView {
  readonly id: string;
  readonly userId: string;
  readonly surfaceKey: string;
  readonly name: string;
  readonly filters: Record<string, unknown>;
  readonly shared: boolean;
  readonly columns: Record<string, unknown>;
  readonly sort: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
  readonly isDefault: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

function toView(row: store.SavedViewRow): SavedView {
  return {
    id: row.id,
    userId: row.userId,
    surfaceKey: row.surfaceKey,
    name: row.name,
    filters: row.filters,
    shared: row.shared,
    columns: row.columns,
    sort: row.sort,
    isDefault: row.isDefault,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

export class ViewService {
  constructor(private readonly builder: BuilderService) {}

  /**
   * THE CREATE (the closed catalog at the builder seam): a
   * builder:<definition id> surface must resolve on the definitions
   * register (a view never pins a dead report); a dotted list key is
   * shape-checked only (the surface's own gates own the reachability).
   * The name's uniqueness rides the register's own 4-column unique (the
   * pre-checked message, the 23505 race backstop).
   *
   * PHASE-062 (W-213 — T-05, D-06): the create carries the list plane —
   * columns/sort stored verbatim; isDefault=true clears the caller's
   * other defaults on the surface FIRST (the ONE-DEFAULT LAW: exactly
   * one default per (user, surface), both writes in the same ambient
   * UoW — never two defaults coexisting).
   */
  async createView(input: {
    surfaceKey: string;
    name: string;
    filters: Record<string, unknown>;
    shared: boolean;
    columns?: Record<string, unknown>;
    sort?: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
    isDefault?: boolean;
    actorId: string;
  }): Promise<SavedView> {
    if (input.surfaceKey.startsWith(BUILDER_SURFACE_PREFIX)) {
      // The closed-catalog law (the W-124 dashboard precedent): the
      // definition must resolve — the builder's own typed not-found.
      await this.builder.getDefinition(
        input.surfaceKey.slice(BUILDER_SURFACE_PREFIX.length),
      );
    }
    if (input.isDefault === true) {
      await store.clearDefaultViews({
        userId: input.actorId,
        surfaceKey: input.surfaceKey,
      });
    }
    try {
      return toView(
        await store.insertView({
          id: generateUuidV7(),
          userId: input.actorId,
          surfaceKey: input.surfaceKey,
          name: input.name,
          filters: input.filters,
          shared: input.shared,
          columns: input.columns,
          sort: input.sort,
          isDefault: input.isDefault ?? false,
        }),
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        // uq_report_views_tenant_user_surface_name — the honest duplicate
        // refusal (never a silent overwrite).
        throw new ViewNameExistsError();
      }
      throw error;
    }
  }

  /** The per-user isolation read: the caller's own rows plus the surface's
   * explicitly shared rows — another user's private row never joins. */
  async listViews(input: {
    surfaceKey: string;
    actorId: string;
    limit: number;
  }): Promise<SavedView[]> {
    return (
      await store.listViews({
        surfaceKey: input.surfaceKey,
        userId: input.actorId,
        limit: input.limit,
      })
    ).map(toView);
  }

  /**
   * THE OWNERSHIP GATE (the update seam): unknown or private-of-another →
   * the IDENTICAL 404 (an invisible row is a nonexistent row); a shared
   * view of another user → the typed 403 (visible, never modifiable);
   * the owner's own row updates (the version bumps — never last-write-
   * wins without the honest race backstop below).
   *
   * PHASE-062 (W-213 — T-05, D-06): the patch carries the list plane
   * (columns/sort/isDefault); the ONE-DEFAULT LAW clears the caller's
   * other defaults on the SAME surface first (the existing row's own
   * surface — both writes in the same ambient UoW).
   */
  async updateView(
    viewId: string,
    patch: {
      name?: string;
      filters?: Record<string, unknown>;
      shared?: boolean;
      columns?: Record<string, unknown>;
      sort?: ReadonlyArray<{ columnId: string; direction: "asc" | "desc" }>;
      isDefault?: boolean;
    },
    actorId: string,
  ): Promise<SavedView> {
    const existing = await this.requireOwnView(viewId, actorId);
    if (patch.isDefault === true) {
      await store.clearDefaultViews({
        userId: actorId,
        surfaceKey: existing.surfaceKey,
      });
    }
    try {
      const updated = await store.updateView(viewId, patch);
      if (updated === undefined) {
        throw new ViewNotFoundError();
      }
      return toView(updated);
    } catch (error) {
      // The rename may race another owner write onto the same 4-column
      // unique — the honest duplicate refusal, never a silent overwrite.
      if (isUniqueViolation(error)) {
        throw new ViewNameExistsError();
      }
      throw error;
    }
  }

  /** THE DELETE (the owner's own act only — the same ownership gate). */
  async deleteView(viewId: string, actorId: string): Promise<void> {
    await this.requireOwnView(viewId, actorId);
    const removed = await store.deleteView(viewId);
    if (!removed) {
      throw new ViewNotFoundError();
    }
  }

  /** The ownership gate's own read (the no-oracle floor at the seam). */
  private async requireOwnView(
    viewId: string,
    actorId: string,
  ): Promise<store.SavedViewRow> {
    const existing = await store.findViewById(viewId);
    if (existing === undefined) {
      throw new ViewNotFoundError();
    }
    if (existing.userId !== actorId) {
      // A shared view of another user is VISIBLE in the register but never
      // modifiable — the typed 403; a PRIVATE view of another user is
      // invisible — the IDENTICAL 404 (no existence oracle).
      if (existing.shared) {
        throw new ViewNotOwnedError();
      }
      throw new ViewNotFoundError();
    }
    return existing;
  }
}
