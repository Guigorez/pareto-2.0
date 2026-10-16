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
  DropdownMenuActionHeader,
} from "@/components/ui/dropdown-menu";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  History,
  MoreHorizontal,
  Package,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ManageDecisionsModal } from "@/components/modules/sales/ManageDecisionsModal";
import { AiDecisionSuggestionsModal } from "@/components/modules/marketing/AiDecisionSuggestionsModal";
import { useDecisionTags } from "@/hooks/use-decision-tags";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import { DataTablePagination } from "@/components/ui/pagination";
import { SortArrow } from "@/components/ui/sort-arrow";
import { getMonday } from "./ads-utils";

export type AdsSortField =
  | "product"
  | "decision"
  | "category"
  | "budget"
  | "spent"
  | "ads"
  | "total"
  | "acos_week"
  | "tacos_week";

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
  acos_week: number | null;
  tacos_week: number | null;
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

  // Sorting, pagination & selection state
  const [sortField, setSortField] = useState<AdsSortField | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedRows, setSelectedRows] = useState<string[]>([]);

  const handleSort = (field: AdsSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(
        field === "product" || field === "decision" || field === "category"
          ? "asc"
          : "desc",
      );
    }
    setCurrentPage(1);
  };

  const { tags } = useDecisionTags();

  const weekEnd = useMemo(() => {
    const end = new Date(currentMonday);
    end.setDate(end.getDate() + 6);
    return end;
  }, [currentMonday]);

  const filteredAndSortedParents = useMemo(() => {
    const parents = data.filter((item) => !item.isDailyRowContainer);

    const filtered = parents.filter((item) => {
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

    if (!sortField) {
      return filtered;
    }

    return [...filtered].sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === "product") {
        aVal = a.product || a.sku || "";
        bVal = b.product || b.sku || "";
      }

      if (typeof aVal === "string" || typeof bVal === "string") {
        const strA = String(aVal || "");
        const strB = String(bVal || "");
        const cmp = strA.localeCompare(strB, "pt-BR", { numeric: true, sensitivity: "base" });
        return sortDirection === "asc" ? cmp : -cmp;
      }

      const numA = Number(aVal ?? 0);
      const numB = Number(bVal ?? 0);
      return sortDirection === "asc" ? numA - numB : numB - numA;
    });
  }, [data, filters, sortField, sortDirection]);

  const totalItems = filteredAndSortedParents.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedParents = filteredAndSortedParents.slice(
    startIndex,
    startIndex + pageSize,
  );

  const paginatedRows = useMemo(() => {
    const rows: AdsItem[] = [];
    const containerMap = new Map<string, AdsItem>();
    for (const item of data) {
      if (item.isDailyRowContainer) {
        containerMap.set(item.id, item);
        if (item.originalRow?.id) {
          containerMap.set(`${item.originalRow.id}-days-container`, item);
        }
      }
    }

    for (const parent of paginatedParents) {
      rows.push(parent);
      if (parent.isExpanded) {
        const container =
          containerMap.get(`${parent.id}-days-container`) ||
          containerMap.get(parent.id) || {
            id: `${parent.id}-days-container`,
            category: parent.category,
            product: "",
            sku: "",
            image_url: parent.image_url,
            decision: "",
            budget: 0,
            spent: 0,
            usage: 0,
            ads: 0,
            total: 0,
            acos_week: 0,
            tacos_week: 0,
            isDailyRowContainer: true,
            originalRow: parent.originalRow,
          };
        rows.push(container);
      }
    }
    return rows;
  }, [data, paginatedParents]);

  const toggleSelectRow = (id: string) => {
    setSelectedRows((prev) =>
      prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedRows.length === paginatedParents.length) {
      setSelectedRows([]);
    } else {
      setSelectedRows(paginatedParents.map((r) => r.id));
    }
  };

  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden">
      {/* Top Toolbar */}
      <div data-slot="table-toolbar" className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3.5 bg-card">
        {/* Left: Search input & Week Dropdown */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-64 sm:w-80">
            <Input
              size="sm"
              placeholder="Filtrar campanhas ou produtos..."
              value={filters["product"] || ""}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, product: e.target.value }));
                setCurrentPage(1);
              }}
              className="h-8 px-3 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground w-full"
            />
          </div>

          {/* Week selector */}
          <DropdownMenu>
            {(() => {
              const todayMonday = getMonday(new Date());
              const isCurrentWeekSelected = currentMonday.getTime() === todayMonday.getTime();
              const formatRange = (monday: Date) => {
                const sunday = new Date(monday);
                sunday.setDate(sunday.getDate() + 6);
                return `${monday.toLocaleDateString("pt-BR")} – ${sunday.toLocaleDateString("pt-BR")}`;
              };

              const dates = [
                { date: new Date(todayMonday.getTime() - 7 * 3 * 24 * 60 * 60 * 1000), label: "-3 sem", isCurrent: false },
                { date: new Date(todayMonday.getTime() - 7 * 2 * 24 * 60 * 60 * 1000), label: "-2 sem", isCurrent: false },
                { date: new Date(todayMonday.getTime() - 7 * 1 * 24 * 60 * 60 * 1000), label: "Passada", isCurrent: false },
                { date: todayMonday, label: "Atual", isCurrent: true },
                { date: new Date(todayMonday.getTime() + 7 * 1 * 24 * 60 * 60 * 1000), label: "+1 sem", isCurrent: false },
              ];

              const historyDates = Array.from(
                { length: 52 },
                (_, i) =>
                  new Date(
                    todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000,
                  ),
              );

              const groupedHistory: Record<number, Record<string, Date[]>> = {};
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
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className={cn(
                        "h-8 gap-2 px-2.5 text-xs font-medium border rounded-lg cursor-pointer transition-colors shrink-0",
                        isCurrentWeekSelected
                          ? "bg-card border-border text-foreground hover:bg-muted/40"
                          : "bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-500/15"
                      )}
                    >
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {`${currentMonday.toLocaleDateString("pt-BR")} – ${weekEnd.toLocaleDateString("pt-BR")}`}
                      </span>
                      {isCurrentWeekSelected ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Atual
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Histórico
                        </span>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/80 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="start" className="w-[310px] p-1.5">
                    <DropdownMenuActionHeader className="px-2 py-1.5 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground flex items-center justify-between border-b border-border mb-1">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        Período de Análise
                      </span>
                      {!isCurrentWeekSelected && (
                        <button
                          type="button"
                          onClick={() => onSelectWeek && onSelectWeek(todayMonday)}
                          className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer normal-case tracking-normal"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Ir para Atual
                        </button>
                      )}
                    </DropdownMenuActionHeader>

                    <div className="space-y-0.5">
                      {dates.map(({ date, label, isCurrent }, idx) => {
                        const isSelected = currentMonday.getTime() === date.getTime();
                        return (
                          <DropdownMenuItem
                            key={idx}
                            onClick={() => onSelectWeek && onSelectWeek(date)}
                            data-selected={isSelected}
                            className={cn(
                              "flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors font-mono text-xs tabular-nums",
                              isSelected
                                ? "bg-muted text-foreground font-semibold"
                                : "text-foreground hover:bg-muted/50"
                            )}
                          >
                            <span className="font-medium text-foreground tracking-tight">
                              {formatRange(date)}
                            </span>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={cn(
                                  "inline-flex items-center justify-center text-[10px] font-sans font-medium px-1.5 py-0.5 rounded",
                                  isCurrent
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                                    : "bg-muted text-muted-foreground border border-border"
                                )}
                              >
                                {label}
                              </span>
                            </div>
                          </DropdownMenuItem>
                        );
                      })}
                    </div>

                    <DropdownMenuSeparator className="my-1.5" />

                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger className="gap-2 text-xs py-2 px-2.5 font-sans">
                        <History className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span className="flex-1 text-left font-medium">Histórico Completo</span>
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent className="w-36 p-1">
                          {Object.entries(groupedHistory).map(([year, months]) => (
                            <DropdownMenuSub key={year}>
                              <DropdownMenuSubTrigger className="text-xs py-1.5 font-mono">
                                {year}
                              </DropdownMenuSubTrigger>
                              <DropdownMenuPortal>
                                <DropdownMenuSubContent className="w-36 p-1 max-h-80 overflow-y-auto">
                                  {Object.entries(months).map(([month, monthDates]) => (
                                    <DropdownMenuSub key={month}>
                                      <DropdownMenuSubTrigger className="text-xs py-1.5">
                                        {month}
                                      </DropdownMenuSubTrigger>
                                      <DropdownMenuPortal>
                                        <DropdownMenuSubContent className="w-56 p-1 max-h-80 overflow-y-auto">
                                          {monthDates.map((date, idx) => {
                                            const isSelected = currentMonday.getTime() === date.getTime();
                                            return (
                                              <DropdownMenuItem
                                                key={idx}
                                                onClick={() => onSelectWeek && onSelectWeek(date)}
                                                className={cn(
                                                  "flex items-center justify-between px-2.5 py-1.5 text-xs font-mono tabular-nums cursor-pointer rounded-md",
                                                  isSelected
                                                    ? "bg-muted text-foreground font-semibold"
                                                    : "text-foreground hover:bg-muted/50"
                                                )}
                                              >
                                                <span>{formatRange(date)}</span>
                                              </DropdownMenuItem>
                                            );
                                          })}
                                        </DropdownMenuSubContent>
                                      </DropdownMenuPortal>
                                    </DropdownMenuSub>
                                  ))}
                                </DropdownMenuSubContent>
                              </DropdownMenuPortal>
                            </DropdownMenuSub>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                  </DropdownMenuContent>
                </>
              );
            })()}
          </DropdownMenu>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsAiModalOpen(true)}
            className="h-8 gap-1.5 px-3 text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Análise
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsDecisionsModalOpen(true)}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Ação
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onImportCsv}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Importar
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onExportExcel}
            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border border-border text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
          >
            Exportar
          </Button>

          <div className="relative">
            <div className="flex items-center">
              <Button
                size="sm"
                onClick={onNewPlan}
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-foreground text-background hover:bg-foreground/90 rounded-lg cursor-pointer"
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
            <tr className="border-b border-border text-muted-foreground font-medium bg-card">
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors min-w-[240px]"
                onClick={() => handleSort("product")}
              >
                <div className="flex items-center gap-1">
                  <span>Produto / SKU</span>
                  <SortArrow active={sortField === "product"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-center w-[120px] whitespace-nowrap"
                onClick={() => handleSort("decision")}
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Ação</span>
                  <SortArrow active={sortField === "decision"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-center w-[140px] whitespace-nowrap"
                onClick={() => handleSort("category")}
              >
                <div className="flex items-center justify-center gap-1">
                  <span>Campanha</span>
                  <SortArrow active={sortField === "category"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] whitespace-nowrap"
                onClick={() => handleSort("budget")}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Orçamento</span>
                  <SortArrow active={sortField === "budget"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] whitespace-nowrap"
                onClick={() => handleSort("spent")}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Gasto Ads</span>
                  <SortArrow active={sortField === "spent"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[110px] whitespace-nowrap"
                onClick={() => handleSort("ads")}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Pedidos Ads</span>
                  <SortArrow active={sortField === "ads"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-right w-[100px] whitespace-nowrap"
                onClick={() => handleSort("total")}
              >
                <div className="flex items-center justify-end gap-1">
                  <span>Total Ped.</span>
                  <SortArrow active={sortField === "total"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-center w-[110px] whitespace-nowrap"
                onClick={() => handleSort("acos_week")}
              >
                <div className="flex items-center justify-center gap-1">
                  <span>ACOS Médio</span>
                  <SortArrow active={sortField === "acos_week"} direction={sortDirection} />
                </div>
              </th>
              <th
                className="px-4 py-3 cursor-pointer select-none hover:text-foreground transition-colors text-center w-[110px] whitespace-nowrap"
                onClick={() => handleSort("tacos_week")}
              >
                <div className="flex items-center justify-center gap-1">
                  <span>TACOS Médio</span>
                  <SortArrow active={sortField === "tacos_week"} direction={sortDirection} />
                </div>
              </th>
              <th className="px-4 py-3 w-12 text-center"></th>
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

                        {/* Product Thumbnail */}
                        <ProductThumbnail
                          src={item.image_url as string}
                          alt={item.product as string}
                          size="lg"
                        />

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
                    {item.isDailyRow || item.acos_week == null
                      ? "--"
                      : formatPct(item.acos_week as number)}
                  </td>

                  {/* TACOS Médio */}
                  <td className="px-4 py-3.5 text-center font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {item.isDailyRow || item.tacos_week == null
                      ? "--"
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

      {/* Bottom Pagination Toolbar */}
      <div className="px-5 py-4 border-t border-border bg-card">
        <DataTablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          totalItems={totalItems}
          pageSize={pageSize}
          pageSizeOptions={[10, 25, 50]}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          itemLabel="campanhas"
        />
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
