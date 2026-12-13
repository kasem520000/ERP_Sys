"use client";

/**
 * PHASE-061 (W-203 — T-13, D-14) — THE LOYALTY ADMIN CONSOLE at
 * /pos/loyalty: the programs register (the W-194 API's own web plane —
 * the earn rules PER_AMOUNT/PER_ITEM with the per-unit fields, the tier
 * ladder, the expiry policy, the valuation rate, the soft active flag)
 * + the per-partner accounts (the exactly-one-ACTIVE enrollment, the
 * DERIVED status) + the account LEDGER DRILL (the append-only
 * EARN/REDEEM/EXPIRE/ADJUST rows with the balance_after stamps + the
 * source-document links — G-77's own evidence) + the ADJUST act + the
 * SUSPEND/REACTIVATE act. The W-187 console conventions: the pools
 * degrade to empty (a 403 renders its forbidden state, never a crash);
 * identifiers render mono dir=ltr; the DATA-SLOT law (the rows render
 * verbatim, zero client-side recomputation — the tier/outstanding
 * folds stay SERVER-side); every write surfaces its typed error
 * localized. The SWEEP act is NOT here — the expiry sweep is the
 * pg-boss job's own act (W-195), never a console button; the ledger's
 * SWEEP rows render verbatim with their sweep batch ids.
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { LoyaltyAccountRow, LoyaltyLedgerRow, LoyaltyProgramRow, PartnerRow } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, SuccessNotice } from "./notices";

export type LoyaltyTab = "programs" | "accounts";

/** The enroll dialog's draft tier entries are server-parsed JSON — the
 * console sends the program create with the ladder verbatim. */
interface TierDraft {
  name: string;
  thresholdPoints: string;
  discountPercent: string;
}

