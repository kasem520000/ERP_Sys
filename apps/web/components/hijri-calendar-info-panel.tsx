/**
 * PHASE-063 (W-232 — T-02, D-03; CR-33 DF-01): THE UMM AL-QURA
 * CALENDAR INFO PANEL — the settings/help surface that renders the
 * ummAlQuraCalendarInfo() payload (the client mirror's own): the
 * shipped range (Hijri + Gregorian, with the year/month/day counts),
 * the fully disclosed provenance (the arithmetic tabular
 * approximation, its REQUIRES_VERIFICATION status), the official
 * source (the authority + the link + the register-discipline note),
 * and the edge policy (the month-boundary marker + the range
 * refusal). Pure presentational (the Card/notices precedent — safe
 * in server pages and client components alike); every string is the
 * payload's own or a dictionary key, never a fabricated fact.
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { ummAlQuraCalendarInfo } from "../lib/hijri-calendar";

export function HijriCalendarInfoPanel({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const info = ummAlQuraCalendarInfo();
  const method = locale === "ar" ? info.provenance.methodAr : info.provenance.methodEn;
  const authority =
    locale === "ar" ? info.officialSource.authorityAr : info.officialSource.authorityEn;
  const note = locale === "ar" ? info.officialSource.noteAr : info.officialSource.noteEn;

  return (
    <section
      aria-labelledby="hijri-info-title"
      data-testid="hijri-calendar-info"
      className="flex flex-col gap-3 rounded-lg border border-subtle bg-surface-card p-4 shadow-e1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="hijri-info-title" className="text-sm font-semibold text-gray-900">
          {d.hijriInfoTitle}
        </h3>
        <span
          data-testid="hijri-info-status"
          className="inline-flex w-fit items-center rounded-sm border border-warning-border bg-warning-bg px-1.5 py-0.5 text-xs leading-4 text-warning-text"
          title={method}
        >
          {d.hijriInfoStatus}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-gray-500">{d.hijriInfoRangeLabel}</dt>
          <dd className="font-mono text-xs" dir="ltr" data-testid="hijri-info-range">
            {d.hijriInfoRangeValue}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-gray-500">{d.hijriInfoProvenanceLabel}</dt>
          <dd className="text-xs text-gray-600" data-testid="hijri-info-provenance">
            {method}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-gray-500">{d.hijriInfoSourceLabel}</dt>
          <dd data-testid="hijri-info-source">
            <a
              href={info.officialSource.url}
              target="_blank"
              rel="noreferrer"
              className="text-xs underline"
              title={note}
            >
              {authority}
            </a>
          </dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs font-medium text-gray-500">{d.hijriInfoEdgePolicyLabel}</dt>
          <dd className="text-xs text-gray-600" data-testid="hijri-info-edge-policy">
            {d.hijriInfoEdgePolicyValue}
          </dd>
        </div>
      </dl>
    </section>
  );
}
