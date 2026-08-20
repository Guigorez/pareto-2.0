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
        className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-slate-50 cursor-pointer transition-colors group"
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
              className="h-4 w-4 rounded border-slate-300 bg-white text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
            />
          )}
          <div className="flex items-center justify-center h-6 w-6 rounded-md bg-slate-100 group-hover:bg-slate-200 transition-colors shrink-0">
            {isExpanded ? (
              <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
            )}
          </div>
          <div className="truncate">
            <div className="text-xs font-bold text-slate-900 truncate">
              {group.product_name}
            </div>
            <div className="text-[10px] text-slate-400 font-mono tracking-wide mt-0.5">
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
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-slate-500">
          {formatCurrency(group.weekly_budget)}
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-slate-900">
          {formatCurrency(group.weekly_spent)}
        </div>
        <div className="col-span-1 text-right">
          <span
            className={cn(
              "text-xs font-mono tabular-nums font-bold",
              productBudgetUsage >= 100
                ? "text-[#f43f5e]"
                : productBudgetUsage > 80
                  ? "text-[#f5a623]"
                  : "text-slate-500",
            )}
          >
            {formatPct(productBudgetUsage)}
          </span>
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-slate-900">
          {group.total_orders_with_ads}
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-slate-900">
          {group.total_orders}
        </div>
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-[#0070f3]">
          {formatOptionalPct(group.weekly_acos)}
        </div>
        <div className="col-span-2 flex justify-end items-center relative pr-14">
          <div className="text-right text-xs font-mono tabular-nums font-bold text-[#4ade80]">
            {formatOptionalPct(group.weekly_tacos)}
          </div>
          <div className="absolute right-0 flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-slate-100 transition-opacity"
              onClick={(e) => {
                e.stopPropagation();
                onEditPlan(group.marketplaces[0]);
              }}
            >
              <Pencil className="h-3 w-3 text-slate-400" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-rose-50 transition-opacity"
              onClick={(e) => {
                e.stopPropagation();
                void onDeleteProduct(group);
              }}
            >
              <Trash2 className="h-3 w-3 text-[#f43f5e]" />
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
    <div className="-mx-4 mb-0 border-t border-slate-200 bg-[#f8fafc] p-4 shadow-inner">
      <div className="flex flex-col gap-4 lg:flex-row">
        {/* Left Column: Marketplaces */}
        <div className="w-full shrink-0 lg:w-[168px]">
          <div className="flex flex-col gap-1 w-full" style={{ width: 168 }}>
            <div className="flex flex-col gap-1">
              <div className="text-xs font-semibold text-slate-500 mb-2 px-2">Marketplaces</div>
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
                      <div className="pl-2 shrink-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            e.stopPropagation();
                            onToggleDeleteSelection(rowId);
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer"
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
                          "flex items-center gap-2 w-full px-2 py-1.5 text-sm rounded-md transition-colors",
                          isActive
                            ? "bg-slate-100 text-slate-900 font-medium"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        )}
                      >
                        <Store className="w-4 h-4 shrink-0" />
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
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer opacity-70 hover:opacity-100 flex items-center justify-center"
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

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSetAddingMktGroupId(
                      addingMktGroupId === group.id ? null : group.id,
                    );
                  }}
                  className="flex items-center gap-2 w-full px-2 py-1.5 text-sm rounded-md transition-colors text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="flex-1 text-left truncate">Add Marketplace</span>
                </button>

                {addingMktGroupId === group.id && (
                  <div
                    className="absolute top-full left-0 mt-2 w-[240px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-2 animate-in fade-in zoom-in-95 duration-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-col gap-1">
                      <div className="px-2 py-1.5 text-[10px] font-bold uppercase text-slate-400 tracking-widest mb-1 flex justify-between items-center">
                        Escolher MKT
                        <button
                          className="hover:text-slate-950"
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
                          className="text-left px-2 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 hover:text-[#0070f3] rounded-md transition-colors"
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
        <div className="min-w-0 flex-1 pt-2">
          {group.marketplaces.map((m: any) => {
            const mktId = m.marketplace ?? m.channel;
            const isActive =
              activeMarketplace === mktId ||
              (group.marketplaces[0] === m && !activeMarketplace);

            if (!isActive) return null;

            return (
              <div key={mktId} className="flex flex-col gap-4">
                {/* The 7 Day Cards */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {m.days.map((day: any, i: number) => {
                    const isDayActive = activeDetailedDay === day.date;
                    const hasMoreAdsOrders =
                      (day.orders_with_ads || 0) > (day.total_orders || 0);

                    const cardClasses = cn(
                      "flex min-w-0 flex-col items-center justify-between rounded-xl p-2 text-center shadow-sm cursor-pointer transition-all h-32",
                      isDayActive
                        ? hasMoreAdsOrders
                          ? "bg-red-50 border-2 border-red-500"
                          : "bg-slate-50 border-2 border-purple-500"
                        : hasMoreAdsOrders
                          ? "bg-red-50 border border-red-200 hover:border-red-300"
                          : "bg-white border border-slate-200 hover:border-slate-300",
                    );

                    return (
                      <div
                        key={day.date}
                        onClick={() =>
                          setActiveDetailedDay(isDayActive ? null : day.date)
                        }
                        className={cardClasses}
                      >
                        <div>
                          <div
                            className={cn(
                              "whitespace-nowrap text-[11px] font-bold",
                              hasMoreAdsOrders
                                ? "text-red-900"
                                : "text-slate-900",
                            )}
                          >
                            <span
                              className={cn(
                                "mr-1 text-[9px] uppercase tracking-wide",
                                isDayActive
                                  ? hasMoreAdsOrders
                                    ? "text-red-600"
                                    : "text-purple-600"
                                  : "text-slate-400",
                              )}
                            >
                              {DAYS_SHORT[i]}
                            </span>
                            {formatDateLabel(day.date)}
                          </div>
                        </div>
                        <div
                          style={{
                            width: "100%",
                            borderTop: "1px solid #e2e8f0",
                            margin: "4px 0",
                            flexShrink: 0,
                          }}
                        />
                        <div className="grid grid-cols-2 w-full gap-1">
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] font-semibold uppercase text-slate-500">
                              ACOS
                            </span>
                            <span
                              className={cn(
                                "text-[11px] font-bold",
                                isDayActive
                                  ? "text-purple-600"
                                  : "text-slate-400",
                              )}
                            >
                              {formatOptionalPct(day.acos) || "--"}
                            </span>
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] font-semibold uppercase text-slate-500">
                              TACOS
                            </span>
                            <span
                              className={cn(
                                "text-[11px] font-bold",
                                isDayActive
                                  ? "text-green-600"
                                  : "text-slate-400",
                              )}
                            >
                              {formatOptionalPct(day.tacos) || "--"}
                            </span>
                          </div>
                        </div>
                        <div
                          style={{
                            width: "100%",
                            borderTop: "1px solid #e2e8f0",
                            margin: "4px 0",
                            flexShrink: 0,
                          }}
                        />
                        <button
                          type="button"
                          className={cn(
                            "whitespace-nowrap text-[10px] leading-none font-medium transition-colors",
                            isDayActive
                              ? "text-purple-600"
                              : "text-slate-500 hover:text-purple-600",
                          )}
                        >
                          {isDayActive ? "Ocultar" : "Detalhamento"}
                        </button>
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
                      <section className="bg-white rounded-xl border border-slate-200/80 shadow-sm p-4 mt-2 animate-in fade-in slide-in-from-top-2">
                        <div className="flex justify-between items-center mb-3">
                          <h2 className="text-sm font-bold text-slate-900">
                            Detalhamento - {DAYS_SHORT[dayIndex]} (
                            {formatDateLabel(activeDay.date)})
                          </h2>
                        </div>
                        <div className="grid grid-cols-8 gap-2">
                          <DailyInputCell
                            serverValue={activeDay.budget}
                            type="spent"
                            label="Investimento"
                            onCommit={(v) =>
                              onSaveDailyField(m, activeDay.date, "budget", v)
                            }
                          />
                          <DailyInputCell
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
                            serverValue={activeDay.spent}
                            type="spent"
                            label="Despesas"
                            onCommit={(v) =>
                              onSaveDailyField(m, activeDay.date, "spent", v)
                            }
                          />
                          <DailyInputCell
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
                            serverValue={activeDay.clicks}
                            type="orders"
                            label="Cliques"
                            step="1"
                            onCommit={(v) =>
                              onSaveDailyField(m, activeDay.date, "clicks", v)
                            }
                          />
                          <DailyInputCell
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
