"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
} from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Boxes,
  CalendarDays,
  ChevronRight,
  CreditCard,
} from "lucide-react";

import type { PurchaseOperation } from "./import-metrics";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import { cn } from "@/lib/utils";

import styles from "./importacoes-aurora.module.css";
import {
  formatBrl,
  formatCbm,
  formatShortPtDate,
  formatUsd,
  type ImportSkuSegment,
} from "./import-metrics";

export type ImportVoyageTab = "products" | "payments" | "timeline";

export interface ImportVoyageTabsProps {
  operation: PurchaseOperation;
  segments: ImportSkuSegment[];
  currency: "BRL" | "USD";
  selectedSku?: string | null;
  onOpenProduct?: (sku: string) => void;
  onOpenInventory?: () => void;
  onOpenPlanningTab?: (tab: "financeiro" | "premissas") => void;
}

type StatusTone = "sea" | "plum" | "amber" | "muted";

interface PaymentRow {
  id: string;
  stage: string;
  dueDateLabel: string;
  statusLabel: string;
  statusTone: StatusTone;
  amount: number | null;
  amountLabel: string;
}

interface MilestoneRow {
  id: string;
  label: string;
  dateLabel: string;
  done: boolean;
}

const TABS: ReadonlyArray<{
  id: ImportVoyageTab;
  label: string;
  icon: typeof Boxes;
}> = [
  { id: "products", label: "Produtos", icon: Boxes },
  { id: "payments", label: "Pagamentos", icon: CreditCard },
  { id: "timeline", label: "Cronograma", icon: CalendarDays },
];

const PAYMENT_GRID_COLUMNS =
  "minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)";
const TIMELINE_GRID_COLUMNS =
  "minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr)";

const VOYAGE_STYLES = `
  .import-voyage-tabs {
    position: relative;
  }
  .import-voyage-tabs-group {
    position: relative;
  }
  .import-voyage-tab-indicator {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 0;
    height: 2px;
    border-radius: 3px;
    background: var(--aurora-purple, #7753d9);
    opacity: 0;
    pointer-events: none;
    transform: translate3d(0, 0, 0);
    will-change: transform, width;
  }
  button.import-voyage-tab.is-active::after {
    display: none;
  }
  .import-voyage-panel {
    min-width: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .import-voyage-tab-indicator {
      transition:
        transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
        width 320ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .import-voyage-tab {
      transition:
        color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .import-voyage-tab:active {
      transform: scale(0.97);
    }
    .import-voyage-link {
      transition:
        background-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        color 200ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .import-voyage-link:active {
      transform: scale(0.97);
    }
    .import-voyage-link svg {
      transition: transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .import-voyage-link:hover svg {
      transform: translate(1px, -1px);
    }
    .import-voyage-panel {
      animation: import-voyage-panel-in 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    button.import-voyage-prod-row {
      transition:
        opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 220ms cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-voyage-prod-row:hover {
      transform: translateY(-1px);
    }
    button.import-voyage-prod-row:active {
      transform: translateY(0) scale(0.996);
    }
    button.import-voyage-prod-row .import-voyage-chevron {
      transition:
        transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
        color 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-voyage-prod-row:hover .import-voyage-chevron,
    button.import-voyage-prod-row:focus-visible .import-voyage-chevron {
      transform: translateX(2px);
    }
    .import-voyage-payment-row,
    .import-voyage-timeline-row {
      animation: import-voyage-row-in 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .import-voyage-payment-row:nth-child(2),
    .import-voyage-timeline-row:nth-child(2) {
      animation-delay: 35ms;
    }
    .import-voyage-payment-row:nth-child(3),
    .import-voyage-timeline-row:nth-child(3) {
      animation-delay: 70ms;
    }
    .import-voyage-payment-row:nth-child(4),
    .import-voyage-timeline-row:nth-child(4) {
      animation-delay: 105ms;
    }
    .import-voyage-payment-row:nth-child(n + 5),
    .import-voyage-timeline-row:nth-child(n + 5) {
      animation-delay: 140ms;
    }
  }
  @keyframes import-voyage-panel-in {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @keyframes import-voyage-row-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
`;

