"use client";

/**
 * PHASE-059 (W-163 — T-11, D-11) — THE SUPPORT AGENT WORKSPACE board:
 * the tickets board (the urgent-first honest order), the thread
 * inspection (the append-only ledger), the assignment, the status
 * ladder acts, and the agent reply (the first-response SLA stamp).
 * Every act POSTs/PATCHes through the BFF and re-reads the register
 * (the server's row is the truth).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Badge, Button, DataTable, Input, type DataTableSort } from "@erp/ui";

import { Card } from "./card";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  SupportConsoleMessageRow,
  SupportTicketConsoleRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  formatMessage,
  localizedApiError,
  ticketStatusLabel,
} from "../lib/messages";
import { ErrorNotice, SuccessNotice } from "./notices";
import { activeLocaleHeader } from "./table-header";

const LADDER: Record<string, string[]> = {
  NEW: ["OPEN", "SPAM"],
  OPEN: ["IN_PROGRESS", "RESOLVED", "SPAM"],
  IN_PROGRESS: ["RESOLVED", "SPAM"],
  RESOLVED: ["CLOSED"],
};

export function SupportConsoleBoard({
  locale,
  tickets,
}: {
  locale: Locale;
  tickets: readonly SupportTicketConsoleRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [board, setBoard] = useState<readonly SupportTicketConsoleRow[]>(tickets);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [openTicket, setOpenTicket] = useState<SupportTicketConsoleRow | null>(null);
  const [messages, setMessages] = useState<readonly SupportConsoleMessageRow[]>([]);
  const [reply, setReply] = useState("");

  async function refresh(): Promise<void> {
    setBusy("refresh");
    setError(null);
    const res = await bffFetch<readonly SupportTicketConsoleRow[]>("platform/support/tickets");
    setBusy(null);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setBoard(res.data);
    setNotice(null);
  }

  async function openThread(row: SupportTicketConsoleRow): Promise<void> {
    setBusy(`open:${row.id}`);
    setError(null);
    const res = await bffFetch<{ ticket: SupportTicketConsoleRow; messages: readonly SupportConsoleMessageRow[] }>(
      `platform/support/tickets/${encodeURIComponent(row.id)}`,
    );
    setBusy(null);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setOpenTicket(res.data.ticket);
    setMessages(res.data.messages);
  }

  async function transition(row: SupportTicketConsoleRow, target: string): Promise<void> {
    setBusy(`move:${row.id}`);
    setError(null);
    setNotice(null);
    const res = await bffFetch<SupportTicketConsoleRow>(
      `platform/support/tickets/${encodeURIComponent(row.id)}`,
      { method: "PATCH", body: { status: target } },
    );
    setBusy(null);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setBoard((rows) => rows.map((item) => (item.id === row.id ? res.data : item)));
    setNotice(formatMessage(d.supportConsoleTransitionedToast, {
      no: row.ticketNo,
      status: ticketStatusLabel(d, target),
    }));
  }

  async function sendReply(): Promise<void> {
    if (openTicket === null || reply.trim() === "") {
      return;
    }
    setBusy(`reply:${openTicket.id}`);
    setError(null);
    const res = await bffFetch<SupportTicketConsoleRow>(
      `platform/support/tickets/${encodeURIComponent(openTicket.id)}/messages`,
      { method: "POST", body: { body: reply.trim() } },
    );
    setBusy(null);
    if (!res.ok) {
      setError(localizedApiError(d, res.error, res.retryAfterSeconds));
      return;
    }
    setBoard((rows) => rows.map((item) => (item.id === openTicket.id ? res.data : item)));
    setOpenTicket(res.data);
    const thread = await bffFetch<{ ticket: SupportTicketConsoleRow; messages: readonly SupportConsoleMessageRow[] }>(
      `platform/support/tickets/${encodeURIComponent(openTicket.id)}`,
    );
    if (thread.ok) {
      setMessages(thread.data.messages);
    }
    setReply("");
    setNotice(formatMessage(d.supportConsoleRepliedToast, { no: openTicket.ticketNo }));
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      <Card
        title={d.supportConsoleBoardTitle}
        actions={
          <Button variant="secondary" loading={busy === "refresh"} onClick={() => void refresh()}>
            {d.supportConsoleRefresh}
          </Button>
        }
      >
        <DataTable
          columns={[
            {
              id: "ticket",
              header: activeLocaleHeader(d.supportConsoleColTicket),
              accessor: (row) => row.ticketNo,
              sortable: true,
              render: (row) => (
                <span className="flex min-w-0 flex-col">
                  <span dir="ltr" className="truncate font-mono text-xs text-muted-foreground">{row.ticketNo}</span>
                  <span className="truncate font-medium">{row.subject}</span>
                  <span className="truncate text-xs text-muted-foreground" dir="ltr">{row.requesterEmail}</span>
                </span>
              ),
            },
            {
              id: "category",
              header: activeLocaleHeader(d.supportConsoleColCategory),
              accessor: (row) => row.category,
              sortable: true,
            },
            {
              id: "priority",
              header: activeLocaleHeader(d.supportConsoleColPriority),
              accessor: (row) => row.priority,
              sortable: true,
              render: (row) => <Badge tone="neutral">{row.priority}</Badge>,
            },
            {
              id: "status",
              header: activeLocaleHeader(d.supportConsoleColStatus),
              accessor: (row) => row.status,
              sortable: true,
              render: (row) => <Badge tone="neutral">{ticketStatusLabel(d, row.status)}</Badge>,
            },
            {
              id: "assignee",
              header: activeLocaleHeader(d.supportConsoleColAssignee),
              accessor: (row) => row.assigneeName ?? "—",
              sortable: true,
            },
            {
              id: "messages",
              header: activeLocaleHeader(d.supportConsoleColMessages),
              accessor: (row) => String(row.messageCount),
              sortable: true,
              render: (row) => <span dir="ltr" className="font-mono text-xs">{row.messageCount}</span>,
            },
            {
              id: "acts",
              header: activeLocaleHeader(d.supportConsoleOpenThread),
              accessor: (row) => row.status,
              render: (row) => (
                <span className="flex flex-wrap gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busy === `open:${row.id}`}
                    onClick={() => void openThread(row)}
                  >
                    {d.supportConsoleOpenThread}
                  </Button>
                  {(LADDER[row.status] ?? []).map((target) => (
                    <Button
                      key={target}
                      variant="secondary"
                      size="sm"
                      loading={busy === `move:${row.id}`}
                      onClick={() => void transition(row, target)}
                    >
                      {formatMessage(d.supportConsoleTransitionAction, {
                        status: ticketStatusLabel(d, target),
                      })}
                    </Button>
                  ))}
                </span>
              ),
            },
          ]}
          rows={[...board]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          empty={{ title: d.supportConsoleEmpty }}
        />
        {openTicket !== null ? (
          <div className="mt-4 flex flex-col gap-3 rounded-md border border-default bg-surface-sunken p-4">
            <h3 className="text-md font-semibold">
              {d.supportConsoleThreadTitle} — <span dir="ltr" className="font-mono text-xs">{openTicket.ticketNo}</span>
            </h3>
            <ol className="flex max-h-72 flex-col gap-2 overflow-y-auto">
              {messages.map((entry) => (
                <li key={entry.id} className="rounded-md border border-subtle bg-surface-card p-2 text-sm">
                  <span className="block text-xs text-gray-500" dir="ltr">
                    {formatDateTime(entry.createdAt, locale)} —{" "}
                    {entry.sender === "AGENT" ? entry.senderName ?? "Agent" : openTicket.requesterName}
                  </span>
                  <span className="whitespace-pre-wrap">{entry.body}</span>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-60 flex-1">
                <Input
                  id="agent-reply"
                  label={d.supportConsoleReplyLabel}
                  value={reply}
                  onValueChange={setReply}
                />
              </div>
              <Button variant="primary" loading={busy === `reply:${openTicket.id}`} onClick={() => void sendReply()}>
                {d.supportConsoleReplyAction}
              </Button>
              <Button variant="secondary" onClick={() => setOpenTicket(null)}>
                {d.statusConsoleCloseForm}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
      <p className="max-w-3xl text-xs text-muted-foreground" lang={locale}>
        {d.supportConsoleSubtitle}
      </p>
    </div>
  );
}
