'use client'

import React from 'react'
import {
  ChevronDown, ChevronUp, Pencil, Trash2, Store, Plus
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DailyMetricsPopover } from '@/components/modules/sales/DailyMetricsPopover'
import { DailyInputCell } from '@/components/modules/sales/DailyInputCell'
import type { AdSpendDailyGrid, AdSpendWeeklyGrid } from '@/hooks/use-ads'
import type { ProductProfileCatalogItem } from '@/hooks/use-product-profile'

import { Badge } from '@astryxdesign/core/Badge'
import {
  DAYS_SHORT, MARKETPLACE_OPTIONS, type GroupedProductRow,
  formatCurrency, formatPct, formatOptionalPct, getAcosDisplay,
  getRowId, getDailyKey, formatDateLabel, formatMarketplaceLabel,
} from './ads-utils'

interface ProductRowProps {
  group: GroupedProductRow
  isExpanded: boolean
  isDeleting: boolean
  selectedForDelete: Set<string>
  activeMarketplace: string | undefined
  addingMktGroupId: string | null
  catalogMap: Map<string, ProductProfileCatalogItem>
  mounted: boolean
  weekStartStr: string
  onToggleExpand: (id: string) => void
  onSelectMarketplace: (groupId: string, mktId: string) => void
  onToggleDeleteSelection: (rowId: string) => void
  onEditPlan: (row: AdSpendWeeklyGrid) => void
  onDeleteProduct: (group: GroupedProductRow) => void
  onDeleteSingle: (row: AdSpendWeeklyGrid) => void
  onAddMarketplace: (group: GroupedProductRow, mkt: string) => void
  onSetAddingMktGroupId: (id: string | null) => void
  onSaveDailyField: (
    row: AdSpendWeeklyGrid,
    date: string,
    field: keyof AdSpendDailyGrid,
    value: number | null
  ) => void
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
    const props = { group, isExpanded, isDeleting, selectedForDelete, activeMarketplace, addingMktGroupId, catalogMap, mounted, weekStartStr, onToggleExpand, onSelectMarketplace, onToggleDeleteSelection, onEditPlan, onDeleteProduct, onDeleteSingle, onAddMarketplace, onSetAddingMktGroupId, onSaveDailyField };
    const isEditingMode = isDeleting;

    const productBudgetUsage = group.weekly_budget > 0 ? (group.weekly_spent / group.weekly_budget) * 100 : 0

