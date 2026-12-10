"use client";

/**
 * PHASE-059 (W-163 — T-11, D-12): the helpful vote button — the
 * reader's own (the 0193 comment's law: incremented through the
 * service, never fabricated; rate-limited at the API; the unknown
 * slug renders the identical no-op — A7 parity).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";

export function KbHelpfulButton({ locale, slug }: { locale: Locale; slug: string }): JSX.Element {
  const d = getDictionary(locale);
  const [voted, setVoted] = useState(false);
  const [busy, setBusy] = useState(false);

  async function vote(): Promise<void> {
    if (busy || voted) {
      return;
    }
    setBusy(true);
    await bffFetch<{ ok: boolean }>(`public/support/kb/${encodeURIComponent(slug)}/helpful`, {
      method: "POST",
    });
    setBusy(false);
    setVoted(true);
  }

  return (
    <Button variant="secondary" loading={busy} onClick={() => void vote()}>
      {voted ? d.kbPublicHelpfulDone : d.kbPublicHelpfulAction}
    </Button>
  );
}
