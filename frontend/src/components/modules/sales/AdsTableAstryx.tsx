"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { BareButton, Button } from "@/components/ui/button";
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
  ChevronUp,
  History,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ManageDecisionsModal } from "@/components/modules/sales/ManageDecisionsModal";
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
  | "ads_revenue"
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
  ads_revenue?: number;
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
  onImportTikTok?: () => void;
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
  onImportTikTok,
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
            ads_revenue: 0,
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
    <div className="card-surface-elevated overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {/* Top Toolbar */}
      <div data-slot="table-toolbar" className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 border-b border-border bg-muted/20 px-3.5 py-3 sm:px-4">
        {/* Left: Search input & Week Dropdown */}
        <div className="flex min-w-0 flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
          <div className="w-full sm:w-72">
            <Input
              size="sm"
              placeholder="Filtrar campanhas ou produtos..."
              value={filters["product"] || ""}
              onChange={(e) => {
                setFilters((prev) => ({ ...prev, product: e.target.value }));
                setCurrentPage(1);
              }}
              className="h-9 w-full rounded-lg border-border bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground"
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
                        "h-8 gap-2 px-2.5 text-xs font-medium cursor-pointer shrink-0",
                        isCurrentWeekSelected
                          ? "bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-foreground hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                          : "bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15"
                      )}
                    >
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {`${currentMonday.toLocaleDateString("pt-BR")} – ${weekEnd.toLocaleDateString("pt-BR")}`}
                      </span>
                      {isCurrentWeekSelected ? (
                        <Badge variant="emerald" size="xs" dot>
                          Atual
                        </Badge>
                      ) : (
                        <Badge variant="amber" size="xs">
                          Histórico
                        </Badge>
                      )}
                      <ChevronDown className="w-3.5 h-3.5 text-muted-foreground/80 shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>

                  <DropdownMenuContent align="start" className="w-[310px] p-1.5">
                    <DropdownMenuActionHeader className="px-2 py-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 mb-1">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        Período de análise
                      </span>
                      {!isCurrentWeekSelected && (
                        <BareButton
                          type="button"
                          onClick={() => onSelectWeek && onSelectWeek(todayMonday)}
                          className="flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Ir para Atual
                        </BareButton>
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
                              <Badge variant={isCurrent ? "success" : "secondary"} size="xs">
                                {label}
                              </Badge>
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
        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsDecisionsModalOpen(true)}
            className="cursor-pointer"
          >
            Ação
          </Button>
          {onImportTikTok ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 cursor-pointer"
                >
                  Importar
                  <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={onImportCsv} className="text-xs cursor-pointer">
                  Shopee Ads (.csv / .xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onImportTikTok} className="text-xs cursor-pointer">
                  TikTok Ads (.csv / .xlsx)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={onImportCsv}
              className="cursor-pointer"
            >
              Importar
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={onExportExcel}
            className="cursor-pointer"
          >
            Exportar
          </Button>

          <Button
            size="sm"
            variant="default"
            onClick={onNewPlan}
            className="gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Planejamento
          </Button>
        </div>
      </div>

      {/* Main Table (Desktop) */}
      <div className="hidden md:block w-full overflow-x-auto">
        <Table className="w-full min-w-[1180px] border-collapse text-left text-xs [&_th:not(:last-child)]:border-r [&_th:not(:last-child)]:border-border/70 [&_td:not(:last-child)]:border-r [&_td:not(:last-child)]:border-border/50">
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/30 text-[11px] font-medium text-muted-foreground">
              <TableHead
                className="min-w-[240px] cursor-pointer select-none px-3 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("product")}
              >
                <div className="flex items-center gap-1">
                  <span>Produto / SKU</span>
                  <SortArrow active={sortField === "product"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[76px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("decision")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Ação</span>
                  <SortArrow active={sortField === "decision"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[130px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("category")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Campanha</span>
                  <SortArrow active={sortField === "category"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[100px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("budget")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Orçamento</span>
                  <SortArrow active={sortField === "budget"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[100px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("spent")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Gasto Ads</span>
                  <SortArrow active={sortField === "spent"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[105px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("ads_revenue")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Receita Ads</span>
                  <SortArrow active={sortField === "ads_revenue"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[100px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("ads")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Pedidos Ads</span>
                  <SortArrow active={sortField === "ads"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[90px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("total")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>Total Ped.</span>
                  <SortArrow active={sortField === "total"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[100px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("acos_week")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>ACOS Médio</span>
                  <SortArrow active={sortField === "acos_week"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead
                className="w-[100px] cursor-pointer select-none whitespace-nowrap px-2 py-3.5 text-left transition-colors hover:text-foreground"
                onClick={() => handleSort("tacos_week")}
              >
                <div className="flex items-center justify-start gap-1">
                  <span>TACOS Médio</span>
                  <SortArrow active={sortField === "tacos_week"} direction={sortDirection} />
                </div>
              </TableHead>
              <TableHead className="w-10 px-2 py-3.5 text-left"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border/70">
            {paginatedRows.map((item, idx) => {
              if (item.isDailyRowContainer && renderExpandedRow) {
                return (
                  <TableRow key={item.id || idx}>
                    <TableCell colSpan={11} className="border-r-0 p-0">
                      {renderExpandedRow(item)}
                    </TableCell>
                  </TableRow>
                );
              }

              const isSelected = selectedRows.includes(item.id);

              return (
                <TableRow
                  key={item.id}
                  className={cn(
                    "group transition-colors hover:bg-muted/40",
                    isSelected && "bg-primary/5",
                  )}
                >
                  {/* Produto / SKU */}
                  <TableCell className="px-3 py-2">
                    {item.isDailyRow ? (
                      <div className="pl-7">
                        <span className="text-xs font-medium text-muted-foreground">
                          {item.product as string}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <BareButton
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
                        </BareButton>

                        {/* Product Thumbnail */}
                        <ProductThumbnail
                          src={item.image_url as string}
                          alt={item.product as string}
                          size="md"
                        />

                        {/* Name */}
                        <div className="min-w-0 max-w-[240px] sm:max-w-[340px]">
                          <span 
                            onClick={() => onToggleExpand?.(item.id)}
                            className="table-product-name text-foreground truncate block hover:underline cursor-pointer"
                          >
                            {item.product as string}
                          </span>
                        </div>
                      </div>
                    )}
                  </TableCell>

                  {/* Decisão */}
                  <TableCell className="px-2 py-2 text-left">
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
                  </TableCell>

                  {/* Campanha */}
                  <TableCell className="px-2 py-2 text-left">
                    {!item.isDailyRow && (
                      <span className="text-xs font-normal text-muted-foreground truncate block">
                        {item.category as string}
                      </span>
                    )}
                  </TableCell>

                  {/* Orçamento */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground">
                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.budget as number)}
                  </TableCell>

                  {/* Gasto Ads */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground">
                    <span className="text-muted-foreground font-normal mr-1">R$</span>
                    {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(item.spent as number)}
                  </TableCell>

                  {/* Receita Ads */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground">
                    {item.isDailyRow ? (
                      "--"
                    ) : (
                      <>
                        <span className="text-muted-foreground font-normal mr-1">R$</span>
                        {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(item.ads_revenue || 0))}
                      </>
                    )}
                  </TableCell>

                  {/* Pedidos Ads */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground">
                    {item.ads as number}
                  </TableCell>

                  {/* Total Pedidos */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground/90">
                    {item.isDailyRow ? "-" : (item.total as number)}
                  </TableCell>

                  {/* ACOS Médio */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground">
                    {item.isDailyRow || item.acos_week == null
                      ? "--"
                      : formatPct(item.acos_week as number)}
                  </TableCell>

                  {/* TACOS Médio */}
                  <TableCell className="px-2 py-2 text-left font-mono text-xs font-normal tabular-nums text-foreground">
                    {item.isDailyRow || item.tacos_week == null
                      ? "--"
                      : formatPct(item.tacos_week as number)}
                  </TableCell>

                  {/* Action Menu ··· */}
                  <TableCell className="px-2 py-2 text-left">
                    <div className="flex items-center justify-start gap-1">
                      {onDeleteProduct ? (
                        <BareButton
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteProduct(item);
                          }}
                          className="p-1.5 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                          title="Excluir produto da tabela"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </BareButton>
                      ) : (
                        <BareButton
                          type="button"
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer"
                          title="Opções"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </BareButton>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Campaign Cards */}
      <div className="md:hidden divide-y divide-border">
        {paginatedParents.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-muted-foreground">
            Nenhuma campanha encontrada neste período.
          </div>
        ) : (
          paginatedParents.map((item) => {
            const container = item.isExpanded
              ? paginatedRows.find(
                  (row) =>
                    row.isDailyRowContainer &&
                    (row.id === `${item.id}-days-container` ||
                      row.id === item.id ||
                      (item.originalRow?.id &&
                        row.id === `${item.originalRow.id}-days-container`)),
                )
              : undefined;

            return (
              <div key={`mob-ads-${item.id}`} className="p-3.5 space-y-3">
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <ProductThumbnail
                      src={item.image_url as string}
                      alt={item.product as string}
                      size="md"
                      className="shrink-0 mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-semibold leading-snug text-foreground line-clamp-2">
                        {item.product as string}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-muted-foreground truncate">
                          {item.category as string}
                        </span>
                        {!item.isDailyRow && (
                          <DecisionTagSelector
                            productId={item.id as string}
                            defaultDecision={(item.decision as string) || "Manter"}
                            defaultVariant={
                              tags.find(
                                (t) =>
                                  t.label.toLowerCase() ===
                                  ((item.decision as string) || "Manter").toLowerCase(),
                              )?.variant ??
                              (decisionVariant[(item.decision as string) || "Manter"] ?? "neutral")
                            }
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {onDeleteProduct ? (
                    <BareButton
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProduct(item);
                      }}
                      className="p-1.5 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Excluir produto da tabela"
                      aria-label={`Excluir ${item.product as string}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </BareButton>
                  ) : (
                    <BareButton
                      type="button"
                      className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Opções"
                      aria-label="Opções"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </BareButton>
                  )}
                </div>

                {/* Metrics 2x3 Grid */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border/60 bg-zinc-50/60 dark:bg-zinc-900/40 p-2.5 text-xs">
                  <div>
                    <span className="block text-[11px] text-muted-foreground">Orçamento</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {formatBRL(item.budget as number)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-muted-foreground">Gasto Ads</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {formatBRL(item.spent as number)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-muted-foreground">Receita Ads</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {item.isDailyRow ? "--" : formatBRL(Number(item.ads_revenue || 0))}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-muted-foreground">Pedidos Ads / Total</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {item.ads as number} / {item.isDailyRow ? "-" : (item.total as number)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-muted-foreground">ACOS Médio</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {item.isDailyRow || item.acos_week == null ? "--" : formatPct(item.acos_week as number)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] text-muted-foreground">TACOS Médio</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {item.isDailyRow || item.tacos_week == null ? "--" : formatPct(item.tacos_week as number)}
                    </span>
                  </div>
                </div>

                {/* Daily Breakdown Toggle */}
                {onToggleExpand && !item.isDailyRow && (
                  <BareButton
                    type="button"
                    onClick={() => onToggleExpand(item.id)}
                    aria-expanded={Boolean(item.isExpanded)}
                    className="flex w-full items-center justify-between rounded-lg border border-border/70 bg-white dark:bg-[#18181b] px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/40 transition-colors cursor-pointer"
                  >
                    <span>{item.isExpanded ? "Ocultar desdobramento diário" : "Ver desdobramento diário"}</span>
                    {item.isExpanded ? (
                      <ChevronUp className="size-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="size-3.5 text-muted-foreground" />
                    )}
                  </BareButton>
                )}

                {item.isExpanded && container && renderExpandedRow && (
                  <div className="overflow-x-auto rounded-lg border border-border/60">
                    {renderExpandedRow(container)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Pagination Toolbar */}
      <div className="border-t border-border bg-muted/10 px-4 py-3">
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
    </div>
  );
}
