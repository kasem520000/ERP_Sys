"use client";

/**
 * PHASE-057 (W-127 — T-12, CR-27; D-10): the saved-views panel — the
 * per-user named URL-filter sets on the LIST surfaces (the register's
 * dotted surface keys).
 *
 * THE LAWS:
 *
 * 1. THE VIEW ONLY WRITES THE URL, NEVER THE BOARD (D-10): applying a
 *    view navigates with the saved params (router.push — the server page
 *    re-runs the SAME filter set against the API); the DATA-SLOT boards
 *    stay verbatim renders. The panel never touches a board's own state.
 * 2. THE PER-USER ISOLATION (acceptance #6): the list read carries the
 *    caller's OWN rows plus the surface's explicitly shared rows ONLY
 *    (the API seam's own law); the panel marks the own rows and the
 *    shared-of-another rows (the share is the owner's explicit act —
 *    the toggle + the delete ride the owner's own rows only).
 * 3. THE HONEST HIDE: a tenant without the analytics entitlement (or a
 *    403 on the read) renders NO panel — the capability is simply not
 *    there, never an error state on a page the user reached fine.
 * 4. THE UNTRUSTED-ROW NARROWING: the filters jsonb is narrowed at the
 *    seam (the report-workspace localStorage precedent) — only the
 *    string-valued entries join the applied URL (a malformed value is
 *    skipped, never coerced into the URL).
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import { Badge, Button, Input, useToast } from "@erp/ui";

import { bffFetch } from "../lib/client-api";
import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { CurrentSession, SavedViewRowView } from "../lib/api-types";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

/** The untrusted-row narrowing (the localStorage precedent): only the
 * string-valued entries join the applied URL. */
export function savedViewParams(filters: Record<string, unknown>): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === "string") {
      params[key] = value;
    }
  }
  return params;
}

export function SavedViewsPanel({
  locale,
  surfaceKey,
  basePath,
  currentParams,
  session,
}: {
  locale: Locale;
  /** The register's dotted surface key (e.g. "audit.review"). */
  surfaceKey: string;
  /** The locale-agnostic route the apply navigates to (e.g. "/audit"). */
  basePath: string;
  /** The ACTIVE URL filter params (the server page's own parsing). */
  currentParams: Record<string, string>;
  /** The session read (the current user id — the own-row marking). */
  session: CurrentSession;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [views, setViews] = useState<readonly SavedViewRowView[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadViews = useCallback(async (): Promise<void> => {
    const result = await bffFetch<{ views: readonly SavedViewRowView[] }>(
      `analytics/views?surfaceKey=${encodeURIComponent(surfaceKey)}`,
    );
    if (result.ok) {
      setViews(result.data.views);
    } else {
      // THE HONEST HIDE: 403 (the feature flag / the plane's own gates)
      // renders NO panel — the page itself stays reachable.
      setUnavailable(result.status === 403 || result.error.code === "FORBIDDEN");
    }
  }, [surfaceKey]);

  useEffect(() => {
    void loadViews();
  }, [loadViews]);

  if (unavailable) {
    return <></>;
  }

  async function saveView(): Promise<void> {
    const trimmed = name.trim();
    if (trimmed === "") {
      return;
    }
    setSaving(true);
    try {
      const result = await bffFetch<SavedViewRowView>("analytics/views", {
        method: "POST",
        body: JSON.stringify({
          surfaceKey,
          name: trimmed,
          filters: currentParams,
          shared,
        }),
      });
      if (result.ok) {
        setName("");
        setShared(false);
        toast({ tone: "success", title: d.analyticsViewsSaved });
        await loadViews();
      } else {
        setNotice(
          result.error.code === "analytics/view-name-exists"
            ? d.analyticsViewsErrNameExists
            : (result.error.message ?? String(result.error.code)),
        );
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleShared(view: SavedViewRowView): Promise<void> {
    setBusyId(view.id);
    try {
      const result = await bffFetch<SavedViewRowView>(`analytics/views/${view.id}`, {
        method: "PATCH",
        body: JSON.stringify({ shared: !view.shared }),
      });
      if (result.ok) {
        toast({
          tone: "success",
          title: result.data.shared ? d.analyticsViewsSharedOn : d.analyticsViewsSharedOff,
        });
        await loadViews();
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  async function deleteView(view: SavedViewRowView): Promise<void> {
    setBusyId(view.id);
    try {
      const result = await bffFetch<void>(`analytics/views/${view.id}`, { method: "DELETE" });
      if (result.ok) {
        toast({ tone: "success", title: d.analyticsViewsDeleted });
        await loadViews();
      } else {
        setNotice(result.error.message ?? String(result.error.code));
      }
    } finally {
      setBusyId(null);
    }
  }

  function applyView(view: SavedViewRowView): void {
    // THE VIEW ONLY WRITES THE URL (D-10): the navigation carries the
    // saved params; the server page re-runs the SAME filter set — the
    // board itself stays a verbatim render.
    const params = new URLSearchParams(savedViewParams(view.filters));
    router.push(`/${locale}${basePath}?${params.toString()}`);
  }

  return (
    <Card title={d.analyticsViewsTitle} description={d.analyticsViewsHint}>
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}
      {views.length > 0 ? (
        <ul className="flex flex-col gap-2" data-testid="saved-views-list">
          {views.map((view) => {
            const own = view.userId === session.user.id;
            return (
              <li
                key={view.id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-subtle bg-surface px-3 py-2"
              >
                <span className="text-sm font-medium text-gray-900">{view.name}</span>
                {own ? (
                  <Badge tone="primary">{d.analyticsViewsOwnBadge}</Badge>
                ) : (
                  <Badge>{d.analyticsViewsSharedBadge}</Badge>
                )}
                <span className="ms-auto flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => applyView(view)}>
                    {d.analyticsViewsApply}
                  </Button>
                  {own && (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === view.id}
                        onClick={() => void toggleShared(view)}
                      >
                        {view.shared ? d.analyticsViewsUnshare : d.analyticsViewsShareToggle}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === view.id}
                        aria-label={d.analyticsViewsDelete}
                        onClick={() => void deleteView(view)}
                      >
                        {d.analyticsViewsDelete}
                      </Button>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">{d.analyticsViewsEmpty}</p>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-700">{d.analyticsViewsNameLabel}</span>
          <Input
            value={name}
            onValueChange={setName}
            placeholder={d.analyticsViewsNamePlaceholder}
            aria-label={d.analyticsViewsNameLabel}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={shared}
            onChange={(event) => setShared(event.target.checked)}
          />
          {d.analyticsViewsShareToggle}
        </label>
        <Button disabled={saving || name.trim() === ""} onClick={() => void saveView()}>
          {d.analyticsViewsSave}
        </Button>
      </div>
    </Card>
  );
}
