"use client";

/**
 * PHASE-060 (W-183 — T-10, MASTER-PLAN D-11) — the fulfillment-planning
 * board at /{locale}/sales/deliveries?view=schedule: the server-read
 * delivery notes grouped by their scheduled_date (ascending), each date a
 * small section with its notes' windows; the unscheduled notes stand apart
 * as the backlog group. Pure presentational — no client fetching (the
 * page hands the rows in). The fields are logistics metadata ONLY (the
 * 0204 substrate surfaced); they never touch the journal axes (D-11).
 * Carrier tracking is NOT this plane — the honest 056 fallback note at
 * the top says so (the shipments plane is invoice-anchored).
 */
import type { JSX } from "react";

import { Badge } from "@erp/ui";

import { getDictionary, type Dictionary, type Locale } from "../i18n/dictionaries";
import type { DeliveryNoteRow } from "../lib/api-types";
import { salesStatusLabel } from "../lib/messages";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "09:00:00" (the PostgreSQL time read) → "09:00" — the crm-tasks HH:MM
 * precedent; a nonconforming value renders verbatim (honest). */
function hhmm(value: string): string {
  const head = value.slice(0, 5);
  return TIME_RE.test(head) ? head : value;
}

/** The per-date group (scheduledDate ascending — ISO dates sort
 * lexicographically). */
interface ScheduleDateGroup {
  date: string;
  rows: readonly DeliveryNoteRow[];
}

function groupByScheduledDate(rows: readonly DeliveryNoteRow[]): readonly ScheduleDateGroup[] {
  const buckets = new Map<string, DeliveryNoteRow[]>();
  for (const row of rows) {
    if (row.scheduledDate === null) continue;
    const bucket = buckets.get(row.scheduledDate);
    if (bucket === undefined) {
      buckets.set(row.scheduledDate, [row]);
    } else {
      bucket.push(row);
    }
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, grouped]) => ({ date, rows: grouped }));
}

/** One section's table — the same table classes as the other consoles
 * (the sales-channels console's own bordered table). The window renders
 * `windowFrom – windowTo` (or the honest "—" when unset). */
function NoteTable({ d, rows }: { d: Dictionary; rows: readonly DeliveryNoteRow[] }): JSX.Element {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/50">
          <tr>
            <th className="p-2 text-start">{d.salesDeliveryNo}</th>
            <th className="p-2 text-start">{d.salesCustomer}</th>
            <th className="p-2 text-start">{d.deliveriesScheduleBoardDate}</th>
            <th className="p-2 text-start">
              {d.deliveriesWindowFromLabel} – {d.deliveriesWindowToLabel}
            </th>
            <th className="p-2 text-start">{d.salesStatus}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const windowCell =
              row.windowFrom !== null || row.windowTo !== null
                ? `${row.windowFrom !== null ? hhmm(row.windowFrom) : "—"} – ${
                    row.windowTo !== null ? hhmm(row.windowTo) : "—"
                  }`
                : "—";
            return (
              <tr key={row.id} className="border-t">
                <td className="p-2 font-mono" dir="ltr">
                  {row.deliveryNo ?? row.id.slice(0, 8)}
                </td>
                <td className="p-2 font-mono text-xs" dir="ltr">
                  {row.customerId}
                </td>
                <td className="p-2 font-mono" dir="ltr">
                  {row.deliveryDate}
                </td>
                <td className="p-2 font-mono" dir="ltr">
                  {windowCell}
                </td>
                <td className="p-2">
                  <Badge tone={row.status === "POSTED" ? "primary" : "neutral"}>
                    {salesStatusLabel(d, row.status)}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SalesDeliverySchedule({
  locale,
  rows,
}: {
  locale: Locale;
  rows: readonly DeliveryNoteRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const scheduled = groupByScheduledDate(rows);
  const unscheduled = rows.filter((row) => row.scheduledDate === null);

  return (
    <section className="flex flex-col gap-6">
      {/* THE HONEST FALLBACK (the plan's own letter): the 056 shipping
       * plane is absent at this level — disclosed, not fabricated. */}
      <div className="rounded-lg border border-subtle bg-muted/30 px-4 py-3">
        <p className="text-sm text-muted-foreground" lang={locale}>
          {d.deliveriesScheduleFallback}
        </p>
      </div>

      <h2 className="text-lg font-semibold">{d.deliveriesScheduleTitle}</h2>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{d.deliveriesScheduleEmpty}</p>
      ) : (
        <div className="flex flex-col gap-6">
          {scheduled.map((group) => (
            <div key={group.date} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">
                {d.deliveriesScheduledOn}{" "}
                <span className="font-mono" dir="ltr">
                  {group.date}
                </span>
              </h3>
              <NoteTable d={d} rows={group.rows} />
            </div>
          ))}

          {unscheduled.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{d.deliveriesUnscheduled}</h3>
              <NoteTable d={d} rows={unscheduled} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
