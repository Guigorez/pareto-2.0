"use client";

import React, { useState, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuPortal,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ManageDecisionsModal } from "@/components/modules/sales/ManageDecisionsModal";
import { useDecisionTags } from "@/hooks/use-decision-tags";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import { getMonday } from "./ads-utils";

export interface AdsItem extends Record<string, unknown> {
  id: string;
  category: string;
  product: string;
  sku: string;
  decision: "Escalar" | "Aumentar" | "Manter" | "Reduzir" | "Pausar" | string;
  budget: number;
  spent: number;
  usage: number;
  ads: number;
  total: number;
  acos_week: number;
  tacos_week: number;
  isDailyRow?: boolean;
  isDailyRowContainer?: boolean;
  isExpanded?: boolean;
  date?: string;
  originalRow?: any;
}

const decisionVariant: Record<
  string,
  "green" | "blue" | "purple" | "red" | "neutral"
> = {
  Escalar: "green",
  Aumentar: "blue",
  Manter: "purple",
  Reduzir: "neutral",
  Pausar: "red",
};

const formatBRL = (val: number) =>
  `R$ ${Number(val || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatPct = (val: number) =>
  `${Number(val || 0)
    .toFixed(1)
    .replace(".", ",")}%`;

export interface AdsTableAstryxProps {
  data: AdsItem[];
  currentMonday: Date;
  onNextWeek: () => void;
  onPreviousWeek: () => void;
  onSelectWeek?: (date: Date) => void;
  onExportExcel: () => void;
  onImportCsv: () => void;
  onNewPlan: () => void;
  onBatchDelete: () => void;
  onToggleExpand?: (id: string) => void;
  renderExpandedRow?: (item: AdsItem) => React.ReactNode;
  onDeleteProduct?: (item: AdsItem) => void;
  isDeleting?: boolean;
  onToggleDeleteMode?: () => void;
}

// Marker to identify group-header rows
const IS_GROUP_HEADER = "__isGroupHeader";

export default function AdsTableAstryx({
  data,
  currentMonday,
  onNextWeek,
  onPreviousWeek,
  onSelectWeek,
  onExportExcel,
  onImportCsv,
  onNewPlan,
  onBatchDelete,
  onToggleExpand,
  renderExpandedRow,
  onDeleteProduct,
  isDeleting,
  onToggleDeleteMode,
}: AdsTableAstryxProps) {
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    new Set(),
  );
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);
  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);

  // Pagination & selection state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isPageSizeDropdownOpen, setIsPageSizeDropdownOpen] = useState(false);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  const { tags } = useDecisionTags();

  const weekEnd = useMemo(() => {
    const end = new Date(currentMonday);
    end.setDate(end.getDate() + 6);
    return end;
  }, [currentMonday]);

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      let matches = true;
      if (filters["product"]) {
        const productVal = String(item.product || "").toLowerCase();
        const skuVal = String(item.sku || "").toLowerCase();
        const searchVal = String(filters["product"]).toLowerCase();
        if (!productVal.includes(searchVal) && !skuVal.includes(searchVal)) {
          matches = false;
        }
      }
      if (filters["decision"]) {
        const decisions = Array.isArray(filters["decision"])
          ? filters["decision"]
          : [filters["decision"]];
        if (decisions.length > 0) {
          const itemDecision = (item.decision as string) || "Manter";
          if (!decisions.includes(itemDecision)) {
            matches = false;
          }
        }
      }
      return matches;
    });
  }, [data, filters]);

  // Pre-compute totals per group and inject group-header rows
  const dataWithGroupHeaders = useMemo(() => {
    const groups = new Map<string, AdsItem[]>();
    for (const item of filteredData) {
      const bucket = groups.get(item.category);
      if (bucket) bucket.push(item);
      else groups.set(item.category, [item]);
    }

    const rows: AdsItem[] = [];
    for (const [groupKey, items] of groups) {
      const budget = items.reduce((acc, i) => acc + i.budget, 0);
      const spent = items.reduce((acc, i) => acc + i.spent, 0);
      const ads = items.reduce((acc, i) => acc + i.ads, 0);
      const total = items.reduce((acc, i) => acc + i.total, 0);
      const usage = budget > 0 ? (spent / budget) * 100 : 0;

      const totalAdsRevenue = items.reduce((acc, i) => {
        const rev =
          i.acos_week && i.acos_week > 0 ? i.spent / (i.acos_week / 100) : 0;
        return acc + rev;
      }, 0);

      const totalGrossRevenue = items.reduce((acc, i) => {
        const rev =
          i.tacos_week && i.tacos_week > 0 ? i.spent / (i.tacos_week / 100) : 0;
        return acc + rev;
      }, 0);

      const acos = totalAdsRevenue > 0 ? (spent / totalAdsRevenue) * 100 : 0;
      const tacos =
        totalGrossRevenue > 0 ? (spent / totalGrossRevenue) * 100 : 0;

      // Group header row
      const headerRow: AdsItem = {
        id: `__group_${groupKey}`,
        [IS_GROUP_HEADER]: true,
        __count: items.length,
        category: groupKey,
        product: groupKey,
        sku: "",
        decision: "",
        budget,
        spent,
        usage,
        ads,
        total,
        acos_week: acos,
        tacos_week: tacos,
      };

      rows.push(headerRow);
      if (!collapsedGroups.has(groupKey)) {
        rows.push(...items);
      }
    }
    return rows;
  }, [filteredData, collapsedGroups]);

  const totalItems = dataWithGroupHeaders.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRows = dataWithGroupHeaders.slice(
    startIndex,
    startIndex + pageSize,
  );

  const toggleSelectRow = (id: string) => {
    setSelectedRows((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedRows.length === paginatedRows.length) {
      setSelectedRows([]);
    } else {
      setSelectedRows(paginatedRows.map((r) => r.id));
    }
  };

  return (
    <div className="bg-white border border-border rounded-lg overflow-hidden shadow-2xs">
      {/* Top Toolbar */}
      <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3.5 bg-white">
        {/* Left: Search input & Week Dropdown */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-64 sm:w-80">
            <Input
              placeholder="Filtrar campanhas ou produtos..."
              value={filters["product"] || ""}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, product: e.target.value }));
                setCurrentPage(1);
              }}
              className="h-8 px-3 text-xs bg-white border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full"
            />
          </div>

          {/* Week selector */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                {`${currentMonday.toLocaleDateString("pt-BR")} - ${weekEnd.toLocaleDateString("pt-BR")}`}
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {(() => {
                const todayMonday = getMonday(new Date());
                const formatRange = (monday: Date) => {
                  const sunday = new Date(monday);
                  sunday.setDate(sunday.getDate() + 6);
                  return `${monday.toLocaleDateString("pt-BR")} - ${sunday.toLocaleDateString("pt-BR")}`;
                };

                const dates = [
                  new Date(todayMonday.getTime() - 7 * 3 * 24 * 60 * 60 * 1000), // -3
                  new Date(todayMonday.getTime() - 7 * 2 * 24 * 60 * 60 * 1000), // -2
                  new Date(todayMonday.getTime() - 7 * 1 * 24 * 60 * 60 * 1000), // -1
                  todayMonday, // atual
                  new Date(todayMonday.getTime() + 7 * 1 * 24 * 60 * 60 * 1000), // +1
                ];

                const historyDates = Array.from(
                  { length: 52 },
                  (_, i) =>
                    new Date(
                      todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000,
                    ),
                );

                const groupedHistory: Record<number, Record<string, Date[]>> =
                  {};
                historyDates.forEach((date) => {
                  const year = date.getFullYear();
                  const month = date.toLocaleDateString("pt-BR", {
                    month: "long",
                  });
                  const monthCap =
                    month.charAt(0).toUpperCase() + month.slice(1);

                  if (!groupedHistory[year]) groupedHistory[year] = {};
                  if (!groupedHistory[year][monthCap])
                    groupedHistory[year][monthCap] = [];
                  groupedHistory[year][monthCap].push(date);
                });

                return (
                  <>
                    {dates.map((date, idx) => (
                      <DropdownMenuItem
                        key={idx}
                        onClick={() => onSelectWeek && onSelectWeek(date)}
                      >
                        <span
                          style={{
                            fontWeight:
                              currentMonday.getTime() === date.getTime()
                                ? "bold"
                                : "normal",
                          }}
                        >
                          {formatRange(date)}
                        </span>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>Histórico</DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent>
                          {Object.entries(groupedHistory).map(
                            ([year, months]) => (
                              <DropdownMenuSub key={year}>
                                <DropdownMenuSubTrigger>
                                  {year}
                                </DropdownMenuSubTrigger>
                                <DropdownMenuPortal>
                                  <DropdownMenuSubContent>
                                    {Object.entries(months).map(
                                      ([month, monthDates]) => (
                                        <DropdownMenuSub key={month}>
                                          <DropdownMenuSubTrigger>
                                            {month}
                                          </DropdownMenuSubTrigger>
                                          <DropdownMenuPortal>
                                            <DropdownMenuSubContent>
                                              {monthDates.map((date, idx) => (
                                                <DropdownMenuItem
                                                  key={idx}
                                                  onClick={() =>
                                                    onSelectWeek &&
                                                    onSelectWeek(date)
                                                  }
                                                >
                                                  <span
                                                    style={{
                                                      fontWeight:
                                                        currentMonday.getTime() ===
                                                        date.getTime()
                                                          ? "bold"
                                                          : "normal",
                                                    }}
                                                  >
                                                    {formatRange(date)}
                                                  </span>
                                                </DropdownMenuItem>
                                              ))}
                                            </DropdownMenuSubContent>
                                          </DropdownMenuPortal>
                                        </DropdownMenuSub>
                                      ),
                                    )}
                                  </DropdownMenuSubContent>
                                </DropdownMenuPortal>
                              </DropdownMenuSub>
                            ),
                          )}
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                  </>
                );
              })()}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsDecisionsModalOpen(true)}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Decisão
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onImportCsv}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Importar
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onExportExcel}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Exportar
          </Button>

          <div className="relative">
            <div className="flex items-center">
              <Button
                size="sm"
                onClick={onNewPlan}
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg shadow-2xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo Planejamento
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-border text-slate-600 font-medium">
              <th className="px-4 py-3.5 w-10 text-center">
                <input
                  type="checkbox"
                  checked={
                    paginatedRows.length > 0 &&
                    selectedRows.length === paginatedRows.length
                  }
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300 text-black focus:ring-0 cursor-pointer"
                />
              </th>
              <th className="px-4 py-3.5 select-none">
                <div className="flex items-center gap-1">
                  <span>Produto / Campanha</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>Decisão</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Orçamento</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Gasto Ads</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Pedidos Ads</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Total Ped.</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>ACOS Médio</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>TACOS Médio</span>
                  <ChevronsUpDown className="w-3 h-3 text-slate-400" />
                </div>
              </th>
              <th className="px-4 py-3.5 w-12 text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedRows.map((item, idx) => {
              if (item.isDailyRowContainer && renderExpandedRow) {
                return (
                  <tr key={item.id || idx}>
                    <td colSpan={10} className="p-0">
                      {renderExpandedRow(item)}
                    </td>
                  </tr>
                );
              }

              if (item[IS_GROUP_HEADER]) {
                const isCollapsed = collapsedGroups.has(
                  item.category as string,
                );
                return (
                  <tr
                    key={item.id}
                    onClick={() => {
                      setCollapsedGroups((prev) => {
                        const next = new Set(prev);
                        next.has(item.category as string)
                          ? next.delete(item.category as string)
                          : next.add(item.category as string);
                        return next;
                      });
                    }}
                    className="cursor-pointer bg-slate-50/60 hover:bg-slate-100/70 transition-colors font-medium"
                  >
                    <td className="px-4 py-3 text-center"></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-row gap-2 items-center">
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span className="font-semibold text-xs text-slate-900">
                          {item.category as string}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono font-medium border border-slate-200">
                          {String(item.__count ?? "")}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center" />
                    <td className="px-4 py-3 font-medium text-slate-900 text-xs font-mono text-right">
                      <span className="text-slate-400 font-normal mr-1">R$</span>
                      {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.budget as number)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 text-xs font-mono text-right">
                      <span className="text-slate-400 font-normal mr-1">R$</span>
                      {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.spent as number)}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 text-xs font-mono text-right">
                      {item.ads as number}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700 text-xs font-mono text-right">
                      {item.total as number}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-blue-600">
                      {formatPct(item.acos_week as number)}
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-emerald-600">
                      {formatPct(item.tacos_week as number)}
                    </td>
                    <td className="px-4 py-3 text-center"></td>
                  </tr>
                );
              }

              const isSelected = selectedRows.includes(item.id);

              return (
                <tr
                  key={item.id}
                  className={cn(
                    "transition-colors hover:bg-slate-50/70 group",
                    isSelected && "bg-slate-50/60",
                  )}
                >
                  {/* Checkbox */}
                  <td className="px-4 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectRow(item.id)}
                      className="rounded border-slate-300 text-black focus:ring-0 cursor-pointer"
                    />
                  </td>

                  {/* Produto / SKU */}
                  <td className="px-4 py-3.5">
                    {item.isDailyRow ? (
                      <div className="pl-7">
                        <span className="text-xs font-semibold text-slate-500">
                          {item.product as string}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleExpand?.(item.id);
                          }}
                          className="bg-transparent border-none cursor-pointer flex items-center p-0 text-slate-400 hover:text-slate-900"
                        >
                          {item.isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {/* Square Product Thumbnail */}
                        <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 flex items-center justify-center">
                          <Package className="w-4 h-4 text-slate-400" />
                        </div>

                        {/* Name and SKU */}
                        <div className="min-w-0 max-w-[240px] sm:max-w-[340px]">
                          <span 
                            onClick={() => onToggleExpand?.(item.id)}
                            className="text-xs md:text-sm font-semibold text-slate-900 truncate block hover:underline cursor-pointer"
                          >
                            {item.product as string}
                          </span>
                          <p className="text-[11px] font-mono text-slate-400 truncate">
                            {item.sku || "SKU não informado"}
                          </p>
                        </div>
                      </div>
                    )}
                  </td>

                  {/* Decisão */}
                  <td className="px-4 py-3.5 text-center">
                    {!item.isDailyRow && (
                      <DecisionTagSelector
                        productId={item.id as string}
                        defaultDecision={(item.decision as string) || "Manter"}
                        defaultVariant={
                          tags.find(
                            (t) =>
                              t.label.toLowerCase() ===
                              (
                                (item.decision as string) || "Manter"
                              ).toLowerCase(),
                          )?.variant ??
                          (decisionVariant[
                            (item.decision as string) || "Manter"
                          ] ?? "neutral")
                        }
                      />
                    )}
                  </td>

                  {/* Orçamento */}
                  <td className="px-4 py-3.5 font-medium text-slate-900 text-xs font-mono text-right">
                    <span className="text-slate-400 font-normal mr-1">R$</span>
                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.budget as number)}
                  </td>

                  {/* Gasto Ads */}
                  <td className="px-4 py-3.5 font-semibold text-slate-900 text-xs font-mono text-right">
                    <span className="text-slate-400 font-normal mr-1">R$</span>
                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.spent as number)}
                  </td>

                  {/* Pedidos Ads */}
                  <td className="px-4 py-3.5 font-bold text-slate-900 text-xs font-mono text-right">
                    {item.ads as number}
                  </td>

                  {/* Total Pedidos */}
                  <td className="px-4 py-3.5 font-medium text-slate-700 text-xs font-mono text-right">
                    {item.isDailyRow ? "-" : (item.total as number)}
                  </td>

                  {/* ACOS Médio */}
                  <td className="px-4 py-3.5 text-center font-mono text-xs font-semibold text-blue-600">
                    {item.isDailyRow
                      ? "-"
                      : formatPct(item.acos_week as number)}
                  </td>

                  {/* TACOS Médio */}
                  <td className="px-4 py-3.5 text-center font-mono text-xs font-semibold text-emerald-600">
                    {item.isDailyRow
                      ? "-"
                      : formatPct(item.tacos_week as number)}
                  </td>

                  {/* Action Menu ··· */}
                  <td className="px-4 py-3.5 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {onDeleteProduct ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProduct(item);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          title="Excluir produto da tabela"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="p-1.5 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Opções"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom Pagination Toolbar (Matching Inventory Table) */}
      <div className="px-4 py-3 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground bg-white">
        {/* Rows per page */}
        <div className="flex items-center gap-2">
          <span>Rows per page</span>
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPageSizeDropdownOpen(!isPageSizeDropdownOpen)}
              className={cn(
                "border px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer",
                isPageSizeDropdownOpen
                  ? "border-foreground/40 bg-muted text-foreground"
                  : "border-border bg-white text-foreground hover:bg-muted/50",
              )}
            >
              <span>{pageSize}</span>
            </button>

            {isPageSizeDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setIsPageSizeDropdownOpen(false)}
                />
                <div className="absolute left-0 bottom-full mb-1.5 w-24 bg-popover border border-border rounded-lg shadow-xl p-1 z-30 animate-in fade-in zoom-in-95 duration-150 text-popover-foreground">
                  {[5, 10, 25, 50].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setPageSize(size);
                        setCurrentPage(1);
                        setIsPageSizeDropdownOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-popover-foreground hover:bg-muted rounded-md transition-colors select-none cursor-pointer"
                    >
                      <span>{size}</span>
                      {pageSize === size && (
                        <Check className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Pagination info and buttons */}
        <div className="flex items-center gap-3">
          <span>
            {totalItems > 0
              ? `${startIndex + 1} - ${Math.min(startIndex + pageSize, totalItems)} of ${totalItems}`
              : "0 of 0"}
          </span>

          <div className="flex items-center gap-1">
            {/* Prev button */}
            <button
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Página anterior"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {/* Page numbers */}
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(
                (page) =>
                  page === 1 ||
                  page === totalPages ||
                  Math.abs(page - currentPage) <= 1,
              )
              .map((page, idx, arr) => {
                const prev = arr[idx - 1];
                const showEllipsis = prev && page - prev > 1;

                return (
                  <React.Fragment key={page}>
                    {showEllipsis && (
                      <span className="px-1 text-muted-foreground">...</span>
                    )}
                    <button
                      onClick={() => setCurrentPage(page)}
                      className={cn(
                        "w-7 h-7 flex items-center justify-center rounded-lg text-xs font-medium transition-colors",
                        currentPage === page
                          ? "border border-border bg-slate-100 text-foreground font-bold"
                          : "border border-transparent hover:bg-muted/50 text-muted-foreground",
                      )}
                    >
                      {page}
                    </button>
                  </React.Fragment>
                );
              })}

            {/* Next button */}
            <button
              onClick={() =>
                setCurrentPage((prev) => Math.min(prev + 1, totalPages))
              }
              disabled={currentPage >= totalPages}
              className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Próxima página"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Modal */}
      <ManageDecisionsModal
        open={isDecisionsModalOpen}
        onOpenChange={setIsDecisionsModalOpen}
      />
    </div>
  );
}
