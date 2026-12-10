"use client";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11, dated 2026-12-10) — THE
 * PUBLIC SUPPORT PORTAL board (the anonymous requester's surface): the
 * submission form (the in-house anti-bot: the challenge token fetched
 * at mount + the HIDDEN honeypot seam + the rate limit at the server),
 * the SHOW-ONCE thread link (returned once, never re-displayed — the
 * requester saves it or loses the thread), and the ?t=TOKEN thread
 * view (the 0199 projections — unknown/malformed/SPAM render the
 * identical not-found) with the append-only reply box.
 */
import { useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, Textarea } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  SupportSubmissionResult,
  SupportThreadHeaderRow,
  SupportThreadMessageRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError, ticketStatusLabel } from "../lib/messages";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

const CATEGORIES = [
  { value: "TECHNICAL", ar: "مشكلة تقنية", en: "Technical issue" },
  { value: "BILLING", ar: "فوترة", en: "Billing" },
  { value: "ACCOUNT", ar: "حساب ودخول", en: "Account & login" },
  { value: "FEATURE_REQUEST", ar: "طلب ميزة", en: "Feature request" },
  { value: "DATA", ar: "بيانات وتصدير", en: "Data & export" },
  { value: "OTHER", ar: "أخرى", en: "Other" },
] as const;

