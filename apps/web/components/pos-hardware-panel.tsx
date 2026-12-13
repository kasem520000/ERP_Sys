"use client";

/**
 * PHASE-061 (W-202 — T-11/T-12, D-11/D-14) — THE HARDWARE SETTINGS PANEL:
 * the register of per-station devices (the 0214 `pos_hardware_profiles`
 * through the W-202 CRUD), the test actions (the W-200 web service's
 * client-side acts over WebUSB/WebSerial/the bridge — the physical acks
 * ride the owner's on-site checklist, disclosed), the e-receipt default
 * (the tenant_settings row through the standing tenancy settings seam),
 * the api-token admin (the W-199 register), and the scale prefix rules
 * (the W-201 settings row). The W-187 console conventions: the pools
 * degrade to empty (a 403 tab renders its forbidden state, never a
 * crash), identifiers render mono dir=ltr, the DATA-SLOT law (the rows
 * render verbatim, zero client-side recomputation), and every write
 * surfaces its typed error localized.
 *
 * THE HONEST BOUNDARIES: the test actions run in the BROWSER (a user
 * gesture per requestDevice prompt); the typed ack reports stamp back
 * to the register (POST :id/test-result) — the last tested at/result
 * columns are the register's own evidence trail. The panel NEVER writes
 * outside the profile/settings/token stores.
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { PosApiTokenListRow, PosHardwareProfileRow, PosTerminalRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedApiError } from "../lib/messages";
import {
  retainDisplay,
  retainPrinter,
  runTestDisplay,
  runTestDrawerKick,
  runTestPrint,
  type HardwareDeviceProfile,
  type HardwareTestReport,
} from "../lib/hardware/hardware-service";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

export interface ScalePrefixRuleDraft {
  prefix: string;
  embedded: "WEIGHT" | "PRICE";
  divisor: string;
  itemCodeDigits: "5" | "6";
}

export type HardwareTab = "profiles" | "ereceipt" | "tokens" | "scale";

const DEVICE_KINDS: readonly PosHardwareProfileRow["deviceKind"][] = [
  "PRINTER",
  "DRAWER",
  "DISPLAY",
  "SCALE",
  "LABEL",
];
const CONNECTIONS: readonly PosHardwareProfileRow["connection"][] = ["WEBUSB", "WEBSERIAL", "BRIDGE"];

/** The W-200 service projection from the register row (the overrides'
 * supported keys consumed verbatim). */
function toDeviceProfile(row: PosHardwareProfileRow): HardwareDeviceProfile {
  const overrides = row.overrides as Record<string, unknown>;
  const number = (value: unknown): number | undefined =>
    typeof value === "number" && Number.isSafeInteger(value) ? value : undefined;
  return {
    id: row.id,
    deviceKind: row.deviceKind,
    connection: row.connection,
    vendorId: row.vendorId ?? undefined,
    productId: row.productId ?? undefined,
    baudRate: number(overrides["baudRate"]),
    drawerPin: overrides["drawerPin"] === 5 ? 5 : overrides["drawerPin"] === 2 ? 2 : undefined,
    displayColumns: number(overrides["displayColumns"]),
    receiptSize: overrides["receiptSize"] === "58mm" ? "58mm" : "80mm",
    active: row.isActive,
  };
}

