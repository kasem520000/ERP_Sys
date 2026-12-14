"use client";

/**
 * PHASE-062 (W-221 — T-13; TB-14 — the full keyboard support for
 * forms): the family's TWO shared pieces every new form composes —
 *
 * - KbdHint: the visible keyboard affordance chip (⌘/Ctrl+Enter,
 *   Enter, Esc) — the operating-system-aware glyph (⌘ on Apple
 * platforms via the UA probe, Ctrl elsewhere), rendered as a <kbd>
 * pair with the sr-only label;
 * - useDialogKeyboard: the focus-container floor the dialogs adopt —
 *   Escape cancels, Enter advances/submit (single-line fields), and
 *   the handler NEVER swallows Tab (the browser's own traversal is
 *   the law — arrow navigation inside the container stays free).
 *
 * The pattern is the FLOOR the surfaces adopt as they ship; the help
 * center's keyboard topic documents the same laws for the user.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

export function isApplePlatform(): boolean {
  return (
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

export function KbdHint({
  action,
  label,
}: {
  action: "submit" | "submit-multiline" | "cancel";
  label: string;
}): JSX.Element {
  const [apple, setApple] = useState(false);
  useEffect(() => {
    setApple(isApplePlatform());
  }, []);
  const keys =
    action === "submit"
      ? ["Enter"]
      : action === "submit-multiline"
        ? apple
          ? ["⌘", "Enter"]
          : ["Ctrl", "Enter"]
        : ["Esc"];
  return (
    <span className="inline-flex items-center gap-1 text-xs text-gray-600">
      {keys.map((key) => (
        <kbd
          key={key}
          className="rounded border border-default bg-surface-sunken px-1.5 py-0.5 font-mono text-xs text-gray-700"
        >
          {key}
        </kbd>
      ))}
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">{label}</span>
    </span>
  );
}

/** The dialog/form container's keyboard floor: Escape cancels, Enter
 * (without Shift/Alt) submits — Tab and arrows pass through. The
 * caller owns what cancel/submit DO (the hook owns only the key law). */
export function useDialogKeyboard(input: {
  onCancel: () => void;
  onSubmit: () => void;
}): {
  readonly onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
} {
  const onCancel = useCallback(input.onCancel, [input.onCancel]);
  const onSubmit = useCallback(input.onSubmit, [input.onSubmit]);
  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>): void => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key === "Enter" && !event.shiftKey && !event.altKey) {
        // A textarea's own Enter is the newline act — the multiline
        // submit stays ⌘/Ctrl+Enter (the browser's native form path
        // handles it; this floor never hijacks the newline).
        if (
          event.target instanceof HTMLElement &&
          event.target.tagName === "TEXTAREA"
        ) {
          return;
        }
        event.preventDefault();
        onSubmit();
      }
    },
    [onCancel, onSubmit],
  );
  return { onKeyDown };
}
