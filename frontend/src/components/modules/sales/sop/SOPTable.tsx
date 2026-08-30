"use client";

import React, { useState, useMemo } from "react";
import { 
  Trash2, 
  ArrowRightLeft, 
  GripVertical, 
  Plus, 
  AlertCircle, 
  Package, 
  ChevronDown, 
  ChevronRight, 
  ChevronsUpDown, 
  Target, 
  ShoppingBag, 
  Boxes, 
  LayoutGrid, 
  TrendingUp, 
  CheckCircle2, 
  Calendar,
  Sparkles 
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SOPMatrixRow, SOPMonthData, SOPSheet, NalaMonthlyAdjustment } from "./types";
import { Button } from "@/components/ui/button";

type ViewMode = "all" | "sales" | "stock" | "purchases";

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
  nalaModifiedPeriodsSet
}: SOPTableProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("all");
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set(rows.map(r => r.material_id)));
  
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const currentMonthRef = React.useRef<HTMLTableCellElement>(null);

  const scrollToCurrentMonth = React.useCallback((smooth = true) => {
    if (currentMonthRef.current && tableContainerRef.current) {
      const container = tableContainerRef.current;
      const element = currentMonthRef.current;
      const stickyWidth = 320; // width of sticky product column
      const elementLeft = element.offsetLeft;
      
      container.scrollTo({
        left: Math.max(0, elementLeft - stickyWidth - 24),
        behavior: smooth ? "smooth" : "auto"
      });
    }
  }, []);

  // Auto-scroll on initial load and when activeSheet / rows change
  React.useEffect(() => {
    const timer = setTimeout(() => {
      scrollToCurrentMonth(false);
    }, 120);
    return () => clearTimeout(timer);
  }, [activeSheetId, rows.length, scrollToCurrentMonth]);

  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const lower = searchTerm.toLowerCase();
    return rows.filter(r => 
      r.product_name.toLowerCase().includes(lower) || 
      r.product_sku.toLowerCase().includes(lower)
    );
  }, [rows, searchTerm]);

  // Expand / Collapse all
  const toggleAll = () => {
    if (expandedRows.size === filteredRows.length) {
      setExpandedRows(new Set());
    } else {
      setExpandedRows(new Set(filteredRows.map(r => r.material_id)));
    }
  };

  const toggleRow = (materialId: number) => {
    const next = new Set(expandedRows);
    if (next.has(materialId)) {
      next.delete(materialId);
    } else {
      next.add(materialId);
    }
    setExpandedRows(next);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex || !onReorderProducts) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }
    const updatedRows = [...rows];
    const [draggedItem] = updatedRows.splice(draggedIndex, 1);
    updatedRows.splice(targetIndex, 0, draggedItem);
    
    onReorderProducts(updatedRows.map(r => r.material_id));
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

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
  const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const monthShortNames = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

  const handleTargetChange = (materialId: number, year: number, month: number, value: string) => {
    const val = parseInt(value) || 0;
    onUpdateMonth(materialId, year, month, { target_qty: val });
  };

  const handlePriceChange = (materialId: number, year: number, month: number, value: string) => {
    const normalized = value.replace(",", ".");
    const val = parseFloat(normalized);
    onUpdateMonth(materialId, year, month, { target_price: Number.isFinite(val) ? val : 0 });
  };

  const handlePurchaseChange = (materialId: number, year: number, month: number, value: string) => {
    const val = parseInt(value) || 0;
    onUpdateMonth(materialId, year, month, { planned_purchase_qty: val });
  };

  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth() + 1;

  return (
    <div className="flex flex-col flex-1 bg-card">
      {/* ── Table Top Toolbar / View Mode Switcher ── */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between px-4 py-2.5 border-b border-border bg-card gap-3">
        {/* View Mode Segmented Control (Estilo Pareto) */}
        <div className="flex items-center rounded-lg border border-border bg-muted/30 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode("all")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
              viewMode === "all"
                ? "bg-white dark:bg-zinc-800 text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="w-3.5 h-3.5 text-muted-foreground" />
            Visão Completa
          </button>
          <button
            type="button"
            onClick={() => setViewMode("sales")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
              viewMode === "sales"
                ? "bg-white dark:bg-zinc-800 text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Target className="w-3.5 h-3.5 text-blue-600" />
            Apenas Vendas
          </button>
          <button
            type="button"
            onClick={() => setViewMode("stock")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
              viewMode === "stock"
                ? "bg-white dark:bg-zinc-800 text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Boxes className="w-3.5 h-3.5 text-indigo-600" />
            Apenas Estoque
          </button>
          <button
            type="button"
            onClick={() => setViewMode("purchases")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer",
              viewMode === "purchases"
                ? "bg-white dark:bg-zinc-800 text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />
            Apenas Compras
          </button>
        </div>

        {/* Legend and Expand/Collapse actions */}
        <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground">
          <button
            type="button"
            onClick={() => scrollToCurrentMonth(true)}
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
            title="Rolar direto para o mês atual"
          >
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Mês Atual</span>
          </button>

          {viewMode === "all" && (
            <button
              onClick={toggleAll}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/50 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              {expandedRows.size === filteredRows.length ? "Recolher Todos" : "Expandir Todos"}
            </button>
          )}

          <div className="hidden lg:flex items-center gap-3 border-l border-border pl-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Saudável
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Ruptura Prevista
            </span>
          </div>
        </div>
      </div>

      {/* ── Main High-Density Matrix (1 Column per Month) ── */}
      <div ref={tableContainerRef} className="flex-1 overflow-x-auto relative w-full scroll-smooth">
        <table className="w-max min-w-full border-collapse text-xs">
          <thead className="sticky top-0 bg-card border-b border-border shadow-2xs z-20">
            <tr>
              {/* Product Column Header (Opaque Sticky) */}
              <th className="sticky left-0 bg-white dark:bg-[#09090b] z-30 border-r border-border px-4 py-2.5 text-left font-semibold text-xs text-foreground w-[320px] min-w-[320px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)]">
                <div className="flex items-center justify-between">
                  <span>Produto / SKU</span>
                  <span className="text-[10px] font-mono text-muted-foreground font-normal">
                    {filteredRows.length} itens
                  </span>
                </div>
              </th>

              {/* One Clean Column per Month */}
              {months.map((m, i) => {
                const isLast = i === months.length - 1;
                const isCurrent = m.year === currentYear && m.month === currentMonth;
                const isNalaPeriod = Boolean(isNalaPreviewActive && nalaModifiedPeriodsSet?.has(`${m.year}-${m.month}`));

                return (
                  <th 
                    key={i} 
                    ref={isCurrent ? currentMonthRef : undefined}
                    className={cn(
                      "border-r border-border px-3 py-2.5 text-center text-xs font-semibold w-28 min-w-[110px] bg-card group/month relative transition-colors",
                      isNalaPeriod && "bg-purple-50/90 dark:bg-purple-950/40 border-purple-300 dark:border-purple-800"
                    )}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span className={cn(
                        "font-semibold text-xs",
                        isNalaPeriod ? "text-purple-700 dark:text-purple-300 font-bold" : "text-foreground"
                      )}>
                        {monthShortNames[m.month - 1]} / {m.year}
                      </span>

                      {isNalaPeriod && (
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse" title="Mês com compras sugeridas pela Nala" />
                      )}

                      {isLast && onRemoveMonth && months.length > 1 && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onRemoveMonth(); }}
                          className="opacity-0 group-hover/month:opacity-100 p-1 text-muted-foreground hover:text-destructive rounded transition-all absolute top-1 right-1 cursor-pointer"
                          title="Remover este último mês do planejamento"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}

              {/* Add Month Column */}
              {onAddMonth && (
                <th 
                  onClick={onAddMonth}
                  className="border-b border-border px-3 py-2 text-center text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer transition-colors whitespace-nowrap align-middle w-20 min-w-[80px]"
                  title="Adicionar próximo mês ao planejamento"
                >
                  <div className="flex items-center justify-center gap-1">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Mês</span>
                  </div>
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-border/60">
            {filteredRows.map((row, index) => {
              const isExpanded = expandedRows.has(row.material_id);

              // Dynamically compute preview data if Nala preview is active
              let runningStock = row.initial_stock;
              const displayMonths = row.months.map((m, mIdx) => {
                const isPast = (m.year < currentYear) || (m.year === currentYear && m.month < currentMonth);
                const nalaKey = `${row.material_id}-${m.year}-${m.month}`;
                const nalaAdj = nalaAdjustmentsMap?.get(nalaKey);
                const isModifiedByNala = Boolean(isNalaPreviewActive && nalaAdj && nalaAdj.suggested_purchase_qty !== m.planned_purchase_qty);
                const effectivePurchase = isModifiedByNala ? nalaAdj!.suggested_purchase_qty : m.planned_purchase_qty;
                const targetSales = isPast ? m.consolidated_qty : m.target_qty;

                if (mIdx === 0) {
                  runningStock = row.initial_stock + effectivePurchase;
                } else {
                  const prevM = row.months[mIdx - 1];
                  const prevSales = (prevM.year < currentYear || (prevM.year === currentYear && prevM.month < currentMonth))
                    ? prevM.consolidated_qty
                    : prevM.target_qty;
                  runningStock = (runningStock - prevSales) + effectivePurchase;
                }

                const effectiveProjectedStock = isNalaPreviewActive ? runningStock : m.projected_stock;

                return {
                  ...m,
                  isPast,
                  targetSales,
                  effectivePurchase,
                  effectiveProjectedStock,
                  isModifiedByNala,
                  nalaAdj,
                };
              });

              return (
                <React.Fragment key={row.material_id}>
                  {/* ═════════ Product Main Row ═════════ */}
                  <tr 
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDrop={(e) => handleDrop(e, index)}
                    onDragEnd={handleDragEnd}
                    className={cn(
                      "transition-colors group",
                      viewMode === "all" ? "bg-muted/10 font-semibold" : "hover:bg-muted/30",
                      draggedIndex === index && "opacity-30 bg-primary/10",
                      dragOverIndex === index && draggedIndex !== index && "border-t-2 border-primary"
                    )}
                  >
                    {/* Product Identity Column (Opaque Sticky) */}
                    <td className="sticky left-0 bg-white dark:bg-[#09090b] group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-20 border-r border-border px-4 py-2.5 max-w-[320px] min-w-[320px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] transition-colors">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {/* Reorder Grip */}
                          {onReorderProducts && !searchTerm.trim() && (
                            <div 
                              draggable
                              onDragStart={(e) => handleDragStart(e, index)}
                              className="cursor-grab active:cursor-grabbing p-1 text-muted-foreground/40 group-hover:text-muted-foreground hover:bg-muted rounded transition-colors shrink-0"
                              title="Arrastar para reordenar produto"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </div>
                          )}

                          {/* Expand/Collapse Toggle (in 'all' mode) */}
                          {viewMode === "all" && (
                            <button
                              onClick={() => toggleRow(row.material_id)}
                              className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded transition-colors cursor-pointer shrink-0"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-foreground" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          )}

                          {/* Product Name & SKU & Initial Stock */}
                          <div className="flex flex-col overflow-hidden min-w-0 flex-1">
                            <span className="text-foreground truncate text-xs font-semibold" title={row.product_name}>
                              {row.product_name}
                            </span>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono mt-0.5">
                              <span className="text-muted-foreground">{row.product_sku}</span>
                              <span>•</span>
                              <span className="bg-muted/40 px-1.5 py-0.2 rounded text-[10px] border border-border/50 text-foreground font-medium">
                                Est. Inicial: {row.initial_stock} un
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Row Hover Actions */}
                        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity">
                          {onMoveProductToSheet && sheets && sheets.length > 1 && (
                            <div className="relative cursor-pointer">
                              <select
                                onChange={(e) => {
                                  const targetId = parseInt(e.target.value);
                                  if (targetId) onMoveProductToSheet(row.material_id, targetId);
                                }}
                                value=""
                                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10 text-xs"
                                title="Mover para outra família"
                              >
                                <option value="" disabled>Mover para família...</option>
                                {sheets.filter(s => s.id !== activeSheetId).map(s => (
                                  <option key={s.id} value={s.id}>{s.name}</option>
                                ))}
                              </select>
                              <div className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-all">
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                              </div>
                            </div>
                          )}

                          <button 
                            onClick={(e) => { e.stopPropagation(); onRemoveProduct(row.material_id); }}
                            className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-all cursor-pointer"
                            title="Remover produto desta família"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Single-view Mode Columns (Sales / Stock / Purchases) or Summary when in 'all' */}
                    {displayMonths.map((dm, i) => {
                      if (viewMode === "sales") {
                        return (
                          <td key={i} className="border-r border-border/70 px-2 py-1 text-center font-mono text-xs tabular-nums">
                            {dm.isPast ? (
                              <span className="font-semibold text-muted-foreground">{dm.consolidated_qty.toLocaleString('pt-BR')}</span>
                            ) : (
                              <input
                                type="number"
                                value={dm.target_qty || ''}
                                onChange={(e) => handleTargetChange(row.material_id, dm.year, dm.month, e.target.value)}
                                className="w-full text-center bg-transparent border-0 py-1 text-xs font-mono font-medium text-foreground outline-none hover:bg-muted/30 focus:bg-muted/50 rounded transition-colors placeholder:text-muted-foreground/30"
                                placeholder="0"
                              />
                            )}
                          </td>
                        );
                      }

                      if (viewMode === "stock") {
                        const stock = dm.effectiveProjectedStock;
                        const isRupture = (dm.targetSales > 0 || stock !== 0) && stock < dm.targetSales;
                        return (
                          <td key={i} className="border-r border-border/70 px-2 py-1 text-center font-mono text-xs tabular-nums">
                            {isRupture ? (
                              <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                                {stock.toLocaleString('pt-BR')}
                              </span>
                            ) : dm.isModifiedByNala ? (
                              <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-300">
                                {stock.toLocaleString('pt-BR')}
                              </span>
                            ) : (
                              <span className="font-mono text-xs font-medium text-foreground">
                                {stock.toLocaleString('pt-BR')}
                              </span>
                            )}
                          </td>
                        );
                      }

                      if (viewMode === "purchases") {
                        return (
                          <td 
                            key={i} 
                            className={cn(
                              "border-r border-border/70 px-1.5 py-1 text-center font-mono text-xs tabular-nums relative transition-all",
                              dm.isModifiedByNala && "bg-purple-100/90 dark:bg-purple-950/60 border-purple-400 dark:border-purple-600 ring-1 ring-purple-400/80"
                            )}
                          >
                            {dm.isPast ? (
                              <span className="text-muted-foreground">{dm.effectivePurchase > 0 ? dm.effectivePurchase.toLocaleString('pt-BR') : '—'}</span>
                            ) : (
                              <div className="relative group/cell flex items-center justify-center">
                                <input
                                  type="number"
                                  value={dm.effectivePurchase || ''}
                                  onChange={(e) => handlePurchaseChange(row.material_id, dm.year, dm.month, e.target.value)}
                                  className={cn(
                                    "w-full text-center bg-transparent border-0 py-1 text-xs font-mono outline-none hover:bg-muted/30 focus:bg-muted/50 rounded transition-colors",
                                    dm.isModifiedByNala
                                      ? "text-purple-900 dark:text-purple-100 font-extrabold"
                                      : dm.effectivePurchase > 0
                                      ? "text-emerald-600 font-bold"
                                      : "text-muted-foreground/60 placeholder:text-muted-foreground/30"
                                  )}
                                  placeholder="—"
                                />
                                {dm.isModifiedByNala && dm.nalaAdj && (
                                  <div className="absolute -top-7 z-30 hidden group-hover/cell:flex items-center gap-1 bg-purple-900 text-white text-[10px] px-2 py-0.5 rounded shadow-lg whitespace-nowrap pointer-events-none">
                                    <span>De {dm.planned_purchase_qty} ➔ Nala: {dm.nalaAdj.suggested_purchase_qty} (+{dm.nalaAdj.diff_qty})</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      }

                      // Mode 'all': Header row shows compact summary
                      return (
                        <td key={i} className="border-r border-border/70 px-2 py-1.5 text-center font-mono text-xs tabular-nums text-muted-foreground">
                          <span className="text-xs font-semibold text-foreground">
                            {dm.targetSales.toLocaleString('pt-BR')}
                          </span>
                        </td>
                      );
                    })}

                    {onAddMonth && <td className="border-border bg-muted/5"></td>}
                  </tr>

                  {/* ═════════ Sub-rows in "All" View Mode ═════════ */}
                  {viewMode === "all" && isExpanded && (
                    <>
                      {/* Sub-row 1: Meta de Vendas */}
                      <tr className="hover:bg-muted/20 transition-colors border-b border-border/40">
                        <td className="sticky left-0 bg-white dark:bg-[#09090b] group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-20 border-r border-border pl-10 pr-4 py-1.5 min-w-[320px] max-w-[320px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] transition-colors">
                          <span className="text-xs text-foreground font-medium">
                            Meta de Vendas
                          </span>
                        </td>
                        {displayMonths.map((dm, i) => {
                          return (
                            <td key={i} className="border-r border-border/70 px-2 py-0.5 text-center font-mono text-xs tabular-nums text-foreground">
                              {dm.isPast ? (
                                <span className="font-semibold text-muted-foreground">{dm.consolidated_qty.toLocaleString('pt-BR')}</span>
                              ) : (
                                <input
                                  type="number"
                                  value={dm.target_qty || ''}
                                  onChange={(e) => handleTargetChange(row.material_id, dm.year, dm.month, e.target.value)}
                                  className="w-full text-center bg-transparent border-0 py-1 text-xs font-mono font-medium text-foreground outline-none hover:bg-muted/30 focus:bg-muted/50 rounded transition-colors placeholder:text-muted-foreground/30"
                                  placeholder="0"
                                />
                              )}
                            </td>
                          );
                        })}
                        {onAddMonth && <td className="border-border bg-muted/5"></td>}
                      </tr>

                      {/* Sub-row 2: Preço de Venda */}
                      <tr className="hover:bg-muted/20 transition-colors border-b border-border/40">
                        <td className="sticky left-0 bg-white dark:bg-[#09090b] group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-20 border-r border-border pl-10 pr-4 py-1.5 min-w-[320px] max-w-[320px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] transition-colors">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-muted-foreground font-medium">Preço de Venda</span>
                            <span className="text-[9px] text-muted-foreground">{displayMonths.some(dm => dm.price_source === "purchase_catalog") ? "catálogo" : "manual"}</span>
                          </div>
                        </td>
                        {displayMonths.map((dm, i) => (
                          <td key={i} className="border-r border-border/70 px-1.5 py-0.5 text-center font-mono text-xs tabular-nums">
                            {dm.isPast ? (
                              <span className="text-muted-foreground">{dm.target_price > 0 ? `R$ ${dm.target_price.toFixed(2)}` : "—"}</span>
                            ) : (
                              <div className="relative flex items-center justify-center">
                                <span className="pointer-events-none absolute left-1.5 text-[9px] text-muted-foreground">R$</span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={dm.target_price > 0 ? dm.target_price : ""}
                                  onChange={(e) => handlePriceChange(row.material_id, dm.year, dm.month, e.target.value)}
                                  className="w-full bg-transparent py-1 pl-5 pr-1 text-right text-xs font-mono font-medium text-foreground outline-none transition-colors hover:bg-muted/30 focus:bg-muted/50 rounded"
                                  placeholder="0,00"
                                  aria-label={`Preço de venda de ${row.product_name} em ${dm.month}/${dm.year}`}
                                />
                              </div>
                            )}
                          </td>
                        ))}
                        {onAddMonth && <td className="border-border bg-muted/5"></td>}
                      </tr>

                      {/* Sub-row 3: Estoque Projetado */}
                      <tr className="hover:bg-muted/20 transition-colors border-b border-border/40">
                        <td className="sticky left-0 bg-white dark:bg-[#09090b] group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-20 border-r border-border pl-10 pr-4 py-1.5 min-w-[320px] max-w-[320px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] transition-colors">
                          <span className="text-xs text-muted-foreground font-medium">
                            Estoque Projetado
                          </span>
                        </td>
                        {displayMonths.map((dm, i) => {
                          const stock = dm.effectiveProjectedStock;
                          const isRupture = (dm.targetSales > 0 || stock !== 0) && stock < dm.targetSales;

                          return (
                            <td key={i} className="border-r border-border/70 px-2 py-1 text-center font-mono text-xs tabular-nums transition-colors">
                              {isRupture ? (
                                <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                                  {stock.toLocaleString('pt-BR')}
                                </span>
                              ) : dm.isModifiedByNala ? (
                                <span className="font-mono text-xs font-bold text-purple-700 dark:text-purple-300">
                                  {stock.toLocaleString('pt-BR')}
                                </span>
                              ) : (
                                <span className="font-mono text-xs font-medium text-foreground">
                                  {stock.toLocaleString('pt-BR')}
                                </span>
                              )}
                            </td>
                          );
                        })}
                        {onAddMonth && <td className="border-border bg-muted/5"></td>}
                      </tr>

                      {/* Sub-row 4: Compras Planejadas */}
                      <tr className="hover:bg-muted/20 transition-colors border-b border-border/60">
                        <td className="sticky left-0 bg-white dark:bg-[#09090b] group-hover:bg-slate-50 dark:group-hover:bg-zinc-900 z-20 border-r border-border pl-10 pr-4 py-1.5 min-w-[320px] max-w-[320px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.08)] transition-colors">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground font-medium">
                              Compras / Reposição
                            </span>
                            {displayMonths.some(dm => dm.isModifiedByNala) && (
                              <span className="text-[9px] font-bold text-purple-700 bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300 px-1.5 py-0.2 rounded border border-purple-300 dark:border-purple-800">
                                ✦ Nala
                              </span>
                            )}
                          </div>
                        </td>
                        {displayMonths.map((dm, i) => {
                          return (
                            <td 
                              key={i} 
                              className={cn(
                                "border-r border-border/70 px-1.5 py-0.5 text-center font-mono text-xs tabular-nums transition-all relative",
                                dm.isModifiedByNala && "bg-purple-100/90 dark:bg-purple-950/60 border-purple-400 dark:border-purple-600 ring-1 ring-purple-400/80"
                              )}
                            >
                              {dm.isPast ? (
                                <span className="text-muted-foreground">{dm.effectivePurchase > 0 ? dm.effectivePurchase.toLocaleString('pt-BR') : '—'}</span>
                              ) : (
                                <div className="relative group/cell flex items-center justify-center">
                                  <input
                                    type="number"
                                    value={dm.effectivePurchase || ''}
                                    onChange={(e) => handlePurchaseChange(row.material_id, dm.year, dm.month, e.target.value)}
                                    className={cn(
                                      "w-full text-center bg-transparent border-0 py-1 text-xs font-mono outline-none hover:bg-muted/30 focus:bg-muted/50 rounded transition-colors",
                                      dm.isModifiedByNala
                                        ? "text-purple-900 dark:text-purple-100 font-extrabold"
                                        : dm.effectivePurchase > 0
                                        ? "text-emerald-600 font-bold"
                                        : "text-muted-foreground/60 placeholder:text-muted-foreground/30"
                                    )}
                                    placeholder="—"
                                  />
                                  {dm.isModifiedByNala && dm.nalaAdj && (
                                    <div className="absolute -top-7 z-30 hidden group-hover/cell:flex items-center gap-1 bg-purple-900 text-white text-[10px] px-2 py-0.5 rounded shadow-lg whitespace-nowrap pointer-events-none">
                                      <span>De {dm.planned_purchase_qty} ➔ Nala: {dm.nalaAdj.suggested_purchase_qty} (+{dm.nalaAdj.diff_qty})</span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        {onAddMonth && <td className="border-border bg-muted/5"></td>}
                      </tr>
                    </>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

