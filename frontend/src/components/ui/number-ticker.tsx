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

/** Easing quártico suave: acelera no início e desacelera com elegância no final */
function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

export function NumberTicker({
  value,
  duration = 500,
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
      return;
    }

    const startValue = isFirstRender.current ? 0 : (Number.isFinite(prevValueRef.current) ? prevValueRef.current : 0);
    isFirstRender.current = false;
    const targetValue = safeTarget;
    const diff = targetValue - startValue;

    if (diff === 0) {
      el.textContent = formatNumber(targetValue);
      return;
    }

    let startTime: number | null = null;
    let animationFrameId: number;

    const step = (currentTime: number) => {
      if (startTime === null) startTime = currentTime;
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = easeOutQuart(progress);
      const currentVal = startValue + diff * eased;

      if (el) {
        el.textContent = formatNumber(currentVal);
      }

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        if (el) el.textContent = formatNumber(targetValue);
        prevValueRef.current = targetValue;
      }
    };

    let timerId: NodeJS.Timeout | null = null;
    if (delay > 0) {
      timerId = setTimeout(() => {
        animationFrameId = requestAnimationFrame(step);
      }, delay);
    } else {
      animationFrameId = requestAnimationFrame(step);
    }

    return () => {
      if (timerId) clearTimeout(timerId);
      cancelAnimationFrame(animationFrameId);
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
