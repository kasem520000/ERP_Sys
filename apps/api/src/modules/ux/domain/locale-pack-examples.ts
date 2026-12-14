/**
 * PHASE-062 (W-222 — T-14, D-13): THE LOCALE PACK SUBSTRATE EXAMPLES —
 * H-23's own letter: the packs live OUTSIDE the code as installable
 * DATA, and the two examples the phase doc names are THE SUBSTRATE
 * EXAMPLES proving both directions — the Urdu pack (rtl — TB-08's RTL
 * preserved) and the French pack (ltr — LTR proven by the example).
 *
 * THE DATA LAW (the phase doc §4's own boundary): packs are DATA,
 * never dictionary keys — AR/EN stay canonical (the parity rule
 * remains AR/EN-only; this module carries NO dictionary keys, only
 * the flat key→string payload a tenant installs as a
 * `locale_packs` row). The keys below are the EXISTING dictionary
 * seam's own stable shell/common keys; the render ladder layers
 * them OVER the EN base (pack → en → the key itself — D-13's law).
 *
 * THE EXAMPLE LAW: these payloads are the CATALOG the examples read
 * serves — install = a row upload (the POST seam), NEVER a migration
 * seed (the house seeds law: seeds never carry tenant data; the
 * 0225 table's own tenant_id axis makes a global seed row
 * impossible — the install-from-data plane is the honest delivery).
 */

/** The example pack's installable shape — the flat data payload the
 * install seam accepts (the service's own validation floor applies
 * to these rows exactly as it does to any caller-supplied pack). */
export interface LocalePackExample {
  readonly code: string;
  readonly name: Readonly<Record<string, string>>;
  readonly direction: "ltr" | "rtl";
  readonly packVersion: number;
  readonly note: string | null;
  readonly messages: Readonly<Record<string, string>>;
}

/** The URDU substrate example — the RTL proof (TB-08). */
const URDU_EXAMPLE: LocalePackExample = {
  code: "ur",
  name: { ar: "الأردية", en: "Urdu" },
  direction: "rtl",
  packVersion: 1,
  note: "The H-23 substrate example — the RTL direction proven (TB-08).",
  messages: {
    appTitle: "یونیورسل بزنس ERP",
    switchLabel: "اردو",
    themeLight: "روشن",
    themeDark: "تاریک",
    themeSystem: "سسٹم",
    signOut: "سائن آؤٹ",
    navHome: "ہوم",
    navSettings: "ترتیبات",
    settingsTitle: "تنظیمی ترتیبات",
    retryLabel: "دوبارہ کوشش کریں",
    errorsForbidden: "آپ کو یہ کام کرنے کی اجازت نہیں ہے۔",
    navPartners: "پارٹنرز",
    navItems: "اشیاء",
    navSales: "فروخت",
    navAccounting: "اکاؤنٹنگ",
    navReports: "رپورٹس",
    navInventory: "انوینٹری",
    onboardingTitle: "ورک اسپیس آن بورڈنگ",
    whatsNewTitle: "نیا کیا ہے",
  },
};

/** The FRENCH substrate example — the LTR proof. */
const FRENCH_EXAMPLE: LocalePackExample = {
  code: "fr",
  name: { ar: "الفرنسية", en: "French" },
  direction: "ltr",
  packVersion: 1,
  note: "The H-23 substrate example — the LTR direction proven.",
  messages: {
    appTitle: "ERP Universel d'Entreprise",
    switchLabel: "Français",
    themeLight: "Clair",
    themeDark: "Sombre",
    themeSystem: "Thème",
    signOut: "Se déconnecter",
    navHome: "Accueil",
    navSettings: "Paramètres",
    settingsTitle: "Paramètres de l'organisation",
    retryLabel: "Réessayer",
    errorsForbidden: "Vous n'avez pas la permission de faire cela.",
    navPartners: "Partenaires",
    navItems: "Articles",
    navSales: "Ventes",
    navAccounting: "Comptabilité",
    navReports: "Rapports",
    navInventory: "Stock",
    onboardingTitle: "Intégration de l'espace de travail",
    whatsNewTitle: "Nouveautés",
  },
};

/** The examples catalog — BOTH directions, in a deterministic order
 * (the code order the settings surface renders). */
export const LOCALE_PACK_EXAMPLES: readonly LocalePackExample[] = [
  URDU_EXAMPLE,
  FRENCH_EXAMPLE,
];
