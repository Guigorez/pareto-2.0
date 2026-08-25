"use client";

import { useState, useMemo } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { ChevronRight, ChevronLeft, ChevronDown, Trash2 } from "lucide-react";
import { DailyMetricsPopover } from "@/components/modules/sales/DailyMetricsPopover";
import { cn } from "@/lib/utils";
import { ManageDecisionsModal } from "@/components/modules/sales/ManageDecisionsModal";
import { useDecisionTags } from "@/hooks/use-decision-tags";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import {
  DAYS_SHORT,
  formatCurrency,
  formatDateLabel,
  getMonday,
} from "./ads-utils";
import type { AdSpendWeeklyGrid, AdSpendDailyGrid } from "@/hooks/use-ads";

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

      // Group header row — same shape as AdsItem so renderCell sees it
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

  return (
    <div
      className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs text-foreground font-sans"
    >
      <div className="px-6 py-3.5 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-row gap-4 items-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs font-semibold bg-background border-border shadow-2xs">
                {`${currentMonday.toLocaleDateString("pt-BR")} - ${weekEnd.toLocaleDateString("pt-BR")}`}
                <ChevronDown className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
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

                const groupedHistory: Record<number, Record<string, Date[]>> = {};
                historyDates.forEach((date) => {
                  const year = date.getFullYear();
                  const month = date.toLocaleDateString("pt-BR", {
                    month: "long",
                  });
                  const monthCap = month.charAt(0).toUpperCase() + month.slice(1);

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
                          {Object.entries(groupedHistory).map(([year, months]) => (
                            <DropdownMenuSub key={year}>
                              <DropdownMenuSubTrigger>{year}</DropdownMenuSubTrigger>
                              <DropdownMenuPortal>
                                <DropdownMenuSubContent>
                                  {Object.entries(months).map(([month, monthDates]) => (
                                    <DropdownMenuSub key={month}>
                                      <DropdownMenuSubTrigger>{month}</DropdownMenuSubTrigger>
                                      <DropdownMenuPortal>
                                        <DropdownMenuSubContent>
                                          {monthDates.map((date, idx) => (
                                            <DropdownMenuItem
                                              key={idx}
                                              onClick={() =>
                                                onSelectWeek && onSelectWeek(date)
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
                                  ))}
                                </DropdownMenuSubContent>
                              </DropdownMenuPortal>
                            </DropdownMenuSub>
                          ))}
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                  </>
                );
              })()}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-row gap-2 items-center">
          <div className="flex items-center [&>button]:rounded-none [&>button:first-child]:rounded-l-md [&>button:last-child]:rounded-r-md">
            <Button
              onClick={() => setIsDecisionsModalOpen(true)}
              variant="secondary"
              className="font-normal"
            >
              Decisão
            </Button>
            <Button
              onClick={onImportCsv}
              variant="secondary"
              className="font-normal border-l border-slate-300"
            >
              Importar Planilha
            </Button>
            <Button
              onClick={onExportExcel}
              variant="secondary"
              className="font-normal border-l border-slate-300"
            >
              Exportar Planilha
            </Button>
          </div>

          <div style={{ position: "relative" }}>
            <div className="flex items-center [&>button]:rounded-none [&>button:first-child]:rounded-l-md [&>button:last-child]:rounded-r-md">
              <Button
                onClick={onNewPlan}
                style={{
                  backgroundColor: "#18181b",
                  color: "#ffffff",
                  borderColor: "#18181b",
                  fontWeight: "normal",
                  borderRight: "1px solid rgba(255, 255, 255, 0.2)",
                }}
              >
                Novo planejamento
              </Button>
              <Button
                style={{
                  backgroundColor: "#18181b",
                  color: "#ffffff",
                  borderColor: "#18181b",
                }}
                size="icon"
                onClick={() => setIsPlanMenuOpen((prev) => !prev)}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </Button>
            </div>

            {isPlanMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  right: 0,
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "6px",
                  boxShadow:
                    "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
                  zIndex: 100,
                  minWidth: "130px",
                  padding: "4px 0",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsPlanMenuOpen(false);
                    if (onToggleDeleteMode) {
                      onToggleDeleteMode();
                    } else {
                      onBatchDelete();
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    width: "100%",
                    padding: "8px 12px",
                    fontSize: "13px",
                    fontWeight: 400,
                    color: "#ef4444",
                    backgroundColor: "transparent",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = "#fef2f2")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = "transparent")
                  }
                >
                  <Trash2 style={{ width: 14, height: 14 }} />
                  {isDeleting ? "Concluir Exclusão" : "Excluir"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Search Input Filter for "product" */}
      <div className="mb-4 flex items-center gap-2">
        <Input
          placeholder="Filtrar por produto ou sku..."
          value={filters["product"] || ""}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, product: e.target.value }))
          }
          className="max-w-sm"
        />
      </div>

      {/* Main Table */}
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Produto</TableHead>
              <TableHead className="w-[110px]">Decisão</TableHead>
              <TableHead className="w-[130px]">Orçamento</TableHead>
              <TableHead className="w-[80px]">Ads</TableHead>
              <TableHead className="w-[80px]">Total</TableHead>
              <TableHead className="w-[120px]">ACOS Médio</TableHead>
              <TableHead className="w-[120px]">TACOS Médio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {dataWithGroupHeaders.map((item, idx) => {
              if (item.isDailyRowContainer && renderExpandedRow) {
                return (
                  <TableRow key={item.id || idx}>
                    <TableCell colSpan={7} className="p-0">
                      {renderExpandedRow(item)}
                    </TableCell>
                  </TableRow>
                );
              }

              if (item[IS_GROUP_HEADER]) {
                const isCollapsed = collapsedGroups.has(
                  item.category as string,
                );
                return (
                  <TableRow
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
                    className="cursor-pointer bg-slate-50 hover:bg-slate-100"
                  >
                    <TableCell>
                      <div className="flex flex-row gap-2 items-center">
                        {isCollapsed ? (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span className="font-bold text-sm">
                          {item.category as string}
                        </span>
                        <Badge variant="secondary">
                          {String(item.__count ?? "")}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell />
                    <TableCell>
                      <span className="text-sm text-slate-500">
                        {formatBRL(item.budget as number)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm font-bold">
                        {item.ads as number}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-slate-900">
                        {item.total as number}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm font-bold text-blue-500">
                        {formatPct(item.acos_week as number)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm font-bold text-green-500">
                        {formatPct(item.tacos_week as number)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              }

              return (
                <TableRow key={item.id} className="group">
                  <TableCell>
                    {item.isDailyRow ? (
                      <div className="pl-7">
                        <span className="text-sm font-bold text-slate-500">
                          {item.product as string}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-row gap-2 items-center w-full">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleExpand?.(item.id);
                          }}
                          className="bg-transparent border-none cursor-pointer flex items-center p-0"
                        >
                          {item.isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>
                        <div className="flex flex-col gap-0 flex-1 min-w-0">
                          <span className="text-sm font-bold">
                            {item.product as string}
                          </span>
                        </div>
                        {onDeleteProduct && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteProduct(item);
                            }}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-all cursor-pointer shrink-0"
                            title="Excluir produto da tabela"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    {!item.isDailyRow && (
                      <DecisionTagSelector
                        productId={item.id as string}
                        defaultDecision={
                          (item.decision as string) || "Manter"
                        }
                        defaultVariant={
                          tags.find(
                            (t) =>
                              t.label.toLowerCase() ===
                              ((item.decision as string) || "Manter").toLowerCase(),
                          )?.variant ??
                          (decisionVariant[
                            (item.decision as string) || "Manter"
                          ] ??
                            "neutral")
                        }
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <span className="text-sm text-slate-500">
                      {formatBRL(item.budget as number)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="text-sm font-bold">
                      {item.ads as number}
                    </span>
                  </TableCell>
                  <TableCell>
                    {item.isDailyRow ? (
                      <span className="text-sm text-slate-500">-</span>
                    ) : (
                      <span className="text-sm text-slate-900">
                        {item.total as number}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.isDailyRow ? (
                      <span className="text-sm text-slate-500">-</span>
                    ) : (
                      <span className="text-sm font-bold text-blue-500">
                        {formatPct(item.acos_week as number)}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.isDailyRow ? (
                      <span className="text-sm text-slate-500">-</span>
                    ) : (
                      <span className="text-sm font-bold text-green-500">
                        {formatPct(item.tacos_week as number)}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Modal */}
      <ManageDecisionsModal
        open={isDecisionsModalOpen}
        onOpenChange={setIsDecisionsModalOpen}
      />
    </div>
  );
}
