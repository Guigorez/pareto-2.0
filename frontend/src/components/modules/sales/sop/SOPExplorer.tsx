"use client";

import React, { useState, useEffect, useCallback } from "react";
import api from "@/services/api";
import { toast } from "sonner";
import { Loader2, Calendar, Plus, Download, Save, DollarSign, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageShell } from "@/components/layout/page";
import { UnderlineTabs } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { 
  SOPSheet, SOPMatrixResponse, SOPMatrixRow, SOPMonthData, NalaSOPAnalysisResponse, NalaMonthlyAdjustment, SOPConsolidatedMonthTotal
} from "./types";
import { SOPTabBar } from "./SOPTabBar";
import { SOPTable } from "./SOPTable";
import { SOPCashFlowCockpit } from "./SOPCashFlowCockpit";
import { SOPGeneralOverview } from "./SOPGeneralOverview";
import { AddProductDialog } from "./AddProductDialog";
import { 
  NalaPlanningDrawer, 
  NalaPlanningTriggerButton, 
  NalaProposalTopBanner 
} from "@/components/modules/purchases/NalaPlanningCopilot";

export default function SOPExplorer() {
  const [mainViewMode, setMainViewMode] = useState<"cashflow" | "overview" | "matrix">("cashflow");
  const [sheets, setSheets] = useState<SOPSheet[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<number | null>(null);
  
  // Nala S&OP Proposal States
  const [nalaAnalysis, setNalaAnalysis] = useState<NalaSOPAnalysisResponse | null>(null);
  const [isNalaLoading, setIsNalaLoading] = useState(false);
  const [isNalaPreviewActive, setIsNalaPreviewActive] = useState(false);
  const [isNalaDrawerOpen, setIsNalaDrawerOpen] = useState(false);
  const [matrixData, setMatrixData] = useState<SOPMatrixResponse | null>(null);
  const [consolidatedTotals, setConsolidatedTotals] = useState<SOPConsolidatedMonthTotal[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [isAddProductOpen, setIsAddProductOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Pending changes for batch save
  const [pendingUpdates, setPendingUpdates] = useState<Map<string, {
    material_id: number;
    year: number;
    month: number;
    target_qty?: number;
    target_price?: number;
    planned_purchase_qty?: number;
  }>>(new Map());
  
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Load sheets on mount
  useEffect(() => {
    loadSheets();
  }, []);

  const loadSheets = async () => {
    try {
      const { data } = await api.get("/sales/sop/sheets");
      setSheets(data);
      if (data.length > 0 && !activeSheetId) {
        setActiveSheetId(data[0].id);
      } else if (data.length === 0) {
        setLoading(false);
      }
    } catch (error) {
      toast.error("Erro ao carregar abas do S&OP");
      setLoading(false);
    }
  };

  const activeSheet = sheets.find(s => s.id === activeSheetId);

  const loadMatrix = useCallback(async () => {
    if (!activeSheet) {
      setMatrixData(null);
      setConsolidatedTotals([]);
      return;
    }
    setLoading(true);
    setPendingUpdates(new Map());
    try {
      const [matrixRes, totalsRes] = await Promise.all([
        api.get(
          `/sales/sop/matrix?sheet_id=${activeSheet.id}&start_year=${activeSheet.start_year}&start_month=${activeSheet.start_month}&end_year=${activeSheet.end_year}&end_month=${activeSheet.end_month}`
        ),
        api.get(
          `/sales/sop/consolidated-monthly-totals?start_year=${activeSheet.start_year}&start_month=${activeSheet.start_month}&end_year=${activeSheet.end_year}&end_month=${activeSheet.end_month}`
        ).catch(() => ({ data: [] }))
      ]);
      setMatrixData(matrixRes.data);
      setConsolidatedTotals(totalsRes.data || []);
    } catch (error) {
      toast.error("Erro ao carregar matriz");
    } finally {
      setLoading(false);
    }
  }, [activeSheet]);

  useEffect(() => {
    if (activeSheetId) {
      loadMatrix();
    }
  }, [activeSheetId, loadMatrix]);

  // Nala Maps and Sets
  const nalaAdjustmentsMap = React.useMemo(() => {
    const map = new Map<string, NalaMonthlyAdjustment>();
    if (!nalaAnalysis?.monthly_adjustments) return map;
    for (const adj of nalaAnalysis.monthly_adjustments) {
      map.set(`${adj.material_id}-${adj.year}-${adj.month}`, adj);
    }
    return map;
  }, [nalaAnalysis]);

  const nalaModifiedPeriodsSet = React.useMemo(() => {
    const set = new Set<string>();
    if (!nalaAnalysis?.monthly_adjustments) return set;
    for (const adj of nalaAnalysis.monthly_adjustments) {
      set.add(`${adj.year}-${adj.month}`);
    }
    return set;
  }, [nalaAnalysis]);

  // Run Nala S&OP Matrix Analysis
  const handleRunNalaAnalysis = async (forceRefresh: boolean = false) => {
    if (!activeSheet) return;
    setIsNalaLoading(true);
    try {
      const res = await api.post("/nala/planning/sop-matrix-analysis", {
        sheet_id: activeSheet.id,
        matrix_rows: matrixData?.rows || [],
        force_refresh: forceRefresh,
      });
      setNalaAnalysis(res.data);
      setIsNalaPreviewActive(true);
      if (forceRefresh) {
        toast.success("Novo plano de compras recalculado pela Nala!");
      } else {
        toast.success("Sugestões da Nala aplicadas na tabela para pré-visualização (células destacadas)!");
      }
    } catch (err) {
      console.error("Erro ao analisar com a Nala:", err);
      toast.error("Não foi possível gerar o plano de compras da Nala.");
    } finally {
      setIsNalaLoading(false);
    }
  };

  // Accept Nala Proposal
  const handleAcceptNalaProposal = () => {
    if (!nalaAnalysis || !matrixData) return;

    // Apply suggested purchase quantities to pending updates & local matrix
    setPendingUpdates((prev) => {
      const next = new Map(prev);
      for (const adj of nalaAnalysis.monthly_adjustments) {
        const key = `${adj.material_id}-${adj.year}-${adj.month}`;
        const existing = next.get(key) || {
          material_id: adj.material_id,
          year: adj.year,
          month: adj.month,
        };
        next.set(key, {
          ...existing,
          planned_purchase_qty: adj.suggested_purchase_qty,
        });
      }
      return next;
    });

    // Update local matrix data
    const updatedRows = matrixData.rows.map((r) => {
      let simStock = r.initial_stock;
      const updatedMonths = r.months.map((m, idx) => {
        const key = `${r.material_id}-${m.year}-${m.month}`;
        const adj = nalaAdjustmentsMap.get(key);
        const newPurchase = adj ? adj.suggested_purchase_qty : m.planned_purchase_qty;

        if (idx === 0) {
          simStock = r.initial_stock + newPurchase;
        } else {
          const prevM = r.months[idx - 1];
          const today = new Date();
          const isPast = (prevM.year < today.getFullYear()) || (prevM.year === today.getFullYear() && prevM.month < (today.getMonth() + 1));
          const prevSales = isPast ? prevM.consolidated_qty : prevM.target_qty;
          simStock = (simStock - prevSales) + newPurchase;
        }

        return {
          ...m,
          planned_purchase_qty: newPurchase,
          projected_stock: simStock,
        };
      });

      return {
        ...r,
        months: updatedMonths,
      };
    });

    setMatrixData({ ...matrixData, rows: updatedRows });
    setIsNalaPreviewActive(false);
    toast.success("Sugestões da Nala aceitas com sucesso! Clique em Salvar para gravar no banco.");
  };

  // Reject Nala Proposal
  const handleRejectNalaProposal = () => {
    setIsNalaPreviewActive(false);
    setNalaAnalysis(null);
    toast.info("Sugestões da Nala descartadas. Matriz restaurada aos valores originais.");
  };

  // Sheet operations
  const handleCreateSheet = async (name: string) => {
    const today = new Date();
    try {
      const { data } = await api.post("/sales/sop/sheets", {
        name,
        start_year: today.getFullYear(),
        start_month: 1,
        end_year: today.getFullYear(),
        end_month: 12
      });
      setSheets([...sheets, data]);
      setActiveSheetId(data.id);
      toast.success("Aba criada");
    } catch (error) {
      toast.error("Erro ao criar aba");
    }
  };

  const handleUpdateSheet = async (id: number, name: string) => {
    try {
      const { data } = await api.put(`/sales/sop/sheets/${id}`, { name });
      setSheets(sheets.map(s => s.id === id ? data : s));
      toast.success("Aba atualizada");
    } catch (error) {
      toast.error("Erro ao atualizar aba");
    }
  };

  const handleDeleteSheet = async (id: number) => {
    if (!window.confirm("Deseja excluir esta aba e remover seus produtos?")) return;
    try {
      await api.delete(`/sales/sop/sheets/${id}`);
      setSheets(sheets.filter(s => s.id !== id));
      if (activeSheetId === id) setActiveSheetId(sheets[0]?.id || null);
      toast.success("Aba excluída");
    } catch (error) {
      toast.error("Erro ao excluir aba");
    }
  };

  const handlePeriodChange = async (sy: number, sm: number, ey: number, em: number) => {
    if (!activeSheetId) return;
    try {
      const { data } = await api.put(`/sales/sop/sheets/${activeSheetId}`, {
        start_year: sy,
        start_month: sm,
        end_year: ey,
        end_month: em
      });
      setSheets(sheets.map(s => s.id === activeSheetId ? data : s));
    } catch (error) {
      toast.error("Erro ao alterar período");
    }
  };

  const handleAddMonth = () => {
    if (!activeSheet) return;
    let ey = activeSheet.end_year;
    let em = activeSheet.end_month + 1;
    if (em > 12) {
      em = 1;
      ey += 1;
    }
    handlePeriodChange(activeSheet.start_year, activeSheet.start_month, ey, em);
  };

  const handleRemoveProduct = async (materialId: number) => {
    if (!activeSheetId) return;
    try {
      await api.delete(`/sales/sop/sheets/${activeSheetId}/products/${materialId}`);
      toast.success("Produto removido");
      loadMatrix();
    } catch (error) {
      toast.error("Erro ao remover produto");
    }
  };

  const handleReorderProducts = async (newOrderedMaterialIds: number[]) => {
    if (!activeSheetId || !matrixData) return;
    
    // Optimistically update UI
    const rowMap = new Map(matrixData.rows.map(r => [r.material_id, r]));
    const reorderedRows: SOPMatrixRow[] = [];
    newOrderedMaterialIds.forEach(id => {
      const r = rowMap.get(id);
      if (r) reorderedRows.push(r);
    });
    setMatrixData({ ...matrixData, rows: reorderedRows });

    try {
      await api.put(`/sales/sop/sheets/${activeSheetId}/products/reorder`, {
        material_ids: newOrderedMaterialIds
      });
    } catch (error) {
      toast.error("Erro ao reordenar produtos");
      loadMatrix();
    }
  };

  const handleMoveProductToSheet = async (materialId: number, targetSheetId: number) => {
    if (!activeSheetId) return;
    const targetSheet = sheets.find(s => s.id === targetSheetId);
    try {
      await api.put(`/sales/sop/sheets/${activeSheetId}/products/${materialId}/move`, {
        target_sheet_id: targetSheetId
      });
      toast.success(`Produto movido para a aba "${targetSheet?.name || 'selecionada'}"`);
      loadMatrix();
    } catch (error) {
      toast.error("Erro ao mover produto");
    }
  };

  const handleRemoveMonth = async () => {
    if (!activeSheetId || !matrixData || matrixData.rows.length === 0) return;
    const months = matrixData.rows[0].months;
    if (months.length <= 1) {
      toast.error("Mínimo de 1 mês no planejamento.");
      return;
    }
    const prevM = months[months.length - 2];

    try {
      await api.put(`/sales/sop/sheets/${activeSheetId}`, {
        end_year: prevM.year,
        end_month: prevM.month
      });
      toast.success("Mês removido do planejamento!");
      loadMatrix();
      loadSheets();
    } catch (error) {
      toast.error("Erro ao remover mês");
    }
  };

  // Matrix data updates
  const handleUpdateMonth = (materialId: number, year: number, month: number, updates: Partial<SOPMonthData>) => {
    if (!matrixData) return;
    
    // Update local state immediately for fast UI response
    const newRows = [...matrixData.rows];
    const rowIdx = newRows.findIndex(r => r.material_id === materialId);
    if (rowIdx === -1) return;
    
    const row = { ...newRows[rowIdx] };
    const monthIdx = row.months.findIndex(m => m.year === year && m.month === month);
    if (monthIdx === -1) return;
    
    const mData = { ...row.months[monthIdx], ...updates };
    
    row.months = [...row.months];
    row.months[monthIdx] = mData;
    
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    
    for (let i = monthIdx; i < row.months.length; i++) {
      const cur = { ...row.months[i] };
      let availableStock = 0;
      
      if (i === 0) {
        availableStock = row.initial_stock + cur.planned_purchase_qty;
      } else {
        const prev = row.months[i-1];
        const prevIsPast = (prev.year < currentYear) || (prev.year === currentYear && prev.month < currentMonth);
        const prevVenda = prevIsPast ? prev.consolidated_qty : prev.target_qty;
        availableStock = Math.max(0, prev.projected_stock - prevVenda) + cur.planned_purchase_qty;
      }
      
      cur.physical_stock = availableStock;
      cur.projected_stock = availableStock;
      row.months[i] = cur;
    }
    
    newRows[rowIdx] = row;
    setMatrixData({ rows: newRows });
    
    // Add to pending updates
    const key = `${materialId}-${year}-${month}`;
    setPendingUpdates((prev) => {
      const next = new Map(prev);
      const existing = {
        ...(next.get(key) || { material_id: materialId, year, month }),
      };
      if (updates.target_qty !== undefined) existing.target_qty = updates.target_qty;
      if (updates.target_price !== undefined) existing.target_price = updates.target_price;
      if (updates.planned_purchase_qty !== undefined) existing.planned_purchase_qty = updates.planned_purchase_qty;
      next.set(key, existing);
      return next;
    });
  };

  const handleSave = async () => {
    if (pendingUpdates.size === 0) return;
    setIsSaving(true);
    try {
      const updates = Array.from(pendingUpdates.values());
      await api.post("/sales/sop/targets", { updates });
      toast.success("Metas salvas com sucesso!");
      setPendingUpdates(new Map());
      // Refresh to get official server numbers
      loadMatrix();
    } catch (error) {
      toast.error("Erro ao salvar metas");
    } finally {
      setIsSaving(false);
    }
  };

  const handleExport = async () => {
    if (!activeSheet) return;
    
    if (!window.confirm(`Deseja gerar as Operações de Importação para as compras planejadas do ano ${activeSheet.start_year}?`)) {
      return;
    }
    
    setIsExporting(true);
    try {
      const { data } = await api.post("/sales/sop/export-purchase", { year: activeSheet.start_year });
      toast.success(
        <div className="flex flex-col gap-1">
          <span className="font-bold">{data.message}</span>
          <a href="/compras" className="text-xs underline text-emerald-100 hover:text-white">Ir para Compras</a>
        </div>
      );
    } catch (error) {
      toast.error("Erro ao exportar compras");
    } finally {
      setIsExporting(false);
    }
  };

  const matrixActions = activeSheet && mainViewMode === "matrix" ? (
    <>
              {/* Nala AI Planning Copilot Trigger */}
              <NalaPlanningTriggerButton 
                onClick={() => {
                  if (!nalaAnalysis) {
                    handleRunNalaAnalysis(false);
                  }
                  setIsNalaDrawerOpen(true);
                }}
                isLoading={isNalaLoading}
                hasActiveProposal={isNalaPreviewActive}
              />

              <Button
                variant="outline"
                size="sm"
                onClick={handleExport}
                disabled={loading || isExporting}
                className="gap-1.5 cursor-pointer"
              >
                {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />}
                <span>Exportar Compras</span>
              </Button>

              <Button
                size="sm"
                variant={pendingUpdates.size > 0 ? "default" : "outline"}
                onClick={handleSave}
                disabled={pendingUpdates.size === 0 || isSaving}
                className={cn(
                  "gap-1.5 cursor-pointer transition-colors",
                  pendingUpdates.size > 0 && "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                )}
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isSaving ? "Salvando..." : pendingUpdates.size > 0 ? `Salvar (${pendingUpdates.size})` : "Salvar"}</span>
              </Button>
    </>
  ) : undefined;

  return (
    <PageShell className="animate-in fade-in duration-500">
      <PageHeader title="Planejamento S&OP" actions={matrixActions} />

      <div className="space-y-6">
        {/* ── 2. Standard Sub-Navigation Tabs ── */}
        <UnderlineTabs
          layoutId="sop-main-tabs"
          className="mb-0"
          activeTab={mainViewMode}
          onTabChange={(id) => setMainViewMode(id as "cashflow" | "overview" | "matrix")}
          tabs={[
            { id: "cashflow", label: "Fluxo de Caixa & Contêineres", icon: DollarSign },
            { id: "overview", label: "Visão Geral", icon: BarChart3 },
            { id: "matrix", label: "Matriz S&OP", icon: Calendar },
          ]}
        />

        {/* Main Content Area */}
        <div className="space-y-4 w-full">
        {mainViewMode === "overview" ? (
          <SOPGeneralOverview />
        ) : mainViewMode === "cashflow" ? (
          <SOPCashFlowCockpit />
        ) : loading ? (
          <div className="flex items-center justify-center h-64 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <div className="text-center space-y-3 text-zinc-500 dark:text-zinc-400">
              <Spinner size="lg" variant="primary" className="mx-auto" />
              <p className="text-xs font-medium">Carregando matriz de planejamento...</p>
            </div>
          </div>
        ) : matrixData && activeSheet ? (
          <>
            {/* Nala Interactive Proposal Top Banner */}
            {isNalaPreviewActive && nalaAnalysis && (
              <NalaProposalTopBanner 
                analysisData={nalaAnalysis}
                onAccept={handleAcceptNalaProposal}
                onReject={handleRejectNalaProposal}
                onOpenDrawer={() => setIsNalaDrawerOpen(true)}
              />
            )}

            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs overflow-hidden flex flex-col">
              <SOPTabBar 
                sheets={sheets}
                activeSheetId={activeSheetId}
                onSelect={setActiveSheetId}
                onCreate={handleCreateSheet}
                onUpdate={handleUpdateSheet}
                onDelete={handleDeleteSheet}
                onAddProduct={() => setIsAddProductOpen(true)}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
              />
              
              <SOPTable 
                rows={matrixData.rows}
                searchTerm={searchTerm}
                sheets={sheets}
                activeSheetId={activeSheetId ?? undefined}
                onRemoveProduct={handleRemoveProduct}
                onUpdateMonth={handleUpdateMonth}
                onReorderProducts={handleReorderProducts}
                onMoveProductToSheet={handleMoveProductToSheet}
                onAddMonth={handleAddMonth}
                onRemoveMonth={handleRemoveMonth}
                isNalaPreviewActive={isNalaPreviewActive}
                nalaAdjustmentsMap={nalaAdjustmentsMap}
                nalaModifiedPeriodsSet={nalaModifiedPeriodsSet}
                consolidatedTotals={consolidatedTotals}
                activeSheetName={activeSheet?.name}
              />
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
            <EmptyState
              icon={<Calendar />}
              title={sheets.length === 0 ? "Nenhuma família de produtos criada" : "Selecione uma família"}
              description={
                sheets.length === 0
                  ? "Crie sua primeira família de produtos para começar a projetar vendas e estoque."
                  : "Selecione uma das abas acima para visualizar e editar os números."
              }
              action={
                sheets.length === 0 ? (
                  <Button size="sm" onClick={() => handleCreateSheet("Air Fryer")} className="gap-1.5 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> Criar Primeira Família
                  </Button>
                ) : undefined
              }
            />
          </div>
        )}
        </div>

        {activeSheetId && (
          <AddProductDialog
            isOpen={isAddProductOpen}
            onClose={() => setIsAddProductOpen(false)}
            sheetId={activeSheetId}
            onAdded={() => loadMatrix()}
          />
        )}

        {/* Nala Planning & S&OP Side Drawer */}
        <NalaPlanningDrawer
          open={isNalaDrawerOpen}
          onOpenChange={setIsNalaDrawerOpen}
          analysisData={nalaAnalysis}
          onAcceptProposal={handleAcceptNalaProposal}
          onRejectProposal={handleRejectNalaProposal}
          onRunAnalysis={handleRunNalaAnalysis}
          isLoading={isNalaLoading}
          isProposalApplied={!isNalaPreviewActive && nalaAnalysis !== null}
        />
      </div>
    </PageShell>
  );
}
