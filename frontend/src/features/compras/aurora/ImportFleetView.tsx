"use client";

import { useMemo, useState, type JSX } from "react";
import { ChevronRight, Search } from "lucide-react";

import type { PurchaseOperation } from "./import-metrics";

import styles from "./importacoes-aurora.module.css";
import {
  computeOperationSegments,
  formatBrl,
  formatShortPtDate,
  formatUsd,
  getOperationStatusBucket,
  getOperationStatusLabel,
  type ImportFleetStatus,
} from "./import-metrics";

export interface ImportFleetViewProps {
  operations: PurchaseOperation[];
  currency: "BRL" | "USD";
  onSelectOperation: (operationId: number) => void;
}

type FleetFilter = "all" | ImportFleetStatus;

type OperationWithExtras = PurchaseOperation & {
  date_embarque?: string | null;
  manufacturer?: string | null;
  factory?: string | null;
  supplier?: string | null;
  date_planejamento?: string | null;
  total_cost_brl?: number | null;
  total_cost_usd?: number | null;
  totalCostBrl?: number | null;
  totalCostUsd?: number | null;
};

interface FleetOperationRow {
  operation: PurchaseOperation;
  id: number;
  bucket: ImportFleetStatus;
  name: string;
  subtitle: string;
  searchText: string;
  etdMs: number;
  etaMs: number;
  etaLabel: string;
  units: number;
  cost: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const FILTER_OPTIONS: ReadonlyArray<{
  value: FleetFilter;
  label: string;
}> = [
  { value: "all", label: "Todos" },
  { value: "planned", label: "Planejado" },
  { value: "transit", label: "Em trânsito" },
  { value: "past", label: "ETA passada" },
];

const FLEET_STYLES = `
  .import-fleet-bar,
  .import-fleet-today {
    transform-origin: left center;
  }
  .import-fleet-today {
    transform-origin: center center;
  }
  @media (prefers-reduced-motion: no-preference) {
    button.import-fleet-kpi {
      animation: import-fleet-rise 420ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
      transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-fleet-kpi:active {
      transform: scale(0.985);
    }
    button.import-fleet-pill {
      transition:
        background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        color 180ms cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-fleet-pill:active {
      transform: scale(0.97);
    }
    button.import-fleet-row {
      transition:
        background-color 220ms cubic-bezier(0.22, 1, 0.36, 1),
        border-radius 220ms cubic-bezier(0.22, 1, 0.36, 1),
        box-shadow 260ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
      animation: import-fleet-rise 440ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    button.import-fleet-row:hover {
      transform: translateY(-1px);
      box-shadow: 0 10px 24px -18px rgba(33, 20, 68, 0.55);
    }
    button.import-fleet-row:active {
      transform: translateY(0) scale(0.996);
    }
    button.import-fleet-row .import-fleet-chevron {
      transition:
        transform 240ms cubic-bezier(0.22, 1, 0.36, 1),
        color 200ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-fleet-row:hover .import-fleet-chevron,
    button.import-fleet-row:focus-visible .import-fleet-chevron {
      transform: translateX(2px);
    }
    .import-fleet-bar {
      animation: import-fleet-bar-grow 620ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
      transition:
        background-color 320ms cubic-bezier(0.22, 1, 0.36, 1),
        filter 240ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.import-fleet-row:hover .import-fleet-bar {
      filter: saturate(1.14) brightness(1.03);
    }
    .import-fleet-today {
      animation: import-fleet-today-in 520ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
    .import-fleet-empty {
      animation: import-fleet-rise 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards;
    }
  }
  @keyframes import-fleet-rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @keyframes import-fleet-bar-grow {
    from {
      opacity: 0.35;
      transform: scaleX(0);
    }
    to {
      opacity: 1;
      transform: scaleX(1);
    }
  }
  @keyframes import-fleet-today-in {
    from {
      opacity: 0;
      transform: scaleY(0.7);
    }
    to {
      opacity: 1;
      transform: scaleY(1);
    }
  }
`;

const PT_MONTHS_SHORT = [
  "jan.",
  "fev.",
  "mar.",
  "abr.",
  "mai.",
  "jun.",
  "jul.",
  "ago.",
  "set.",
  "out.",
  "nov.",
  "dez.",
] as const;

function cx(
  ...values: Array<string | false | null | undefined>
): string {
  return values.filter(Boolean).join(" ");
}

function isFinitePositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function finiteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseDayMs(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateOnly) {
    return Date.UTC(
      Number(dateOnly[1]),
      Number(dateOnly[2]) - 1,
      Number(dateOnly[3]),
    );
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;

  const date = new Date(parsed);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
  );
}

