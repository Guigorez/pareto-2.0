"use client";

import { Fragment, useState, type CSSProperties, type JSX, type ReactNode } from "react";
import {
  ArrowUpRight,
  Boxes,
  ChevronRight,
  Package,
  ReceiptText,
  SlidersHorizontal,
} from "lucide-react";

import { buildOperationInstallments } from "@/components/modules/purchases/operation-presentation";
import type { PurchaseOperation } from "./import-metrics";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";

import styles from "./importacoes-aurora.module.css";
import { ImportPortShipSvg } from "./ImportPortShipSvg";
import { ImportContainerLoadDialog } from "./ImportContainerLoadSvg";
import {
  computeTransitDays,
  formatBrl,
  formatCbm,
  formatShortPtDate,
  formatUsd,
  getOperationItemsFlat,
  type ImportSkuSegment,
} from "./import-metrics";

export interface ImportPlanningOverviewProps {
  operation: PurchaseOperation;
  segments: ImportSkuSegment[];
  totalQty: number;
  totalCbm: number;
  totalBrl: number;
  totalUsd: number;
  onOpenPremissas: () => void;
  onOpenPrecoDefinitivo: () => void;
  onOpenFinanceiro: () => void;
  onOpenFactory: () => void;
  onOpenProduct: (sku: string) => void;
  onOpenVolumeView: () => void;
  onViewVoyage?: () => void;
  extraSections?: ReactNode;
}

type OperationExtras = PurchaseOperation & {
  date_embarque?: string | null;
  date_embarcado?: string | null;
  date_estufagem?: string | null;
  date_planejamento?: string | null;
  date_planning?: string | null;
  date_negociacao?: string | null;
  date_entregue?: string | null;
  date_aduana?: string | null;
  manufacturer?: string | null;
  factory?: string | null;
  factory_name?: string | null;
  supplier?: string | null;
  origin_port?: string | null;
  departure_port?: string | null;
  destination_port?: string | null;
};

interface OverviewPayment {
  key: string;
  name: string;
  amountBrl: number;
  percent: number;
  color: string;
  weight: number;
}

const DEFAULT_PAYMENT_COLORS = [
  "#7753d9",
  "#f1a75d",
  "#56b6ae",
  "#e88390",
] as const;

function cx(
  ...values: Array<string | false | null | undefined>
): string {
  return values.filter(Boolean).join(" ");
}

function trimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const normalized = value
      .replace(/[^\d,.-]/g, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", ".");
    if (!normalized) return null;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const UNITS_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const PERCENT_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatUnits(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return UNITS_FORMATTER.format(safe);
  } catch {
    return String(Math.round(safe));
  }
}

function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return `${PERCENT_FORMATTER.format(safe)}%`;
  } catch {
    return `${safe.toFixed(1)}%`;
  }
}

const PLANNING_STYLES = `
  .import-plan-stack-seg,
  .import-plan-share-fill {
    transform-origin: left center;
  }
  @media (prefers-reduced-motion: no-preference) {
    .import-plan-hero > * {
      animation: import-plan-rise 480ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    .import-plan-hero > :nth-child(2) {
      animation-delay: 70ms;
    }
    button.import-plan-line {
      transition:
        color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
      animation: import-plan-rise 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    button.import-plan-line:hover {
      transform: translateX(2px);
    }
    button.import-plan-line:active {
      transform: translateX(1px) scale(0.995);
    }
    button.import-plan-line .import-plan-chevron {
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-plan-line:hover .import-plan-chevron,
    button.import-plan-line:focus-visible .import-plan-chevron {
      transform: translateX(2px);
    }
    .import-plan-stack-seg {
      animation: import-plan-bar-grow 620ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    button.import-plan-btn {
      transition:
        background-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        border-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-plan-btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 8px 18px -14px rgba(33, 20, 68, 0.6);
    }
    button.import-plan-btn:active {
      transform: translateY(0) scale(0.98);
    }
    button.import-plan-btn svg {
      transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-plan-btn:hover svg {
      transform: scale(1.06);
    }
    .import-plan-head {
      animation: import-plan-rise 420ms cubic-bezier(0.22, 1, 0.36, 1) 40ms backwards;
    }
    button.import-plan-row {
      transition:
        background-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        border-radius 220ms cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
      animation: import-plan-rise 440ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    button.import-plan-row:hover {
      transform: translateY(-1px);
      box-shadow: 0 10px 24px -18px rgba(33, 20, 68, 0.55);
    }
    button.import-plan-row:active {
      transform: translateY(0) scale(0.996);
    }
    button.import-plan-row .import-plan-chevron {
      transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-plan-row:hover .import-plan-chevron,
    button.import-plan-row:focus-visible .import-plan-chevron {
      transform: translateX(2px);
    }
    .import-plan-share-fill {
      animation: import-plan-bar-grow 560ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
      transition:
        filter 240ms cubic-bezier(0.22, 1, 0.36, 1),
        width 360ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-plan-row:hover .import-plan-share-fill {
      filter: saturate(1.12) brightness(1.03);
    }
    .import-plan-empty {
      animation: import-plan-rise 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
  }
  @keyframes import-plan-rise {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @keyframes import-plan-bar-grow {
    from {
      opacity: 0.35;
      transform: scaleX(0);
    }
    to {
      opacity: 1;
      transform: scaleX(1);
    }
  }
`;

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function resolveOperationTitle(op: PurchaseOperation): string {
  const name = op.name?.trim();
  return name || `Operação #${op.id}`;
}

