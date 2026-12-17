"use client";

/**
 * PHASE-065 (W-276 — T-09, CR-35/D-16) — THE TIPS STRIP: the
 * usage-signal-triggered contextual one-liners on the tenant dashboard
 * (GET /growth/tips through the BFF — the growth.tips flag gates the
 * API; a feature-off or empty read renders NOTHING, never a
 * half-shell). DISTINCT from the 062 help center: no static registry
 * overlap — the tips fire on the tenant's own live usage signals.
 */
import { useEffect, useState } from "react";
import type { JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";

interface TipView {
  readonly id: string;
  readonly text: { readonly ar: string; readonly en: string };
}

export function TipsStrip({ locale }: { locale: Locale }): JSX.Element | null {
  const d = getDictionary(locale);
  const [tips, setTips] = useState<readonly TipView[] | null>(null);

  useEffect(() => {
    void bffFetch<readonly TipView[]>("growth/tips").then((result) => {
      // A feature-off 403/404 renders NOTHING (the flag's own floor).
      if (result.ok) {
        setTips(result.data);
      } else {
        setTips([]);
      }
    });
  }, []);

  if (tips === null || tips.length === 0) {
    return null;
  }

  return (
    <section aria-label={d.tipsStripTitle} className="rounded-lg border border-subtle bg-surface-card p-4">
      <h2 className="mb-2 text-sm font-semibold text-gray-900">{d.tipsStripTitle}</h2>
      <ul className="flex flex-col gap-1.5">
        {tips.map((tip) => (
          <li key={tip.id} className="text-sm text-gray-700">
            {tip.text[locale]}
          </li>
        ))}
      </ul>
    </section>
  );
}