function startOfTodayMs(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatMonthYear(ms: number): string {
  const date = new Date(ms);
  const month = PT_MONTHS_SHORT[date.getUTCMonth()] ?? "";
  return `${month} ${date.getUTCFullYear()}`;
}

const UNITS_FORMATTER = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 0,
});

function formatUnits(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return UNITS_FORMATTER.format(safe);
  } catch {
    return String(Math.round(safe));
  }
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function resolveEtdDate(op: OperationWithExtras): string | null {
  return (
    op.date_embarque ??
    op.date_embarcado ??
    op.date_estufagem ??
    op.date_planejamento ??
    op.date_negociacao ??
    op.created_at ??
    null
  );
}

function resolveEtaDate(op: OperationWithExtras): string | null {
  return op.date_entregue ?? op.date_aduana ?? null;
}

function trimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function resolveManufacturer(op: OperationWithExtras): string | null {
  const direct =
    trimmedString(op.manufacturer) || trimmedString(op.factory);
  if (direct) return direct;

  for (const container of op.containers ?? []) {
    const supplier = trimmedString(container?.supplier);
    if (supplier) return supplier;
  }

  return trimmedString(op.supplier);
}

function resolveOperationCost(
  op: OperationWithExtras,
  currency: "BRL" | "USD",
): number {
  const containers = op.containers ?? [];
  const containerItems = containers.flatMap(
    (container) => container?.items ?? [],
  );
  const items = containerItems.length > 0 ? containerItems : (op.items ?? []);

  const brlFromContainers = containers.reduce(
    (sum, container) =>
      sum +
      finiteNumber(container?.final_total_cost ?? container?.total_cif),
    0,
  );
  const brlFromItems = items.reduce(
    (sum, item) =>
      sum +
      finiteNumber(item?.real_total_import_cost ?? item?.final_total_cost),
    0,
  );
  const brl =
    brlFromContainers > 0
      ? brlFromContainers
      : brlFromItems > 0
        ? brlFromItems
        : finiteNumber(op.approved_total_landed_cost ?? op.totalCostBrl);

  const usdFromContainers = containers.reduce(
    (sum, container) => sum + finiteNumber(container?.total_products_value),
    0,
  );
  const usdFromItems = items.reduce(
    (sum, item) => sum + finiteNumber(item?.total_fob ?? item?.total_exw),
    0,
  );
  const explicitUsd = op.total_cost_usd ?? op.totalCostUsd;
  const usdFromData =
    typeof explicitUsd === "number" && Number.isFinite(explicitUsd)
      ? explicitUsd
      : usdFromContainers > 0
        ? usdFromContainers
        : usdFromItems > 0
          ? usdFromItems
          : finiteNumber(op.approved_total_fob);

  if (currency === "USD") {
    if (usdFromData > 0) return usdFromData;
    if (isFinitePositiveNumber(op.exchange_rate) && brl > 0) {
      return brl / op.exchange_rate;
    }
    return explicitUsd ?? 0;
  }

  return brl;
}

function resolveSkuSummary(
  segments: ReturnType<typeof computeOperationSegments>["segments"],
): string {
  if (segments.length === 0) return "Sem SKUs";

  const visible = segments.slice(0, 2).map((segment) => segment.sku);
  const remaining = segments.length - visible.length;
  return remaining > 0
    ? `${visible.join(" · ")} +${remaining}`
    : visible.join(" · ");
}