function resolveFactoryName(op: OperationExtras): string | null {
  const direct = trimmedString(op.factory_name) ?? trimmedString(op.factory);
  if (direct) return direct;

  const manufacturer = trimmedString(op.manufacturer);
  if (manufacturer) return manufacturer;

  for (const container of op.containers ?? []) {
    const supplier = trimmedString(container?.supplier);
    if (supplier) return supplier;
  }

  for (const item of getOperationItemsFlat(op)) {
    const supplier = trimmedString(item.supplier) ?? trimmedString(item.exporter);
    if (supplier) return supplier;
  }

  return trimmedString(op.supplier) ?? trimmedString(op.dispatch_company);
}

function resolveOriginPort(op: OperationExtras): string | null {
  return (
    trimmedString(op.origin_port) ??
    trimmedString(op.departure_port) ??
    null
  );
}

function resolveDestinationPort(op: OperationExtras): string | null {
  const raw =
    trimmedString(op.destination_port) ??
    trimmedString(op.dispatch_port) ??
    null;
  if (!raw) return null;
  return raw.replace(/\s*\([^)]*\)\s*$/, "").trim() || raw;
}

function resolveEtdDate(op: OperationExtras): string | null {
  return (
    op.date_embarque ??
    op.date_embarcado ??
    op.date_estufagem ??
    op.date_planejamento ??
    op.date_planning ??
    op.date_negociacao ??
    null
  );
}

function resolveEtaDate(op: OperationExtras): string | null {
  return op.date_entregue ?? op.date_aduana ?? null;
}

function readPaymentNumber(
  record: Record<string, unknown>,
  keys: ReadonlyArray<string>,
): number | null {
  for (const key of keys) {
    const value = finiteNumber(record[key]);
    if (value !== null) return value;
  }
  return null;
}

function readPaymentString(
  record: Record<string, unknown>,
  keys: ReadonlyArray<string>,
): string | null {
  for (const key of keys) {
    const value = trimmedString(record[key]);
    if (value) return value;
  }
  return null;
}

function cleanPaymentLabel(label: string): string {
  const cleaned = label.replace(/^\s*\d+(?:[.,]\d+)?\s*%\s*[·\-–—]?\s*/u, "").trim();
  return cleaned || label.trim();
}

function buildOperationSchedulePayments(
  operation: PurchaseOperation,
  totalBrl: number,
): OverviewPayment[] {
  const firstPct = finiteNumber(operation.financeiro_pct_primeiro);
  const secondPct = finiteNumber(operation.financeiro_pct_segundo);
  if (firstPct === null && secondPct === null) {
    return [];
  }
  const pct1 = firstPct ?? Math.max(0, 100 - (secondPct ?? 0));
  const pct2 = secondPct ?? Math.max(0, 100 - pct1);
  const rows: OverviewPayment[] = [];
  if (pct1 > 0) {
    rows.push({
      key: "installment-signal",
      name: "Sinal",
      amountBrl: totalBrl * (pct1 / 100),
      percent: pct1,
      color: DEFAULT_PAYMENT_COLORS[0],
      weight: pct1,
    });
  }
  if (pct2 > 0) {
    rows.push({
      key: "installment-shipping",
      name: "Embarque",
      amountBrl: totalBrl * (pct2 / 100),
      percent: pct2,
      color: DEFAULT_PAYMENT_COLORS[1],
      weight: pct2,
    });
  }
  return rows;
}

