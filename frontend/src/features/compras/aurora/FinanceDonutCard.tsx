"use client";

import { useEffect, useRef, useState, type JSX } from "react";
import { useTheme } from "next-themes";

import { formatBrl } from "./import-metrics";
import styles from "./planning-tabs.module.css";

export interface FinanceDonutCardProps {
  paidBrl: number;
  remainingBrl: number;
  totalBrl: number;
  onCompareClosing?: () => void;
}

const RADIUS = 62;
const STROKE_WIDTH = 15;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const VALUE_ANIMATION_MS = 520;

const PERCENT_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatPercentPtBr(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return `${PERCENT_FORMATTER.format(safe)}%`;
  } catch {
    return `${safe.toFixed(1).replace(".", ",")}%`;
  }
}

function useReducedMotionPreference(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mediaQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    const update = () => setReduced(mediaQuery.matches);
    update();
    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", update);
      return () => mediaQuery.removeEventListener("change", update);
    }
    return undefined;
  }, []);

  return reduced;
}

/**
 * Interpola números em cubic ease-out (520 ms), no mesmo ritmo do GoalDial.
 * Mudanças durante uma animação partem do valor intermediário atual.
 */
function useAnimatedNumber(
  value: number,
  duration = VALUE_ANIMATION_MS,
): number {
  const reduced = useReducedMotionPreference();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(safeTarget);
  const displayRef = useRef(safeTarget);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const target = Number.isFinite(value) ? value : 0;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    const from = displayRef.current;
    if (reduced || from === target) {
      displayRef.current = target;
      return;
    }

    const start = performance.now();
    const step = (now: number) => {
      const elapsed = Math.min(1, (now - start) / duration);
      if (elapsed >= 1) {
        displayRef.current = target;
        setDisplay(target);
        frameRef.current = null;
        return;
      }
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const next = from + (target - from) * eased;
      displayRef.current = next;
      setDisplay(next);
      frameRef.current = requestAnimationFrame(step);
    };

    frameRef.current = requestAnimationFrame(step);

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [value, duration, reduced]);

  if (reduced) return safeTarget;
  return display;
}

export function FinanceDonutCard({
  paidBrl,
  remainingBrl,
  totalBrl,
  onCompareClosing,
}: FinanceDonutCardProps): JSX.Element {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const paidPct =
    totalBrl > 0 ? Math.max(0, Math.min(100, (paidBrl / totalBrl) * 100)) : 0;
  const percentLabel = formatPercentPtBr(paidPct);

  const animatedPaidPct = useAnimatedNumber(paidPct);
  const animatedPaidBrl = useAnimatedNumber(paidBrl);
  const animatedRemainingBrl = useAnimatedNumber(remainingBrl);
  const animatedTotalBrl = useAnimatedNumber(totalBrl);
  const animatedPercentLabel = formatPercentPtBr(animatedPaidPct);

  const safeAnimatedPct = Math.max(0, Math.min(100, animatedPaidPct));
  const dashOffset = CIRCUMFERENCE * (1 - safeAnimatedPct / 100);
  const trackColor = isDark ? "#302c40" : "#efedf5";

  return (
    <section className={styles.donutSection}>
      <h3 className={styles.sectionHeading}>Situação das parcelas</h3>

      <div className={styles.donutWrap}>
        <svg
          viewBox="0 0 160 160"
          width="160"
          height="160"
          role="img"
          aria-label={`${percentLabel} pago`}
        >
          <circle
            cx="80"
            cy="80"
            r={RADIUS}
            fill="none"
            stroke={trackColor}
            strokeWidth={STROKE_WIDTH}
          />
          <circle
            cx="80"
            cy="80"
            r={RADIUS}
            fill="none"
            stroke="#1b8f74"
            strokeWidth={STROKE_WIDTH}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 80 80)"
          />
        </svg>

        <div className={styles.donutCenter}>
          <strong>{animatedPercentLabel}</strong>
          <span>pago</span>
        </div>
      </div>

      <div className={styles.financeSummary}>
        <div className={styles.financeLine}>
          <span>Pago</span>
          <span>{formatBrl(animatedPaidBrl)}</span>
        </div>
        <div className={styles.financeLine}>
          <span>Demais parcelas</span>
          <span>{formatBrl(animatedRemainingBrl)}</span>
        </div>
        <div
          aria-hidden="true"
          style={{
            height: 1,
            margin: "10px 0",
            background: "var(--aurora-line, #eae8ee)",
          }}
        />
        <div
          className={`${styles.financeLine} ${styles.financeLineTotal}`}
        >
          <span>Total em reais</span>
          <b>{formatBrl(animatedTotalBrl)}</b>
        </div>
        <button
          type="button"
          className={styles.inlineLink}
          onClick={() => onCompareClosing?.()}
        >
          Comparar com o fechamento ↗
        </button>
      </div>
    </section>
  );
}
