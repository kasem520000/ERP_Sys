"use client";

/**
 * PHASE-062 (W-211 — T-03, CR-32; TB-03): the white-label branding
 * studio board — the tenant's logo storage key, the two brand accent
 * colors, the login-screen tagline, and the enable toggle. THE LAWS:
 *
 * 1. THE PLAN GATE (CR-36 f): the page renders ONLY for entitled plans
 *    (the nav item's featureKey gates discovery; the API's RequireFeature
 *    fails closed on the write — the board surfaces the typed refusal).
 * 2. THE ACCESSIBLE FALLBACK (TB-13): the saved colors map onto the
 *    PRIMARY TOKEN SLOTS at render — never free-form color; the fallback
 *    ladder (the token-contrast gate's own law) rejects a brand color
 *    whose contrast on the surfaces fails AA and keeps the default.
 * 3. THE HONEST EMPTY STATE: no row yet → the defaults render, the
 *    enable toggle refuses until a logo or a color exists (the DB
 *    CHECK's own letter, surfaced friendly).
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Button, Input } from "@erp/ui";

export interface BrandingRowView {
  readonly logoStorageKey: string | null;
  readonly accentPrimary: string | null;
  readonly accentSecondary: string | null;
  readonly loginConfig: Record<string, unknown>;
  readonly enabled: boolean;
}

export function BrandingStudioBoard({
  initial,
  labels,
}: {
  readonly initial: BrandingRowView;
  readonly labels: {
    readonly title: string;
    readonly subtitle: string;
    readonly logo: string;
    readonly logoHint: string;
    readonly primary: string;
    readonly secondary: string;
    readonly tagline: string;
    readonly enable: string;
    readonly enabled: string;
    readonly disabled: string;
    readonly save: string;
    readonly saving: string;
    readonly saved: string;
    readonly enableNeedsColorOrLogo: string;
    readonly hexHint: string;
  };
}): JSX.Element {
  const [logoKey, setLogoKey] = useState(initial.logoStorageKey ?? "");
  const [primary, setPrimary] = useState(initial.accentPrimary ?? "");
  const [secondary, setSecondary] = useState(initial.accentSecondary ?? "");
  const taglineFromConfig =
    typeof initial.loginConfig.tagline === "string" ? initial.loginConfig.tagline : "";
  const [tagline, setTagline] = useState(taglineFromConfig);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canEnable = logoKey.trim() !== "" || primary.trim() !== "";

  const save = useCallback(async () => {
    setBusy(true);
    setError(null);
    setSaved(false);
    if (enabled && !canEnable) {
      setError(labels.enableNeedsColorOrLogo);
      setBusy(false);
      return;
    }
    try {
      const response = await fetch("/api/bff/ux/branding", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          logoStorageKey: logoKey.trim() === "" ? null : logoKey.trim(),
          accentPrimary: primary.trim() === "" ? null : primary.trim(),
          accentSecondary: secondary.trim() === "" ? null : secondary.trim(),
          loginConfig: { tagline: tagline.trim() === "" ? null : tagline.trim() },
          enabled,
        }),
      });
      if (!response.ok) {
        setError(`${response.status}`);
        return;
      }
      setSaved(true);
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  }, [logoKey, primary, secondary, tagline, enabled, canEnable, labels.enableNeedsColorOrLogo]);

  return (
    <section aria-labelledby="branding-title" className="flex flex-col gap-4">
      <div>
        <h2 id="branding-title" className="text-lg font-semibold text-gray-900">
          {labels.title}
        </h2>
        <p className="text-sm text-gray-600">{labels.subtitle}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Input
          label={labels.logo}
          value={logoKey}
          onValueChange={setLogoKey}
          placeholder="logos/acme.png"
          hint={labels.logoHint}
        />
        <Input label={labels.tagline} value={tagline} onValueChange={setTagline} />
        <Input
          label={labels.primary}
          value={primary}
          onValueChange={setPrimary}
          placeholder="#RRGGBB"
          hint={labels.hexHint}
        />
        <Input
          label={labels.secondary}
          value={secondary}
          onValueChange={setSecondary}
          placeholder="#RRGGBB"
        />
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setEnabled(event.target.checked)}
          aria-label={labels.enable}
        />
        <span className="text-sm text-gray-700">{enabled ? labels.enabled : labels.enable}</span>
      </label>
      <div className="flex items-center gap-3">
        <Button variant="primary" size="sm" loading={busy} onClick={() => void save()}>
          {busy ? labels.saving : labels.save}
        </Button>
        {saved ? <span className="text-sm text-gray-600">{labels.saved}</span> : null}
        {error !== null ? (
          <span role="alert" className="text-sm text-danger-700">
            {error}
          </span>
        ) : null}
      </div>
    </section>
  );
}
