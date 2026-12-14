"use client";

/**
 * PHASE-062 (W-222 — T-14, CR-32; H-23): the locale packs board —
 * the pluggable additional-locale register's management surface.
 * THE LAWS:
 *
 * 1. THE DATA LAW: packs are installable DATA — the examples
 *    install through the SAME POST seam any caller-supplied pack
 *    rides (one-click install = the example payload posted
 *    verbatim); AR/EN stay canonical (the parity rule stays
 *    AR/EN-only — the canonical note surfaces the boundary).
 * 2. THE PLAN GATE (CR-36 f): the writes fail closed at the API
 *    (platform.locales.manage + platform.theming.locales); the
 *    board surfaces the typed refusal (the branding studio's own
 *    honest shape).
 * 3. THE RENDER PROOF (D-13): each pack previews through THE
 *    RENDER LADDER (packLookup: pack → en → the key itself) with
 *    the direction applied (dir=rtl for the Urdu pack — TB-08;
 *    dir=ltr for the French pack) — the overlay sample is the
 *    ladder's own output, never a re-implementation.
 * 4. THE HONEST UNINSTALL: removing a pack removes DATA (the
 *    0225 grants' own letter) — a confirm precedes the DELETE,
 *    and the refusal (403/422) surfaces with its status.
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import type { Dictionary } from "../i18n/dictionaries";
import { packDirection, packLookup, type PackMessages } from "../i18n/pack-render";
import type { Locale } from "../i18n/dictionaries";
import { bffFetch } from "../lib/client-api";
import type { ApiResult } from "../lib/api-types";

export interface LocalePackView {
  readonly id: string;
  readonly code: string;
  readonly name: Record<string, unknown>;
  readonly direction: string;
  readonly messages: Record<string, unknown>;
  readonly packVersion: number;
  readonly isEnabled: boolean;
}

export interface LocalePackExampleView {
  readonly code: string;
  readonly name: Record<string, unknown>;
  readonly direction: "ltr" | "rtl";
  readonly packVersion: number;
  readonly note: string | null;
  readonly messages: Record<string, string>;
}

/** The preview's STABLE sample keys — the shell keys the substrate
 * examples overlay (the render ladder's own output; the preview
 * panel proves both directions with the SAME lookup). */
const PREVIEW_KEYS: readonly (keyof Dictionary & string)[] = [
  "appTitle",
  "navHome",
  "navSettings",
  "settingsTitle",
  "signOut",
  "retryLabel",
];

function packName(pack: LocalePackView | LocalePackExampleView, locale: Locale): string {
  const label = pack.name[locale];
  if (typeof label === "string" && label.length > 0) {
    return label;
  }
  const fallback = pack.name.en;
  return typeof fallback === "string" && fallback.length > 0 ? fallback : pack.code;
}