    const decisionInfo = React.useMemo(() => {
      if ((group as any).decision) {
        const d = String((group as any).decision);
        if (d === 'Escalar') return { label: 'Escalar', variant: 'green' as const };
        if (d === 'Aumentar') return { label: 'Aumentar', variant: 'blue' as const };
        if (d === 'Manter') return { label: 'Manter', variant: 'purple' as const };
        if (d === 'Reduzir') return { label: 'Reduzir', variant: 'neutral' as const };
        if (d === 'Pausar') return { label: 'Pausar', variant: 'red' as const };
        return { label: d, variant: 'neutral' as const };
      }
      const acos = group.weekly_acos || 0;
      if (productBudgetUsage >= 85 && acos > 0 && acos < 15) return { label: 'Escalar', variant: 'green' as const };
      if (acos > 0 && acos < 20) return { label: 'Aumentar', variant: 'blue' as const };
      if (acos > 0 && acos <= 30) return { label: 'Manter', variant: 'purple' as const };
      if (acos > 30 && acos <= 45) return { label: 'Reduzir', variant: 'neutral' as const };
      return { label: 'Manter', variant: 'purple' as const };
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
                            checked={group.marketplaces.every(m => selectedForDelete.has(getRowId(m)))}
                            onChange={(e) => {
                                e.stopPropagation();
                                const checked = e.target.checked;
                                group.marketplaces.forEach(m => {
                                    const rowId = getRowId(m);
                                    if ((checked && !selectedForDelete.has(rowId)) || (!checked && selectedForDelete.has(rowId))) {
                                        onToggleDeleteSelection(rowId);
                                    }
                                });
                            }}
                            className="h-4 w-4 rounded border-slate-300 bg-white text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                        />
                    )}
                    <div className="flex items-center justify-center h-6 w-6 rounded-md bg-slate-100 group-hover:bg-slate-200 transition-colors shrink-0">
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5 text-slate-500" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-500" />}
                    </div>
                    <div className="truncate">
                        <div className="text-xs font-bold text-slate-900 truncate">{group.product_name}</div>
                        <div className="text-[10px] text-slate-400 font-mono tracking-wide mt-0.5">
                            {group.marketplaces.length} MKTPS | {group.member_skus.length > 0 ? group.member_skus.map(sku => catalogMap.get(sku)?.erp_name || sku).join(' / ') : group.product_sku}
                        </div>
                    </div>
                </div>
                <div className="col-span-1 flex items-center justify-start">
                    <Badge label={decisionInfo.label} variant={decisionInfo.variant} />
                </div>
                <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-slate-500">
                    {formatCurrency(group.weekly_budget)}
                </div>
                <div className="col-span-1 text-right text-xs font-mono tabular-nums font-bold text-slate-900">
                    {formatCurrency(group.weekly_spent)}
                </div>
                <div className="col-span-1 text-right">
                    <span className={cn(
                        'text-xs font-mono tabular-nums font-bold',
                        productBudgetUsage >= 100 ? 'text-[#f43f5e]' : productBudgetUsage > 80 ? 'text-[#f5a623]' : 'text-slate-500'
                    )}>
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
                        <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-slate-100 transition-opacity" onClick={(e) => { e.stopPropagation(); onEditPlan(group.marketplaces[0]); }}><Pencil className="h-3 w-3 text-slate-400" /></Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100 hover:bg-rose-50 transition-opacity" onClick={(e) => { e.stopPropagation(); void onDeleteProduct(group); }}><Trash2 className="h-3 w-3 text-[#f43f5e]" /></Button>
                    </div>
                </div>
            </div>

                          {isExpanded && <ProductRowExpanded {...props} />}
                                  {/* Horizontal Tabs for Marketplaces */}
                                  <div className="flex flex-wrap items-center gap-2">
                                      {group.marketplaces.map((m: any) => {
                                          const mktId = m.marketplace ?? m.channel;
                                          const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);
                                          const rowId = getRowId(m);
                                          const isSelected = selectedForDelete.has(rowId);
                                          return (
                                              <button
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); onSelectMarketplace(group.id, mktId); }}
                                                  className={cn(
                                                      "flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold transition-all",
                                                      isActive
                                                          ? "bg-white border-slate-200 text-slate-900 shadow-sm"
                                                          : "bg-transparent border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                                  )}
                                              >
                                                  {isDeleting && (
                                                      <input
                                                          type="checkbox"
                                                          checked={isSelected}
                                                          onChange={(e) => {
                                                              e.stopPropagation();
                                                              onToggleDeleteSelection(rowId);
                                                          }}
                                                          className="h-3.5 w-3.5 rounded border-slate-300 bg-white text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                                      />
                                                  )}
                                                  <Store className="h-4 w-4 shrink-0" />
                                                  {formatMarketplaceLabel(mktId)}
                                              </button>
                                          )
                                      })}

                                      <div className="relative">
                                          <button
                                              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-widest hover:border-[#0070f3] hover:text-[#0070f3] hover:bg-[#0070f3]/5 transition-all"
                                              onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                                          >
                                              <Plus className="h-4 w-4" /> Add Marketplace
                                          </button>

                                          {addingMktGroupId === group.id && (
                                              <div
                                                  className="absolute top-full left-0 mt-2 w-[200px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-2 animate-in fade-in zoom-in-95 duration-100"
                                                  onClick={(e) => e.stopPropagation()}
                                              >
                                                  <div className="flex flex-col gap-1">
                                                      <div className="px-2 py-1.5 text-[10px] font-bold uppercase text-slate-400 tracking-widest mb-1 flex justify-between items-center">
                                                          Escolher MKT
                                                          <button className="hover:text-slate-950" onClick={() => onSetAddingMktGroupId(null)}>✕</button>
                                                      </div>
                                                      {MARKETPLACE_OPTIONS.filter(mkt => !group.marketplaces.some((m: any) => (m.marketplace ?? m.channel) === mkt.value)).map((mkt) => (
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

                                  {/* Daily Execution Grid */}
                                  {group.marketplaces.map((m: any) => {
                                      const mktId = m.marketplace ?? m.channel;
                                      const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);

                                      if (!isActive) return null;

                                      return (
                                          <div key={mktId} className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
                                              {/* MARKETPLACE METRICS */}
                                              <div className="flex items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                                                  <div className="grid grid-cols-7 gap-6 flex-1">
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Orçamento</div>
                                                          <div className="text-sm font-mono tabular-nums font-bold text-slate-900">{formatCurrency(m.weekly_budget)}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Gasto</div>
                                                          <div className="text-sm font-mono tabular-nums font-bold text-slate-900">{formatCurrency(m.weekly_spent)}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Ads (Peds)</div>
                                                          <div className="text-sm font-mono tabular-nums font-bold text-slate-900">{m.total_orders_with_ads || 0}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Total (Peds)</div>
                                                          <div className="text-sm font-mono tabular-nums font-bold text-slate-900">{m.total_orders || 0}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Margem</div>
                                                          <div className={cn("text-sm font-mono tabular-nums font-bold", m.weekly_real_margin && m.weekly_real_margin < 0 ? "text-rose-600" : "text-emerald-600")}>
                                                              {m.weekly_real_margin !== undefined && m.weekly_real_margin !== null ? formatPct(m.weekly_real_margin) : '--'}
                                                          </div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">ACOS</div>
                                                          <div className="text-sm font-mono tabular-nums font-bold text-[#0070f3]">{(m.weekly_acos && m.weekly_acos > 0) ? formatPct(m.weekly_acos) : '--'}</div>
                                                      </div>
                                                      <div>
                                                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">TACOS</div>
                                                          <div className="text-sm font-mono tabular-nums font-bold text-[#4ade80]">{(m.weekly_tacos && m.weekly_tacos > 0) ? formatPct(m.weekly_tacos) : '--'}</div>
                                                      </div>
                                                  </div>
                                                  <Button
                                                      variant="ghost"
                                                      size="sm"
                                                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 h-8 flex gap-1 items-center font-bold text-xs transition-colors"
                                                      onClick={(e) => { e.stopPropagation(); void onDeleteSingle(m); }}
                                                  >
                                                      <Trash2 className="h-4 w-4" />
                                                      Excluir MKT
                                                  </Button>
                                              </div>

                                              <div className="grid grid-cols-7 gap-2 items-start">
                                                  {m.days.map((day: any, i: number) => {
    return (
        <div key={day.date} className={cn("p-2 border rounded-lg space-y-2 flex flex-col", (day.spent > (day.budget ?? 0) || day.orders_with_ads > day.total_orders) ? 'border-rose-300 bg-rose-50 text-rose-900 shadow-sm' : 'border-slate-200 bg-slate-50/50 text-slate-800')}>
            <div className="text-center text-[10px] font-bold uppercase text-slate-500 border-b border-slate-100/80 pb-1 flex justify-between px-1">
                <span>{DAYS_SHORT[i]}</span>
                <span className="text-slate-400">{formatDateLabel(day.date)}</span>
            </div>

            <div className="flex flex-col gap-1.5 mt-2 mb-2">
                <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-[9px] text-slate-500 uppercase font-bold">Investimento:</span>
                    <span className={cn("font-bold", day.spent > (day.budget ?? 0) ? "text-rose-600" : "text-slate-900")}>{formatCurrency(day.spent)}</span>
                </div>
                <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-[9px] text-slate-500 uppercase font-bold">TOT (Peds):</span>
                    <span className="font-bold text-slate-900">{day.total_orders}</span>
                </div>
                <div className="mt-1 w-full flex">
                    <DailyMetricsPopover row={m} day={day} saveDailyField={onSaveDailyField} />
                </div>
            </div>

            <div className="pt-2 mt-auto border-t border-slate-100 space-y-1">
                {m.ads_category === 'CAMPANHA' ? (
                    <div className="flex justify-between items-center">
                        <span className="text-[8px] font-bold text-slate-500 uppercase">Vendas (R$)</span>
                        <span className="text-[10px] font-bold text-[#0070f3]">{formatCurrency(day.revenue)}</span>
                    </div>
                ) : (
                    <div className="flex justify-between items-center">
                        <span className="text-[8px] font-bold text-slate-500 uppercase">Ads (Peds)</span>
                        <span className={cn("text-[10px] font-bold", day.orders_with_ads > day.total_orders ? "text-rose-600" : "text-slate-900")}>{day.orders_with_ads}</span>
                    </div>
                )}
                <div className="flex justify-between items-center">
                    <span className="text-[8px] font-bold text-slate-500 uppercase">Margem</span>
                    <span className={cn("text-[10px] font-bold", m.weekly_target_margin !== undefined && m.weekly_target_margin !== null && day.tacos !== undefined && day.tacos !== null && (m.weekly_target_margin - day.tacos) < 0 ? "text-rose-600" : "text-emerald-600")}>
                        {m.weekly_target_margin !== undefined && m.weekly_target_margin !== null && day.tacos !== undefined && day.tacos !== null ? formatPct(m.weekly_target_margin - day.tacos) : '--'}
                    </span>
                </div>
                <div className="flex justify-between items-center">
                    <span className="text-[8px] font-bold text-slate-500 uppercase">ACOS</span>
                    <span className="text-[10px] font-bold text-[#0070f3]">{getAcosDisplay(day.acos, day.spent, day.orders_with_ads)}</span>
                </div>
                <div className="flex justify-between items-center">
                    <span className="text-[8px] font-bold text-slate-500 uppercase">TACOS</span>
                    <span className="text-[10px] font-bold text-[#4ade80]">{getAcosDisplay(day.tacos, day.spent, day.total_orders)}</span>
                </div>
            </div>
        </div>
    )
})}
                                              </div>
                                          </div>
                                      )
                                  })}
                      </div>
                  )

})

export const ProductRowExpanded = React.memo(function ProductRowExpanded(props: ProductRowProps) {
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

  const [activeDetailedDay, setActiveDetailedDay] = React.useState<string | null>(null);

  return (
    <div className="bg-[#f8fafc] border-t border-slate-200 p-6 shadow-inner mx-0 mb-0">
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left Column: Marketplaces */}
        <div className="w-full lg:w-[240px] shrink-0 space-y-2">
            {group.marketplaces.map((m: any) => {
                const mktId = m.marketplace ?? m.channel;
                const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);
                const rowId = getRowId(m);
                const isSelected = selectedForDelete.has(rowId);
                return (
                    <button
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        className={cn(
                            "w-full flex items-center justify-start gap-3 px-4 py-3 rounded-lg border text-sm font-bold transition-all",
                            isActive
                                ? "bg-purple-50 border-purple-100 text-purple-900 shadow-sm"
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        )}
                    >
                        {isDeleting && (
                            <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                    e.stopPropagation();
                                    onToggleDeleteSelection(rowId);
                                }}
                                className="h-4 w-4 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                            />
                        )}
                        <Store className={cn("h-5 w-5 shrink-0", isActive ? "text-purple-600" : "text-slate-400")} />
                        {formatMarketplaceLabel(mktId)}
                    </button>
                )
            })}

            <div className="relative pt-2">
                <button
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-widest hover:border-[#0070f3] hover:text-[#0070f3] hover:bg-[#0070f3]/5 transition-all bg-white"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                >
                    <Plus className="h-4 w-4" /> Add Marketplace
                </button>

                {addingMktGroupId === group.id && (
                    <div
                        className="absolute top-full left-0 mt-2 w-[240px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-2 animate-in fade-in zoom-in-95 duration-100"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex flex-col gap-1">
                            <div className="px-2 py-1.5 text-[10px] font-bold uppercase text-slate-400 tracking-widest mb-1 flex justify-between items-center">
                                Escolher MKT
                                <button className="hover:text-slate-950" onClick={() => onSetAddingMktGroupId(null)}>✕</button>
                            </div>
                            {MARKETPLACE_OPTIONS.filter(mkt => !group.marketplaces.some((m: any) => (m.marketplace ?? m.channel) === mkt.value)).map((mkt) => (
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

        {/* Right Column: Weekly Data */}
        <div className="flex-1 min-w-0">
            {group.marketplaces.map((m: any) => {
                const mktId = m.marketplace ?? m.channel;
                const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);

                if (!isActive) return null;

                return (
                    <div key={mktId} className="flex flex-col gap-4">
                        {/* The 7 Day Cards */}
                        <div className="grid grid-cols-7 gap-2">
                            {m.days.map((day: any, i: number) => {
                                const isDayActive = activeDetailedDay === day.date;
                                return (
                                    <div key={day.date} className={cn("border rounded-lg flex flex-col bg-white overflow-hidden transition-all", isDayActive ? 'ring-2 ring-purple-500 border-transparent shadow-md' : 'border-slate-200')}>
                                        <div className="p-3 text-center border-b border-slate-100 flex flex-col items-center">
                                            <span className="text-xs font-bold text-slate-700">{DAYS_SHORT[i]}</span>
                                            <span className="text-[11px] font-bold text-slate-900">{formatDateLabel(day.date)}</span>
                                        </div>
                                        <div className="p-2 flex flex-col gap-1 items-center flex-1 justify-center min-h-[60px]">
                                            <div className="flex justify-between w-full text-[9px] uppercase font-bold text-slate-400">
                                                <span className="flex-1 text-center">ACOS</span>
                                                <span className="flex-1 text-center">TACOS</span>
                                            </div>
                                            <div className="flex justify-between w-full text-xs font-bold">
                                                <span className="flex-1 text-center text-[#0070f3]">{formatOptionalPct(day.acos) || '--'}</span>
                                                <span className="flex-1 text-center text-[#4ade80]">{formatOptionalPct(day.tacos) || '--'}</span>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={() => setActiveDetailedDay(isDayActive ? null : day.date)}
                                            className="w-full text-[10px] font-bold text-slate-500 py-2 border-t border-slate-100 hover:bg-slate-50 hover:text-slate-800 transition-colors"
                                        >
                                            {isDayActive ? 'Ocultar' : 'Detalhamento'}
                                        </button>
                                    </div>
                                )
                            })}
                        </div>

                        {/* Detailed Pane */}
                        {activeDetailedDay && m.days.find((d:any) => d.date === activeDetailedDay) && (() => {
                            const activeDay = m.days.find((d:any) => d.date === activeDetailedDay);
                            const dayIndex = m.days.findIndex((d:any) => d.date === activeDetailedDay);
                            return (
                                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm animate-in fade-in slide-in-from-top-2">
                                    <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-100">
                                        <h4 className="text-sm font-bold text-slate-800">
                                            Detalhamento - {DAYS_SHORT[dayIndex]} ({formatDateLabel(activeDay.date)})
                                        </h4>
                                        <button onClick={() => setActiveDetailedDay(null)} className="text-xs text-slate-500 hover:text-slate-700 font-medium">
                                            Ocultar Detalhamento
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-4">
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Investimento</label>
                                            <DailyInputCell serverValue={activeDay.budget} type="spent" label="Investimento" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'budget', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Total Pedidos</label>
                                            <DailyInputCell serverValue={activeDay.total_orders} type="orders" label="Total Pedidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'total_orders', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Despesas</label>
                                            <DailyInputCell serverValue={activeDay.spent} type="spent" label="Despesas" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'spent', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Itens Vendidos</label>
                                            <DailyInputCell serverValue={activeDay.items_sold} type="orders" label="Itens Vendidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'items_sold', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Impressões</label>
                                            <DailyInputCell serverValue={activeDay.impressions} type="orders" label="Impressões" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'impressions', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Cliques</label>
                                            <DailyInputCell serverValue={activeDay.clicks} type="orders" label="Cliques" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'clicks', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Carrinho</label>
                                            <DailyInputCell serverValue={activeDay.add_to_cart} type="orders" label="Carrinho" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'add_to_cart', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Pedidos Ads</label>
                                            <DailyInputCell serverValue={activeDay.orders_with_ads} type="orders" label="Pedidos Ads" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'orders_with_ads', v)} />
                                        </div>
                                    </div>
                                </div>
                            )
                        })()}
                    </div>
                )
            })}
        </div>
      </div>
    </div>
  )
})
