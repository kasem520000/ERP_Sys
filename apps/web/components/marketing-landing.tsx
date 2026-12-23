import type { JSX } from "react";

import { Icon } from "./client-ui";
import type { IconName } from "@erp/ui";

import { getDictionary, otherLocale, type Locale } from "../i18n/dictionaries";
import type { PublicPlanRow, RegistrationOptions } from "../lib/api-types";
import { localizedName } from "../lib/messages";

/**
 * FR-PLT-007 / USER_JOURNEYS Journey A1 / ADR-0003 — the public marketing
 * landing surface anonymous visitors see at `/{locale}` (the "marketing site"
 * the blueprint's ADR-0003 says Next.js hosts alongside the ERP UI).
 *
 * Everything renders from LIVE platform data — no invented numbers:
 * - the industries section lists the ACTIVE registry templates exactly as
 *   `GET /platform/register/options` exposes them (the same public endpoint
 *   the register form consumes — the single source of truth);
 * - the plans teaser carries the plan-seed prices verbatim with the
 *   bilingual OQ-002 placeholder badge (the pricing page's honesty rule);
 * - the trust bar counts the LIVE registry/countries/plans (never literals);
 * - copy pillars follow PROJECT_VISION (one rigorous core, Arabic-first,
 *   industry configuration, jurisdiction packs, offline-first, one console).
 *
 * UI-REDESIGN Phase 6: the hero pairs the pitch with a pure-CSS/SVG product
 * mockup in a browser frame (e4 shadow, decorative floating badges) — zero
 * bitmaps; feature cards ride the elevated card contract; the featured plan
 * carries the brand border + e3 lift.
 *
 * Sessioned visitors never see this page — the root route redirects them to
 * the dashboard/tiles surface (NAVIGATION_MODEL §5 role landing).
 */

interface MarketingLandingProps {
  locale: Locale;
  options: RegistrationOptions | null;
  plans: readonly PublicPlanRow[] | null;
}

/** The four hero trust markers (PROJECT_VISION pillars, icon-labeled). */
const TRUST_MARKERS: ReadonlyArray<{ icon: IconName; key: "landingTrustCore" | "landingTrustBilingual" | "landingTrustIndustries" | "landingTrustOffline" }> = [
  { icon: "ledger", key: "landingTrustCore" },
  { icon: "languages", key: "landingTrustBilingual" },
  { icon: "layers", key: "landingTrustIndustries" },
  { icon: "cloud-off", key: "landingTrustOffline" },
];

/** The six feature cards (one per PROJECT_VISION pillar + the platform console). */
const FEATURE_CARDS: ReadonlyArray<{
  icon: IconName;
  titleKey: "landingFeatureCoreTitle" | "landingFeatureBilingualTitle" | "landingFeatureIndustriesTitle" | "landingFeatureJurisdictionTitle" | "landingFeatureOfflineTitle" | "landingFeaturePlatformTitle";
  bodyKey: "landingFeatureCoreBody" | "landingFeatureBilingualBody" | "landingFeatureIndustriesBody" | "landingFeatureJurisdictionBody" | "landingFeatureOfflineBody" | "landingFeaturePlatformBody";
}> = [
  { icon: "ledger", titleKey: "landingFeatureCoreTitle", bodyKey: "landingFeatureCoreBody" },
  { icon: "languages", titleKey: "landingFeatureBilingualTitle", bodyKey: "landingFeatureBilingualBody" },
  { icon: "layers", titleKey: "landingFeatureIndustriesTitle", bodyKey: "landingFeatureIndustriesBody" },
  { icon: "landmark", titleKey: "landingFeatureJurisdictionTitle", bodyKey: "landingFeatureJurisdictionBody" },
  { icon: "cloud-off", titleKey: "landingFeatureOfflineTitle", bodyKey: "landingFeatureOfflineBody" },
  { icon: "building", titleKey: "landingFeaturePlatformTitle", bodyKey: "landingFeaturePlatformBody" },
];

/** The mockup's decorative mini bars — heights from the spacing scale only. */
const MOCK_BARS: ReadonlyArray<string> = ["h-8", "h-12", "h-9", "h-16", "h-11", "h-14", "h-20", "h-10"];

