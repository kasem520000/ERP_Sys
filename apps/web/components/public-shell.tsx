/**
 * P5-T12 — Public (unauthenticated) shell for login / forgot-password /
 * accept-invitation / register: token background, slim brand bar with the
 * locale switch, and a centered card surface (no sidebar — no session yet).
 * T19-WEB (PHASE-014): `layout="page"` swaps the centered card for a wide
 * plain main (the marketing pricing page); default keeps the card surface
 * every existing public page uses.
 *
 * UI-REDESIGN Phase 6: `layout="split"` — the auth composition: the form
 * card (55%) beside a deep-teal identity panel (45%) with a subtle
 * Islamic-geometric star lattice, the platform pillars, and the bilingual
 * promise. The panel folds away below lg (mobile keeps the focused form).
 */
import type { JSX, ReactNode } from "react";

import { Icon } from "./client-ui";
import type { IconName } from "@erp/ui";

import { getDictionary, otherLocale, type Locale } from "../i18n/dictionaries";

export interface PublicBrandingView {
  readonly logoStorageKey: string | null;
  readonly accentPrimary: string | null;
  readonly accentSecondary: string | null;
  readonly tagline: string | null;
  readonly enabled: boolean;
}

/**
 * PHASE-062 (W-211 — TB-03): the white-label application on the public
 * shell — the brand bar renders the tenant's logo + tagline when the
 * branded login link (?tenant=<name>) resolves an ENABLED branding; the
 * accent maps onto the primary token slot with the ACCESSIBLE FALLBACK
 * (a brand color that fails AA on the card surface keeps the default —
 * the token-contrast gate's own law; the contrast check runs at render,
 * never free-form color).
 */
