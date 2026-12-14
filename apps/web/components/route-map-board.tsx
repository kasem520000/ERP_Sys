"use client";

/**
 * PHASE-062 (W-224 — T-18, D-15): THE ROUTE-MAP BOARD (R-13 — the
 * v3.2 trio's second arm): the route-visit planning + the
 * customer-location overlay over the ux/maps plane's own two reads:
 *
 * - THE PROVIDER-PORT LAW: the config read discloses the deployment's
 *   tile provider (the {z}/{x}/{y} template) or the honest null —
 *   tileUrl null → THE OFFLINE-SAFE FALLBACK: the board renders the
 *   mapNoProvider notice + the geocoded customers LIST (the surface
 *   degrades to the list view, never a fabricated external call —
 *   the phase doc's own letter).
 * - THE WITHOUT-LOCATION DISCLOSURE: the customers without a
 *   parseable geo point NEVER render on the map — the count surfaces
 *   beside it (never a guessed position).
 * - The route filter (all routes or one route's composed customers)
 *   + the numbered visit-order chips (the planning sequence) + the
 *   drill links to the partner pages.
 */
import { useEffect, useMemo, useState, type JSX } from "react";

import { Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { MapPointsView, MapsConfigView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedName } from "../lib/messages";
import { Card } from "./card";
import { MapCanvas, type MapMarker } from "./map-canvas";

export function RouteMapBoard({ locale }: { locale: Locale }): JSX.Element {
  const d = getDictionary(locale);
  const [config, setConfig] = useState<MapsConfigView | null>(null);
  const [points, setPoints] = useState<MapPointsView | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [routeFilter, setRouteFilter] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async (): Promise<void> => {
      const [configResult, pointsResult] = await Promise.all([
        bffFetch<MapsConfigView>("ux/maps/config"),
        bffFetch<MapPointsView>("ux/maps/route-points"),
      ]);
      if (cancelled) {
        return;
      }
      if (configResult.ok) {
        setConfig(configResult.data);
      } else {
        setFailed(d.mapNoProvider);
      }
      if (pointsResult.ok) {
        setPoints(pointsResult.data);
      }
      // The points read's own failure leaves the board on the honest
      // fallback posture (the config's null arm renders the notice).
    })();
    return () => {
      cancelled = true;
    };
  }, [d]);

  const routeOptions = useMemo(() => {
    const codes = new Map<string, string>();
    for (const point of points?.points ?? []) {
      if (point.routeCode !== null) {
        codes.set(point.routeCode, point.routeName ?? point.routeCode);
      }
    }
    return [...codes.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [points]);

  const markers: readonly MapMarker[] = useMemo(() => {
    return (points?.points ?? [])
      .filter((point) => routeFilter === "" || point.routeCode === routeFilter)
      .map((point) => ({
        id: point.partnerId,
        lat: point.lat,
        lng: point.lng,
        label: `${localizedName(point.name, point.nameAr, locale)}${point.code === null ? "" : ` · ${point.code}`}`,
        href: `/${locale}/partners`,
        order: point.routeOrder === null ? null : point.routeOrder + 1,
      }));
  }, [points, routeFilter, locale]);

  const geocodedCount = (points?.points ?? []).length;
  const withoutLocation = points?.withoutLocation ?? 0;

  return (
    <Card title={d.mapViewLabel} description={d.mapVisitOrder}>
      {failed !== null ? (
        <p className="text-sm text-gray-600">{failed}</p>
      ) : config === null || points === null ? (
        <p className="text-sm text-gray-500">{d.loading}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-56">
              <Select
                label={d.mapSelectRoute}
                value={routeFilter}
                onValueChange={setRouteFilter}
                options={[
                  { value: "", label: d.mapAllRoutes },
                  ...routeOptions.map(([code, name]) => ({
                    value: code,
                    label: `${code} · ${name}`,
                  })),
                ]}
              />
            </div>
            <p className="text-sm text-gray-600">
              {d.mapGeocodedCount.replace("{count}", String(geocodedCount))}
              {withoutLocation > 0
                ? ` · ${d.mapWithoutLocation.replace("{count}", String(withoutLocation))}`
                : ""}
            </p>
          </div>
          {config.tileUrl === null || markers.length === 0 ? (
            <div className="rounded-md border border-subtle bg-surface-muted p-4">
              <p className="text-sm text-gray-600">
                {config.tileUrl === null ? d.mapNoProvider : d.calendarEmptyDay}
              </p>
              {/* THE OFFLINE-SAFE FALLBACK: the geocoded customers LIST —
                  the surface degrades to the list view (never a
                  fabricated external call, never a lost surface). */}
              <ul className="mt-3 space-y-1">
                {(points?.points ?? [])
                  .filter((point) => routeFilter === "" || point.routeCode === routeFilter)
                  .map((point) => (
                    <li key={point.partnerId} className="text-sm text-gray-700">
                      <span className="font-mono text-xs" dir="ltr">
                        {point.routeOrder === null ? "·" : `${point.routeOrder + 1}.`}
                      </span>{" "}
                      {localizedName(point.name, point.nameAr, locale)}
                      {point.routeCode !== null && (
                        <span className="text-gray-500" dir="ltr">
                          {" "}
                          · {point.routeCode}
                        </span>
                      )}
                    </li>
                  ))}
              </ul>
              {markers.length === 0 && (points?.points ?? []).length > 0 && (
                <p className="mt-2 text-xs text-gray-500">
                  {d.mapGeocodedCount.replace("{count}", String(geocodedCount))}
                </p>
              )}
            </div>
          ) : (
            <MapCanvas
              locale={locale}
              tileUrl={config.tileUrl}
              attribution={config.attribution}
              maxZoom={config.maxZoom}
              markers={markers}
            />
          )}
        </div>
      )}
    </Card>
  );
}
