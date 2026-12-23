/**
 * Icon direction registry (RTL_DESIGN_RULES §4) — THE single place where icon
 * direction is decided. Screens never mirror icons and never apply
 * scaleX(-1) themselves; they pick semantic names ('arrow-start' = go
 * start-ward) and the registry decides.
 *
 * DIRECTIONAL is the verbatim set from the doc: these mirror in RTL; every
 * other icon never mirrors. Non-directional icons (barcodes, QR, logos)
 * must NOT be added to this set. New icons get a one-line registry review
 * entry: directional or not — decided once, tested AR+EN.
 */
import type { JSX, SVGProps } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  // UI-REDESIGN P2 (registry review entries — all NON-directional:
  // vertical arrows and trend glyphs never mirror in RTL; tested AR+EN):
  // KPI delta indicators + dashboard stat glyphs.
  ArrowUp,
  ArrowDown,
  TrendingDown,
  PanelsTopLeft,
  Archive,
  Banknote,
  Barcode,
  // PHASE-062 (W-211 — T-03): the branding studio's palette glyph
  // (one-line registry review entry): non-directional (a color-picker
  // concept, never a playback directional; tested AR+EN).
  Palette,
  // PHASE-065 (W-279 — T-12): the campaigns console's broadcast glyph
  // (the W-276 registry-miss repair) + the feedback moderation row's
  // speech bubble (one-line registry review entries: non-directional,
  // tested AR+EN).
  Megaphone,
  MessageSquare,
  // PHASE-065 (W-279 — the registry-coverage guard's SEVEN older
  // repairs: nav glyphs that rode NAV_ROWS for phases without their
  // registry entries — file-minus, wrench, percent, car, gauge,
  // graduation-cap; all non-directional, tested AR+EN).
  FileMinus,
  Wrench,
  Percent,
  Car,
  Gauge,
  GraduationCap,
  Boxes,
  Building2,
  Calendar,
  CalendarClock,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  Circle,
  CircleAlert,
  CircleCheck,
  Clock,
  CornerDownLeft,
  CornerUpLeft,
  BookCheck,
  CloudOff,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck,
  FileText,
  Filter,
  Home,
  Hourglass,
  Inbox,
  IndentDecrease,
  IndentIncrease,
  Info,
  Keyboard,
  Landmark,
  Languages,
  ListOrdered,
  LoaderCircle,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Minus,
  MoreHorizontal,
  MoreVertical,
  MoveLeft,
  MoveRight,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  QrCode,
  Receipt,
  ReceiptText,
  Redo2,
  Reply,
  Search,
  Send,
  Settings,
  Share,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Truck,
  Undo2,
  UserPlus,
  Users,
  UsersRound,
  WalletCards,
  X,
  Layers,
  FileUp,
  // PHASE-044 (T-16) nav icons (one-line registry review entry each;
  // non-directional — a map pin, a pick route, a count calendar).
  MapPin,
  Route,
  CalendarCheck,
  Shapes,
  GitCompareArrows,
  // PHASE-054 (W-79 — T-14/T-15) nav icons (one-line registry review entry
  // each; non-directional — a provisions calculator, an equity pie, the
  // WHT scissors, an excise flask, a stamp, a calendar-days board, the
  // audit-file output folder, a verified shield, and the Egypt pyramid).
  Calculator,
  ChartPie,
  Scissors,
  FlaskConical,
  Stamp,
  CalendarDays,
  FolderOutput,
  Pyramid,
  // PHASE-058 (W-147 — T-14) nav icons (one-line registry review entry
  // each; non-directional — the governance gavel, the audit clipboard, the
  // SSO fingerprint, the SCIM key, the LDAP network, the e-signature pen,
  // the authority scales, the resolutions scroll, the DSR subject cog,
  // the fraud siren).
  Gavel,
  ClipboardCheck,
  Fingerprint,
  KeyRound,
  Network,
  FileSignature,
  Scale,
  Scroll,
  UserCog,
  Siren,
  Activity,
  // PHASE-060 (W-182 — T-09) nav icon (one-line registry review entry):
  // the sales-channel storefront — non-directional (a shopfront concept,
  // not a movement toward start/end; never mirrors).
  Store,
  // PHASE-060 (W-185 — T-12) nav icon: the forecast up-trend — a growth
  // concept, never a playback directional; never mirrors.
  TrendingUp,
  // PHASE-061 (W-203 — T-13) nav icon: the receipt printer — a hardware
  // concept, non-directional; never mirrors.
  Printer,
  // PHASE-062 (W-221 — T-13) nav icons (one-line registry review entry
  // each; non-directional — the what's-new sparkle glyph and the
  // help-center question mark; never mirror).
  Sparkles,
  CircleHelp,
} from "lucide-react";

import { cn } from "./cn";
import { useDirection } from "./direction";