function relativeLuminance(hex: string): number {
  const channel = (raw: string): number => {
    const v = Number.parseInt(raw, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const clean = hex.replace("#", "");
  return (
    0.2126 * channel(clean.slice(0, 2)) +
    0.7152 * channel(clean.slice(2, 4)) +
    0.0722 * channel(clean.slice(4, 6))
  );
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** The brand accent applies ONLY when white-on-accent passes AA (the
 * button token slot's own requirement — the fallback keeps the default). */
function accessibleAccent(hex: string | null): string | null {
  if (hex === null || !/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return null;
  }
  // eslint-disable-next-line erp-ui/no-raw-design-values -- the WCAG white point (the button-token slot's own text color), a math constant.
  return contrastRatio("#FFFFFF", hex) >= 4.5 ? hex : null;
}

/** The identity-panel pillars (PROJECT_VISION, icon-labeled). */
const PANEL_PILLARS: ReadonlyArray<{ icon: IconName; key: "landingTrustCore" | "landingTrustBilingual" | "landingTrustIndustries" | "landingTrustOffline" }> = [
  { icon: "ledger", key: "landingTrustCore" },
  { icon: "languages", key: "landingTrustBilingual" },
  { icon: "layers", key: "landingTrustIndustries" },
  { icon: "cloud-off", key: "landingTrustOffline" },
];

export function PublicShell({
  locale,
  pagePath,
  title,
  layout = "card",
  branding,
  children,
}: {
  locale: Locale;
  pagePath: string;
  title: string;
  /** "card" = centered max-w-lg card (default); "page" = wide plain surface; "split" = auth composition. */
  layout?: "card" | "page" | "split";
  /** PHASE-062 (W-211): the resolved tenant branding (null = the default brand). */
  branding?: PublicBrandingView | null;
  children: ReactNode;
}): JSX.Element {
  const d = getDictionary(locale);
  const other = otherLocale(locale);
  const accent = accessibleAccent(branding?.accentPrimary ?? null);

  if (layout === "split") {
    return (
      <div className="grid min-h-screen bg-surface-page lg:grid-cols-11">
        {/* form side (≈55%) */}
        <div className="flex flex-col px-4 py-6 sm:px-6 lg:col-span-6">
          <header className="mx-auto flex w-full max-w-md items-center justify-between py-2">
            <span
              className="flex items-center gap-2 text-md font-semibold text-primary-900"
              style={accent !== null ? { ["--erp-color-primary-600" as string]: accent } : undefined}
            >
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-lg bg-primary-600 text-white shadow-e1"
              >
                <Icon name="ledger" size={16} />
              </span>
              {branding !== null && branding !== undefined && branding.enabled
                ? (branding.tagline ?? d.appTitle)
                : d.appTitle}
            </span>
            <a
              lang={other}
              hrefLang={other}
              href={`/${other}/${pagePath}`}
              className="rounded-md px-2 py-1 text-sm text-gray-700 underline-offset-2 outline-none hover:bg-surface-sunken hover:underline"
            >
              {d.switchLabel}
            </a>
          </header>
          <main className="flex flex-1 items-center justify-center py-8">
            <div className="w-full max-w-md">
              <div className="rounded-2xl border border-subtle bg-surface-card p-6 shadow-e3 sm:p-8">
                <h1 lang={locale} className="text-xl font-semibold text-gray-900">
                  {title}
                </h1>
                <div className="mt-4 flex flex-col gap-4">{children}</div>
              </div>
            </div>
          </main>
        </div>
        {/* identity panel (≈45%) — folds away below lg */}
        <aside
          aria-hidden="true"
          className="relative hidden flex-col justify-between overflow-hidden bg-primary-950 p-10 lg:col-span-5 lg:flex"
        >
          {/* deep-teal wash + geometric star lattice (decorative, no bitmaps) */}
          <div className="absolute inset-0 bg-gradient-to-br from-primary-900 via-primary-950 to-gray-950" />
          <svg className="absolute inset-0 size-full opacity-[0.07]" aria-hidden="true">
            <defs>
              <pattern id="erp-star-lattice" width="48" height="48" patternUnits="userSpaceOnUse">
                <path
                  d="M24 4 34 14 44 24 34 34 24 44 14 34 4 24 14 14Z M12 12 24 24 36 12 M12 36 24 24 36 36"
                  fill="none"
                  stroke="white"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#erp-star-lattice)" />
          </svg>
          <div className="relative flex flex-col gap-3">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-primary-200">
              <Icon name="sparkles" size={14} />
              {d.landingKicker}
            </span>
            <p lang={locale} className="max-w-sm text-2xl font-bold leading-relaxed text-white">
              {d.landingHeroTitle}
            </p>
          </div>
          <ul className="relative flex flex-col gap-4">
            {PANEL_PILLARS.map((pillar) => (
              <li key={pillar.key} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-primary-200">
                  <Icon name={pillar.icon} size={16} />
                </span>
                <span lang={locale} className="max-w-xs text-sm leading-6 text-primary-100">
                  {d[pillar.key]}
                </span>
              </li>
            ))}
          </ul>
          <p className="relative text-xs text-primary-300">{d.landingFooterNote}</p>
        </aside>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      <header className="flex items-center justify-between border-b border-subtle bg-surface-card px-4 py-2">
        {branding !== null && branding !== undefined && branding.enabled ? (
          <span
            className="flex items-center gap-2 text-md font-semibold text-primary-900"
            style={accent !== null ? { ["--erp-color-primary-600" as string]: accent } : undefined}
          >
            <span>{branding.tagline ?? d.appTitle}</span>
          </span>
        ) : (
          <span className="text-md font-semibold text-primary-900">{d.appTitle}</span>
        )}
        <a
          lang={other}
          hrefLang={other}
          href={`/${other}/${pagePath}`}
          className="rounded-md px-2 py-1 text-sm text-gray-700 underline-offset-2 outline-none hover:bg-surface-sunken hover:underline"
        >
          {d.switchLabel}
        </a>
      </header>
      <main className="flex flex-1 px-4 py-8">
        {layout === "card" ? (
          <div className="flex w-full flex-1 items-center justify-center">
            <div className="w-full max-w-lg">
              <div className="rounded-xl border border-subtle bg-surface-card p-6 shadow-e3">
                <h1 lang={locale} className="text-lg font-semibold text-gray-900">
                  {title}
                </h1>
                <div className="mt-4 flex flex-col gap-4">{children}</div>
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
            <h1 lang={locale} className="text-2xl font-semibold text-gray-900">
              {title}
            </h1>
            {children}
          </div>
        )}
      </main>
    </div>
  );
}
