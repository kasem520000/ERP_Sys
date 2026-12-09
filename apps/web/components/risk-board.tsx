"use client";

/**
 * PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09) — the risk register
 * board (the DATA-SLOT law: the RK-YYYY-NNNNNN numbers, the categories,
 * the 1..5 likelihood × impact axes render VERBATIM — never recomputed
 * into a client-side score; the identifiers render mono dir=ltr, never
 * translated).
 *
 * THE LADDER: OPEN → MITIGATED | CLOSED (the API's own transitions); the
 * review cycle + the next-review stamp ride every row.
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
  Select,
  Textarea,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { RiskEntryRowView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import { formatDateTime, localizedApiError } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

export function RiskBoard({
  locale,
  initialEntries,
  entriesError,
  canManage,
}: {
  locale: Locale;
  initialEntries: readonly RiskEntryRowView[];
  entriesError: string | null;
  /** governance.risk — the register family's gate. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [entries, setEntries] = useState<readonly RiskEntryRowView[]>(initialEntries);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(entriesError);
  void setNotice;

  // The create dialog.
  const [createOpen, setCreateOpen] = useState(false);
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [likelihood, setLikelihood] = useState("3");
  const [impact, setImpact] = useState("3");
  const [mitigation, setMitigation] = useState("");
  const [treatment, setTreatment] = useState<"MITIGATE" | "ACCEPT" | "TRANSFER" | "AVOID">(
    "MITIGATE",
  );
  const [reviewCycleDays, setReviewCycleDays] = useState("90");
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // The status ladder + the review act.
  const [actRow, setActRow] = useState<RiskEntryRowView | null>(null);
  const [actStatus, setActStatus] = useState<string>("");
  const [actBusy, setActBusy] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  async function confirmCreate(): Promise<void> {
    if (category.trim().length < 2 || title.trim().length < 1) {
      setCreateError(d.errorsValidation);
      return;
    }
    const like = Number(likelihood);
    const imp = Number(impact);
    const cycle = Number(reviewCycleDays);
    if (
      !Number.isInteger(like) ||
      like < 1 ||
      like > 5 ||
      !Number.isInteger(imp) ||
      imp < 1 ||
      imp > 5 ||
      !Number.isInteger(cycle) ||
      cycle < 7 ||
      cycle > 3650
    ) {
      setCreateError(d.errorsValidation);
      return;
    }
    setCreateBusy(true);
    setCreateError(null);
    const result = await bffFetch<RiskEntryRowView>("governance/risk", {
      method: "POST",
      body: {
        category: category.trim(),
        title: title.trim(),
        ...(description.trim() === "" ? {} : { description: description.trim() }),
        likelihood: like,
        impact: imp,
        ...(mitigation.trim() === "" ? {} : { mitigation: mitigation.trim() }),
        treatment,
        reviewCycleDays: cycle,
      },
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEntries((rows) => [result.data, ...rows]);
    setCreateOpen(false);
    setCategory("");
    setTitle("");
    setDescription("");
    setMitigation("");
    toast({ tone: "success", title: d.riskRegCreateToast });
    router.refresh();
  }

  async function confirmStatus(): Promise<void> {
    if (actRow === null || actStatus === "") return;
    setActBusy(true);
    setActError(null);
    const result = await bffFetch<RiskEntryRowView>(`governance/risk/${actRow.id}/status`, {
      method: "POST",
      body: { status: actStatus },
    });
    setActBusy(false);
    if (!result.ok) {
      setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setEntries((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
    toast({ tone: "success", title: d.riskRegStatusToast });
    setActRow(null);
    setActStatus("");
    router.refresh();
  }

  const columns = [
    {
      id: "riskNo",
      header: { ar: d.riskRegColNo, en: d.riskRegColNo },
      accessor: (row: RiskEntryRowView) => row.riskNo,
      mono: true,
      render: (row: RiskEntryRowView) => (
        <span dir="ltr" className="font-mono text-xs">{row.riskNo}</span>
      ),
    },
    {
      id: "category",
      header: { ar: d.riskRegColCategory, en: d.riskRegColCategory },
      accessor: (row: RiskEntryRowView) => row.category,
      sortable: true,
      render: (row: RiskEntryRowView) => (
        <code dir="ltr" className="font-mono text-xs">{row.category}</code>
      ),
    },
    {
      id: "title",
      header: { ar: d.riskRegColTitle, en: d.riskRegColTitle },
      accessor: (row: RiskEntryRowView) => row.title,
      sortable: true,
    },
    {
      id: "likelihood",
      header: { ar: d.riskRegColLikelihood, en: d.riskRegColLikelihood },
      accessor: (row: RiskEntryRowView) => String(row.likelihood),
      sortable: true,
    },
    {
      id: "impact",
      header: { ar: d.riskRegColImpact, en: d.riskRegColImpact },
      accessor: (row: RiskEntryRowView) => String(row.impact),
      sortable: true,
    },
    {
      id: "treatment",
      header: { ar: d.riskRegColTreatment, en: d.riskRegColTreatment },
      accessor: (row: RiskEntryRowView) => row.treatment,
      sortable: true,
      render: (row: RiskEntryRowView) => <Badge>{row.treatment}</Badge>,
    },
    {
      id: "nextReviewAt",
      header: { ar: d.riskRegColNextReview, en: d.riskRegColNextReview },
      accessor: (row: RiskEntryRowView) => row.nextReviewAt ?? "",
      sortable: true,
      render: (row: RiskEntryRowView) =>
        row.nextReviewAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          formatDateTime(row.nextReviewAt, locale)
        ),
    },
    {
      id: "status",
      header: { ar: d.riskRegColStatus, en: d.riskRegColStatus },
      accessor: (row: RiskEntryRowView) => row.status,
      sortable: true,
      render: (row: RiskEntryRowView) => (
        <Badge tone={row.status === "CLOSED" ? "primary" : "neutral"}>
          {row.status === "OPEN"
            ? d.riskRegStatusOpen
            : row.status === "MITIGATED"
              ? d.riskRegStatusMitigated
              : d.riskRegStatusClosed}
        </Badge>
      ),
    },
  ];

  const rowActions = [
    {
      id: "status",
      label: d.riskRegActStatus,
      onSelect: (row: RiskEntryRowView) => {
        setActRow(row);
        setActStatus(row.status);
      },
    },
    {
      id: "review",
      label: d.riskRegActReview,
      onSelect: (row: RiskEntryRowView) => {
        setActRow(row);
        setActStatus("__review__");
      },
    },
  ];

  async function confirmAct(): Promise<void> {
    if (actRow === null) return;
    if (actStatus === "__review__") {
      setActBusy(true);
      setActError(null);
      const result = await bffFetch<RiskEntryRowView>(`governance/risk/${actRow.id}/review`, {
        method: "POST",
        body: {},
      });
      setActBusy(false);
      if (!result.ok) {
        setActError(localizedApiError(d, result.error, result.retryAfterSeconds));
        return;
      }
      setEntries((rows) => rows.map((row) => (row.id === result.data.id ? result.data : row)));
      toast({ tone: "success", title: d.riskRegReviewToast });
      setActRow(null);
      setActStatus("");
      router.refresh();
      return;
    }
    await confirmStatus();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.riskRegSubtitle}</p>

      {notice !== null ? <ErrorNotice>{notice}</ErrorNotice> : null}

      <Card
        title={d.riskRegTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              {d.riskRegCreateButton}
            </Button>
          ) : undefined
        }
      >
        {canManage ? (
          <DataTable
            columns={columns}
            rows={[...entries]}
            rowKey={(row) => row.id}
            sort={sort}
            onSortChange={setSort}
            rowActions={rowActions}
            empty={{
              title: d.riskRegEmptyTitle,
              description: d.riskRegEmptyDescription,
            }}
          />
        ) : (
          <p className="text-sm text-gray-600">{d.errorsForbidden}</p>
        )}
      </Card>

      {/* The create dialog. */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setCreateError(null);
          }
        }}
        title={d.riskRegCreateTitle}
      >
        <div className="space-y-3">
          <Input
            label={d.riskRegFieldCategory}
            value={category}
            onValueChange={(value) => setCategory(value)}
            mono
          />
          <p className="text-xs text-gray-500">{d.riskRegCategoryHint}</p>
          <Input
            label={d.riskRegFieldTitle}
            value={title}
            onValueChange={(value) => setTitle(value)}
          />
          <Textarea
            label={d.riskRegFieldDescription}
            value={description}
            onValueChange={(value) => setDescription(value)}
            rows={3}
          />
          <div className="flex gap-3">
            <div className="w-32">
              <Input
                label={d.riskRegFieldLikelihood}
                value={likelihood}
                onValueChange={(value) => setLikelihood(value)}
                inputMode="numeric"
              />
            </div>
            <div className="w-32">
              <Input
                label={d.riskRegFieldImpact}
                value={impact}
                onValueChange={(value) => setImpact(value)}
                inputMode="numeric"
              />
            </div>
            <div className="flex-1">
              <Input
                label={d.riskRegFieldCycle}
                value={reviewCycleDays}
                onValueChange={(value) => setReviewCycleDays(value)}
                inputMode="numeric"
              />
            </div>
          </div>
          <p className="text-xs text-gray-500">{d.riskRegAxesHint}</p>
          <div className="w-56">
            <Select
              label={d.riskRegFieldTreatment}
              value={treatment}
              onValueChange={(value) => setTreatment((value ?? "MITIGATE") as typeof treatment)}
              options={[
                { value: "MITIGATE", label: "MITIGATE" },
                { value: "ACCEPT", label: "ACCEPT" },
                { value: "TRANSFER", label: "TRANSFER" },
                { value: "AVOID", label: "AVOID" },
              ]}
            />
          </div>
          <Textarea
            label={d.riskRegFieldMitigation}
            value={mitigation}
            onValueChange={(value) => setMitigation(value)}
            rows={3}
          />
          {createError !== null ? <ErrorNotice>{createError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmCreate()} loading={createBusy}>
              {d.riskRegCreateConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The status ladder + the review act (the deliberate acts). */}
      <Dialog
        open={actRow !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActRow(null);
            setActStatus("");
            setActError(null);
          }
        }}
        title={actStatus === "__review__" ? d.riskRegReviewTitle : d.riskRegStatusTitle}
        description={
          actRow === null ? undefined : (
            <span dir="ltr" className="font-mono text-sm">{actRow.riskNo}</span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {actStatus === "__review__" ? d.riskRegReviewBody : d.riskRegStatusBody}
          </p>
          {actStatus !== "__review__" ? (
            <div className="w-56">
              <Select
                label={d.riskRegFieldStatus}
                value={actStatus}
                onValueChange={(value) => setActStatus(value ?? "OPEN")}
                options={[
                  { value: "OPEN", label: d.riskRegStatusOpen },
                  { value: "MITIGATED", label: d.riskRegStatusMitigated },
                  { value: "CLOSED", label: d.riskRegStatusClosed },
                ]}
              />
            </div>
          ) : null}
          {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setActRow(null);
                setActStatus("");
                setActError(null);
              }}
            >
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmAct()} loading={actBusy}>
              {d.riskRegActConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
