"use client";

/**
 * PHASE-066 (W-297 — T-11, D-12) — THE DISCLOSURE PACK BOARD: the five
 * report contracts' rendering surface (D-11 — ifrs.related-party-
 * disclosure · ifrs.provision-movements · ifrs.impairment-summary ·
 * ifrs.going-concern · ifrs.ecl-matrix). The contracts ride the STANDING
 * reporting engine (the W-295 registration, the 169 registry); this
 * board deep-links each contract into the reports workspace's
 * `?report=` selection (the owner-dashboard/season-packs precedent) —
 * every figure a read from the registers, never a client-side guess.
 */
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { LinkButton } from "./link-button";

/** The five contracts' registry keys (the W-295 registration — the
 * D-11 five, REPORT_CATALOG 169). */
const DISCLOSURE_CONTRACTS = [
  "ifrs.related-party-disclosure",
  "ifrs.provision-movements",
  "ifrs.impairment-summary",
  "ifrs.going-concern",
  "ifrs.ecl-matrix",
] as const;

export function IfrsDisclosurePackBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const titles: Record<(typeof DISCLOSURE_CONTRACTS)[number], string> = {
    "ifrs.related-party-disclosure": d.ifrsDiscRelatedParties,
    "ifrs.provision-movements": d.ifrsDiscProvisionMovements,
    "ifrs.impairment-summary": d.ifrsDiscImpairmentSummary,
    "ifrs.going-concern": d.ifrsDiscGoingConcern,
    "ifrs.ecl-matrix": d.ifrsDiscEclMatrix,
  };

  return (
    <div className="flex flex-col gap-4">
      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.ifrsDiscBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.ifrsDiscBoardTitle}</h2>
        <p className="mb-4 max-w-3xl text-xs text-gray-600">{d.ifrsDiscIntro}</p>
        <ul className="flex max-w-3xl flex-col gap-3">
          {DISCLOSURE_CONTRACTS.map((id) => (
            <li
              key={id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-subtle px-4 py-3"
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium text-gray-900">{titles[id]}</span>
                <span dir="ltr" className="font-mono text-xs text-gray-600">
                  {id}
                </span>
              </div>
              <LinkButton
                href={`/${locale}/reports?report=${encodeURIComponent(id)}`}
                variant="secondary"
              >
                {d.ifrsDiscOpen}
              </LinkButton>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
