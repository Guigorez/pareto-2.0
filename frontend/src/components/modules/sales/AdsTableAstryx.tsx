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
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ManageDecisionsModal } from "@/components/modules/sales/ManageDecisionsModal";
import { AiDecisionSuggestionsModal } from "@/components/modules/marketing/AiDecisionSuggestionsModal";
import { useDecisionTags } from "@/hooks/use-decision-tags";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import { getMonday } from "./ads-utils";

export interface AdsItem extends Record<string, unknown> {
  id: string;
  category: string;
  product: string;
  sku: string;
  image_url?: string | null;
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
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);
  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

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

  const totalItems = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRows = filteredData.slice(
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
    <div className="bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
      {/* Top Toolbar */}
      <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3.5 bg-card">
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
              className="h-8 px-3 text-xs bg-background border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full"
            />
          </div>

          {/* Week selector */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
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
            onClick={() => setIsAiModalOpen(true)}
            className="h-8 gap-1.5 px-3 text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 shadow-2xs rounded-lg cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Análise
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsDecisionsModalOpen(true)}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Ação
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onImportCsv}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Importar
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onExportExcel}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Exportar
          </Button>

          <div className="relative">
            <div className="flex items-center">
              <Button
                size="sm"
                onClick={onNewPlan}
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-foreground text-background hover:bg-foreground/90 rounded-lg shadow-2xs cursor-pointer"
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
            <tr className="border-b border-border text-muted-foreground font-medium">
              <th className="px-4 py-3.5 select-none">
                <div className="flex items-center gap-1">
                  <span>Produto / SKU</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>Ação</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>Campanha</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Orçamento</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Gasto Ads</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Pedidos Ads</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-right">
                <div className="flex items-center justify-end gap-1">
                  <span>Total Ped.</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>ACOS Médio</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 select-none text-center">
                <div className="flex items-center justify-center gap-1">
                  <span>TACOS Médio</span>
                  <ChevronsUpDown className="w-3 h-3 text-muted-foreground/60" />
                </div>
              </th>
              <th className="px-4 py-3.5 w-12 text-center"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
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

              const isSelected = selectedRows.includes(item.id);

              return (
                <tr
                  key={item.id}
                  className={cn(
                    "transition-colors hover:bg-muted/40 group",
                    isSelected && "bg-muted/30",
                  )}
                >
                  {/* Produto / SKU */}
                  <td className="px-4 py-3.5">
                    {item.isDailyRow ? (
                      <div className="pl-7">
                        <span className="text-xs font-semibold text-muted-foreground">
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
                          className="bg-transparent border-none cursor-pointer flex items-center p-0 text-muted-foreground hover:text-foreground transition-colors"
                        >
                          {item.isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {/* Product Thumbnail with Hover Preview */}
                        <div className="relative group/thumb shrink-0">
                          <div className="w-11 h-11 rounded-lg overflow-hidden bg-card border border-border shadow-2xs flex items-center justify-center cursor-pointer transition-all hover:border-border/80">
                            {item.image_url ? (
                              <img
                                src={item.image_url as string}
                                alt={item.product as string}
                                className="w-full h-full object-contain p-0.5 transition-transform duration-200 group-hover/thumb:scale-110"
                                onError={(e) => {
                                  (e.currentTarget as HTMLElement).style.display = "none";
                                }}
                              />
                            ) : (
                              <Package className="w-5 h-5 text-muted-foreground" />
                            )}
                          </div>

                          {/* Magnified Hover Card */}
                          {item.image_url && (
                            <div className="absolute left-14 top-1/2 -translate-y-1/2 z-50 pointer-events-none opacity-0 scale-90 group-hover/thumb:opacity-100 group-hover/thumb:scale-100 transition-all duration-150 ease-out origin-left">
                              <div className="w-48 h-48 rounded-xl bg-popover border border-border shadow-2xl p-2.5 flex flex-col items-center justify-center">
                                <img
                                  src={item.image_url as string}
                                  alt={item.product as string}
                                  className="w-full h-full object-contain"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Name */}
                        <div className="min-w-0 max-w-[240px] sm:max-w-[340px]">
                          <span 
                            onClick={() => onToggleExpand?.(item.id)}
                            className="text-xs md:text-sm font-semibold text-foreground truncate block hover:underline cursor-pointer"
                          >
                            {item.product as string}
                          </span>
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

                  {/* Campanha */}
                  <td className="px-4 py-3.5 text-center">
                    {!item.isDailyRow && (
                      <span className="text-xs font-normal text-muted-foreground truncate block">
                        {item.category as string}
                      </span>
                    )}
                  </td>

                  {/* Orçamento */}
                  <td className="px-4 py-3.5 font-medium text-foreground text-xs font-mono text-right">
                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.budget as number)}
                  </td>

                  {/* Gasto Ads */}
                  <td className="px-4 py-3.5 font-semibold text-foreground text-xs font-mono text-right">
                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.spent as number)}
                  </td>

                  {/* Pedidos Ads */}
                  <td className="px-4 py-3.5 font-bold text-foreground text-xs font-mono text-right">
                    {item.ads as number}
                  </td>

                  {/* Total Pedidos */}
                  <td className="px-4 py-3.5 font-medium text-foreground/90 text-xs font-mono text-right">
                    {item.isDailyRow ? "-" : (item.total as number)}
                  </td>

                  {/* ACOS Médio */}
                  <td className="px-4 py-3.5 text-center font-mono text-xs font-semibold text-primary">
                    {item.isDailyRow
                      ? "-"
                      : formatPct(item.acos_week as number)}
                  </td>

                  {/* TACOS Médio */}
                  <td className="px-4 py-3.5 text-center font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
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
                          className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors cursor-pointer"
                          title="Excluir produto da tabela"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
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
      <div className="px-4 py-3 border-t border-border flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground bg-card">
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
                  : "border-border bg-card text-foreground hover:bg-muted/50",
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
                          ? "border border-border bg-muted text-foreground font-bold"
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

      {/* Modals */}
      <ManageDecisionsModal
        open={isDecisionsModalOpen}
        onOpenChange={setIsDecisionsModalOpen}
      />
      <AiDecisionSuggestionsModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        grid={data}
      />
    </div>
  );
}
