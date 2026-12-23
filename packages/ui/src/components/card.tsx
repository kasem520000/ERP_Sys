"use client";

/**
 * Card family (UI-REDESIGN P2 — the DESIGN_TOKENS §5 elevation law made
 * concrete). A card = 1px hairline edge + shadow-e2 + radius-xl (12px);
 * elevation rises via shadow, never via border weight. Interactive cards
 * (real navigation targets only) lift to e3 + a faint teal edge on hover.
 * Dark mode: the hairline token becomes the light 1px edge that defines
 * raised surfaces when shadows vanish.
 */
import type { JSX, ReactNode } from "react";

import { cn } from "../utils/cn";

export interface CardProps {
  children: ReactNode;
  /** Lift to e3 + teal edge hint on hover — ONLY where the card navigates. */
  interactive?: boolean;
  /** Remove the outer padding (CardHeader/CardContent manage their own). */
  padded?: boolean;
  className?: string;
  "data-testid"?: string;
}

export function Card({ children, interactive = false, padded = true, className, ...rest }: CardProps): JSX.Element {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border border-hairline bg-surface-card shadow-e2",
        "transition-shadow duration-[var(--erp-duration-base)] ease-standard",
        interactive &&
          "cursor-pointer hover:border-primary-200 hover:shadow-e3 focus-visible:border-primary-400",
        padded && "p-4",
        className,
      )}
      {...(interactive ? { tabIndex: 0, role: "link" as const } : {})}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  /** Card title — text-base/600 (the typographic hierarchy law). */
  title: ReactNode;
  /** Optional secondary one-liner under the title. */
  description?: ReactNode;
  /** End-of-line tools (buttons, badges, kebab). */
  actions?: ReactNode;
  /** Icon before the title (registry name). */
  className?: string;
}

export function CardHeader({ title, description, actions, className }: CardHeaderProps): JSX.Element {
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b border-subtle pb-3", className)}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="truncate text-base font-semibold leading-[var(--erp-leading-heading)] text-gray-900">{title}</h3>
        {description !== undefined && <p className="text-xs text-gray-600">{description}</p>}
      </div>
      {actions !== undefined && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardContent({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return <div className={cn("flex min-w-0 flex-1 flex-col pt-3", className)}>{children}</div>;
}

/** Optional footer with the sunken surface — totals, meta, submit rows. */
export function CardFooter({ children, className }: { children: ReactNode; className?: string }): JSX.Element {
  return (
    <div className={cn("mt-3 flex items-center gap-2 rounded-lg bg-surface-sunken px-3 py-2", className)}>
      {children}
    </div>
  );
}