/** The hero product mockup — pure CSS/SVG chrome (aria-hidden decoration). */
function HeroMockup(): JSX.Element {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-md lg:max-w-none">
      {/* decorative offset wash behind the frame */}
      <div className="absolute -inset-3 -z-10 rounded-2xl bg-primary-100/70" />
      {/* browser frame */}
      <div className="overflow-hidden rounded-2xl border border-subtle bg-surface-card shadow-e4">
        {/* chrome bar */}
        <div className="flex items-center gap-2 border-b border-subtle bg-surface-sunken px-3 py-2">
          <span className="size-2.5 rounded-full bg-danger-border" />
          <span className="size-2.5 rounded-full bg-warning-border" />
          <span className="size-2.5 rounded-full bg-success-border" />
          <span className="mx-auto flex items-center gap-1.5 rounded-full border border-subtle bg-surface-card px-3 py-0.5 text-xs text-gray-500">
            <Icon name="shield-check" size={12} />
            app.erp.example
          </span>
        </div>
        {/* app body: rail + content */}
        <div className="flex bg-surface-card">
          <div className="hidden w-14 flex-col gap-3 border-e border-subtle bg-surface-sunken/60 p-2 sm:flex">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary-600 text-white">
              <Icon name="ledger" size={14} />
            </span>
            {(["home", "receipt", "banknote", "bar-chart", "settings"] as const).map((name) => (
              <span key={name} className="flex size-8 items-center justify-center rounded-lg text-gray-400">
                <Icon name={name} size={14} />
              </span>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3 p-3">
            {/* KPI row */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "S", cls: "text-chart-1" },
                { label: "A", cls: "text-chart-2" },
                { label: "R", cls: "text-chart-3" },
              ].map((kpi) => (
                <div key={kpi.label} className="flex flex-col gap-1.5 rounded-lg border border-subtle bg-surface-card p-2 shadow-e1">
                  <span className={`h-1.5 w-6 rounded-full bg-current opacity-30 ${kpi.cls}`} />
                  <span dir="ltr" className={`font-mono text-sm tabular-nums ${kpi.cls}`}>128.4K</span>
                </div>
              ))}
            </div>
            {/* chart card */}
            <div className="flex flex-col gap-2 rounded-lg border border-subtle bg-surface-card p-3 shadow-e1">
              <span className="h-1.5 w-12 rounded-full bg-gray-200" />
              <div className="flex h-24 items-end justify-between gap-1.5">
                {MOCK_BARS.map((h, i) => (
                  <span
                    key={i}
                    className={`w-full rounded-t ${h} ${i % 3 === 1 ? "bg-chart-2/70" : "bg-chart-1/80"}`}
                  />
                ))}
              </div>
            </div>
            {/* table rows */}
            <div className="flex flex-col gap-1.5 rounded-lg border border-subtle bg-surface-card p-2 shadow-e1">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-2">
                  <span className="size-4 rounded-full bg-primary-100" />
                  <span className="h-1.5 flex-1 rounded-full bg-gray-200" />
                  <span dir="ltr" className="font-mono text-xs tabular-nums text-gray-500">1,2{(row + 4) * 3}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {/* floating: journal-posted toast */}
      <div className="absolute -top-4 end-4 flex items-center gap-2 rounded-xl border border-success-border bg-surface-card px-3 py-2 shadow-e3">
        <span className="flex size-6 items-center justify-center rounded-full bg-success-bg text-success-700">
          <Icon name="book-check" size={14} />
        </span>
        <span dir="ltr" className="text-xs font-medium text-gray-800">JE-2026-0042 · 4.8s</span>
      </div>
      {/* floating: net-sales KPI chip */}
      <div className="absolute -bottom-5 start-2 flex items-center gap-3 rounded-xl border border-subtle bg-surface-card px-3 py-2 shadow-e3 sm:start-6">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
          <Icon name="trending-up" size={16} />
        </span>
        <span className="flex flex-col">
          <span className="font-mono text-sm font-semibold tabular-nums text-gray-900">1,284,500</span>
          <span dir="ltr" className="text-xs text-success-700">+14.5%</span>
        </span>
      </div>
    </div>
  );
}

