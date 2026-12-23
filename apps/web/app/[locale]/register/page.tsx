/**
 * P4-T12a — /{locale}/register (public): the tenant self-registration screen.
 * Already signed in → home. The seeded form options (countries, currencies,
 * industry templates) load server-side through the BFF's internal fetch;
 * the client form posts to POST /api/bff/platform/register through the same
 * proxy (public route — no session, therefore no token/CSRF headers needed).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { Icon } from "../../../components/client-ui";
import { PublicShell } from "../../../components/public-shell";
import { RegisterForm } from "../../../components/register-form";
import { getDictionary, isLocale, type Locale } from "../../../i18n/dictionaries";
import type { RegistrationOptions } from "../../../lib/api-types";
import { fetchApi, getSessionToken } from "../../../lib/server-api";

export default async function RegisterPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  const token = await getSessionToken();
  if (token !== undefined) {
    redirect(`/${locale}`);
  }

  const options = await fetchApi<RegistrationOptions>("platform/register/options");

  return (
    <PublicShell locale={localeValue} pagePath="register" title={d.registerTitle} layout="split">
      {options.ok ? (
        <RegisterForm locale={localeValue} options={options.data} />
      ) : (
        /* UI-REDESIGN P6 — the options-failure state: an elegant in-card
           retry panel (warning icon + clear text + prominent retry), never a
           half-empty screen. The retry link re-enters the page so the BFF
           fetch re-runs server-side. */
        <div className="flex flex-col items-center gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-6 text-center">
          <Icon name="warning" size={24} className="text-warning-700" />
          <p lang={locale} className="max-w-sm text-sm font-medium text-gray-900">
            {d.registerErrorOptions}
          </p>
          <a
            href={`/${localeValue}/register`}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-e1 outline-none transition-colors duration-150 ease-standard hover:bg-primary-700 active:scale-[0.98]"
          >
            <Icon name="arrow-left-right" size={16} />
            {d.retryLabel}
          </a>
        </div>
      )}
      <p className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        <span>{d.registerLoginPrompt}</span>
        <a
          href={`/${locale}/login`}
          className="text-primary-700 underline-offset-2 hover:underline"
        >
          {d.registerGoLogin}
        </a>
      </p>
    </PublicShell>
  );
}
