"use client";

/**
 * PHASE-064 (W-262 — T-14, D-13): THE VOICE ENTRY ASSIST's reusable
 * capture component — the Arabic speech-to-text into the quick forms
 * (the phase doc §2 item 4's own letter + DF-33):
 *
 * - THE CAPTURE rides MediaRecorder (getUserMedia audio); the
 *   transcript arrives through POST /ai/voice/transcribe (one audited
 *   + cost-accounted model call — the api's own law).
 * - THE TRANSCRIPT IS A SUGGESTION (D-13's first clause: "voice fills
 *   fields, the user confirms"): the suggestion chip renders the text
 *   + the provider's own confidence + the explicit confirm note; the
 *   `onApply` callback fires ONLY on the user's own Apply click —
 *   never automatically, never on arrival.
 * - FAIL CLOSED: an unsupported browser (no MediaRecorder /
 *   getUserMedia) or a microphone refusal surfaces the honest note;
 *   the consuming form never breaks.
 */
import { useRef, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { VoiceTranscript } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";

type Phase = "idle" | "recording" | "transcribing";

export function VoiceAssist({
  locale,
  enabled,
  label,
  onApply,
}: {
  locale: Locale;
  /** The flag floor (the tenant's ai.suggest family flag + the
   * consuming surface's own key — the page computes it; the api
   * re-checks both at every call). */
  enabled: boolean;
  /** The mic button's own aria label (the consuming field's name). */
  label: string;
  /** The MANDATORY user confirmation act — fires ONLY on the Apply
   * click (never automatically — D-13's own law). */
  onApply: (text: string) => void;
}): JSX.Element | null {
  const d = getDictionary(locale);
  const [phase, setPhase] = useState<Phase>("idle");
  const [transcript, setTranscript] = useState<VoiceTranscript | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  if (!enabled) {
    return null;
  }

  async function toggleCapture(): Promise<void> {
    setError(null);
    setTranscript(null);
    if (phase === "transcribing") {
      return;
    }
    if (phase === "recording") {
      recorderRef.current?.stop();
      return;
    }
    if (typeof window.MediaRecorder !== "function" || navigator.mediaDevices?.getUserMedia === undefined) {
      setError(d.voiceAssistUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        const type = recorder.mimeType === "" ? "audio/webm" : recorder.mimeType;
        void transcribeBlob(new Blob(chunksRef.current, { type }));
      };
      recorderRef.current = recorder;
      recorder.start();
      setPhase("recording");
    } catch {
      setError(d.voiceAssistMicError);
      setPhase("idle");
    }
  }

  async function transcribeBlob(blob: Blob): Promise<void> {
    setPhase("transcribing");
    try {
      const audioBase64 = await blobToBase64(blob);
      const rawType = blob.type;
      const mimeType: "audio/webm" | "audio/mpeg" | "audio/wav" = rawType.startsWith("audio/mpeg")
        ? "audio/mpeg"
        : rawType.startsWith("audio/wav")
          ? "audio/wav"
          : "audio/webm";
      const result = await bffFetch<VoiceTranscript>("ai/voice/transcribe", {
        method: "POST",
        body: { mimeType, audioBase64, locale },
      });
      if (result.ok) {
        setTranscript(result.data);
      } else {
        setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      }
    } catch {
      setError(d.voiceAssistUnsupported);
    }
    setPhase("idle");
  }

  function apply(): void {
    if (transcript === null) {
      return;
    }
    // THE MANDATORY USER CONFIRMATION — this is the ONLY path to
    // onApply (never the transcript's arrival, D-13).
    onApply(transcript.text);
    setTranscript(null);
  }

  return (
    <div className="flex flex-col gap-1" data-testid="voice-assist">
      <Button
        size="sm"
        variant="secondary"
        aria-label={label}
        loading={phase === "transcribing"}
        onClick={() => void toggleCapture()}
        data-testid="voice-assist-mic"
      >
        {phase === "recording" ? d.voiceAssistStop : d.voiceAssistMic}
      </Button>
      {phase === "transcribing" ? (
        <span className="text-xs text-muted-foreground" data-testid="voice-assist-busy">
          {d.voiceAssistTranscribing}
        </span>
      ) : null}
      {error !== null ? (
        <p className="text-xs text-red-700" data-testid="voice-assist-error">
          {error}
        </p>
      ) : null}
      {transcript !== null ? (
        <div
          className="rounded-md border border-subtle bg-surface-sunken p-2"
          data-testid="voice-assist-suggestion"
        >
          <p className="text-sm" dir="rtl">
            {transcript.text}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {d.voiceAssistConfirmNote} · {confidencePct(transcript.confidence)}%
          </p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={apply} data-testid="voice-assist-apply">
              {d.voiceAssistApply}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setTranscript(null)}
              data-testid="voice-assist-discard"
            >
              {d.voiceAssistDiscard}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** The confidence percent (the ADR-0009 Math.round ban honored —
 * the house half-up law over integer arithmetic, the prayer-times
 * mirror's own form: identical to Math.round(x) everywhere). */
function confidencePct(confidence: number): number {
  return floorDiv(confidence * 100 + 0.5, 1);
}

/** The house integer-division law (the ADR-0009 Math.* ban's own
 * answer — the negative arm included). */
function floorDiv(value: number, tile: number): number {
  const quotient = (value - (value % tile)) / tile;
  return quotient * tile > value ? quotient - 1 : quotient;
}

/** The capture blob → the base64 request envelope member. */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const data = String(reader.result ?? "");
      resolve(data.slice(data.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("blob read failed"));
    reader.readAsDataURL(blob);
  });
}