export function PosLoyaltyConsole({
  locale,
  initialPrograms,
  initialAccounts,
  partners,
}: {
  locale: Locale;
  initialPrograms: readonly LoyaltyProgramRow[];
  initialAccounts: readonly LoyaltyAccountRow[];
  partners: readonly PartnerRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [tab, setTab] = useState<LoyaltyTab>("programs");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // -- the programs tab -----------------------------------------------------
  const [programs, setPrograms] = useState<readonly LoyaltyProgramRow[]>(initialPrograms);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [code, setCode] = useState("");
  const [earnKind, setEarnKind] = useState<"PER_AMOUNT" | "PER_ITEM">("PER_AMOUNT");
  const [pointsPerUnit, setPointsPerUnit] = useState("1");
  const [unitAmount, setUnitAmount] = useState("1");
  const [expiryDays, setExpiryDays] = useState("");
  const [valuationRate, setValuationRate] = useState("0.01");
  const [tiers, setTiers] = useState<readonly TierDraft[]>([]);

  // -- the accounts tab ----------------------------------------------------
  const [accounts, setAccounts] = useState<readonly LoyaltyAccountRow[]>(initialAccounts);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollProgram, setEnrollProgram] = useState("");
  const [enrollPartner, setEnrollPartner] = useState("");

  // -- the ledger drill + the adjust dialog ---------------------------------
  const [ledgerAccount, setLedgerAccount] = useState<LoyaltyAccountRow | null>(null);
  const [ledger, setLedger] = useState<readonly LoyaltyLedgerRow[]>([]);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustPoints, setAdjustPoints] = useState("");
  const [adjustReason, setAdjustReason] = useState("");

  const programLabel = useCallback(
    (id: string): string => {
      const program = programs.find((row) => row.id === id);
      if (program === undefined) return id;
      return locale === "ar" && program.nameAr !== null ? program.nameAr : program.name;
    },
    [programs, locale],
  );

  const partnerLabel = useCallback(
    (id: string): string => {
      const partner = partners.find((row) => row.id === id);
      return partner === undefined ? id : `${partner.code} — ${partner.name}`;
    },
    [partners],
  );

  const refreshPrograms = useCallback(async (): Promise<void> => {
    const result = await bffFetch<readonly LoyaltyProgramRow[]>("pos/loyalty/programs?limit=200");
    if (result.ok) setPrograms(result.data);
  }, []);

  const refreshAccounts = useCallback(async (): Promise<void> => {
    const result = await bffFetch<readonly LoyaltyAccountRow[]>("pos/loyalty/accounts?limit=200");
    if (result.ok) setAccounts(result.data);
  }, []);

  async function submitProgram(): Promise<void> {
    if (name.trim() === "" || code.trim() === "" || pointsPerUnit.trim() === "") {
      setError(d.posLoyaltyErrRequired);
      return;
    }
    setError(null);
    const result = await bffFetch<{ program: LoyaltyProgramRow }>("pos/loyalty/programs", {
      method: "POST",
      body: {
        name: name.trim(),
        nameAr: nameAr.trim() === "" ? null : nameAr.trim(),
        code: code.trim(),
        earnKind,
        earnPointsPerUnit: Number(pointsPerUnit),
        earnUnitAmount: Number(unitAmount),
        expiryDays: expiryDays.trim() === "" ? null : Number(expiryDays),
        valuationRate: Number(valuationRate),
        tiers: tiers
          .filter((tier) => tier.name.trim() !== "" && tier.thresholdPoints.trim() !== "")
          .map((tier) => ({
            name: tier.name.trim(),
            thresholdPoints: Number(tier.thresholdPoints),
            ...(tier.discountPercent.trim() !== "" ? { discountPercent: Number(tier.discountPercent) } : {}),
          })),
        note: null,
        noteAr: null,
      },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setCreateOpen(false);
    setName("");
    setNameAr("");
    setCode("");
    setTiers([]);
    await refreshPrograms();
    setNotice(formatMessage(d.posLoyaltyProgramCreated, { no: result.data.program.code }));
  }

  async function submitEnroll(): Promise<void> {
    if (enrollProgram === "" || enrollPartner === "") {
      setError(d.posLoyaltyErrRequired);
      return;
    }
    setError(null);
    const result = await bffFetch<{ account: LoyaltyAccountRow }>("pos/loyalty/accounts", {
      method: "POST",
      body: { programId: enrollProgram, partnerId: enrollPartner, note: null },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEnrollOpen(false);
    await refreshAccounts();
    setNotice(d.posLoyaltyEnrolled);
  }

  async function openLedger(account: LoyaltyAccountRow): Promise<void> {
    setError(null);
    const result = await bffFetch<readonly LoyaltyLedgerRow[]>(
      `pos/loyalty/accounts/${account.id}/ledger?limit=100`,
    );
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setLedger(result.data);
    setLedgerAccount(account);
  }

  async function submitAdjust(): Promise<void> {
    if (ledgerAccount === null || adjustPoints.trim() === "" || adjustReason.trim() === "") {
      setError(d.posLoyaltyErrRequired);
      return;
    }
    setError(null);
    const points = Number(adjustPoints);
    if (!Number.isInteger(points) || points === 0) {
      setError(d.posLoyaltyErrRequired);
      return;
    }
    const result = await bffFetch(`pos/loyalty/accounts/${ledgerAccount.id}/adjust`, {
      method: "POST",
      body: { points, reason: adjustReason.trim() },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setAdjustOpen(false);
    setAdjustPoints("");
    setAdjustReason("");
    await openLedger(ledgerAccount);
    setNotice(d.posLoyaltyAdjusted);
  }

  async function flipStatus(account: LoyaltyAccountRow): Promise<void> {
    setError(null);
    const next = account.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const result = await bffFetch(`pos/loyalty/accounts/${account.id}/status`, {
      method: "POST",
      body: { status: next },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    await refreshAccounts();
    setNotice(d.posLoyaltyAccountStatusChanged);
  }

  const tabs: readonly { id: LoyaltyTab; title: string }[] = [
    { id: "programs", title: d.posLoyaltyTabPrograms },
    { id: "accounts", title: d.posLoyaltyTabAccounts },
  ];

  return (
    <div className="flex flex-col gap-4">
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={d.posLoyaltyTitle}>
        {tabs.map((entry) => (
          <Button
            key={entry.id}
            size="sm"
            variant={tab === entry.id ? "primary" : "secondary"}
            onClick={() => {
              setTab(entry.id);
              setNotice(null);
              setError(null);
            }}
          >
            {entry.title}
          </Button>
        ))}
      </div>

      {tab === "programs" && (
        <Card title={d.posLoyaltyProgramsTitle}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{d.posLoyaltyProgramsHint}</p>
              <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
                {d.posLoyaltyAddProgramBtn}
              </Button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-start">
                    <th className="py-2 text-start">{d.posLoyaltyColCode}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColName}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColEarnRule}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColExpiry}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColRate}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColTiers}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColStatus}</th>
                  </tr>
                </thead>
                <tbody>
                  {programs.map((row) => (
                    <tr key={row.id} className="border-b border-subtle">
                      <td className="py-2 font-mono" dir="ltr">
                        {row.code}
                      </td>
                      <td className="py-2">{locale === "ar" && row.nameAr !== null ? row.nameAr : row.name}</td>
                      <td className="py-2">
                        <span className="font-mono" dir="ltr">
                          {row.earnKind}
                        </span>
                        <span className="ms-1 font-mono" dir="ltr">
                          {row.earnPointsPerUnit}/{row.earnUnitAmount}
                        </span>
                      </td>
                      <td className="py-2 font-mono" dir="ltr">
                        {row.expiryDays === null ? "—" : row.expiryDays}
                      </td>
                      <td className="py-2 font-mono" dir="ltr">
                        {row.valuationRate}
                      </td>
                      <td className="py-2 font-mono" dir="ltr">
                        {row.tiers === null ? "0" : row.tiers.length}
                      </td>
                      <td className="py-2">
                        <Badge>{row.isActive ? "ACTIVE" : "INACTIVE"}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {programs.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posLoyaltyProgramsEmpty}</p>}
            </div>
          </div>
        </Card>
      )}

      {tab === "accounts" && (
        <Card title={d.posLoyaltyAccountsTitle}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{d.posLoyaltyAccountsHint}</p>
              <Button
                variant="primary"
                size="sm"
                disabled={programs.length === 0 || partners.length === 0}
                onClick={() => {
                  setEnrollProgram(programs[0]?.id ?? "");
                  setEnrollPartner(partners[0]?.id ?? "");
                  setEnrollOpen(true);
                }}
              >
                {d.posLoyaltyEnrollBtn}
              </Button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-subtle text-start">
                    <th className="py-2 text-start">{d.posLoyaltyColProgram}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColPartner}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColEnrolledAt}</th>
                    <th className="py-2 text-start">{d.posLoyaltyColStatus}</th>
                    <th className="py-2 text-end">{d.posLoyaltyColActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((row) => (
                    <tr key={row.id} className="border-b border-subtle">
                      <td className="py-2">{programLabel(row.programId)}</td>
                      <td className="py-2">{partnerLabel(row.partnerId)}</td>
                      <td className="py-2 font-mono text-xs" dir="ltr">
                        {row.enrolledAt.slice(0, 10)}
                      </td>
                      <td className="py-2">
                        <Badge>{row.status}</Badge>
                      </td>
                      <td className="py-2 text-end">
                        <span className="flex flex-wrap justify-end gap-2">
                          <Button size="sm" variant="secondary" onClick={() => void openLedger(row)}>
                            {d.posLoyaltyLedgerBtn}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => void flipStatus(row)}>
                            {row.status === "ACTIVE" ? d.posLoyaltySuspendBtn : d.posLoyaltyReactivateBtn}
                          </Button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {accounts.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posLoyaltyAccountsEmpty}</p>}
            </div>
          </div>
        </Card>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen} title={d.posLoyaltyCreateTitle}>
        <div className="flex flex-col gap-3">
          <Input label={d.posLoyaltyFldName} value={name} onValueChange={setName} />
          <Input label={d.posLoyaltyFldNameAr} value={nameAr} onValueChange={setNameAr} />
          <Input label={d.posLoyaltyFldCode} value={code} onValueChange={setCode} placeholder="summer-2027" />
          <Select
            label={d.posLoyaltyFldEarnKind}
            value={earnKind}
            onValueChange={(value) => setEarnKind(value as "PER_AMOUNT" | "PER_ITEM")}
            options={[
              { value: "PER_AMOUNT", label: d.posLoyaltyEarnPerAmount },
              { value: "PER_ITEM", label: d.posLoyaltyEarnPerItem },
            ]}
          />
          <div className="flex gap-2">
            <Input label={d.posLoyaltyFldPointsPerUnit} value={pointsPerUnit} onValueChange={setPointsPerUnit} />
            <Input label={d.posLoyaltyFldUnitAmount} value={unitAmount} onValueChange={setUnitAmount} />
          </div>
          <div className="flex gap-2">
            <Input
              label={d.posLoyaltyFldExpiryDays}
              value={expiryDays}
              onValueChange={setExpiryDays}
              placeholder="365"
            />
            <Input
              label={d.posLoyaltyFldValuationRate}
              value={valuationRate}
              onValueChange={setValuationRate}
              placeholder="0.01"
            />
          </div>
          <p className="text-sm text-muted-foreground">{d.posLoyaltyTiersHint}</p>
          {tiers.map((tier, index) => (
            <div key={index} className="flex gap-2">
              <Input
                label={d.posLoyaltyFldTierName}
                value={tier.name}
                onValueChange={(value) =>
                  setTiers(tiers.map((entry, i) => (i === index ? { ...entry, name: value } : entry)))
                }
              />
              <Input
                label={d.posLoyaltyFldTierThreshold}
                value={tier.thresholdPoints}
                onValueChange={(value) =>
                  setTiers(tiers.map((entry, i) => (i === index ? { ...entry, thresholdPoints: value } : entry)))
                }
              />
              <Input
                label={d.posLoyaltyFldTierDiscount}
                value={tier.discountPercent}
                onValueChange={(value) =>
                  setTiers(tiers.map((entry, i) => (i === index ? { ...entry, discountPercent: value } : entry)))
                }
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setTiers(tiers.filter((_, i) => i !== index))}
                className="self-end"
              >
                {d.posLoyaltyRemoveTierBtn}
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setTiers([...tiers, { name: "", thresholdPoints: "", discountPercent: "" }])}
          >
            {d.posLoyaltyAddTierBtn}
          </Button>
          <div className="flex gap-2 pt-2">
            <Button variant="primary" onClick={() => void submitProgram()}>
              {d.commonSave}
            </Button>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={enrollOpen} onOpenChange={setEnrollOpen} title={d.posLoyaltyEnrollTitle}>
        <div className="flex flex-col gap-3">
          <Select
            label={d.posLoyaltyProgramPicker}
            value={enrollProgram}
            onValueChange={setEnrollProgram}
            options={programs.map((program) => ({
              value: program.id,
              label: locale === "ar" && program.nameAr !== null ? program.nameAr : program.name,
            }))}
          />
          <Select
            label={d.posLoyaltyPartnerPicker}
            value={enrollPartner}
            onValueChange={setEnrollPartner}
            options={partners.map((partner) => ({
              value: partner.id,
              label: `${partner.code} — ${partner.name}`,
            }))}
          />
          <div className="flex gap-2 pt-2">
            <Button variant="primary" onClick={() => void submitEnroll()}>
              {d.commonSave}
            </Button>
            <Button variant="secondary" onClick={() => setEnrollOpen(false)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={ledgerAccount !== null}
        onOpenChange={(open) => {
          if (!open) setLedgerAccount(null);
        }}
        title={`${d.posLoyaltyLedgerTitle} — ${ledgerAccount === null ? "" : partnerLabel(ledgerAccount.partnerId)}`}
      >
        <div className="flex flex-col gap-3">
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-start">
                  <th className="py-2 text-start">{d.posLoyaltyColKind}</th>
                  <th className="py-2 text-start">{d.posLoyaltyColPoints}</th>
                  <th className="py-2 text-start">{d.posLoyaltyColBalanceAfter}</th>
                  <th className="py-2 text-start">{d.posLoyaltyColSource}</th>
                  <th className="py-2 text-start">{d.posLoyaltyColDate}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="py-2">
                      <span className="font-mono" dir="ltr">
                        {row.kind}
                      </span>
                    </td>
                    <td className="py-2 font-mono" dir="ltr">
                      {row.points}
                    </td>
                    <td className="py-2 font-mono" dir="ltr">
                      {row.balanceAfter}
                    </td>
                    <td className="py-2">
                      <span className="font-mono" dir="ltr">
                        {row.sourceType}
                      </span>
                      {row.sourceId !== null && (
                        <span className="ms-1 font-mono text-xs" dir="ltr">
                          {row.sourceId.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td className="py-2 font-mono text-xs" dir="ltr">
                      {row.createdAt.slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ledger.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posLoyaltyLedgerEmpty}</p>}
          </div>
          <div className="flex gap-2">
            <Button
              variant="primary"
              onClick={() => {
                setAdjustOpen(true);
              }}
            >
              {d.posLoyaltyAdjustBtn}
            </Button>
            <Button variant="secondary" onClick={() => setLedgerAccount(null)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={adjustOpen}
        onOpenChange={(open) => {
          if (!open) setAdjustOpen(false);
        }}
        title={d.posLoyaltyAdjustTitle}
      >
        <div className="flex flex-col gap-3">
          <Input
            label={d.posLoyaltyAdjustPoints}
            value={adjustPoints}
            onValueChange={setAdjustPoints}
            placeholder="+25 / -10"
          />
          <Input label={d.posLoyaltyAdjustReason} value={adjustReason} onValueChange={setAdjustReason} />
          <div className="flex gap-2 pt-2">
            <Button variant="primary" onClick={() => void submitAdjust()}>
              {d.commonSave}
            </Button>
            <Button variant="secondary" onClick={() => setAdjustOpen(false)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
