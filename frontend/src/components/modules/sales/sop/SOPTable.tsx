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
  Copy,
  Save
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { SOPScenarioSimulator } from "./SOPScenarioSimulator";
import { SOPMatrixRow, SOPMonthData, SOPSheet, NalaMonthlyAdjustment, SOPConsolidatedMonthTotal } from "./types";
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
  consolidatedTotals?: SOPConsolidatedMonthTotal[];
  activeSheetName?: string;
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

/** 
 * Formatação condicional estrita POR VALOR (Estilo Excel 3-Color Scale):
 * Garante que células com o mesmo número tenham SEMPRE a mesma cor e que 0/negativos sejam sempre VERMELHOS.
 */
function getStockHealth(projectedStock: number, targetSales: number) {
  const coverage = targetSales > 0 ? projectedStock / targetSales : 0;
  const days = Math.round(coverage * 30);

  // ── 1. RUPTURAS / NEGATIVO (Vermelho Escarlate) ──
  if (projectedStock < 0) {
    return {
      status: "rupture-negative",
      label: `Ruptura (${projectedStock.toLocaleString("pt-BR")} un)`,
      bgClass: "bg-[#f87171] dark:bg-rose-900 hover:bg-[#ef4444]",
      colorText: "text-[#450a0a] dark:text-white font-black",
      badgeClass: "bg-rose-200 text-rose-900 border-rose-400",
      coverageDays: 0,
      coverageMonths: 0,
    };
  }

  // ── 2. ESTOQUE ZERO (0 unidades -> SEMPRE VERMELHO ALERTA EXCEL) ──
  if (projectedStock === 0) {
    return {
      status: "zero",
      label: "Estoque Zerado (0 un)",
      bgClass: "bg-[#fca5a5] dark:bg-rose-950/80 hover:bg-[#f87171]",
      colorText: "text-[#7f1d1d] dark:text-rose-100 font-black",
      badgeClass: "bg-rose-100 text-rose-900 border-rose-300",
      coverageDays: 0,
      coverageMonths: 0,
    };
  }

  // ── 3. VALOR 1 a 150 un -> LARANJA / CORAL ALERTA (ex: 50, 136) ──
  if (projectedStock <= 150) {
    return {
      status: "orange-low",
      label: `Estoque Baixo (${projectedStock} un)`,
      bgClass: "bg-[#fed7aa] dark:bg-orange-950/70 hover:bg-[#fdba74]",
      colorText: "text-[#7c2d12] dark:text-orange-100 font-extrabold",
      badgeClass: "bg-orange-100 text-orange-900 border-orange-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 4. VALOR 151 a 300 un -> AMARELO PASTEL (ex: 160, 180, 203, 232, 265, 284) ──
  if (projectedStock <= 300) {
    return {
      status: "yellow-amber",
      label: `Estoque Mínimo (${projectedStock} un)`,
      bgClass: "bg-[#fef08a] dark:bg-yellow-950/60 hover:bg-[#fde047]",
      colorText: "text-[#713f12] dark:text-yellow-100 font-extrabold",
      badgeClass: "bg-yellow-100 text-yellow-900 border-yellow-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 5. VALOR 301 a 500 un -> VERDE LIMA / AMARELO-ESVERDEADO (ex: 314, 334, 350, 430, 480) ──
  if (projectedStock <= 500) {
    return {
      status: "lime-moderate",
      label: `Estoque Moderado (${projectedStock} un)`,
      bgClass: "bg-[#ecfccb] dark:bg-lime-950/50 hover:bg-[#d9f99d]",
      colorText: "text-[#365314] dark:text-lime-100 font-bold",
      badgeClass: "bg-lime-100 text-lime-800 border-lime-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 6. VALOR 501 a 750 un -> MENTA SUAVE / VERDE CLARO (ex: 503, 535, 560, 650, 680, 730) ──
  if (projectedStock <= 750) {
    return {
      status: "mint-light",
      label: `Estoque Ideal (${projectedStock} un)`,
      bgClass: "bg-[#dcfce7] dark:bg-emerald-950/50 hover:bg-[#bbf7d0]",
      colorText: "text-[#14532d] dark:text-emerald-100 font-bold",
      badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 7. VALOR 751 a 1.000 un -> MENTA MÉDIO (ex: 760, 780, 803, 860, 920, 950, 980) ──
  if (projectedStock <= 1000) {
    return {
      status: "mint-medium",
      label: `Estoque Robusto (${projectedStock} un)`,
      bgClass: "bg-[#bbf7d0] dark:bg-emerald-950/70 hover:bg-[#86efac]",
      colorText: "text-[#064e3b] dark:text-emerald-100 font-extrabold",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 8. VALOR 1.001 a 1.250 un -> MENTA VIBRANTE (ex: 1.034, 1.055, 1.066, 1.080, 1.103, 1.240) ──
  if (projectedStock <= 1250) {
    return {
      status: "mint-vibrant",
      label: `Estoque Alto (${projectedStock} un)`,
      bgClass: "bg-[#a7f3d0] dark:bg-emerald-900/60 hover:bg-[#6ee7b7]",
      colorText: "text-[#064e3b] dark:text-emerald-50 font-black",
      badgeClass: "bg-emerald-200 text-emerald-900 border-emerald-400",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 9. VALOR > 1.250 un -> VERDE ESMERALDA INTENSO (ex: 1.260, 1.395) ──
  return {
    status: "emerald-max",
    label: `Estoque Máximo (${projectedStock} un)`,
    bgClass: "bg-[#6ee7b7] dark:bg-emerald-900/80 hover:bg-[#34d399]",
    colorText: "text-[#022c22] dark:text-white font-black",
    badgeClass: "bg-emerald-300 text-emerald-950 border-emerald-500",
    coverageDays: days,
    coverageMonths: coverage,
  };
}

function getEffectivePurchase(
  row: SOPMatrixRow,
  month: SOPMonthData,
  isNalaPreviewActive?: boolean,
  nalaAdjustmentsMap?: Map<string, NalaMonthlyAdjustment>,
) {
  const nalaKey = `${row.material_id}-${month.year}-${month.month}`;
  const nalaAdjustment = nalaAdjustmentsMap?.get(nalaKey);
  const hasNalaAdjustment = Boolean(
    isNalaPreviewActive
    && nalaAdjustment
    && nalaAdjustment.suggested_purchase_qty !== month.planned_purchase_qty,
  );
  return hasNalaAdjustment
    ? nalaAdjustment!.suggested_purchase_qty
    : month.planned_purchase_qty;
}

function getTargetSales(
  month: SOPMonthData,
  currentYear: number,
  currentMonth: number,
  simulationPercent?: number,
) {
  const isPast = month.year < currentYear
    || (month.year === currentYear && month.month < currentMonth);
  if (isPast) return month.consolidated_qty;
  return simulationPercent !== 0
    ? Math.max(0, Math.round((month.target_qty || 0) * (1 + (simulationPercent || 0) / 100)))
    : month.target_qty;
}

function getRunningStock(
  row: SOPMatrixRow,
  monthIndex: number,
  currentYear: number,
  currentMonth: number,
  isNalaPreviewActive?: boolean,
  nalaAdjustmentsMap?: Map<string, NalaMonthlyAdjustment>,
  simulationPercent?: number,
) {
  return row.months.slice(0, monthIndex + 1).reduce((stock, month, index, months) => {
    const purchase = getEffectivePurchase(row, month, isNalaPreviewActive, nalaAdjustmentsMap);
    if (index === 0) return row.initial_stock + purchase;

    const previousMonth = months[index - 1];
    const previousSales = getTargetSales(
      previousMonth,
      currentYear,
      currentMonth,
      simulationPercent,
    );
    return Math.max(0, stock - previousSales) + purchase;
  }, row.initial_stock);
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
                      onFocus={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isHighlightToolActive) {
                          onToggleCellHighlight(cellKey);
                        }
                      }}
                      className="w-full text-center text-[12px] font-mono font-bold text-blue-800 dark:text-blue-300 bg-transparent border-0 outline-none tabular-nums p-0 leading-none cursor-text"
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
                        onFocus={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isHighlightToolActive) {
                            onToggleCellHighlight(cellKey);
                          }
                        }}
                        className="w-14 text-center bg-transparent border-0 outline-none font-mono text-foreground/80 hover:text-foreground focus:text-foreground focus:bg-background/80 focus:ring-1 focus:ring-primary/40 rounded px-0.5 tabular-nums text-[9.5px] cursor-text"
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
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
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

/**
 * Normaliza o nome do produto para agrupar famílias oficiais do catálogo/inventário
 * (127v e 220v, códigos de modelo e potências formam o MESMO GRUPO DE PRODUTO)
 */
export function getProductFamilyName(productName: string, sku?: string): string {
  const cleanSku = (sku || "").trim();
  const name = (productName || "").toLowerCase();

  // 1. Mapeamento Direto por SKU / Código Oficial da Novoon
  if (cleanSku === "5000" || cleanSku === "5001") return "Air Fryer 12L";
  if (cleanSku === "5014" || cleanSku === "5015") return "Air Fryer 8L";
  if (cleanSku === "5002" || cleanSku === "5003") return "Air Fryer 4.5L Digital";
  if (cleanSku === "5016" || cleanSku === "5017") return "Air Fryer 4.5L Analógica";
  if (cleanSku === "5012" || cleanSku === "5013") return "Air Fryer 2.5L";
  if (cleanSku === "5018" || cleanSku === "5019") return "Mini Air Fryer 2L";
  if (cleanSku === "5006" || cleanSku === "5007") return "Kit Mixer Inox";
  if (cleanSku === "5010" || cleanSku === "5011") return "Kit Mixer";
  if (cleanSku === "5004" || cleanSku === "5005") return "Mixer Inox";
  if (cleanSku === "5008" || cleanSku === "5009") return "Mixer";

  // 2. Mapeamento Semântico dos Grupos do Inventário
  if (name.includes("12l") || name.includes("12 litros") || name.includes("rc008")) {
    return "Air Fryer 12L";
  }
  if (name.includes("8l") || name.includes("8 litros") || name.includes("ra861d")) {
    return "Air Fryer 8L";
  }
  if (name.includes("4.5l digital") || name.includes("4,5l digital") || name.includes("ra430dv")) {
    return "Air Fryer 4.5L Digital";
  }
  if (name.includes("4.5l anal") || name.includes("4,5l anal") || name.includes("ra430m")) {
    return "Air Fryer 4.5L Analógica";
  }
  if (name.includes("2.5l") || name.includes("2,5l") || name.includes("ra311m")) {
    return "Air Fryer 2.5L";
  }
  if (name.includes("2l") || name.includes("2 litros") || name.includes("ra220m") || name.includes("mini")) {
    return "Mini Air Fryer 2L";
  }
  if (name.includes("kit mix") && (name.includes("inox") || name.includes("801c"))) {
    return "Kit Mixer Inox";
  }
  if (name.includes("kit mix")) {
    return "Kit Mixer";
  }
  if (name.includes("mix") && (name.includes("inox") || name.includes("801c"))) {
    return "Mixer Inox";
  }
  if (name.includes("mix")) {
    return "Mixer";
  }
  if (name.includes("press") && (name.includes("5l") || name.includes("5 litros"))) {
    return "Panela Pressão 5L";
  }
  if (name.includes("arroz")) {
    return "Panela Arroz 1.5L";
  }

  // 3. Fallback inteligente: remove voltagens, potências, traços e espaços duplicados
  return (productName || "")
    .replace(/\s*-\s*/g, " ")
    .replace(/\s*\b(127v|220v|127\s*v|220\s*v|bivolt|\(127v\)|\(220v\))\b/gi, "")
    .replace(/\s*\b\d+\s*w\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ContainerShipmentInfo {
  isSolo: boolean;
  type: "solo" | "shared";
  cbmPct: number;
  itemCbm: number;
  totalFamilyCbm: number;
  totalFamilyQty: number;
  familyName: string;
  partnerFamilies: { name: string; qty: number; cbmPct: number }[];
  containerLabel: string;
}

/**
 * Analisa matematicamente se as compras programadas no mês formam contêineres Solos (FCL 40HC) ou Compartilhados (Multi-SKU)
 */
export function analyzeMonthlyContainerShipments(
  allRows: SOPMatrixRow[],
  year: number,
  month: number,
  isNalaPreviewActive?: boolean,
  nalaAdjustmentsMap?: Map<string, NalaMonthlyAdjustment>
): Map<number, ContainerShipmentInfo> {
  const result = new Map<number, ContainerShipmentInfo>();

  const monthlyPurchases: {
    materialId: number;
    productName: string;
    productSku: string;
    familyName: string;
    qty: number;
    unitCbm: number;
    itemCbm: number;
  }[] = [];

  allRows.forEach((r) => {
    const m = r.months.find((item) => item.year === year && item.month === month);
    if (!m) return;

    const nalaKey = `${r.material_id}-${m.year}-${m.month}`;
    const nalaAdj = nalaAdjustmentsMap?.get(nalaKey);
    const isModifiedByNala = Boolean(isNalaPreviewActive && nalaAdj && nalaAdj.suggested_purchase_qty !== m.planned_purchase_qty);
    const effectivePurchase = isModifiedByNala ? nalaAdj!.suggested_purchase_qty : m.planned_purchase_qty;

    if (effectivePurchase > 0) {
      const cbmMetrics = getProductCbmMetrics(r.material_id, r.product_sku, r.product_name, r.unit_cbm, r.units_per_pallet);
      const itemCbm = effectivePurchase * cbmMetrics.unitCbm;
      const familyName = getProductFamilyName(r.product_name, r.product_sku);

      monthlyPurchases.push({
        materialId: r.material_id,
        productName: r.product_name,
        productSku: r.product_sku,
        familyName,
        qty: effectivePurchase,
        unitCbm: cbmMetrics.unitCbm,
        itemCbm,
      });
    }
  });

  if (monthlyPurchases.length === 0) return result;

  // Agrupamento por família (127v e 220v somam na mesma família)
  const familyAggregates: Record<string, { totalCbm: number; totalQty: number; rows: typeof monthlyPurchases }> = {};
  monthlyPurchases.forEach((p) => {
    if (!familyAggregates[p.familyName]) {
      familyAggregates[p.familyName] = { totalCbm: 0, totalQty: 0, rows: [] };
    }
    familyAggregates[p.familyName].totalCbm += p.itemCbm;
    familyAggregates[p.familyName].totalQty += p.qty;
    familyAggregates[p.familyName].rows.push(p);
  });

  const uniqueFamilies = Object.keys(familyAggregates);

  monthlyPurchases.forEach((p) => {
    const fam = familyAggregates[p.familyName];
    const cbmPct = Math.round((p.itemCbm / CONTAINER_40HC_CAPACITY_CBM) * 100);
    const familyCbmPct = Math.round((fam.totalCbm / CONTAINER_40HC_CAPACITY_CBM) * 100);

    // Se a família somada ocupa >= 45 m³ (aprox. 70% do 40HC útil de 65 m³) OU se a compra individual ocupa >= 45 m³
    const isSolo = fam.totalCbm >= 45.0 || p.itemCbm >= 45.0;

    const partnerFamilies = uniqueFamilies
      .filter((fName) => fName !== p.familyName)
      .map((fName) => ({
        name: fName,
        qty: familyAggregates[fName].totalQty,
        cbmPct: Math.round((familyAggregates[fName].totalCbm / CONTAINER_40HC_CAPACITY_CBM) * 100),
      }));

    result.set(p.materialId, {
      isSolo,
      type: isSolo ? "solo" : "shared",
      cbmPct,
      itemCbm: p.itemCbm,
      totalFamilyCbm: fam.totalCbm,
      totalFamilyQty: fam.totalQty,
      familyName: p.familyName,
      partnerFamilies,
      containerLabel: isSolo ? "1x 40HC Solo" : `Misto (${cbmPct}% 40HC)`,
    });
  });

  return result;
}

// ══════════════════════════════════════════════════════════════════════════
// MEMOIZED SUPPLY ROW COMPONENT
// ══════════════════════════════════════════════════════════════════════════
const SupplyRow = memo(function SupplyRow({
  row,
  allRows,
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
  allRows: SOPMatrixRow[];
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

        const runningStock = getRunningStock(
          row,
          mIdx,
          currentYear,
          currentMonth,
          isNalaPreviewActive,
          nalaAdjustmentsMap,
          simulationPercent,
        );

        const effectiveProjectedStock = isNalaPreviewActive || simulationPercent !== 0 ? runningStock : m.projected_stock;
        const health = getStockHealth(effectiveProjectedStock, targetSales);
        const cbmMetrics = getProductCbmMetrics(row.material_id, row.product_sku, row.product_name, row.unit_cbm, row.units_per_pallet);
        const unitCost = row.unit_cost || 71.82;
        const cbmCalc = calculatePurchaseCbm(effectivePurchase, cbmMetrics, unitCost);

        const shipmentAnalysis = analyzeMonthlyContainerShipments(allRows, m.year, m.month, isNalaPreviewActive, nalaAdjustmentsMap);
        const shipmentInfo = shipmentAnalysis.get(row.material_id);
        
        const hasPurchase = effectivePurchase > 0;
        const isRupture = effectiveProjectedStock < 0;

        const cellKey = `${row.material_id}-${m.year}-${m.month}-stock`;
        const cellHighlight = cellHighlights.get(cellKey);
        const colHighlight = colHighlights.get(`${m.year}-${m.month}`);
        const effectiveHighlight = cellHighlight || colHighlight || rowHighlight;

        const stockUnitsSafe = Math.max(0, effectiveProjectedStock);
        const stockValue = stockUnitsSafe * unitCost;
        const storageRateUnit = 2.50; // R$ 2,50/un/mês
        const storageCost = stockUnitsSafe * storageRateUnit;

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

                  {/* Bottom: Chegada Planejada (Identificação Solo vs Compartilhado) */}
                  <div className="mt-1 flex items-center justify-center w-full min-h-[18px]">
                    {isModifiedByNala ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-700 text-white text-[9.5px] font-mono font-bold shadow-xs animate-pulse">
                        <Sparkles className="w-2.5 h-2.5 text-purple-200 shrink-0" />
                        <span>+{effectivePurchase}</span>
                      </span>
                    ) : hasPurchase ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-white text-[9.5px] font-mono font-bold shadow-xs transition-all",
                          shipmentInfo?.isSolo
                            ? "bg-[#002060] dark:bg-blue-950 border border-blue-400/40"
                            : "bg-[#4338ca] dark:bg-indigo-950 border border-indigo-400/50"
                        )}
                        title={
                          shipmentInfo?.isSolo
                            ? `🚢 1x 40HC Solo (100% Monoproduto) • Volume: ${cbmCalc.totalCbm.toFixed(1)} m³ (${cbmCalc.container40hcPct.toFixed(0)}% 40HC)`
                            : `📦 Contêiner Compartilhado (Multi-SKU • ${shipmentInfo?.cbmPct || 50}% do 40HC) • Volume: ${cbmCalc.totalCbm.toFixed(1)} m³`
                        }
                      >
                        {shipmentInfo?.isSolo ? (
                          <Ship className="w-2.5 h-2.5 text-blue-200 shrink-0" />
                        ) : (
                          <Boxes className="w-2.5 h-2.5 text-indigo-200 shrink-0" />
                        )}
                        <span>+{effectivePurchase.toLocaleString("pt-BR")}</span>
                        <span
                          className={cn(
                            "text-[7.5px] px-1 py-0 rounded font-sans uppercase font-medium tracking-tight",
                            shipmentInfo?.isSolo ? "bg-blue-400/20 text-blue-100" : "bg-indigo-400/30 text-indigo-100"
                          )}
                        >
                          {shipmentInfo?.isSolo ? "Solo" : "Misto"}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[9.5px] font-mono text-muted-foreground/50 hover:text-foreground/90 transition-colors cursor-pointer py-0.5 px-1 rounded hover:bg-black/5 dark:hover:bg-white/10">
                        + Compra
                      </span>
                    )}
                  </div>
                </div>
              </PopoverTrigger>

              <PopoverContent
                side="top"
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
                className="w-88 p-4 text-xs shadow-2xl border-border bg-white dark:bg-zinc-900 text-foreground space-y-3 rounded-xl z-50 font-sans"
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
                        : health.status === "zero"
                        ? "bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800"
                        : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800"
                    )}
                  >
                    {health.label}
                  </span>
                </div>

                {/* ── CAMPO DE ENTRADA / EDIÇÃO DIRETA DE COMPRA PLANEJADA ── */}
                <div className="p-2.5 bg-slate-50 dark:bg-zinc-800/80 rounded-xl border border-border/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-foreground flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Chegada de Compras (Unidades):</span>
                    </label>
                    {effectivePurchase > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() =>
                          onUpdateMonth(row.material_id, m.year, m.month, {
                            planned_purchase_qty: 0,
                          })
                        }
                        className="h-5 px-1.5 text-[10px] text-destructive hover:bg-destructive/10 cursor-pointer"
                      >
                        Zerar
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={m.planned_purchase_qty !== undefined && m.planned_purchase_qty !== null ? m.planned_purchase_qty : ""}
                      onChange={(e) =>
                        onUpdateMonth(row.material_id, m.year, m.month, {
                          planned_purchase_qty: Math.max(0, parseInt(e.target.value) || 0),
                        })
                      }
                      placeholder="0 unidades"
                      className="flex-1 h-8 px-2.5 rounded-lg border border-border bg-white dark:bg-zinc-900 font-mono font-bold text-xs text-foreground focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                    {cbmMetrics.unitsPerPallet > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onUpdateMonth(row.material_id, m.year, m.month, {
                            planned_purchase_qty: (m.planned_purchase_qty || 0) + cbmMetrics.unitsPerPallet,
                          })
                        }
                        className="h-8 px-2 text-[10px] font-mono whitespace-nowrap gap-1 cursor-pointer bg-white dark:bg-zinc-900 shrink-0 border-border"
                        title={`Adicionar 1 palete (+${cbmMetrics.unitsPerPallet} un)`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>+{cbmMetrics.unitsPerPallet}</span>
                      </Button>
                    )}
                  </div>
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
                      {health.status.startsWith("rupture") ? "Ruptura Prevista" : `${health.coverageDays} dias (${health.coverageMonths.toFixed(1)}m)`}
                    </span>
                  </div>
                </div>

                {/* ── CARD INTERATIVO DE COMPRAS & CBM (SOLO VS COMPARTILHADO) ── */}
                <div className="pt-2 border-t border-border/60">
                  <div
                    className={cn(
                      "p-2.5 rounded-lg border space-y-2.5",
                      shipmentInfo?.isSolo
                        ? "border-blue-200/80 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30"
                        : "border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        {shipmentInfo?.isSolo ? (
                          <>
                            <Ship className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="text-blue-950 dark:text-blue-200">1x 40HC Solo (FCL Monoproduto)</span>
                          </>
                        ) : (
                          <>
                            <Boxes className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                            <span className="text-indigo-950 dark:text-indigo-200">Contêiner Compartilhado (Multi-SKU)</span>
                          </>
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-[9.5px] font-mono font-semibold px-1.5 py-0.5 rounded border",
                          shipmentInfo?.isSolo
                            ? "text-blue-700 dark:text-blue-400 bg-blue-100/80 dark:bg-blue-900/50 border-blue-200 dark:border-blue-800"
                            : "text-indigo-700 dark:text-indigo-400 bg-indigo-100/80 dark:bg-indigo-900/50 border-indigo-200 dark:border-indigo-800"
                        )}
                      >
                        {shipmentInfo?.cbmPct || cbmCalc.container40hcPct.toFixed(0)}% do 40HC
                      </span>
                    </div>

                    {/* Detalhamento de parceiros compartilhando o contêiner no mesmo mês */}
                    {!shipmentInfo?.isSolo && shipmentInfo?.partnerFamilies && shipmentInfo.partnerFamilies.length > 0 && (
                      <div className="p-2 bg-white/90 dark:bg-zinc-900/90 border border-indigo-200/60 dark:border-indigo-800/50 rounded-md space-y-1 text-[11px] font-sans">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                          📦 Dividindo espaço com em {monthShortNames[m.month - 1]}:
                        </span>
                        {shipmentInfo.partnerFamilies.map((pf, pIdx) => (
                          <div key={pIdx} className="flex justify-between items-center text-foreground font-mono text-[10.5px]">
                            <span className="truncate max-w-[170px]">• {pf.name}</span>
                            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                              +{pf.qty} un ({pf.cbmPct}% 40HC)
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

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
  consolidatedTotals = [],
  activeSheetName,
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
                      allRows={filteredRows}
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

                {/* Sticky Footer with Supply Totals (Aba Atual & Consolidado Geral) */}
                <tfoot className="sticky bottom-0 bg-slate-100 dark:bg-zinc-900 border-t-2 border-border font-mono font-bold z-10 divide-y divide-border">
                  {/* Linha 1: Total da Aba */}
                  <tr className="h-[44px]">
                    {isSupplyOnly && (
                      <td className="sticky left-0 bg-slate-100 dark:bg-zinc-900 border-r border-border px-3 py-1.5 text-xs text-foreground shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                        <div className="flex flex-col">
                          <span className="font-bold text-foreground">Total da Aba</span>
                          <span className="text-[10px] text-muted-foreground font-sans font-normal truncate">
                            {activeSheetName || "Categoria Atual"}
                          </span>
                        </div>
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

                      const containersCount = monthCbm / CONTAINER_40HC_CAPACITY_CBM;
                      const isNearInt = Math.abs(containersCount - Math.round(containersCount)) <= 0.12;
                      const containerBadge = isNearInt
                        ? `${Math.round(containersCount)}x 40HC`
                        : `${containersCount.toFixed(1)}x 40HC`;

                      return (
                        <td key={mIdx} className="border-r border-border px-1.5 py-1 text-center bg-slate-50 dark:bg-zinc-900">
                          <div className="flex flex-col text-[10px] items-center justify-center">
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                              {monthPurchases > 0 ? `+${monthPurchases.toLocaleString("pt-BR")}` : "0"} un
                            </span>
                            {monthCbm > 0 ? (
                              <span 
                                className="text-[8.5px] font-mono text-emerald-800 dark:text-emerald-300 font-semibold cursor-help tracking-tight"
                                title={`Volume da Aba: ${monthCbm.toFixed(2)} m³ | Equivalente a ${containersCount.toFixed(2)} contêineres 40HC (${monthContainerPct.toFixed(0)}% de 65 m³)`}
                              >
                                {containerBadge} <span className="opacity-75 font-normal">({monthCbm.toFixed(1)} m³)</span>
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

                  {/* Linha 2: Total Geral Consolidado da Empresa (se disponível) */}
                  {consolidatedTotals && consolidatedTotals.length > 0 && (
                    <tr className="h-[40px] bg-slate-200/90 dark:bg-zinc-800/90">
                      {isSupplyOnly && (
                        <td className="sticky left-0 bg-slate-200 dark:bg-zinc-800 border-r border-border px-3 py-1 text-xs text-foreground shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                            <div className="flex flex-col">
                              <span className="font-bold text-blue-950 dark:text-blue-200 text-[11px]">Total Geral</span>
                              <span className="text-[9px] text-muted-foreground font-sans font-normal">Todas as Abas</span>
                            </div>
                          </div>
                        </td>
                      )}
                      {months.map((m, mIdx) => {
                        const cons = consolidatedTotals.find((ct) => ct.year === m.year && ct.month === m.month);
                        const totalQty = cons?.total_purchase_qty || 0;
                        const totalCbm = cons?.total_cbm || 0;
                        const totalC40 = totalCbm / CONTAINER_40HC_CAPACITY_CBM;
                        const isNearInt = Math.abs(totalC40 - Math.round(totalC40)) <= 0.12;
                        const badge = isNearInt
                          ? `${Math.round(totalC40)}x 40HC`
                          : `${totalC40.toFixed(1)}x 40HC`;

                        return (
                          <td key={mIdx} className="border-r border-border px-1.5 py-1 text-center bg-slate-200/60 dark:bg-zinc-800/60">
                            <div className="flex flex-col text-[10px] items-center justify-center">
                              <span className="text-blue-950 dark:text-blue-200 font-black">
                                {totalQty > 0 ? `+${totalQty.toLocaleString("pt-BR")}` : "0"} un
                              </span>
                              {totalCbm > 0 ? (
                                <span 
                                  className="text-[8.5px] font-mono text-blue-900 dark:text-blue-300 font-bold cursor-help tracking-tight"
                                  title={`Volume Consolidado da Empresa: ${totalCbm.toFixed(2)} m³ | Equivalente a ${totalC40.toFixed(2)} contêineres 40HC (${((totalCbm/65)*100).toFixed(0)}% de 65 m³)`}
                                >
                                  🚢 {badge} <span className="opacity-75 font-normal">({totalCbm.toFixed(1)} m³)</span>
                                </span>
                              ) : (
                                <span className="text-[8.5px] font-normal text-muted-foreground">-</span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
