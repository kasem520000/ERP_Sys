"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the signing-authority
 * matrix board (the DATA-SLOT law: the SA-YYYY-NNNNNN rule numbers, the
 * role keys, the document types, the amount ceilings (the wire's numeric
 * strings — never floats) render VERBATIM — mono dir=ltr, never
 * translated).
 *
 * THE EVALUATION ARM (D-18): the resolveAuthority dialog — the role + the
 * document type + the amount inputs → the verdict (PASS within the
 * ceiling · REJECTED over · REJECTED on a covered type without a rule ·
 * NOT_APPLICABLE on an uncovered type) renders VERBATIM as the API's
 * own response — the workflow amount-branching's queryable read.
 *
 * THE TIME-BOXED DELEGATION (delegator · delegatee · scope · expiry —
 * strictly future-dated; auto-expiring at evaluation, no cron).
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Badge,
  Button,
  DataTable,
  Dialog,
  Input,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { AuthorityEvaluationView, AuthorityRuleRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function AuthorityBoard({
  locale,
  initialRules,
  rulesError,
  canManage,
}: {
  locale: Locale;
  initialRules: readonly AuthorityRuleRowView[];
  rulesError: string | null;
  /** governance.authority — the matrix family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [rules, setRules] = useState<readonly AuthorityRuleRowView[]>(initialRules);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice] = useState<string | null>(rulesError);

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [roleKey, setRoleKey] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [amountCeiling, setAmountCeiling] = useState("");
  const [currency, setCurrency] = useState("SAR");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveTo, setEffectiveTo] = useState("");
  const [sourcePolicyRef, setSourcePolicyRef] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The evaluation dialog (THE QUERYABLE READ).
  const [evalOpen, setEvalOpen] = useState(false);
  const [evalRole, setEvalRole] = useState("");
  const [evalDocType, setEvalDocType] = useState("");
  const [evalAmount, setEvalAmount] = useState("");
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [evalOutcome, setEvalOutcome] = useState<AuthorityEvaluationView | null>(null);

  // The delegation set dialog.
  const [delegationRow, setDelegationRow] = useState<AuthorityRuleRowView | null>(null);
  const [delegatorRole, setDelegatorRole] = useState("");
  const [delegateeRole, setDelegateeRole] = useState("");
  const [delegationScope, setDelegationScope] = useState("*");
  const [delegationExpires, setDelegationExpires] = useState("");
  const [delegationBusy, setDelegationBusy] = useState(false);
  const [delegationError, setDelegationError] = useState<string | null>(null);

  async function confirmCreate(): Promise<void> {
    if (
      roleKey.trim().length < 2 ||
      documentType.trim().length < 2 ||
      effectiveFrom.trim().length < 10
    ) {
      setCreateError(d.errorsValidation);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<AuthorityRuleRowView>("governance/authority/rules", {
      method: "POST",
      body: {
        roleKey: roleKey.trim(),
        documentType: documentType.trim(),
        ...(amountCeiling.trim() === "" ? { amountCeiling: null } : { amountCeiling: amountCeiling.trim() }),
        currency: currency.trim().toUpperCase(),
        effectiveFrom: effectiveFrom.trim(),
        ...(effectiveTo.trim() === "" ? {} : { effectiveTo: effectiveTo.trim() }),
        ...(sourcePolicyRef.trim() === "" ? {} : { sourcePolicyRef: sourcePolicyRef.trim() }),
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRules((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setRoleKey("");
    setDocumentType("");
    setAmountCeiling("");
    setEffectiveFrom("");
    setEffectiveTo("");
    setSourcePolicyRef("");
    toast({ tone: "success", title: d.authorityRegCreateToast });
    router.refresh();
  }

  async function confirmEvaluate(): Promise<void> {
    if (evalRole.trim().length < 2 || evalDocType.trim().length < 2) {
      setEvalError(d.errorsValidation);
      return;
    }
    setEvalBusy(true);
    setEvalError(null);
    setEvalOutcome(null);
    const result = await bffFetch<AuthorityEvaluationView>("governance/authority/evaluate", {
      method: "POST",
      body: {
        roleKey: evalRole.trim(),
        documentType: evalDocType.trim(),
        ...(evalAmount.trim() === "" ? { amount: null } : { amount: evalAmount.trim() }),
      },
    });
    setEvalBusy(false);
    if (!result.ok) {
      setEvalError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEvalOutcome(result.data);
  }

  async function confirmDelegation(): Promise<void> {
    if (delegationRow === null) return;
    if (
      delegatorRole.trim().length < 2 ||
      delegateeRole.trim().length < 2 ||
      delegationExpires.trim().length < 10
    ) {
      setDelegationError(d.authorityRegErrDelegationInvalid);
      return;
    }
    setDelegationBusy(true);
    setDelegationError(null);
    const result = await bffFetch<AuthorityRuleRowView>(
      `governance/authority/rules/${delegationRow.id}/delegation`,
      {
        method: "POST",
        body: {
          delegatorRole: delegatorRole.trim(),
          delegateeRole: delegateeRole.trim(),
          scope: delegationScope.trim(),
          expiresAt: new Date(delegationExpires.trim()).toISOString(),
        },
      },
    );
    setDelegationBusy(false);
    if (!result.ok) {
      setDelegationError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setRules((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.authorityRegDelegationToast });
    setDelegationRow(null);
    setDelegatorRole("");
    setDelegateeRole("");
    setDelegationExpires("");
    router.refresh();
  }

  const columns = [
    {
      id: "ruleNo",
      header: { ar: d.authorityRegColNo, en: d.authorityRegColNo },
      accessor: (row: AuthorityRuleRowView) => row.ruleNo,
      mono: true,
      render: (row: AuthorityRuleRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.ruleNo}</span>
      ),
    },
    {
      id: "roleKey",
      header: { ar: d.authorityRegColRole, en: d.authorityRegColRole },
      accessor: (row: AuthorityRuleRowView) => row.roleKey,
      sortable: true,
      render: (row: AuthorityRuleRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.roleKey}</code>
      ),
    },
    {
      id: "documentType",
      header: { ar: d.authorityRegColDocType, en: d.authorityRegColDocType },
      accessor: (row: AuthorityRuleRowView) => row.documentType,
      sortable: true,
      render: (row: AuthorityRuleRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.documentType}</code>
      ),
    },
    {
      id: "ceiling",
      header: { ar: d.authorityRegColCeiling, en: d.authorityRegColCeiling },
      accessor: (row: AuthorityRuleRowView) => row.amountCeiling ?? "",
      sortable: true,
      render: (row: AuthorityRuleRowView) =>
        row.amountCeiling === null ? (
          <span className="text-gray-500">{d.authorityRegNoCeiling}</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">
            {row.amountCeiling} {row.currency}
          </span>
        ),
    },
    {
      id: "delegation",
      header: { ar: d.authorityRegColDelegation, en: d.authorityRegColDelegation },
      accessor: (row: AuthorityRuleRowView) => (row.delegation === null ? "" : "delegated"),
      render: (row: AuthorityRuleRowView) =>
        row.delegation === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <Badge>{d.authorityRegDelegated}</Badge>
        ),
    },
    {
      id: "effective",
      header: { ar: d.authorityRegColEffective, en: d.authorityRegColEffective },
      accessor: (row: AuthorityRuleRowView) => row.effectiveFrom,
      sortable: true,
      render: (row: AuthorityRuleRowView) => (
        <span dir="ltr" className="font-mono text-xs">
          {row.effectiveFrom} → {row.effectiveTo ?? "∞"}
        </span>
      ),
    },
    {
      id: "active",
      header: { ar: d.authorityRegColActive, en: d.authorityRegColActive },
      accessor: (row: AuthorityRuleRowView) => (row.active ? "1" : ""),
      sortable: true,
      render: (row: AuthorityRuleRowView) =>
        row.active ? (
          <Badge tone="primary">{d.authorityRegActive}</Badge>
        ) : (
          <Badge>{d.authorityRegInactive}</Badge>
        ),
    },
  ];

  const rowActions = [
    {
      id: "delegation",
      label: d.authorityRegActDelegation,
      onSelect: (row: AuthorityRuleRowView) => {
        setDelegationRow(row);
        setDelegatorRole(row.roleKey);
      },
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.authorityRegSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.authorityRegTitle}
        actions={
          <div className="flex items-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEvalOpen(true)}>
              {d.authorityRegEvaluateButton}
            </Button>
            {canManage ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                {d.authorityRegCreateButton}
              </Button>
            ) : undefined}
          </div>
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...rules]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.authorityRegEmptyTitle,
              description: d.authorityRegEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog (the consolidated matrix rule). */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.authorityRegCreateTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.authorityRegFieldRole}
            value={roleKey}
            onValueChange={(value) => setRoleKey(value)}
            mono
          />
          <Input
            label={d.authorityRegFieldDocType}
            value={documentType}
            onValueChange={(value) => setDocumentType(value)}
            mono
          />
          <div className="flex gap-3">
            <div className="flex-1">
              <Input
                label={d.authorityRegFieldCeiling}
                value={amountCeiling}
                onValueChange={(value) => setAmountCeiling(value)}
                inputMode="decimal"
              />
            </div>
            <div className="w-28">
              <Input
                label={d.authorityRegFieldCurrency}
                value={currency}
                onValueChange={(value) => setCurrency(value)}
                mono
              />
            </div>
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <Input
                label={d.authorityRegFieldFrom}
                value={effectiveFrom}
                onValueChange={(value) => setEffectiveFrom(value)}
                bidiIsolate
              />
            </div>
            <div className="flex-1">
              <Input
                label={d.authorityRegFieldTo}
                value={effectiveTo}
                onValueChange={(value) => setEffectiveTo(value)}
                bidiIsolate
              />
            </div>
          </div>
          <Input
            label={d.authorityRegFieldSourceRef}
            value={sourcePolicyRef}
            onValueChange={(value) => setSourcePolicyRef(value)}
            bidiIsolate
          />
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.authorityRegCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* THE EVALUATION DIALOG — the queryable read (the verdict renders
          VERBATIM as the API's own response). */}
      <Dialog
        open={evalOpen}
        onOpenChange={(open) => {
          if (!open) {
            setEvalOpen(false);
            setEvalOutcome(null);
            setEvalError(null);
          }
        }}
        title={d.authorityRegEvaluateTitle}
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.authorityRegEvaluateBody}</p>
          <Input
            label={d.authorityRegFieldRole}
            value={evalRole}
            onValueChange={(value) => setEvalRole(value)}
            mono
          />
          <Input
            label={d.authorityRegFieldDocType}
            value={evalDocType}
            onValueChange={(value) => setEvalDocType(value)}
            mono
          />
          <Input
            label={d.authorityRegFieldAmount}
            value={evalAmount}
            onValueChange={(value) => setEvalAmount(value)}
            inputMode="decimal"
          />
          {evalError !== null ? <ErrorNotice>{evalError}</ErrorNotice> : null}
          {evalOutcome !== null ? (
            <div className="rounded-md border border-subtle bg-surface-card p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={evalOutcome.outcome === "PASS" ? "primary" : "neutral"}>
                  {evalOutcome.outcome}
                </Badge>
                {evalOutcome.ruleNo !== null ? (
                  <code dir="ltr" className="font-mono text-xs">{evalOutcome.ruleNo}</code>
                ) : null}
                {evalOutcome.ceiling !== null ? (
                  <span dir="ltr" className="font-mono text-xs">
                    {evalOutcome.ceiling} {evalOutcome.currency}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-xs text-gray-500">{d.authorityRegVerdictHint}</p>
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEvalOpen(false)}>
              {d.authorityRegEvaluateClose}
            </Button>
            <Button onClick={() => void confirmEvaluate()} loading={evalBusy}>
              {d.authorityRegEvaluateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The time-boxed delegation set dialog (strictly future-dated). */}
      <Dialog
        open={delegationRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDelegationRow(null);
            setDelegationError(null);
          }
        }}
        title={d.authorityRegDelegationTitle}
        description={
          delegationRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{delegationRow.ruleNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">{d.authorityRegDelegationBody}</p>
          <Input
            label={d.authorityRegFieldDelegator}
            value={delegatorRole}
            onValueChange={(value) => setDelegatorRole(value)}
            mono
          />
          <Input
            label={d.authorityRegFieldDelegatee}
            value={delegateeRole}
            onValueChange={(value) => setDelegateeRole(value)}
            mono
          />
          <Input
            label={d.authorityRegFieldScope}
            value={delegationScope}
            onValueChange={(value) => setDelegationScope(value)}
            mono
          />
          <p className="text-xs text-gray-500">{d.authorityRegScopeHint}</p>
          <Input
            label={d.authorityRegFieldDelegationExpiry}
            value={delegationExpires}
            onValueChange={(value) => setDelegationExpires(value)}
            bidiIsolate
          />
          <p className="text-xs text-gray-500">{d.authorityRegDelegationExpiryHint}</p>
          {delegationError !== null ? <ErrorNotice>{delegationError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDelegationRow(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmDelegation()} loading={delegationBusy}>
              {d.authorityRegDelegationConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