export function SupportPortalBoard({ locale, token }: { locale: Locale; token: string | null }): JSX.Element {
  const d = getDictionary(locale);
  const [challenge, setChallenge] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("TECHNICAL");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SupportSubmissionResult | null>(null);
  const [thread, setThread] = useState<{ ticket: SupportThreadHeaderRow; messages: readonly SupportThreadMessageRow[] } | null>(null);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyNotice, setReplyNotice] = useState<string | null>(null);

  // The challenge token fetch (arm 1 — the signed timestamp, fresh at mount).
  useEffect(() => {
    if (token === null) {
      void bffFetch<{ token: string }>("public/support/challenge").then((res) => {
        if (res.ok) {
          setChallenge(res.data.token);
        }
      });
    }
  }, [token]);

  // The thread view (the ?t= shape — the token IS the credential).
  useEffect(() => {
    if (token === null) {
      return;
    }
    void bffFetch<{ ticket: SupportThreadHeaderRow; messages: readonly SupportThreadMessageRow[] }>(
      `public/support/tickets/${encodeURIComponent(token)}`,
    ).then((res) => {
      if (!res.ok) {
        setThreadError(d.supportPortalThreadNotFound);
        return;
      }
      setThread(res.data);
    });
  }, [token, d.supportPortalThreadNotFound]);

  async function submit(): Promise<void> {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    const res = await bffFetch<SupportSubmissionResult>("public/support/tickets", {
      method: "POST",
      body: {
        requesterEmail: email.trim(),
        requesterName: name.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
        locale,
        challengeToken: challenge,
        companyWebsite: honeypot,
      },
    });
    setBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setResult(res.data);
  }

  async function sendReply(): Promise<void> {
    if (thread === null || reply.trim() === "" || replyBusy) {
      return;
    }
    setReplyBusy(true);
    setReplyNotice(null);
    const res = await bffFetch<{ ok: boolean }>(
      `public/support/tickets/${encodeURIComponent(token ?? "")}/messages`,
      { method: "POST", body: { body: reply.trim() } },
    );
    setReplyBusy(false);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    const refreshed = await bffFetch<{ ticket: SupportThreadHeaderRow; messages: readonly SupportThreadMessageRow[] }>(
      `public/support/tickets/${encodeURIComponent(token ?? "")}`,
    );
    if (refreshed.ok) {
      setThread(refreshed.data);
    }
    setReply("");
    setReplyNotice(d.supportPortalReplySent);
  }

  if (token !== null) {
    // THE THREAD VIEW.
    return (
      <div className="flex flex-col gap-4">
        {threadError !== null ? <ErrorNotice>{threadError}</ErrorNotice> : null}
        {thread !== null ? (
          <>
            <InfoNotice>
              <span dir={locale === "ar" ? "rtl" : "ltr"} className="block">
                {thread.ticket.ticket_no} — {thread.ticket.subject}
              </span>
              <span className="block text-xs">
                {ticketStatusLabel(d, thread.ticket.status)}
              </span>
            </InfoNotice>
            <ol className="flex flex-col gap-2">
              {thread.messages.map((entry) => (
                <li
                  key={entry.id}
                  className={`rounded-md border p-3 text-sm ${
                    entry.sender === "AGENT"
                      ? "border-primary-100 bg-primary-50"
                      : "border-subtle bg-surface-sunken"
                  }`}
                >
                  <span className="block text-xs text-gray-500" dir="ltr">
                    {formatDateTime(entry.created_at, locale)} —{" "}
                    {entry.sender === "AGENT" ? entry.sender_display || "Agent" : thread.ticket.requester_name}
                  </span>
                  <span className="whitespace-pre-wrap text-gray-800">{entry.body}</span>
                </li>
              ))}
            </ol>
            {thread.ticket.status === "CLOSED" ? (
              <InfoNotice>{d.supportPortalThreadClosedNote}</InfoNotice>
            ) : (
              <div className="flex flex-col gap-2">
                {replyNotice !== null ? <SuccessNotice>{replyNotice}</SuccessNotice> : null}
                <Textarea
                  id="portal-reply"
                  label={d.supportPortalReplyLabel}
                  value={reply}
                  onValueChange={setReply}
                />
                <Button variant="primary" loading={replyBusy} onClick={() => void sendReply()}>
                  {d.supportPortalReplyAction}
                </Button>
              </div>
            )}
          </>
        ) : null}
      </div>
    );
  }

  if (result !== null) {
    // THE SHOW-ONCE RESULT (the one-time link, the honest warning).
    const link = `/${locale}/support?t=${result.threadToken}`;
    return (
      <div className="flex flex-col gap-3">
        <SuccessNotice>{d.supportPortalSubmittedTitle}</SuccessNotice>
        <p className="text-sm text-gray-700">
          {d.supportPortalTicketNo}: <span dir="ltr" className="font-mono">{result.ticketNo}</span>
        </p>
        <p className="text-sm font-semibold text-gray-900">{d.supportPortalThreadLinkTitle}</p>
        <a
          dir="ltr"
          href={link}
          className="break-all rounded-md border border-subtle bg-surface-sunken p-2 font-mono text-xs text-primary-700 underline-offset-2 hover:underline"
        >
          {link}
        </a>
        <InfoNotice>{d.supportPortalThreadLinkNote}</InfoNotice>
      </div>
    );
  }

  // THE SUBMISSION FORM.
  return (
    <div className="flex flex-col gap-3">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      <Input id="portal-email" type="email" label={d.supportPortalEmail} value={email} onValueChange={setEmail} required />
      <Input id="portal-name" label={d.supportPortalName} value={name} onValueChange={setName} required />
      <Select
        label={d.supportPortalCategory}
        options={CATEGORIES.map((c) => ({ value: c.value, label: locale === "ar" ? c.ar : c.en }))}
        value={category}
        onValueChange={setCategory}
      />
      <Input id="portal-subject" label={d.supportPortalSubject} value={subject} onValueChange={setSubject} required />
      <Textarea id="portal-message" label={d.supportPortalMessage} value={message} onValueChange={setMessage} required />
      {/* THE HONEYPOT — visually hidden from humans, irresistible to bots. */}
      <div className="hidden" aria-hidden="true">
        <Input id="portal-company-website" label={d.supportPortalHoneypot} value={honeypot} onValueChange={setHoneypot} />
      </div>
      <Button variant="primary" loading={busy} onClick={() => void submit()}>
        {d.supportPortalSubmit}
      </Button>
      <p className="text-xs text-gray-500">{d.supportPortalChallengeNote}</p>
    </div>
  );
}
