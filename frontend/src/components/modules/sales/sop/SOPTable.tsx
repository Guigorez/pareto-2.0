"use client";

import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useRef, useCallback, useEffect, useMemo, memo } from "react";
import {
  Trash2,
  ArrowRightLeft,
  GripVertical,
  Plus,
  Package,
  Target,
  Boxes,
  Columns2,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Bot,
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
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusDot } from "@/components/ui/status-dot";
import { TagBadge } from "@/components/ui/tag-badge";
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
    bg: "bg-amber-100/90 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700",
    border: "border-amber-400 dark:border-amber-600",
    swatch: "bg-amber-400",
    dot: "bg-amber-400",
  },
  purple: {
    name: "Índigo",
    bg: "bg-indigo-100/90 dark:bg-indigo-950/70 border-indigo-300 dark:border-indigo-700",
    border: "border-indigo-400 dark:border-indigo-600",
    swatch: "bg-indigo-500",
    dot: "bg-indigo-500",
  },
  blue: {
    name: "Azul",
    bg: "bg-blue-100/90 dark:bg-blue-950/70 border-blue-300 dark:border-blue-700",
    border: "border-blue-400 dark:border-blue-600",
    swatch: "bg-blue-500",
    dot: "bg-blue-500",
  },
  emerald: {
    name: "Verde",
    bg: "bg-emerald-100/90 dark:bg-emerald-950/70 border-emerald-300 dark:border-emerald-700",
    border: "border-emerald-400 dark:border-emerald-600",
    swatch: "bg-emerald-500",
    dot: "bg-emerald-500",
  },
  rose: {
    name: "Coral",
    bg: "bg-rose-100/90 dark:bg-rose-950/70 border-rose-300 dark:border-rose-700",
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
      bgClass: "bg-rose-100/70 dark:bg-rose-950/60 hover:bg-rose-100",
      colorText: "text-rose-800 dark:text-rose-100 font-bold",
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
      bgClass: "bg-rose-100/60 dark:bg-rose-950/60 hover:bg-rose-100",
      colorText: "text-[#7f1d1d] dark:text-rose-100 font-bold",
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
      bgClass: "bg-orange-100/60 dark:bg-orange-950/60 hover:bg-orange-100",
      colorText: "text-[#7c2d12] dark:text-orange-100 font-semibold",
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
      bgClass: "bg-amber-100/60 dark:bg-amber-950/60 hover:bg-amber-100",
      colorText: "text-[#713f12] dark:text-yellow-100 font-semibold",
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
      bgClass: "bg-lime-100/60 dark:bg-lime-950/50 hover:bg-lime-100",
      colorText: "text-[#365314] dark:text-lime-100 font-semibold",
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
      bgClass: "bg-emerald-50/70 dark:bg-emerald-950/50 hover:bg-emerald-50",
      colorText: "text-[#14532d] dark:text-emerald-100 font-semibold",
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
      bgClass: "bg-emerald-100/55 dark:bg-emerald-950/60 hover:bg-emerald-100",
      colorText: "text-[#064e3b] dark:text-emerald-100 font-semibold",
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
      bgClass: "bg-emerald-100/70 dark:bg-emerald-900/50 hover:bg-emerald-100",
      colorText: "text-[#064e3b] dark:text-emerald-50 font-bold",
      badgeClass: "bg-emerald-200 text-emerald-900 border-emerald-400",
      coverageDays: days,
      coverageMonths: coverage,
    };
  }

  // ── 9. VALOR > 1.250 un -> VERDE ESMERALDA INTENSO (ex: 1.260, 1.395) ──
  return {
    status: "emerald-max",
    label: `Estoque Máximo (${projectedStock} un)`,
    bgClass: "bg-emerald-200/65 dark:bg-emerald-900/70 hover:bg-emerald-200",
    colorText: "text-[#022c22] dark:text-white font-bold",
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
    <TableRow
      onDragOver={(e) => onDragOver(e, index)}
      onDrop={(e) => onDrop(e, index)}
      onDragEnd={onDragEnd}
      className={cn(
        "h-[56px] hover:bg-zinc-50/80 dark:hover:bg-zinc-850/50 transition-colors group",
        rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg,
        draggedIndex === index && "opacity-30 bg-zinc-100 dark:bg-zinc-800",
        dragOverIndex === index && draggedIndex !== index && "border-t-2 border-zinc-900 dark:border-white"
      )}
    >
      {/* Sticky SKU Cell */}
      <TableCell
        onClick={() => isHighlightToolActive && onToggleRowHighlight(row.material_id)}
        className={cn(
          "sticky left-0 bg-white dark:bg-zinc-900 group-hover:bg-zinc-50 dark:group-hover:bg-zinc-850 z-20 border-b border-r border-zinc-200 dark:border-zinc-800 px-3 py-1.5 min-w-[280px] max-w-[280px] transition-colors",
          isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-zinc-400",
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
                className="cursor-grab active:cursor-grabbing p-1 text-zinc-300 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors shrink-0"
                title="Arrastar para reordenar produto"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </div>
            )}

            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate block" title={row.product_name}>
                  {row.product_name}
                </span>
                {rowHighlight && (
                  <span className={cn("w-2 h-2 rounded-full shrink-0", HIGHLIGHT_PALETTE[rowHighlight].dot)} />
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                <span className="truncate">{row.product_sku}</span>
                <span>·</span>
                <span className="text-zinc-700 dark:text-zinc-300 font-medium">Est: {row.initial_stock.toLocaleString("pt-BR")} un</span>
              </div>
            </div>
          </div>

          {/* Smart Alert Pill when in Commercial-Only */}
          {isCommercialOnly ? (
            <BareButton
              type="button"
              onClick={onExpandSplit}
              className="shrink-0 cursor-pointer"
              title="Clique para abrir o painel de estoque lado a lado"
            >
              {rupturesCount > 0 ? (
                <Badge variant="danger" size="xs">
                  <AlertTriangle className="w-2.5 h-2.5 text-rose-600" />
                  <span>{rupturesCount} rupturas</span>
                </Badge>
              ) : (
                <Badge variant="success" size="xs">
                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                  <span>100% coberto</span>
                </Badge>
              )}
            </BareButton>
          ) : (
            /* Product Action Menu */
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <BareButton className="opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100 data-[state=open]:bg-zinc-100 dark:data-[state=open]:bg-zinc-800 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-opacity cursor-pointer">
                  <MoreVertical className="w-3.5 h-3.5" />
                </BareButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>
                    <Highlighter className="size-3.5" />
                    <span>Destacar linha</span>
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-40">
                    {(Object.keys(HIGHLIGHT_PALETTE) as HighlightColor[]).map((colorKey) => {
                      const pal = HIGHLIGHT_PALETTE[colorKey];
                      return (
                        <DropdownMenuItem
                          key={colorKey}
                          onClick={() => onToggleRowHighlight(row.material_id, colorKey)}
                        >
                          <span className={cn("w-3 h-3 rounded-full shrink-0", pal.swatch)} />
                          <span>{pal.name}</span>
                        </DropdownMenuItem>
                      );
                    })}
                    {rowHighlight && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => onToggleRowHighlight(row.material_id)}
                          className="text-zinc-500"
                        >
                          <Eraser className="size-3.5" />
                          <span>Remover destaque</span>
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>

                {sheets && sheets.length > 1 && onMoveProductToSheet && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <ArrowRightLeft className="size-3.5" />
                      <span>Mover para aba</span>
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-48">
                      {sheets
                        .filter((s) => s.id !== activeSheetId)
                        .map((s) => (
                          <DropdownMenuItem
                            key={s.id}
                            onClick={() => onMoveProductToSheet(row.material_id, s.id)}
                          >
                            {s.name}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => onRemoveProduct(row.material_id)}
                >
                  <Trash2 className="size-3.5" />
                  <span>Remover da família</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </TableCell>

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
          <TableCell
            key={mIdx}
            className={cn(
              "border-b border-r border-zinc-200 dark:border-zinc-800 p-0 text-center align-middle transition-colors",
              effectiveHighlight ? HIGHLIGHT_PALETTE[effectiveHighlight].bg : "bg-white dark:bg-zinc-900 hover:bg-zinc-50/80 dark:hover:bg-zinc-850/50"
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
                    <span className="text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 leading-none">
                      {m.consolidated_qty.toLocaleString("pt-BR")}
                    </span>
                  ) : (
                    <Input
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
                      className="w-full text-center text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 bg-transparent border-0 outline-none tabular-nums p-0 leading-none cursor-text focus:text-blue-600 dark:focus:text-blue-400"
                      placeholder="0"
                      title="Meta de Vendas (unidades)"
                    />
                  )}

                  {/* Bottom Input: Preço Unitário Editável */}
                  {isPast ? (
                    <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 mt-1">
                      {fmtBrl(unitPrice)}
                    </span>
                  ) : (
                    <div className="flex items-center justify-center text-[10px] font-mono text-zinc-400 mt-1 hover:text-zinc-700 dark:hover:text-zinc-300">
                      <span className="text-[10px] text-zinc-400/70 mr-0.5">R$</span>
                      <Input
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
                        className="w-14 text-center bg-transparent border-0 outline-none font-mono text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 focus:text-zinc-900 dark:focus:text-zinc-100 focus:bg-zinc-100 dark:focus:bg-zinc-800 focus:ring-1 focus:ring-zinc-300 dark:focus:ring-zinc-700 rounded px-0.5 tabular-nums text-[10px] cursor-text"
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
                className="w-76 p-3.5 text-xs shadow-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 space-y-2.5 rounded-lg z-50 font-sans"
              >
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100 text-xs">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      {monthShortNames[m.month - 1]} / {m.year}
                    </span>
                  </div>
                  <Badge variant={isRupture ? "danger" : h.status === "low" ? "warning" : "success"} size="xs" className="font-mono">
                    {h.label}
                  </Badge>
                </div>

                <div className="space-y-1.5 text-[11px] font-mono">
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Meta de Vendas:</span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{salesUnits.toLocaleString("pt-BR")} un</span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Preço Unitário:</span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{fmtBrl(unitPrice)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Faturamento Estimado:</span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{fmtBrl(revenue)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>CMV ({salesUnits} un × R${unitCost.toFixed(2)}):</span>
                    <span className="text-zinc-900 dark:text-zinc-100">{fmtBrl(cmv)}</span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-1.5 font-bold">
                    <span className="text-zinc-900 dark:text-zinc-100">Margem de Contribuição:</span>
                    <span className="text-emerald-700 dark:text-emerald-300 text-right">
                      <div>{fmtBrl(grossMargin)}</div>
                      <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                        ({marginPct.toFixed(2)}%)
                      </div>
                    </span>
                  </div>
                </div>

                {/* Quick Action: Replicate Price */}
                {unitPrice > 0 && !isPast && (
                  <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleReplicatePrice(unitPrice)}
                      className="w-full h-7 text-[10px] font-normal text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 border-blue-200 dark:border-blue-800 rounded-md gap-1.5 cursor-pointer"
                      title="Aplica este preço para todos os meses futuros deste produto"
                    >
                      <Copy className="w-3 h-3 text-blue-600" />
                      <span>Replicar R$ {unitPrice.toFixed(2)} p/ todos os meses</span>
                    </Button>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          </TableCell>
        );
      })}
    </TableRow>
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
    <TableRow
      className={cn(
        "h-[56px] hover:bg-zinc-50/80 dark:hover:bg-zinc-850/50 transition-colors",
        rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg
      )}
    >
      {isSupplyOnly && (
        <TableCell
          onClick={() => isHighlightToolActive && onToggleRowHighlight(row.material_id)}
          className={cn(
            "sticky left-0 bg-white dark:bg-zinc-900 z-20 border-b border-r border-zinc-200 dark:border-zinc-800 px-3.5 py-1.5 min-w-[280px] max-w-[280px]",
            isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-zinc-400",
            rowHighlight && HIGHLIGHT_PALETTE[rowHighlight].bg
          )}
        >
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate block">{row.product_name}</span>
        </TableCell>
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
          <TableCell
            key={mIdx}
            className={cn(
              "border-b border-r border-zinc-200 dark:border-zinc-800 p-0 text-center align-middle transition-colors",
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
                        "text-xs font-mono tabular-nums leading-none tracking-tight font-bold",
                        health.colorText
                      )}
                    >
                      {effectiveProjectedStock.toLocaleString("pt-BR")}
                    </span>
                  </div>

                  {/* Bottom: Chegada Planejada (Identificação Solo vs Compartilhado) */}
                  <div className="mt-1 flex items-center justify-center w-full min-h-[18px]">
                    {isModifiedByNala ? (
                      <Badge variant="indigo" size="xs" dot className="font-mono font-semibold gap-1">
                        <Bot className="w-2.5 h-2.5 shrink-0" />
                        <span>+{effectivePurchase}</span>
                      </Badge>
                    ) : hasPurchase ? (
                      <div className="flex items-center justify-center gap-1">
                        <TagBadge
                          color={shipmentInfo?.isSolo ? "#2563eb" : "#4f46e5"}
                          className="font-mono font-semibold"
                          title={
                            shipmentInfo?.isSolo
                              ? `1x 40HC Solo (100% Monoproduto) · Volume: ${cbmCalc.totalCbm.toFixed(1)} m³ (${cbmCalc.container40hcPct.toFixed(0)}% 40HC)`
                              : `Contêiner Compartilhado (Multi-SKU · ${shipmentInfo?.cbmPct || 50}% do 40HC) · Volume: ${cbmCalc.totalCbm.toFixed(1)} m³`
                          }
                        >
                          {shipmentInfo?.isSolo ? <Ship className="w-2.5 h-2.5 shrink-0" /> : <Boxes className="w-2.5 h-2.5 shrink-0" />}
                          <span>+{effectivePurchase.toLocaleString("pt-BR")}</span>
                        </TagBadge>
                        <TagBadge color={shipmentInfo?.isSolo ? "#2563eb" : "#4f46e5"} className="font-medium">
                          {shipmentInfo?.isSolo ? "Solo" : "Misto"}
                        </TagBadge>
                      </div>
                    ) : (
                      <span className="text-[10px] font-mono text-zinc-500/70 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer py-0.5 px-1 rounded hover:bg-black/5 dark:hover:bg-white/10">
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
                className="w-84 p-3.5 text-xs shadow-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 space-y-2.5 rounded-lg z-50 font-sans"
              >
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-zinc-100 text-xs">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      {monthShortNames[m.month - 1]} / {m.year}
                    </span>
                  </div>
                  <Badge variant={isRupture || health.status === "zero" ? "danger" : "success"} size="xs" className="font-mono">
                    {health.label}
                  </Badge>
                </div>

                {/* ── CAMPO DE ENTRADA / EDIÇÃO DIRETA DE COMPRA PLANEJADA ── */}
                <div className="p-2.5 bg-zinc-50 dark:bg-zinc-850 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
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
                    <Input
                      type="number"
                      min={0}
                      value={m.planned_purchase_qty !== undefined && m.planned_purchase_qty !== null ? m.planned_purchase_qty : ""}
                      onChange={(e) =>
                        onUpdateMonth(row.material_id, m.year, m.month, {
                          planned_purchase_qty: Math.max(0, parseInt(e.target.value) || 0),
                        })
                      }
                      placeholder="0 unidades"
                      className="flex-1 h-8 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 font-mono font-bold text-xs text-zinc-900 dark:text-zinc-100 focus:ring-1 focus:ring-zinc-400 focus:outline-none"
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
                        className="h-8 px-2 text-[10px] font-mono whitespace-nowrap gap-1 cursor-pointer bg-white dark:bg-zinc-900 shrink-0 border-zinc-200 dark:border-zinc-800 rounded-md"
                        title={`Adicionar 1 palete (+${cbmMetrics.unitsPerPallet} un)`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>+{cbmMetrics.unitsPerPallet}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 text-[11px] font-mono">
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Estoque Projetado:</span>
                    <span className={cn("font-bold", health.colorText)}>
                      {effectiveProjectedStock.toLocaleString("pt-BR")} un
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Meta de Vendas:</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-medium">{targetSales.toLocaleString("pt-BR")} un</span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Valor em Estoque:</span>
                    <span className="text-zinc-900 dark:text-zinc-100 font-semibold">{fmtBrl(stockValue)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Custo de Armazenamento:</span>
                    <span className="text-amber-700 dark:text-amber-300 font-semibold">{fmtBrl(storageCost)}/mês</span>
                  </div>
                  <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-1.5 font-bold">
                    <span className="text-zinc-900 dark:text-zinc-100">Cobertura Estimada:</span>
                    <span className={cn(health.colorText)}>
                      {health.status.startsWith("rupture") ? "Ruptura Prevista" : `${health.coverageDays} dias (${health.coverageMonths.toFixed(1)}m)`}
                    </span>
                  </div>
                </div>

                {/* ── CARD INTERATIVO DE COMPRAS & CBM (SOLO VS COMPARTILHADO) ── */}
                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div
                    className={cn(
                      "p-2.5 rounded-lg border space-y-2.5",
                      shipmentInfo?.isSolo
                        ? "border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30"
                        : "border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30"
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
                      <Badge variant={shipmentInfo?.isSolo ? "info" : "indigo"} size="xs" className="font-mono">
                        {shipmentInfo?.cbmPct || cbmCalc.container40hcPct.toFixed(0)}% do 40HC
                      </Badge>
                    </div>

                    {/* Detalhamento de parceiros compartilhando o contêiner no mesmo mês */}
                    {!shipmentInfo?.isSolo && shipmentInfo?.partnerFamilies && shipmentInfo.partnerFamilies.length > 0 && (
                      <div className="p-2 bg-white/90 dark:bg-[#131316]/90 border border-zinc-200/80 dark:border-zinc-800/80 rounded-md space-y-1 text-[11px] font-sans">
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">
                          Dividindo espaço em {monthShortNames[m.month - 1]}:
                        </span>
                        {shipmentInfo.partnerFamilies.map((pf, pIdx) => (
                          <div key={pIdx} className="flex justify-between items-center text-zinc-900 dark:text-zinc-100 font-mono text-[10.5px]">
                            <span className="truncate max-w-[170px]">· {pf.name}</span>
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
                        <div className="flex justify-between items-center text-zinc-900 dark:text-zinc-100">
                          <span className="text-zinc-500 dark:text-zinc-400 font-sans">Volume Total (CBM):</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {cbmCalc.totalCbm.toFixed(2)} m³
                          </span>
                        </div>

                        {/* Barra Visual de Ocupação de Contêiner */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-[10px]">
                            <span className="text-zinc-500 dark:text-zinc-400 font-sans">Ocupação Contêiner 40HC:</span>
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

                        <div className="flex justify-between items-center text-zinc-900 dark:text-zinc-100">
                          <span className="text-zinc-500 dark:text-zinc-400 font-sans">Paletes Padrão:</span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {cbmCalc.totalPallets.toFixed(1)} paletes ({cbmMetrics.unitsPerPallet} un/palete)
                          </span>
                        </div>

                        <div className="flex justify-between items-center text-zinc-900 dark:text-zinc-100">
                          <span className="text-zinc-500 dark:text-zinc-400 font-sans">Custo Estimado (FOB):</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {fmtBrl(cbmCalc.totalCost)}
                          </span>
                        </div>

                        <div className="text-[10px] text-zinc-400 text-right pt-1 border-t border-zinc-200 dark:border-zinc-800 font-mono">
                          Cubagem unitária: {cbmMetrics.unitCbm.toFixed(4)} m³/un
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-zinc-400 text-center py-1 font-sans">
                        Digite uma quantidade para simular CBM, contêiner e paletes.
                      </div>
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </TableCell>
        );
      })}
    </TableRow>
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
  const leftPanelRef = useRef<HTMLDivElement>(null);
  const rightPanelRef = useRef<HTMLDivElement>(null);
  const splitPercentRef = useRef(splitPercent);
  const dragBoundsRef = useRef<DOMRect | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pendingPointerXRef = useRef<number | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    if (!isDraggingRef.current) {
      splitPercentRef.current = splitPercent;
    }
  }, [splitPercent]);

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

  // Keep the live drag outside React. Re-rendering the two large tables every
  // frame made the divider feel heavy; React receives only the final position.
  const applySplitPosition = useCallback((nextPercent: number) => {
    const boundedPercent = Math.min(85, Math.max(15, Math.round(nextPercent * 10) / 10));
    splitPercentRef.current = boundedPercent;

    if (leftPanelRef.current) {
      leftPanelRef.current.style.width = `${boundedPercent}%`;
    }
    if (rightPanelRef.current) {
      rightPanelRef.current.style.width = `${100 - boundedPercent}%`;
    }
  }, []);

  const updateSplitFromPointer = useCallback((clientX: number) => {
    const bounds = dragBoundsRef.current;
    if (!bounds || bounds.width === 0) return;

    applySplitPosition(((clientX - bounds.left) / bounds.width) * 100);
  }, [applySplitPosition]);

  const finishDividerDrag = useCallback((pointerId?: number) => {
    if (
      !isDraggingRef.current ||
      (pointerId !== undefined && activePointerIdRef.current !== pointerId)
    ) {
      return;
    }

    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
      if (pendingPointerXRef.current !== null) {
        updateSplitFromPointer(pendingPointerXRef.current);
      }
    }

    const finalPercent = splitPercentRef.current;
    pendingPointerXRef.current = null;
    activePointerIdRef.current = null;
    dragBoundsRef.current = null;
    isDraggingRef.current = false;
    setIsDragging(false);
    setSplitPercent((current) => current === finalPercent ? current : finalPercent);
    leftPanelRef.current?.style.removeProperty("transition");
    rightPanelRef.current?.style.removeProperty("transition");
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
  }, [updateSplitFromPointer]);

  const handleDividerPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !containerRef.current) return;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    splitPercentRef.current = splitPercent;
    dragBoundsRef.current = containerRef.current.getBoundingClientRect();
    activePointerIdRef.current = event.pointerId;
    isDraggingRef.current = true;
    leftPanelRef.current?.style.setProperty("transition", "none");
    rightPanelRef.current?.style.setProperty("transition", "none");
    setIsDragging(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
  }, [splitPercent]);

  const handleDividerPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || activePointerIdRef.current !== event.pointerId) return;

    pendingPointerXRef.current = event.clientX;
    if (animationFrameRef.current !== null) return;

    animationFrameRef.current = requestAnimationFrame(() => {
      animationFrameRef.current = null;
      if (pendingPointerXRef.current !== null) {
        updateSplitFromPointer(pendingPointerXRef.current);
      }
    });
  }, [updateSplitFromPointer]);

  const handleDividerKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 2;
    const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (direction === 0) return;

    event.preventDefault();
    const nextPercent = Math.min(85, Math.max(15, splitPercentRef.current + direction * step));
    applySplitPosition(nextPercent);
    setSplitPercent(nextPercent);
  }, [applySplitPosition]);

  useEffect(() => () => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    leftPanelRef.current?.style.removeProperty("transition");
    rightPanelRef.current?.style.removeProperty("transition");
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
  }, []);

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
      <div className="flex-1 flex items-center justify-center p-10 bg-white dark:bg-[#131316]">
        <EmptyState
          size="sm"
          icon={<Package className="h-5 w-5" />}
          title="Nenhum produto adicionado a esta família"
          description='Clique no botão "Adicionar Produto" acima para incluir SKUs ao ciclo de planejamento.'
        />
      </div>
    );
  }

  if (filteredRows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-10 bg-white dark:bg-[#131316]">
        <EmptyState
          size="sm"
          icon={<Package className="h-5 w-5" />}
          title={`Nenhum produto encontrado para "${searchTerm}"`}
        />
      </div>
    );
  }

  const months = rows[0].months;
  const isCommercialOnly = splitPercent >= 95;
  const isSupplyOnly = splitPercent <= 5;
  const splitModeValue = isCommercialOnly ? "100" : splitPercent === 70 ? "70" : splitPercent === 50 ? "50" : splitPercent === 30 ? "30" : isSupplyOnly ? "0" : "50";

  return (
    <div className="flex flex-col flex-1 bg-white dark:bg-[#131316] select-none font-sans">
      {/* ── Table Top Toolbar / Split View Mode Switcher ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {/* Ratio Selector (MoleUI SegmentedControl) */}
          <SegmentedControl
            size="sm"
            layoutId="sop-split-view"
            value={splitModeValue}
            onChange={(val) => setSplitPercent(Number(val))}
            items={[
              { id: "100", label: "100% Vendas", icon: Target },
              { id: "70", label: "70 / 30" },
              { id: "50", label: "50 / 50", icon: Columns2 },
              { id: "30", label: "30 / 70" },
              { id: "0", label: "100% Estoque", icon: Boxes },
            ]}
          />

          {/* Scenario Simulator */}
          <SOPScenarioSimulator
            simulationPercent={simulationPercent}
            onSimulationChange={setSimulationPercent}
            onResetSimulation={() => setSimulationPercent(0)}
          />

          {/* Highlighting Toolbar */}
          <div className="flex h-8 items-center gap-1 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/70 dark:bg-zinc-900/70 p-0.5 text-xs">
            <BareButton
              type="button"
              onClick={() => setIsHighlightToolActive(!isHighlightToolActive)}
              className={cn(
                "flex items-center gap-1.5 h-full px-2.5 rounded-md text-xs font-normal transition-all cursor-pointer",
                isHighlightToolActive
                  ? "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 font-medium shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title="Ativar ferramenta de marca-texto"
            >
              <Highlighter className="w-3.5 h-3.5 text-zinc-400" />
              <span>Destacar</span>
            </BareButton>

            {isHighlightToolActive && (
              <div className="flex items-center gap-1 pl-1 border-l border-zinc-200 dark:border-zinc-800 animate-in fade-in-0 duration-150">
                {(Object.keys(HIGHLIGHT_PALETTE) as HighlightColor[]).map((colorKey) => {
                  const pal = HIGHLIGHT_PALETTE[colorKey];
                  const isSelected = selectedHighlightColor === colorKey;

                  return (
                    <BareButton
                      key={colorKey}
                      type="button"
                      onClick={() => setSelectedHighlightColor(colorKey)}
                      className={cn(
                        "w-4 h-4 rounded-full transition-transform cursor-pointer flex items-center justify-center",
                        pal.swatch,
                        isSelected ? "ring-2 ring-zinc-500 scale-110" : "opacity-80 hover:opacity-100 hover:scale-105"
                      )}
                      title={`Cor: ${pal.name}`}
                    />
                  );
                })}

                {hasAnyHighlights && (
                  <BareButton
                    type="button"
                    onClick={clearAllHighlights}
                    className="flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded text-[10px] text-zinc-400 hover:text-destructive transition-colors cursor-pointer"
                    title="Limpar todos os destaques"
                  >
                    <Eraser className="w-2.5 h-2.5" />
                    <span>Limpar</span>
                  </BareButton>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Month Actions & Legend */}
        <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
          {onAddMonth && (
            <Button
              variant="outline"
              size="sm"
              onClick={onAddMonth}
              title="Adicionar próximo mês ao planejamento"
            >
              <Plus className="w-3 h-3" />
              <span>Adicionar Mês</span>
            </Button>
          )}

          {isNalaPreviewActive && (
            <div className="flex items-center gap-1.5 border-l border-zinc-200/80 dark:border-zinc-800/80 pl-3 text-xs text-indigo-600 dark:text-indigo-400 font-medium">
              <StatusDot variant="ai" size="sm" />
              <span>Sugestão Nala</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Active Simulation Banner ── */}
      {simulationPercent !== 0 && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 flex items-center justify-between text-xs animate-in slide-in-from-top-1 duration-200">
          <div className="flex items-center gap-2">
            <StatusDot variant="warning" size="sm" />
            <span className="font-semibold text-amber-900 dark:text-amber-200">
              Modo Simulação Ativo: {simulationPercent > 0 ? `+${simulationPercent}%` : `${simulationPercent}%`} nas metas futuras
            </span>
            <span className="hidden md:inline text-zinc-500 dark:text-zinc-400 text-[11px]">
              — Recalculando faturamento, CMV, estoque e rupturas em tempo real sem alterar os dados oficiais
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSimulationPercent(0)}
            >
              Descartar Simulação
            </Button>
            <Button
              size="sm"
              disabled={isSavingSimulation}
              onClick={handleApplySimulationToDB}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingSimulation ? "Salvando..." : "Salvar como Metas Oficiais"}</span>
            </Button>
          </div>
        </div>
      )}

      {/* ── Main Split Container with Draggable Separator ── */}
      <div ref={containerRef} className="flex flex-1 overflow-hidden relative min-h-[460px] bg-white dark:bg-[#131316]">
        {/* ══════════ LEFT PANEL: COMERCIAL ══════════ */}
        {!isSupplyOnly && (
          <div
            ref={leftPanelRef}
            style={{ width: isCommercialOnly ? "100%" : `${splitPercent}%` }}
            className={cn(
              "flex flex-col border-r border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316]",
              !isDragging ? "transition-[width] duration-200 ease-out" : "transition-none"
            )}
          >
            <div className="px-3.5 py-2 bg-zinc-50/70 dark:bg-zinc-900/60 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 font-sans">
                <div className="w-4 h-4 rounded-sm bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Target className="w-2.5 h-2.5" />
                </div>
                <span>Painel Comercial (Demanda & DRE)</span>
              </div>
              {!isCommercialOnly && (
                <BareButton
                  type="button"
                  onClick={() => setSplitPercent(0)}
                  className="text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer flex items-center gap-0.5"
                  title="Ocultar Comercial"
                >
                  <span>Ocultar</span>
                  <ChevronLeft className="w-3 h-3 ml-0.5" />
                </BareButton>
              )}
            </div>

            {/* Scrollable Table Area with Direct Instant Linked Scroll */}
            <div ref={leftScrollRef} onScroll={handleScrollLeft} className="overflow-x-auto overflow-y-auto flex-1 overscroll-contain">
              <Table className="w-full text-left border-separate border-spacing-0 text-xs font-sans">
                <TableHeader className="sticky top-0 z-30 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-medium text-[11px]">
                  <TableRow className="bg-zinc-50 dark:bg-zinc-900">
                    <TableHead className="sticky left-0 z-40 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 font-medium text-zinc-700 dark:text-zinc-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[280px] max-w-[280px]">
                      <div className="flex items-center justify-between">
                        <span>Produto / SKU</span>
                        <span className="text-[10px] font-mono tabular-nums text-zinc-400 font-normal">{filteredRows.length} itens</span>
                      </div>
                    </TableHead>
                    {months.map((m, idx) => {
                      const periodKey = `${m.year}-${m.month}`;
                      const isNalaPeriod = Boolean(isNalaPreviewActive && nalaModifiedPeriodsSet?.has(periodKey));
                      const colHighlight = colHighlights.get(periodKey);

                      return (
                        <TableHead
                          key={idx}
                          onClick={() => isHighlightToolActive && toggleColHighlight(periodKey)}
                          className={cn(
                            "px-3 py-2 text-center min-w-[125px] font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 transition-colors",
                            isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-zinc-400",
                            colHighlight && HIGHLIGHT_PALETTE[colHighlight].bg,
                            isNalaPeriod && "bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300"
                          )}
                          title={isHighlightToolActive ? "Clique para destacar esta coluna" : undefined}
                        >
                          <div className="flex flex-col items-center">
                            <div className="flex items-center gap-1">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                                {monthShortNames[m.month - 1]} / {m.year}
                              </span>
                              {colHighlight && <span className={cn("w-2 h-2 rounded-full", HIGHLIGHT_PALETTE[colHighlight].dot)} />}
                            </div>
                            <Badge variant="secondary" size="xs" className="mt-0.5">
                              Meta • Preço (R$)
                            </Badge>
                          </div>
                        </TableHead>
                      );
                    })}
                  </TableRow>
                </TableHeader>

                <TableBody className="font-mono">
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
                </TableBody>

                {/* Sticky Footer with Totals */}
                <TableFooter className="sticky bottom-0 z-20 bg-zinc-50 dark:bg-zinc-900 font-mono">
                  <TableRow className="bg-zinc-50 dark:bg-zinc-900 h-[44px]">
                    <TableCell className="sticky left-0 z-30 bg-zinc-50 dark:bg-zinc-900 border-b border-r border-zinc-200 dark:border-zinc-800 px-3.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100">
                      <div className="flex items-center gap-2">
                        <Calculator className="w-3.5 h-3.5 text-zinc-400" />
                        <span className="font-semibold">Totais Comerciais</span>
                      </div>
                    </TableCell>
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
                        <TableCell key={mIdx} className="border-b border-r border-zinc-200 dark:border-zinc-800 px-2 py-1 text-center bg-zinc-50 dark:bg-zinc-900">
                          <div className="flex flex-col text-[10px]">
                            <span className="text-zinc-900 dark:text-zinc-100 font-bold">{monthTotalUnits.toLocaleString("pt-BR")} un</span>
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-normal">{fmtBrl(monthTotalRev)}</span>
                          </div>
                        </TableCell>
                      );
                    })}
                  </TableRow>
                </TableFooter>
              </Table>
            </div>
          </div>
        )}

        {/* ══════════ DRAGGABLE SPLIT DIVIDER ══════════ */}
        {!isCommercialOnly && !isSupplyOnly && (
          <div className="relative z-30 h-full w-px shrink-0">
            <div
              role="separator"
              aria-label="Ajustar largura dos painéis comercial e suprimentos"
              aria-orientation="vertical"
              aria-valuemin={15}
              aria-valuemax={85}
              aria-valuenow={splitPercent}
              tabIndex={0}
              onPointerDown={handleDividerPointerDown}
              onPointerMove={handleDividerPointerMove}
              onPointerUp={(event) => {
                finishDividerDrag(event.pointerId);
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId);
                }
              }}
              onPointerCancel={(event) => finishDividerDrag(event.pointerId)}
              onLostPointerCapture={() => finishDividerDrag()}
              onKeyDown={handleDividerKeyDown}
              className="group absolute inset-y-0 -left-2 -right-2 flex touch-none select-none cursor-col-resize items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1"
              title="Arraste para ajustar a divisão da tela"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-full w-px bg-zinc-200 transition-colors dark:bg-zinc-800 group-hover:bg-zinc-400 dark:group-hover:bg-zinc-600",
                  isDragging && "bg-zinc-500 dark:bg-zinc-500"
                )}
              />
            </div>
          </div>
        )}

        {/* ══════════ RIGHT PANEL: SUPRIMENTOS ══════════ */}
        {!isCommercialOnly && (
          <div
            ref={rightPanelRef}
            style={{ width: isSupplyOnly ? "100%" : `${100 - splitPercent}%` }}
            className={cn(
              "flex flex-col overflow-hidden bg-white dark:bg-[#131316]",
              !isDragging ? "transition-[width] duration-200 ease-out" : "transition-none"
            )}
          >
            <div className="px-3.5 py-2 bg-zinc-50/70 dark:bg-zinc-900/60 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 font-sans">
                <div className="w-4 h-4 rounded-sm bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Boxes className="w-2.5 h-2.5" />
                </div>
                <span>Painel Suprimentos (Oferta & Heatmap)</span>
              </div>
              {!isSupplyOnly && (
                <BareButton
                  type="button"
                  onClick={() => setSplitPercent(100)}
                  className="text-[11px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer flex items-center gap-0.5"
                  title="Ocultar Suprimentos"
                >
                  <span>Ocultar</span>
                  <ChevronRight className="w-3 h-3 ml-0.5" />
                </BareButton>
              )}
            </div>

            {/* Scrollable Table Area with Direct Instant Linked Scroll */}
            <div ref={rightScrollRef} onScroll={handleScrollRight} className="overflow-x-auto overflow-y-auto flex-1 overscroll-contain">
              <Table className="w-full text-left border-separate border-spacing-0 text-xs font-sans">
                <TableHeader className="sticky top-0 z-30 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-medium text-[11px]">
                  <TableRow className="bg-zinc-50 dark:bg-zinc-900">
                    {isSupplyOnly && (
                      <TableHead className="sticky left-0 z-40 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 font-medium text-zinc-700 dark:text-zinc-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[280px] max-w-[280px]">
                        Produto / SKU
                      </TableHead>
                    )}
                    {months.map((m, idx) => {
                      const periodKey = `${m.year}-${m.month}`;
                      const isNalaPeriod = Boolean(isNalaPreviewActive && nalaModifiedPeriodsSet?.has(periodKey));
                      const colHighlight = colHighlights.get(periodKey);

                      return (
                        <TableHead
                          key={idx}
                          onClick={() => isHighlightToolActive && toggleColHighlight(periodKey)}
                          className={cn(
                            "px-3 py-2 text-center min-w-[125px] font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 transition-colors",
                            isHighlightToolActive && "cursor-pointer hover:ring-2 hover:ring-zinc-400",
                            colHighlight && HIGHLIGHT_PALETTE[colHighlight].bg,
                            isNalaPeriod && "bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300"
                          )}
                          title={isHighlightToolActive ? "Clique para destacar esta coluna" : undefined}
                        >
                          <div className="flex flex-col items-center">
                            <div className="flex items-center gap-1">
                              <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                                {monthShortNames[m.month - 1]} / {m.year}
                              </span>
                              {colHighlight && <span className={cn("w-2 h-2 rounded-full", HIGHLIGHT_PALETTE[colHighlight].dot)} />}
                            </div>
                            <Badge variant="secondary" size="xs" className="mt-0.5">
                              Estoque • Compra
                            </Badge>
                          </div>
                        </TableHead>
                      );
                    })}
                  </TableRow>
                </TableHeader>

                <TableBody className="font-mono">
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
                </TableBody>

                {/* Sticky Footer with Supply Totals (Aba Atual & Consolidado Geral) */}
                <TableFooter className="sticky bottom-0 z-20 bg-zinc-50 dark:bg-zinc-900 font-mono">
                  {/* Linha 1: Total da Aba */}
                  <TableRow className="bg-zinc-50 dark:bg-zinc-900 h-[44px]">
                    {isSupplyOnly && (
                      <TableCell className="sticky left-0 z-30 bg-zinc-50 dark:bg-zinc-900 border-b border-r border-zinc-200 dark:border-zinc-800 px-3.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100">
                        <div className="flex flex-col">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">Total da Aba</span>
                          <span className="text-[10px] text-zinc-400 font-sans font-normal truncate">
                            {activeSheetName || "Categoria Atual"}
                          </span>
                        </div>
                      </TableCell>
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
                        <TableCell key={mIdx} className="border-b border-r border-zinc-200 dark:border-zinc-800 px-2 py-1 text-center bg-zinc-50 dark:bg-zinc-900">
                          <div className="flex flex-col text-[10px] items-center justify-center">
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                              {monthPurchases > 0 ? `+${monthPurchases.toLocaleString("pt-BR")}` : "0"} un
                            </span>
                            {monthCbm > 0 ? (
                              <span 
                                className="text-[10px] font-mono text-emerald-800 dark:text-emerald-300 font-medium cursor-help tracking-tight"
                                title={`Volume da Aba: ${monthCbm.toFixed(2)} m³ | Equivalente a ${containersCount.toFixed(2)} contêineres 40HC (${monthContainerPct.toFixed(0)}% de 65 m³)`}
                              >
                                {containerBadge} <span className="opacity-75 font-normal">({monthCbm.toFixed(1)} m³)</span>
                              </span>
                            ) : (
                              <span className={cn("text-[10px] font-normal", monthRuptures > 0 ? "text-rose-600 font-semibold" : "text-zinc-400")}>
                                {monthRuptures > 0 ? `${monthRuptures} rupturas` : "0 rupturas"}
                              </span>
                            )}
                          </div>
                        </TableCell>
                      );
                    })}
                  </TableRow>

                  {/* Linha 2: Total Geral Consolidado da Empresa (se disponível) */}
                  {consolidatedTotals && consolidatedTotals.length > 0 && (
                    <TableRow className="bg-zinc-100/70 dark:bg-zinc-850/70 h-[40px]">
                      {isSupplyOnly && (
                        <TableCell className="sticky left-0 z-30 bg-zinc-100 dark:bg-zinc-850 border-b border-r border-zinc-200 dark:border-zinc-800 px-3.5 py-1 text-xs text-zinc-900 dark:text-zinc-100">
                          <div className="flex flex-col">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-[11px]">Total Geral</span>
                            <span className="text-[10px] text-zinc-400 font-sans font-normal">Todas as Abas</span>
                          </div>
                        </TableCell>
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
                          <TableCell key={mIdx} className="border-b border-r border-zinc-200 dark:border-zinc-800 px-2 py-1 text-center bg-zinc-100/60 dark:bg-zinc-850/60">
                            <div className="flex flex-col text-[10px] items-center justify-center">
                              <span className="text-zinc-900 dark:text-zinc-100 font-bold">
                                {totalQty > 0 ? `+${totalQty.toLocaleString("pt-BR")}` : "0"} un
                              </span>
                              {totalCbm > 0 ? (
                                <span 
                                  className="inline-flex items-center gap-1 text-[10px] font-mono text-zinc-700 dark:text-zinc-300 font-medium cursor-help tracking-tight"
                                  title={`Volume Consolidado da Empresa: ${totalCbm.toFixed(2)} m³ | Equivalente a ${totalC40.toFixed(2)} contêineres 40HC (${((totalCbm/65)*100).toFixed(0)}% de 65 m³)`}
                                >
                                  <Ship className="w-2.5 h-2.5 shrink-0" />
                                  {badge} <span className="opacity-75 font-normal">({totalCbm.toFixed(1)} m³)</span>
                                </span>
                              ) : (
                                <span className="text-[10px] font-normal text-zinc-400">-</span>
                              )}
                            </div>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  )}
                </TableFooter>
              </Table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
