/**
 * PHASE-062 (W-221 — T-13; TB-17/TB-18, UX-03/UX-04 — the in-app help
 * center + the user guide): the help topics' BINDING DATA — every
 * topic is a dictionary pair (title/body) + the directed deep link,
 * defined ONCE here; the help page and the contextual widget render
 * the same registry (never two sources). Text-first per the phase
 * doc's own letter (the academy videos stay 065's optional follow-up).
 */
import type { Dictionary } from "../i18n/dictionaries";

export interface HelpTopic {
  readonly id: string;
  readonly titleKey: keyof Dictionary;
  readonly bodyKey: keyof Dictionary;
  /** The directed deep link (TB-07's law — every topic opens its surface). */
  readonly href: `/${string}`;
  readonly tags: readonly string[];
}

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: "navigation",
    titleKey: "helpTopicNavTitle",
    bodyKey: "helpTopicNavBody",
    href: "/dashboard",
    tags: ["nav", "sidebar", "shortcuts"],
  },
  {
    id: "checklist",
    titleKey: "helpTopicChecklistTitle",
    bodyKey: "helpTopicChecklistBody",
    href: "/onboarding",
    tags: ["onboarding", "start", "checklist"],
  },
  {
    id: "partners",
    titleKey: "helpTopicPartnersTitle",
    bodyKey: "helpTopicPartnersBody",
    href: "/partners",
    tags: ["customers", "suppliers", "partners"],
  },
  {
    id: "items",
    titleKey: "helpTopicItemsTitle",
    bodyKey: "helpTopicItemsBody",
    href: "/inventory/items",
    tags: ["items", "inventory", "sku"],
  },
  {
    id: "invoicing",
    titleKey: "helpTopicInvoicingTitle",
    bodyKey: "helpTopicInvoicingBody",
    href: "/sales/invoices",
    tags: ["invoice", "post", "sales"],
  },
  {
    id: "reports",
    titleKey: "helpTopicReportsTitle",
    bodyKey: "helpTopicReportsBody",
    href: "/reports",
    tags: ["reports", "export"],
  },
  {
    id: "printing",
    titleKey: "helpTopicPrintingTitle",
    bodyKey: "helpTopicPrintingBody",
    href: "/settings/printing",
    tags: ["print", "payslip", "template", "barcode"],
  },
  {
    id: "notifications",
    titleKey: "helpTopicNotificationsTitle",
    bodyKey: "helpTopicNotificationsBody",
    href: "/notifications",
    tags: ["notifications", "realtime", "bell"],
  },
  {
    id: "theme",
    titleKey: "helpTopicThemeTitle",
    bodyKey: "helpTopicThemeBody",
    href: "/settings",
    tags: ["dark", "theme", "density", "personalization"],
  },
  {
    id: "bulk",
    titleKey: "helpTopicBulkTitle",
    bodyKey: "helpTopicBulkBody",
    href: "/partners",
    tags: ["bulk", "batch", "export", "views"],
  },
  {
    id: "keyboard",
    titleKey: "helpTopicKeyboardTitle",
    bodyKey: "helpTopicKeyboardBody",
    href: "/help",
    tags: ["keyboard", "accessibility", "shortcuts"],
  },
  {
    id: "problem",
    titleKey: "helpTopicProblemTitle",
    bodyKey: "helpTopicProblemBody",
    href: "/help",
    tags: ["problem", "report", "support"],
  },
];

/** The locale-aware search: the topic matches when the query hits the
 * ACTIVE locale's title or body text (case-insensitive; the tags ride
 * the same fold) — the DICTIONARY itself is the locale's own text, so
 * no separate locale parameter ever rides this seam. */
export function filterHelpTopics(
  topics: readonly HelpTopic[],
  dictionary: Dictionary,
  query: string,
): readonly HelpTopic[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") {
    return topics;
  }
  return topics.filter((topic) => {
    const haystack = `${String(dictionary[topic.titleKey])} ${String(dictionary[topic.bodyKey])} ${topic.tags.join(" ")}`;
    return haystack.toLowerCase().includes(needle);
  });
}
