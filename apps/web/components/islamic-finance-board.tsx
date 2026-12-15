"use client";

/**
 * PHASE-063 (W-239 — T-09, DF-10): THE ISLAMIC FINANCE BOARD — the
 * murabaha/tawarruq family's own management surface (the plan's own
 * shape: "the authoring surfaces (products/contracts/installments as
 * tabs)" — the products/contracts pair as the board's two tabs, the
 * installments' schedule grid as the contract card's own tab; the
 * statutory-profiles-board Tabs precedent + the season-packs-board
 * list laws):
 *
 * 1. THE SHARIA DISCLAIMER (the phase doc's own law): the board —
 *    every surface of the family — renders the honest-scope
 *    disclaimer at its top (a factual product statement, never a
 *    fatwa: the platform ships accounting structures, not religious
 *    rulings — consult a qualified Sharia board).
 * 2. THE PRODUCTS TAB (the instrument templates): the board with the
 *    structure/status filters (the api's own answer, re-run through
 *    the same seam) + the THREE designated accounts rendered inline
 *    (the documented structures: cost account · markup receivable ·
 *    Islamic-finance-profit) + the RETIRE act (the template board's
 *    own close — active → retired, never back) + the create form (the
 *    pairwise-distinct account refs are the api's own floor).
 * 3. THE CONTRACTS TAB (the customer financing register): the 062
 *    list framework (the column chooser + the applied-on-entry
 *    default view + the save-view control, the partners-table
 *    precedent) + the status filter + the DUAL-DATE discipline on
 *    the start dates + the SoD-gated actions (the post act rides the
 *    poster key; the creator renders the honest SoD note instead) +
 *    the authoring form (the SoD author anchor + the derived-schedule
 *    note).
 * 4. THE HONEST REFRESH: every write re-reads its register through
 *    the SAME seam (the register is the api's own answer, never a
 *    client-side guess).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";

import { Button, Input, Select, Tabs, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import { Card } from "./card";
import { DualDate } from "./dual-date";
import { ErrorNotice } from "./notices";
import { IslamicFinanceContractActions } from "./islamic-finance-contract-actions";
import { IslamicFinanceContractForm } from "./islamic-finance-contract-form";
import { IslamicFinanceDisclaimer } from "./islamic-finance-sharia-disclaimer";
import { IslamicFinanceProductForm } from "./islamic-finance-product-form";
import { LinkButton } from "./link-button";
import {
  ColumnChooser,
  applyColumnChooserState,
  columnChooserStateOf,
  type ColumnChooserState,
} from "./column-chooser";
import { bffFetch } from "../lib/client-api";
import type {
  AccountRow,
  IslamicFinanceContractView,
  IslamicFinanceProductView,
  PartnerRow,
  SavedViewRowView,
} from "../lib/api-types";
import type { CalendarPreference } from "../lib/hijri-calendar";
import { localizedMasterDataError } from "../lib/messages";
import {
  islamicFinanceContractStatusClass,
  islamicFinanceContractStatusLabel,
  islamicFinanceContractStatusOptions,
  islamicFinanceProductStatusClass,
  islamicFinanceProductStatusLabel,
  islamicFinanceProductStatusOptions,
  islamicFinanceStructureLabel,
  islamicFinanceStructureOptions,
} from "../lib/islamic-finance-labels";

/** The contracts register's own saved-views surface key (the 062
 * framework's own namespace — one surface, one key). */
const SURFACE_KEY = "localization.islamic-finance.contracts";

/** The products tab's local retire action — the template board's own
 * close (active → retired, never back; a retired template never
 * authors). The confirm names the law; the api's typed state refusal
 * stays the enforcement. */
function RetireAction({
  locale,
  product,
  onMoved,
}: {
  locale: Locale;
  product: Pick<IslamicFinanceProductView, "id" | "code" | "status">;
  onMoved?: () => void | Promise<void>;
}): JSX.Element {
  const d = getDictionary(locale);
  const [busy, setBusy] = useState(false);
  if (product.status !== "active") {
    return <></>;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      data-testid={`islamic-finance-retire-${product.id}`}
      onClick={() => {
        if (!window.confirm(d.islamicFinanceRetireConfirm)) {
          return;
        }
        setBusy(true);
        void (async () => {
          const result = await bffFetch<IslamicFinanceProductView>(
            `localization/islamic-finance/products/${product.id}/retire`,
            { method: "POST" },
          );
          setBusy(false);
          if (result.ok) {
            await onMoved?.();
            return;
          }
          window.alert(`${d.islamicFinanceActionFailed} (${result.status})`);
        })();
      }}
    >
      {d.islamicFinanceRetireAction}
    </Button>
  );
}