export function MarketingLanding({ locale, options, plans }: MarketingLandingProps): JSX.Element {
  const d = getDictionary(locale);
  const other = otherLocale(locale);
  const registerHref = `/${locale}/register`;
  const pricingHref = `/${locale}/pricing`;
  const loginHref = `/${locale}/login`;
  const templates = options?.industryTemplates ?? [];
  const countries = options?.countries ?? [];
  const orderedPlans =
    plans === null ? [] : [...plans].sort((a, b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key));

  /** LIVE counts only — the registry/options endpoints are the source of truth. */
  const trustStats = [
    { value: templates.length, label: d.landingStatIndustries },
    { value: countries.length, label: d.landingStatCountries },
    { value: orderedPlans.length, label: d.landingStatPlans },
  ].filter((stat) => stat.value > 0);

  return (
    <div className="flex min-h-screen flex-col bg-surface-page">
      {/* Marketing header: brand + language + the Journey-A1 start-free CTA. */}
      <header className="sticky top-0 z-[var(--erp-z-raised)] border-b border-subtle bg-surface-card/90 shadow-e1 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="flex items-center gap-2.5 text-md font-semibold text-primary-900">
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-lg bg-primary-600 text-white shadow-e1"
            >
              <Icon name="ledger" size={16} />
            </span>
            {d.appTitle}
          </span>
          <nav className="flex flex-wrap items-center gap-2" aria-label={d.pricingHaveAccount}>
            <a
              lang={other}
              hrefLang={other}
              href={`/${other}`}
              className="rounded-md px-2 py-1 text-sm text-gray-700 underline-offset-2 outline-none hover:bg-surface-sunken hover:underline"
            >
              {d.switchLabel}
            </a>
            <a
              href={pricingHref}
              className="inline-flex min-h-11 items-center rounded-md border border-default bg-surface-card px-4 py-2 text-sm font-medium text-gray-800 shadow-e1 outline-none transition-colors duration-150 ease-standard hover:border-strong hover:bg-surface-sunken"
            >
              {d.pricingTitle}
            </a>
            <a
              href={loginHref}
              className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm font-medium text-gray-800 underline-offset-2 outline-none hover:bg-surface-sunken hover:underline"
            >
              {d.pricingGoLogin}
            </a>
            <a
              href={registerHref}
              className="inline-flex min-h-11 items-center rounded-md bg-primary-600 px-4 py-2 text-sm font-medium text-white shadow-e1 outline-none transition-colors duration-150 ease-standard hover:bg-primary-hover"
            >
              {d.landingCtaStartFree}
            </a>
          </nav>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {/* Hero (Journey A1: the ابدأ مجانًا entry into registration). */}
        <section className="relative overflow-hidden border-b border-subtle bg-surface-card">
          {/* diagonal teal wash + fading grid lattice (decorative) */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-primary-50 via-surface-card to-surface-card"
          />
          <svg aria-hidden="true" className="absolute inset-0 size-full opacity-[0.35]" fill="none">
            <defs>
              <pattern id="erp-hero-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M40 0H0V40" stroke="var(--erp-border-subtle)" strokeWidth="1" />
              </pattern>
              <linearGradient id="erp-hero-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="white" stopOpacity="0" />
                <stop offset="100%" stopColor="white" stopOpacity="1" />
              </linearGradient>
            </defs>
            <rect width="100%" height="100%" fill="url(#erp-hero-grid)" />
            <rect width="100%" height="100%" fill="url(#erp-hero-fade)" />
          </svg>
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:py-16 lg:grid-cols-12 lg:gap-8">
            <div className="flex flex-col gap-5 lg:col-span-7">
              <span className="inline-flex w-fit items-center gap-2 rounded-full border border-primary-200 bg-primary-50 px-3 py-1 text-xs font-medium text-primary-800">
                <Icon name="sparkles" size={14} className="text-primary-700" />
                {d.landingKicker}
              </span>
              <h1 lang={locale} className="max-w-3xl text-3xl font-bold leading-snug text-gray-900 sm:text-4xl sm:leading-snug">
                {d.landingHeroTitle}
              </h1>
              <p lang={locale} className="max-w-2xl text-base leading-7 text-gray-600">
                {d.landingHeroSubtitle}
              </p>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={registerHref}
                    className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary-600 px-6 py-3 text-base font-semibold text-white shadow-e1 outline-none transition-colors duration-150 ease-standard hover:bg-primary-hover"
                  >
                    <Icon name="user-plus" size={20} />
                    {d.landingCtaStartFree}
                  </a>
                  <a
                    href={pricingHref}
                    className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-default bg-surface-card px-6 py-3 text-base font-medium text-gray-800 shadow-e1 outline-none transition-colors duration-150 ease-standard hover:border-strong hover:bg-surface-sunken"
                  >
                    {d.landingCtaPricing}
                    <Icon name="arrow-end" size={16} className="text-gray-500" />
                  </a>
                </div>
                <p className="text-sm text-gray-600">{d.landingCtaStartFreeNote}</p>
              </div>
              <ul className="grid w-full gap-3 sm:grid-cols-2">
                {TRUST_MARKERS.map((marker) => (
                  <li key={marker.key} className="flex items-center gap-2 text-sm text-gray-700">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary-50 text-primary-700">
                      <Icon name={marker.icon} size={14} />
                    </span>
                    <span lang={locale}>{d[marker.key]}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:col-span-5">
              <HeroMockup />
            </div>
          </div>
        </section>

        {/* Trust bar — LIVE counts from the registry/options endpoints. */}
        {trustStats.length > 0 && (
          <section aria-label={d.landingKicker} className="border-b border-subtle bg-surface-card">
            <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-4 py-6 sm:grid-cols-3">
              {trustStats.map((stat) => (
                <div key={stat.label} className="flex flex-col items-center gap-1 text-center sm:flex-row sm:justify-center sm:gap-3">
                  <span dir="ltr" className="font-mono text-2xl font-bold tabular-nums text-primary-700">
                    {new Intl.NumberFormat("en").format(stat.value)}
                  </span>
                  <span lang={locale} className="text-sm text-gray-600">
                    {stat.label}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Feature pillars (PROJECT_VISION). */}
        <section aria-labelledby="landing-features-heading" className="border-b border-subtle">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12">
            <div className="flex flex-col gap-2">
              <h2 id="landing-features-heading" lang={locale} className="text-2xl font-semibold text-gray-900">
                {d.landingFeaturesHeading}
              </h2>
              <p lang={locale} className="max-w-2xl text-sm text-gray-600">
                {d.landingFeaturesIntro}
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {FEATURE_CARDS.map((card) => (
                <article
                  key={card.titleKey}
                  className="flex flex-col gap-3 rounded-xl border border-subtle bg-surface-card p-5 shadow-e2 transition-[box-shadow,border-color] duration-150 ease-standard hover:border-primary-200 hover:shadow-e3"
                >
                  <span className="flex size-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                    <Icon name={card.icon} size={20} />
                  </span>
                  <h3 lang={locale} className="text-md font-semibold text-gray-900">
                    {d[card.titleKey]}
                  </h3>
                  <p lang={locale} className="text-sm leading-6 text-gray-600">
                    {d[card.bodyKey]}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Industries: the LIVE registry templates (the business activities). */}
        <section aria-labelledby="landing-industries-heading" className="border-b border-subtle bg-surface-card">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12">
            <div className="flex flex-col gap-2">
              <h2 id="landing-industries-heading" lang={locale} className="flex flex-wrap items-center gap-2 text-2xl font-semibold text-gray-900">
                {d.landingIndustriesHeading}
                {templates.length > 0 && (
                  <span dir="ltr" className="rounded-full bg-primary-50 px-2.5 py-0.5 align-middle font-mono text-sm tabular-nums text-primary-700">
                    {templates.length}
                  </span>
                )}
              </h2>
              <p lang={locale} className="max-w-2xl text-sm text-gray-600">
                {d.landingIndustriesIntro}
              </p>
            </div>
            {templates.length === 0 ? (
              <p lang={locale} className="text-sm text-gray-600">
                {d.landingIndustriesUnavailable}
              </p>
            ) : (
              <>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {templates.map((template) => (
                    <li
                      key={template.key}
                      className="flex flex-col gap-2 rounded-xl border border-subtle bg-surface-page p-4 shadow-e1 transition-[box-shadow,border-color] duration-150 ease-standard hover:border-primary-200 hover:shadow-e2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span lang={locale} className="text-sm font-semibold text-gray-900">
                          {localizedName(template.name, template.nameAr, locale)}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 rounded-full border border-success-border bg-success-bg px-2 py-0.5 text-xs leading-4 text-success-text">
                          <Icon name="circle-check" size={12} />
                          <span dir="ltr">v{template.version}</span>
                        </span>
                      </div>
                      <span dir="ltr" className="font-mono text-xs text-gray-500">
                        {template.key}
                      </span>
                    </li>
                  ))}
                </ul>
                <a
                  href={registerHref}
                  className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md border border-default bg-surface-card px-5 py-2.5 text-sm font-medium text-gray-800 shadow-e1 outline-none transition-colors duration-150 ease-standard hover:border-strong hover:bg-surface-sunken"
                >
                  <Icon name="check" size={16} className="text-primary-700" />
                  {d.landingIndustriesCta}
                </a>
              </>
            )}
          </div>
        </section>

        {/* Plans teaser: the three self-serve plans, seed prices verbatim (OQ-002 badge). */}
        {orderedPlans.length > 0 && (
          <section aria-labelledby="landing-plans-heading" className="border-b border-subtle">
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12">
              <div className="flex flex-col gap-2">
                <h2 id="landing-plans-heading" lang={locale} className="text-2xl font-semibold text-gray-900">
                  {d.landingPlansHeading}
                </h2>
                <p lang={locale} className="max-w-2xl text-sm text-gray-600">
                  {d.landingPlansIntro}
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {orderedPlans.map((plan) => (
                  <article
                    key={plan.key}
                    className={`relative flex flex-col gap-3 rounded-xl border bg-surface-card p-5 ${
                      plan.highlight ? "border-primary-600 shadow-e3" : "border-subtle shadow-e2"
                    }`}
                  >
                    {plan.highlight && (
                      <span className="absolute -top-3 start-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-primary-600 px-3 py-0.5 text-xs font-medium text-white shadow-e1 rtl:translate-x-1/2">
                        <Icon name="sparkles" size={12} />
                        {d.pricingHighlightBadge}
                      </span>
                    )}
                    <h3 lang={locale} className="text-md font-semibold text-gray-900">
                      {localizedName(plan.name, plan.nameAr, locale)}
                    </h3>
                    {plan.positioning !== null && (
                      <p lang={locale} className="text-sm text-gray-600">
                        {plan.positioning[locale]}
                      </p>
                    )}
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm text-gray-600">{d.pricingMonthly}</span>
                      <span dir="ltr" className="font-mono text-2xl font-bold tabular-nums text-gray-900">
                        {plan.priceAmount} {plan.currencyCode}
                      </span>
                    </div>
                    {plan.placeholderPrice && (
                      <span className="w-fit rounded-full border border-warning-border bg-warning-bg px-2 py-0.5 text-xs leading-4 text-warning-text">
                        {d.pricingPlaceholderBadge}
                      </span>
                    )}
                    <a
                      href={registerHref}
                      className={`inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-medium outline-none transition-colors duration-150 ease-standard ${
                        plan.highlight
                          ? "bg-primary-600 text-white shadow-e1 hover:bg-primary-hover"
                          : "border border-default bg-surface-card text-gray-800 shadow-e1 hover:border-strong hover:bg-surface-sunken"
                      }`}
                    >
                      {d.pricingCta}
                    </a>
                  </article>
                ))}
              </div>
              <a
                href={pricingHref}
                className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-primary-700 underline-offset-2 hover:underline"
              >
                {d.landingPlansCta}
                <Icon name="arrow-end" size={16} />
              </a>
            </div>
          </section>
        )}
      </main>

      {/* Marketing footer (C-PUB public content). */}
      <footer className="mt-auto border-t border-subtle bg-surface-card">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex max-w-sm flex-col gap-2">
            <span className="flex items-center gap-2.5 text-md font-semibold text-primary-900">
              <span
                aria-hidden="true"
                className="flex size-7 items-center justify-center rounded-lg bg-primary-600 text-white"
              >
                <Icon name="ledger" size={14} />
              </span>
              {d.appTitle}
            </span>
            <p lang={locale} className="text-sm leading-6 text-gray-600">
              {d.landingFooterNote}
            </p>
          </div>
          <nav className="flex flex-col gap-2 text-sm" aria-label={d.pricingTitle}>
            <a href={pricingHref} className="text-gray-700 underline-offset-2 hover:text-primary-700 hover:underline">
              {d.pricingTitle}
            </a>
            <a href={loginHref} className="text-gray-700 underline-offset-2 hover:text-primary-700 hover:underline">
              {d.pricingGoLogin}
            </a>
            <a href={registerHref} className="text-gray-700 underline-offset-2 hover:text-primary-700 hover:underline">
              {d.landingCtaStartFree}
            </a>
            <a
              lang={other}
              hrefLang={other}
              href={`/${other}`}
              className="text-gray-700 underline-offset-2 hover:text-primary-700 hover:underline"
            >
              {d.switchLabel}
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