export function LocalePacksBoard({
  locale,
  initial,
  examples,
  labels,
}: {
  readonly locale: Locale;
  readonly initial: readonly LocalePackView[];
  readonly examples: readonly LocalePackExampleView[];
  readonly labels: {
    readonly title: string;
    readonly subtitle: string;
    readonly installedTitle: string;
    readonly installedEmpty: string;
    readonly examplesTitle: string;
    readonly codeLabel: string;
    readonly nameLabel: string;
    readonly directionLabel: string;
    readonly directionLtr: string;
    readonly directionRtl: string;
    readonly versionLabel: string;
    readonly keysLabel: string;
    readonly enabledLabel: string;
    readonly disabledLabel: string;
    readonly enableAction: string;
    readonly disableAction: string;
    readonly installAction: string;
    readonly uninstallAction: string;
    readonly uninstallConfirm: string;
    readonly noticeInstalled: string;
    readonly noticeUpdated: string;
    readonly noticeRemoved: string;
    readonly actionFailed: string;
    readonly canonicalNote: string;
    readonly previewTitle: string;
    readonly previewNote: string;
    readonly previewAction: string;
  };
}): JSX.Element {
  const [packs, setPacks] = useState<readonly LocalePackView[]>(initial);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(
    initial.find((pack) => pack.isEnabled)?.code ?? initial[0]?.code ?? null,
  );

  const previewPack = packs.find((pack) => pack.code === previewCode) ?? null;

  const run = useCallback(
    async (
      code: string,
      action: () => Promise<ApiResult<unknown>>,
      successNotice: string,
    ) => {
      setBusyCode(code);
      setNotice(null);
      setError(null);
      const result = await action();
      if (!result.ok) {
        setError(`${labels.actionFailed} (${result.status})`);
        setBusyCode(null);
        return;
      }
      // Re-read the register after every write (the honest refresh —
      // the row's state is the API's own, never a local guess).
      const refreshed = await bffFetch<readonly LocalePackView[]>("ux/locale-packs");
      if (refreshed.ok) {
        setPacks(refreshed.data);
      }
      setNotice(successNotice);
      setBusyCode(null);
    },
    [labels.actionFailed],
  );

  const installExample = useCallback(
    (example: LocalePackExampleView) => {
      void run(
        example.code,
        () =>
          bffFetch("ux/locale-packs", {
            method: "POST",
            body: {
              code: example.code,
              name: example.name,
              direction: example.direction,
              messages: example.messages,
              packVersion: example.packVersion,
              note: example.note,
            },
          }),
        labels.noticeInstalled,
      ).then(() => {
        setPreviewCode((current) => current ?? example.code);
      });
    },
    [run, labels.noticeInstalled],
  );

  const setEnabled = useCallback(
    (pack: LocalePackView, isEnabled: boolean) => {
      void run(
        pack.code,
        () => bffFetch(`ux/locale-packs/${pack.id}`, { method: "PUT", body: { isEnabled } }),
        labels.noticeUpdated,
      );
    },
    [run, labels.noticeUpdated],
  );

  const uninstall = useCallback(
    (pack: LocalePackView) => {
      if (!window.confirm(labels.uninstallConfirm)) {
        return;
      }
      void run(
        pack.code,
        () => bffFetch(`ux/locale-packs/${pack.id}`, { method: "DELETE" }),
        labels.noticeRemoved,
      ).then(() => {
        setPreviewCode((current) => (current === pack.code ? null : current));
      });
    },
    [run, labels.uninstallConfirm, labels.noticeRemoved],
  );

  return (
    <section aria-labelledby="locale-packs-title" className="flex flex-col gap-4">
      <div>
        <h2 id="locale-packs-title" className="text-lg font-semibold text-gray-900">
          {labels.title}
        </h2>
        <p className="text-sm text-gray-600">{labels.subtitle}</p>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{labels.installedTitle}</h3>
        {packs.length === 0 ? (
          <p data-testid="locale-packs-empty" className="text-sm text-gray-500">
            {labels.installedEmpty}
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="locale-packs-list">
            {packs.map((pack) => (
              <li
                key={pack.id}
                data-testid={`locale-pack-${pack.code}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-default bg-surface-card px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-sm text-gray-900">{pack.code}</span>
                  <span className="text-sm text-gray-700">{packName(pack, locale)}</span>
                  <span className="text-xs text-gray-500">
                    {pack.direction === "rtl" ? labels.directionRtl : labels.directionLtr}
                  </span>
                  <span className="text-xs text-gray-500">
                    {labels.versionLabel} {pack.packVersion}
                  </span>
                  <span className="text-xs text-gray-500">
                    {labels.keysLabel} {Object.keys(pack.messages).length}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={
                      pack.isEnabled
                        ? "rounded bg-success-100 px-2 py-0.5 text-xs text-success-800"
                        : "rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600"
                    }
                  >
                    {pack.isEnabled ? labels.enabledLabel : labels.disabledLabel}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyCode === pack.code}
                    onClick={() => setEnabled(pack, !pack.isEnabled)}
                  >
                    {pack.isEnabled ? labels.disableAction : labels.enableAction}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyCode === pack.code}
                    onClick={() => setPreviewCode(pack.code)}
                  >
                    {labels.previewAction}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyCode === pack.code}
                    onClick={() => uninstall(pack)}
                  >
                    {labels.uninstallAction}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {notice !== null ? (
          <p role="status" data-testid="locale-packs-notice" className="text-sm text-gray-600">
            {notice}
          </p>
        ) : null}
        {error !== null ? (
          <p role="alert" data-testid="locale-packs-error" className="text-sm text-danger-700">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{labels.examplesTitle}</h3>
        <ul className="flex flex-col gap-2" data-testid="locale-packs-examples">
          {examples.map((example) => (
            <li
              key={example.code}
              data-testid={`locale-example-${example.code}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-default bg-surface-card px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm text-gray-900">{example.code}</span>
                <span className="text-sm text-gray-700">{packName(example, locale)}</span>
                <span className="text-xs text-gray-500">
                  {example.direction === "rtl" ? labels.directionRtl : labels.directionLtr}
                </span>
                <span className="text-xs text-gray-500">
                  {labels.keysLabel} {Object.keys(example.messages).length}
                </span>
              </div>
              <Button
                variant="primary"
                size="sm"
                disabled={busyCode === example.code}
                onClick={() => installExample(example)}
              >
                {labels.installAction}
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{labels.previewTitle}</h3>
        {previewPack === null ? (
          <p className="text-sm text-gray-500">{labels.installedEmpty}</p>
        ) : (
          <div
            dir={packDirection(previewPack.direction)}
            lang={previewPack.code}
            data-testid={`locale-preview-${previewPack.code}`}
            className="flex max-w-xl flex-col gap-1 rounded-md border border-default bg-surface-card px-3 py-2"
          >
            {PREVIEW_KEYS.map((key) => (
              <p key={key} className="text-sm text-gray-800">
                {packLookup(key, previewPack.messages as PackMessages)}
              </p>
            ))}
            <p className="text-xs text-gray-500">{labels.previewNote}</p>
          </div>
        )}
      </div>

      <p className="text-xs text-gray-500">{labels.canonicalNote}</p>
    </section>
  );
}