const SELECTED_ROW_STYLE: CSSProperties = {
  background:
    "color-mix(in srgb, var(--aurora-purple, #7753d9) 10%, transparent)",
  boxShadow: "inset 2px 0 0 var(--aurora-purple, #7753d9)",
  borderRadius: 8,
};

const BRL_AMOUNT_KEYS = [
  "amount_brl",
  "amountBrl",
  "total_brl",
  "totalBrl",
  "value_brl",
  "valueBrl",
  "brl",
] as const;
const USD_AMOUNT_KEYS = [
  "amount_usd",
  "amountUsd",
  "total_usd",
  "totalUsd",
  "value_usd",
  "valueUsd",
  "usd",
] as const;
const GENERIC_AMOUNT_KEYS = ["amount", "value", "total", "valor"] as const;

const MILESTONE_DEFINITIONS: ReadonlyArray<{
  id: string;
  label: string;
  keys: readonly string[];
}> = [
  {
    id: "planejamento",
    label: "Planejamento",
    keys: ["date_planejamento", "date_planning"],
  },
  { id: "negociacao", label: "Negociação", keys: ["date_negociacao"] },
  { id: "fabricacao", label: "Fabricação", keys: ["date_fabricacao"] },
  { id: "estufagem", label: "Estufagem", keys: ["date_estufagem"] },
  {
    id: "embarque",
    label: "Embarque",
    keys: ["date_embarque", "date_embarcado"],
  },
  { id: "transporte", label: "Transporte", keys: ["date_transporte"] },
  { id: "aduana", label: "Aduana", keys: ["date_aduana"] },
  { id: "entregue", label: "Entrega", keys: ["date_entregue"] },
];

const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  sea: styles.hubTagSea,
  plum: styles.hubTagPlum,
  amber: styles.hubTagAmber,
  muted: styles.hubTagMuted,
};

const KNOWN_PAYMENT_STATUSES: Record<
  string,
  { label: string; tone: StatusTone }
> = {
  pago: { label: "Pago", tone: "sea" },
  paid: { label: "Pago", tone: "sea" },
  liquidado: { label: "Pago", tone: "sea" },
  settled: { label: "Pago", tone: "sea" },
  confirmado: { label: "Confirmado", tone: "sea" },
  confirmed: { label: "Confirmado", tone: "sea" },
  concluido: { label: "Concluído", tone: "sea" },
  completed: { label: "Concluído", tone: "sea" },
  finalizado: { label: "Concluído", tone: "sea" },
  realizado: { label: "Concluído", tone: "sea" },
  agendado: { label: "Agendado", tone: "plum" },
  scheduled: { label: "Agendado", tone: "plum" },
  programado: { label: "Agendado", tone: "plum" },
  pendente: { label: "Pendente", tone: "muted" },
  pending: { label: "Pendente", tone: "muted" },
  em_aberto: { label: "Pendente", tone: "muted" },
  previsto: { label: "Previsto", tone: "muted" },
  planned: { label: "Previsto", tone: "muted" },
  simulado: { label: "Simulado", tone: "muted" },
  simulated: { label: "Simulado", tone: "muted" },
  atrasado: { label: "Atrasado", tone: "amber" },
  vencido: { label: "Vencido", tone: "amber" },
  overdue: { label: "Atrasado", tone: "amber" },
  parcial: { label: "Parcial", tone: "amber" },
  partial: { label: "Parcial", tone: "amber" },
  cancelado: { label: "Cancelado", tone: "muted" },
  canceled: { label: "Cancelado", tone: "muted" },
  cancelled: { label: "Cancelado", tone: "muted" },
};

const unitsFormatter = new Intl.NumberFormat("pt-BR");
const shareFormatter = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 1,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toText(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readTextField(
  record: Record<string, unknown>,
  keys: readonly string[],
): string | null {
  for (const key of keys) {
    const text = toText(record[key]);
    if (text) return text;
  }
  return null;
}

function readNumberField(
  record: Record<string, unknown>,
  keys: readonly string[],
): number | null {
  for (const key of keys) {
    const value = toNumber(record[key]);
    if (value !== null) return value;
  }
  return null;
}

function formatUnits(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return unitsFormatter.format(safe);
  } catch {
    return String(Math.round(safe));
  }
}

