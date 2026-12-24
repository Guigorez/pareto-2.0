"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  ArrowLeft,
  ClipboardList,
  MessageSquare,
  Plus,
  Ship,
} from "lucide-react";

import { getOperations, type ImportOperation, type PurchaseItem } from "@/api/purchase";
import { BareButton } from "@/components/ui/button";
import { CreateOperationDialog } from "@/components/modules/purchases/CreateOperationDialog";
import { useUserContext } from "@/context/UserContext";
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale";
import styles from "@/features/compras/aurora/importacoes-aurora.module.css";
import { ImportContainerLoadSvg } from "@/features/compras/aurora/ImportContainerLoadSvg";
import { ImportFleetView } from "@/features/compras/aurora/ImportFleetView";
import { ImportRouteMapSvg } from "@/features/compras/aurora/ImportRouteMapSvg";
import { ImportVoyageTabs } from "@/features/compras/aurora/ImportVoyageTabs";
import {
  computeOperationSegments,
  computeTransitDays,
  formatBrl,
  formatCbm,
  formatShortPtDate,
  formatUsd,
  getOperationStatusBucket,
  getOperationStatusLabel,
} from "@/features/compras/aurora/import-metrics";
import { cn } from "@/lib/utils";

type Currency = "BRL" | "USD";

type OperationWithExtras = ImportOperation & {
  date_planejamento?: string | null;
  date_embarque?: string | null;
  date_embarcado?: string | null;
  manufacturer?: string | null;
  factory?: string | null;
  supplier?: string | null;
  total_cost_brl?: number | null;
  total_cost_usd?: number | null;
  totalCostBrl?: number | null;
  totalCostUsd?: number | null;
};

const DEFAULT_ORIGIN_PORT = "Origem";
const DEFAULT_DESTINATION_PORT = "Destino";
const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

function finiteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function trimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatUnits(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(safe);
  } catch {
    return String(Math.round(safe));
  }
}

function resolveFactoryName(operation: OperationWithExtras): string | null {
  const direct = trimmedString(operation.manufacturer) || trimmedString(operation.factory);
  if (direct) return direct;

  for (const container of operation.containers ?? []) {
    const supplier = trimmedString(container?.supplier);
    if (supplier) return supplier;
  }

  for (const item of operation.items ?? []) {
    const supplier = trimmedString(item?.supplier);
    if (supplier) return supplier;
  }

  return trimmedString(operation.supplier);
}

function collectOperationItems(operation: OperationWithExtras): PurchaseItem[] {
  const containers = operation.containers ?? [];
  const containerItems = containers.flatMap((container) => container?.items ?? []);
  return containerItems.length > 0 ? containerItems : (operation.items ?? []);
}

function resolveOperationCosts(operation: OperationWithExtras): { brl: number; usd: number } {
  const containers = operation.containers ?? [];
  const items = collectOperationItems(operation);

  const brlFromContainers = containers.reduce(
    (sum, container) => sum + finiteNumber(container?.final_total_cost ?? container?.total_cif),
    0,
  );
  const brlFromItems = items.reduce(
    (sum, item) => sum + finiteNumber(item?.real_total_import_cost ?? item?.final_total_cost),
    0,
  );
  const brl =
    brlFromContainers > 0
      ? brlFromContainers
      : brlFromItems > 0
        ? brlFromItems
        : finiteNumber(
            operation.approved_total_landed_cost ??
              operation.totalCostBrl ??
              operation.total_cost_brl,
          );

  const usdFromContainers = containers.reduce(
    (sum, container) => sum + finiteNumber(container?.total_products_value),
    0,
  );
  const usdFromItems = items.reduce(
    (sum, item) => sum + finiteNumber(item?.total_fob ?? item?.total_exw),
    0,
  );
  const explicitUsd = operation.total_cost_usd ?? operation.totalCostUsd;
  let usd =
    typeof explicitUsd === "number" && Number.isFinite(explicitUsd)
      ? explicitUsd
      : usdFromContainers > 0
        ? usdFromContainers
        : usdFromItems > 0
          ? usdFromItems
          : finiteNumber(operation.approved_total_fob);

  if (usd <= 0 && operation.exchange_rate > 0 && brl > 0) {
    usd = brl / operation.exchange_rate;
  }

  return { brl, usd };
}

