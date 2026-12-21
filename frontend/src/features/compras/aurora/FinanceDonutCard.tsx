"use client";

import type { JSX } from "react";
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
  const dashOffset = CIRCUMFERENCE * (1 - paidPct / 100);
  const percentLabel = formatPercentPtBr(paidPct);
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
          <strong>{percentLabel}</strong>
          <span>pago</span>
        </div>
      </div>

      <div className={styles.financeSummary}>
        <div className={styles.financeLine}>
          <span>Pago</span>
          <span>{formatBrl(paidBrl)}</span>
        </div>
        <div className={styles.financeLine}>
          <span>Demais parcelas</span>
          <span>{formatBrl(remainingBrl)}</span>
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
          <b>{formatBrl(totalBrl)}</b>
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
