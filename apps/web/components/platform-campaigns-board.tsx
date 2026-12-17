"use client";

/**
 * PHASE-065 (W-276 — T-09, CR-35/D-16) — THE CAMPAIGNS CONSOLE BOARD
 * (the operator's authoring + delivery plane over the announcement
 * campaigns — the finops/ai-settings console patterns): the campaign
 * list (status chips · the segment summary · delivered_count) + the
 * authoring form (the bilingual title/body, the segment picks, the
 * channel, the schedule) + the activate/retire/deliver acts. The
 * delivery rides the 062 substrate + the 041 outbox only — never a
 * second notification engine.
 */
import { useCallback, useEffect, useState } from "react";
import type { JSX } from "react";

import { Button, Input, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import { ErrorNotice, InfoNotice } from "./notices";

interface CampaignRowView {
  readonly id: string;
  readonly kind: "ANNOUNCEMENT" | "TIP";
  readonly status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "RETIRED";
  readonly title: { readonly ar: string; readonly en: string };
  readonly channel: "IN_APP" | "IN_APP_EMAIL";
  readonly segment: {
    readonly plans?: readonly string[];
    readonly locales?: readonly string[];
    readonly minUsageModules?: number;
  };
  readonly deliveredCount: number;
  readonly scheduledAt: string | null;
  readonly publishedAt: string | null;
}

function statusClass(status: CampaignRowView["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "bg-success-weak text-success-text";
    case "COMPLETED":
      return "bg-surface-sunken text-gray-600";
    case "RETIRED":
      return "bg-danger-weak text-danger-text";
    case "SCHEDULED":
      return "bg-info-weak text-info-text";
    default:
      return "bg-warning-weak text-warning-text";
  }
}

export function PlatformCampaignsBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [rows, setRows] = useState<readonly CampaignRowView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [titleAr, setTitleAr] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyAr, setBodyAr] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [channel, setChannel] = useState<"IN_APP" | "IN_APP_EMAIL">("IN_APP");
  const [scheduledAt, setScheduledAt] = useState("");

  const load = useCallback(async () => {
    const result = await bffFetch<readonly CampaignRowView[]>(
      "platform/growth/campaigns",
    );
    if (result.ok) {
      setRows(result.data);
      setError(null);
    } else {
      setError(d.campaignsBoardError);
    }
  }, [d]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(path: string, body?: unknown): Promise<void> {
    setBusy(true);
    // PHASE-065 (W-278 — the W-226 catch repair): the body passes as the
    // OBJECT — bffFetch owns the JSON encoding (the house law; this line
    // pre-stringified at W-276, which double-encoded the create act's
    // payload into a JSON string the zod seam rightly refused).
    const result = await bffFetch<unknown>(path, {
      method: "POST",
      body,
    });
    setBusy(false);
    if (result.ok) {
      toast({ tone: "success", title: d.campaignsActDone });
      await load();
    } else {
      toast({ tone: "danger", title: d.campaignsActFailed });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.campaignsBoardTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.campaignsBoardTitle}</h2>
        <p className="mb-3 max-w-3xl text-xs text-gray-600">{d.campaignsBoardIntro}</p>
        {rows === null ? (
          <p className="text-sm text-gray-600">{d.campaignsLoading}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-600">{d.campaignsEmpty}</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-gray-700">
                  <th className="px-2 py-1 text-start">{d.campaignsColTitle}</th>
                  <th className="px-2 py-1 text-start">{d.campaignsColStatus}</th>
                  <th className="px-2 py-1 text-start">{d.campaignsColChannel}</th>
                  <th className="px-2 py-1 text-start">{d.campaignsColDelivered}</th>
                  <th className="px-2 py-1 text-start">{d.campaignsColActs}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="px-2 py-1">{row.title[locale]}</td>
                    <td className="px-2 py-1">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(row.status)}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td dir="ltr" className="px-2 py-1">{row.channel}</td>
                    <td dir="ltr" className="px-2 py-1 tabular-nums">{row.deliveredCount}</td>
                    <td className="px-2 py-1">
                      <span className="flex flex-wrap gap-2">
                        {row.status === "DRAFT" || row.status === "SCHEDULED" ? (
                          <Button
                            disabled={busy}
                            onClick={() => void act(`platform/growth/campaigns/${row.id}/activate`)}
                          >
                            {d.campaignsActivate}
                          </Button>
                        ) : null}
                        {row.status === "ACTIVE" || row.status === "COMPLETED" ? (
                          <Button
                            disabled={busy}
                            onClick={() => void act(`platform/growth/campaigns/${row.id}/deliver`)}
                          >
                            {d.campaignsDeliver}
                          </Button>
                        ) : null}
                        {row.status === "ACTIVE" ? (
                          <Button
                            disabled={busy}
                            onClick={() => void act(`platform/growth/campaigns/${row.id}/retire`)}
                          >
                            {d.campaignsRetire}
                          </Button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section
        className="rounded-lg border border-subtle bg-surface-card p-4"
        aria-label={d.campaignsCreateTitle}
      >
        <h2 className="mb-2 text-md font-semibold text-gray-900">{d.campaignsCreateTitle}</h2>
        <div className="flex max-w-xl flex-col gap-3">
          <Input id="campaign-title-ar" label={d.campaignsTitleAr} type="text" value={titleAr} onValueChange={setTitleAr} />
          <Input id="campaign-title-en" label={d.campaignsTitleEn} type="text" value={titleEn} onValueChange={setTitleEn} />
          <Input id="campaign-body-ar" label={d.campaignsBodyAr} type="text" value={bodyAr} onValueChange={setBodyAr} />
          <Input id="campaign-body-en" label={d.campaignsBodyEn} type="text" value={bodyEn} onValueChange={setBodyEn} />
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <Input
                id="campaign-channel"
                label={d.campaignsChannelLabel}
                type="text"
                value={channel}
                onValueChange={(v) => setChannel(v === "IN_APP_EMAIL" ? "IN_APP_EMAIL" : "IN_APP")}
              />
            </div>
            <div className="w-52">
              <Input
                id="campaign-schedule"
                label={d.campaignsScheduleLabel}
                type="text"
                value={scheduledAt}
                onValueChange={setScheduledAt}
                placeholder="2026-12-25T09:00:00Z"
              />
            </div>
            <Button
              variant="primary"
              disabled={busy || titleAr.trim() === "" || titleEn.trim() === "" || bodyAr.trim() === "" || bodyEn.trim() === ""}
              onClick={() =>
                void act("platform/growth/campaigns", {
                  kind: "ANNOUNCEMENT",
                  title: { ar: titleAr, en: titleEn },
                  body: { ar: bodyAr, en: bodyEn },
                  segment: {},
                  channel,
                  scheduledAt: scheduledAt.trim() === "" ? null : scheduledAt.trim(),
                })
              }
            >
              {d.campaignsCreate}
            </Button>
          </div>
          <InfoNotice>{d.campaignsDeliveryNote}</InfoNotice>
        </div>
      </section>
    </div>
  );
}
