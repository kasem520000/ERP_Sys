/**
 * PHASE-062 (W-210 — T-02, D-03): THE UI PREFERENCES SERVICE — the
 * self-plane's validation floor: the enum shapes (theme/numerals/
 * density), the landing route shape (a nav route key), the sidebar
 * order (an array of nav item ids, ≤ 100), the tour states (a flat
 * record of completion stamps, ≤ 50 keys). THE OWN-ROW LAW: the userId
 * comes from the SESSION, never the body — a user can only read/write
 * their own row (the intersection with the store's WHERE user_id).
 */
import { Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import * as store from "../infrastructure/ui-preferences.store";

export class UiPreferencesInvalidError extends DomainError {
  constructor(message: string) {
    super("UI_PREFERENCES_INVALID", message);
  }
}

const THEMES: ReadonlySet<string> = new Set(["light", "dark", "system"]);
const NUMERALS: ReadonlySet<string> = new Set(["western", "arabic-indic"]);
const DENSITIES: ReadonlySet<string> = new Set(["comfortable", "compact"]);
const ROUTE_KEY = /^[a-z][a-z0-9._-]{0,79}$/;

function isTheme(value: unknown): value is store.UiTheme {
  return typeof value === "string" && THEMES.has(value);
}

function isNumerals(value: unknown): value is store.UiNumerals {
  return typeof value === "string" && NUMERALS.has(value);
}

function isDensity(value: unknown): value is store.UiDensity {
  return typeof value === "string" && DENSITIES.has(value);
}

/** PHASE-063 (W-232 — T-02, D-02): the calendar preference's enum
 * floor (the 0229 CHECK constraint's own vocabulary — 'julian' and any
 * other member refuse typed, never a silent default). */
const CALENDARS: ReadonlySet<string> = new Set(["gregorian", "hijri", "dual"]);

function isCalendar(value: unknown): value is store.UiCalendar {
  return typeof value === "string" && CALENDARS.has(value);
}

export interface UiPreferencesView {
  readonly theme: store.UiTheme;
  readonly numerals: store.UiNumerals;
  readonly density: store.UiDensity;
  /** PHASE-063 (W-232 — T-02, D-02): the calendar rendering preference
   * ('gregorian' | 'hijri' | 'dual'; DEFAULT 'dual' — the dual-calendar
   * display is the phase's own letter; a DISPLAY layer only, the
   * fiscal periods stay Gregorian). */
  readonly calendar: store.UiCalendar;
  readonly defaultLanding: string | null;
  readonly sidebarOrder: ReadonlyArray<string>;
  readonly tourStates: Record<string, unknown>;
}

export async function readPreferences(userId: string): Promise<UiPreferencesView> {
  const row = await store.readForUser(userId);
  return {
    theme: row.theme,
    numerals: row.numerals,
    density: row.density,
    calendar: row.calendar,
    defaultLanding: row.defaultLanding,
    sidebarOrder: row.sidebarOrder,
    tourStates: row.tourStates,
  };
}

export interface UpdatePreferencesInput {
  readonly theme?: unknown;
  readonly numerals?: unknown;
  readonly density?: unknown;
  readonly calendar?: unknown;
  readonly defaultLanding?: unknown;
  readonly sidebarOrder?: unknown;
  readonly tourStates?: unknown;
}

export async function updatePreferences(
  userId: string,
  input: UpdatePreferencesInput,
): Promise<UiPreferencesView> {
  /** A MUTABLE draft — frozen into the store input at the call (the
   * store's own input interface is readonly by house law). */
  const patch: {
    userId: string;
    theme?: store.UiTheme;
    numerals?: store.UiNumerals;
    density?: store.UiDensity;
    calendar?: store.UiCalendar;
    defaultLanding?: string | null;
    sidebarOrder?: ReadonlyArray<string>;
    tourStates?: Record<string, unknown>;
  } = { userId };

  if (input.theme !== undefined) {
    if (!isTheme(input.theme)) {
      throw new UiPreferencesInvalidError(
        `theme must be one of light|dark|system (got ${JSON.stringify(input.theme)})`,
      );
    }
    patch.theme = input.theme;
  }

  if (input.numerals !== undefined) {
    if (!isNumerals(input.numerals)) {
      throw new UiPreferencesInvalidError(
        `numerals must be one of western|arabic-indic (got ${JSON.stringify(input.numerals)})`,
      );
    }
    patch.numerals = input.numerals;
  }

  if (input.density !== undefined) {
    if (!isDensity(input.density)) {
      throw new UiPreferencesInvalidError(
        `density must be one of comfortable|compact (got ${JSON.stringify(input.density)})`,
      );
    }
    patch.density = input.density;
  }

  if (input.calendar !== undefined) {
    if (!isCalendar(input.calendar)) {
      throw new UiPreferencesInvalidError(
        `calendar must be one of gregorian|hijri|dual (got ${JSON.stringify(input.calendar)})`,
      );
    }
    patch.calendar = input.calendar;
  }

  if (input.defaultLanding !== undefined && input.defaultLanding !== null) {
    if (typeof input.defaultLanding !== "string" || !ROUTE_KEY.test(input.defaultLanding)) {
      throw new UiPreferencesInvalidError(
        "defaultLanding must be a nav route key (lowercase dotted, ≤ 80 chars) or null",
      );
    }
    patch.defaultLanding = input.defaultLanding;
  }

  if (input.sidebarOrder !== undefined) {
    if (
      !Array.isArray(input.sidebarOrder) ||
      input.sidebarOrder.length > 100 ||
      input.sidebarOrder.some((item) => typeof item !== "string" || !ROUTE_KEY.test(item))
    ) {
      throw new UiPreferencesInvalidError(
        "sidebarOrder must be an array of nav item ids (≤ 100 entries)",
      );
    }
    patch.sidebarOrder = input.sidebarOrder;
  }

  if (input.tourStates !== undefined) {
    if (
      typeof input.tourStates !== "object" ||
      input.tourStates === null ||
      Array.isArray(input.tourStates) ||
      Object.keys(input.tourStates).length > 50
    ) {
      throw new UiPreferencesInvalidError(
        "tourStates must be a flat record of completion stamps (≤ 50 keys)",
      );
    }
    patch.tourStates = input.tourStates as Record<string, unknown>;
  }

  const row = await store.upsertForUser(patch);
  return {
    theme: row.theme,
    numerals: row.numerals,
    density: row.density,
    calendar: row.calendar,
    defaultLanding: row.defaultLanding,
    sidebarOrder: row.sidebarOrder,
    tourStates: row.tourStates,
  };
}

/** Injectable wrapper (the Nest DI shape; the pure functions above stay
 * unit-testable without the container). */
@Injectable()
export class UiPreferencesService {
  async read(userId: string): Promise<UiPreferencesView> {
    return readPreferences(userId);
  }

  async update(userId: string, input: UpdatePreferencesInput): Promise<UiPreferencesView> {
    return updatePreferences(userId, input);
  }
}
