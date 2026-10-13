"use client";

import React from "react";
import {
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Pencil,
  Trash2,
  Store,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DailyMetricsPopover } from "@/components/modules/sales/DailyMetricsPopover";
import { DailyInputCell } from "@/components/modules/sales/DailyInputCell";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from "@/hooks/use-ads";
import type { ProductProfileCatalogItem } from "@/hooks/use-product-profile";


import {
  DAYS_SHORT,
  MARKETPLACE_OPTIONS,
  type GroupedProductRow,
  formatCurrency,
  formatPct,
  formatOptionalPct,
  getAcosDisplay,
  getRowId,
  getDailyKey,
  formatDateLabel,
  formatMarketplaceLabel,
} from "./ads-utils";

interface ProductRowProps {
  group: GroupedProductRow;
  isExpanded: boolean;
  isDeleting: boolean;
  selectedForDelete: Set<string>;
  activeMarketplace: string | undefined;
  addingMktGroupId: string | null;
  catalogMap: Map<string, ProductProfileCatalogItem>;
  mounted: boolean;
  weekStartStr: string;
  onToggleExpand: (id: string) => void;
  onSelectMarketplace: (groupId: string, mktId: string) => void;
  onToggleDeleteSelection: (rowId: string) => void;
  onEditPlan: (row: AdSpendWeeklyGrid) => void;
  onDeleteProduct: (group: GroupedProductRow) => void;
  onDeleteSingle: (row: AdSpendWeeklyGrid) => void;
  onAddMarketplace: (group: GroupedProductRow, mkt: string) => void;
  onSetAddingMktGroupId: (id: string | null) => void;
  onSaveDailyField: (
    row: AdSpendWeeklyGrid,
    date: string,
    field: keyof AdSpendDailyGrid,
    value: number | null,
  ) => void;
}

export const ProductRow = React.memo(function ProductRow({
  group,
  isExpanded,
  isDeleting,
  selectedForDelete,
  activeMarketplace,
  addingMktGroupId,
  catalogMap,
  mounted,
  weekStartStr,
  onToggleExpand,
  onSelectMarketplace,
  onToggleDeleteSelection,
  onEditPlan,
  onDeleteProduct,
  onDeleteSingle,
  onAddMarketplace,
  onSetAddingMktGroupId,
  onSaveDailyField,
}: ProductRowProps) {
  const props = {
    group,
    isExpanded,
    isDeleting,
    selectedForDelete,
    activeMarketplace,
    addingMktGroupId,
    catalogMap,
    mounted,
    weekStartStr,
    onToggleExpand,
    onSelectMarketplace,
    onToggleDeleteSelection,
    onEditPlan,
    onDeleteProduct,
    onDeleteSingle,
    onAddMarketplace,
    onSetAddingMktGroupId,
    onSaveDailyField,
  };
  const isEditingMode = isDeleting;

  const productBudgetUsage =
    group.weekly_budget > 0
      ? (group.weekly_spent / group.weekly_budget) * 100
      : 0;

  const decisionInfo = React.useMemo(() => {
    if ((group as any).decision) {
      const d = String((group as any).decision);
      if (d === "Escalar")
        return { label: "Escalar", variant: "green" as const };
      if (d === "Aumentar")
        return { label: "Aumentar", variant: "blue" as const };
      if (d === "Manter")
        return { label: "Manter", variant: "purple" as const };
      if (d === "Reduzir")
        return { label: "Reduzir", variant: "neutral" as const };
      if (d === "Pausar") return { label: "Pausar", variant: "red" as const };
      return { label: d, variant: "neutral" as const };
    }
    const acos = group.weekly_acos || 0;
    if (productBudgetUsage >= 85 && acos > 0 && acos < 15)
      return { label: "Escalar", variant: "green" as const };
    if (acos > 0 && acos < 20)
      return { label: "Aumentar", variant: "blue" as const };
    if (acos > 0 && acos <= 30)
      return { label: "Manter", variant: "purple" as const };
    if (acos > 30 && acos <= 45)
      return { label: "Reduzir", variant: "neutral" as const };
    return { label: "Manter", variant: "purple" as const };
  }, [group, productBudgetUsage]);

  return (
    <div key={group.id} className="flex flex-col">
      <div
        className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-muted/40 cursor-pointer transition-colors group border-b border-border"
        onClick={() => onToggleExpand(group.id)}
      >
        <div className="col-span-3 flex items-center gap-3 truncate">
          {isDeleting && (
            <input
              type="checkbox"
              checked={group.marketplaces.every((m) =>
                selectedForDelete.has(getRowId(m)),
              )}
              onChange={(e) => {
                e.stopPropagation();
                const checked = e.target.checked;
                group.marketplaces.forEach((m) => {
                  const rowId = getRowId(m);
                  if (
                    (checked && !selectedForDelete.has(rowId)) ||
                    (!checked && selectedForDelete.has(rowId))
                  ) {
                    onToggleDeleteSelection(rowId);
                  }
                });
              }}
              className="h-4 w-4 rounded border-border bg-background text-primary focus:ring-primary cursor-pointer shrink-0"
            />
          )}
          <div className="flex items-center justify-center h-6 w-6 rounded-md bg-muted/60 group-hover:bg-muted text-muted-foreground group-hover:text-foreground transition-colors shrink-0">
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </div>
          <div className="truncate">
            <div className="text-xs font-bold text-foreground truncate">
              {group.product_name}
            </div>
            <div className="text-[10px] text-muted-foreground font-mono tracking-wide mt-0.5 truncate">
              {group.marketplaces.length} MKTPS |{" "}
              {group.member_skus.length > 0
                ? group.member_skus
                    .map((sku) => catalogMap.get(sku)?.erp_name || sku)
                    .join(" / ")
                : group.product_sku}
            </div>
          </div>
        </div>
        <div className="col-span-1 flex items-center justify-start">
          <DecisionTagSelector
            productId={group.id}
            defaultDecision={decisionInfo.label}
            defaultVariant={decisionInfo.variant}
          />
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-semibold text-muted-foreground">
          {formatCurrency(group.weekly_budget)}
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-foreground">
          {formatCurrency(group.weekly_spent)}
        </div>
        <div className="col-span-1 text-right">
          <span
            className={cn(
              "text-xs font-mono tabular-nums font-bold",
              productBudgetUsage >= 100
                ? "text-destructive"
                : productBudgetUsage > 80
                  ? "text-amber-500"
                  : "text-muted-foreground",
            )}
          >
            {formatPct(productBudgetUsage)}
          </span>
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-foreground">
          {group.total_orders_with_ads}
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-foreground">
          {group.total_orders}
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-primary">
          {formatOptionalPct(group.weekly_acos)}
        </div>
        <div className="col-span-2 flex justify-end items-center relative pr-14">
          <div className="text-right text-xs font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
            {formatOptionalPct(group.weekly_tacos)}
          </div>
          <div className="absolute right-0 flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-muted transition-opacity"
              onClick={(e) => {
                e.stopPropagation();
                onEditPlan(group.marketplaces[0]);
              }}
            >
              <Pencil className="h-3 w-3 text-muted-foreground" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-destructive/10 transition-opacity"
              onClick={(e) => {
                e.stopPropagation();
                void onDeleteProduct(group);
              }}
            >
              <Trash2 className="h-3 w-3 text-destructive" />
            </Button>
          </div>
        </div>
      </div>

      {isExpanded && <ProductRowExpanded {...props} />}
    </div>
  );
});

