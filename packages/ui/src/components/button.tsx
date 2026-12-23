"use client";

/**
 * Button / IconButton (COMPONENT_CATALOG §1 rows). One `primary` per view
 * region; destructive = danger + confirm dialog (ACCESSIBILITY §6: Enter
 * never maps to destructive). `loading` keeps width stable + aria-busy.
 *
 * UI-REDESIGN Phase 2 — the full hierarchy: five variants (primary /
 * secondary / ghost / danger / link), three sizes (sm 28 · md density ·
 * lg 48 marketing-only), e1 elevation on filled variants, pressed scale
 * (0.98, ≤150ms), and the primary hover token (a DARKER teal in BOTH
 * modes — the dark scope's text-serving re-binds never leak into buttons).
 */
import type { JSX, MouseEvent, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

import { cn } from "../utils/cn";
import { Icon, type IconName } from "../utils/icons";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "link";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-primary-600 text-white shadow-e1 hover:bg-primary-hover active:bg-primary-hover",
  secondary:
    "bg-surface-card text-gray-800 border border-default shadow-e1 hover:border-strong hover:bg-surface-sunken active:bg-surface-sunken",
  ghost: "bg-transparent text-gray-700 hover:bg-surface-sunken hover:text-gray-900 active:bg-surface-sunken",
  danger: "bg-danger-700 text-white shadow-e1 hover:bg-danger-text active:bg-danger-text",
  link: "bg-transparent text-primary-700 underline-offset-4 hover:underline active:underline",
};

const SIZES = {
  sm: "h-7 gap-1 px-2.5 text-xs",
  md: "h-[var(--erp-density-control-height)] gap-2 px-3.5 text-sm",
  lg: "h-12 gap-2 px-6 text-base",
} as const;

export interface ButtonProps {
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  disabled?: boolean;
  iconStart?: IconName;
  iconEnd?: IconName;
  /** Full container width — opt-in ONLY (default sizes to content). */
  block?: boolean;
  type?: "button" | "submit" | "reset";
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  "aria-label"?: string;
  name?: string;
  value?: string;
  form?: string;
  /** Stable play-function target (visual-harness conventions). */
  "data-testid"?: string;
}

export function Button({
  children,
  variant = "secondary",
  size = "md",
  loading = false,
  disabled = false,
  iconStart,
  iconEnd,
  block = false,
  type = "button",
  onClick,
  className,
  ...rest
}: ButtonProps): JSX.Element {
  const iconSize = size === "lg" ? 20 : 16;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex select-none items-center justify-center rounded-md font-medium whitespace-nowrap outline-none",
        "transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-standard",
        "active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
        "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none",
        block && "w-full",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <LoaderCircle width={iconSize} height={iconSize} strokeWidth={1.5} aria-hidden="true" className="animate-spin" />
      ) : (
        iconStart !== undefined && <Icon name={iconStart} size={iconSize} />
      )}
      {children}
      {!loading && iconEnd !== undefined && <Icon name={iconEnd} size={iconSize} />}
    </button>
  );
}

/** IconButton — `label` is REQUIRED (aria-label + tooltip); ≥44px on touch. */
export function IconButton({
  icon,
  label,
  variant = "ghost",
  size = "md",
  disabled = false,
  onClick,
  className,
  type = "button",
}: {
  icon: IconName;
  label: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  type?: "button" | "submit";
}): JSX.Element {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center rounded-md outline-none transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-standard",
        "active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
        "disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none",
        VARIANTS[variant],
        size === "sm" ? "h-7 w-7" : "h-[var(--erp-density-control-height)] min-w-[var(--erp-density-touch-target)] w-[var(--erp-density-touch-target)]",
        className,
      )}
    >
      <Icon name={icon} size={size === "sm" ? 16 : 20} />
    </button>
  );
}
