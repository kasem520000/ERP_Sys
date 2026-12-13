"use client";

/**
 * PHASE-061 (W-203 — T-13, D-14) — THE GIFT-CARD CONSOLE at
 * /pos/gift-cards: the card register (the W-196 API's own web plane — the
 * human card number, the balance ≥ 0 floor of last resort, the
 * ACTIVE/EXPIRED/VOID ladder) + THE LIABILITY READ (the W-203 G-78
 * GL-vs-register tie rendered verbatim — the SAME derivation the
 * period-close golden + the pos.gift-card-liability report assert, zero
 * client-side recomputation) + the ISSUE act (DR till · CR
 * GIFT_CARD_LIABILITY — the cash-account picker) + the TOP-UP act + the
 * VOID register act + the per-card LEDGER DRILL (the append-only
 * ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL rows with the reversal links
 * — INV-044's own evidence register). The W-187 console conventions: a
 * 403 renders the forbidden state (never a crash); identifiers render
 * mono dir=ltr; the DATA-SLOT law; every write surfaces its typed
 * error localized. THE CHECKOUT REDEEM IS NOT HERE — it rides the sale
 * path's own pos.sales.sell inside the sale UoW (the least-privilege
 * floor; the 0213 shape law: every REDEEM row names its sale).
 */
import { useCallback, useState } from "react";
import type { JSX } from "react";

import { Badge, Button, Dialog, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  CashAccountRow,
  GiftCardLedgerRow,
  GiftCardLiabilityTieRow,
  GiftCardRow,
  PartnerRow,
} from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatMessage, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";

