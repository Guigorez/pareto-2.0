"use client";

import React, { useState, useRef, useCallback, useEffect, useMemo, memo } from "react";
import Image from "next/image";
import {
  Trash2,
  ArrowRightLeft,
  GripVertical,
  Plus,
  AlertCircle,
  Package,
  Target,
  Boxes,
  Columns2,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Sparkles,
  Ship,
  Calculator,
  MoreVertical,
  Highlighter,
  Eraser,
  ChevronLeft,
  ChevronRight,
  Copy
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { SOPScenarioSimulator } from "./SOPScenarioSimulator";
import { SOPMatrixRow, SOPMonthData, SOPSheet, NalaMonthlyAdjustment } from "./types";
import { 
  getProductCbmMetrics, 
  calculatePurchaseCbm, 
  CONTAINER_40HC_CAPACITY_CBM 
} from "./cbm-constants";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface SOPTableProps {
  rows: SOPMatrixRow[];
  searchTerm: string;
  sheets?: SOPSheet[];
  activeSheetId?: number;
  onRemoveProduct: (materialId: number) => void;
  onUpdateMonth: (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => void;
  onReorderProducts?: (newOrderedIds: number[]) => void;
  onMoveProductToSheet?: (materialId: number, targetSheetId: number) => void;
  onAddMonth?: () => void;
  onRemoveMonth?: () => void;
  isNalaPreviewActive?: boolean;
  nalaAdjustmentsMap?: Map<string, NalaMonthlyAdjustment>;
  nalaModifiedPeriodsSet?: Set<string>;
}

export type HighlightColor = "yellow" | "purple" | "blue" | "emerald" | "rose";

export const HIGHLIGHT_PALETTE: Record<HighlightColor, { name: string; bg: string; border: string; swatch: string; dot: string }> = {
  yellow: {
    name: "Amarelo",
    bg: "bg-amber-100/90 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700 shadow-xs",
    border: "border-amber-400 dark:border-amber-600",
    swatch: "bg-amber-400",
    dot: "bg-amber-400",
  },
  purple: {
    name: "Roxo",
    bg: "bg-purple-100/90 dark:bg-purple-950/70 border-purple-300 dark:border-purple-700 shadow-xs",
    border: "border-purple-400 dark:border-purple-600",
    swatch: "bg-purple-500",
    dot: "bg-purple-500",
  },
  blue: {
    name: "Azul",
    bg: "bg-blue-100/90 dark:bg-blue-950/70 border-blue-300 dark:border-blue-700 shadow-xs",
    border: "border-blue-400 dark:border-blue-600",
    swatch: "bg-blue-500",
    dot: "bg-blue-500",
  },
  emerald: {
    name: "Verde",
    bg: "bg-emerald-100/90 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700 shadow-xs",
    border: "border-emerald-400 dark:border-emerald-600",
    swatch: "bg-emerald-500",
    dot: "bg-emerald-500",
  },
  rose: {
    name: "Coral",
    bg: "bg-rose-100/90 dark:bg-rose-950/70 border-rose-300 dark:border-rose-700 shadow-xs",
    border: "border-rose-400 dark:border-rose-600",
    swatch: "bg-rose-500",
    dot: "bg-rose-500",
  },
};

const monthShortNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const fmtBrl = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 }).format(v);

