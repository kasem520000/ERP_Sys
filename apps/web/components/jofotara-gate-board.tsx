"use client";

/**
 * PHASE-063 (W-242 — T-12, D-08) THE JOFOTARA (JORDAN) GATE BOARD —
 * the stub's own honest status surface over GET
 * /localization/jofotara/gate (the api's ONLY status surface while
 * the GATE law holds): the four unmet gate items, the five-step
 * owner-driven live-integration path, and the gate law — rendered
 * VERBATIM from the record, zero client-side recomputation (the
 * DATA-SLOT law). The board deliberately carries NO act surface: the
 * clearance act ALWAYS refuses typed
 * `JOFOTARA_REQUIRES_VERIFICATION` (the ZATCA GATE discipline —
 * stub-until-verified, fail-closed), so no button here can ever imply
 * a live submission (the absent affordance, never a fake one).
 *
 * THE DISCIPLINE NOTE (the Sharia-boundary class of honest product
 * statement): this is a FACTUAL PRODUCT STATEMENT — the software
 * ships a stub under the ZATCA GATE discipline; the owner verifies
 * against the official published JoFotara documentation before the
 * lift. Never a claim about the authority's requirements.
 */
import type { JSX } from "react";

import { Badge } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { JofotaraGateRecord } from "../lib/api-types";
import { Card } from "./card";
import { DefList } from "./def-list";
import { InfoNotice } from "./notices";

export function JofotaraGateBoard({
  locale,
  gate,
}: {
  locale: Locale;
  gate: JofotaraGateRecord;
}): JSX.Element {
  const d = getDictionary(locale);
  return (
    <div className="flex flex-col gap-4">
      <Card title={d.jofotaraGateTitle} description={d.jofotaraGateSubtitle}>
        <DefList
          items={[
            {
              term: d.jofotaraGateAdapter,
              children: <span className="font-mono" dir="ltr">{gate.adapterId}</span>,
            },
            {
              term: d.jofotaraGateCountry,
              children: <span className="font-mono" dir="ltr">{gate.countryCode}</span>,
            },
            {
              term: d.jofotaraGateRegimeVerified,
              children: (
                <>
                  {d.jofotaraGateNotVerified}{" "}
                  <Badge mono bidiIsolate tone="neutral">
                    {gate.status}
                  </Badge>
                </>
              ),
            },
          ]}
        />
      </Card>

      <Card title={d.jofotaraGateUnmetTitle}>
        <ol className="list-decimal space-y-2 ps-5 text-sm text-gray-900">
          {gate.unmetGateItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </Card>

      <Card title={d.jofotaraGatePathTitle} description={d.jofotaraGatePathSubtitle}>
        <ol className="list-decimal space-y-2 ps-5 text-sm text-gray-900">
          {gate.liveIntegrationPath.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Card>

      <Card title={d.jofotaraGateLawTitle}>
        <blockquote className="border-s-2 border-gray-300 ps-3 text-sm text-gray-700">
          {gate.gateLaw}
        </blockquote>
      </Card>

      <InfoNotice>{d.jofotaraGateDisciplineNote}</InfoNotice>
    </div>
  );
}