function formatShare(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return `${shareFormatter.format(safe)}%`;
  } catch {
    return `${Math.round(safe)}%`;
  }
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function formatMoney(value: number, currency: "BRL" | "USD"): string {
  return currency === "USD" ? formatUsd(value) : formatBrl(value);
}

function normalizeCurrency(value: unknown): "BRL" | "USD" | null {
  const text = toText(value)?.toUpperCase();
  if (text === "BRL" || text === "R$") return "BRL";
  if (text === "USD" || text === "US$") return "USD";
  return null;
}

function convertCurrency(
  amount: number,
  from: "BRL" | "USD",
  to: "BRL" | "USD",
  exchangeRate: number | null,
): number | null {
  if (from === to) return amount;
  if (exchangeRate === null || exchangeRate <= 0) return null;
  return from === "USD" ? amount * exchangeRate : amount / exchangeRate;
}

function foldToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function resolvePaymentStatus(raw: unknown): {
  label: string;
  tone: StatusTone;
} {
  const text = toText(raw);
  if (!text) return { label: "Pendente", tone: "muted" };
  const token = foldToken(text);
  const mapped = KNOWN_PAYMENT_STATUSES[token];
  if (mapped) return mapped;

  if (/^(pago|paid|settled|liquidado)/.test(token)) {
    return { label: "Pago", tone: "sea" };
  }
  if (/^(conclu|complet|finaliz|realiz)/.test(token)) {
    return { label: "Concluído", tone: "sea" };
  }
  if (/^(agend|schedul|program)/.test(token)) {
    return { label: "Agendado", tone: "plum" };
  }
  if (/^(atras|vencid|overdue|late)/.test(token)) {
    return { label: "Atrasado", tone: "amber" };
  }
  if (/^(simul|previst|plan)/.test(token)) {
    return { label: "Previsto", tone: "muted" };
  }
  return { label: text, tone: "muted" };
}

function resolvePaymentAmount(
  record: Record<string, unknown>,
  currency: "BRL" | "USD",
  exchangeRate: number | null,
): { amount: number | null; label: string } {
  const otherCurrency: "BRL" | "USD" = currency === "USD" ? "BRL" : "USD";
  const targetKeys = currency === "USD" ? USD_AMOUNT_KEYS : BRL_AMOUNT_KEYS;
  const otherKeys = currency === "USD" ? BRL_AMOUNT_KEYS : USD_AMOUNT_KEYS;

  const directTarget = readNumberField(record, targetKeys);
  if (directTarget !== null) {
    return {
      amount: directTarget,
      label: formatMoney(directTarget, currency),
    };
  }

  const directOther = readNumberField(record, otherKeys);
  if (directOther !== null) {
    const converted = convertCurrency(
      directOther,
      otherCurrency,
      currency,
      exchangeRate,
    );
    if (converted !== null) {
      return { amount: converted, label: formatMoney(converted, currency) };
    }
    return {
      amount: null,
      label: formatMoney(directOther, otherCurrency),
    };
  }

  const generic = readNumberField(record, GENERIC_AMOUNT_KEYS);
  if (generic !== null) {
    const rawCurrency = normalizeCurrency(record.currency ?? record.moeda);
    if (rawCurrency && rawCurrency !== currency) {
      const converted = convertCurrency(
        generic,
        rawCurrency,
        currency,
        exchangeRate,
      );
      if (converted !== null) {
        return { amount: converted, label: formatMoney(converted, currency) };
      }
      return { amount: null, label: formatMoney(generic, rawCurrency) };
    }
    return { amount: generic, label: formatMoney(generic, currency) };
  }

  return { amount: null, label: "—" };
}

function buildPhotoLookup(operation: PurchaseOperation): {
  bySku: Map<string, string>;
  byItemId: Map<number, string>;
} {
  const bySku = new Map<string, string>();
  const byItemId = new Map<number, string>();
  const root = operation as unknown as Record<string, unknown>;

  const appendItems = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const entry of items) {
      if (!isRecord(entry)) continue;
      const photo = readTextField(entry, ["photo_url", "photoUrl"]);
      if (!photo) continue;
      const sku = readTextField(entry, ["product_sku", "sku", "product_code"]);
      if (sku) bySku.set(sku, photo);
      const itemId = toNumber(entry.id);
      if (itemId !== null) byItemId.set(itemId, photo);
    }
  };

  appendItems(root.items);
  if (Array.isArray(root.containers)) {
    for (const container of root.containers) {
      if (isRecord(container)) appendItems(container.items);
    }
  }

  return { bySku, byItemId };
}

