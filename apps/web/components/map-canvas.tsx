"use client";

/**
 * PHASE-062 (W-224 — T-18, D-15): THE MAP CANVAS (R-13 — the v3.2
 * trio's second arm): a Web-Mercator tile canvas in PURE math —
 * no external map library (the PROVIDER-PORT discipline's own law:
 * the tile template arrives from the deployment's configuration,
 * never a hard-coded third-party provider in the code; the canvas
 * interpolates {z}/{x}/{y} and plots the markers by the projection).
 *
 * The tiles render as CSS backgrounds (never an <img> — the loading
 * of an unset tile stays invisible, never a broken-image glyph);
 * the markers render as absolutely-positioned chips (the numbered
 * visit order for route-composed customers, the small dot for the
 * standalone overlay); the attribution line renders with the map
 * (the provider's own license requirement).
 *
 * The container measures itself on mount + resize (responsive — the
 * projection adapts to the measured width); the zoom walks the
 * deployment's own ceiling (2..maxZoom); a provider-less canvas
 * NEVER renders here — the board degrades to its list before this
 * component mounts (the honest offline-safe fallback).
 */
import { useEffect, useMemo, useRef, useState, type JSX } from "react";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { cx } from "../lib/cx";

/** A plotted marker: the partner's point + the label + the route
 * composition (order null = the standalone overlay, never numbered). */
export interface MapMarker {
  readonly id: string;
  readonly lat: number;
  readonly lng: number;
  readonly label: string;
  readonly href?: string;
  /** The 1-based visit order on the marker's chip (null → the dot). */
  readonly order: number | null;
}

/** The Web-Mercator world pixel X at a zoom (the slippy convention). */
function worldX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * 256 * 2 ** zoom;
}

/** The Web-Mercator world pixel Y at a zoom (the secant latitude). */
function worldY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  const secant = Math.log(Math.tan(rad) + 1 / Math.cos(rad));
  return ((1 - secant / Math.PI) / 2) * 256 * 2 ** zoom;
}

const CANVAS_HEIGHT = 384;
const TILE = 256;

/** The integer floor division over the tile lattice (pure integer
 * arithmetic — never a floating-point rounding, ADR-0009's own law;
 * the negative arm rounds DOWN, the JS % keeps the dividend's sign). */
function floorDiv(value: number, tile: number): number {
  const quotient = (value - (value % tile)) / tile;
  return quotient * tile > value ? quotient - 1 : quotient;
}