export function PosHardwarePanel({
  locale,
  terminals,
  initialProfiles,
  initialEReceiptDefault,
  initialTokens,
  initialScaleRules,
  canManageSettings,
  canManageTokens,
}: {
  locale: Locale;
  terminals: readonly PosTerminalRow[];
  initialProfiles: readonly PosHardwareProfileRow[];
  initialEReceiptDefault: "NONE" | "EMAIL" | "WHATSAPP" | "BOTH";
  initialTokens: readonly PosApiTokenListRow[];
  initialScaleRules: readonly ScalePrefixRuleDraft[];
  canManageSettings: boolean;
  canManageTokens: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const [tab, setTab] = useState<HardwareTab>("profiles");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // -- the profiles tab ------------------------------------------------------
  const [profiles, setProfiles] = useState<readonly PosHardwareProfileRow[]>(initialProfiles);
  const [createOpen, setCreateOpen] = useState(false);
  const [testReport, setTestReport] = useState<string | null>(null);
  const [kind, setKind] = useState<PosHardwareProfileRow["deviceKind"]>("PRINTER");
  const [connection, setConnection] = useState<PosHardwareProfileRow["connection"]>("BRIDGE");
  const [terminalId, setTerminalId] = useState(terminals[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [productId, setProductId] = useState("");
  const [receiptSize, setReceiptSize] = useState<"80mm" | "58mm">("80mm");
  const [drawerPin, setDrawerPin] = useState<"2" | "5">("2");

  // -- the settings tabs -----------------------------------------------------
  const [eReceiptDefault, setEReceiptDefault] = useState(initialEReceiptDefault);
  const [scaleRules, setScaleRules] = useState<readonly ScalePrefixRuleDraft[]>(initialScaleRules);

  // -- the tokens tab -------------------------------------------------------
  const [tokens, setTokens] = useState<readonly PosApiTokenListRow[]>(initialTokens);
  const [tokenName, setTokenName] = useState("");
  const [tokenScopes, setTokenScopes] = useState<string>("orders:push");
  const [tokenRate, setTokenRate] = useState("60");
  const [rawReveal, setRawReveal] = useState<string | null>(null);

  const refreshProfiles = useCallback(async (): Promise<void> => {
    const result = await bffFetch<readonly PosHardwareProfileRow[]>("pos/hardware/profiles");
    if (result.ok) {
      setProfiles(result.data);
    }
  }, []);

  async function createProfile(): Promise<void> {
    if (terminalId === "" || label.trim() === "") {
      setError(d.posHardwareErrRequired);
      return;
    }
    setError(null);
    const overrides: Record<string, unknown> = {};
    if (kind === "PRINTER" || kind === "LABEL") {
      overrides["receiptSize"] = receiptSize;
    }
    if (kind === "DRAWER") {
      overrides["drawerPin"] = Number(drawerPin);
    }
    if (connection === "WEBSERIAL" && kind === "DISPLAY") {
      overrides["displayColumns"] = 20;
    }
    const result = await bffFetch<PosHardwareProfileRow>("pos/hardware/profiles", {
      method: "POST",
      body: {
        terminalId,
        deviceKind: kind,
        connection,
        vendorId: vendorId.trim() === "" ? null : Number.parseInt(vendorId, 16),
        productId: productId.trim() === "" ? null : Number.parseInt(productId, 16),
        serialPath: null,
        label: label.trim(),
        labelAr: null,
        overrides,
        note: null,
        noteAr: null,
      },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setCreateOpen(false);
    setLabel("");
    setVendorId("");
    setProductId("");
    await refreshProfiles();
    setNotice(formatMessage(d.posHardwareProfileCreated, { no: result.data.label }));
  }

  async function deactivateProfile(row: PosHardwareProfileRow): Promise<void> {
    setError(null);
    const result = await bffFetch<PosHardwareProfileRow>(`pos/hardware/profiles/${row.id}`, {
      method: "PUT",
      body: { isActive: false },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    await refreshProfiles();
    setNotice(formatMessage(d.posHardwareProfileDeactivated, { no: row.label }));
  }

  /** The TEST ACTION: the client-side W-200 act + the typed ack stamped
   * back to the register row. The printer profiles' act also RETAINS the
   * transport for the counter's hot path (the panel's connect act). */
  async function testProfile(row: PosHardwareProfileRow): Promise<void> {
    setError(null);
    setTestReport(null);
    const profile = toDeviceProfile(row);
    let report: HardwareTestReport;
    if (row.deviceKind === "DISPLAY") {
      report = await runTestDisplay(profile);
    } else if (row.deviceKind === "DRAWER") {
      report = await runTestDrawerKick(profile);
    } else {
      // PRINTER + LABEL ride the print act (the W-202 label branch).
      report = await runTestPrint(profile, locale === "en" ? "en" : "ar");
    }
    const summary = report.ok
      ? formatMessage(d.posHardwareTestOk, {
          transport: report.transport,
          bytes: String(report.bytes),
        })
      : formatMessage(d.posHardwareTestFailed, { detail: report.detail });
    setTestReport(`${row.label}: ${summary}`);
    if (report.ok && (row.deviceKind === "PRINTER" || row.deviceKind === "LABEL")) {
      await retainPrinter(profile).catch(() => undefined);
    }
    if (report.ok && row.deviceKind === "DISPLAY") {
      await retainDisplay(profile).catch(() => undefined);
    }
    await bffFetch(`pos/hardware/profiles/${row.id}/test-result`, {
      method: "POST",
      body: { result: summary.slice(0, 200) },
    });
    await refreshProfiles();
  }

  async function saveEReceiptDefault(): Promise<void> {
    setError(null);
    const result = await bffFetch("tenancy/settings/pos.e_receipt_default", {
      method: "PUT",
      body: { value: eReceiptDefault },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(d.posHardwareEReceiptSaved);
  }

  async function saveScaleRules(): Promise<void> {
    setError(null);
    const rules = scaleRules
      .filter((rule) => /^\d{2}$/.test(rule.prefix) && Number.isInteger(Number(rule.divisor)) && Number(rule.divisor) > 0)
      .map((rule) => ({
        prefix: rule.prefix,
        embedded: rule.embedded,
        divisor: Number(rule.divisor),
        itemCodeDigits: Number(rule.itemCodeDigits) as 5 | 6,
      }));
    const result = await bffFetch("tenancy/settings/pos.scale_prefix_rules", {
      method: "PUT",
      body: { value: rules },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setNotice(d.posHardwareScaleSaved);
  }

  async function issueToken(): Promise<void> {
    if (tokenName.trim() === "") {
      setError(d.posHardwareErrRequired);
      return;
    }
    setError(null);
    const result = await bffFetch<{ rawToken: string }>("pos/tokens", {
      method: "POST",
      body: {
        name: tokenName.trim(),
        scopes: tokenScopes === "both" ? ["orders:push", "catalog:read"] : [tokenScopes],
        rateLimitPerMinute: Number(tokenRate) > 0 ? Number(tokenRate) : 60,
      },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRawReveal(result.data.rawToken); // THE SHOW-ONCE RAW — this response only
    setTokenName("");
    const refresh = await bffFetch<readonly PosApiTokenListRow[]>("pos/tokens");
    if (refresh.ok) {
      setTokens(refresh.data);
    }
  }

  async function revokeToken(row: PosApiTokenListRow): Promise<void> {
    setError(null);
    const result = await bffFetch(`pos/tokens/${row.id}/revoke`, { method: "POST" });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    const refresh = await bffFetch<readonly PosApiTokenListRow[]>("pos/tokens");
    if (refresh.ok) {
      setTokens(refresh.data);
    }
    setNotice(formatMessage(d.posHardwareTokenRevoked, { no: row.tokenNo }));
  }

  const tabs: readonly { id: HardwareTab; title: string }[] = [
    { id: "profiles", title: d.posHardwareTabProfiles },
    { id: "ereceipt", title: d.posHardwareTabEReceipt },
    { id: "tokens", title: d.posHardwareTabTokens },
    { id: "scale", title: d.posHardwareTabScale },
  ];

  return (
    <div className="flex flex-col gap-4">
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={d.posHardwareTitle}>
        {tabs.map((entry) => (
          <Button
            key={entry.id}
            size="sm"
            variant={tab === entry.id ? "primary" : "secondary"}
            onClick={() => {
              setTab(entry.id);
              setNotice(null);
              setError(null);
              setTestReport(null);
            }}
          >
            {entry.title}
          </Button>
        ))}
      </div>

      {tab === "profiles" && (
        <Card title={d.posHardwareProfilesTitle}>
          <div className="flex flex-col gap-3">
            {testReport !== null && <InfoNotice>{testReport}</InfoNotice>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{d.posHardwareProfilesHint}</p>
              <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                {d.posHardwareAddBtn}
              </Button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-start">
                    <th className="py-2 text-start">{d.posHardwareColLabel}</th>
                    <th className="py-2 text-start">{d.posHardwareColKind}</th>
                    <th className="py-2 text-start">{d.posHardwareColConnection}</th>
                    <th className="py-2 text-start">{d.posHardwareColTerminal}</th>
                    <th className="py-2 text-start">{d.posHardwareColTested}</th>
                    <th className="py-2 text-end">{d.posHardwareColActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map((row) => {
                    const terminal = terminals.find((t) => t.id === row.terminalId);
                    return (
                      <tr key={row.id} className="border-b border-subtle">
                        <td className="py-2">{row.label}</td>
                        <td className="py-2">
                          <span className="font-mono" dir="ltr">
                            {row.deviceKind}
                          </span>
                        </td>
                        <td className="py-2">
                          <span className="font-mono" dir="ltr">
                            {row.connection}
                          </span>
                        </td>
                        <td className="py-2 font-mono" dir="ltr">
                          {terminal?.code ?? row.terminalId}
                        </td>
                        <td className="py-2 text-xs">
                          {row.lastTestedAt === null ? (
                            <span>—</span>
                          ) : (
                            <span>
                              {row.lastTestedAt.slice(0, 16).replace("T", " ")} · {row.lastTestResult}
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-end">
                          <span className="flex flex-wrap justify-end gap-2">
                            {row.isActive ? (
                              <>
                                <Button size="sm" variant="secondary" onClick={() => void testProfile(row)}>
                                  {d.posHardwareTestBtn}
                                </Button>
                                <Button size="sm" variant="secondary" onClick={() => void deactivateProfile(row)}>
                                  {d.posHardwareDeactivateBtn}
                                </Button>
                              </>
                            ) : (
                              <Badge>{d.posHardwareInactive}</Badge>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {profiles.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posHardwareEmpty}</p>}
            </div>
          </div>
        </Card>
      )}

      {tab === "ereceipt" && (
        <Card title={d.posHardwareEReceiptTitle}>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{d.posHardwareEReceiptHint}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                label={d.posHardwareEReceiptField}
                value={eReceiptDefault}
                onValueChange={(value) => setEReceiptDefault(value as typeof eReceiptDefault)}
                options={[
                  { value: "NONE", label: d.posHardwareEReceiptNone },
                  { value: "EMAIL", label: d.posHardwareEReceiptEmail },
                  { value: "WHATSAPP", label: d.posHardwareEReceiptWhatsapp },
                  { value: "BOTH", label: d.posHardwareEReceiptBoth },
                ]}
              />
              <Button
                variant="primary"
                size="sm"
                disabled={!canManageSettings}
                onClick={() => void saveEReceiptDefault()}
              >
                {d.posHardwareSaveBtn}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {tab === "tokens" && (
        <Card title={d.posHardwareTokensTitle}>
          <div className="flex flex-col gap-3">
            {rawReveal !== null && (
              <InfoNotice>
                {d.posHardwareTokenShowOnce}: <span className="font-mono break-all" dir="ltr">{rawReveal}</span>
              </InfoNotice>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <Input label={d.posHardwareTokenName} value={tokenName} onValueChange={setTokenName} />
              <Select
                label={d.posHardwareTokenScopes}
                value={tokenScopes}
                onValueChange={setTokenScopes}
                options={[
                  { value: "orders:push", label: "orders:push" },
                  { value: "catalog:read", label: "catalog:read" },
                  { value: "both", label: d.posHardwareTokenBothScopes },
                ]}
              />
              <Input label={d.posHardwareTokenRate} value={tokenRate} onValueChange={setTokenRate} />
              <Button variant="primary" size="sm" disabled={!canManageTokens} onClick={() => void issueToken()}>
                {d.posHardwareTokenIssueBtn}
              </Button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle">
                    <th className="py-2 text-start">{d.posHardwareTokenNo}</th>
                    <th className="py-2 text-start">{d.posHardwareTokenName}</th>
                    <th className="py-2 text-start">{d.posHardwareTokenScopes}</th>
                    <th className="py-2 text-start">{d.posHardwareTokenStatus}</th>
                    <th className="py-2 text-end">{d.posHardwareColActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {tokens.map((row) => (
                    <tr key={row.id} className="border-b border-subtle">
                      <td className="py-2 font-mono" dir="ltr">
                        {row.tokenNo}
                      </td>
                      <td className="py-2">{row.name}</td>
                      <td className="py-2 font-mono" dir="ltr">
                        {row.scopes.join(" · ")}
                      </td>
                      <td className="py-2">
                        <Badge>{row.status}</Badge>
                      </td>
                      <td className="py-2 text-end">
                        {row.status === "ACTIVE" ? (
                          <Button size="sm" variant="secondary" disabled={!canManageTokens} onClick={() => void revokeToken(row)}>
                            {d.posHardwareTokenRevokeBtn}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {tokens.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posHardwareEmpty}</p>}
            </div>
          </div>
        </Card>
      )}

      {tab === "scale" && (
        <Card title={d.posHardwareScaleTitle}>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{d.posHardwareScaleHint}</p>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle">
                    <th className="py-2 text-start">{d.posHardwareScalePrefix}</th>
                    <th className="py-2 text-start">{d.posHardwareScaleEmbedded}</th>
                    <th className="py-2 text-start">{d.posHardwareScaleDivisor}</th>
                    <th className="py-2 text-start">{d.posHardwareScaleWindow}</th>
                    <th className="py-2 text-end">{d.posHardwareColActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {scaleRules.map((rule, index) => (
                    <tr key={`${rule.prefix}-${index}`} className="border-b border-subtle">
                      <td className="py-2 font-mono" dir="ltr">
                        {rule.prefix}
                      </td>
                      <td className="py-2 font-mono" dir="ltr">
                        {rule.embedded}
                      </td>
                      <td className="py-2 font-mono" dir="ltr">
                        {rule.divisor}
                      </td>
                      <td className="py-2 font-mono" dir="ltr">
                        {rule.itemCodeDigits}
                      </td>
                      <td className="py-2 text-end">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setScaleRules(scaleRules.filter((_, i) => i !== index))}
                        >
                          {d.posHardwareScaleRemoveBtn}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setScaleRules([
                    ...scaleRules,
                    { prefix: "20", embedded: "WEIGHT", divisor: "1000", itemCodeDigits: "5" },
                  ])
                }
              >
                {d.posHardwareScaleAddBtn}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!canManageSettings}
                onClick={() => void saveScaleRules()}
              >
                {d.posHardwareSaveBtn}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={d.posHardwareAddBtn}
      >
        <div className="flex flex-col gap-3">
          <Select
            label={d.posHardwareColKind}
            value={kind}
            onValueChange={(value) => setKind(value as PosHardwareProfileRow["deviceKind"])}
            options={DEVICE_KINDS.map((entry) => ({ value: entry, label: entry }))}
          />
          <Select
            label={d.posHardwareColTerminal}
            value={terminalId}
            onValueChange={setTerminalId}
            options={terminals.map((terminal) => ({
              value: terminal.id,
              label: `${terminal.code} — ${terminal.name}`,
            }))}
          />
          <Select
            label={d.posHardwareColConnection}
            value={connection}
            onValueChange={(value) => setConnection(value as PosHardwareProfileRow["connection"])}
            options={CONNECTIONS.map((entry) => ({ value: entry, label: entry }))}
          />
          <Input label={d.posHardwareColLabel} value={label} onValueChange={setLabel} />
          <div className="flex gap-2">
            <Input
              label={d.posHardwareVendorId}
              value={vendorId}
              onValueChange={setVendorId}
              placeholder="04b8"
            />
            <Input
              label={d.posHardwareProductId}
              value={productId}
              onValueChange={setProductId}
              placeholder="0e03"
            />
          </div>
          {(kind === "PRINTER" || kind === "LABEL") && (
            <Select
              label={d.posHardwareReceiptSize}
              value={receiptSize}
              onValueChange={(value) => setReceiptSize(value as "80mm" | "58mm")}
              options={[
                { value: "80mm", label: "80mm" },
                { value: "58mm", label: "58mm" },
              ]}
            />
          )}
          {kind === "DRAWER" && (
            <Select
              label={d.posHardwareDrawerPin}
              value={drawerPin}
              onValueChange={(value) => setDrawerPin(value as "2" | "5")}
              options={[
                { value: "2", label: "2" },
                { value: "5", label: "5" },
              ]}
            />
          )}
          <div className="flex gap-2 pt-2">
            <Button variant="primary" onClick={() => void createProfile()}>
              {d.posHardwareSaveBtn}
            </Button>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

