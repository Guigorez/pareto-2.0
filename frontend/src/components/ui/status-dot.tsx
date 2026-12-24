"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type StatusDotVariant =
  | "online"
  | "syncing"
  | "warning"
  | "critical"
  | "ai"
  | "neutral";

export interface StatusDotProps {
  variant?: StatusDotVariant;
  ping?: boolean;
  pulse?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  label?: React.ReactNode;
}

const COLOR_MAP: Record<StatusDotVariant, { dot: string; ping: string }> = {
  online: {
    dot: "bg-emerald-500",
    ping: "bg-emerald-400",
  },
  syncing: {
    dot: "bg-indigo-500",
    ping: "bg-indigo-400",
  },
  warning: {
    dot: "bg-amber-500",
    ping: "bg-amber-400",
  },
  critical: {
    dot: "bg-rose-500",
    ping: "bg-rose-400",
  },
  ai: {
    dot: "bg-indigo-500",
    ping: "bg-indigo-400",
  },
  neutral: {
    dot: "bg-zinc-400 dark:bg-zinc-600",
    ping: "bg-zinc-400",
  },
};

const SIZE_MAP = {
  sm: "size-1.5",
  md: "size-2",
  lg: "size-2.5",
};

export function StatusDot({
  variant = "online",
  ping = false,
  pulse = false,
  size = "md",
  className,
  label,
}: StatusDotProps) {
  const colors = COLOR_MAP[variant] || COLOR_MAP.online;
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;

  const dot = (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        sizeClass,
        className
      )}
    >
      {ping && (
        <span
          className={cn(
            "absolute inline-flex h-full w-full rounded-full opacity-70 motion-safe:animate-sonar motion-reduce:hidden pointer-events-none",
            colors.ping
          )}
        />
      )}
      <span
        className={cn(
          "relative inline-flex rounded-full shadow-[0_0_0_1px_rgba(255,255,255,0.18)_inset] transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
          sizeClass,
          colors.dot,
          pulse && "motion-safe:animate-pulse-soft motion-reduce:animate-none"
        )}
      />
    </span>
  );

  if (!label) return dot;

  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      {dot}
      <span className="transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
        {label}
      </span>
    </span>
  );
}
