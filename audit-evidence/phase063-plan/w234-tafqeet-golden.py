#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PHASE-063 (W-234 — T-04, D-04, dated 2026-12-15): THE TAFQEET GOLDEN
SET'S INDEPENDENT DERIVATION AID — an INDEPENDENT Python implementation
of the SAME DISCLOSED Saudi business-standard cheque grammar the pure
TS service implements (apps/api/src/modules/localization/domain/
tafqeet.ts), used to derive the golden fixtures MACHINE-GENERATED (the
W-233 prayer-anchors.py precedent class: the derivation aid lives in
the evidence envelope — agent-ctx/ carries only the .md canon, never
scripts).

THE MACHINE-MATCH DISCIPLINE (the golden set's provenance law):
  * the fixtures module (apps/api/src/modules/localization/__tests__/
    tafqeet-golden.fixtures.ts) is EMITTED BY THIS SCRIPT (--emit-ts),
    never hand-typed;
  * the golden suite (tafqeet-golden.spec.ts) asserts the TS service's
    output EQUALS every fixture row on every run — the two independent
    implementations of the same disclosed grammar are machine-matched
    in CI;
  * --check regenerates the output and diffs it against the committed
    fixtures file (zero drift = the committed fixtures ARE this
    script's output);
  * the default mode emits the human-readable REVIEW TABLE the native
    Arabic reviewer reads (w234-tafqeet-review-table.md) — the sign-off
    packet's payload.

THE DISCLOSED GRAMMAR (the spec both implementations implement):
  * the مائة orthography (مائتان · ثلاثمائة per D-04's own anchors);
  * the scale cascade ألف/مليون/مليار with each group classified by
    its own تمييز rule (1 the bare scale · 2 the dual · 3-10 the
    numeral+plural · 11-99 the narration+accusative · the exact
    hundreds the narration+bare scale), the dual and the accusative
    taking their construct states when the currency noun directly
    follows (ألفا ريال · خمسة عشر ألف ريال);
  * the currency noun's form by the FINAL significant group (1 the
    absorbed noun phrase ريال واحد · 2 the dual ريالان · 3-10 the
    plural ريالات · 11-99 the accusative ريالاً · X00 the singular),
    a final 1/2 in the units group absorbed into the noun phrase
    (101 → مائة وريال واحد), and always singular after a scale word
    (ألف ريال · ثلاثة آلاف ريال);
  * the gender agreement for the feminine minor units (هللة · بيسة):
    ثلاث · إحدى عشرة · ست وخمسون هللةً;
  * the cheque framing فقط … لا غير.

Usage:
  python3 w234-tafqeet-golden.py              # write the review table
  python3 w234-tafqeet-golden.py --emit-ts    # write the fixtures module
  python3 w234-tafqeet-golden.py --check      # diff vs the committed fixtures (exit 1 on drift)
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

# -- the grammar tables (the disclosed Saudi business standard) ----------------------

UNITS = {
    "m": ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"],
    "f": ["", "واحدة", "اثنتان", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع"],
}
TEENS = {
    "m": ["", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"],
    "f": ["", "إحدى عشرة", "اثنتا عشرة", "ثلاث عشرة", "أربع عشرة", "خمس عشرة", "ست عشرة", "سبع عشرة", "ثمان عشرة", "تسع عشرة"],
}
TEN = {"m": "عشرة", "f": "عشر"}
TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"]
HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"]
HUNDRED_DUAL_CONSTRUCT = "مائتا"

SCALES = [
    {"one": "ألف", "dual": "ألفان", "dual_c": "ألفا", "plural": "آلاف", "acc": "ألفاً", "acc_c": "ألف"},
    {"one": "مليون", "dual": "مليونان", "dual_c": "مليونا", "plural": "ملايين", "acc": "مليوناً", "acc_c": "مليون"},
    {"one": "مليار", "dual": "ملياران", "dual_c": "مليارا", "plural": "مليارات", "acc": "ملياراً", "acc_c": "مليار"},
]

# -- the currency-unit map (mirrors tafqeet-data.ts — the extensible data, D-04) -----

CURRENCIES = {
    "SAR": {"major": {"singular": "ريال", "dual": "ريالان", "plural": "ريالات", "feminine": False},
            "minor": {"singular": "هللة", "dual": "هللتان", "plural": "هللات", "feminine": True}, "grid": 2},
    "AED": {"major": {"singular": "درهم", "dual": "درهمان", "plural": "دراهم", "feminine": False},
            "minor": {"singular": "فلس", "dual": "فلسان", "plural": "فلوس", "feminine": False}, "grid": 2},
    "QAR": {"major": {"singular": "ريال", "dual": "ريالان", "plural": "ريالات", "feminine": False},
            "minor": {"singular": "درهم", "dual": "درهمان", "plural": "دراهم", "feminine": False}, "grid": 2},
    "KWD": {"major": {"singular": "دينار", "dual": "ديناران", "plural": "دنانير", "feminine": False},
            "minor": {"singular": "فلس", "dual": "فلسان", "plural": "فلوس", "feminine": False}, "grid": 3},
    "BHD": {"major": {"singular": "دينار", "dual": "ديناران", "plural": "دنانير", "feminine": False},
            "minor": {"singular": "فلس", "dual": "فلسان", "plural": "فلوس", "feminine": False}, "grid": 3},
    "OMR": {"major": {"singular": "ريال", "dual": "ريالان", "plural": "ريالات", "feminine": False},
            "minor": {"singular": "بيسة", "dual": "بيستان", "plural": "بيسات", "feminine": True}, "grid": 3},
    "EGP": {"major": {"singular": "جنيه", "dual": "جنيهان", "plural": "جنيهات", "feminine": False},
            "minor": {"singular": "قرش", "dual": "قرشان", "plural": "قروش", "feminine": False}, "grid": 2},
    "JOD": {"major": {"singular": "دينار", "dual": "ديناران", "plural": "دنانير", "feminine": False},
            "minor": {"singular": "فلس", "dual": "فلسان", "plural": "فلوس", "feminine": False}, "grid": 2},
    "YER": {"major": {"singular": "ريال", "dual": "ريالان", "plural": "ريالات", "feminine": False},
            "minor": {"singular": "فلس", "dual": "فلسان", "plural": "فلوس", "feminine": False}, "grid": 2},
}


def unit_accusative(singular: str, feminine: bool) -> str:
    """The 11-99 تمييز form — derived, never stored twice."""
    return singular + ("\u064B" if feminine else "\u0627\u064B")


def group_words(value: int, gender: str, dual_construct: bool = False) -> str:
    """One 3-digit group (1-999) without its counted noun."""
    hundreds, rest = divmod(value, 100)
    parts: list[str] = []
    if hundreds >= 1:
        if hundreds == 2 and rest == 0 and dual_construct:
            parts.append(HUNDRED_DUAL_CONSTRUCT)
        else:
            parts.append(HUNDREDS[hundreds])
    if rest >= 1:
        if rest < 10:
            parts.append(UNITS[gender][rest])
        elif rest == 10:
            parts.append(TEN[gender])
        elif rest < 20:
            parts.append(TEENS[gender][rest - 10])
        else:
            tens, units = divmod(rest, 10)
            parts.append(TENS[tens] if units == 0 else f"{UNITS[gender][units]} و{TENS[tens]}")
    return " و".join(parts)


def group_with_noun(value: int, gender: str, noun: dict) -> str:
    """A 1-999 value together with its counted noun — the currency
    noun's own تمييز rules (the final-1/2 absorption included)."""
    rest = value % 100
    if rest == 0:
        return f"{group_words(value, gender, dual_construct=True)} {noun['singular']}"
    if rest == 1:
        one = "واحدة" if noun["feminine"] else "واحد"
        if value == 1:
            return f"{noun['singular']} {one}"
        return f"{HUNDREDS[value // 100]} و{noun['singular']} {one}"
    if rest == 2:
        if value == 2:
            return noun["dual"]
        return f"{HUNDREDS[value // 100]} و{noun['dual']}"
    if rest <= 10:
        return f"{group_words(value, gender)} {noun['plural']}"
    return f"{group_words(value, gender)} {unit_accusative(noun['singular'], noun['feminine'])}"


def scale_group(group: int, scale: dict, noun_follows: bool) -> str:
    """One SCALE group (1-999 counts of ألف/مليون/مليار) — the scale
    word is itself a counted noun: its form follows the group's own
    تمييز class, the final-1/2 absorbed into the scale word."""
    rest = group % 100
    if rest == 0:
        return f"{group_words(group, 'm', dual_construct=True)} {scale['one']}"
    if rest == 1:
        if group == 1:
            return scale["one"]
        return f"{group_words(group - 1, 'm')} و{scale['one']}"
    if rest == 2:
        dual = scale["dual_c"] if noun_follows else scale["dual"]
        if group == 2:
            return dual
        return f"{group_words(group - 2, 'm')} و{dual}"
    if rest <= 10:
        return f"{group_words(group, 'm')} {scale['plural']}"
    accusative = scale["acc_c"] if noun_follows else scale["acc"]
    return f"{group_words(group, 'm')} {accusative}"


def split_groups(int_digits: str) -> list[int]:
    """The canonical integer digits → [units, thousands, millions, billions]."""
    padded = int_digits.zfill(12)
    return [
        int(padded[9:12]),   # units
        int(padded[6:9]),    # thousands
        int(padded[3:6]),    # millions
        int(padded[0:3]),    # billions
    ]


def money_words(int_digits: str, minor_value: int, currency_code: str) -> str:
    """The full money narration for one shipped currency."""
    currency = CURRENCIES[currency_code]
    groups = split_groups(int_digits)
    units = groups[0]
    parts: list[str] = []

    if int(int_digits) > 0:
        for index in (3, 2, 1):  # billions → millions → thousands
            group = groups[index]
            if group == 0:
                continue
            noun_follows = units == 0 and all(groups[lower] == 0 for lower in range(1, index))
            parts.append(scale_group(group, SCALES[index - 1], noun_follows))
        if units > 0:
            gender = "f" if currency["major"]["feminine"] else "m"
            parts.append(group_with_noun(units, gender, currency["major"]))
        else:
            # The noun follows the last scale word — always the singular.
            parts[-1] = f"{parts[-1]} {currency['major']['singular']}"

    if minor_value > 0:
        gender = "f" if currency["minor"]["feminine"] else "m"
        parts.append(group_with_noun(minor_value, gender, currency["minor"]))

    if not parts:
        return f"صفر {currency['major']['singular']}"
    return " و".join(parts)


def number_words(int_digits: str) -> str:
    """The pure integer narration (no currency noun — the duals and
    tanween kept: nothing follows the scale words)."""
    groups = split_groups(int_digits)
    if int(int_digits) == 0:
        return "صفر"
    parts: list[str] = []
    for index in (3, 2, 1):
        group = groups[index]
        if group == 0:
            continue
        parts.append(scale_group(group, SCALES[index - 1], noun_follows=False))
    if groups[0] > 0:
        parts.append(group_words(groups[0], "m"))
    return " و".join(parts)


def parse_amount(amount: str, currency_code: str) -> tuple[str, int, str]:
    """A canonical amount string → (intDigits, minorValue, canonical)."""
    currency = CURRENCIES[currency_code]
    if "." in amount:
        int_part, frac_part = amount.split(".", 1)
    else:
        int_part, frac_part = amount, ""
    int_digits = int_part.lstrip("0") or "0"
    significant_frac = frac_part.rstrip("0")
    assert len(significant_frac) <= currency["grid"], f"sub-minor precision in {amount} {currency_code}"
    minor_value = int(significant_frac.ljust(currency["grid"], "0") or "0")
    canonical = f"{int_digits}.{significant_frac.ljust(currency['grid'], '0')}"
    return int_digits, minor_value, canonical


def tafqeet_money(amount: str, currency_code: str) -> dict:
    int_digits, minor_value, canonical = parse_amount(amount, currency_code)
    words = money_words(int_digits, minor_value, currency_code)
    return {
        "amount": amount,
        "currency": currency_code,
        "canonical": canonical,
        "words": words,
        "chequeWords": f"فقط {words} لا غير",
    }


# -- the golden bands (the coverage the phase doc's acceptance names) ------------------

SAR_MINOR_SWEEP = [f"0.{value:02d}" for value in range(1, 100)]

MAGNITUDE_BANDS_SAR = [
    # zero
    "0", "0.00",
    # units · teens · tens (the تمييز bands + the plan's legal-adjacent class)
    "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19",
    "20", "21", "22", "23", "30", "34", "40", "50", "56", "70", "80", "90", "99",
    # hundreds (the dual construct · the absorption band · the singular/plural/accusative)
    "100", "101", "102", "103", "105", "110", "111", "112", "120", "134", "200", "201", "202", "205", "250",
    "300", "400", "500", "600", "700", "800", "900", "901", "910", "911", "999",
    # thousands
    "1000", "1001", "1002", "1005", "1010", "1011", "1020", "1021", "1100", "1101", "1102", "1105", "1111",
    "1234", "2000", "2001", "2002", "2005", "2010", "2100", "2222", "2500", "9999",
    # the ten-thousands to hundred-thousands
    "10000", "10001", "10002", "10010", "10011", "11000", "11001", "15000", "20000", "20001", "21000", "25000",
    "50000", "100000", "100001", "100002", "101000", "101134", "102000", "103000", "200000", "202000", "222222", "999999",
    # millions
    "1000000", "1000001", "1000002", "2000000", "2000002", "3000000", "3000003", "10000000", "11000000",
    "20000000", "21000000", "100000000", "123456789", "200000000", "999999999",
    # billions + THE MAX MAGNITUDE (the shipped grammar's ceiling)
    "1000000000", "1000000001", "2000000000", "2000000002", "3000000000", "1200000000", "9876543210.98",
    "99999999999", "999999999999.99",
    # THE LEGAL-ADJACENT CHEQUE AMOUNTS (the audit's class — realistic cheque values)
    "1234.56", "175.25", "250.00", "40.40", "500.00", "750.50", "1500.00", "5000.25", "10000.75", "12345.67",
    "876543.21", "250000.75", "999999.99", "1000000.00", "2500000.50", "10777.77",
    # mixed scales + fractions
    "1000.01", "1001.10", "2000.50", "15000.50", "100000.05", "1000000.01", "2000000.02", "999999999.99",
    "1234567890.12",
]

MULTI_CURRENCY_BANDS: list[tuple[str, str]] = [
    ("AED", "1234.56"), ("AED", "2.02"),
    ("QAR", "1000.02"), ("QAR", "0.03"),
    ("KWD", "1234.567"), ("KWD", "1.002"), ("KWD", "0.011"), ("KWD", "0.012"),
    ("BHD", "2.5"), ("BHD", "1.002"),
    ("OMR", "1234.565"), ("OMR", "2.002"), ("OMR", "0.001"), ("OMR", "0.002"),
    ("EGP", "100.25"), ("EGP", "3.5"),
    ("JOD", "2.5"), ("JOD", "1.25"),
    ("YER", "0.5"), ("YER", "999.99"),
]

PURE_NUMBER_BAND = [
    "0", "1", "2", "3", "10", "11", "12", "21", "99", "100", "101", "102", "200", "201", "999",
    "1000", "1001", "1002", "1234", "2000", "2001", "10000", "11000", "15000", "20000", "100000",
    "101000", "200000", "1000000", "2000000", "10000000", "1000000000", "2000000000", "999999999999",
]


def build_money_fixtures() -> list[dict]:
    rows: list[dict] = []
    seen: set[tuple[str, str]] = set()
    for amount in [*SAR_MINOR_SWEEP, *MAGNITUDE_BANDS_SAR]:
        if ("SAR", amount) in seen:
            continue
        seen.add(("SAR", amount))
        rows.append(tafqeet_money(amount, "SAR"))
    for code, amount in MULTI_CURRENCY_BANDS:
        if (code, amount) in seen:
            continue
        seen.add((code, amount))
        rows.append(tafqeet_money(amount, code))
    return rows


def build_number_fixtures() -> list[dict]:
    return [{"value": value, "words": number_words(value.lstrip("0") or "0")} for value in PURE_NUMBER_BAND]


# -- the emitters ---------------------------------------------------------------------

REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURES_TS = REPO_ROOT / "apps/api/src/modules/localization/__tests__/tafqeet-golden.fixtures.ts"
REVIEW_TABLE_MD = Path(__file__).resolve().parent / "w234-tafqeet-review-table.md"


def ts_string(value: str) -> str:
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"') + '"'


def emit_fixtures_ts() -> str:
    money_rows = build_money_fixtures()
    number_rows = build_number_fixtures()
    lines: list[str] = []
    lines.append("/**")
    lines.append(" * GENERATED FILE — PHASE-063 (W-234 — T-04, D-04): THE TAFQEET GOLDEN")
    lines.append(" * SET. Machine-generated by the INDEPENDENT Python implementation of the")
    lines.append(" * same disclosed Saudi business-standard cheque grammar")
    lines.append(" * (audit-evidence/phase063-plan/w234-tafqeet-golden.py — the W-233")
    lines.append(" * prayer-anchors precedent class), NEVER hand-typed. The golden suite")
    lines.append(" * (tafqeet-golden.spec.ts) machine-matches the TS service against every")
    lines.append(" * row on every run; regenerate + re-verify via:")
    lines.append(" *   python3 audit-evidence/phase063-plan/w234-tafqeet-golden.py --emit-ts")
    lines.append(" *   python3 audit-evidence/phase063-plan/w234-tafqeet-golden.py --check")
    lines.append(" * DO NOT HAND-EDIT — the --check drift gate would catch any silent edit.")
    lines.append(" */")
    lines.append("")
    lines.append("/** One golden money row — the number → the exact Arabic narration.")
    lines.append(" * `canonical` is the currency's full minor-grid form (1234.56 SAR ·")
    lines.append(" * 1234.567 KWD). */")
    lines.append("export interface TafqeetGoldenMoneyFixture {")
    lines.append("  readonly amount: string;")
    lines.append("  readonly currency: string;")
    lines.append("  readonly canonical: string;")
    lines.append("  readonly words: string;")
    lines.append("  readonly chequeWords: string;")
    lines.append("}")
    lines.append("")
    lines.append("export const TAFQEET_GOLDEN_MONEY_FIXTURES: readonly TafqeetGoldenMoneyFixture[] = [")
    for row in money_rows:
        lines.append(
            "  { amount: "
            + ts_string(row["amount"])
            + ", currency: "
            + ts_string(row["currency"])
            + ", canonical: "
            + ts_string(row["canonical"])
            + ", words: "
            + ts_string(row["words"])
            + ", chequeWords: "
            + ts_string(row["chequeWords"])
            + " },"
        )
    lines.append("];")
    lines.append("")
    lines.append("/** One golden pure-number row — the integer → the bare narration")
    lines.append(" * (no currency noun; the duals/tanween kept). */")
    lines.append("export interface TafqeetGoldenNumberFixture {")
    lines.append("  readonly value: string;")
    lines.append("  readonly words: string;")
    lines.append("}")
    lines.append("")
    lines.append("export const TAFQEET_GOLDEN_NUMBER_FIXTURES: readonly TafqeetGoldenNumberFixture[] = [")
    for row in number_rows:
        lines.append("  { value: " + ts_string(row["value"]) + ", words: " + ts_string(row["words"]) + " },")
    lines.append("];")
    lines.append("")
    return "\n".join(lines)


def emit_review_table_md() -> str:
    money_rows = build_money_fixtures()
    number_rows = build_number_fixtures()
    lines: list[str] = []
    lines.append("# PHASE-063 W-234 — THE TAFQEET GOLDEN SET: THE NATIVE-REVIEW PACKET")
    lines.append("")
    lines.append("Machine-generated by `audit-evidence/phase063-plan/w234-tafqeet-golden.py`")
    lines.append("(the INDEPENDENT Python implementation of the same disclosed grammar).")
    lines.append(f"Money fixtures: {len(money_rows)} rows · pure-number fixtures: {len(number_rows)} rows.")
    lines.append("The sign-off protocol + the flagged ambiguous cases:")
    lines.append("`audit-evidence/phase063-plan/w234-tafqeet-signoff.md`.")
    lines.append("")
    lines.append("## The money band (number → the exact Arabic narration + the cheque form)")
    lines.append("")
    lines.append("| # | Amount | Currency | النتيجة (words) | صيغة الشيك (chequeWords) |")
    lines.append("|---|--------|----------|------------------|---------------------------|")
    for index, row in enumerate(money_rows, start=1):
        lines.append(
            f"| {index} | {row['amount']} {row['currency']} | {row['canonical']} | {row['words']} | {row['chequeWords']} |"
        )
    lines.append("")
    lines.append("## The pure-number band (integer → the bare narration)")
    lines.append("")
    lines.append("| # | Value | النتيجة |")
    lines.append("|---|-------|---------|")
    for index, row in enumerate(number_rows, start=1):
        lines.append(f"| {index} | {row['value']} | {row['words']} |")
    lines.append("")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--emit-ts", action="store_true", help="write the golden fixtures TS module")
    parser.add_argument("--check", action="store_true", help="diff the regenerated output vs the committed fixtures")
    arguments = parser.parse_args()

    if arguments.emit_ts:
        FIXTURES_TS.write_text(emit_fixtures_ts(), encoding="utf-8")
        print(f"wrote {FIXTURES_TS} ({len(build_money_fixtures())} money + {len(build_number_fixtures())} number rows)")
        return 0

    if arguments.check:
        regenerated = emit_fixtures_ts()
        committed = FIXTURES_TS.read_text(encoding="utf-8") if FIXTURES_TS.exists() else ""
        if regenerated == committed:
            print(f"MACHINE-MATCH GREEN: the committed fixtures are byte-identical to this script's output "
                  f"({len(build_money_fixtures())} money + {len(build_number_fixtures())} number rows, zero drift)")
            return 0
        print("MACHINE-MATCH RED: the committed fixtures DIFFER from this script's output — regenerate via --emit-ts")
        return 1

    REVIEW_TABLE_MD.write_text(emit_review_table_md(), encoding="utf-8")
    print(f"wrote {REVIEW_TABLE_MD} ({len(build_money_fixtures())} money + {len(build_number_fixtures())} number rows)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
