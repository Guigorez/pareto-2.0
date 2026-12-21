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
      <div className={styles.closingReceipt} aria-live="polite">
        <div className={styles.receiptTitle}>
          <ReceiptText size={17} aria-hidden="true" />
          <span>Fechamento</span>
          <span style={{ marginLeft: "auto", textAlign: "right" }}>
            {containerLabel}
          </span>
        </div>

        <div className={styles.receiptLine}>
          <span>Previsão atual</span>
          <b>{formatBrl(forecastBrl)}</b>
        </div>
        <div className={styles.receiptLine}>
          <span>Custos informados</span>
          <b>{hasActualCosts ? formatBrl(actualBrl) : "—"}</b>
        </div>
        <div
          className={differenceClassName}
          data-tone={hasActualCosts ? (isSaving ? "credit" : "debit") : undefined}
        >
          <span>Diferença</span>
          <b>{differenceText}</b>
        </div>

        <div className={styles.receiptResult}>
          <small>Média por unidade</small>
          <strong>{averagePerUnit}</strong>
          <span>{unitsLabel}</span>
        </div>

        <div className={styles.portBarcode} aria-hidden="true" />
        <div className={styles.receiptFooterTag}>
          {footerLabel ?? "FECHAMENTO REAL"}
        </div>
      </div>
    </div>
  );
}
