/**
 * PHASE-063 (W-242 — T-12) THE JOFOTARA GATE BOARD's component tests
 * (the DATA-SLOT law: the board renders the api's OWN gate record
 * VERBATIM — zero client-side recomputation):
 *
 * - THE GATE RECORD renders every fact verbatim: the adapter id, the
 *   country code, the NOT-verified state + the REFUSED status badge,
 *   the four unmet gate items, the five owner-driven live-path steps,
 *   and the gate law sentence.
 * - THE DISCIPLINE NOTE renders (the stub's own honest statement —
 *   the product's status, never an authority-requirement claim).
 * - THE ABSENT AFFORDANCE: the board carries NO clearance act — the
 *   clearance attempt lives only at the api seam where it ALWAYS
 *   refuses typed (no button here can ever imply a live submission).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { JofotaraGateBoard } from "../jofotara-gate-board";
import type { JofotaraGateRecord } from "../../lib/api-types";

afterEach(() => {
  cleanup();
});

const GATE: JofotaraGateRecord = {
  adapterId: "jofotara",
  countryCode: "JO",
  regimeVerified: false,
  status: "REFUSED",
  unmetGateItems: [
    "GATE-1 the official JoFotara (Jordanian DTS) e-invoicing documentation review archived",
    "GATE-2 the owner's on-site taxpayer enrollment confirmed",
    "GATE-3 the sandbox environment exercised end-to-end with the owner's test credentials",
    "GATE-4 the scope-approving decision record written + the verification log's Jordan rows turned VERIFIED",
  ],
  liveIntegrationPath: [
    "1. the owner archives the official JoFotara documentation review (the ruleset, the payload schema, the QR specification — GATE-1)",
    "2. the owner enrolls on the JoFotara portal on-site and configures the tenant's endpoint + credentials at the deployment's environment seam (GATE-2 — never in this repo)",
    "3. the owner exercises the sandbox end-to-end and records the evidence (GATE-3)",
    "4. the owner writes the scope-approving decision record + the compliance-matrix Jordan rows turn VERIFIED (GATE-4)",
    "5. the verification lift lands as an owner-driven change: a verified wire adapter replaces this stub at the service seam (the typed interface stays; the fail-closed floors are removed only together with the verified adapter — never before)",
  ],
  gateLaw:
    "the ZATCA GATE discipline (PHASE-037's pattern): stub-until-verified, fail-closed, typed REQUIRES_VERIFICATION errors; no live clearance calls, no tables, no real credentials ever in the repo",
};

describe("PHASE-063 W-242 — the jofotara gate board (the stub's own honest status surface)", () => {
  it("renders the api's own gate record VERBATIM — every fact, zero recomputation", () => {
    render(<JofotaraGateBoard locale="en" gate={GATE} />);
    // The adapter + the country code (mono, dir=ltr — identifiers never translated).
    expect(screen.getAllByText("jofotara").length).toBeGreaterThan(0);
    expect(screen.getAllByText("JO").length).toBeGreaterThan(0);
    // The honest state: NOT verified + the REFUSED badge (the only
    // status the stub can ever produce — BR-061).
    expect(screen.getByText("NOT verified —")).toBeDefined();
    expect(screen.getByText("REFUSED")).toBeDefined();
    // The four unmet gate items, verbatim.
    for (const item of GATE.unmetGateItems) {
      expect(screen.getByText(item)).toBeDefined();
    }
    // The five owner-driven live-path steps, verbatim.
    for (const step of GATE.liveIntegrationPath) {
      expect(screen.getByText(step)).toBeDefined();
    }
    // The gate law sentence, verbatim.
    expect(screen.getByText(GATE.gateLaw)).toBeDefined();
  });

  it("renders the discipline note — the product's own status, never an authority-requirement claim", () => {
    render(<JofotaraGateBoard locale="en" gate={GATE} />);
    expect(
      screen.getByText(
        "The ZATCA GATE discipline: stub-until-verified, every clearance attempt refused with a typed error, and the live surface lifts only through an owner-driven change after verifying the official published JoFotara documentation — this states the product's own status and asserts no requirement of the Jordanian tax authority before official verification",
      ),
    ).toBeDefined();
  });

  it("carries NO clearance affordance — the clearance attempt lives only at the api seam where it always refuses typed", () => {
    const { container } = render(<JofotaraGateBoard locale="en" gate={GATE} />);
    // No button anywhere on the board (the absent affordance, never a
    // fake one — the W-240 law's own surface reading).
    expect(container.querySelectorAll("button")).toHaveLength(0);
  });

  it("renders AR parity — the Arabic-first side carries the real labels", () => {
    render(<JofotaraGateBoard locale="ar" gate={GATE} />);
    expect(screen.getByText("سجل البوابة — حالة الكعب الموثّق")).toBeDefined();
    expect(screen.getByText("بوابات التحقق الأربع غير المكتملة")).toBeDefined();
    expect(screen.getByText("مسار التشغيل الفعلي (خطوات يقوم بها المالك)")).toBeDefined();
    expect(screen.getByText("قاعدة البوابة")).toBeDefined();
    // The record's own facts stay verbatim in both locales.
    for (const item of GATE.unmetGateItems) {
      expect(screen.getByText(item)).toBeDefined();
    }
  });
});