function normalizePayments(
  operation: PurchaseOperation,
  currency: "BRL" | "USD",
): PaymentRow[] {
  const root = operation as unknown as Record<string, unknown>;
  const rawPayments = root.payments;
  if (!Array.isArray(rawPayments)) return [];

  const exchangeRateRaw = toNumber(root.exchange_rate);
  const exchangeRate =
    exchangeRateRaw !== null && exchangeRateRaw > 0 ? exchangeRateRaw : null;

  const rows: PaymentRow[] = [];
  rawPayments.forEach((entry, index) => {
    if (!isRecord(entry)) return;

    const stage =
      readTextField(entry, [
        "stage",
        "label",
        "name",
        "title",
        "step",
        "etapa",
        "parcela",
        "description",
        "descricao",
      ]) ?? `Parcela ${index + 1}`;
    const dueDate = readTextField(entry, [
      "due_date",
      "dueDate",
      "vencimento",
      "date",
      "payment_date",
      "scheduled_date",
      "data_vencimento",
      "expected_date",
    ]);
    const status = resolvePaymentStatus(
      entry.status ?? entry.situacao ?? entry.situation,
    );
    const amount = resolvePaymentAmount(entry, currency, exchangeRate);
    const rawId = toText(entry.id);

    rows.push({
      id: rawId ?? `payment-${index}`,
      stage,
      dueDateLabel: dueDate ? formatShortPtDate(dueDate) : "—",
      statusLabel: status.label,
      statusTone: status.tone,
      amount: amount.amount,
      amountLabel: amount.label,
    });
  });

  return rows;
}

function localDayKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dayKeyFromDateString(value: string): string | null {
  const trimmed = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateOnly) {
    return `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return localDayKey(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  );
}

function buildMilestones(
  operation: PurchaseOperation,
  now: Date,
): MilestoneRow[] {
  const root = operation as unknown as Record<string, unknown>;
  const todayKey = localDayKey(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );

  return MILESTONE_DEFINITIONS.map((definition) => {
    const date = readTextField(root, definition.keys);
    const dateKey = date ? dayKeyFromDateString(date) : null;
    return {
      id: definition.id,
      label: definition.label,
      dateLabel: date ? formatShortPtDate(date) : "—",
      done: dateKey !== null && dateKey <= todayKey,
    };
  });
}

export function ImportVoyageTabs({
  operation,
  segments,
  currency,
  selectedSku,
  onOpenProduct,
  onOpenInventory,
  onOpenPlanningTab,
}: ImportVoyageTabsProps): JSX.Element {
  const [activeTab, setActiveTab] = useState<ImportVoyageTab>("products");
  const tabGroupRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<
    Partial<Record<ImportVoyageTab, HTMLButtonElement | null>>
  >({});
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const now = useMemo(() => new Date(), []);
  const photoLookup = useMemo(() => buildPhotoLookup(operation), [operation]);
  const paymentRows = useMemo(
    () => normalizePayments(operation, currency),
    [operation, currency],
  );
  const milestones = useMemo(
    () => buildMilestones(operation, now),
    [operation, now],
  );

  useEffect(() => {
    const group = tabGroupRef.current;
    const indicator = indicatorRef.current;
    if (!group || !indicator) return;

    const syncIndicator = () => {
      const activeButton = tabRefs.current[activeTab];
      if (!activeButton) return;
      indicator.style.width = `${activeButton.offsetWidth}px`;
      indicator.style.transform = `translate3d(${activeButton.offsetLeft}px, 0, 0)`;
      indicator.style.opacity = "1";
    };

    syncIndicator();

    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", syncIndicator);
      return () => window.removeEventListener("resize", syncIndicator);
    }

    const observer = new ResizeObserver(syncIndicator);
    observer.observe(group);
    const activeButton = tabRefs.current[activeTab];
    if (activeButton) observer.observe(activeButton);
    return () => observer.disconnect();
  }, [activeTab]);

  const normalizedSelectedSku = selectedSku?.trim()
    ? selectedSku.trim().toLowerCase()
    : null;
  const hasSelectedSegment =
    normalizedSelectedSku !== null &&
    segments.some(
      (segment) => segment.sku.toLowerCase() === normalizedSelectedSku,
    );

  const paymentTotal = paymentRows.reduce(
    (sum, row) => sum + (row.amount ?? 0),
    0,
  );
  const hasPaymentTotal = paymentRows.some((row) => row.amount !== null);
  const paymentTotalLabel = hasPaymentTotal
    ? formatMoney(paymentTotal, currency)
    : "—";

  return (
    <section aria-label="Detalhes do embarque">
      <style>{VOYAGE_STYLES}</style>
      <div className={cn(styles.inlineTabs, "import-voyage-tabs")}>
        <div
          ref={tabGroupRef}
          className={cn(styles.inlineTabsGroup, "import-voyage-tabs-group")}
          role="tablist"
          aria-label="Seções do embarque"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                type="button"
                role="tab"
                id={`import-voyage-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`import-voyage-panel-${tab.id}`}
                className={cn(
                  styles.inlineTab,
                  "import-voyage-tab",
                  isActive && styles.inlineTabActive,
                  isActive && "is-active",
                )}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          <span
            ref={indicatorRef}
            className="import-voyage-tab-indicator"
            aria-hidden="true"
          />
        </div>

        <Link
          href="/operacoes/inventario"
          className={cn(styles.inlineTabsLink, "import-voyage-link")}
          onClick={(event) => {
            if (!onOpenInventory) return;
            event.preventDefault();
            onOpenInventory();
          }}
        >
          Inventário
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>

      {activeTab === "products" ? (
        <div
          key="products"
          role="tabpanel"
          id="import-voyage-panel-products"
          aria-labelledby="import-voyage-tab-products"
          className="import-voyage-panel"
        >
          {segments.length === 0 ? (
            <div className={styles.emptyBlock}>
              <Boxes className="size-7" strokeWidth={1.75} aria-hidden="true" />
              <b>Nenhum produto neste embarque</b>
              <p>
                Os SKUs vinculados à operação aparecerão aqui com unidades,
                volume e participação.
              </p>
            </div>
          ) : (
            <>
              <div
                className={cn(
                  styles.hubRow,
                  styles.hubTableHead,
                  styles.voyageProdGrid,
                )}
              >
                <span>Produto</span>
                <span>Unidades</span>
                <span>Volume</span>
                <span>Participação</span>
                <span aria-hidden="true" />
              </div>

              <div>
                {segments.map((segment) => {
                  const isSelected =
                    normalizedSelectedSku !== null &&
                    segment.sku.toLowerCase() === normalizedSelectedSku;
                  const isDimmed = hasSelectedSegment && !isSelected;
                  const share = clampPercent(segment.sharePct);
                  const photo =
                    photoLookup.bySku.get(segment.sku) ??
                    (segment.itemId !== undefined
                      ? photoLookup.byItemId.get(segment.itemId)
                      : undefined);
                  const unitsLabel = formatUnits(segment.quantity);
                  const volumeLabel = formatCbm(segment.cbm);
                  const shareLabel = formatShare(segment.sharePct);

                  return (
                    <button
                      key={segment.key}
                      type="button"
                      className={cn(
                        styles.hubRow,
                        styles.voyageProdGrid,
                        "import-voyage-prod-row",
                        "transition-opacity",
                        isDimmed && "opacity-45",
                      )}
                      style={isSelected ? SELECTED_ROW_STYLE : undefined}
                      onClick={() => onOpenProduct?.(segment.sku)}
                      aria-label={`${segment.name} (${segment.sku}) — ${unitsLabel} unidades — ${volumeLabel} — participação ${shareLabel}`}
                    >
                      <span className={styles.productCell}>
                        <ProductThumbnail
                          src={photo}
                          alt={segment.name}
                          size="md"
                        />
                        <span className={styles.productText}>
                          <b title={segment.name}>{segment.name}</b>
                          <small title={segment.sku}>{segment.sku}</small>
                        </span>
                      </span>

                      <b>{unitsLabel}</b>
                      <span>{volumeLabel}</span>

                      <span
                        className={styles.shareBarWrap}
                        style={
                          { "--share-color": segment.color } as CSSProperties
                        }
                        title={`Participação ${shareLabel}`}
                      >
                        <span className={styles.shareTrack} aria-hidden="true">
                          <span
                            className={styles.shareFill}
                            style={{ width: `${share}%` }}
                          />
                        </span>
                        <span className={styles.shareDot} aria-hidden="true" />
                      </span>

                      <ChevronRight
                        className={cn(
                          styles.hubChevron,
                          "import-voyage-chevron",
                        )}
                        size={15}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : null}

      {activeTab === "payments" ? (
        <div
          key="payments"
          role="tabpanel"
          id="import-voyage-panel-payments"
          aria-labelledby="import-voyage-tab-payments"
          className="import-voyage-panel"
        >
          {paymentRows.length === 0 ? (
            <div className={styles.emptyBlock}>
              <CreditCard
                className="size-7"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <b>Nenhuma parcela registrada</b>
              <p>
                Os pagamentos reais deste embarque aparecerão aqui quando
                forem cadastrados.
              </p>
              <button
                type="button"
                className={cn(styles.inlineTabsLink, "import-voyage-link")}
                onClick={() => onOpenPlanningTab?.("financeiro")}
              >
                Abrir Financeiro no Planejamento
                <ArrowUpRight size={14} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <div
                className={cn(styles.hubRow, styles.hubTableHead)}
                style={{ gridTemplateColumns: PAYMENT_GRID_COLUMNS }}
              >
                <span>Etapa</span>
                <span className="text-right">Vencimento</span>
                <span className="text-right">Status</span>
                <span className="text-right">Valor</span>
              </div>

              <div>
                {paymentRows.map((payment, index) => (
                  <div
                    key={`${payment.id}-${index}`}
                    className={cn(
                      styles.hubRow,
                      styles.voyagePaymentRow,
                      "import-voyage-payment-row",
                    )}
                    style={{ gridTemplateColumns: PAYMENT_GRID_COLUMNS }}
                  >
                    <b title={payment.stage}>{payment.stage}</b>
                    <span className="text-right">{payment.dueDateLabel}</span>
                    <span className="flex justify-end">
                      <span
                        className={cn(
                          styles.hubTag,
                          STATUS_TONE_CLASS[payment.statusTone],
                        )}
                      >
                        {payment.statusLabel}
                      </span>
                    </span>
                    <b
                      className="text-right"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {payment.amountLabel}
                    </b>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-1 pt-3 pb-1 text-[12.5px]">
                <button
                  type="button"
                  className={cn(styles.inlineTabsLink, "import-voyage-link")}
                  onClick={() => onOpenPlanningTab?.("financeiro")}
                >
                  Abrir Financeiro no Planejamento
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>

                <span className="inline-flex items-baseline gap-2 text-muted-foreground">
                  Total
                  <b
                    className="text-[13.5px] font-semibold text-foreground"
                    style={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    {paymentTotalLabel}
                  </b>
                </span>
              </div>
            </>
          )}
        </div>
      ) : null}

      {activeTab === "timeline" ? (
        <div
          key="timeline"
          role="tabpanel"
          id="import-voyage-panel-timeline"
          aria-labelledby="import-voyage-tab-timeline"
          className="import-voyage-panel"
        >
          <div
            className={cn(styles.hubRow, styles.hubTableHead)}
            style={{ gridTemplateColumns: TIMELINE_GRID_COLUMNS }}
          >
            <span>Etapa</span>
            <span className="text-right">Data</span>
            <span className="text-right">Status</span>
          </div>

          <div>
            {milestones.map((milestone) => (
              <div
                key={milestone.id}
                className={cn(
                  styles.hubRow,
                  styles.voyageTimelineRow,
                  "import-voyage-timeline-row",
                )}
                style={{ gridTemplateColumns: TIMELINE_GRID_COLUMNS }}
              >
                <b>{milestone.label}</b>
                <span className="text-right">{milestone.dateLabel}</span>
                <span className="flex justify-end">
                  <span
                    className={cn(
                      styles.hubTag,
                      milestone.done
                        ? styles.hubTagSea
                        : styles.hubTagMuted,
                    )}
                  >
                    {milestone.done ? "Concluído" : "Pendente"}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
