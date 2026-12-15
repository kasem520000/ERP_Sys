"use client";

/**
 * PHASE-063 (W-239 — T-09, DF-10): THE INSTRUMENT TEMPLATE CREATE FORM
 * — the murabaha/tawarruq product board's own authoring editor (the
 * season-pack-form precedent):
 *
 * 1. THE STRUCTURE LAW (rendered): an instrument template is a
 *    murabaha (cost-plus disclosed markup) or a tawarruq
 *    (commodity-deferred-sale) product binding THREE pairwise-distinct
 *    designated account refs to the chart of accounts — the cost
 *    account, the markup-receivable account, and the
 *    Islamic-finance-profit account (G-79's own shape; the api's own
 *    pairwise-distinct floor refuses a template with a repeated ref —
 *    the form carries the honest hint, never a client-side gate).
 * 2. THE HONEST PICKER FALLBACK (the season-form precedent): when the
 *    accounts register read was unavailable (its own 403 floor), the
 *    form degrades to the manual-id inputs — never a fabricated
 *    picker.
 * 3. THE METADATA LAW: the bilingual labels/notes ride the template;
 *    the account refs + structure are frozen at creation (a template
 *    with contracts against it never moves its legs — the api's own
 *    law, disclosed by the form's own hint).
 */
import { useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { ErrorNotice, InfoNotice, SuccessNotice } from "./notices";
import { bffFetch } from "../lib/client-api";
import type {
  AccountRow,
  IslamicFinanceProductView,
  IslamicFinanceStructure,
} from "../lib/api-types";
import { islamicFinanceStructureOptions } from "../lib/islamic-finance-labels";

export function IslamicFinanceProductForm({
  locale,
  accounts,
  onCreated,
}: {
  locale: Locale;
  accounts: readonly AccountRow[];
  onCreated?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [structure, setStructure] = useState<IslamicFinanceStructure>("murabaha");
  const [costAccountId, setCostAccountId] = useState("");
  const [markupReceivableAccountId, setMarkupReceivableAccountId] = useState("");
  const [profitAccountId, setProfitAccountId] = useState("");
  const [note, setNote] = useState("");
  const [noteAr, setNoteAr] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const distinct =
    costAccountId !== "" &&
    markupReceivableAccountId !== "" &&
    profitAccountId !== "" &&
    new Set([costAccountId, markupReceivableAccountId, profitAccountId]).size === 3;

  async function submit(): Promise<void> {
    setSaving(true);
    setNotice(null);
    setError(null);
    const result = await bffFetch<IslamicFinanceProductView>(
      "localization/islamic-finance/products",
      {
        method: "POST",
        body: {
          code,
          name,
          nameAr: nameAr === "" ? null : nameAr,
          structure,
          costAccountId,
          markupReceivableAccountId,
          profitAccountId,
          note: note === "" ? null : note,
          noteAr: noteAr === "" ? null : noteAr,
        },
      },
    );
    setSaving(false);
    if (!result.ok) {
      // The typed refusal (the name floors, the duplicate code, the
      // pairwise-distinct/accounts floors) surfaces with its status —
      // the honest shape, never a guess.
      setError(`${d.islamicFinanceActionFailed} (${result.status})`);
      return;
    }
    setNotice(d.islamicFinanceProductCreatedNotice);
    // The honest reset — the created template is the register's own
    // row now.
    setCode("");
    setName("");
    setNameAr("");
    setStructure("murabaha");
    setCostAccountId("");
    setMarkupReceivableAccountId("");
    setProfitAccountId("");
    setNote("");
    setNoteAr("");
    await onCreated?.();
  }

  const canSubmit = code.trim() !== "" && name.trim() !== "" && distinct && !saving;

  const accountOptions = accounts.map((account) => ({
    value: account.id,
    label: `${account.code} — ${locale === "ar" && account.nameAr !== null ? account.nameAr : account.name}`,
  }));

  function accountField(
    label: string,
    value: string,
    onChange: (value: string) => void,
    testid: string,
  ): JSX.Element {
    return accounts.length > 0 ? (
      <Select
        id={`islamic-finance-product-${testid}`}
        label={label}
        value={value}
        onValueChange={onChange}
        options={[{ value: "", label: d.islamicFinancePickerNone }, ...accountOptions]}
      />
    ) : (
      <Input
        label={label}
        value={value}
        onValueChange={onChange}
        hint={d.islamicFinanceManualIdHint}
        mono
      />
    );
  }

  return (
    <Card title={d.islamicFinanceProductCreateTitle} description={d.islamicFinanceSubtitle}>
      {notice !== null ? <SuccessNotice>{notice}</SuccessNotice> : null}
      {error !== null ? <ErrorNotice>{error}</ErrorNotice> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <Input label={d.islamicFinanceProductCodeLabel} value={code} onValueChange={setCode} required />
          <Input label={d.islamicFinanceProductNameLabel} value={name} onValueChange={setName} required />
          <Input label={d.islamicFinanceProductNameArLabel} value={nameAr} onValueChange={setNameAr} />
          <div className="w-44">
            <Select
              id="islamic-finance-product-structure"
              label={d.islamicFinanceStructureLabel}
              value={structure}
              onValueChange={(value) => setStructure(value as IslamicFinanceStructure)}
              options={islamicFinanceStructureOptions(d)}
            />
          </div>
          <Input label={d.islamicFinanceNoteLabel} value={note} onValueChange={setNote} />
          <Input label={d.islamicFinanceNoteArLabel} value={noteAr} onValueChange={setNoteAr} />
        </div>
        <div className="flex flex-col gap-3" data-testid="islamic-finance-product-accounts">
          <p className="text-xs text-gray-600">{d.islamicFinanceAccountsDistinctHint}</p>
          {accountField(
            d.islamicFinanceCostAccountLabel,
            costAccountId,
            setCostAccountId,
            "cost-account",
          )}
          {accountField(
            d.islamicFinanceReceivableAccountLabel,
            markupReceivableAccountId,
            setMarkupReceivableAccountId,
            "receivable-account",
          )}
          {accountField(
            d.islamicFinanceProfitAccountLabel,
            profitAccountId,
            setProfitAccountId,
            "profit-account",
          )}
          {costAccountId !== "" &&
          markupReceivableAccountId !== "" &&
          profitAccountId !== "" &&
          !distinct ? (
            <InfoNotice>{d.islamicFinanceAccountsNotDistinct}</InfoNotice>
          ) : null}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Button disabled={!canSubmit} onClick={() => void submit()}>
          {d.islamicFinanceProductCreateAction}
        </Button>
      </div>
    </Card>
  );
}
