"use client";

/**
 * PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06) — the store channels
 * board (the 054/055 board conventions — the DATA-SLOT law: the connection
 * rows render VERBATIM; the honest health state — lastCallOk/lastCallAt/
 * lastError — renders exactly as recorded, never a fabricated healthy
 * face).
 *
 * THE SEALED-TRIPLE LAW (W-104's sealed-at-rest law's own read face): the
 * register row carries the token STATE only (tokenExpiresAt/tokenRotatedAt)
 * — the ciphertext/iv/tag columns never leave the server; a store's
 * credentials are never displayed, never copied, never edited in-place
 * (the re-connect path is the documented rotation).
 *
 * THE CONNECT DIALOG (the per-platform credential shapes — the server's
 * zod union re-asserted on every write): salla/zid/shopify connect through
 * the authorization code; woocommerce through the admin-created consumer
 * key + secret. The honest per-platform readings refuse typed where the
 * platform's own tokens do not refresh (Shopify's offline tokens,
 * WooCommerce's admin keys — the re-connect path, never a fabricated
 * refresh).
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
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type { CommerceChannelView } from "../lib/api-types";
import { bffFetch } from "../lib/client-api";
import {
  formatDateTime,
  localizedChannelStatus,
  localizedIntegrationsError,
} from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type Platform = CommerceChannelView["platform"];
type ChannelStatus = CommerceChannelView["status"];

function platformLabel(d: ReturnType<typeof getDictionary>, platform: Platform): string {
  if (platform === "salla") return d.channelsPlatformSalla;
  if (platform === "zid") return d.channelsPlatformZid;
  if (platform === "shopify") return d.channelsPlatformShopify;
  return d.channelsPlatformWooCommerce;
}

function statusTone(status: ChannelStatus): "primary" | "neutral" {
  if (status === "CONNECTED") return "primary";
  return "neutral";
}

export function CommerceChannelsBoard({
  locale,
  initialChannels,
  channelsError,
  canManage,
}: {
  locale: Locale;
  initialChannels: readonly CommerceChannelView[];
  channelsError: string | null;
  /** integrations.channels.manage — the connect/refresh/health/disconnect gates. */
  canManage: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [channels, setChannels] = useState<readonly CommerceChannelView[]>(initialChannels);
  const [sort, setSort] = useState<DataTableSort[]>([]);

  // The connect dialog (the per-platform credential shapes).
  const [connectOpen, setConnectOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("salla");
  const [storeName, setStoreName] = useState("");
  const [storeUrl, setStoreUrl] = useState("");
  const [authorizationCode, setAuthorizationCode] = useState("");
  const [consumerKey, setConsumerKey] = useState("");
  const [consumerSecret, setConsumerSecret] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  // The per-row acts.
  const [actError, setActError] = useState<string | null>(null);

  // The disconnect confirm.
  const [disconnectRow, setDisconnectRow] = useState<CommerceChannelView | null>(null);
  const [disconnectBusy, setDisconnectBusy] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  async function confirmConnect(): Promise<void> {
    if (storeName.trim() === "") {
      setConnectError(d.errorsValidation);
      return;
    }
    if (platform === "woocommerce") {
      if (consumerKey.trim() === "" || consumerSecret.trim() === "") {
        setConnectError(d.errorsValidation);
        return;
      }
    } else if (authorizationCode.trim() === "") {
      setConnectError(d.errorsValidation);
      return;
    }
    setConnectBusy(true);
    setConnectError(null);
    const result = await bffFetch<CommerceChannelView>("integrations/channels", {
      method: "POST",
      body: {
        platform,
        storeName: storeName.trim(),
        ...(storeUrl.trim() === "" ? {} : { storeUrl: storeUrl.trim() }),
        ...(platform === "woocommerce"
          ? {
              consumerKey: consumerKey.trim(),
              consumerSecret: consumerSecret.trim(),
            }
          : { authorizationCode: authorizationCode.trim() }),
        ...(description.trim() === "" ? {} : { description: description.trim() }),
        ...(descriptionAr.trim() === "" ? {} : { descriptionAr: descriptionAr.trim() }),
      },
    });
    setConnectBusy(false);
    if (!result.ok) {
      setConnectError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setChannels((rows) => [result.data, ...rows]);
    setConnectOpen(false);
    setStoreName("");
    setStoreUrl("");
    setAuthorizationCode("");
    setConsumerKey("");
    setConsumerSecret("");
    setDescription("");
    setDescriptionAr("");
    toast({ tone: "success", title: d.channelsConnectToast });
    router.refresh();
  }

  async function act(
    row: CommerceChannelView,
    actName: "refresh" | "health-check",
    toastTitle: string,
  ): Promise<void> {
    setActError(null);
    const result = await bffFetch<CommerceChannelView>(
      `integrations/channels/${row.id}/${actName}`,
      { method: "POST", body: {} },
    );
    if (!result.ok) {
      setActError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setChannels((rows) => rows.map((channel) => (channel.id === result.data.id ? result.data : channel)));
    toast({ tone: "success", title: toastTitle });
    router.refresh();
  }

  async function confirmDisconnect(): Promise<void> {
    if (disconnectRow === null) return;
    setDisconnectBusy(true);
    setDisconnectError(null);
    const result = await bffFetch<CommerceChannelView>(
      `integrations/channels/${disconnectRow.id}/disconnect`,
      { method: "POST", body: {} },
    );
    setDisconnectBusy(false);
    if (!result.ok) {
      setDisconnectError(localizedIntegrationsError(d, result.error, result.retryAfterSeconds));
      return;
    }
    setChannels((rows) => rows.map((channel) => (channel.id === result.data.id ? result.data : channel)));
    setDisconnectRow(null);
    toast({ tone: "success", title: d.channelsDisconnectToast });
    router.refresh();
  }

  const columns = [
    {
      id: "connectionNo",
      header: { ar: d.channelsColConnectionNo, en: d.channelsColConnectionNo },
      accessor: (row: CommerceChannelView) => row.connectionNo,
      mono: true,
      sortable: true,
      width: "9rem",
    },
    {
      id: "platform",
      header: { ar: d.channelsColPlatform, en: d.channelsColPlatform },
      accessor: (row: CommerceChannelView) => platformLabel(d, row.platform),
      sortable: true,
      render: (row: CommerceChannelView) => (
        <span dir="ltr" className="font-mono text-xs">{platformLabel(d, row.platform)}</span>
      ),
    },
    {
      id: "storeName",
      header: { ar: d.channelsColStore, en: d.channelsColStore },
      accessor: (row: CommerceChannelView) => row.storeName,
      sortable: true,
    },
    {
      id: "status",
      header: { ar: d.channelsColStatus, en: d.channelsColStatus },
      accessor: (row: CommerceChannelView) => localizedChannelStatus(d, row.status),
      sortable: true,
      render: (row: CommerceChannelView) => (
        <Badge tone={statusTone(row.status)}>{localizedChannelStatus(d, row.status)}</Badge>
      ),
    },
    {
      id: "lastCallOk",
      header: { ar: d.channelsColLastCall, en: d.channelsColLastCall },
      accessor: (row: CommerceChannelView) => (row.lastCallOk ? "1" : "0"),
      sortable: true,
      render: (row: CommerceChannelView) =>
        row.lastCallAt === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <span dir="ltr" className="font-mono text-xs">
            {row.lastCallOk ? d.channelsCallOk : d.channelsCallFailed} ·{" "}
            {formatDateTime(row.lastCallAt, locale)}
          </span>
        ),
    },
    {
      id: "lastError",
      header: { ar: d.channelsColLastError, en: d.channelsColLastError },
      accessor: (row: CommerceChannelView) => row.lastError ?? "",
      render: (row: CommerceChannelView) =>
        row.lastError === null ? (
          <span className="text-gray-500">—</span>
        ) : (
          <code dir="ltr" className="font-mono text-xs">{row.lastError}</code>
        ),
    },
    {
      id: "tokenExpiresAt",
      header: { ar: d.channelsColTokenExpires, en: d.channelsColTokenExpires },
      accessor: (row: CommerceChannelView) =>
        row.tokenExpiresAt === null ? "never" : row.tokenExpiresAt,
      sortable: true,
      render: (row: CommerceChannelView) =>
        row.tokenExpiresAt === null ? (
          <span className="text-gray-500">{d.channelsNeverExpires}</span>
        ) : (
          formatDateTime(row.tokenExpiresAt, locale)
        ),
    },
    {
      id: "createdAt",
      header: { ar: d.channelsColCreatedAt, en: d.channelsColCreatedAt },
      accessor: (row: CommerceChannelView) => row.createdAt,
      sortable: true,
      render: (row: CommerceChannelView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    ...(canManage
      ? [
          {
            id: "refresh",
            label: d.channelsRefreshButton,
            onSelect: (row: CommerceChannelView) => {
              // The server's own per-platform readings refuse typed where
              // the platform's tokens do not refresh — the honest refusal
              // surfaces on confirm, never a hidden client-side rule.
              void act(row, "refresh", d.channelsRefreshToast);
            },
          },
          {
            id: "health-check",
            label: d.channelsHealthButton,
            onSelect: (row: CommerceChannelView) => {
              void act(row, "health-check", d.channelsHealthToast);
            },
          },
          {
            id: "disconnect",
            label: d.channelsDisconnectButton,
            danger: true,
            onSelect: (row: CommerceChannelView) => {
              setDisconnectError(null);
              setDisconnectRow(row);
            },
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{d.channelsSubtitle}</p>

      {channelsError !== null ? <ErrorNotice>{channelsError}</ErrorNotice> : null}
      {actError !== null ? <ErrorNotice>{actError}</ErrorNotice> : null}

      <Card
        title={d.channelsTitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setConnectOpen(true)}>
              {d.channelsConnectButton}
            </Button>
          ) : null
        }
      >
        <DataTable
          columns={columns}
          rows={[...channels]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions.length > 0 ? rowActions : undefined}
          empty={{
            title: d.channelsEmptyTitle,
            description: d.channelsEmptyDescription,
          }}
        />
      </Card>

      {/* The connect dialog — the per-platform credential shapes. */}
      <Dialog
        open={connectOpen}
        onOpenChange={(open) => {
          if (!open) setConnectOpen(false);
        }}
        title={d.channelsConnectTitle}
      >
        <div className="space-y-3">
          <div className="w-56">
            <Select
              label={d.channelsFieldPlatform}
              value={platform}
              onValueChange={(value) => setPlatform((value as Platform) ?? "salla")}
              options={[
                { value: "salla", label: d.channelsPlatformSalla },
                { value: "zid", label: d.channelsPlatformZid },
                { value: "shopify", label: d.channelsPlatformShopify },
                { value: "woocommerce", label: d.channelsPlatformWooCommerce },
              ]}
            />
          </div>
          <Input
            id="channel-store-name"
            label={d.channelsFieldStoreName}
            value={storeName}
            onValueChange={setStoreName}
            required
          />
          <Input
            id="channel-store-url"
            label={d.channelsFieldStoreUrl}
            value={storeUrl}
            onValueChange={setStoreUrl}
            mono
            bidiIsolate
            placeholder="https://store.example.com"
          />
          {platform === "woocommerce" ? (
            <>
              <Input
                id="channel-consumer-key"
                label={d.channelsFieldConsumerKey}
                value={consumerKey}
                onValueChange={setConsumerKey}
                mono
                bidiIsolate
                required
              />
              <Input
                id="channel-consumer-secret"
                label={d.channelsFieldConsumerSecret}
                value={consumerSecret}
                onValueChange={setConsumerSecret}
                mono
                bidiIsolate
                required
              />
              <p className="text-xs text-gray-500">{d.channelsConsumerHint}</p>
            </>
          ) : (
            <>
              <Input
                id="channel-auth-code"
                label={d.channelsFieldAuthorizationCode}
                value={authorizationCode}
                onValueChange={setAuthorizationCode}
                mono
                bidiIsolate
                required
              />
              <p className="text-xs text-gray-500">{d.channelsAuthCodeHint}</p>
            </>
          )}
          <Input
            id="channel-description"
            label={d.channelsFieldDescription}
            value={description}
            onValueChange={setDescription}
          />
          <Input
            id="channel-description-ar"
            label={d.channelsFieldDescriptionAr}
            value={descriptionAr}
            onValueChange={setDescriptionAr}
          />
          {connectError !== null ? <ErrorNotice>{connectError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConnectOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void confirmConnect()} loading={connectBusy}>
              {d.channelsConnectConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* The disconnect confirm — the deliberate act with its stamps. */}
      <Dialog
        open={disconnectRow !== null}
        onOpenChange={(open) => {
          if (!open) setDisconnectRow(null);
        }}
        title={d.channelsDisconnectTitle}
        description={
          disconnectRow === null ? undefined : (
            <span className="font-mono text-sm" dir="ltr">
              {disconnectRow.connectionNo} · {disconnectRow.storeName}
            </span>
          )
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">{d.channelsDisconnectBody}</p>
          {disconnectError !== null ? <ErrorNotice>{disconnectError}</ErrorNotice> : null}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDisconnectRow(null)}>
              {d.commonCancel}
            </Button>
            <Button variant="danger" onClick={() => void confirmDisconnect()} loading={disconnectBusy}>
              {d.channelsDisconnectConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
