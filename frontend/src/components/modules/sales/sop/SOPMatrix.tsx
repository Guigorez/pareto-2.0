"use client";

import React, { useState, useEffect } from "react";
import api from "@/services/api";
import { Loader2, AlertTriangle, Save, RefreshCw, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";


type SOPMonthData = {
  month: number;
  consolidated_qty: number;
  forecast_qty: number;
  target_qty: number;
  target_price: number;
  physical_stock: number;
  planned_purchase_qty?: number;
  projected_stock: number;
  revenue: number;
};

type SOPMatrixRow = {
  material_id: number;
  product_sku: string;
  initial_stock: number;
  months: SOPMonthData[];
};

export default function SOPMatrix() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState<SOPMatrixRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const currentMonth = new Date().getMonth() + 1; // 1 to 12
  const LEAD_TIME_MONTHS = 5;

  const monthLabels = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

  // Find months with planned purchases to enable export
  const exportableMonths = new Set<number>();
  rows.forEach(row => {
    row.months.forEach(m => {
      if ((m.planned_purchase_qty || 0) > 0) {
        exportableMonths.add(m.month);
      }
    });
  });

  const handleExportPurchase = async (month: number) => {
    if (isDirty) {
      alert("Existem alterações não salvas. Por favor, clique em 'Salvar Planilha' antes de exportar.");
      return;
    }

    if (!confirm(`Deseja criar uma Operação de Importação com o Estoque Projetado de ${monthLabels[month - 1]}/${year}?`)) return;
    
    try {
      setExporting(true);
      const res = await api.post("/sales/sop/export-purchase", { year, month });
      if (res.data.status === "success") {
        alert("Operação de compra gerada com sucesso!");
        window.location.href = `/purchases/planning?operationId=${res.data.operation_id}`;
      }
    } catch (error: any) {
      console.error("Failed to export to purchase", error);
      const detail = error.response?.data?.detail || "Falha ao exportar operação de compra.";
      alert(detail);
    } finally {
      setExporting(false);
    }
  };

  const fetchMatrix = async (selectedYear: number) => {
    try {
      setLoading(true);
      const res = await api.get(`/sales/sop/matrix?year=${selectedYear}`);
      setRows(res.data.rows);
      setIsDirty(false);
    } catch (error) {
      console.error("Failed to load SOP Matrix", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatrix(year);
  }, [year]);

  // Recalculates physical stock purely on the frontend when user changes targets or planned purchases
  const handleTargetChange = (materialId: number, month: number, field: "target_qty" | "planned_purchase_qty", value: string) => {
    const numValue = parseInt(value) || 0;
    
    setRows((prev) => {
      return prev.map((row) => {
        if (row.material_id !== materialId) return row;
        
        // Deep copy of months to maintain strict React immutability
        const newMonths = row.months.map(m => ({ ...m }));
        
        const monthIndex = newMonths.findIndex(m => m.month === month);
        if (monthIndex > -1) {
          newMonths[monthIndex][field] = numValue;
          
          // Recalculate projected_stock for ALL months from the changed month onward
          // projected_stock = physical_stock (locked, from backend) + planned_purchase_qty (user input, same month)
          // For future months: physical_stock = prev month's projected_stock - prev month's sales
          for (let i = 0; i < newMonths.length; i++) {
            const mData = newMonths[i];
            
            // For future months (after current), recalculate physical_stock from previous projected_stock
            if (mData.month > currentMonth && i > 0) {
              const prevMonthData = newMonths[i - 1];
              
              // Get sales of previous month
              let prevVenda = 0;
              if (prevMonthData.month < currentMonth) {
                prevVenda = prevMonthData.consolidated_qty || 0;
              } else if (prevMonthData.month === currentMonth) {
                prevVenda = Math.max(
                  prevMonthData.consolidated_qty || 0,
                  prevMonthData.forecast_qty || 0,
                  prevMonthData.target_qty || 0
                );
              } else {
                prevVenda = prevMonthData.target_qty || 0;
              }
              
              // Physical stock = previous month's total (projected) stock - previous month's sales
              mData.physical_stock = (prevMonthData.projected_stock || 0) - prevVenda;
            }
            
            // projected_stock always = physical_stock + planned_purchase_qty (same month addition)
            mData.projected_stock = (mData.physical_stock || 0) + (mData.planned_purchase_qty || 0);
          }
        }
        
        return {
          ...row,
          months: newMonths
        };
      });
    });
    setIsDirty(true);
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const payload = [];
      for (const r of rows) {
        for (const m of r.months) {
          payload.push({
            material_id: r.material_id,
            month: m.month,
            target_qty: m.target_qty,
            target_price: m.target_price,
            planned_purchase_qty: m.planned_purchase_qty || 0,
          });
        }
      }
      await api.post("/sales/sop/targets", { year, targets: payload });
      setIsDirty(false);
    } catch (error) {
      console.error("Failed to save SOP targets", error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }


  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header controls */}
      <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50/50">
        <div className="flex items-center gap-4">
          <Select value={year.toString()} onValueChange={(v) => setYear(parseInt(v))}>
            <SelectTrigger className="w-[120px] bg-white">
              <SelectValue placeholder="Ano" />
            </SelectTrigger>
            <SelectContent>
              {[2024, 2025, 2026, 2027].map(y => (
                <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="text-sm text-slate-500 flex items-center gap-2">
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-yellow-100 border border-yellow-300 rounded-sm inline-block" /> Realizado</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-white border border-slate-200 rounded-sm inline-block" /> Planejado</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 bg-red-100 border border-red-300 rounded-sm inline-block" /> Alerta de Ruptura</span>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {isDirty && <span className="text-xs text-amber-600 font-medium mr-2">Alterações não salvas</span>}
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={exportableMonths.size === 0 || exporting || saving} className="border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100 hover:text-indigo-800 transition-colors">
                {exporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <UploadCloud className="h-4 w-4 mr-2" />}
                Exportar Compras
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {Array.from(exportableMonths).sort((a, b) => a - b).map(m => (
                <DropdownMenuItem key={m} onClick={() => handleExportPurchase(m)} className="cursor-pointer">
                  Exportar {monthLabels[m - 1]}/{year}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="outline" size="sm" onClick={() => fetchMatrix(year)} disabled={saving || exporting}>
            <RefreshCw className={cn("h-4 w-4 mr-2", loading && "animate-spin")} />
            Recarregar
          </Button>
          <Button size="sm" onClick={handleSave} disabled={saving || !isDirty || exporting} className="bg-indigo-600 hover:bg-indigo-700">
            {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar Planilha
          </Button>
        </div>
      </div>

      {/* Matrix Grid */}
      <div className="flex-1 overflow-auto bg-slate-50/30 pb-10">
        <table className="w-full text-sm border-collapse">
          <thead className="sticky top-0 z-20 bg-white shadow-sm ring-1 ring-slate-200">
            <tr>
              <th className="sticky left-0 z-30 bg-white p-3 text-left font-semibold text-slate-700 border-r border-slate-200 min-w-[250px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                ITEM / SKU
              </th>
              <th className="p-3 text-center font-semibold text-slate-700 border-r border-slate-200 min-w-[120px]">
                Métrica
              </th>
              {monthLabels.map(m => (
                <th key={`h-${m}`} className="p-3 text-center font-bold text-slate-700 bg-slate-50 border-r border-slate-200 min-w-[90px]">
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              // Pre-calculate which months have stockouts to trigger lead time warnings
              const stockoutMonths = new Set(
                row.months.filter(m => (m.projected_stock || 0) < (m.month < currentMonth ? m.consolidated_qty : m.target_qty)).map(m => m.month)
              );

              return (
                <React.Fragment key={row.material_id}>
                  {/* Row 1: Vendas */}
                  <tr className="border-t-[3px] border-slate-300 hover:bg-slate-50/50 transition-colors">
                    <td rowSpan={3} className="sticky left-0 z-10 bg-white p-3 align-top border-r border-slate-200 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                      <div className="font-medium text-slate-900 leading-tight mb-2">{row.product_sku}</div>
                      <div className="text-xs font-semibold text-slate-500 bg-slate-100 inline-block px-2 py-1 rounded">
                        Estoque Inicial: {row.initial_stock}
                      </div>
                    </td>
                    <td className="p-2 text-xs font-semibold text-indigo-700 bg-indigo-50/50 border-r border-slate-200 border-b border-dashed text-center align-middle">
                      Vendas (Qtd)
                    </td>
                    {row.months.map((m) => {
                      const isPast = m.month < currentMonth;
                      const isCurrent = m.month === currentMonth;
                      return (
                        <td key={`v-${m.month}`} className={cn(
                          "p-1 border-r border-slate-200 border-b border-dashed relative align-middle",
                          isPast ? "bg-slate-50" : "bg-indigo-50/20"
                        )}>
                          <div className="flex flex-col items-center justify-center">
                            {isPast ? (
                              <span className="font-mono text-sm font-semibold text-slate-700 p-1.5">{m.consolidated_qty}</span>
                            ) : (
                              <input 
                                type="number" 
                                value={m.target_qty || ""} 
                                onChange={(e) => handleTargetChange(row.material_id, m.month, "target_qty", e.target.value)}
                                className="w-full max-w-[70px] text-center font-mono text-sm p-1 rounded bg-white border border-slate-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all"
                                placeholder="0"
                                style={{ textAlign: "center" }}
                              />
                            )}
                            {isCurrent && (
                              <div className="absolute -bottom-1 right-1 px-1 rounded text-[9px] font-bold text-emerald-700 bg-emerald-100" title="Forecast atual">
                                {m.forecast_qty}
                              </div>
                            )}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                  
                  {/* Row 2: Estoque */}
                  <tr className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-2 text-xs font-semibold text-emerald-700 bg-emerald-50/50 border-r border-slate-200 border-b border-dashed text-center align-middle">
                      Estoque
                    </td>
                    {row.months.map((m) => {
                      const displayStock = m.projected_stock || m.physical_stock || 0;
                      const isStockout = displayStock < (m.month < currentMonth ? m.consolidated_qty : m.target_qty);
                      const needsOrderHere = stockoutMonths.has(m.month + LEAD_TIME_MONTHS);
                      return (
                        <td key={`e-phys-${m.month}`} className={cn(
                          "p-2 text-center font-mono text-sm border-r border-slate-200 border-b border-dashed relative align-middle",
                          isStockout ? "bg-red-50 text-red-700 font-bold" : "bg-emerald-50/20 text-slate-700"
                        )}>
                          {displayStock}
                          {needsOrderHere && (
                            <div className="absolute top-1 right-1" title={`Comprar! Faltará em ${monthLabels[(m.month + LEAD_TIME_MONTHS - 1) % 12]}`}>
                              <AlertTriangle className="h-3 w-3 text-amber-500 fill-amber-100" />
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>

                  {/* Row 3: Estoque Projetado */}
                  <tr className="border-b border-slate-200 hover:bg-slate-50/50 transition-colors">
                    <td className="p-2 text-xs font-semibold text-cyan-700 bg-cyan-50/50 border-r border-slate-200 text-center align-middle">
                      Estoque Projetado
                    </td>
                    {row.months.map((m) => {
                      const isPast = m.month < currentMonth;
                      return (
                        <td key={`e-proj-${m.month}`} className={cn(
                          "p-1 border-r border-slate-200 relative align-middle",
                          isPast ? "bg-slate-50" : "bg-cyan-50/20"
                        )}>
                          <div className="flex flex-col items-center justify-center">
                            {isPast ? (
                              <span className="font-mono text-sm text-slate-500 p-1.5">{m.planned_purchase_qty || 0}</span>
                            ) : (
                              <input 
                                type="number" 
                                value={m.planned_purchase_qty || ""} 
                                onChange={(e) => handleTargetChange(row.material_id, m.month, "planned_purchase_qty", e.target.value)}
                                className="w-full max-w-[70px] text-center font-mono text-sm p-1 rounded bg-white border border-slate-200 hover:border-slate-300 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-none transition-all"
                                placeholder="0"
                                style={{ textAlign: "center" }}
                              />
                            )}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
