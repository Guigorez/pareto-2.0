"use client";

import { Checkbox } from "@/components/ui/checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React from "react";
import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  Store,
  Plus,
} from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DailyInputCell } from "@/components/modules/sales/DailyInputCell";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import type { AdSpendDailyGrid, AdSpendDailySource, AdSpendWeeklyGrid } from "@/hooks/use-ads";
import type { ProductProfileCatalogItem } from "@/hooks/use-product-profile";


import {
  DAYS_SHORT,
  MARKETPLACE_OPTIONS,
  type GroupedProductRow,
  formatCurrency,
  formatPct,
  formatOptionalPct,
  getRowId,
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
        className="grid grid-cols-12 gap-4 p-4 items-center hover:bg-zinc-50/70 dark:hover:bg-zinc-900/30 cursor-pointer transition-colors group border-b border-zinc-200/80 dark:border-zinc-800/80"
        onClick={() => onToggleExpand(group.id)}
      >
        <div className="col-span-3 flex items-center gap-3 truncate">
          {isDeleting && (
            <Checkbox
              checked={group.marketplaces.every((m) =>
                selectedForDelete.has(getRowId(m)),
              )}
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={(checked) => {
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
                ? "text-rose-600 dark:text-rose-400"
                : productBudgetUsage > 80
                  ? "text-amber-600 dark:text-amber-400"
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
        <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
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
              className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-rose-500/10 transition-opacity"
              onClick={(e) => {
                e.stopPropagation();
                void onDeleteProduct(group);
              }}
            >
              <Trash2 className="h-3 w-3 text-rose-600 dark:text-rose-400" />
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
    isDeleting,
    selectedForDelete,
    activeMarketplace,
    addingMktGroupId,
    onSelectMarketplace,
    onToggleDeleteSelection,
    onDeleteSingle,
    onAddMarketplace,
    onSetAddingMktGroupId,
    onSaveDailyField,
  } = props;

  const [collapsedMarketplaces, setCollapsedMarketplaces] = React.useState<Set<string>>(() => new Set());

  return (
    <div className="border-t border-border bg-background px-3 py-2 sm:px-4">
      <div className="overflow-x-auto">
        <Table className="w-full min-w-[980px] table-fixed border-collapse text-left text-xs">
          <colgroup>
            <col className="w-[140px]" />
            <col className="w-[75px]" />
            <col className="w-[60px]" />
            <col className="w-[60px]" />
            <col className="w-[90px]" />
            <col className="w-[80px]" />
            <col className="w-[85px]" />
            <col className="w-[85px]" />
            <col className="w-[85px]" />
            <col className="w-[65px]" />
            <col className="w-[65px]" />
            <col className="w-[90px]" />
          </colgroup>
          <TableHeader>
            <TableRow className="border-b border-border/70 text-[10px] font-medium text-muted-foreground">
              <TableHead className="px-3 py-2">Marketplace</TableHead>
              <TableHead className="px-3 py-2">Dia</TableHead>
              <TableHead className="px-3 py-2">ACOS</TableHead>
              <TableHead className="px-3 py-2">TACOS</TableHead>
              <TableHead className="px-1 py-2">Investimento</TableHead>
              <TableHead className="px-1 py-2">Total pedidos</TableHead>
              <TableHead className="px-1 py-2">Despesas</TableHead>
              <TableHead className="px-1 py-2">Itens vendidos</TableHead>
              <TableHead className="px-1 py-2">Impressões</TableHead>
              <TableHead className="px-1 py-2">Cliques</TableHead>
              <TableHead className="px-1 py-2">Carrinho</TableHead>
              <TableHead className="px-1 py-2">Pedidos Ads</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/60">
            {group.marketplaces.map((m) => {
              const mktId = m.marketplace ?? m.channel;
              const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);
              const isCollapsed = collapsedMarketplaces.has(mktId);
              const rowId = getRowId(m);
              const isSelected = selectedForDelete.has(rowId);
              const visibleDayCount = isCollapsed ? 1 : m.days.length;
              const marketplaceRowSpan = Math.max(1, visibleDayCount);
              const addMarketplaceKey = `${group.id}:${mktId}`;

              const marketplaceCell = (
                <TableCell rowSpan={marketplaceRowSpan} className="align-top border-r border-border/60 px-3 py-2">
                  <div className="flex h-full flex-col items-start gap-2">
                    <div>
                      <div className="flex items-start gap-2">
                        {isDeleting && (
                          <Checkbox checked={isSelected} onCheckedChange={() => onToggleDeleteSelection(rowId)} aria-label={`Selecionar ${formatMarketplaceLabel(mktId)} para exclusão`} className="mt-0.5" />
                        )}
                        <BareButton
                          type="button"
                          aria-expanded={!isCollapsed}
                          onClick={() => {
                            setCollapsedMarketplaces((previous) => {
                              const next = new Set(previous);
                              if (next.has(mktId)) next.delete(mktId);
                              else next.add(mktId);
                              return next;
                            });
                            onSelectMarketplace(group.id, mktId);
                          }}
                          className={cn("flex min-w-0 items-center gap-1.5 text-left font-semibold transition-colors hover:text-foreground", isActive ? "text-foreground" : "text-muted-foreground")}
                        >
                          <Store className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate">{formatMarketplaceLabel(mktId)}</span>
                          <ChevronDown className={cn("size-3 shrink-0 text-muted-foreground transition-transform", !isCollapsed && "rotate-180")} />
                        </BareButton>
                        <BareButton type="button" onClick={() => onDeleteSingle(m)} aria-label={`Excluir marketplace ${formatMarketplaceLabel(mktId)}`} title="Excluir Marketplace" className="ml-auto shrink-0 rounded p-1 text-muted-foreground/70 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400">
                          <Trash2 className="size-3.5" />
                        </BareButton>
                      </div>
                    </div>
                    <div>
                      <BareButton type="button" onClick={() => onSetAddingMktGroupId(addingMktGroupId === addMarketplaceKey ? null : addMarketplaceKey)} className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground">
                        <Plus className="size-3.5" />
                        <span>Adicionar marketplace</span>
                      </BareButton>
                      {addingMktGroupId === addMarketplaceKey && (
                        <div className="mt-1 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-sm" onClick={(event) => event.stopPropagation()}>
                          <div className="mb-1 flex items-center justify-between border-b border-border px-1.5 py-1 text-[10px] font-medium text-muted-foreground">
                            Escolher canal
                            <BareButton type="button" className="hover:text-foreground" onClick={() => onSetAddingMktGroupId(null)}>×</BareButton>
                          </div>
                          <div className="flex flex-col gap-0.5">
                            {MARKETPLACE_OPTIONS.filter((option) => !group.marketplaces.some((marketplace) => (marketplace.marketplace ?? marketplace.channel) === option.value)).map((option) => (
                              <BareButton key={option.value} type="button" onClick={() => { void onAddMarketplace(group, option.value); onSetAddingMktGroupId(null); }} className="rounded-md px-1.5 py-1 text-left text-[10px] transition-colors hover:bg-muted">
                                {option.label}
                              </BareButton>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </TableCell>
              );

              if (isCollapsed || m.days.length === 0) {
                return (
                  <TableRow key={mktId} className="hover:bg-muted/20">
                    {marketplaceCell}
                    <TableCell colSpan={11} className="px-3 py-2 text-muted-foreground">{m.days.length} dias recolhidos</TableCell>
                  </TableRow>
                );
              }

              return (
                <React.Fragment key={mktId}>
                  {m.days.map((day: AdSpendDailyGrid, dayIndex: number) => {
                    const sources = day.sources?.length ? day.sources : [{ ...day, product_sku: m.product_sku }];
                    const renderEditableMetric = (field: Exclude<keyof AdSpendDailySource, "product_sku">, label: string, type: "spent" | "orders") => (
                      <div className="flex min-w-0 flex-col gap-1">
                        {sources.map((source) => (
                          <div key={`${source.product_sku}-${field}`} className="min-w-0">
                            {sources.length > 1 && <span className="mb-0.5 block truncate text-[9px] leading-3 text-muted-foreground">{source.product_sku}</span>}
                            <DailyInputCell
                              compact
                              serverValue={source[field]}
                              type={type}
                              label={label}
                              step={type === "orders" ? "1" : "0.01"}
                              title={`${label} · SKU ${source.product_sku} · clique para editar`}
                              onCommit={(value) => onSaveDailyField({ ...m, product_sku: source.product_sku }, day.date, field, value)}
                            />
                          </div>
                        ))}
                      </div>
                    );
                    return (
                      <React.Fragment key={day.date}>
                        <TableRow className="transition-colors hover:bg-muted/25">
                          {dayIndex === 0 && marketplaceCell}
                          <TableCell className="border-r border-border/40 px-3 py-2 font-medium text-foreground">{DAYS_SHORT[dayIndex]} <span className="ml-1 font-mono text-[11px] font-normal tabular-nums text-muted-foreground">{formatDateLabel(day.date)}</span></TableCell>
                          <TableCell className="border-r border-border/40 px-3 py-2 font-mono tabular-nums text-foreground">{formatOptionalPct(day.acos) || "--"}</TableCell>
                          <TableCell className="border-r border-border/40 px-3 py-2 font-mono tabular-nums text-foreground">{formatOptionalPct(day.tacos) || "--"}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("budget", "Investimento", "spent")}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("total_orders", "Total pedidos", "orders")}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("spent", "Despesas", "spent")}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("items_sold", "Itens vendidos", "orders")}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("impressions", "Impressões", "orders")}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("clicks", "Cliques", "orders")}</TableCell>
                          <TableCell className="border-r border-border/40 px-1 py-1">{renderEditableMetric("add_to_cart", "Carrinho", "orders")}</TableCell>
                          <TableCell className="px-1 py-1">{renderEditableMetric("orders_with_ads", "Pedidos Ads", "orders")}</TableCell>
                        </TableRow>
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>

    </div>
  );
});
