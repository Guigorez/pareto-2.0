"use client";

import { useDeferredValue, useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardCheck,
  Info,
  PackageCheck,
  Search,
} from "lucide-react";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import { cn } from "@/lib/utils";
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css";

export type InventoryAuroraTab = "overview" | "count";

export interface InventoryAuroraItem {
  sku: string;
  name: string;
  family: string;
  imageUrl?: string | null;
  quantity: number;
  reserved: number;
  available: number;
  incoming: number;
  countedQuantity?: number | null;
  nextArrivalLabel?: string;
  nextCargoLabel?: string;
  costPrice?: number | null;
}

export interface InventoryTabsSectionProps {
  items: InventoryAuroraItem[];
  activeTab: InventoryAuroraTab;
  onTabChange: (tab: InventoryAuroraTab) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onOpenProduct: (sku: string) => void;
  onQuickAdjustStock?: (item: InventoryAuroraItem) => void;
  onOpenProductSheet?: () => void;
  onOpenShipments?: () => void;
  isLoading?: boolean;
}

const TABS: Array<{
  id: InventoryAuroraTab;
  label: string;
  icon: typeof PackageCheck;
}> = [
  { id: "count", label: "Contagem física", icon: ClipboardCheck },
  { id: "overview", label: "Recebimentos", icon: PackageCheck },
];