export function MapCanvas({
  locale,
  tileUrl,
  attribution,
  maxZoom,
  markers,
}: {
  locale: Locale;
  /** The provider's tile template carrying {z}/{x}/{y}. */
  tileUrl: string;
  attribution: string;
  maxZoom: number;
  markers: readonly MapMarker[];
}): JSX.Element {
  const d = getDictionary(locale);
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  // null → THE AUTO-FIT LAW: the initial zoom fits the markers'
  // bounding box inside the canvas (the operator's own points, never an
  // arbitrary city); the +/- buttons pin an explicit zoom.
  const [zoomOverride, setZoomOverride] = useState<number | null>(null);

  // The measured width (responsive — the projection adapts). The
  // ResizeObserver rides the browser's own API; a runtime without it
  // (jsdom, the SSR probe) measures ONCE on mount — never a crash.
  useEffect(() => {
    const element = containerRef.current;
    if (element === null) {
      return;
    }
    const measure = (): void => setWidth(Math.max(element.clientWidth, 320));
    measure();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The center: the markers' centroid (the honest center — never a
  // fabricated location when the set is empty: the board handles
  // that case before mounting the canvas).
  const center = useMemo(() => {
    if (markers.length === 0) {
      return { lat: 24.7136, lng: 46.6753 };
    }
    let lat = 0;
    let lng = 0;
    for (const marker of markers) {
      lat += marker.lat;
      lng += marker.lng;
    }
    return { lat: lat / markers.length, lng: lng / markers.length };
  }, [markers]);

  // The auto-fit zoom: the largest zoom whose bounding box fits the
  // canvas (pure integer search over the zoom ladder — never a
  // floating-point rounding; the standalone 2+ set spans its own
  // window, a single point pins 13).
  const fitZoom = useMemo(() => {
    if (markers.length < 2) {
      return 13;
    }
    for (let z = maxZoom; z >= 2; z -= 1) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const marker of markers) {
        const x = worldX(marker.lng, z);
        const y = worldY(marker.lat, z);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      if (maxX - minX <= width - 48 && maxY - minY <= CANVAS_HEIGHT - 48) {
        return z;
      }
    }
    return 2;
  }, [markers, width, maxZoom]);

  const zoom = zoomOverride ?? fitZoom;

  const centerX = worldX(center.lng, zoom);
  const centerY = worldY(center.lat, zoom);
  const originX = centerX - width / 2;
  const originY = centerY - CANVAS_HEIGHT / 2;

  // The tile lattice covering the canvas (the floor of the origin to
  // the ceil of the far edge, clamped to the zoom's own world size).
  const tiles = useMemo(() => {
    const max = 2 ** zoom;
    const x0 = Math.max(0, floorDiv(originX, TILE));
    const y0 = Math.max(0, floorDiv(originY, TILE));
    const x1 = Math.min(max - 1, floorDiv(originX + width, TILE));
    const y1 = Math.min(max - 1, floorDiv(originY + CANVAS_HEIGHT, TILE));
    const out: { x: number; y: number; left: number; top: number; url: string }[] = [];
    for (let x = x0; x <= x1; x += 1) {
      for (let y = y0; y <= y1; y += 1) {
        out.push({
          x,
          y,
          left: x * TILE - originX,
          top: y * TILE - originY,
          url: tileUrl.replace("{z}", String(zoom)).replace("{x}", String(x)).replace("{y}", String(y)),
        });
      }
    }
    return out;
  }, [tileUrl, zoom, originX, originY, width]);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-md border border-subtle bg-surface-muted" style={{ height: CANVAS_HEIGHT }} ref={containerRef} role="img" aria-label={d.mapViewLabel}>
        {tiles.map((tile) => (
          <div
            key={`${tile.x}-${tile.y}`}
            className="absolute bg-cover bg-no-repeat"
            style={{ left: tile.left, top: tile.top, width: TILE, height: TILE, backgroundImage: `url("${tile.url}")` }}
          />
        ))}
        {markers.map((marker) => {
          const left = worldX(marker.lng, zoom) - originX;
          const top = worldY(marker.lat, zoom) - originY;
          const inside = left >= -32 && left <= width + 32 && top >= -32 && top <= CANVAS_HEIGHT + 32;
          if (!inside) {
            return null;
          }
          const chip = (
            <span
              className={cx(
                "absolute z-10 flex items-center justify-center rounded-full border-2 border-white text-xs font-semibold shadow-e2",
                marker.order === null
                  ? "h-3 w-3 bg-primary-600"
                  : "h-6 w-6 bg-primary-600 text-white",
              )}
              title={marker.label}
            >
              {marker.order ?? ""}
            </span>
          );
          return (
            <span key={marker.id} className="absolute z-10" style={{ left, top: top - 12 }}>
              {marker.href !== undefined ? (
                <a href={marker.href} aria-label={marker.label} className="block">
                  {chip}
                </a>
              ) : (
                chip
              )}
            </span>
          );
        })}
        <div className="absolute end-2 top-2 z-20 flex flex-col gap-1">
          <button
            type="button"
            aria-label={d.mapZoomIn}
            onClick={() => setZoomOverride(Math.min(maxZoom, zoom + 1))}
            className="h-7 w-7 rounded-sm border border-subtle bg-surface-card text-sm font-semibold text-gray-700 shadow-e1 hover:bg-surface-muted"
          >
            +
          </button>
          <button
            type="button"
            aria-label={d.mapZoomOut}
            onClick={() => setZoomOverride(Math.max(2, zoom - 1))}
            className="h-7 w-7 rounded-sm border border-subtle bg-surface-card text-sm font-semibold text-gray-700 shadow-e1 hover:bg-surface-muted"
          >
            −
          </button>
        </div>
      </div>
      {attribution !== "" && (
        <p className="text-xs text-gray-500">{attribution}</p>
      )}
    </div>
  );
}
