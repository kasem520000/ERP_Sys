"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-16): the help center's replay-tours
 * door — re-arms the dismissed product tours (clears the erp.tour.*
 * localStorage family) and confirms with the honest one-liner (what
 * was re-armed, where it will show — the dashboard's own landing).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { replayTours } from "./product-tour";

export function ReplayToursButton({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [replayed, setReplayed] = useState(false);

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          replayTours();
          setReplayed(true);
        }}
      >
        {d.helpReplayTours}
      </Button>
      {replayed && (
        <p role="status" className="text-xs text-gray-600">
          {d.helpReplayToursDone}
        </p>
      )}
    </>
  );
}
