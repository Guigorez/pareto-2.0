import type { JSX } from "react";
import { ReceiptText } from "lucide-react";

import { formatBrl, formatCbm } from "./import-metrics";
import styles from "./planning-tabs.module.css";

export interface ClosingReceiptCardProps {
  containerLabel: string;
  forecastBrl: number;
  actualBrl: number;
  hasActualCosts: boolean;
  totalUnits: number;
  totalCbm: number;
  footerLabel?: string;
}

const RECEIPT_STYLES = `
  @media (prefers-reduced-motion: no-preference) {
    .closing-receipt-enter {
      animation: closing-receipt-enter 520ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .closing-receipt-line-in {
      animation: closing-receipt-line-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
  }
  @keyframes closing-receipt-enter {
    from {
      opacity: 0;
      transform: translateY(14px) scale(0.985) rotate(-1.8deg);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1) rotate(-0.7deg);
    }
  }
  @keyframes closing-receipt-line-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;

export function ClosingReceiptCard({
  containerLabel,
  forecastBrl,
  actualBrl,
  hasActualCosts,
  totalUnits,
  totalCbm,
  footerLabel,
}: ClosingReceiptCardProps): JSX.Element {
  const diff = actualBrl - forecastBrl;
  const isSaving = diff <= 0;
  const toneClass = isSaving ? styles.credit : styles.debit;
  const differenceClassName = toneClass
    ? `${styles.receiptLine} ${toneClass}`
    : styles.receiptLine;
  const differenceText = hasActualCosts
    ? `${diff >= 0 ? "+" : "-"}${formatBrl(Math.abs(diff))}`
    : "—";
  const averagePerUnit =
    hasActualCosts && totalUnits > 0
      ? formatBrl(actualBrl / totalUnits)
      : "—";
  const unitsLabel = `${totalUnits.toLocaleString("pt-BR")} unidades · ${formatCbm(totalCbm)}`;

  return (
    <div className={styles.receiptBackdrop}>
      <style>{RECEIPT_STYLES}</style>
      <div
        className={`${styles.closingReceipt} closing-receipt-enter`}
        aria-live="polite"
      >
        <div
          className={`${styles.receiptTitle} closing-receipt-line-in`}
          style={{ animationDelay: "40ms" }}
        >
          <ReceiptText size={17} aria-hidden="true" />
          <span>Fechamento</span>
          <span style={{ marginLeft: "auto", textAlign: "right" }}>
            {containerLabel}
          </span>
        </div>

        <div
          className={`${styles.receiptLine} closing-receipt-line-in`}
          style={{ animationDelay: "90ms" }}
        >
          <span>Previsão atual</span>
          <b>{formatBrl(forecastBrl)}</b>
        </div>
        <div
          className={`${styles.receiptLine} closing-receipt-line-in`}
          style={{ animationDelay: "140ms" }}
        >
          <span>Custos informados</span>
          <b>{hasActualCosts ? formatBrl(actualBrl) : "—"}</b>
        </div>
        <div
          className={`${differenceClassName} closing-receipt-line-in`}
          style={{ animationDelay: "190ms" }}
          data-tone={hasActualCosts ? (isSaving ? "credit" : "debit") : undefined}
        >
          <span>Diferença</span>
          <b>{differenceText}</b>
        </div>

        <div
          className={`${styles.receiptResult} closing-receipt-line-in`}
          style={{ animationDelay: "250ms" }}
        >
          <small>Média por unidade</small>
          <strong>{averagePerUnit}</strong>
          <span>{unitsLabel}</span>
        </div>

        <div
          className={`${styles.portBarcode} closing-receipt-line-in`}
          style={{ animationDelay: "320ms" }}
          aria-hidden="true"
        />
        <div
          className={`${styles.receiptFooterTag} closing-receipt-line-in`}
          style={{ animationDelay: "360ms" }}
        >
          {footerLabel ?? "FECHAMENTO REAL"}
        </div>
      </div>
    </div>
  );
}