/** Verbatim from RTL_DESIGN_RULES §4 — mirrored in RTL, never otherwise. */
export const DIRECTIONAL: ReadonlySet<string> = new Set([
  "arrow-left",
  "arrow-right",
  "arrow-start",
  "arrow-end",
  "chevron-left",
  "chevron-right",
  "undo-2",
  "redo-2",
  "indent-increase",
  "indent-decrease",
  "list-ordered",
  "corner-down-left",
  "corner-up-left",
  "log-in",
  "log-out",
  "send",
  "message-reply",
  "reply",
  "share",
  "move-left",
  "move-right",
  "panel-left",
  "panel-right",
  // semantic aliases following the doc's own arrow-start/arrow-end precedent
  "chevron-start",
  "chevron-end",
  "chevrons-start",
  "chevrons-end",
]);

/**
 * Registry name → Lucide component. Doc names are kept (NAVIGATION_MODEL /
 * COMPONENT_CATALOG reference these); lucide reconciliations:
 *   'ledger'      → Landmark   (no ledger icon in lucide)
 *   'bar-chart'   → ChartColumn (lucide canonical name)
 *   'ledger-check'→ BookCheck  (DocumentStatusBadge POSTED)
 *   'undo-arrow'  → 'undo-2'   (same family; RTL doc lists undo-2)
 *   'check-circle'→ 'circle-check' (lucide canonical)
 */