/** Helper de semáforo de estoque com escala gradiente multi-tom (Estilo Excel Heatmap S&OP) */
function getStockHealth(projectedStock: number, targetSales: number) {
  // ── Rupturas (Estoque Negativo com gradiente de gravidade) ──
  if (projectedStock < 0) {
    if (projectedStock <= -200) {
      return {
        status: "rupture-critical",
        label: `Ruptura Crítica (${projectedStock.toLocaleString("pt-BR")} un)`,
        bgClass: "bg-[#f87171]/80 dark:bg-rose-900/80 hover:bg-[#ef4444]/90",
        colorText: "text-rose-950 dark:text-white font-black",
        badgeClass: "bg-rose-200 text-rose-900 border-rose-400",
        coverageDays: 0,
        coverageMonths: 0,
      };
    }
    if (projectedStock <= -100) {
      return {
        status: "rupture-severe",
        label: `Ruptura Severa (${projectedStock.toLocaleString("pt-BR")} un)`,
        bgClass: "bg-[#fca5a5]/70 dark:bg-rose-950/80 hover:bg-[#f87171]/75",
        colorText: "text-rose-950 dark:text-rose-100 font-extrabold",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
        coverageDays: 0,
        coverageMonths: 0,
      };
    }
    if (projectedStock <= -50) {
      return {
        status: "rupture-moderate",
        label: `Ruptura Moderada (${projectedStock.toLocaleString("pt-BR")} un)`,
        bgClass: "bg-[#fecaca]/70 dark:bg-rose-950/60 hover:bg-[#fca5a5]/70",
        colorText: "text-rose-900 dark:text-rose-200 font-bold",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
        coverageDays: 0,
        coverageMonths: 0,
      };
    }
    // Ruptura leve (-1 a -49)
    return {
      status: "rupture-light",
      label: `Ruptura Leve (${projectedStock.toLocaleString("pt-BR")} un)`,
      bgClass: "bg-[#ffe4e6]/75 dark:bg-rose-950/40 hover:bg-[#fecaca]/70",
      colorText: "text-rose-900 dark:text-rose-200 font-bold",
      badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
      coverageDays: 0,
      coverageMonths: 0,
    };
  }

  // ── Estoque Zerado Exato ──
  if (projectedStock === 0) {
    return {
      status: "zero",
      label: "Estoque Zerado (0 un)",
      bgClass: "bg-[#fed7aa]/75 dark:bg-amber-950/70 hover:bg-[#fdba74]/80",
      colorText: "text-amber-950 dark:text-amber-100 font-extrabold",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
      coverageDays: 0,
      coverageMonths: 0,
    };
  }

  const coverage = targetSales > 0 ? projectedStock / targetSales : 4.0;
  const days = Math.round(coverage * 30);

  // ── Estoque Crítico (< 0.6 meses / < 18 dias) ──
  if (coverage < 0.6) {
    return {
      status: "critical",
      label: `Estoque Crítico (${days}d)`,
      bgClass: "bg-[#ffedd5]/85 dark:bg-orange-950/60 hover:bg-[#fed7aa]/80",
      colorText: "text-orange-950 dark:text-orange-100 font-bold",
      badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── Estoque Baixo (0.6 a 1.2 meses / 18 a 35 dias) ──
  if (coverage < 1.2) {
    return {
      status: "low",
      label: `Estoque Baixo (${days}d)`,
      bgClass: "bg-[#fef08a]/80 dark:bg-yellow-950/60 hover:bg-[#fde047]/75",
      colorText: "text-yellow-950 dark:text-yellow-100 font-bold",
      badgeClass: "bg-yellow-100 text-yellow-800 border-yellow-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── Estoque Moderado (1.2 a 1.8 meses / 36 a 54 dias) ──
  if (coverage < 1.8) {
    return {
      status: "moderate",
      label: `Estoque Moderado (${days}d)`,
      bgClass: "bg-[#ecfccb]/80 dark:bg-lime-950/50 hover:bg-[#d9f99d]/75",
      colorText: "text-lime-950 dark:text-lime-100 font-semibold",
      badgeClass: "bg-lime-100 text-lime-800 border-lime-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── Estoque Saudável Equilibrado (1.8 a 3.2 meses / 55 a 95 dias) ──
  if (coverage < 3.2) {
    return {
      status: "healthy-balanced",
      label: `Estoque Ideal (${coverage.toFixed(1)}m)`,
      bgClass: "bg-[#dcfce7]/80 dark:bg-emerald-950/50 hover:bg-[#bbf7d0]/75",
      colorText: "text-emerald-950 dark:text-emerald-100 font-semibold",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── Estoque Saudável Robusto (3.2 a 5.5 meses) ──
  if (coverage < 5.5) {
    return {
      status: "healthy-robust",
      label: `Estoque Robusto (${coverage.toFixed(1)}m)`,
      bgClass: "bg-[#bbf7d0]/80 dark:bg-emerald-950/70 hover:bg-[#86efac]/75",
      colorText: "text-emerald-950 dark:text-emerald-100 font-bold",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── Estoque Alto (5.5 a 8.0 meses) ──
  if (coverage < 8.0) {
    return {
      status: "healthy-high",
      label: `Estoque Alto (${coverage.toFixed(1)}m)`,
      bgClass: "bg-[#86efac]/80 dark:bg-emerald-900/60 hover:bg-[#4ade80]/75",
      colorText: "text-emerald-950 dark:text-emerald-50 font-bold",
      badgeClass: "bg-emerald-200 text-emerald-900 border-emerald-400",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── Superávit / Estoque Muito Alto (>= 8.0 meses) ──
  return {
    status: "surplus",
    label: `Superávit (> ${coverage.toFixed(1)}m)`,
    bgClass: "bg-[#6ee7b7]/80 dark:bg-teal-900/60 hover:bg-[#2dd4bf]/75",
    colorText: "text-teal-950 dark:text-teal-50 font-bold",
    badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
    coverageDays: days,
    coverageMonths: coverage,
  };
}

// ══════════════════════════════════════════════════════════════════════════
// MEMOIZED COMMERCIAL ROW COMPONENT (METAS & PREÇOS EDITÁVEIS)
// ══════════════════════════════════════════════════════════════════════════
const CommercialRow = memo(function CommercialRow({
  row,
  index,
  isCommercialOnly,
  isHighlightToolActive,
  rowHighlight,
  colHighlights,
  cellHighlights,
  currentYear,
  currentMonth,
  simulationPercent = 0,
  draggedIndex,
  dragOverIndex,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onToggleRowHighlight,
  onToggleCellHighlight,
  onUpdateMonth,
  onRemoveProduct,
  onMoveProductToSheet,
  onExpandSplit,
  sheets,
  activeSheetId,
  canReorder,
}: {
  row: SOPMatrixRow;
  index: number;
  isCommercialOnly: boolean;
  isHighlightToolActive: boolean;
  rowHighlight?: HighlightColor;
  colHighlights: Map<string, HighlightColor>;
  cellHighlights: Map<string, HighlightColor>;
  currentYear: number;
  currentMonth: number;
  simulationPercent?: number;
  draggedIndex: number | null;
  dragOverIndex: number | null;
  onDragStart: (e: React.DragEvent, index: number) => void;
  onDragOver: (e: React.DragEvent, index: number) => void;
  onDrop: (e: React.DragEvent, index: number) => void;
  onDragEnd: () => void;
  onToggleRowHighlight: (materialId: number, color?: HighlightColor) => void;
  onToggleCellHighlight: (key: string) => void;
  onUpdateMonth: (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => void;
  onRemoveProduct: (materialId: number) => void;
  onMoveProductToSheet?: (materialId: number, targetSheetId: number) => void;
  onExpandSplit: () => void;
  sheets?: SOPSheet[];
  activeSheetId?: number;
  canReorder: boolean;
}) {
  const rupturesCount = row.months.filter((m) => m.projected_stock < 0).length;

  const handleReplicatePrice = (price: number) => {
    row.months.forEach((m) => {
      const isPast = m.year < currentYear || (m.year === currentYear && m.month < currentMonth);
      if (!isPast) {
        onUpdateMonth(row.material_id, m.year, m.month, { target_price: price });
      }
    });
  };

  return (
    <tr
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={(e) => onDrop(e, index)}
      onDragEnd={onDragEnd}
      className={cn(
        "h-[56px] hover:bg-slate-50/70 dark:hover:bg-zinc-900/40 transition-colors group",
        rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg,
        draggedIndex === index && "opacity-30 bg-primary/10",
        dragOverIndex === index && draggedIndex !== index && "border-t-2 border-primary"
      )}
    >
      {/* Sticky SKU Cell */}
      <td
        onClick={() => isHighlightToolActive && onToggleRowHighlight(row.material_id)}
        className={cn(
          "sticky left-0 bg-white dark:bg-[#09090b] group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-10 border-r border-border px-3 py-1.5 min-w-[280px] max-w-[280px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] transition-colors",
          isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-primary/40",
          rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg
        )}
        title={isHighlightToolActive ? "Clique para destacar esta linha inteira" : undefined}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-hidden min-w-0 flex-1">
            {canReorder && (
              <div
                draggable
                onDragStart={(e) => onDragStart(e, index)}
                className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground/40 group-hover:text-muted-foreground hover:bg-muted rounded transition-colors shrink-0"
                title="Arrastar para reordenar produto"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>
            )}

            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="text-xs font-semibold text-foreground truncate block" title={row.product_name}>
                  {row.product_name}
                </span>
                {rowHighlight && (
                  <span className={cn("w-2 h-2 rounded-full shrink-0", HIGHLIGHT_PALETTE[rowHighlight].dot)} />
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-muted-foreground">
                <span className="truncate">{row.product_sku}</span>
                <span>•</span>
                <span className="text-foreground font-medium">Est: {row.initial_stock} un</span>
              </div>
            </div>
          </div>

          {/* Smart Alert Pill when in Commercial-Only */}
          {isCommercialOnly ? (
            <button
              type="button"
              onClick={onExpandSplit}
              className="shrink-0 cursor-pointer"
              title="Clique para abrir o painel de estoque lado a lado"
            >
              {rupturesCount > 0 ? (
                <Badge className="bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 text-[9px] px-1.5 py-0.5 font-mono gap-1 animate-pulse">
                  <AlertTriangle className="w-2.5 h-2.5 text-rose-600" />
                  <span>{rupturesCount} rupturas</span>
                </Badge>
              ) : (
                <Badge className="bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 text-[9px] px-1.5 py-0.5 font-mono gap-1">
                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                  <span>100% coberto</span>
                </Badge>
              )}
            </button>
          ) : (
            /* Product Action Menu */
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="opacity-0 group-hover:opacity-100 p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-opacity cursor-pointer">
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 text-xs">
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2 text-xs">
                    <Highlighter className="w-3.5 h-3.5" />
                    <span>Destacar linha</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-40 text-xs">
                    {(Object.keys(HIGHLIGHT_PALETTE) as HighlightColor[]).map((colorKey) => {
                      const pal = HIGHLIGHT_PALETTE[colorKey];
                      return (
                        <DropdownMenuItem
                          key={colorKey}
                          onClick={() => onToggleRowHighlight(row.material_id, colorKey)}
                          className="text-xs cursor-pointer gap-2"
                        >
                          <span className={cn("w-3 h-3 rounded-full", pal.swatch)} />
                          <span>{pal.name}</span>
                        </DropdownMenuItem>
                      );
                    })}
                    {rowHighlight && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onToggleRowHighlight(row.material_id)}
                          className="text-xs cursor-pointer text-muted-foreground gap-2"
                        >
                          <Eraser className="w-3 h-3" />
                          <span>Remover destaque</span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {sheets && sheets.length > 1 && onMoveProductToSheet && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger className="gap-2 text-xs">
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Mover para aba</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-48 text-xs">
                      {sheets
                        .filter((s) => s.id !== activeSheetId)
                        .map((s) => (
                          <DropdownMenuItem
                            key={s.id}
                            onClick={() => onMoveProductToSheet(row.material_id, s.id)}
                            className="text-xs cursor-pointer"
                          >
                            {s.name}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => onRemoveProduct(row.material_id)}
                  className="text-destructive focus:text-destructive gap-2 text-xs cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover da família</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </td>

      {/* Month Cells on Commercial Side (Meta + Preço Editável) */}
      {row.months.map((m, mIdx) => {
        const isPast = m.year < currentYear || (m.year === currentYear && m.month < currentMonth);
        const isSimulated = !isPast && simulationPercent !== 0;
        const rawTarget = m.target_qty || 0;
        const effectiveTarget = isSimulated
          ? Math.max(0, Math.round(rawTarget * (1 + simulationPercent / 100)))
          : rawTarget;
        const salesUnits = isPast ? m.consolidated_qty : effectiveTarget;
        const unitPrice = m.target_price || 0;
        const revenue = salesUnits * unitPrice;
        const unitCost = row.unit_cost || (unitPrice > 0 ? unitPrice * 0.37 : 71.82);
        const cmv = salesUnits * unitCost;
        const grossMargin = revenue - cmv;
        const marginPct = revenue > 0 ? (grossMargin / revenue) * 100 : 0;
        const h = getStockHealth(m.projected_stock, salesUnits);
        const isRupture = m.projected_stock <= 0;

        const cellKey = `${row.material_id}-${m.year}-${m.month}-sales`;
        const cellHighlight = cellHighlights.get(cellKey);
        const colHighlight = colHighlights.get(`${m.year}-${m.month}`);
        const effectiveHighlight = cellHighlight || colHighlight || rowHighlight;

        return (
          <td
            key={mIdx}
            className={cn(
              "border-r border-b border-border/70 p-0 text-center align-middle transition-colors",
              effectiveHighlight ? HIGHLIGHT_PALETTE[effectiveHighlight].bg : "bg-blue-50/15 dark:bg-blue-950/10 hover:bg-blue-50/30"
            )}
          >
            <Popover>
              <PopoverTrigger asChild>
                <div
                  onClick={(e) => {
                    if (isHighlightToolActive) {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleCellHighlight(cellKey);
                    }
                  }}
                  className={cn(
                    "w-full h-full min-h-[52px] flex flex-col items-center justify-center py-1 px-1.5 cursor-pointer select-none hover:brightness-95 transition-all",
                    isHighlightToolActive && "hover:scale-105"
                  )}
                >
                  {/* Top Input: Meta de Vendas */}
                  {isPast ? (
                    <span className="text-[12px] font-mono font-bold text-foreground leading-none">
                      {m.consolidated_qty.toLocaleString("pt-BR")}
                    </span>
                  ) : (
                    <input
                      type="number"
                      value={m.target_qty !== undefined && m.target_qty !== null ? m.target_qty : ""}
                      onChange={(e) =>
                        onUpdateMonth(row.material_id, m.year, m.month, {
                          target_qty: parseInt(e.target.value) || 0,
                        })
                      }
                      onClick={(e) => isHighlightToolActive && e.stopPropagation()}
                      className="w-full text-center text-[12px] font-mono font-bold text-blue-800 dark:text-blue-300 bg-transparent border-0 outline-none tabular-nums p-0 leading-none"
                      placeholder="0"
                      title="Meta de Vendas (unidades)"
                    />
                  )}

                  {/* Bottom Input: Preço Unitário Editável */}
                  {isPast ? (
                    <span className="text-[9.5px] font-mono text-muted-foreground mt-1">
                      {fmtBrl(unitPrice)}
                    </span>
                  ) : (
                    <div className="flex items-center justify-center text-[9.5px] font-mono text-muted-foreground mt-1 hover:text-foreground">
                      <span className="text-[8px] text-muted-foreground/60 mr-0.5">R$</span>
                      <input
                        type="number"
                        step="0.01"
                        value={m.target_price !== undefined && m.target_price !== null && m.target_price > 0 ? m.target_price : ""}
                        onChange={(e) =>
                          onUpdateMonth(row.material_id, m.year, m.month, {
                            target_price: parseFloat(e.target.value) || 0,
                          })
                        }
                        onClick={(e) => e.stopPropagation()}
                        className="w-14 text-center bg-transparent border-0 outline-none font-mono text-foreground/80 hover:text-foreground focus:text-foreground focus:bg-background/80 focus:ring-1 focus:ring-primary/40 rounded px-0.5 tabular-nums text-[9.5px]"
                        placeholder="0,00"
                        title="Preço de Venda Unitário (R$)"
                      />
                    </div>
                  )}
                </div>
              </PopoverTrigger>

              {/* Exact White Card Popover */}
              <PopoverContent
                side="top"
                className="w-76 p-4 text-xs shadow-2xl border-border bg-white dark:bg-zinc-900 text-foreground space-y-3 rounded-xl z-50 font-sans"
              >
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-foreground text-xs">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      {monthShortNames[m.month - 1]} / {m.year}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full border",
                      isRupture
                        ? "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800"
                        : h.status === "low"
                        ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800"
                        : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                    )}
                  >
                    {h.label}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] font-mono">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Meta de Vendas:</span>
                    <span className="font-bold text-foreground">{salesUnits.toLocaleString("pt-BR")} un</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Preço Unitário:</span>
                    <span className="font-bold text-foreground">{fmtBrl(unitPrice)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Faturamento Estimado:</span>
                    <span className="font-bold text-foreground">{fmtBrl(revenue)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>CMV ({salesUnits} un × R${unitCost.toFixed(2)}):</span>
                    <span className="text-foreground">{fmtBrl(cmv)}</span>
                  </div>
                  <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold">
                    <span className="text-foreground">Margem de Contribuição:</span>
                    <span className="text-emerald-600 dark:text-emerald-400 text-right">
                      <div>{fmtBrl(grossMargin)}</div>
                      <div className="text-[10px] font-normal text-emerald-700 dark:text-emerald-300">
                        ({marginPct.toFixed(1)}%)
                      </div>
                    </span>
                  </div>
                </div>

                {/* Quick Action: Replicate Price */}
                {unitPrice > 0 && !isPast && (
                  <div className="border-t border-border/60 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReplicatePrice(unitPrice)}
                      className="w-full h-7 text-[10px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 border-blue-200 dark:border-blue-800 gap-1.5 cursor-pointer"
                      title="Aplica este preço para todos os meses futuros deste produto"
                    >
                      <Copy className="w-3 h-3 text-blue-600" />
                      <span>Replicar R$ {unitPrice.toFixed(2)} p/ todos os meses</span>
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </td>
        );
      })}
    </tr>
  );
});

// ══════════════════════════════════════════════════════════════════════════
// MEMOIZED SUPPLY ROW COMPONENT
// ══════════════════════════════════════════════════════════════════════════
const SupplyRow = memo(function SupplyRow({
  row,
  isSupplyOnly,
  isHighlightToolActive,
  rowHighlight,
  colHighlights,
  cellHighlights,
  currentYear,
  currentMonth,
  isNalaPreviewActive,
  nalaAdjustmentsMap,
  simulationPercent = 0,
  onToggleRowHighlight,
  onToggleCellHighlight,
  onUpdateMonth,
}: {
  row: SOPMatrixRow;
  isSupplyOnly: boolean;
  isHighlightToolActive: boolean;
  rowHighlight?: HighlightColor;
  colHighlights: Map<string, HighlightColor>;
  cellHighlights: Map<string, HighlightColor>;
  currentYear: number;
  currentMonth: number;
  isNalaPreviewActive: boolean;
  nalaAdjustmentsMap?: Map<string, NalaMonthlyAdjustment>;
  simulationPercent?: number;
  onToggleRowHighlight: (materialId: number, color?: HighlightColor) => void;
  onToggleCellHighlight: (key: string) => void;
  onUpdateMonth: (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => void;
}) {
  let runningStock = row.initial_stock;

  return (
    <tr
      className={cn(
        "h-[56px] hover:bg-slate-50/70 dark:hover:bg-zinc-900/40 transition-colors",
        rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg
      )}
    >
      {isSupplyOnly && (
        <td
          onClick={() => isHighlightToolActive && onToggleRowHighlight(row.material_id)}
          className={cn(
            "sticky left-0 bg-white dark:bg-[#09090b] z-10 border-r border-border px-3 py-1.5 min-w-[280px] max-w-[280px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]",
            isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-primary/40",
            rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg
          )}
        >
          <span className="text-xs font-semibold text-foreground truncate block">{row.product_name}</span>
        </td>
      )}

      {row.months.map((m, mIdx) => {
        const isPast = m.year < currentYear || (m.year === currentYear && m.month < currentMonth);
        const nalaKey = `${row.material_id}-${m.year}-${m.month}`;
        const nalaAdj = nalaAdjustmentsMap?.get(nalaKey);
        const isModifiedByNala = Boolean(isNalaPreviewActive && nalaAdj && nalaAdj.suggested_purchase_qty !== m.planned_purchase_qty);
        const effectivePurchase = isModifiedByNala ? nalaAdj!.suggested_purchase_qty : m.planned_purchase_qty;
        
        const isSimulated = !isPast && simulationPercent !== 0;
        const targetSales = isPast
          ? m.consolidated_qty
          : isSimulated
          ? Math.max(0, Math.round((m.target_qty || 0) * (1 + simulationPercent / 100)))
          : m.target_qty;

        if (mIdx === 0) {
          runningStock = row.initial_stock + effectivePurchase;
        } else {
          const prevM = row.months[mIdx - 1];
          const prevIsPast = prevM.year < currentYear || (prevM.year === currentYear && prevM.month < currentMonth);
          const prevSales = prevIsPast
            ? prevM.consolidated_qty
            : simulationPercent !== 0
            ? Math.max(0, Math.round((prevM.target_qty || 0) * (1 + simulationPercent / 100)))
            : prevM.target_qty;
          runningStock = Math.max(0, runningStock - prevSales) + effectivePurchase;
        }

        const effectiveProjectedStock = isNalaPreviewActive || simulationPercent !== 0 ? runningStock : m.projected_stock;
        const health = getStockHealth(effectiveProjectedStock, targetSales);
        const hasPurchase = effectivePurchase > 0;
        const isRupture = effectiveProjectedStock < 0;

        const cellKey = `${row.material_id}-${m.year}-${m.month}-stock`;
        const cellHighlight = cellHighlights.get(cellKey);
        const colHighlight = colHighlights.get(`${m.year}-${m.month}`);
        const effectiveHighlight = cellHighlight || colHighlight || rowHighlight;

        const unitCost = row.unit_cost || 71.82;
        const stockUnitsSafe = Math.max(0, effectiveProjectedStock);
        const stockValue = stockUnitsSafe * unitCost;
        const storageRateUnit = 2.50; // R$ 2,50/un/mês
        const storageCost = stockUnitsSafe * storageRateUnit;

        const cbmMetrics = getProductCbmMetrics(row.material_id, row.product_sku, row.product_name, row.unit_cbm, row.units_per_pallet);
        const cbmCalc = calculatePurchaseCbm(effectivePurchase, cbmMetrics, unitCost);

        return (
          <td
            key={mIdx}
            className={cn(
              "border-r border-b border-border/70 p-0 text-center align-middle transition-colors",
              effectiveHighlight ? HIGHLIGHT_PALETTE[effectiveHighlight].bg : health.bgClass
            )}
          >
            <Popover>
              <PopoverTrigger asChild>
                <div
                  onClick={(e) => {
                    if (isHighlightToolActive) {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleCellHighlight(cellKey);
                    }
                  }}
                  className={cn(
                    "w-full h-full min-h-[52px] flex flex-col items-center justify-center py-1 px-1.5 cursor-pointer select-none hover:brightness-95 transition-all",
                    isHighlightToolActive && "hover:scale-105"
                  )}
                >
                  {/* Top: Estoque Projetado */}
                  <div className="flex items-center justify-center gap-1 w-full">
                    <span
                      className={cn(
                        "text-[12px] font-mono tabular-nums leading-none tracking-tight font-bold",
                        health.colorText
                      )}
                    >
                      {effectiveProjectedStock.toLocaleString("pt-BR")}
                    </span>
                  </div>

                  {/* Bottom: Chegada Planejada (Estilo Contêiner Excel: azul marinho ou roxo com texto branco em negrito) */}
                  <div className="mt-1 flex items-center justify-center w-full min-h-[18px]">
                    {isModifiedByNala ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-700 text-white text-[9.5px] font-mono font-bold shadow-xs animate-pulse">
                        <Sparkles className="w-2.5 h-2.5 text-purple-200 shrink-0" />
                        <span>+{effectivePurchase}</span>
                      </span>
                    ) : hasPurchase ? (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#002060] dark:bg-blue-950 text-white text-[9.5px] font-mono font-bold shadow-xs"
                        title={`Volume CBM: ${cbmCalc.totalCbm.toFixed(2)} m³ (${cbmCalc.container40hcPct.toFixed(1)}% 40HC)`}
                      >
                        <Ship className="w-2.5 h-2.5 text-blue-200 shrink-0" />
                        <span>+{effectivePurchase}</span>
                      </span>
                    ) : (
                      <input
                        type="number"
                        value={m.planned_purchase_qty || ""}
                        onChange={(e) =>
                          onUpdateMonth(row.material_id, m.year, m.month, {
                            planned_purchase_qty: parseInt(e.target.value) || 0,
                          })
                        }
                        onClick={(e) => isHighlightToolActive && e.stopPropagation()}
                        className="w-full text-center text-[9px] font-mono text-transparent hover:text-foreground/70 focus:text-foreground hover:bg-black/10 dark:hover:bg-white/10 rounded transition-colors border-0 outline-none p-0 cursor-text leading-tight"
                        placeholder=""
                        title="Clique para adicionar compra planejada (unidades)"
                      />
                    )}
                  </div>
                </div>
              </PopoverTrigger>

              <PopoverContent
                side="top"
                className="w-80 p-4 text-xs shadow-2xl border-border bg-white dark:bg-zinc-900 text-foreground space-y-3 rounded-xl z-50 font-sans"
              >
                <div className="flex items-center justify-between border-b border-border/60 pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-foreground text-xs">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      {monthShortNames[m.month - 1]} / {m.year}
                    </span>
                  </div>
                  <span
                    className={cn(
                      "text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full border",
                      isRupture
                        ? "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800"
                        : health.status === "low"
                        ? "bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800"
                        : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                    )}
                  >
                    {health.label}
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px] font-mono">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Estoque Projetado:</span>
                    <span className={cn("font-bold", health.colorText)}>
                      {effectiveProjectedStock.toLocaleString("pt-BR")} un
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Meta de Vendas:</span>
                    <span>{targetSales.toLocaleString("pt-BR")} un</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Valor em Estoque:</span>
                    <span className="text-foreground font-semibold">{fmtBrl(stockValue)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Custo de Armazenamento:</span>
                    <span className="text-amber-700 dark:text-amber-300 font-bold">{fmtBrl(storageCost)}/mês</span>
                  </div>
                  <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold">
                    <span>Cobertura Estimada:</span>
                    <span className={cn(health.colorText)}>
                      {health.status === "rupture" ? "Ruptura Prevista" : `${health.coverageDays} dias (${health.coverageMonths.toFixed(1)}m)`}
                    </span>
                  </div>
                </div>

                {/* ── CARD INTERATIVO DE COMPRAS & CBM EM TEMPO REAL ── */}
                <div className="pt-2 border-t border-border/60">
                  <div className="p-2.5 rounded-lg border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-200 text-xs">
                        <Ship className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Chegada Planejada</span>
                      </div>
                      <span className="text-[9.5px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-100/80 dark:bg-emerald-900/50 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        40HC (68 m³)
                      </span>
                    </div>

                    {/* Input de Edição de Compra em Tempo Real */}
                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-zinc-900 border border-border rounded-md p-1.5 shadow-2xs">
                      <span className="text-[10.5px] font-sans text-muted-foreground font-medium">Quantidade:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={m.planned_purchase_qty || ""}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            onUpdateMonth(row.material_id, m.year, m.month, {
                              planned_purchase_qty: val,
                            });
                          }}
                          className="w-20 text-right font-mono font-bold text-xs text-foreground bg-transparent border-0 outline-none p-0 focus:ring-1 focus:ring-emerald-500 rounded px-1"
                          placeholder="0"
                          title="Digite a quantidade a importar"
                        />
                        <span className="text-[10px] text-muted-foreground font-mono">un</span>
                      </div>
                    </div>

                    {/* Feedback e Cálculos em Tempo Real */}
                    {effectivePurchase > 0 ? (
                      <div className="space-y-1.5 pt-0.5 text-[10.5px] font-mono">
                        <div className="flex justify-between items-center text-foreground">
                          <span className="text-muted-foreground font-sans">Volume Total (CBM):</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {cbmCalc.totalCbm.toFixed(2)} m³
                          </span>
                        </div>

                        {/* Barra Visual de Ocupação de Contêiner */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="text-muted-foreground font-sans">Ocupação Contêiner 40HC:</span>
                            <span className={cn("font-bold font-mono", cbmCalc.container40hcPct > 100 ? "text-amber-600 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-300")}>
                              {cbmCalc.container40hcPct.toFixed(1)}% ({cbmCalc.containersCountExact.toFixed(2)} contêiner)
                            </span>
                          </div>
                          <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, cbmCalc.container40hcPct)}%` }}
                              className={cn(
                                "h-full rounded-full transition-all duration-300",
                                cbmCalc.container40hcPct > 100 ? "bg-amber-500" : "bg-emerald-500"
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex justify-between items-center text-foreground">
                          <span className="text-muted-foreground font-sans">Paletes Padrão:</span>
                          <span className="font-semibold text-foreground">
                            {cbmCalc.totalPallets.toFixed(1)} paletes ({cbmMetrics.unitsPerPallet} un/palete)
                          </span>
                        </div>

                        <div className="flex justify-between items-center text-foreground">
                          <span className="text-muted-foreground font-sans">Custo Estimado (FOB):</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {fmtBrl(cbmCalc.totalCost)}
                          </span>
                        </div>

                        <div className="text-[9px] text-muted-foreground/80 text-right pt-1 border-t border-emerald-200/50 dark:border-emerald-900/40 font-mono">
                          Cubagem unitária: {cbmMetrics.unitCbm.toFixed(4)} m³/un
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-muted-foreground text-center py-1 font-sans">
                        Digite uma quantidade para simular CBM, contêiner e paletes.
                      </div>
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </td>
        );
      })}
    </tr>
  );
});

// ══════════════════════════════════════════════════════════════════════════
// MAIN HIGH-PERFORMANCE SOP TABLE COMPONENT
// ══════════════════════════════════════════════════════════════════════════
export function SOPTable({
  rows,
  searchTerm,
  sheets,
  activeSheetId,
  onRemoveProduct,
  onUpdateMonth,
  onReorderProducts,
  onMoveProductToSheet,
  onAddMonth,
  onRemoveMonth,
  isNalaPreviewActive = false,
  nalaAdjustmentsMap,
  nalaModifiedPeriodsSet,
}: SOPTableProps) {
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isDragging, setIsDragging] = useState(false);

  // ── Highlighting System State ──
  const [isHighlightToolActive, setIsHighlightToolActive] = useState(false);
  const [selectedHighlightColor, setSelectedHighlightColor] = useState<HighlightColor>("yellow");
  const [cellHighlights, setCellHighlights] = useState<Map<string, HighlightColor>>(new Map());
  const [rowHighlights, setRowHighlights] = useState<Map<number, HighlightColor>>(new Map());
  const [colHighlights, setColHighlights] = useState<Map<string, HighlightColor>>(new Map());

  const toggleCellHighlight = useCallback(
    (key: string) => {
      setCellHighlights((prev) => {
        const next = new Map(prev);
        if (next.get(key) === selectedHighlightColor) {
          next.delete(key);
        } else {
          next.set(key, selectedHighlightColor);
        }
        return next;
      });
    },
    [selectedHighlightColor]
  );

  const toggleRowHighlight = useCallback(
    (materialId: number, color?: HighlightColor) => {
      const c = color || selectedHighlightColor;
      setRowHighlights((prev) => {
        const next = new Map(prev);
        if (next.get(materialId) === c && !color) {
          next.delete(materialId);
        } else {
          next.set(materialId, c);
        }
        return next;
      });
    },
    [selectedHighlightColor]
  );

  const toggleColHighlight = useCallback(
    (periodKey: string, color?: HighlightColor) => {
      const c = color || selectedHighlightColor;
      setColHighlights((prev) => {
        const next = new Map(prev);
        if (next.get(periodKey) === c && !color) {
          next.delete(periodKey);
        } else {
          next.set(periodKey, c);
        }
        return next;
      });
    },
    [selectedHighlightColor]
  );

  const clearAllHighlights = useCallback(() => {
    setCellHighlights(new Map());
    setRowHighlights(new Map());
    setColHighlights(new Map());
  }, []);

  const hasAnyHighlights = cellHighlights.size > 0 || rowHighlights.size > 0 || colHighlights.size > 0;

  // Drag-and-drop state
  // Scenario Simulator State
  const [simulationPercent, setSimulationPercent] = useState<number>(0);
  const [isSavingSimulation, setIsSavingSimulation] = useState<boolean>(false);

  const handleApplySimulationToDB = async () => {
    if (simulationPercent === 0 || !activeSheetId) return;
    setIsSavingSimulation(true);
    try {
      const res = await fetch("/api/sales/sop/batch-adjust-targets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheet_id: activeSheetId,
          percent_adjustment: simulationPercent,
          start_year: currentYear,
          start_month: currentMonth,
        }),
      });
      if (res.ok) {
        toast.success(
          `Cenário de ${simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`} aplicado e salvo com sucesso!`
        );
        const mult = 1 + simulationPercent / 100;
        rows.forEach((r) => {
          r.months.forEach((m) => {
            const isPast = m.year < currentYear || (m.year === currentYear && m.month < currentMonth);
            if (!isPast) {
              onUpdateMonth(r.material_id, m.year, m.month, {
                target_qty: Math.max(0, Math.round((m.target_qty || 0) * mult)),
              });
            }
          });
        });
        setSimulationPercent(0);
      } else {
        toast.error("Erro ao salvar cenário nas metas oficiais.");
      }
    } catch (err) {
      toast.error("Erro de comunicação com o servidor.");
    } finally {
      setIsSavingSimulation(false);
    }
  };

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // References for synchronized linked scrolling (X-axis) using requestAnimationFrame
  const leftScrollRef = useRef<HTMLDivElement>(null);
  const rightScrollRef = useRef<HTMLDivElement>(null);
  const isScrollingSync = useRef<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleScrollLeft = useCallback(() => {
    if (isScrollingSync.current) return;
    isScrollingSync.current = true;
    requestAnimationFrame(() => {
      if (leftScrollRef.current && rightScrollRef.current) {
        rightScrollRef.current.scrollLeft = leftScrollRef.current.scrollLeft;
      }
      isScrollingSync.current = false;
    });
  }, []);

  const handleScrollRight = useCallback(() => {
    if (isScrollingSync.current) return;
    isScrollingSync.current = true;
    requestAnimationFrame(() => {
      if (leftScrollRef.current && rightScrollRef.current) {
        leftScrollRef.current.scrollLeft = rightScrollRef.current.scrollLeft;
      }
      isScrollingSync.current = false;
    });
  }, []);

  // Draggable Divider Handlers with High-Performance rAF
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      animationFrameRef.current = requestAnimationFrame(() => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const newPercent = ((e.clientX - rect.left) / rect.width) * 100;
        if (newPercent >= 15 && newPercent <= 85) {
          setSplitPercent(Math.round(newPercent));
        }
      });
    };

    const handleMouseUp = () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      setIsDragging(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };

    if (isDragging) {
      document.body.style.userSelect = "none";
      document.body.style.cursor = "col-resize";
      window.addEventListener("mousemove", handleMouseMove, { passive: true });
      window.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [isDragging]);

  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const lower = searchTerm.toLowerCase();
    return rows.filter((r) => r.product_name.toLowerCase().includes(lower) || r.product_sku.toLowerCase().includes(lower));
  }, [rows, searchTerm]);

  // Drag & drop handlers
  const handleDragStart = useCallback((e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  }, []);

  const handleDragOver = useCallback(
    (e: React.DragEvent, index: number) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (dragOverIndex !== index) {
        setDragOverIndex(index);
      }
    },
    [dragOverIndex]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent, targetIndex: number) => {
      e.preventDefault();
      if (draggedIndex === null || draggedIndex === targetIndex || !onReorderProducts) {
        setDraggedIndex(null);
        setDragOverIndex(null);
        return;
      }
      const updatedRows = [...rows];
      const [draggedItem] = updatedRows.splice(draggedIndex, 1);
      updatedRows.splice(targetIndex, 0, draggedItem);

      onReorderProducts(updatedRows.map((r) => r.material_id));
      setDraggedIndex(null);
      setDragOverIndex(null);
    },
    [draggedIndex, onReorderProducts, rows]
  );

  const handleDragEnd = useCallback(() => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  }, []);

  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;

  if (rows.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-16 text-center bg-card">
        <div className="w-12 h-12 rounded-full bg-muted/60 border border-border flex items-center justify-center mx-auto mb-3 text-muted-foreground">
          <Package className="w-6 h-6" />
        </div>
        <h4 className="text-sm font-semibold text-foreground mb-1 font-display">
          Nenhum produto adicionado a esta família
        </h4>
        <p className="text-xs text-muted-foreground max-w-sm">
          Clique no botão &quot;Adicionar Produto&quot; acima para incluir SKUs ao ciclo de planejamento.
        </p>
      </div>
    );
  }

  if (filteredRows.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-16 text-center bg-card">
        <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
          Nenhum produto encontrado para a busca &quot;{searchTerm}&quot;.
        </div>
      </div>
    );
  }

  const months = rows[0].months;
  const isCommercialOnly = splitPercent >= 95;
  const isSupplyOnly = splitPercent <= 5;

  return (
    <div className="flex flex-col flex-1 bg-card select-none">
      {/* ── Table Top Toolbar / Split View Mode Switcher ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-4 py-2.5 border-b border-border bg-slate-50/70 dark:bg-zinc-900/50 gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Ratio Selector */}
          <div className="flex items-center rounded-xl border border-border bg-white dark:bg-zinc-800 p-1 text-xs shadow-2xs gap-1">
            <button
              type="button"
              onClick={() => setSplitPercent(100)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                isCommercialOnly
                  ? "bg-blue-600 text-white shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
            >
              <Target className="w-3.5 h-3.5" />
              <span>100% Vendas</span>
            </button>

            <button
              type="button"
              onClick={() => setSplitPercent(70)}
              className={cn(
                "px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                splitPercent === 70
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
            >
              70 / 30
            </button>

            <button
              type="button"
              onClick={() => setSplitPercent(50)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                splitPercent === 50
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>50 / 50</span>
            </button>

            <button
              type="button"
              onClick={() => setSplitPercent(30)}
              className={cn(
                "px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                splitPercent === 30
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
            >
              30 / 70
            </button>

            <button
              type="button"
              onClick={() => setSplitPercent(0)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                isSupplyOnly
                  ? "bg-emerald-600 text-white shadow-2xs font-bold"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>100% Estoque</span>
            </button>
          </div>

          {/* Scenario Simulator */}
          <SOPScenarioSimulator
            simulationPercent={simulationPercent}
            onSimulationChange={setSimulationPercent}
            onResetSimulation={() => setSimulationPercent(0)}
          />

          {/* Highlighting Toolbar */}
          <div className="flex items-center rounded-xl border border-border bg-white dark:bg-zinc-800 p-1 text-xs shadow-2xs gap-1.5">
            <button
              type="button"
              onClick={() => setIsHighlightToolActive(!isHighlightToolActive)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer",
                isHighlightToolActive ? "bg-amber-500 text-white shadow-2xs font-bold" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              )}
              title="Ativar ferramenta de marca-texto"
            >
              <Highlighter className="w-3.5 h-3.5" />
              <span>Destacar</span>
            </button>

            {isHighlightToolActive && (
              <div className="flex items-center gap-1 pl-1 border-l border-border animate-in fade-in-0 duration-150">
                {(Object.keys(HIGHLIGHT_PALETTE) as HighlightColor[]).map((colorKey) => {
                  const pal = HIGHLIGHT_PALETTE[colorKey];
                  const isSelected = selectedHighlightColor === colorKey;

                  return (
                    <button
                      key={colorKey}
                      type="button"
                      onClick={() => setSelectedHighlightColor(colorKey)}
                      className={cn(
                        "w-5 h-5 rounded-full transition-transform cursor-pointer flex items-center justify-center",
                        pal.swatch,
                        isSelected ? "ring-2 ring-foreground scale-110 shadow-xs" : "opacity-80 hover:opacity-100 hover:scale-105"
                      )}
                      title={`Cor: ${pal.name}`}
                    />
                  );
                })}

                {hasAnyHighlights && (
                  <button
                    type="button"
                    onClick={clearAllHighlights}
                    className="flex items-center gap-1 ml-1.5 px-2 py-0.5 rounded text-[10px] text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                    title="Limpar todos os destaques"
                  >
                    <Eraser className="w-3 h-3" />
                    <span>Limpar</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Month Actions & Legend */}
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          {onAddMonth && (
            <Button
              variant="outline"
              size="sm"
              onClick={onAddMonth}
              className="h-7 px-2.5 text-xs font-medium text-primary hover:bg-primary/10 border-border gap-1 cursor-pointer"
              title="Adicionar próximo mês ao planejamento"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar Mês</span>
            </Button>
          )}

          {isNalaPreviewActive && (
            <div className="flex items-center gap-1.5 border-l border-border pl-3 text-xs text-purple-600 font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-600 animate-pulse" />
              <span>Sugestão Nala</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Active Simulation Banner ── */}
      {simulationPercent !== 0 && (
        <div className="bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-orange-500/15 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between text-xs animate-in slide-in-from-top-1 duration-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            <span className="font-bold text-amber-900 dark:text-amber-200">
              Modo Simulação Ativo: {simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`} nas metas futuras
            </span>
            <span className="hidden md:inline text-muted-foreground">
              — Recalculando faturamento, CMV, estoque e rupturas em tempo real sem alterar os dados oficiais
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSimulationPercent(0)}
              className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Descartar Simulação
            </Button>
            <Button
              size="sm"
              disabled={isSavingSimulation}
              onClick={handleApplySimulationToDB}
              className="h-7 px-3 text-xs bg-amber-600 hover:bg-amber-700 text-white font-semibold gap-1.5 shadow-xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingSimulation ? "Salvando..." : "Salvar como Metas Oficiais"}</span>
            </Button>
          </div>
        </div>
      )}

      {/* ── Main Split Container with Draggable Separator ── */}
      <div ref={containerRef} className="flex flex-1 overflow-hidden relative min-h-[460px]">
        {/* ══════════ LEFT PANEL: COMERCIAL ══════════ */}
        {!isSupplyOnly && (
          <div
            style={{ width: isCommercialOnly ? "100%" : `${splitPercent}%` }}
            className={cn(
              "flex flex-col border-r border-border overflow-hidden",
              !isDragging ? "transition-[width] duration-200 ease-out" : "transition-none"
            )}
          >
            <div className="p-2.5 bg-blue-50/50 dark:bg-blue-950/20 border-b border-blue-200/60 dark:border-blue-900/40 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-200 font-display">
                <Target className="w-4 h-4 text-blue-600" />
                <span>PAINEL COMERCIAL (DEMANDA & DRE)</span>
              </div>
              {!isCommercialOnly && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSplitPercent(0)}
                  className="h-6 px-2 text-[10px] text-blue-700 dark:text-blue-300 hover:bg-blue-100 rounded cursor-pointer"
                  title="Ocultar Comercial"
                >
                  <span>Ocultar</span>
                  <ChevronLeft className="w-3 h-3 ml-1" />
                </Button>
              )}
            </div>

            {/* Scrollable Table Area with Direct Instant Linked Scroll */}
            <div ref={leftScrollRef} onScroll={handleScrollLeft} className="overflow-x-auto overflow-y-auto flex-1 overscroll-contain">
              <table className="w-max min-w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-white dark:bg-[#09090b] border-b border-border shadow-2xs z-20">
                  <tr className="h-[46px]">
                    <th className="sticky left-0 bg-white dark:bg-[#09090b] z-30 border-r border-border px-3 py-2 text-left font-bold text-xs text-foreground w-[280px] min-w-[280px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                      <div className="flex items-center justify-between">
                        <span>Produto / SKU</span>
                        <span className="text-[10px] font-mono text-muted-foreground font-normal">{filteredRows.length} itens</span>
                      </div>
                    </th>
                    {months.map((m, idx) => {
                      const periodKey = `${m.year}-${m.month}`;
                      const isNalaPeriod = Boolean(isNalaPreviewActive && nalaModifiedPeriodsSet?.has(periodKey));
                      const colHighlight = colHighlights.get(periodKey);

                      return (
                        <th
                          key={idx}
                          onClick={() => isHighlightToolActive && toggleColHighlight(periodKey)}
                          className={cn(
                            "border-r border-border px-2 py-1.5 text-center text-xs font-bold text-foreground w-[120px] min-w-[120px] transition-colors relative group/col",
                            isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-primary/40",
                            colHighlight
                              ? HIGHLIGHT_PALETTE[colHighlight].bg
                              : isNalaPeriod
                              ? "bg-purple-50/70 dark:bg-purple-950/30 text-purple-700"
                              : "bg-slate-50/50 dark:bg-zinc-900/30"
                          )}
                          title={isHighlightToolActive ? "Clique para destacar esta coluna" : undefined}
                        >
                          <div className="flex flex-col items-center">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-bold text-foreground">
                                {monthShortNames[m.month - 1]} / {m.year}
                              </span>
                              {colHighlight && <span className={cn("w-2 h-2 rounded-full", HIGHLIGHT_PALETTE[colHighlight].dot)} />}
                            </div>
                            <span className="text-[9px] font-mono font-normal text-muted-foreground">Meta • Preço (R$)</span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-border/60">
                  {filteredRows.map((row, index) => (
                    <CommercialRow
                      key={row.material_id}
                      row={row}
                      index={index}
                      isCommercialOnly={isCommercialOnly}
                      isHighlightToolActive={isHighlightToolActive}
                      rowHighlight={rowHighlights.get(row.material_id)}
                      colHighlights={colHighlights}
                      cellHighlights={cellHighlights}
                      currentYear={currentYear}
                      currentMonth={currentMonth}
                      simulationPercent={simulationPercent}
                      draggedIndex={draggedIndex}
                      dragOverIndex={dragOverIndex}
                      onDragStart={handleDragStart}
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      onDragEnd={handleDragEnd}
                      onToggleRowHighlight={toggleRowHighlight}
                      onToggleCellHighlight={toggleCellHighlight}
                      onUpdateMonth={onUpdateMonth}
                      onRemoveProduct={onRemoveProduct}
                      onMoveProductToSheet={onMoveProductToSheet}
                      onExpandSplit={() => setSplitPercent(50)}
                      sheets={sheets}
                      activeSheetId={activeSheetId}
                      canReorder={Boolean(onReorderProducts && !searchTerm.trim())}
                    />
                  ))}
                </tbody>

                {/* Sticky Footer with Totals */}
                <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-zinc-900 border-t-2 border-border font-mono font-bold z-10">
                  <tr className="h-[44px]">
                    <td className="sticky left-0 bg-slate-100 dark:bg-zinc-900 border-r border-border px-3 py-1.5 text-xs text-foreground shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                      <div className="flex items-center gap-1.5">
                        <Calculator className="w-3.5 h-3.5 text-blue-600" />
                        <span>Totais Comerciais</span>
                      </div>
                    </td>
                    {months.map((m, mIdx) => {
                      const monthTotalUnits = filteredRows.reduce((acc, p) => {
                        const cell = p.months[mIdx];
                        const isPast = cell.year < currentYear || (cell.year === currentYear && cell.month < currentMonth);
                        return acc + (isPast ? cell.consolidated_qty : cell.target_qty || 0);
                      }, 0);
                      const monthTotalRev = filteredRows.reduce((acc, p) => {
                        const cell = p.months[mIdx];
                        const isPast = cell.year < currentYear || (cell.year === currentYear && cell.month < currentMonth);
                        const qty = isPast ? cell.consolidated_qty : cell.target_qty || 0;
                        return acc + qty * (cell.target_price || 0);
                      }, 0);

                      return (
                        <td key={mIdx} className="border-r border-border px-1.5 py-1 text-center">
                          <div className="flex flex-col text-[10px]">
                            <span className="text-blue-700 dark:text-blue-300 font-bold">{monthTotalUnits.toLocaleString("pt-BR")} un</span>
                            <span className="text-[8.5px] text-muted-foreground font-normal">{fmtBrl(monthTotalRev)}</span>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* ══════════ DRAGGABLE SPLIT DIVIDER ══════════ */}
        {!isCommercialOnly && !isSupplyOnly && (
          <div
            onMouseDown={handleMouseDown}
            className={cn(
              "w-2.5 hover:w-3 bg-slate-200 dark:bg-zinc-800 hover:bg-indigo-500 transition-colors cursor-col-resize z-30 flex items-center justify-center relative group shrink-0",
              isDragging && "bg-indigo-600 w-3"
            )}
            title="Arraste para ajustar a divisão da tela"
          >
            <GripVertical className="w-3 h-3 text-muted-foreground group-hover:text-white pointer-events-none" />
          </div>
        )}

        {/* ══════════ RIGHT PANEL: SUPRIMENTOS ══════════ */}
        {!isCommercialOnly && (
          <div
            style={{ width: isSupplyOnly ? "100%" : `${100 - splitPercent}%` }}
            className={cn(
              "flex flex-col overflow-hidden",
              !isDragging ? "transition-[width] duration-200 ease-out" : "transition-none"
            )}
          >
            <div className="p-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-emerald-200/60 dark:border-emerald-900/40 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200 font-display">
                <Boxes className="w-4 h-4 text-emerald-600" />
                <span>PAINEL SUPRIMENTOS (OFERTA & HEATMAP)</span>
              </div>
              {!isSupplyOnly && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSplitPercent(100)}
                  className="h-6 px-2 text-[10px] text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 rounded cursor-pointer"
                  title="Ocultar Suprimentos"
                >
                  <span>Ocultar</span>
                  <ChevronRight className="w-3 h-3 ml-1" />
                </Button>
              )}
            </div>

            {/* Scrollable Table Area with Direct Instant Linked Scroll */}
            <div ref={rightScrollRef} onScroll={handleScrollRight} className="overflow-x-auto overflow-y-auto flex-1 overscroll-contain">
              <table className="w-max min-w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-white dark:bg-[#09090b] border-b border-border shadow-2xs z-20">
                  <tr className="h-[46px]">
                    {isSupplyOnly && (
                      <th className="sticky left-0 bg-white dark:bg-[#09090b] z-30 border-r border-border px-3 py-2 text-left font-bold text-xs text-foreground w-[280px] min-w-[280px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                        Produto / SKU
                      </th>
                    )}
                    {months.map((m, idx) => {
                      const periodKey = `${m.year}-${m.month}`;
                      const isNalaPeriod = Boolean(isNalaPreviewActive && nalaModifiedPeriodsSet?.has(periodKey));
                      const colHighlight = colHighlights.get(periodKey);

                      return (
                        <th
                          key={idx}
                          onClick={() => isHighlightToolActive && toggleColHighlight(periodKey)}
                          className={cn(
                            "border-r border-border px-2 py-1.5 text-center text-xs font-bold text-foreground w-[120px] min-w-[120px] transition-colors relative group/col",
                            isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-primary/40",
                            colHighlight
                              ? HIGHLIGHT_PALETTE[colHighlight].bg
                              : isNalaPeriod
                              ? "bg-purple-50/70 dark:bg-purple-950/30 text-purple-700"
                              : "bg-slate-50/50 dark:bg-zinc-900/30"
                          )}
                          title={isHighlightToolActive ? "Clique para destacar esta coluna" : undefined}
                        >
                          <div className="flex flex-col items-center">
                            <div className="flex items-center gap-1">
                              <span className="text-xs font-bold text-foreground">
                                {monthShortNames[m.month - 1]} / {m.year}
                              </span>
                              {colHighlight && <span className={cn("w-2 h-2 rounded-full", HIGHLIGHT_PALETTE[colHighlight].dot)} />}
                            </div>
                            <span className="text-[9px] font-mono font-normal text-muted-foreground">Estoque • Compra</span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="divide-y divide-border/60">
                  {filteredRows.map((row) => (
                    <SupplyRow
                      key={row.material_id}
                      row={row}
                      isSupplyOnly={isSupplyOnly}
                      isHighlightToolActive={isHighlightToolActive}
                      rowHighlight={rowHighlights.get(row.material_id)}
                      colHighlights={colHighlights}
                      cellHighlights={cellHighlights}
                      currentYear={currentYear}
                      currentMonth={currentMonth}
                      isNalaPreviewActive={isNalaPreviewActive}
                      nalaAdjustmentsMap={nalaAdjustmentsMap}
                      simulationPercent={simulationPercent}
                      onToggleRowHighlight={toggleRowHighlight}
                      onToggleCellHighlight={toggleCellHighlight}
                      onUpdateMonth={onUpdateMonth}
                    />
                  ))}
                </tbody>

                {/* Sticky Footer with Supply Totals */}
                <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-zinc-900 border-t-2 border-border font-mono font-bold z-10">
                  <tr className="h-[44px]">
                    {isSupplyOnly && (
                      <td className="sticky left-0 bg-slate-100 dark:bg-zinc-900 border-r border-border px-3 py-1.5 text-xs text-foreground shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                        Totais de Suprimentos
                      </td>
                    )}
                    {months.map((m, mIdx) => {
                      const monthPurchases = filteredRows.reduce((acc, p) => acc + (p.months[mIdx]?.planned_purchase_qty || 0), 0);
                      const monthCbm = filteredRows.reduce((acc, p) => {
                        const qty = p.months[mIdx]?.planned_purchase_qty || 0;
                        const metrics = getProductCbmMetrics(p.material_id, p.product_sku, p.product_name, p.unit_cbm, p.units_per_pallet);
                        return acc + qty * metrics.unitCbm;
                      }, 0);
                      const monthContainerPct = (monthCbm / CONTAINER_40HC_CAPACITY_CBM) * 100;
                      const monthRuptures = filteredRows.filter((p) => (p.months[mIdx]?.projected_stock || 0) < 0).length;

                      return (
                        <td key={mIdx} className="border-r border-border px-1.5 py-1 text-center">
                          <div className="flex flex-col text-[10px]">
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                              {monthPurchases > 0 ? `+${monthPurchases.toLocaleString("pt-BR")}` : "0"} un
                            </span>
                            {monthCbm > 0 ? (
                              <span 
                                className="text-[8.5px] font-mono text-emerald-800 dark:text-emerald-300 font-semibold"
                                title={`Volume CBM do Mês: ${monthCbm.toFixed(2)} m³ | Ocupação: ${monthContainerPct.toFixed(1)}% do contêiner 40HC (68 m³)`}
                              >
                                {monthCbm.toFixed(1)} m³ ({monthContainerPct.toFixed(0)}%)
                              </span>
                            ) : (
                              <span className={cn("text-[8.5px] font-normal", monthRuptures > 0 ? "text-rose-600 font-bold" : "text-muted-foreground")}>
                                {monthRuptures > 0 ? `${monthRuptures} rupturas` : "0 rupturas"}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
