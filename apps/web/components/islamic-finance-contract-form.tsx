"use client";

/**
 * PHASE-063 (W-239 — T-09, DF-10): THE CONTRACT AUTHORING FORM — the
 * murabaha/tawarruq register's own AUTHORING act editor (the
 * season-pack-form precedent):
 *
 * 1. THE AUTHORING ACT (rendered): a DRAFT contract + its DERIVED
 *    installment schedule — the schedule law is the api's OWN
 *    derivation (monthly due dates from the commencement, the
 *    cost/markup split Decimal-exact at 4dp with the remainder on the
 *    last, the murabaha identity per installment); the form NEVER
 *    re-implements the derivation in the browser (no client-side
 *    schedule mirror — the contract card's schedule grid renders the
 *    api's own rows, the single source). The honest note says exactly
 *    that.
 * 2. THE SoD ANCHOR (rendered): the act stamps created_by — the
 *    authoring user is the register's own SoD anchor (the creator
 *    never posts what they authored; a DIFFERENT poster with the SoD
 *    poster key posts — the confirm names the law).
 * 3. THE HONEST PICKER FALLBACKS: the customer picker rides the
 *    partners register (kind=CUSTOMER) and the product picker rides
 *    the family's own ACTIVE template register; when either read was
 *    unavailable (its own 403 floor), the form degrades to the
 *    manual-id input (the print-studio manual run-id precedent) —
 *    never a fabricated picker.
 * 4. THE MONEY FLOOR: the amounts are the api's own 4dp money
 *    strings (non-negative, at most 4dp — the typed refusal surfaces
 *    with its status, never a browser-side money math).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { bffFetch } from "../lib/client-api";
import type {
  IslamicFinanceContractView,
  IslamicFinanceProductView,
  PartnerRow,
} from "../lib/api-types";

export function IslamicFinanceContractForm({
  locale,
  products,
  customers,
  onCreated,
}: {
  locale: Locale;
  /** The family's own ACTIVE template register (the authoring floor:
   * a retired template never authors). */
  products: readonly IslamicFinanceProductView[];
  customers: readonly PartnerRow[];
  onCreated?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [contractNo, setContractNo] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [productId, setProductId] = useState("");
  const [costAmount, setCostAmount] = useState("");
  const [markupAmount, setMarkupAmount] = useState("");
  const [installmentCount, setInstallmentCount] = useState("6");
  const [startDate, setStartDate] = useState("");
  const [note, setNote] = useState("");
  const [noteAr, setNoteAr] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setSaving(true);
    setNotice(null);
    setError(null);
    const result = await bffFetch<IslamicFinanceContractView>(
      "localization/islamic-finance/contracts",
      {
        method: "POST",
        body: {
          contractNo,
          customerId,
          productId,
          costAmount,
          markupAmount,
          installmentCount: Number.parseInt(installmentCount, 10),
          startDate,
          note: note === "" ? null : note,
          noteAr: noteAr === "" ? null : noteAr,
        },
      },
    );
    setSaving(false);
    if (!result.ok) {
      // The typed refusal (the duplicate contract_no, the unknown
      // customer/product, the money/count/date floors, the retired
      // product's state refusal) surfaces with its status — the
      // honest shape, never a guess.
      setError(`${d.islamicFinanceActionFailed} (${result.status})`);
      return;
    }
    setNotice(d.islamicFinanceContractCreatedNotice);
    // The honest reset — the authored draft is the register's own row
    // now (its derived schedule renders on the contract card).
    setContractNo("");
    setCustomerId("");
    setProductId("");
    setCostAmount("");
    setMarkupAmount("");
    setInstallmentCount("6");
    setStartDate("");
    setNote("");
    setNoteAr("");
    await onCreated?.();
  }

  const canSubmit =
    contractNo.trim() !== "" &&
    customerId !== "" &&
    productId !== "" &&
    costAmount.trim() !== "" &&
    markupAmount.trim() !== "" &&
    installmentCount.trim() !== "" &&
    startDate !== "" &&
    !saving;

  return (
    <Card title={d.islamicFinanceContractCreateTitle} description={d.islamicFinanceContractFormHint}>
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Input
            label={d.islamicFinanceContractNoLabel}
            value={contractNo}
            onValueChange={setContractNo}
            required
          />
          {customers.length > 0 ? (
            <Select
              id="islamic-finance-contract-customer"
              label={d.islamicFinanceCustomerLabel}
              value={customerId}
              onValueChange={setCustomerId}
              options={[
                { value: "", label: d.islamicFinancePickerNone },
                ...customers.map((customer) => ({
                  value: customer.id,
                  label: `${customer.code} — ${locale === "ar" && customer.nameAr !== null ? customer.nameAr : customer.name}`,
                })),
              ]}
            />
          ) : (
            <Input
              label={d.islamicFinanceCustomerLabel}
              value={customerId}
              onValueChange={setCustomerId}
              hint={d.islamicFinanceManualIdHint}
              mono
            />
          )}
          {products.length > 0 ? (
            <Select
              id="islamic-finance-contract-product"
              label={d.islamicFinanceProductLabel}
              value={productId}
              onValueChange={setProductId}
              options={[
                { value: "", label: d.islamicFinancePickerNone },
                ...products
                  .filter((product) => product.status === "active")
                  .map((product) => ({
                    value: product.id,
                    label: `${product.code} — ${locale === "ar" && product.nameAr !== null ? product.nameAr : product.name}`,
                  })),
              ]}
            />
          ) : (
            <Input
              label={d.islamicFinanceProductLabel}
              value={productId}
              onValueChange={setProductId}
              hint={d.islamicFinanceManualIdHint}
              mono
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={d.islamicFinanceCostAmountLabel}
              value={costAmount}
              onValueChange={setCostAmount}
              inputMode="decimal"
              mono
              required
            />
            <Input
              label={d.islamicFinanceMarkupAmountLabel}
              value={markupAmount}
              onValueChange={setMarkupAmount}
              inputMode="decimal"
              mono
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={d.islamicFinanceInstallmentCountLabel}
              value={installmentCount}
              onValueChange={setInstallmentCount}
              inputMode="numeric"
              mono
              required
            />
            <label className="flex flex-col gap-1 text-sm">
              <span>{d.islamicFinanceStartDateLabel}</span>
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="rounded-md border border-input bg-background px-3 py-2"
                data-testid="islamic-finance-contract-start"
              />
            </label>
          </div>
          <Input label={d.islamicFinanceNoteLabel} value={note} onValueChange={setNote} />
          <Input label={d.islamicFinanceNoteArLabel} value={noteAr} onValueChange={setNoteAr} />
        </div>
        <div className="flex flex-col gap-3" data-testid="islamic-finance-contract-schedule-note">
          <InfoNotice>{d.islamicFinanceScheduleDerivedNote}</InfoNotice>
          <InfoNotice>{d.islamicFinanceSodAuthorNote}</InfoNotice>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Button disabled={!canSubmit} onClick={() => void submit()}>
          {d.islamicFinanceContractCreateAction}
        </Button>
      </div>
    </Card>
  );
}
