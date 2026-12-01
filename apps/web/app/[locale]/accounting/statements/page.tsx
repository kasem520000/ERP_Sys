/**
 * /{locale}/accounting/statements — THE FINANCIAL-STATEMENTS BOARD
 * (PHASE-053 W-63 — T-13 + the book picker, A-06/A-07/PP-05/R-02;
 * gated on the standing accounting.journal_entries.view key): the
 * segment report picker + the book picker over the segment P&L · the
 * indirect cash-flow · the one-click period compare (the W-55/W-58
 * routes' own web half).
 */
import { notFound, redirect } from "next/navigation";
import type { JSX } from "react";

import { ErrorState } from "../../../../components/client-ui";

import { AccountingStatementsBoard } from "../../../../components/accounting-statements-board";
import { AppShell } from "../../../../components/app-shell";
import { RetryButton } from "../../../../components/retry-button";
import { getDictionary, isLocale, type Locale } from "../../../../i18n/dictionaries";
import type {
  AccountingBookRow,
  SegmentPickerDefinition,
} from "../../../../lib/api-types";
import { localizedApiError } from "../../../../lib/messages";
import { fetchApi, requireSessionToken } from "../../../../lib/server-api";

export default async function StatementsBoardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<JSX.Element> {
  const { locale } = await params;
  if (!isLocale(locale)) {
    notFound();
  }
  const localeValue = locale as Locale;
  const d = getDictionary(localeValue);

  await requireSessionToken(localeValue);

  const [definitions, books] = await Promise.all([
    fetchApi<{ definitions: readonly SegmentPickerDefinition[] }>("accounting/statements/segments"),
    fetchApi<readonly AccountingBookRow[]>("accounting/statements/books"),
  ]);
  if ((!definitions.ok && definitions.status === 401) || (!books.ok && books.status === 401)) {
    redirect(`/${locale}/login`);
  }

  let content: JSX.Element;
  if (!definitions.ok) {
    const forbidden = definitions.status === 403 || definitions.error.code === "FORBIDDEN";
    content = (
      <ErrorState
        title={
          forbidden
            ? d.errorsForbidden
            : localizedApiError(d, definitions.error, definitions.retryAfterSeconds)
        }
        retry={forbidden ? undefined : <RetryButton label={d.retryLabel} />}
      />
    );
  } else {
    content = (
      <AccountingStatementsBoard
        locale={localeValue}
        initialDefinitions={definitions.data.definitions}
        definitionsError={null}
        initialBooks={books.ok ? books.data : null}
        booksError={books.ok ? null : books.error}
      />
    );
  }

  return (
    <AppShell
      locale={localeValue}
      pagePath="accounting/statements"
      title={d.accountingStatementsTitle}
    >
      {content}
    </AppShell>
  );
}
