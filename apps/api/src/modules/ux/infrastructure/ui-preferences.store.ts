/**
 * PHASE-062 (W-210 — T-02, D-03): THE UI PREFERENCES STORE — the ONLY
 * writer of `user_ui_preferences` (the 0220 register): the per-user
 * self-plane (theme/numerals/density/landing/sidebar/tour). Every
 * statement runs in the caller's ambient tenant UoW (the
 * stores-before-pattern); the 0220 RLS grants enforce the tenant
 * isolation and the SERVICE narrows to the caller's OWN row (the
 * report_views precedent — the per-user isolation rides the seam over
 * the tenant RLS floor, never a second RLS plane).
 *
 * THE UPSERT LAW: exactly ONE row per user (uq_user_ui_preferences_user)
 * — the writes are upserts on user_id; a second row can never exist.
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("ui preferences access requires an ambient tenant scope");
  }
  return context.tx;
}

export type UiTheme = "light" | "dark" | "system";
export type UiNumerals = "western" | "arabic-indic";
export type UiDensity = "comfortable" | "compact";
/** PHASE-063 (W-232 — T-02, D-02): the calendar rendering preference
 * (the 0229 additive column — 'gregorian' | 'hijri' | 'dual', the
 * column's own DEFAULT 'dual'). */
export type UiCalendar = "gregorian" | "hijri" | "dual";

export interface UserUiPreferencesRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly theme: UiTheme;
  readonly numerals: UiNumerals;
  readonly density: UiDensity;
  readonly calendar: UiCalendar;
  readonly defaultLanding: string | null;
  readonly sidebarOrder: ReadonlyArray<string>;
  readonly tourStates: Record<string, unknown>;
  readonly updatedAt: string;
}

const SELECT_COLUMNS = sql`theme, numerals, density, calendar, default_landing AS "defaultLanding",
  sidebar_order AS "sidebarOrder", tour_states AS "tourStates",
  updated_at AS "updatedAt"`;

const DEFAULTS: UserUiPreferencesRow = {
  theme: "system",
  numerals: "western",
  density: "comfortable",
  calendar: "dual",
  defaultLanding: null,
  sidebarOrder: [],
  tourStates: {},
  updatedAt: "",
};

/** The caller's own row — the defaults when none exists yet (the row is
 * born on the FIRST write; the read never fabricates a DB row). */
export async function readForUser(userId: string): Promise<UserUiPreferencesRow> {
  const rows = await tenantTx().execute<UserUiPreferencesRow>(sql`
    SELECT ${SELECT_COLUMNS}
      FROM user_ui_preferences
     WHERE user_id = ${userId}
     LIMIT 1`);
  const row = rows.rows[0];
  if (row === undefined) {
    return { ...DEFAULTS, updatedAt: "" };
  }
  return {
    ...row,
    sidebarOrder: Array.isArray(row.sidebarOrder) ? row.sidebarOrder : [],
    tourStates: tourStatesIsRecord(row.tourStates) ? row.tourStates : {},
  };
}

function tourStatesIsRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export interface UpdateUserUiPreferencesInput {
  readonly userId: string;
  readonly theme?: UiTheme;
  readonly numerals?: UiNumerals;
  readonly density?: UiDensity;
  readonly calendar?: UiCalendar;
  readonly defaultLanding?: string | null;
  readonly sidebarOrder?: ReadonlyArray<string>;
  readonly tourStates?: Record<string, unknown>;
}

/** The upsert: ON CONFLICT (user_id) — exactly one row per user, ever. */
export async function upsertForUser(input: UpdateUserUiPreferencesInput): Promise<UserUiPreferencesRow> {
  const theme = input.theme ?? DEFAULTS.theme;
  const numerals = input.numerals ?? DEFAULTS.numerals;
  const density = input.density ?? DEFAULTS.density;
  const calendar = input.calendar ?? DEFAULTS.calendar;
  const defaultLanding = input.defaultLanding === undefined ? null : input.defaultLanding;
  const sidebarOrder = JSON.stringify(input.sidebarOrder ?? DEFAULTS.sidebarOrder);
  const tourStates = JSON.stringify(input.tourStates ?? DEFAULTS.tourStates);
  const rows = await tenantTx().execute<UserUiPreferencesRow>(sql`
    INSERT INTO user_ui_preferences (id, tenant_id, user_id, theme, numerals, density, calendar,
      default_landing, sidebar_order, tour_states)
    VALUES (gen_random_uuid(), (SELECT tenant_id FROM users WHERE id = ${input.userId}), ${input.userId},
      ${theme}::text, ${numerals}::text, ${density}::text, ${calendar}::text, ${defaultLanding},
      ${sidebarOrder}::jsonb, ${tourStates}::jsonb)
    ON CONFLICT (user_id) DO UPDATE SET
      theme = EXCLUDED.theme,
      numerals = EXCLUDED.numerals,
      density = EXCLUDED.density,
      calendar = EXCLUDED.calendar,
      default_landing = EXCLUDED.default_landing,
      sidebar_order = EXCLUDED.sidebar_order,
      tour_states = EXCLUDED.tour_states,
      updated_at = now(),
      version = user_ui_preferences.version + 1
    RETURNING ${SELECT_COLUMNS}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("ui preferences upsert returned no row");
  }
  return row;
}
