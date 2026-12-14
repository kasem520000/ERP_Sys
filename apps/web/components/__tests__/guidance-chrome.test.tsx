/**
 * PHASE-062 (W-221 — T-13; FD-34/FD-35) THE GUIDANCE CHROME's
 * component tests: the problem-report form and the slow-query
 * affordance —
 *
 * - THE REPORT FORM attaches the screen + context (the route chip
 *   renders; the post carries the description);
 * - THE MIN-LENGTH FLOOR: the submit stays disabled under 5 chars;
 * - THE SUBMITTED fold renders the honest one-liner;
 * - THE SLOW-QUERY EVENT: an over-budget read dispatches the toast
 *   (the listener + the bffFetch observer's own law).
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { ProblemReportButton } from "../problem-report-button";
import { SlowQueryNotice } from "../slow-query-notice";
import { bffFetch, SLOW_QUERY_EVENT } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
  SLOW_QUERY_EVENT: "erp:slow-query",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) => ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-221 the report-a-problem form (FD-34)", () => {
  it("opens with the attached-screen chip and posts the description with the context", async () => {
    bffFetchMock.mockResolvedValueOnce(OK({ id: "r1" }));
    render(<ProblemReportButton locale="en" />);
    await act(async () => {
      fireEvent.click(screen.getByText("Report a problem"));
    });
    // The dialog opened: the description text renders (unique to the
    // dialog surface — the button alone never carries it).
    expect(
      screen.getByText("Describe what happened — we attach the screen and context automatically."),
    ).toBeDefined();
    // The attached screen chip renders verbatim (no silent telemetry) —
    // the label + the current route text (jsdom's "/" pathname).
    expect(screen.getByText(/Attached screen/)).toBeDefined();

    const textarea = screen.getByLabelText(/Description/);
    await act(async () => {
      fireEvent.change(textarea, { target: { value: "The post button stays disabled after approving." } });
    });
    const submit = screen.getByText("Send the report");
    await act(async () => {
      fireEvent.click(submit);
    });
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "ux/problem-reports",
        expect.objectContaining({ method: "POST" }),
      );
    });
    const body = bffFetchMock.mock.calls[0]?.[1]?.body as Record<string, unknown>;
    expect(body.description).toBe("The post button stays disabled after approving.");
    expect(body.context).toMatchObject({ locale: "en" });
    expect(typeof body.screenRoute).toBe("string");
  });

  it("the min-length floor keeps the submit disabled under 5 chars", async () => {
    render(<ProblemReportButton locale="en" />);
    await act(async () => {
      fireEvent.click(screen.getByText("Report a problem"));
    });
    const textarea = screen.getByLabelText(/Description/);
    await act(async () => {
      fireEvent.change(textarea, { target: { value: "no" } });
    });
    expect((screen.getByText("Send the report") as HTMLButtonElement).disabled).toBe(true);
  });

  it("the submitted fold renders the honest one-liner", async () => {
    bffFetchMock.mockResolvedValueOnce(OK({ id: "r1" }));
    render(<ProblemReportButton locale="en" />);
    await act(async () => {
      fireEvent.click(screen.getByText("Report a problem"));
    });
    const textarea = screen.getByLabelText(/Description/);
    await act(async () => {
      fireEvent.change(textarea, { target: { value: "A long enough description to submit." } });
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Send the report"));
    });
    await waitFor(() => {
      expect(
        screen.getByText("Your report was received — thank you. Follow up through the support register."),
      ).toBeDefined();
    });
  });
});

describe("PHASE-062 W-221 the slow-query affordance (FD-35)", () => {
  it("an over-budget read surfaces the warning toast (the event law)", async () => {
    render(
      <ToastProvider testMode={true}>
        <SlowQueryNotice locale="en" />
      </ToastProvider>,
    );
    await act(async () => {
      window.dispatchEvent(
        new CustomEvent(SLOW_QUERY_EVENT, {
          detail: { path: "reporting/report-runs?limit=20", elapsed: 2100, status: 200 },
        }),
      );
    });
    await waitFor(() => {
      // The sr-only live region AND the toast both carry the title —
      // the affordance is announced twice by design (the a11y floor).
      expect(screen.getAllByText("This load took longer than usual").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText(/reporting\/report-runs/)).toBeDefined();
  });

  it("a silent surface with no events renders nothing audible", () => {
    const { container } = render(
      <ToastProvider testMode={true}>
        <SlowQueryNotice locale="en" />
      </ToastProvider>,
    );
    expect(screen.queryByText("This load took longer than usual")).toBeNull();
    expect(container.textContent).toBe("");
  });
});