function resolveContainerName(op: PurchaseOperation): string {
  const name = op.name?.trim();
  return name || `Container #${op.id}`;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function ImportFleetView({
  operations,
  currency,
  onSelectOperation,
}: ImportFleetViewProps): JSX.Element {
  const [filter, setFilter] = useState<FleetFilter>("all");
  const [query, setQuery] = useState("");

  const now = useMemo(() => new Date(), []);
  const todayMs = useMemo(() => startOfTodayMs(now), [now]);

  const rows = useMemo<FleetOperationRow[]>(() => {
    return operations.map((operation) => {
      const op = operation as OperationWithExtras;
      const bucket = getOperationStatusBucket(op, now);
      const name = resolveContainerName(operation);
      const manufacturer = resolveManufacturer(op);
      const { segments, totalQty } = computeOperationSegments(operation);
      const subtitle = manufacturer || resolveSkuSummary(segments);
      const etdRaw = parseDayMs(resolveEtdDate(op));
      const etaRaw = parseDayMs(resolveEtaDate(op));
      const etdMs = etdRaw ?? etaRaw ?? todayMs;
      const etaMs = etaRaw ?? etdMs;
      const cost = resolveOperationCost(op, currency);

      const searchText = normalizeSearch(
        [
          name,
          subtitle,
          manufacturer ?? "",
          operation.invoice_number ?? "",
          (operation as OperationWithExtras).supplier ?? "",
          ...(operation.containers ?? []).map(
            (container) => container?.supplier ?? "",
          ),
          ...segments.flatMap((segment) => [
            segment.sku,
            segment.name,
          ]),
          getOperationStatusLabel(bucket),
        ].join(" "),
      );

      return {
        operation,
        id: operation.id,
        bucket,
        name,
        subtitle,
        searchText,
        etdMs,
        etaMs,
        etaLabel: formatShortPtDate(resolveEtaDate(op)),
        units: totalQty,
        cost,
      };
    });
  }, [currency, now, operations, todayMs]);

  const kpis = useMemo(() => {
    const summarize = (bucket: ImportFleetStatus) => {
      const bucketRows = rows.filter((row) => row.bucket === bucket);
      return {
        count: bucketRows.length,
        units: bucketRows.reduce((sum, row) => sum + row.units, 0),
      };
    };

    return {
      total: rows.length,
      transit: summarize("transit"),
      planned: summarize("planned"),
      past: summarize("past"),
    };
  }, [rows]);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      if (a.etdMs !== b.etdMs) return a.etdMs - b.etdMs;
      if (a.etaMs !== b.etaMs) return a.etaMs - b.etaMs;
      return a.id - b.id;
    });
  }, [rows]);

  const axis = useMemo(() => {
    if (sortedRows.length === 0) {
      return { startMs: todayMs, endMs: todayMs + DAY_MS };
    }

    let startMs = sortedRows[0].etdMs;
    let endMs = sortedRows[0].etaMs;
    for (const row of sortedRows) {
      if (row.etdMs < startMs) startMs = row.etdMs;
      if (row.etaMs > endMs) endMs = row.etaMs;
    }

    if (endMs <= startMs) endMs = startMs + DAY_MS;
    return { startMs, endMs };
  }, [sortedRows, todayMs]);

  const rangeLabel = `${formatMonthYear(axis.startMs)} — ${formatMonthYear(axis.endMs)}`;

  const todayPercent = clampPercent(
    ((todayMs - axis.startMs) / (axis.endMs - axis.startMs)) * 100,
  );

  const filteredRows = useMemo(() => {
    const normalizedQuery = normalizeSearch(query);

    return sortedRows.filter((row) => {
      if (filter !== "all" && row.bucket !== filter) return false;
      if (!normalizedQuery) return true;
      return row.searchText.includes(normalizedQuery);
    });
  }, [filter, query, sortedRows]);

  const axisSpan = axis.endMs - axis.startMs;

  const formatCost = (value: number): string =>
    currency === "USD" ? formatUsd(value) : formatBrl(value);

  return (
    <section aria-label="Embarques e cronograma">
      <style>{FLEET_STYLES}</style>
      <div className={styles.kpiStrip} aria-label="Resumo de embarques">
        <button
          type="button"
          className={cx(styles.kpiItem, "import-fleet-kpi")}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
          style={{ animationDelay: "0ms" }}
        >
          <span>Embarques</span>
          <strong>{kpis.total}</strong>
          <small>Todos os períodos</small>
        </button>
        <button
          type="button"
          className={cx(styles.kpiItem, "import-fleet-kpi")}
          aria-pressed={filter === "transit"}
          onClick={() => setFilter("transit")}
          style={{ animationDelay: "55ms" }}
        >
          <span>Em trânsito</span>
          <strong>{kpis.transit.count}</strong>
          <small>{formatUnits(kpis.transit.units)} un.</small>
        </button>
        <button
          type="button"
          className={cx(styles.kpiItem, "import-fleet-kpi")}
          aria-pressed={filter === "planned"}
          onClick={() => setFilter("planned")}
          style={{ animationDelay: "110ms" }}
        >
          <span>Planejado</span>
          <strong>{kpis.planned.count}</strong>
          <small>{formatUnits(kpis.planned.units)} un.</small>
        </button>
        <button
          type="button"
          className={cx(styles.kpiItem, "import-fleet-kpi")}
          aria-pressed={filter === "past"}
          onClick={() => setFilter("past")}
          style={{ animationDelay: "165ms" }}
        >
          <span>ETA passada</span>
          <strong>{kpis.past.count}</strong>
          <small>{formatUnits(kpis.past.units)} un.</small>
        </button>
      </div>

      <div className={styles.toolbarRow}>
        <h2 className={styles.panelTitle}>
          Cronograma
          <span className="inline-flex items-center justify-center rounded-md bg-[#f1eff6] px-2 py-0.5 text-xs font-medium text-muted-foreground dark:bg-white/10">
            {filteredRows.length}
          </span>
        </h2>

        <div className="flex items-center gap-2.5 ml-auto">
          <div
            className={styles.filterGroup}
            role="group"
            aria-label="Filtrar embarques"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = filter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={cx(
                    styles.filterPill,
                    "import-fleet-pill",
                    active && styles.filterPillActive,
                  )}
                  aria-pressed={active}
                  onClick={() => setFilter(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <label className={styles.searchBox}>
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar embarque"
              aria-label="Buscar embarque"
            />
          </label>
        </div>
      </div>

      <div
        className={cx(styles.hubRow, styles.hubTableHead, styles.fleetGrid)}
        role="row"
        style={{ textAlign: "left" }}
      >
        <span>Contêiner</span>
        <span>{rangeLabel}</span>
        <span>Chegada</span>
        <span>Custo</span>
        <span aria-hidden="true" />
      </div>

      <div key={filter}>
        {filteredRows.length === 0 ? (
          <div className={cx(styles.emptyBlock, "import-fleet-empty")}>
            <p>Nenhum embarque encontrado.</p>
          </div>
        ) : (
          filteredRows.map((row, index) => {
            const rowDelay = Math.min(index * 38, 240);
            const left = clampPercent(
              ((row.etdMs - axis.startMs) / axisSpan) * 100,
            );
            const rawRight = clampPercent(
              ((row.etaMs - axis.startMs) / axisSpan) * 100,
            );
            const width = Math.max(0.8, Math.min(rawRight - left, 100 - left));
            const barClass =
              row.bucket === "transit"
                ? styles.fleetBarTransit
                : row.bucket === "planned"
                  ? styles.fleetBarPlanned
                  : styles.fleetBarPast;
            const statusLabel = getOperationStatusLabel(row.bucket);

            return (
              <button
                key={row.id}
                type="button"
                className={cx(
                  styles.hubRow,
                  styles.fleetGrid,
                  "import-fleet-row",
                )}
                style={{
                  textAlign: "left",
                  animationDelay: `${rowDelay}ms`,
                }}
                onClick={() => onSelectOperation(row.id)}
                aria-label={`${row.name} · ${row.subtitle} · ${statusLabel} · ${row.etaLabel} · ${formatCost(row.cost)}`}
              >
                <span className={styles.productText}>
                  <b>{row.name}</b>
                  <small>{row.subtitle}</small>
                </span>

                <span className={styles.fleetBarWrap}>
                  <i
                    className={cx(
                      styles.fleetBar,
                      barClass,
                      "import-fleet-bar",
                    )}
                    style={{
                      left: `${left}%`,
                      width: `${width}%`,
                      animationDelay: `${rowDelay + 80}ms`,
                    }}
                  />
                  <em
                    className={cx(styles.fleetTodayLine, "import-fleet-today")}
                    style={{
                      left: `${todayPercent}%`,
                      animationDelay: `${rowDelay + 120}ms`,
                    }}
                    aria-hidden="true"
                  />
                </span>

                <span>{row.etaLabel}</span>

                <b style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatCost(row.cost)}
                </b>

                <ChevronRight
                  size={15}
                  aria-hidden="true"
                  className={cx(styles.hubChevron, "import-fleet-chevron")}
                />
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}
