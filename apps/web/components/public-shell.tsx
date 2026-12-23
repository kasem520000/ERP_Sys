/**
 * P5-T12 — Public (unauthenticated) shell for login / forgot-password /
 * accept-invitation / register: token background, slim brand bar with the
 * locale switch, and a centered card surface (no sidebar — no session yet).
 * T19-WEB (PHASE-014): `layout="page"` swaps the centered card for a wide
 * plain main (the marketing pricing page); default keeps the card surface
 * every existing public page uses.
 */
import type { JSX, ReactNode } from "react";

import { Icon } from "./client-ui";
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
  /** "card" = centered max-w-lg card (default); "page" = wide plain surface;
   *  "split" = UI-REDESIGN P6 auth layout: form column + brand identity panel. */
  layout?: "card" | "page" | "split";
  /** PHASE-062 (W-211): the resolved tenant branding (null = the default brand). */
  branding?: PublicBrandingView | null;
  children: ReactNode;
}): JSX.Element {
  const d = getDictionary(locale);
  const other = otherLocale(locale);
  const accent = accessibleAccent(branding?.accentPrimary ?? null);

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
        {layout === "split" ? (
          <div className="mx-auto flex w-full max-w-5xl flex-col items-stretch gap-8 lg:flex-row lg:items-center">
            {/* form column (≈55%) */}
            <div className="flex w-full flex-1 items-center justify-center">
              <div className="w-full max-w-lg">
                <div className="rounded-2xl border border-hairline bg-surface-card p-6 shadow-e4">
                  {/* brand logomark inside the card (the P6 identity rule) */}
                  <span
                    className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary-600 text-base font-bold text-primary-foreground"
                    style={accent !== null ? { backgroundColor: accent } : undefined}
                  >
                    {(branding !== null && branding !== undefined && branding.enabled && branding.tagline !== null
                      ? branding.tagline
                      : d.appTitle
                    ).trim()
                      .charAt(0)}
                  </span>
                  <h1 lang={locale} className="text-xl font-semibold leading-[var(--erp-leading-heading)] text-gray-900">
                    {title}
                  </h1>
                  <div className="mt-4 flex flex-col gap-4">{children}</div>
                </div>
              </div>
            </div>
            {/* identity panel (≈45%) — teal-900 wash + geometric SVG + quote + trust points */}
            <aside
              aria-hidden="true"
              className="relative hidden w-full max-w-sm flex-col justify-between gap-8 overflow-hidden rounded-2xl bg-primary-950 p-8 text-primary-50 lg:flex"
            >
              <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(160deg,var(--erp-color-primary-900),transparent_70%)]" />
              {/* light geometric weave (SVG only, low opacity) */}
              <svg aria-hidden="true" className="absolute inset-0 h-full w-full opacity-10" width="100%" height="100%">
                <defs>
                  <pattern id="auth-weave" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path d="M0 20L20 0L40 20L20 40Z" fill="none" stroke="currentColor" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#auth-weave)" className="text-primary-200" />
              </svg>
              <div className="relative flex flex-col gap-2">
                <span className="text-md font-semibold">{d.appTitle}</span>
                <p lang={locale} className="text-sm leading-[var(--erp-leading-normal)] text-primary-100">
                  {d.authPanelQuote}
                </p>
              </div>
              <ul className="relative flex flex-col gap-4">
                {([
                  { icon: "ledger", key: "landingTrustCore" },
                  { icon: "languages", key: "landingTrustBilingual" },
                  { icon: "cloud-off", key: "landingTrustOffline" },
                ] as const).map((point) => (
                  <li key={point.key} className="flex items-start gap-3 text-sm text-primary-100">
                    <Icon name={point.icon} size={20} className="mt-0.5 shrink-0 text-primary-300" />
                    <span lang={locale}>{d[point.key]}</span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        ) : layout === "card" ? (
          <div className="flex w-full flex-1 items-center justify-center">
            <div className="w-full max-w-lg">
              <div className="rounded-lg border border-subtle bg-surface-card p-6 shadow-e3">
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
