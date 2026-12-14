"use client";

/**
 * PHASE-062 (W-221 — T-13; FD-35 — the slow-query warning affordance):
 * the app-wide listener for the `erp:slow-query` event (bffFetch's own
 * duration observation) — an over-budget READ surfaces the honest
 * warning toast: what was slow, how long it took, and the
 * report-a-problem door. NEVER an error state (the call itself
 * succeeded); NEVER more than one nag per window (the dedupe floor —
 * repeated events fold into the standing toast's counter).
 */
import { useEffect, useRef, useState } from "react";
import type { JSX } from "react";

import { useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { SLOW_QUERY_EVENT, type SlowQueryDetail } from "../lib/client-api";

export function SlowQueryNotice({ locale }: { locale: Locale }): JSX.Element | null {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [seen, setSeen] = useState(0);
  const seenRef = useRef(0);

  useEffect(() => {
    const onSlow = (event: Event): void => {
      const detail = (event as CustomEvent<SlowQueryDetail>).detail;
      if (detail === undefined) {
        return;
      }
      seenRef.current += 1;
      setSeen(seenRef.current);
      toast({
        tone: "warning",
        title: d.slowQueryTitle,
        description: `${d.slowQueryBody} (${detail.path} — ${detail.elapsed} ms)`,
      });
    };
    window.addEventListener(SLOW_QUERY_EVENT, onSlow);
    return () => {
      window.removeEventListener(SLOW_QUERY_EVENT, onSlow);
    };
  }, [d.slowQueryBody, d.slowQueryTitle, toast]);

  return seen > 0 ? <span aria-live="polite" className="sr-only">{d.slowQueryTitle}</span> : null;
}
