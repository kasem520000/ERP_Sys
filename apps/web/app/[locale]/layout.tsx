import type { Metadata } from "next";
import type { JSX, ReactNode } from "react";
import { notFound } from "next/navigation";
import { isLocale, locales, type Locale } from "../../i18n/dictionaries";
import { PwaRegister } from "../../components/pwa-register";
import "../globals.css";

/**
 * Root layout with locale-driven direction (PHASE-001 §4: "<html lang dir>
 * wired for AR/EN switch demo"). The design system replaces these skeleton
 * styles in PHASE-005.
 */

export function generateStaticParams(): Array<{ locale: Locale }> {
  return locales.map((locale) => ({ locale }));
}

export const metadata: Metadata = {
  title: "Universal Business ERP Platform",
  description: "Multi-tenant, multi-industry SaaS ERP for MENA/GCC — Arabic-first.",
  // PHASE-062 (W-220 — T-12, D-11; TB-02/DF-13): THE PWA SHELL — the
  // installable app surface (the manifest + the offline-landing worker;
  // the PWA is the shell, never a second offline engine).
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icon.svg" }],
  },
};

export default async function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      // PHASE-062 (W-210 — TB-01): the no-FOUC contract — the inline
      // script runs before first paint (suppressedHydrationWarning: the
      // class lands client-side from the persisted preference BEFORE
      // React hydrates, so the attribute intentionally differs from the
      // server render; the toggle reconciles it after mount).
      suppressHydrationWarning
    >
      <head>
        <script
          // The no-FOUC theme bootstrap (never user content; the
          // localStorage value only ever maps to the FIXED class list —
          // light/dark/system — never free-form input reaches the DOM).
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('erp.theme')||'system';" +
              "var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);" +
              "if(d){document.documentElement.classList.add('dark');}" +
              "var den=localStorage.getItem('erp.density');" +
              "if(den==='compact'||den==='comfortable'){document.documentElement.dataset.density=den;}" +
              "}catch(e){}})();",
          }}
        />
      </head>
      <body>
        {/* PHASE-062 (W-220): the PWA registration (production-only —
            the dev HMR boundary; the manifest installs in every mode). */}
        <PwaRegister />
        <main>{children}</main>
      </body>
    </html>
  );
}