function resolveEtdDate(operation: OperationWithExtras): string | null {
  return (
    operation.date_embarque ??
    operation.date_embarcado ??
    operation.date_estufagem ??
    operation.date_planejamento ??
    operation.date_negociacao ??
    operation.created_at ??
    null
  );
}

function resolveEtaDate(operation: OperationWithExtras): string | null {
  return operation.date_entregue ?? operation.date_aduana ?? null;
}

export default function ImportacoesPage() {
  return (
    <Suspense
      fallback={<div className={styles.page} data-aurora-full-bleed="true" aria-hidden="true" />}
    >
      <ImportacoesContent />
    </Suspense>
  );
}

function ImportacoesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeCompanySlug } = useUserContext();
  const auroraScale = useAuroraViewportScale();
  const reducedMotion = useReducedMotion() ?? false;
  const tapMotion = reducedMotion ? undefined : { scale: 0.97 };

  const rise = (delay = 0) => ({
    initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: reducedMotion ? 0 : 0.42,
      ease: EASE_OUT,
      delay: reducedMotion ? 0 : delay,
    },
  });

  const staggerContainer: Variants = reducedMotion
    ? { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { duration: 0 } } }
    : {
        hidden: {},
        visible: { transition: { staggerChildren: 0.06, delayChildren: 0.06 } },
      };

  const staggerItem: Variants = reducedMotion
    ? { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { duration: 0 } } }
    : {
        hidden: { opacity: 0, y: 12 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.42, ease: EASE_OUT } },
      };

  const {
    data: operations = [],
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["import-operations", activeCompanySlug],
    queryFn: () => getOperations(),
  });

  const requestedOpParam = searchParams.get("op");
  const vistaParam = searchParams.get("vista");
  const isFleetMode =
    vistaParam === "frota"
      ? true
      : vistaParam === "detalhe"
        ? false
        : !requestedOpParam;

  const [currency, setCurrency] = useState<Currency>("BRL");
  const [selectedSkuState, setSelectedSkuState] = useState<{
    operationId: number | null;
    sku: string | null;
  }>({ operationId: null, sku: null });
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const selectedOperation = useMemo<ImportOperation | null>(() => {
    if (operations.length === 0) return null;

    const requestedId = requestedOpParam ? Number(requestedOpParam) : Number.NaN;
    if (Number.isFinite(requestedId)) {
      const found = operations.find((operation) => operation.id === requestedId);
      if (found) return found;
    }

    return operations[0];
  }, [operations, requestedOpParam]);

  const selectedOperationId = selectedOperation?.id ?? null;
  const selectedSku =
    selectedSkuState.operationId === selectedOperationId ? selectedSkuState.sku : null;
  const handleSelectSku = (sku: string | null) => {
    setSelectedSkuState({ operationId: selectedOperationId, sku });
  };

  const handleSelectOperation = (operationId: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("op", String(operationId));
    params.set("vista", "detalhe");
    router.push(`/compras/embarques?${params.toString()}`);
  };

  const handleOpenFleet = () => {
    const params = new URLSearchParams(searchParams.toString());
    if (selectedOperation) {
      params.set("op", String(selectedOperation.id));
    }
    params.set("vista", "frota");
    router.push(`/compras/embarques?${params.toString()}`);
  };

  const detail = useMemo(() => {
    if (!selectedOperation) return null;

    const operation = selectedOperation as OperationWithExtras;
    const { segments, totalQty, totalCbm } = computeOperationSegments(operation);
    const costs = resolveOperationCosts(operation);
    const bucket = getOperationStatusBucket(operation);
    const etdRaw = resolveEtdDate(operation);
    const etaRaw = resolveEtaDate(operation);
    const factoryName =
      resolveFactoryName(operation) || trimmedString(operation.name) || `Operação #${operation.id}`;
    const factoryCode =
      trimmedString(operation.invoice_number) || `OP #${operation.id}`;

    return {
      operation,
      segments,
      totalQty,
      totalCbm,
      costs,
      bucket,
      statusLabel: getOperationStatusLabel(bucket),
      etdLabel: formatShortPtDate(etdRaw),
      etaLabel: formatShortPtDate(etaRaw),
      transitDays: computeTransitDays(etdRaw, etaRaw),
      factoryName,
      factoryCode,
    };
  }, [selectedOperation]);

  const handleCreateDialogChange = (open: boolean) => {
    setCreateDialogOpen(open);
    if (!open) {
      void refetch();
    }
  };

  const renderHeaderTools = () => {
    if (isFleetMode) {
      return (
        <>
          <div className={styles.currencySwitch} role="group" aria-label="Moeda">
            <motion.button
              type="button"
              whileTap={tapMotion}
              className={cn(styles.currencyBtn, currency === "BRL" && styles.currencyBtnActive)}
              aria-pressed={currency === "BRL"}
              onClick={() => setCurrency("BRL")}
            >
              R$
            </motion.button>
            <motion.button
              type="button"
              whileTap={tapMotion}
              className={cn(styles.currencyBtn, currency === "USD" && styles.currencyBtnActive)}
              aria-pressed={currency === "USD"}
              onClick={() => setCurrency("USD")}
            >
              US$
            </motion.button>
          </div>

          <BareButton
            type="button"
            className={cn(styles.coastButton, styles.coastButtonPrimary)}
            onClick={() => setCreateDialogOpen(true)}
          >
            <Plus className="size-[15px]" aria-hidden="true" />
            <span>Novo embarque</span>
          </BareButton>
        </>
      );
    }

    return (
      <>
        <BareButton
          type="button"
          className={styles.coastButton}
          onClick={handleOpenFleet}
          title="Voltar para a frota de contêineres"
        >
          <ArrowLeft className="size-[15px]" aria-hidden="true" />
          <span>Frota</span>
        </BareButton>

        {selectedOperation ? (
          <Link
            href={`/compras/planejamento?op=${selectedOperation.id}`}
            className={styles.coastButton}
            title="Abrir planejamento da operação"
          >
            <ClipboardList className="size-[15px]" aria-hidden="true" />
            <span>Planejamento</span>
          </Link>
        ) : null}

        <BareButton
          type="button"
          className={cn(styles.coastButton, styles.coastButtonPrimary)}
          onClick={() => setCreateDialogOpen(true)}
        >
          <Plus className="size-[15px]" aria-hidden="true" />
          <span>Novo embarque</span>
        </BareButton>
      </>
    );
  };

  return (
    <>
      <div
        className={styles.page}
        data-aurora-full-bleed="true"
        data-size={auroraScale.size}
        style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
      >
        <header className={cn(styles.coast, styles.importsCoast)}>
          <div className={styles.coastVista} aria-hidden="true">
            <div style={{ backgroundImage: "url(/aurora/paisagens/porto-claro.svg)" }} />
            <div style={{ backgroundImage: "url(/aurora/paisagens/porto-escuro.svg)" }} />
          </div>
          <div className={styles.coastScrim} aria-hidden="true" />

          <motion.div
            className={styles.coastCopy}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.45, ease: EASE_OUT }}
          >
            <div className={styles.coastTitle}>
              <h1>Importações</h1>
              <span className={styles.coastDivider} aria-hidden="true" />
              <Link
                href="/tarefas?tab=colaboracao&canal=importacoes"
                className={styles.teamButton}
                title="Conversar em #importacoes"
              >
                <MessageSquare className="size-3.5 shrink-0" aria-hidden="true" />
                <span>importacoes</span>
              </Link>
            </div>

            <div className={styles.coastTools}>{renderHeaderTools()}</div>
          </motion.div>
        </header>

        {isLoading ? (
          <ImportsSkeleton />
        ) : operations.length === 0 ? (
          <div id="importacoes" className={styles.impBody}>
            <motion.div className={styles.emptyBlock} {...rise(0.08)}>
              <Ship size={34} aria-hidden="true" />
              <b>Nenhum embarque cadastrado</b>
              <p>
                Crie o primeiro embarque para acompanhar a rota, a distribuição da carga, os custos
                e os pagamentos da importação.
              </p>
              <BareButton
                type="button"
                className={cn(styles.coastButton, styles.coastButtonPrimary)}
                onClick={() => setCreateDialogOpen(true)}
              >
                <Plus className="size-[15px]" aria-hidden="true" />
                <span>Novo embarque</span>
              </BareButton>
            </motion.div>
          </div>
        ) : (
          <div id="importacoes" className={styles.impBody}>
            {isFleetMode ? (
              <motion.div {...rise(0.04)}>
                <ImportFleetView
                  operations={operations}
                  currency={currency}
                  onSelectOperation={handleSelectOperation}
                />
              </motion.div>
            ) : detail ? (
              <>
                <motion.div
                  key={detail.operation.id}
                  className={styles.kpiStrip}
                  aria-label="Resumo do embarque"
                  variants={staggerContainer}
                  initial="hidden"
                  animate="visible"
                >
                  <motion.div className={styles.kpiItem} variants={staggerItem}>
                    <span>Fábrica</span>
                    <strong>{detail.factoryName}</strong>
                    <small>{detail.factoryCode}</small>
                  </motion.div>
                  <motion.div className={styles.kpiItem} variants={staggerItem}>
                    <span>Unidades</span>
                    <strong>{formatUnits(detail.totalQty)}</strong>
                    <small>
                      {detail.segments.length} SKU{detail.segments.length === 1 ? "" : "s"}
                    </small>
                  </motion.div>
                  <motion.div className={styles.kpiItem} variants={staggerItem}>
                    <span>Volume</span>
                    <strong>{formatCbm(detail.totalCbm)}</strong>
                    <small>Volume declarado</small>
                  </motion.div>
                  <motion.div className={styles.kpiItem} variants={staggerItem}>
                    <span>Custo total</span>
                    <strong>{formatBrl(detail.costs.brl)}</strong>
                    <small>{formatUsd(detail.costs.usd)}</small>
                  </motion.div>
                </motion.div>

                <motion.div
                  key={`hub-${detail.operation.id}`}
                  className={styles.hubSplit}
                  variants={{
                    hidden: {},
                    visible: {
                      transition: reducedMotion
                        ? { staggerChildren: 0, delayChildren: 0 }
                        : { staggerChildren: 0.08, delayChildren: 0.12 },
                    },
                  }}
                  initial="hidden"
                  animate="visible"
                >
                  <motion.div variants={staggerItem} className="min-w-0">
                    <ImportRouteMapSvg
                      originPort={detail.operation.dispatch_port || DEFAULT_ORIGIN_PORT}
                      destinationPort={
                        detail.operation.dispatch_destination || DEFAULT_DESTINATION_PORT
                      }
                      etdLabel={detail.etdLabel}
                      etaLabel={detail.etaLabel}
                      transitDays={detail.transitDays}
                      statusLabel={detail.statusLabel}
                      statusTone={detail.bucket}
                    />
                  </motion.div>
                  <motion.div variants={staggerItem} className="min-w-0">
                    <ImportContainerLoadSvg
                      segments={detail.segments}
                      totalCbm={detail.totalCbm}
                      selectedSku={selectedSku}
                      onSelectSku={handleSelectSku}
                    />
                  </motion.div>
                </motion.div>

                <motion.div key={`voyage-${detail.operation.id}`} {...rise(0.24)}>
                  <ImportVoyageTabs
                    operation={detail.operation}
                    segments={detail.segments}
                    currency={currency}
                    selectedSku={selectedSku}
                    onOpenProduct={(sku) =>
                      router.push(`/operacoes/ficha-produto?sku=${encodeURIComponent(sku)}`)
                    }
                    onOpenInventory={() => router.push("/operacoes/inventario")}
                    onOpenPlanningTab={(tab) =>
                      router.push(`/compras/planejamento?op=${detail.operation.id}&tab=${tab}`)
                    }
                  />
                </motion.div>
              </>
            ) : null}
          </div>
        )}
      </div>

      <CreateOperationDialog open={createDialogOpen} onOpenChange={handleCreateDialogChange} />
    </>
  );
}

function ImportsSkeleton() {
  return (
    <div id="importacoes" className={styles.impBody} aria-busy="true" aria-live="polite">
      <span className="sr-only">Carregando embarques...</span>

      <div className={styles.kpiStrip}>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={styles.kpiItem}>
            <span className="block h-3 w-16 animate-pulse rounded bg-muted" />
            <strong className="mt-1.5 block h-7 w-28 animate-pulse rounded bg-muted" />
            <small className="mt-1 block h-3 w-20 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className={styles.hubSplit}>
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="h-4 w-40 animate-pulse rounded bg-muted" />
              <div className="h-4 w-20 animate-pulse rounded bg-muted" />
            </div>
            <div className="mt-[14px] h-[clamp(174px,21vw,232px)] w-full animate-pulse rounded-[14px] bg-muted/70" />
            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="h-3 w-24 animate-pulse rounded bg-muted" />
              <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-4 py-5">
        <div className="h-9 w-28 animate-pulse rounded-lg bg-muted" />
        <div className="h-9 w-28 animate-pulse rounded-lg bg-muted" />
        <div className="h-9 w-28 animate-pulse rounded-lg bg-muted" />
      </div>
    </div>
  );
}