const numberFormatter = new Intl.NumberFormat("pt-BR");
const GOAL_EASE = `cubic-bezier(${AURORA_EASE.join(", ")})`;
const ROW_TRANSITION = `background-color 220ms ${GOAL_EASE}`;

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return numberFormatter.format(value);
}

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function InventoryTabsSection({
  items,
  activeTab,
  onTabChange,
  search,
  onSearchChange,
  onOpenProduct,
  onQuickAdjustStock,
  onOpenProductSheet,
  onOpenShipments,
  isLoading = false,
}: InventoryTabsSectionProps) {
  const deferredSearch = useDeferredValue(search);
  const reducedMotion = useReducedMotion() ?? false;
  const normalizedSearch = foldText(deferredSearch.trim());

  const filteredItems = useMemo(() => {
    if (!normalizedSearch) return items;
    return items.filter((item) => {
      const haystack = foldText(`${item.name} ${item.sku} ${item.family}`);
      return haystack.includes(normalizedSearch);
    });
  }, [items, normalizedSearch]);

  const incomingItems = useMemo(
    () =>
      activeTab === "overview"
        ? filteredItems
            .filter((item) => item.incoming > 0)
            .sort(
              (a, b) =>
                b.incoming - a.incoming || a.name.localeCompare(b.name, "pt-BR"),
            )
        : [],
    [activeTab, filteredItems],
  );

  const hasAnyIncoming = items.some((item) => item.incoming > 0);
  const showSearch = !(activeTab === "overview" && !hasAnyIncoming);
  const handleOpenShipments = onOpenShipments ?? onOpenProductSheet;

  return (
    <section aria-label="Inventário">
      <div className={styles.inlineTabs}>
        <div
          className={styles.tabBar}
          role="tablist"
          aria-label="Visões do inventário"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                role="tab"
                id={`inventory-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`inventory-panel-${tab.id}`}
                className={cn(styles.tabButton)}
                style={
                  isActive
                    ? {
                        color: "var(--aurora-deep, #6842c2)",
                        fontWeight: 600,
                      }
                    : undefined
                }
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={reducedMotion ? undefined : { y: 0, scale: 0.98 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.18, ease: AURORA_EASE }
                }
                onClick={() => onTabChange(tab.id)}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
                {isActive ? (
                  <motion.span
                    layoutId="inventory-tab-indicator"
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      inset: "auto 0 -1px",
                      height: 2,
                      borderRadius: 3,
                      background: "var(--aurora-purple, #7753d9)",
                    }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : {
                            type: "spring",
                            stiffness: 420,
                            damping: 38,
                            mass: 0.7,
                          }
                    }
                  />
                ) : null}
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence initial={false}>
          {showSearch ? (
            <motion.div
              key="inventory-search"
              initial={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: 8, scale: 0.985 }
              }
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={
                reducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: 8, scale: 0.985 }
              }
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : { duration: 0.24, ease: AURORA_EASE }
              }
              className="relative w-full sm:w-64"
            >
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Produto ou SKU"
                aria-label="Buscar produto ou SKU"
                className={cn(styles.searchInput, "w-full pl-9")}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false} mode="wait">
        {activeTab === "overview" ? (
          <motion.div
            key="overview"
            role="tabpanel"
            id="inventory-panel-overview"
            aria-labelledby="inventory-tab-overview"
            className="overflow-x-auto"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.28, ease: AURORA_EASE }
            }
          >
            {isLoading ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                Carregando recebimentos…
              </p>
            ) : incomingItems.length === 0 ? (
              <div className={styles.emptyLedger}>
                <PackageCheck
                  className="size-7"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <b>
                  {normalizedSearch
                    ? "Nenhum produto encontrado neste filtro"
                    : "Nenhum recebimento previsto"}
                </b>
                <p>
                  Quando houver cargas ou importações em andamento, elas
                  aparecerão aqui.
                </p>
                {handleOpenShipments ? (
                  <button
                    type="button"
                    className={styles.emptyLedgerLink}
                    onClick={handleOpenShipments}
                  >
                    Ver embarques
                    <ArrowUpRight
                      className="size-3.5"
                      aria-hidden="true"
                    />
                  </button>
                ) : null}
              </div>
            ) : (
              <>
                <div
                  className={cn(
                    styles.hubRow,
                    styles.hubTableHead,
                    styles.stockGrid,
                  )}
                >
                  <span>Produto</span>
                  <span>Próxima carga</span>
                  <span>Chegada prevista</span>
                  <span>Total a receber</span>
                  <span aria-hidden="true" />
                </div>

                {incomingItems.map((item) => (
                  <button
                    key={item.sku}
                    type="button"
                    className={cn(styles.hubRow, styles.stockGrid, "group")}
                    style={{
                      transition: reducedMotion ? "none" : ROW_TRANSITION,
                    }}
                    onClick={() => onOpenProduct(item.sku)}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ProductThumbnail
                        src={item.imageUrl}
                        alt={item.name}
                        size="sm"
                      />
                      <span className="min-w-0">
                        <b className="block truncate">{item.name}</b>
                        <small className="block truncate">{item.sku}</small>
                      </span>
                    </span>

                    <span className="truncate" data-label="Carga">
                      {item.nextCargoLabel?.trim() || "Em trânsito"}
                    </span>

                    <span className="truncate" data-label="Chegada">
                      {item.nextArrivalLabel?.trim() || "—"}
                    </span>

                    <b className="tabular-nums" data-label="A receber">
                      {formatNumber(item.incoming)} un.
                    </b>

                    <ChevronRight
                      className={cn(
                        "size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none",
                        styles.hubChevron,
                      )}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </>
            )}
          </motion.div>
        ) : null}

        {activeTab === "count" ? (
          <motion.div
            key="count"
            role="tabpanel"
            id="inventory-panel-count"
            aria-labelledby="inventory-tab-count"
            className="overflow-x-auto"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.28, ease: AURORA_EASE }
            }
          >
            <div className={styles.hubNote}>
              <Info className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Clique em um SKU para registrar uma contagem física local. O saldo
                do servidor permanece separado.
              </span>
            </div>

            <div
              className={cn(
                styles.hubRow,
                styles.hubTableHead,
                styles.stockGrid,
              )}
            >
              <span>Produto</span>
              <span>Família</span>
              <span>Sistema</span>
              <span>Contagem</span>
              <span aria-hidden="true" />
            </div>

            {isLoading ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                Carregando inventário…
              </p>
            ) : filteredItems.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                Nenhum produto encontrado para a busca atual.
              </p>
            ) : (
              filteredItems.map((item) => (
                <button
                  key={`count-${item.sku}`}
                  type="button"
                  className={cn(styles.hubRow, styles.stockGrid, "group")}
                  style={{
                    transition: reducedMotion ? "none" : ROW_TRANSITION,
                  }}
                  onClick={() => {
                    if (onQuickAdjustStock) {
                      onQuickAdjustStock(item);
                    } else {
                      onOpenProduct(item.sku);
                    }
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ProductThumbnail
                      src={item.imageUrl}
                      alt={item.name}
                      size="sm"
                    />
                    <span className="min-w-0">
                      <b className="block truncate">{item.name}</b>
                      <small className="block truncate">{item.sku}</small>
                    </span>
                  </span>

                  <span className="truncate" data-label="Família">{item.family}</span>

                  <span className="tabular-nums" data-label="Sistema">
                    {formatNumber(item.quantity)} un.
                  </span>

                  {item.countedQuantity != null ? (
                    <span className={cn(styles.hubTag, styles.hubTagSea)}>
                      {formatNumber(item.countedQuantity)} un.
                    </span>
                  ) : (
                    <span className={styles.hubMuted} data-label="Contagem">
                      Contar
                    </span>
                  )}

                  <ChevronRight
                    className={cn(
                      "size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:transition-none",
                      styles.hubChevron,
                    )}
                    aria-hidden="true"
                  />
                </button>
              ))
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

export default InventoryTabsSection;
