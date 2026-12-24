"use client";

import { useEffect, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";

export interface NumberTickerProps {
  value: number;
  duration?: number;
  delay?: number;
  className?: string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  format?: (val: number) => string;
}

const DEFAULT_ANIMATION_MS = 520;

/** Easing cúbico orgânico do GoalDial: acelera no início e desacelera com suavidade no final */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function NumberTicker({
  value,
  duration = DEFAULT_ANIMATION_MS,
  delay = 0,
  className,
  decimals = 0,
  prefix = "",
  suffix = "",
  format,
}: NumberTickerProps) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevValueRef = useRef<number>(0);
  const isFirstRender = useRef<boolean>(true);

  const formatNumber = useCallback(
    (val: number): string => {
      if (format) return format(val);
      const safeVal = typeof val === 'number' && Number.isFinite(val) ? val : 0;
      return `${prefix}${safeVal.toLocaleString("pt-BR", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}${suffix}`;
    },
    [format, prefix, decimals, suffix]
  );

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    const safeTarget = typeof value === 'number' && Number.isFinite(value) ? value : 0;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = formatNumber(safeTarget);
      prevValueRef.current = safeTarget;
      isFirstRender.current = false;
      return;
    }

    const startValue = isFirstRender.current
      ? 0
      : (Number.isFinite(prevValueRef.current) ? prevValueRef.current : 0);
    isFirstRender.current = false;

    if (startValue === safeTarget || duration <= 0) {
      el.textContent = formatNumber(safeTarget);
      prevValueRef.current = safeTarget;
      return;
    }

    let timerId: ReturnType<typeof setTimeout> | null = null;
    let animationFrameId: number | null = null;

    const begin = () => {
      const start = performance.now();

      const step = (now: number) => {
        const elapsed = Math.min(1, Math.max(0, (now - start) / duration));

        if (elapsed >= 1) {
          el.textContent = formatNumber(safeTarget);
          prevValueRef.current = safeTarget;
          animationFrameId = null;
          return;
        }

        const eased = easeOutCubic(elapsed);
        const currentVal = startValue + (safeTarget - startValue) * eased;
        prevValueRef.current = currentVal;
        el.textContent = formatNumber(currentVal);
        animationFrameId = requestAnimationFrame(step);
      };

      animationFrameId = requestAnimationFrame(step);
    };

    if (delay > 0) {
      timerId = setTimeout(begin, delay);
    } else {
      begin();
    }

    return () => {
      if (timerId) clearTimeout(timerId);
      if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
    };
  }, [value, duration, delay, formatNumber]);

  return (
    <span
      ref={spanRef}
      data-slot="number-ticker"
      className={cn("tabular-nums inline-block font-mono", className)}
    >
      {formatNumber(value)}
    </span>
  );
}