export function PosGiftCardsConsole({
  locale,
  initialCards,
  liability,
  partners,
  cashAccounts,
}: {
  locale: Locale;
  initialCards: readonly GiftCardRow[];
  liability: GiftCardLiabilityTieRow | null;
  partners: readonly PartnerRow[];
  cashAccounts: readonly CashAccountRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [cards, setCards] = useState<readonly GiftCardRow[]>(initialCards);

  // -- the issue dialog ----------------------------------------------------
  const [issueOpen, setIssueOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const [expiresOn, setExpiresOn] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [cashAccountId, setCashAccountId] = useState(cashAccounts[0]?.id ?? "");

  // -- the top-up + ledger drill dialogs ------------------------------------
  const [topUpCard, setTopUpCard] = useState<GiftCardRow | null>(null);
  const [topUpAmount, setTopUpAmount] = useState("");
  const [topUpCashAccountId, setTopUpCashAccountId] = useState(cashAccounts[0]?.id ?? "");
  const [ledgerCard, setLedgerCard] = useState<GiftCardRow | null>(null);
  const [ledger, setLedger] = useState<readonly GiftCardLedgerRow[]>([]);

  const partnerLabel = useCallback(
    (id: string | null): string => {
      if (id === null) return "—";
      const partner = partners.find((row) => row.id === id);
      return partner === undefined ? id : `${partner.code} — ${partner.name}`;
    },
    [partners],
  );

  const refreshCards = useCallback(async (): Promise<void> => {
    const result = await bffFetch<readonly GiftCardRow[]>("pos/gift-cards/cards?limit=200");
    if (result.ok) setCards(result.data);
  }, []);

  async function submitIssue(): Promise<void> {
    if (code.trim() === "" || amount.trim() === "" || cashAccountId === "") {
      setError(d.posGiftCardsErrRequired);
      return;
    }
    setError(null);
    const result = await bffFetch<{ card: GiftCardRow }>("pos/gift-cards/cards", {
      method: "POST",
      body: {
        code: code.trim(),
        name: name.trim() === "" ? null : name.trim(),
        nameAr: null,
        initialAmount: amount.trim(),
        currencyCode: currency.trim() === "" ? "SAR" : currency.trim().toUpperCase(),
        expiresOn: expiresOn.trim() === "" ? null : expiresOn.trim(),
        partnerId: partnerId === "" ? null : partnerId,
        cashAccountId,
        note: null,
        noteAr: null,
      },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setIssueOpen(false);
    setCode("");
    setName("");
    setAmount("");
    setExpiresOn("");
    await refreshCards();
    setNotice(formatMessage(d.posGiftCardsIssued, { no: result.data.card.code }));
  }

  async function submitTopUp(): Promise<void> {
    if (topUpCard === null || topUpAmount.trim() === "" || topUpCashAccountId === "") {
      setError(d.posGiftCardsErrRequired);
      return;
    }
    setError(null);
    const result = await bffFetch(`pos/gift-cards/cards/${topUpCard.id}/top-up`, {
      method: "POST",
      body: { amount: topUpAmount.trim(), cashAccountId: topUpCashAccountId },
    });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setTopUpCard(null);
    setTopUpAmount("");
    await refreshCards();
    setNotice(formatMessage(d.posGiftCardsToppedUp, { no: topUpCard.code }));
  }

  async function voidCard(row: GiftCardRow): Promise<void> {
    setError(null);
    const result = await bffFetch(`pos/gift-cards/cards/${row.id}/void`, { method: "POST" });
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    await refreshCards();
    setNotice(formatMessage(d.posGiftCardsVoided, { no: row.code }));
  }

  async function openLedger(row: GiftCardRow): Promise<void> {
    setError(null);
    const result = await bffFetch<readonly GiftCardLedgerRow[]>(
      `pos/gift-cards/cards/${row.id}/ledger?limit=100`,
    );
    if (!result.ok) {
      setError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setLedger(result.data);
    setLedgerCard(row);
  }

  const activeAccounts = cashAccounts.filter((account) => account.status === "ACTIVE");

  return (
    <div className="flex flex-col gap-4">
      {notice !== null && <SuccessNotice>{notice}</SuccessNotice>}
      {error !== null && <ErrorNotice>{error}</ErrorNotice>}

      {liability !== null && (
        <Card title={d.posGiftCardsLiabilityTitle}>
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">{d.posGiftCardsLiabilityHint}</p>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="text-xs text-muted-foreground">{d.posGiftCardsLiabilityGl}</p>
                <p className="font-mono" dir="ltr">
                  {liability.glSide}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{d.posGiftCardsLiabilityRegister}</p>
                <p className="font-mono" dir="ltr">
                  {liability.registerSide}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{d.posGiftCardsLiabilityStatus}</p>
                <Badge>{liability.tied ? d.posGiftCardsLiabilityTied : d.posGiftCardsLiabilityUntied}</Badge>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card title={d.posGiftCardsRegisterTitle}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{d.posGiftCardsHint}</p>
            <Button variant="primary" size="sm" onClick={() => setIssueOpen(true)}>
              {d.posGiftCardsIssueBtn}
            </Button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-start">
                  <th className="py-2 text-start">{d.posGiftCardsColCode}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColName}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColPartner}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColInitial}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColBalance}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColExpires}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColStatus}</th>
                  <th className="py-2 text-end">{d.posGiftCardsColActions}</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="py-2 font-mono" dir="ltr">
                      {row.code}
                    </td>
                    <td className="py-2">{locale === "ar" && row.nameAr !== null ? row.nameAr : (row.name ?? "—")}</td>
                    <td className="py-2">{partnerLabel(row.partnerId)}</td>
                    <td className="py-2 font-mono" dir="ltr">
                      {row.initialAmount}
                    </td>
                    <td className="py-2 font-mono" dir="ltr">
                      {row.balance} {row.currencyCode}
                    </td>
                    <td className="py-2 font-mono" dir="ltr">
                      {row.expiresOn === null ? "—" : row.expiresOn}
                    </td>
                    <td className="py-2">
                      <Badge>{row.status}</Badge>
                    </td>
                    <td className="py-2 text-end">
                      <span className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => void openLedger(row)}>
                          {d.posGiftCardsLedgerBtn}
                        </Button>
                        {row.status === "ACTIVE" && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => setTopUpCard(row)}>
                              {d.posGiftCardsTopUpBtn}
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => void voidCard(row)}>
                              {d.posGiftCardsVoidBtn}
                            </Button>
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {cards.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posGiftCardsEmpty}</p>}
          </div>
        </div>
      </Card>

      <Dialog open={issueOpen} onOpenChange={setIssueOpen} title={d.posGiftCardsIssueTitle}>
        <div className="flex flex-col gap-3">
          <Input label={d.posGiftCardsFldCode} value={code} onValueChange={setCode} placeholder="GC-2027-001" />
          <Input label={d.posGiftCardsFldName} value={name} onValueChange={setName} />
          <div className="flex gap-2">
            <Input label={d.posGiftCardsFldAmount} value={amount} onValueChange={setAmount} placeholder="100.0000" />
            <Input label={d.posGiftCardsFldCurrency} value={currency} onValueChange={setCurrency} placeholder="SAR" />
          </div>
          <Input label={d.posGiftCardsFldExpiresOn} value={expiresOn} onValueChange={setExpiresOn} placeholder="2027-12-31" />
          <Select
            label={d.posGiftCardsFldPartner}
            value={partnerId}
            onValueChange={setPartnerId}
            options={[
              { value: "", label: "—" },
              ...partners.map((partner) => ({
                value: partner.id,
                label: `${partner.code} — ${partner.name}`,
              })),
            ]}
          />
          <Select
            label={d.posGiftCardsFldCashAccount}
            value={cashAccountId}
            onValueChange={setCashAccountId}
            options={activeAccounts.map((account) => ({
              value: account.id,
              label: `${account.accountCode} — ${account.name}`,
            }))}
          />
          <InfoNotice>{d.posGiftCardsIssueHint}</InfoNotice>
          <div className="flex gap-2 pt-2">
            <Button variant="primary" onClick={() => void submitIssue()}>
              {d.commonSave}
            </Button>
            <Button variant="secondary" onClick={() => setIssueOpen(false)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={topUpCard !== null}
        onOpenChange={(open) => {
          if (!open) setTopUpCard(null);
        }}
        title={`${d.posGiftCardsTopUpTitle} — ${topUpCard?.code ?? ""}`}
      >
        <div className="flex flex-col gap-3">
          <Input label={d.posGiftCardsTopUpAmount} value={topUpAmount} onValueChange={setTopUpAmount} placeholder="50.0000" />
          <Select
            label={d.posGiftCardsFldCashAccount}
            value={topUpCashAccountId}
            onValueChange={setTopUpCashAccountId}
            options={activeAccounts.map((account) => ({
              value: account.id,
              label: `${account.accountCode} — ${account.name}`,
            }))}
          />
          <div className="flex gap-2 pt-2">
            <Button variant="primary" onClick={() => void submitTopUp()}>
              {d.commonSave}
            </Button>
            <Button variant="secondary" onClick={() => setTopUpCard(null)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={ledgerCard !== null}
        onOpenChange={(open) => {
          if (!open) setLedgerCard(null);
        }}
        title={`${d.posGiftCardsLedgerTitle} — ${ledgerCard?.code ?? ""}`}
      >
        <div className="flex flex-col gap-3">
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-subtle text-start">
                  <th className="py-2 text-start">{d.posGiftCardsColKind}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColAmount}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColBalanceAfter}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColSource}</th>
                  <th className="py-2 text-start">{d.posGiftCardsColDate}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id} className="border-b border-subtle">
                    <td className="py-2">
                      <span className="font-mono" dir="ltr">
                        {row.kind}
                      </span>
                      {row.reversalReason !== null && (
                        <span className="ms-1 text-xs text-muted-foreground" dir="ltr">
                          ({row.reversalReason})
                        </span>
                      )}
                    </td>
                    <td className="py-2 font-mono" dir="ltr">
                      {row.amount}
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
            {ledger.length === 0 && <p className="py-4 text-sm text-muted-foreground">{d.posGiftCardsLedgerEmpty}</p>}
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => setLedgerCard(null)}>
              {d.commonCancel}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
