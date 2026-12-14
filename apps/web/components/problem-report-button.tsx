"use client";

/**
 * PHASE-062 (W-221 — T-13; FD-34 — the report-a-problem button): the
 * register's user door — a Dialog that ATTACHES the screen + context
 * automatically (the current route, the locale, the user agent — the
 * snapshot the register stores) and posts the caller's description to
 * POST ux/problem-reports. The keyboard floor (TB-14): the textarea
 * is the first field, Escape closes, and the submit rides the form's
 * own Enter path. The context chip renders VERBATIM what will be
 * attached — no silent telemetry.
 */
import { useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Dialog, Textarea } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { ErrorNotice, SuccessNotice } from "./notices";
import { KbdHint, useDialogKeyboard } from "./form-keyboard";

export function ProblemReportButton({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDescription("");
      setDone(false);
      setError(null);
    }
  }, [open]);

  const screenRoute =
    typeof window === "undefined" ? "/unknown" : window.location.pathname;

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await bffFetch<{ id: string }>("ux/problem-reports", {
      method: "POST",
      body: {
        screenRoute,
        userAgent: typeof navigator === "undefined" ? null : navigator.userAgent,
        context: {
          locale,
          route: screenRoute,
        },
        description,
      },
    });
    setBusy(false);
    if (!result.ok) {
      setError(d.problemReportFailed);
      return;
    }
    setDone(true);
  }

  // PHASE-062 (W-221 — TB-14): the form keyboard floor — Escape closes
  // (the dialog's own law re-expressed at the form container), Enter
  // submits the single-line path; the textarea's own Enter stays the
  // newline act (⌘/Ctrl+Enter is the multiline submit — the native form
  // path the KbdHint below documents for the user).
  const keyboard = useDialogKeyboard({
    onCancel: () => setOpen(false),
    onSubmit: () => {
      if (!busy && description.trim().length >= 5) {
        void submit();
      }
    },
  });

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {d.problemReportButton}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => setOpen(next)}
        title={d.problemReportTitle}
        description={d.problemReportDescription}
        size="md"
      >
        {done ? (
          <div className="flex flex-col gap-3">
            <SuccessNotice>{d.problemReportSubmitted}</SuccessNotice>
            <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
              {d.problemReportClose}
            </Button>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onKeyDown={keyboard.onKeyDown}
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy && description.trim().length >= 5) {
                void submit();
              }
            }}
          >
            <p className="rounded-md border border-subtle bg-surface-sunken px-3 py-2 text-xs text-gray-600">
              {d.problemReportContextLabel}: <code dir="ltr">{screenRoute}</code>
            </p>
            <Textarea
              label={d.problemReportFieldLabel}
              value={description}
              onValueChange={setDescription}
              placeholder={d.problemReportPlaceholder}
              rows={5}
              maxLength={5000}
              hint={d.problemReportHint}
            />
            {error !== null && <ErrorNotice>{error}</ErrorNotice>}
            <div className="flex items-center justify-between gap-2">
              <KbdHint action="submit-multiline" label={d.kbdSubmitLabel} />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setOpen(false)}
                >
                  {d.problemReportCancel}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || description.trim().length < 5}
                >
                  {busy ? d.problemReportSubmitting : d.problemReportSubmit}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