function buildOperationInstallmentPayments(
  operation: PurchaseOperation,
  totalBrl: number,
): OverviewPayment[] | null {
  const [first, second, nationalization] = buildOperationInstallments(operation);
  const stages: ReadonlyArray<{
    key: string;
    name: string;
    amountBrl: number;
    color: string;
  }> = [
    {
      key: "installment-signal",
      name: "Sinal",
      amountBrl: first.amountBrl,
      color: DEFAULT_PAYMENT_COLORS[0],
    },
    {
      key: "installment-shipping",
      name: "Embarque",
      amountBrl: second.amountBrl,
      color: DEFAULT_PAYMENT_COLORS[1],
    },
    {
      key: "installment-customs",
      name: "Desembaraço",
      amountBrl: nationalization.amountBrl,
      color: DEFAULT_PAYMENT_COLORS[2],
    },
  ];

  const normalized = stages.map((stage) => ({
    ...stage,
    amountBrl: Number.isFinite(stage.amountBrl) ? stage.amountBrl : 0,
  }));
  const hasAmount = normalized.some(
    (stage) => Math.abs(stage.amountBrl) > 0.005,
  );
  if (!hasAmount) return null;

  const stageTotal = normalized.reduce(
    (sum, stage) => sum + stage.amountBrl,
    0,
  );
  const denominator =
    stageTotal > 0 ? stageTotal : totalBrl > 0 ? totalBrl : 0;

  return normalized.map((stage) => ({
    key: stage.key,
    name: stage.name,
    amountBrl: stage.amountBrl,
    percent: denominator > 0 ? (stage.amountBrl / denominator) * 100 : 0,
    color: stage.color,
    weight: Math.max(0, stage.amountBrl),
  }));
}

function resolvePayments(
  operation: PurchaseOperation,
  totalBrl: number,
): OverviewPayment[] {
  const installmentPayments = buildOperationInstallmentPayments(
    operation,
    totalBrl,
  );
  if (installmentPayments) return installmentPayments;

  const rawPayments = (operation as { payments?: unknown }).payments;
  if (!Array.isArray(rawPayments) || rawPayments.length === 0) {
    return buildOperationSchedulePayments(operation, totalBrl);
  }

  const exchangeRate =
    finiteNumber((operation as { exchange_rate?: unknown }).exchange_rate) ?? 1;

  const normalized = rawPayments
    .map((raw, index): Omit<OverviewPayment, "percent" | "weight"> & {
      explicitPercent: number | null;
    } | null => {
      if (!raw || typeof raw !== "object") return null;
      const record = raw as Record<string, unknown>;

      const directBrl = readPaymentNumber(record, [
        "amountBrl",
        "amount_brl",
        "amountBRL",
        "totalBrl",
        "total_brl",
        "totalBRL",
        "brl",
        "valueBrl",
        "value_brl",
        "valor",
        "amount",
        "value",
        "total",
      ]);
      const usdAmount = readPaymentNumber(record, [
        "amountUsd",
        "amount_usd",
        "amountUSD",
        "totalUsd",
        "total_usd",
        "totalUSD",
        "valueUsd",
        "value_usd",
        "usd",
      ]);
      const amountBrl =
        directBrl ?? (usdAmount !== null ? usdAmount * exchangeRate : 0);

      const rawLabel =
        readPaymentString(record, [
          "label",
          "name",
          "title",
          "stage",
          "step",
          "etapa",
          "parcela",
          "description",
          "descricao",
          "type",
        ]) ?? `Parcela ${index + 1}`;

      const color =
        readPaymentString(record, ["color"]) ??
        DEFAULT_PAYMENT_COLORS[index % DEFAULT_PAYMENT_COLORS.length];

      const explicitPercent = readPaymentNumber(record, [
        "percent",
        "percentage",
        "pct",
        "percentual",
        "share",
        "sharePct",
      ]);

      const id = readPaymentString(record, ["id", "key"]);
      return {
        key: id ?? `payment-${index}`,
        name: cleanPaymentLabel(rawLabel),
        amountBrl,
        color,
        explicitPercent,
      };
    })
    .filter(
      (
        payment,
      ): payment is Omit<OverviewPayment, "percent" | "weight"> & {
        explicitPercent: number | null;
      } => payment !== null,
    );

  if (normalized.length === 0) {
    return buildOperationSchedulePayments(operation, totalBrl);
  }

  const sumAmounts = normalized.reduce(
    (sum, payment) => sum + Math.max(0, payment.amountBrl),
    0,
  );

  return normalized.map((payment) => {
    const amount = Number.isFinite(payment.amountBrl) ? payment.amountBrl : 0;
    const computedPercent =
      totalBrl > 0
        ? (amount / totalBrl) * 100
        : sumAmounts > 0
          ? (amount / sumAmounts) * 100
          : 0;
    const percent = payment.explicitPercent ?? computedPercent;

    return {
      key: payment.key,
      name: payment.name,
      amountBrl: amount,
      percent,
      color: payment.color,
      weight:
        amount > 0
          ? amount
          : Number.isFinite(percent) && percent > 0
            ? percent
            : 1,
    };
  });
}