export const ProductRowExpanded = React.memo(function ProductRowExpanded(
  props: ProductRowProps,
) {
  const {
    group,
    isExpanded,
    isDeleting,
    selectedForDelete,
    activeMarketplace,
    addingMktGroupId,
    catalogMap,
    mounted,
    weekStartStr,
    onToggleExpand,
    onSelectMarketplace,
    onToggleDeleteSelection,
    onEditPlan,
    onDeleteProduct,
    onDeleteSingle,
    onAddMarketplace,
    onSetAddingMktGroupId,
    onSaveDailyField,
  } = props;

  const [activeDetailedDay, setActiveDetailedDay] = React.useState<
    string | null
  >(null);

  return (
    <div className="border-t border-border bg-muted/20 p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row">
        {/* Left Column: Marketplaces */}
        <div className="w-full shrink-0 lg:w-[172px]">
          <div className="flex flex-col gap-1 w-full">
            <div className="flex flex-col gap-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1 px-1">
                Marketplaces
              </div>
              {group.marketplaces.map((m: any) => {
                const mktId = m.marketplace ?? m.channel;
                const isActive =
                  activeMarketplace === mktId ||
                  (group.marketplaces[0] === m && !activeMarketplace);
                const rowId = getRowId(m);
                const isSelected = selectedForDelete.has(rowId);

                return (
                  <div key={mktId} className="flex items-center w-full">
                    {isDeleting && (
                      <div className="pl-1 pr-1.5 shrink-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            onToggleDeleteSelection(rowId);
                          }}
                          className="h-4 w-4 rounded border-border bg-background text-primary focus:ring-primary cursor-pointer"
                        />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveDetailedDay(null);
                          onSelectMarketplace(group.id, mktId);
                        }}
                        className={cn(
                          "flex h-8 items-center gap-2 w-full px-2.5 text-xs rounded-lg transition-all",
                          isActive
                            ? "bg-card border border-border text-foreground font-semibold"
                            : "text-muted-foreground hover:bg-card/60 hover:text-foreground font-medium"
                        )}
                      >
                        <Store className={cn("w-3.5 h-3.5 shrink-0", isActive ? "text-primary" : "text-muted-foreground")} />
                        <span className="flex-1 text-left truncate">{formatMarketplaceLabel(mktId)}</span>
                        <div className="shrink-0">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              onDeleteSingle(m);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                e.stopPropagation();
                                onDeleteSingle(m);
                              }
                            }}
                            className="p-1 rounded-md text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer opacity-70 hover:opacity-100 flex items-center justify-center"
                            title="Excluir Marketplace"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </div>
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="relative mt-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetAddingMktGroupId(
                      addingMktGroupId === group.id ? null : group.id,
                    );
                  }}
                  className="flex h-8 items-center gap-2 w-full px-2.5 text-xs font-medium rounded-lg border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-border hover:bg-card/50 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span className="flex-1 text-left truncate">Add Marketplace</span>
                </button>

                {addingMktGroupId === group.id && (
                  <div
                    className="absolute top-full left-0 mt-2 w-[220px] bg-popover border border-border rounded-xl shadow-xl z-50 p-2 animate-in fade-in zoom-in-95 duration-100 text-popover-foreground"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col gap-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase text-muted-foreground tracking-wider mb-1 flex justify-between items-center border-b border-border">
                        Escolher MKT
                        <button
                          className="hover:text-foreground transition-colors"
                          onClick={() => onSetAddingMktGroupId(null)}
                        >
                          ✕
                        </button>
                      </div>
                      {MARKETPLACE_OPTIONS.filter(
                        (mkt) =>
                          !group.marketplaces.some(
                            (m: any) =>
                              (m.marketplace ?? m.channel) === mkt.value,
                          ),
                      ).map((mkt) => (
                        <button
                          key={mkt.value}
                          onClick={() => {
                            void onAddMarketplace(group, mkt.value);
                            onSetAddingMktGroupId(null);
                          }}
                          className="text-left px-2.5 py-1.5 text-xs font-medium text-popover-foreground hover:bg-muted hover:text-primary rounded-lg transition-colors"
                        >
                          {mkt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Weekly Data */}
        <div className="min-w-0 flex-1">
          {group.marketplaces.map((m: any) => {
            const mktId = m.marketplace ?? m.channel;
            const isActive =
              activeMarketplace === mktId ||
              (group.marketplaces[0] === m && !activeMarketplace);

            if (!isActive) return null;

            return (
              <div key={mktId} className="flex flex-col gap-3">
                {/* The 7 Day Cards */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {m.days.map((day: any, i: number) => {
                    const isDayActive = activeDetailedDay === day.date;
                    const totalUnits = Number(day.total_items || 0);
                    const adsUnits = Number(day.items_sold || 0);
                    const totalOrders = Number(day.total_orders || 0);
                    const adsOrders = Number(day.orders_with_ads || 0);

                    const hasMoreAdsOrders = (() => {
                      if (totalUnits > 0 && adsUnits > 0) {
                        return adsUnits > totalUnits;
                      }
                      if (adsOrders > 0 && totalOrders > 0 && adsOrders !== adsUnits) {
                        return adsOrders > totalOrders;
                      }
                      if (totalUnits === 0 && totalOrders > 0 && adsOrders > totalOrders && adsUnits === 0) {
                        return true;
                      }
                      return false;
                    })();

                    return (
                      <div
                        key={day.date}
                        onClick={() =>
                          setActiveDetailedDay(isDayActive ? null : day.date)
                        }
                        className={cn(
                          "flex min-w-0 flex-col items-center justify-between rounded-xl p-2.5 text-center transition-all cursor-pointer select-none h-32 group",
                          isDayActive
                            ? hasMoreAdsOrders
                              ? "bg-card border-2 border-destructive ring-2 ring-destructive/15"
                              : "bg-card border-2 border-primary ring-2 ring-primary/15"
                            : hasMoreAdsOrders
                              ? "bg-card border border-destructive/40 hover:border-destructive/70"
                              : "bg-card border border-border hover:border-border hover:bg-card/90"
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "text-[10px] font-bold uppercase tracking-wider",
                              isDayActive
                                ? hasMoreAdsOrders
                                  ? "text-destructive"
                                  : "text-primary"
                                : "text-muted-foreground"
                            )}
                          >
                            {DAYS_SHORT[i]}
                          </span>
                          <span
                            className={cn(
                              "text-[11px] font-mono font-bold",
                              hasMoreAdsOrders ? "text-destructive" : "text-foreground"
                            )}
                          >
                            {formatDateLabel(day.date)}
                          </span>
                        </div>

                        <div className="w-full border-t border-border my-1.5 shrink-0" />

                        <div className="grid grid-cols-2 w-full gap-1.5">
                          <div className="flex flex-col items-center bg-muted/40 dark:bg-muted/20 rounded-md py-1 px-1">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground/80">
                              ACOS
                            </span>
                            <span
                              className={cn(
                                "text-[11px] font-mono font-bold tracking-tight mt-0.5",
                                isDayActive
                                  ? "text-primary"
                                  : "text-foreground/90"
                              )}
                            >
                              {formatOptionalPct(day.acos) || "--"}
                            </span>
                          </div>
                          <div className="flex flex-col items-center bg-muted/40 dark:bg-muted/20 rounded-md py-1 px-1">
                            <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground/80">
                              TACOS
                            </span>
                            <span
                              className={cn(
                                "text-[11px] font-mono font-bold tracking-tight mt-0.5",
                                isDayActive
                                  ? "text-emerald-600 dark:text-emerald-400"
                                  : "text-foreground/90"
                              )}
                            >
                              {formatOptionalPct(day.tacos) || "--"}
                            </span>
                          </div>
                        </div>

                        <div className="w-full border-t border-border my-1.5 shrink-0" />

                        <div className="flex items-center justify-center">
                          <span
                            className={cn(
                              "text-[10px] font-semibold transition-colors flex items-center gap-1",
                              isDayActive
                                ? "text-primary font-bold"
                                : "text-muted-foreground group-hover:text-foreground"
                            )}
                          >
                            {isDayActive ? "Ocultar" : "Detalhamento"}
                            <ChevronDown
                              className={cn(
                                "w-3 h-3 transition-transform duration-200",
                                isDayActive && "rotate-180 text-primary"
                              )}
                            />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Detailed Pane */}
                {activeDetailedDay &&
                  m.days.find((d: any) => d.date === activeDetailedDay) &&
                  (() => {
                    const activeDay = m.days.find(
                      (d: any) => d.date === activeDetailedDay,
                    );
                    const dayIndex = m.days.findIndex(
                      (d: any) => d.date === activeDetailedDay,
                    );
                    return (
                      <section className="bg-card rounded-xl border border-border p-4 sm:p-5 mt-1 animate-in fade-in slide-in-from-top-2">
                        <div className="flex justify-between items-center mb-4 pb-2 border-b border-border">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                            <h2 className="text-xs font-bold uppercase tracking-wider text-foreground">
                              Detalhamento Diário — {DAYS_SHORT[dayIndex]} (
                              {formatDateLabel(activeDay.date)})
                            </h2>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveDetailedDay(null)}
                            className="h-7 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer rounded-md hover:bg-muted/50 inline-flex items-center"
                          >
                            Fechar
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3">
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-budget`}
                            serverValue={activeDay.budget}
                            type="spent"
                            label="Investimento"
                            onCommit={(v) =>
                              onSaveDailyField(m, activeDay.date, "budget", v)
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-total_orders`}
                            serverValue={activeDay.total_orders}
                            type="orders"
                            label="Total Pedidos"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(
                                m,
                                activeDay.date,
                                "total_orders",
                                v,
                              )
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-spent`}
                            serverValue={activeDay.spent}
                            type="spent"
                            label="Despesas"
                            onCommit={(v) =>
                              onSaveDailyField(m, activeDay.date, "spent", v)
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-items_sold`}
                            serverValue={activeDay.items_sold}
                            type="orders"
                            label="Itens Vendidos"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(
                                m,
                                activeDay.date,
                                "items_sold",
                                v,
                              )
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-impressions`}
                            serverValue={activeDay.impressions}
                            type="orders"
                            label="Impressões"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(
                                m,
                                activeDay.date,
                                "impressions",
                                v,
                              )
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-clicks`}
                            serverValue={activeDay.clicks}
                            type="orders"
                            label="Cliques"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(m, activeDay.date, "clicks", v)
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-add_to_cart`}
                            serverValue={activeDay.add_to_cart}
                            type="orders"
                            label="Carrinho"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(
                                m,
                                activeDay.date,
                                "add_to_cart",
                                v,
                              )
                            }
                          />
                          <DailyInputCell
                            key={`${mktId}-${activeDay.date}-orders_with_ads`}
                            serverValue={activeDay.orders_with_ads}
                            type="orders"
                            label="Pedidos Ads"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(
                                m,
                                activeDay.date,
                                "orders_with_ads",
                                v,
                              )
                            }
                          />
                        </div>
                      </section>
                    );
                  })()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