export function IslamicFinanceBoard({
  locale,
  initialProducts,
  initialContracts,
  calendar,
  canManage,
  canPost,
  sessionUserId,
  accounts,
  customers,
}: {
  locale: Locale;
  initialProducts: readonly IslamicFinanceProductView[];
  initialContracts: readonly IslamicFinanceContractView[];
  calendar: CalendarPreference;
  canManage: boolean;
  canPost: boolean;
  sessionUserId: string;
  accounts: readonly AccountRow[];
  customers: readonly PartnerRow[];
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();
  const [tab, setTab] = useState("products");

  // -- the products register (the instrument templates) ---------------------

  const [products, setProducts] = useState<readonly IslamicFinanceProductView[]>(initialProducts);
  const [productStructure, setProductStructure] = useState("");
  const [productStatus, setProductStatus] = useState("");
  const [productsBusy, setProductsBusy] = useState(false);
  const [productsError, setProductsError] = useState<string | null>(null);
  const productsRun = useRef(0);

  const loadProducts = useCallback(
    async (nextStructure: string, nextStatus: string): Promise<void> => {
      const run = productsRun.current + 1;
      productsRun.current = run;
      setProductsBusy(true);
      setProductsError(null);
      const search = new URLSearchParams();
      if (nextStructure !== "") {
        search.set("structure", nextStructure);
      }
      if (nextStatus !== "") {
        search.set("status", nextStatus);
      }
      const query = search.toString();
      const result = await bffFetch<readonly IslamicFinanceProductView[]>(
        `localization/islamic-finance/products${query === "" ? "" : `?${query}`}`,
      );
      if (run !== productsRun.current) {
        return; // a newer filter superseded this read
      }
      setProductsBusy(false);
      if (!result.ok) {
        setProductsError(localizedMasterDataError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setProducts(result.data);
    },
    [d],
  );

  const skipInitialProducts = useRef(true);
  useEffect(() => {
    if (skipInitialProducts.current) {
      skipInitialProducts.current = false;
      return;
    }
    void loadProducts(productStructure, productStatus);
  }, [productStructure, productStatus, loadProducts]);

  const refreshProducts = useCallback(async (): Promise<void> => {
    await loadProducts(productStructure, productStatus);
  }, [productStructure, productStatus, loadProducts]);

  // -- the contracts register (the customer financing register) -------------

  const [contracts, setContracts] = useState<readonly IslamicFinanceContractView[]>(initialContracts);
  const [contractStatus, setContractStatus] = useState("");
  const [contractsBusy, setContractsBusy] = useState(false);
  const [contractsError, setContractsError] = useState<string | null>(null);
  const contractsRun = useRef(0);

  const loadContracts = useCallback(
    async (nextStatus: string): Promise<void> => {
      const run = contractsRun.current + 1;
      contractsRun.current = run;
      setContractsBusy(true);
      setContractsError(null);
      const search = new URLSearchParams();
      if (nextStatus !== "") {
        search.set("status", nextStatus);
      }
      const query = search.toString();
      const result = await bffFetch<readonly IslamicFinanceContractView[]>(
        `localization/islamic-finance/contracts${query === "" ? "" : `?${query}`}`,
      );
      if (run !== contractsRun.current) {
        return; // a newer filter superseded this read
      }
      setContractsBusy(false);
      if (!result.ok) {
        setContractsError(localizedMasterDataError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setContracts(result.data);
    },
    [d],
  );

  const skipInitialContracts = useRef(true);
  useEffect(() => {
    if (skipInitialContracts.current) {
      skipInitialContracts.current = false;
      return;
    }
    void loadContracts(contractStatus);
  }, [contractStatus, loadContracts]);

  const refreshContracts = useCallback(async (): Promise<void> => {
    await loadContracts(contractStatus);
  }, [contractStatus, loadContracts]);

  // PHASE-062 (W-213 — FD-03): the applied-on-entry default view (the
  // user's own default's columns apply on list entry; a failure or an
  // analytics-less tenant degrades to the plain table).
  const [columnState, setColumnState] = useState<ColumnChooserState>({ hidden: [], order: [] });
  const [viewName, setViewName] = useState("");
  const [viewDefault, setViewDefault] = useState(false);
  const [viewSaving, setViewSaving] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await bffFetch<{ views: readonly SavedViewRowView[] }>(
        `analytics/views?surfaceKey=${encodeURIComponent(SURFACE_KEY)}`,
      );
      if (!result.ok) {
        return; // the honest degrade — the plain table
      }
      const mine = result.data.views.filter(
        (view) => sessionUserId !== "" && view.userId === sessionUserId,
      );
      const defaultView = mine.find((view) => view.isDefault);
      if (defaultView === undefined) {
        return;
      }
      setColumnState(columnChooserStateOf(defaultView.columns));
    })();
  }, [sessionUserId]);

  /** The save act (FD-03): the list state — filters + columns — one view row. */
  async function saveView(): Promise<void> {
    const trimmed = viewName.trim();
    if (trimmed === "") {
      return;
    }
    setViewSaving(true);
    setViewError(null);
    const filters: Record<string, string> = {};
    if (contractStatus !== "") {
      filters.status = contractStatus;
    }
    const result = await bffFetch<SavedViewRowView>("analytics/views", {
      method: "POST",
      body: JSON.stringify({
        surfaceKey: SURFACE_KEY,
        name: trimmed,
        filters,
        columns: { hidden: columnState.hidden, order: columnState.order },
        isDefault: viewDefault,
        shared: false,
      }),
    });
    setViewSaving(false);
    if (result.ok) {
      setViewName("");
      toast({ tone: "success", title: d.viewSavedNotice });
    } else {
      setViewError(d.viewSaveFailed);
    }
  }

  const allColumns = useMemo(
    () => [
      { id: "contractNo", label: d.islamicFinanceColContractNo },
      { id: "customer", label: d.islamicFinanceColCustomer },
      { id: "product", label: d.islamicFinanceColProduct },
      { id: "cost", label: d.islamicFinanceColCost },
      { id: "markup", label: d.islamicFinanceColMarkup },
      { id: "count", label: d.islamicFinanceColCount },
      { id: "start", label: d.islamicFinanceColStart },
      { id: "status", label: d.islamicFinanceColStatus },
    ],
    [d],
  );
  const visibleColumns = useMemo(
    () => applyColumnChooserState(allColumns, columnState),
    [allColumns, columnState],
  );
  const visibleIds = useMemo(
    () => new Set(visibleColumns.map((column) => column.id)),
    [visibleColumns],
  );

  function accountLabelOf(id: string): string {
    const account = accounts.find((candidate) => candidate.id === id);
    return account === undefined ? id : `${account.code} — ${account.name}`;
  }

  return (
    <div className="flex flex-col gap-4">
      {/* THE SHARIA-BOARD DISCLAIMER — every surface of the family
       * carries it (the phase doc's own law; the honest-scope
       * statement, never a fatwa). */}
      <IslamicFinanceDisclaimer locale={locale} />
      <Tabs
        value={tab}
        onValueChange={setTab}
        items={[
          { value: "products", label: d.islamicFinanceTabProducts },
          { value: "contracts", label: d.islamicFinanceTabContracts },
        ]}
      >
        <div data-slot="products" className="flex flex-col gap-4 pt-4">
          <Card title={d.islamicFinanceProductsTitle} description={d.islamicFinanceSubtitle}>
            <p className="text-sm text-gray-600">{d.islamicFinanceHint}</p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div className="w-44">
                <Select
                  id="islamic-finance-products-structure-filter"
                  label={d.islamicFinanceStructureFilterLabel}
                  value={productStructure}
                  onValueChange={setProductStructure}
                  options={[
                    { value: "", label: d.islamicFinanceFilterAll },
                    ...islamicFinanceStructureOptions(d),
                  ]}
                />
              </div>
              <div className="w-44">
                <Select
                  id="islamic-finance-products-status-filter"
                  label={d.islamicFinanceStatusFilterLabel}
                  value={productStatus}
                  onValueChange={setProductStatus}
                  options={[
                    { value: "", label: d.islamicFinanceFilterAll },
                    ...islamicFinanceProductStatusOptions(d),
                  ]}
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={productsBusy}
                onClick={() => void refreshProducts()}
              >
                {d.islamicFinanceRefresh}
              </Button>
            </div>
            {productsError !== null ? <ErrorNotice>{productsError}</ErrorNotice> : null}
            {products.length === 0 ? (
              <p data-testid="islamic-finance-products-empty" className="mt-3 text-sm text-gray-500">
                {d.islamicFinanceProductsEmpty}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table
                  className="w-full min-w-160 text-sm"
                  data-testid="islamic-finance-products-list"
                >
                  <thead>
                    <tr className="border-b border-subtle text-start text-xs text-gray-500">
                      <th className="py-2 pe-3 text-start">{d.islamicFinanceColCode}</th>
                      <th className="py-2 pe-3 text-start">{d.islamicFinanceColName}</th>
                      <th className="py-2 pe-3 text-start">{d.islamicFinanceColStructure}</th>
                      <th className="py-2 pe-3 text-start">{d.islamicFinanceColAccounts}</th>
                      <th className="py-2 pe-3 text-start">{d.islamicFinanceColStatus}</th>
                      {canManage ? <th className="py-2 pe-3" aria-hidden="true" /> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr
                        key={product.id}
                        data-testid={`islamic-finance-product-row-${product.id}`}
                        className="border-b border-subtle"
                      >
                        <td className="py-2 pe-3 font-mono text-xs" dir="ltr">
                          {product.code}
                        </td>
                        <td className="py-2 pe-3">
                          {locale === "ar" && product.nameAr !== null ? product.nameAr : product.name}
                        </td>
                        <td className="py-2 pe-3">
                          {islamicFinanceStructureLabel(d, product.structure)}
                        </td>
                        <td className="py-2 pe-3">
                          {/* The documented structures inline — the
                           * product's THREE pairwise-distinct
                           * designated accounts (G-79's own shape). */}
                          <span
                            className="inline-flex flex-col gap-0 font-mono text-xs"
                            dir="ltr"
                            data-testid={`islamic-finance-product-accounts-${product.id}`}
                          >
                            <span>{accountLabelOf(product.costAccountId)}</span>
                            <span>{accountLabelOf(product.markupReceivableAccountId)}</span>
                            <span>{accountLabelOf(product.profitAccountId)}</span>
                          </span>
                        </td>
                        <td className="py-2 pe-3">
                          <span className={islamicFinanceProductStatusClass(product.status)}>
                            {islamicFinanceProductStatusLabel(d, product.status)}
                          </span>
                        </td>
                        {canManage ? (
                          <td className="py-2 pe-3">
                            <RetireAction locale={locale} product={product} onMoved={() => void refreshProducts()} />
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {canManage ? (
            <IslamicFinanceProductForm
              locale={locale}
              accounts={accounts}
              onCreated={() => void refreshProducts()}
            />
          ) : null}
        </div>

        <div data-slot="contracts" className="flex flex-col gap-4 pt-4">
          <Card title={d.islamicFinanceContractsTitle} description={d.islamicFinanceSubtitle}>
            <p className="text-sm text-gray-600">{d.islamicFinanceContractsHint}</p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <div className="w-44">
                <Select
                  id="islamic-finance-contracts-status-filter"
                  label={d.islamicFinanceStatusFilterLabel}
                  value={contractStatus}
                  onValueChange={setContractStatus}
                  options={[
                    { value: "", label: d.islamicFinanceFilterAll },
                    ...islamicFinanceContractStatusOptions(d),
                  ]}
                />
              </div>
              <ColumnChooser
                columns={allColumns}
                state={columnState}
                onStateChange={setColumnState}
                labels={{
                  title: d.columnsTitle,
                  reset: d.columnsReset,
                  moveUp: d.columnsMoveUp,
                  moveDown: d.columnsMoveDown,
                  hideColumn: d.columnsHideColumn,
                  lastVisibleFloor: d.columnsLastVisibleFloor,
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                disabled={contractsBusy}
                onClick={() => void refreshContracts()}
              >
                {d.islamicFinanceRefresh}
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-subtle pt-3">
              <div className="w-56">
                <Input
                  label={d.viewNameLabel}
                  value={viewName}
                  onValueChange={setViewName}
                  aria-label={d.viewNameLabel}
                />
              </div>
              <label className="flex items-center gap-2 pb-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={viewDefault}
                  onChange={(event) => setViewDefault(event.target.checked)}
                />
                {d.viewMakeDefault}
              </label>
              <Button
                size="sm"
                disabled={viewSaving || viewName.trim() === ""}
                onClick={() => void saveView()}
              >
                {d.viewSaveButton}
              </Button>
              {viewError !== null ? (
                <span role="alert" className="pb-2 text-sm text-danger-700">
                  {viewError}
                </span>
              ) : null}
            </div>
            {contractsError !== null ? <ErrorNotice>{contractsError}</ErrorNotice> : null}
            {contracts.length === 0 ? (
              <p
                data-testid="islamic-finance-contracts-empty"
                className="mt-3 text-sm text-gray-500"
              >
                {d.islamicFinanceContractsEmpty}
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table
                  className="w-full min-w-160 text-sm"
                  data-testid="islamic-finance-contracts-list"
                >
                  <thead>
                    <tr className="border-b border-subtle text-start text-xs text-gray-500">
                      {visibleIds.has("contractNo") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColContractNo}</th>
                      ) : null}
                      {visibleIds.has("customer") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColCustomer}</th>
                      ) : null}
                      {visibleIds.has("product") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColProduct}</th>
                      ) : null}
                      {visibleIds.has("cost") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColCost}</th>
                      ) : null}
                      {visibleIds.has("markup") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColMarkup}</th>
                      ) : null}
                      {visibleIds.has("count") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColCount}</th>
                      ) : null}
                      {visibleIds.has("start") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColStart}</th>
                      ) : null}
                      {visibleIds.has("status") ? (
                        <th className="py-2 pe-3 text-start">{d.islamicFinanceColStatus}</th>
                      ) : null}
                      {canManage || canPost ? (
                        <th className="py-2 pe-3" aria-hidden="true" />
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {contracts.map((contract) => (
                      <tr
                        key={contract.id}
                        data-testid={`islamic-finance-contract-row-${contract.id}`}
                        className="border-b border-subtle"
                      >
                        {visibleIds.has("contractNo") ? (
                          <td className="py-2 pe-3">
                            <LinkButton
                              href={`/${locale}/accounting/islamic-finance/contracts/${contract.id}`}
                              variant="ghost"
                              className="font-mono text-primary-700"
                            >
                              {contract.contractNo}
                            </LinkButton>
                          </td>
                        ) : null}
                        {visibleIds.has("customer") ? (
                          <td className="py-2 pe-3">
                            {locale === "ar" && contract.customerNameAr !== null
                              ? contract.customerNameAr
                              : contract.customerName}
                          </td>
                        ) : null}
                        {visibleIds.has("product") ? (
                          <td className="py-2 pe-3">
                            <span className="font-mono text-xs" dir="ltr">
                              {contract.productCode}
                            </span>
                            <span aria-hidden="true"> · </span>
                            {islamicFinanceStructureLabel(d, contract.productStructure)}
                          </td>
                        ) : null}
                        {visibleIds.has("cost") ? (
                          <td className="py-2 pe-3 tabular-nums" dir="ltr">
                            {contract.costAmount}
                          </td>
                        ) : null}
                        {visibleIds.has("markup") ? (
                          <td className="py-2 pe-3 tabular-nums" dir="ltr">
                            {contract.markupAmount}
                          </td>
                        ) : null}
                        {visibleIds.has("count") ? (
                          <td className="py-2 pe-3 tabular-nums" dir="ltr">
                            {contract.installmentCount}
                          </td>
                        ) : null}
                        {visibleIds.has("start") ? (
                          <td className="py-2 pe-3">
                            <DualDate
                              iso={contract.startDate}
                              calendar={calendar}
                              locale={locale}
                            />
                          </td>
                        ) : null}
                        {visibleIds.has("status") ? (
                          <td className="py-2 pe-3">
                            <span className={islamicFinanceContractStatusClass(contract.status)}>
                              {islamicFinanceContractStatusLabel(d, contract.status)}
                            </span>
                          </td>
                        ) : null}
                        {canManage || canPost ? (
                          <td className="py-2 pe-3">
                            <IslamicFinanceContractActions
                              locale={locale}
                              contract={contract}
                              canManage={canManage}
                              canPost={canPost}
                              sessionUserId={sessionUserId}
                              onMoved={() => void refreshContracts()}
                            />
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {canManage ? (
            <IslamicFinanceContractForm
              locale={locale}
              products={products.filter((product) => product.status === "active")}
              customers={customers}
              onCreated={() => void refreshContracts()}
            />
          ) : null}
        </div>
      </Tabs>
    </div>
  );
}