export function ImportPlanningOverview({
  operation,
  segments,
  totalQty,
  totalCbm,
  totalBrl,
  totalUsd,
  onOpenPremissas,
  onOpenPrecoDefinitivo,
  onOpenFinanceiro,
  onOpenFactory,
  onOpenProduct,
  onOpenVolumeView,
  onViewVoyage,
  extraSections,
}: ImportPlanningOverviewProps): JSX.Element {
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const op = operation as OperationExtras;
  const title = resolveOperationTitle(operation);
  const factoryName = resolveFactoryName(op);
  const originPort = resolveOriginPort(op);
  const destinationPort = resolveDestinationPort(op);
  const etdRaw = resolveEtdDate(op);
  const etaRaw = resolveEtaDate(op);
  const etdLabel = formatShortPtDate(etdRaw);
  const etaLabel = formatShortPtDate(etaRaw);
  const transitDays = computeTransitDays(etdRaw, etaRaw);
  const unitCost = totalQty > 0 ? totalBrl / totalQty : 0;
  const payments = resolvePayments(operation, totalBrl);

  const photoByItemId = new Map<number, string>();
  const photoBySku = new Map<string, string>();
  for (const item of getOperationItemsFlat(operation)) {
    if (!item.photo_url) continue;
    if (typeof item.id === "number") {
      photoByItemId.set(item.id, item.photo_url);
    }
    const itemSku = item.product_sku?.trim() ?? item.product_code?.trim();
    if (itemSku) photoBySku.set(itemSku, item.photo_url);
  }

  return (
    <>
      <style>{PLANNING_STYLES}</style>
      <div
        className={cx(styles.planHero, "import-plan-hero")}
        style={{
          paddingBottom: 0,
          borderBottom: "none",
        }}
      >
        <ImportPortShipSvg
          title={title}
          containerLabel={title}
          factoryName={factoryName}
          onOpenFactory={onOpenFactory}
          onOpenLoadDistribution={() => setLoadDialogOpen(true)}
          onViewVoyage={onViewVoyage ?? onOpenVolumeView}
          originPort={originPort}
          destinationPort={destinationPort}
          etdLabel={etdLabel}
          etaLabel={etaLabel}
          transitDays={transitDays}
        />

        <section
          className={styles.costPanel}
          aria-label="Custo da operação"
        >
          <div className={styles.costPanelHead}>
            <span className={styles.costPanelTitle}>Custo da operação</span>
            <button
              type="button"
              className={styles.inlineTabsLink}
              onClick={onOpenFinanceiro}
            >
              Parcelas
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>

          <strong className={styles.costBig}>{formatBrl(totalBrl)}</strong>
          <small className={styles.costSub}>
            {formatUsd(totalUsd)}
            {totalQty > 0 ? (
              <>
                {" "}
                <i aria-hidden="true">·</i> {formatBrl(unitCost)} por unidade
              </>
            ) : null}
          </small>

          <div className={styles.costStackedBar} aria-hidden="true">
            {payments
              .filter((payment) => payment.weight > 0)
              .map((payment, index) => (
                <i
                  key={payment.key}
                  className="import-plan-stack-seg"
                  style={{
                    flexGrow: payment.weight,
                    flexBasis: 0,
                    background: payment.color,
                    animationDelay: `${80 + index * 60}ms`,
                  }}
                />
              ))}
          </div>

          <div>
            {payments.map((payment, index) => (
              <button
                key={payment.key}
                type="button"
                className={cx(
                  styles.costLine,
                  "w-full cursor-pointer text-left",
                  "import-plan-line",
                )}
                style={{ animationDelay: `${140 + index * 55}ms` }}
                onClick={onOpenFinanceiro}
                aria-label={`${payment.name} — ${formatPercent(payment.percent)} — ${formatBrl(payment.amountBrl)} — abrir financeiro`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className={styles.shareDot}
                    style={{ background: payment.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{payment.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className={styles.hubMuted}>
                    {formatPercent(payment.percent)}
                  </span>
                  <b>{formatBrl(payment.amountBrl)}</b>
                  <ChevronRight
                    size={14}
                    aria-hidden="true"
                    className={cx(styles.hubChevron, "import-plan-chevron")}
                  />
                </span>
              </button>
            ))}
          </div>

          <div className={styles.costActions}>
            <button
              type="button"
              className={cx(styles.costPrimaryBtn, "import-plan-btn")}
              onClick={onOpenPremissas}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Simular custos
            </button>
            <button
              type="button"
              className={cx(styles.costSecondaryBtn, "import-plan-btn")}
              onClick={onOpenPrecoDefinitivo}
            >
              <ReceiptText size={15} aria-hidden="true" />
              Fechamento
            </button>
          </div>
        </section>
      </div>

      <section
        className="min-w-0"
        style={{
          marginTop: "var(--body-pad, 24px)",
          paddingTop: "calc(var(--body-pad, 24px) - 6px)",
          borderTop: "1px solid var(--aurora-line, #eae8ee)",
        }}
        aria-label="Produtos da carga"
      >
        <div className={cx(styles.panelHead, "import-plan-head")}>
          <h2 className={styles.panelTitle}>
            Produtos da carga
            <span className={styles.panelMeta}>{segments.length}</span>
          </h2>
          <button
            type="button"
            className={styles.inlineTabsLink}
            onClick={() => setLoadDialogOpen(true)}
          >
            <Boxes size={15} aria-hidden="true" />
            {formatCbm(totalCbm)}
            <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        </div>

        <div
          className={cx(
            styles.hubRow,
            styles.hubTableHead,
            styles.voyageProdGrid,
          )}
          role="row"
        >
          <span>Produto</span>
          <span>Unidades</span>
          <span>Volume</span>
          <span>Participação no volume</span>
          <span aria-hidden="true" />
        </div>

        <div>
          {segments.length === 0 ? (
            <div className={cx(styles.emptyBlock, "import-plan-empty")}>
              <Package size={22} aria-hidden="true" />
              <b>Nenhum produto na carga</b>
              <p>
                Adicione itens ao contêiner para visualizar a distribuição de
                volume da operação.
              </p>
            </div>
          ) : (
            segments.map((segment, index) => {
              const rowDelay = Math.min(80 + index * 36, 320);
              const photoUrl =
                segment.photoUrl ??
                photoBySku.get(segment.sku) ??
                (segment.itemId !== undefined
                  ? photoByItemId.get(segment.itemId)
                  : undefined);
              const sharePct = clampPercent(segment.sharePct);
              const shareStyle = {
                "--share-color": segment.color,
              } as CSSProperties;

              return (
                <Fragment key={segment.key}>
                  <button
                    type="button"
                    className={cx(
                      styles.hubRow,
                      styles.voyageProdGrid,
                      "import-plan-row",
                    )}
                    style={{ animationDelay: `${rowDelay}ms` }}
                    onClick={() => onOpenProduct(segment.sku)}
                    aria-label={`${segment.name} — ${segment.sku} — abrir produto`}
                  >
                    <span className={styles.productCell}>
                      <ProductThumbnail
                        src={photoUrl}
                        alt={segment.name}
                        size="md"
                      />
                      <span className={styles.productText}>
                        <b>{segment.name}</b>
                        <small>{segment.sku}</small>
                      </span>
                    </span>

                    <span>{formatUnits(segment.quantity)}</span>
                    <span>{formatCbm(segment.cbm)}</span>
                    <span className={styles.shareBarWrap}>
                      <span className={styles.shareTrack}>
                        <i
                          className={cx(
                            styles.shareFill,
                            "import-plan-share-fill",
                          )}
                          style={{
                            ...shareStyle,
                            width: `${sharePct}%`,
                            animationDelay: `${rowDelay + 120}ms`,
                          }}
                        />
                      </span>
                      <span>{formatPercent(segment.sharePct)}</span>
                    </span>

                    <ChevronRight
                      size={15}
                      aria-hidden="true"
                      className={cx(styles.hubChevron, "import-plan-chevron")}
                    />
                  </button>
                </Fragment>
              );
            })
          )}
        </div>
      </section>

      <ImportContainerLoadDialog
        open={loadDialogOpen}
        onOpenChange={setLoadDialogOpen}
        title={title}
        segments={segments}
        totalCbm={totalCbm}
        onOpenProduct={onOpenProduct}
      />

      {extraSections ? (
        <div className="mt-6 border-t border-border pt-6">
          {extraSections}
        </div>
      ) : null}
    </>
  );
}
