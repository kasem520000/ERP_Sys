"use client";

/**
 * Card family (UI-REDESIGN Phase 2 — COMPONENT_CATALOG row): the standard
 * elevated surface. The binding contract: 1px subtle border + shadow e2 +
 * radius xl (12px). Header = title (600) + optional secondary description +
 * optional end-of-line actions; footer = optional sunken strip.
 *
 * `interactive` is for cards that navigate (a REAL action, never decorative):
 * hover lifts the shadow to e3 + shifts the border toward the brand — the
 * only sanctioned hover-elevation pattern (DESIGN_SYSTEM Visual Language 2.0).
 */
import type { JSX, ReactNode } from "react";

import { cn } from "../utils/cn";

export interface CardProps {
  children: ReactNode;
  /** Real navigation/action cards ONLY — decorative cards never lift. */
  interactive?: boolean;
  className?: string;
  /** Stable play-function target (visual-harness conventions). */
  "data-testid"?: string;
}

export function Card({ children, interactive = false, className, ...rest }: CardProps): JSX.Element {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border border-subtle bg-surface-card shadow-e2",
        interactive &&
          "transition-[box-shadow,border-color,transform] duration-150 ease-standard hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-e3 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  /** Card title — text-base/600 (the typographic ladder's card step). */
  title: ReactNode;
  /** Secondary one-liner under the title (xs, secondary color). */
  description?: ReactNode;
  /** End-of-line tools (buttons, badges, kebab) — collapses on narrow widths. */
  actions?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, actions, className }: CardHeaderProps): JSX.Element {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 border-b border-subtle px-4 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="text-base font-semibold text-gray-900">{title}</h3>
        {description !== undefined && <p className="text-xs text-gray-600">{description}</p>}
      </div>
      {actions !== undefined && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardContent({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return <div className={cn("flex flex-1 flex-col gap-3 p-4", className)}>{children}</div>;
}

export function CardFooter({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return (
    <div className={cn("rounded-b-xl border-t border-subtle bg-surface-sunken px-4 py-3", className)}>
      {children}
    </div>
  );
}