export const ICON_REGISTRY = {
  // directional set
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  "arrow-start": ArrowLeft,
  "arrow-end": ArrowRight,
  "arrow-up": ArrowUp,
  "arrow-down": ArrowDown,
  "trending-down": TrendingDown,
  "app-window": PanelsTopLeft,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "chevron-down": ChevronDown,
  "chevron-up": ChevronUp,
  "chevrons-left": ChevronsLeft,
  "chevrons-right": ChevronsRight,
  "undo-2": Undo2,
  "redo-2": Redo2,
  "indent-increase": IndentIncrease,
  "indent-decrease": IndentDecrease,
  "list-ordered": ListOrdered,
  "corner-down-left": CornerDownLeft,
  "corner-up-left": CornerUpLeft,
  "log-in": LogIn,
  "log-out": LogOut,
  "send": Send,
  "message-reply": Reply,
  "reply": Reply,
  "share": Share,
  "move-left": MoveLeft,
  "move-right": MoveRight,
  "panel-left": PanelLeft,
  "panel-right": PanelRight,
  "chevron-start": ChevronLeft,
  "chevron-end": ChevronRight,
  "chevrons-start": ChevronsLeft,
  "chevrons-end": ChevronsRight,
  // nav groups + non-directional
  "home": Home,
  "receipt": Receipt,
  // PHASE-027 nav icons (non-directional — documents/calendars/wallets
  // never mirror; the one-line registry review entry): cheques & notes,
  // maturity calendar, installment plans.
  "receipt-text": ReceiptText,
  "calendar-clock": CalendarClock,
  "wallet-cards": WalletCards,
  "layers": Layers,
  "truck": Truck,
  "boxes": Boxes,
  "activity": Activity,
  "sparkles": Sparkles,
  "help-circle": CircleHelp,
  "ledger": Landmark,
  "landmark": Landmark,
  "banknote": Banknote,
  "arrow-left-right": ArrowLeftRight,
  "clock": Clock,
  "bar-chart": ChartColumn,
  "users": Users,
  "settings": Settings,
  "users-round": UsersRound,
  "search": Search,
  "x": X,
  "check": Check,
  "minus": Minus,
  "kebab": MoreHorizontal,
  "kebab-vertical": MoreVertical,
  "calendar": Calendar,
  "alert": CircleAlert,
  "warning": TriangleAlert,
  "circle-check": CircleCheck,
  "book-check": BookCheck,
  // PHASE-059 W-167 (one-line registry review entry): the cold-archival
  // nav icon — a storage box; non-directional (a storage concept, not a
  // movement toward start/end).
  "archive": Archive,
  // PHASE-040 T-08 (one-line registry review entry): the imports-hub nav
  // icon — a document with an up arrow; non-directional (an upload action,
  // not a movement toward start/end).
  "file-up": FileUp,
  "hourglass": Hourglass,
  "cloud-off": CloudOff,
  "pencil": Pencil,
  "inbox": Inbox,
  "loading": LoaderCircle,
  "info": Info,
  "filter": Filter,
  "circle": Circle,
  "eye": Eye,
  "eye-off": EyeOff,
  "plus": Plus,
  "trash": Trash2,
  "copy": Copy,
  "external": ExternalLink,
  "keyboard": Keyboard,
  "building": Building2,
  "file-text": FileText,
  "file-check": FileCheck,
  "shield": ShieldCheck,
  "user-plus": UserPlus,
  "lock": Lock,
  "mail": Mail,
  "link": ExternalLink,
  "qr-code": QrCode,
  "barcode": Barcode,
  "languages": Languages,
  // PHASE-044 (T-16): the WMS nav icons — the location tree, the pick
  // waves, the cycle-count calendar (non-directional registry additions).
  "map-pin": MapPin,
  "route": Route,
  "calendar-check": CalendarCheck,
  // PHASE-053 W-63 (one-line registry review entries — non-directional,
  // never mirror): the analytic-dimensions admin (four slots + the bag)
  // and the intercompany counterparty board (the paired arrows).
  "shapes": Shapes,
  "git-compare-arrows": GitCompareArrows,
  // PHASE-054 W-79 (one-line registry review entries — non-directional,
  // never mirror): the tax & compliance group's surfaces.
  "calculator": Calculator,
  "pie-chart": ChartPie,
  "scissors": Scissors,
  "flask-conical": FlaskConical,
  "stamp": Stamp,
  "calendar-days": CalendarDays,
  "folder-output": FolderOutput,
  "shield-check": ShieldCheck,
  "pyramid": Pyramid,
  // PHASE-058 (W-147 — T-14) nav icons (one-line registry review entry
  // each; non-directional — the governance family's own glyphs).
  "gavel": Gavel,
  "clipboard-check": ClipboardCheck,
  "fingerprint": Fingerprint,
  "key-round": KeyRound,
  "network": Network,
  "file-signature": FileSignature,
  "scale": Scale,
  "scroll": Scroll,
  "user-cog": UserCog,
  "siren": Siren,
  // PHASE-060 (W-182 — T-09) nav icon (one-line registry review entry):
  // the governed sales-channel registry's storefront glyph — non-directional
  // (a shopfront concept, never mirrors; tested AR+EN like every nav icon).
  "store": Store,
  // PHASE-060 (W-185 — T-12) nav icon (one-line registry review entry): the
  // sales-forecast console's up-trend glyph — non-directional (a growth arrow
  // is NOT a playback directional; tested AR+EN like every nav icon).
  "trending-up": TrendingUp,
  // PHASE-061 (W-203 — T-13) nav icon (one-line registry review entry): the
  // POS hardware panel's printer glyph — non-directional (a device concept,
  // never a playback directional; tested AR+EN like every nav icon).
  "printer": Printer,
  // PHASE-062 (W-211 — T-03) nav icon (one-line registry review entry): the
  // branding studio's palette glyph — non-directional (a color-picker
  // concept, never a playback directional; tested AR+EN).
  "palette": Palette,
  // PHASE-065 (W-279 — T-12, dated 2026-12-18) nav icons (one-line registry
  // review entry each; non-directional, never mirror — a broadcast horn and
  // a speech bubble, tested AR+EN like every nav icon): the MEGAPHONE is the
  // W-276 campaigns row's own glyph — its registry entry was MISSED at
  // W-276's window (the icon-name registry-review law never ran there; the
  // sidebar's Icon render would have crashed on the campaigns row — caught
  // at THIS wave's registry-coverage guard, repaired in the SAME increment);
  // the message-square is the feedback moderation row's glyph.
  "megaphone": Megaphone,
  "message-square": MessageSquare,
  // PHASE-065 (W-279): the registry-coverage guard's SEVEN older
  // repairs (one-line registry review entries: non-directional,
  // never mirror — a minus-page, a wrench, a percent sign, a car,
  // a gauge dial, a graduation cap; tested AR+EN like every nav
  // icon): sales.credit_notes + purchasing.debit_notes (file-minus),
  // sales.job_cards (wrench), sales.commissions (percent),
  // partners.vehicles (car), hr.performance (gauge),
  // hr.training (graduation-cap).
  "file-minus": FileMinus,
  "wrench": Wrench,
  "percent": Percent,
  "car": Car,
  "gauge": Gauge,
  "graduation-cap": GraduationCap,
} as const;

export type IconName = keyof typeof ICON_REGISTRY;

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  /** Registry name (doc vocabulary) — never a raw component. */
  name: IconName;
  /** §14: 16 in tables/badges (12/14 inside dense badges), 20 toolbars, 24 POS-only. */
  size?: 12 | 14 | 16 | 20 | 24;
  /** Override the registry's direction decision ONLY via sanctioned exception. */
  mirrored?: never;
}

/** Lucide icons render stroke 1.5 (§14) — lucide default is 2, we clamp. */
export function Icon({ name, size = 16, className, ...rest }: IconProps): JSX.Element {
  const dir = useDirection();
  const Component = ICON_REGISTRY[name];
  const mirrored = DIRECTIONAL.has(name) && dir === "rtl";
  return (
    <Component
      aria-hidden="true"
      strokeWidth={1.5}
      width={size}
      height={size}
      className={cn("shrink-0", mirrored && "erp-icon-mirrored", className)}
      style={mirrored ? { transform: "scaleX(-1)" } : undefined}
      {...rest}
    />
  );
}
