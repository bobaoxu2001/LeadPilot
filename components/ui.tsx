"use client";

import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";
import { TrendingDown, TrendingUp, Minus, Inbox } from "lucide-react";
import {
  getChangePresentation,
  type ChangeDirection,
  type ChangeImpact,
} from "@/lib/metricChange";

export function Card({
  children,
  className = "",
  title,
  extra,
}: {
  children: ReactNode;
  className?: string;
  title?: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div className={`bg-white rounded-xl border border-gray-200 ${className}`}>
      {(title || extra) && (
        <div className="px-5 py-3.5 border-b border-gray-100 flex items-center justify-between">
          <div className="font-medium text-gray-900 text-sm">{title}</div>
          {extra}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  delta,
  changeDirection,
  changeImpact,
  hint,
}: {
  label: string;
  value: string;
  delta?: string;
  changeDirection?: ChangeDirection;
  changeImpact?: ChangeImpact;
  hint?: string;
}) {
  return (
    <div
      className="bg-white rounded-xl border border-gray-200 p-4"
      data-stat-label={label}
      title={hint}
    >
      <div className="text-xs text-gray-500">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="text-2xl font-semibold text-gray-900 tabular-nums">{value}</span>
        {delta && changeDirection && changeImpact && (
          <ChangeIndicator
            label={label}
            value={delta}
            direction={changeDirection}
            impact={changeImpact}
          />
        )}
      </div>
      {hint && <div className="mt-1 text-[11px] text-gray-400 truncate">{hint}</div>}
    </div>
  );
}

const CHANGE_ICONS = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
} as const;

export function ChangeIndicator({
  direction,
  impact,
  value,
  label,
  className = "",
}: {
  direction: ChangeDirection;
  impact: ChangeImpact;
  value?: string;
  label?: string;
  className?: string;
}) {
  const presentation = getChangePresentation(direction, impact);
  const Icon = CHANGE_ICONS[presentation.icon];
  const accessibleLabel = `${label ? `${label}：` : ""}${value ? `${value}，` : ""}${presentation.directionLabel}，${presentation.impactLabel}`;

  return (
    <span
      aria-label={accessibleLabel}
      className={`inline-flex items-center gap-0.5 text-xs font-medium ${presentation.colorClass} ${className}`}
      data-testid="change-indicator"
      data-direction={direction}
      data-impact={impact}
      data-icon={presentation.icon}
      title={`${presentation.directionLabel} · ${presentation.impactLabel}`}
    >
      <Icon aria-hidden="true" className="w-3 h-3" />
      {value}
    </span>
  );
}

const BADGE_TONES = {
  gray: "bg-gray-100 text-gray-600",
  blue: "bg-blue-50 text-blue-600",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-600",
  purple: "bg-purple-50 text-purple-600",
} as const;

export function Badge({
  children,
  tone = "gray",
  className = "",
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: keyof typeof BADGE_TONES;
}) {
  return (
    <span
      {...props}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  disabled,
  className = "",
  type = "button",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "size"> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}) {
  const variants = {
    primary: "bg-blue-500 hover:bg-blue-600 text-white disabled:bg-blue-300",
    secondary:
      "bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 disabled:text-gray-300",
    ghost: "hover:bg-gray-100 text-gray-600 disabled:text-gray-300",
    danger: "bg-white hover:bg-red-50 text-red-600 border border-red-200 disabled:text-red-200",
  };
  const sizes = { sm: "px-2.5 py-1.5 text-xs", md: "px-4 py-2 text-sm" };
  return (
    <button
      {...props}
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function EmptyState({ text, sub }: { text: string; sub?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <Inbox className="w-10 h-10 text-gray-300" />
      <div className="mt-3 text-sm text-gray-500">{text}</div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  );
}

export function MockDataNote({ text }: { text?: string }) {
  return (
    <p className="text-[11px] text-gray-400 mt-2">
      {text ?? "以上均为模拟数据，用于演示产品能力，不代表任何真实平台或商家的实际效果。"}
    </p>
  );
}
