"use client";

import React, { useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { 
  UploadCloud, 
  CheckCircle2, 
  AlertTriangle, 
  FileSpreadsheet, 
  Loader2, 
  Landmark, 
  ReceiptText, 
  FileDown, 
  Store, 
  FolderTree, 
  Calendar, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Truck, 
  Percent, 
  ShoppingBag, 
  Search, 
  X, 
  ArrowRight,
  ShieldCheck,
  Check,
  ChevronRight,
  Sparkles
} from "lucide-react";
import {
  useUploadMarketplace,
  useMarketplaceSummary,
  useConsolidationPreview,
  useMarketplaceGapReport,
  useConfirmConsolidation,
} from "@/hooks/use-marketplace";
import type { MarketplaceKey, MarketplaceUploadResponse, MarketplaceSalesRecord } from "@/types/marketplace";
import { MARKETPLACE_LABELS } from "@/types/marketplace";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

const MARKETPLACE_STYLES: Record<string, { color: string; border: string; bg: string; dot: string }> = {
  shopee: { color: "text-orange-600 dark:text-orange-400", border: "border-orange-500/20", bg: "bg-orange-500/10", dot: "bg-orange-500" },
  mercado_livre: { color: "text-amber-700 dark:text-amber-400", border: "border-amber-500/20", bg: "bg-amber-500/10", dot: "bg-amber-500" },
  amazon: { color: "text-yellow-700 dark:text-yellow-400", border: "border-yellow-500/20", bg: "bg-yellow-500/10", dot: "bg-yellow-500" },
  magalu: { color: "text-blue-600 dark:text-blue-400", border: "border-blue-500/20", bg: "bg-blue-500/10", dot: "bg-blue-500" },
  olist: { color: "text-indigo-600 dark:text-indigo-400", border: "border-indigo-500/20", bg: "bg-indigo-500/10", dot: "bg-indigo-500" },
  madeira_madeira: { color: "text-emerald-600 dark:text-emerald-400", border: "border-emerald-500/20", bg: "bg-emerald-500/10", dot: "bg-emerald-500" },
};

export default function MarketplacePage() {
  const [innerTab, setInnerTab] = useState<"consolidation" | "summary">("consolidation");
  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");
  
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const selectedMonth = (selectedDate.getMonth() + 1).toString();
  const selectedYear = selectedDate.getFullYear();

  const [lastResult, setLastResult] = useState<MarketplaceUploadResponse | null>(null);
  const [searchTableQuery, setSearchTableQuery] = useState("");

  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { mutate: upload, isPending: isUploading } = useUploadMarketplace();
  const { mutate: confirmConsolidation, isPending: isConfirming } = useConfirmConsolidation();

  const { data: previewData } = useConsolidationPreview(lastResult?.upload_id ?? 0, !!lastResult?.upload_id);
  
  const gapReportParams = { 
    marketplace: lastResult?.marketplace || "shopee", 
    startDate: `${selectedYear}-${selectedMonth.padStart(2, '0')}-01`, 
    endDate: `${selectedYear}-${selectedMonth.padStart(2, '0')}-28` 
  };
  const { data: gapData } = useMarketplaceGapReport(gapReportParams, innerTab === "consolidation" && pillTab === "gap");
  const { data: summaryData } = useMarketplaceSummary({ mes: selectedMonth, ano: selectedYear });

  // Top Global KPI Totals for the selected month
  const globalSummaryStats = useMemo(() => {
    if (!summaryData || summaryData.length === 0) {
      return { totalFaturamento: 0, totalFrete: 0, totalComissoes: 0, totalLucro: 0, margemMedia: 0 };
    }
    const totalFaturamento = summaryData.reduce((acc, m) => acc + (m.total_faturamento || 0), 0);
    const totalFrete = summaryData.reduce((acc, m) => acc + (m.total_frete || 0), 0);
    const totalComissoes = summaryData.reduce((acc, m) => acc + (m.total_comissoes || 0), 0);
    const totalLucro = summaryData.reduce((acc, m) => acc + (m.total_lucro_liquido || 0), 0);
    const margemMedia = totalFaturamento > 0 ? (totalLucro / totalFaturamento) * 100 : 0;

    return { totalFaturamento, totalFrete, totalComissoes, totalLucro, margemMedia };
  }, [summaryData]);

  const productStats = useMemo(() => {
    if (!lastResult?.records) return [];
    
    const groups: Record<string, { faturamento: number, frete: number, comissoes: number, name: string }> = {};
    for (const r of lastResult.records) {
      const key = r.sku || r.product_name || "Desconhecido";
      if (!groups[key]) {
        groups[key] = { faturamento: 0, frete: 0, comissoes: 0, name: r.product_name || r.sku || "Desconhecido" };
      }
      groups[key].faturamento += Number(r.faturamento) || 0;
      groups[key].frete += Number(r.frete) || 0;
      groups[key].comissoes += Number(r.comissoes) || 0;
    }
    
    return Object.entries(groups).map(([sku, data]) => ({
      sku,
      name: data.name,
      pctComissao: data.faturamento > 0 ? (data.comissoes / data.faturamento) * 100 : 0,
      pctFrete: data.faturamento > 0 ? (data.frete / data.faturamento) * 100 : 0,
      faturamento: data.faturamento
    })).sort((a, b) => b.faturamento - a.faturamento);
  }, [lastResult]);

  const handleFile = useCallback((file: File) => {
    upload({ marketplace: "auto" as MarketplaceKey, file }, {
      onSuccess: (result) => setLastResult(result)
    });
  }, [upload]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleConsolidate = () => {
    if (!lastResult?.upload_id) return;
    confirmConsolidation({ upload_id: lastResult.upload_id, accepted_match_ids: [], cancel_sale_ids: [] });
  };

  // Filtered records for the active upload tab
  const filteredUploadRecords = useMemo(() => {
    if (!lastResult?.records) return [];
    if (!searchTableQuery.trim()) return lastResult.records;
    const q = searchTableQuery.toLowerCase();
    return lastResult.records.filter(r => 
      (r.product_name || "").toLowerCase().includes(q) || 
      (r.sku || "").toLowerCase().includes(q) ||
      (r.order_id || "").toLowerCase().includes(q)
    );
  }, [lastResult, searchTableQuery]);

  const divergenceRecords = useMemo(() => {
    return previewData?.matched?.filter(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05)) || [];
  }, [previewData]);

  const gapUnmatchedRecords = previewData?.unmatched_records || [];
  const gapUnmatchedSales = previewData?.unmatched_sales || [];
  const totalGaps = gapUnmatchedRecords.length + gapUnmatchedSales.length;

  return (
    <div className="min-h-screen bg-white text-foreground p-4 sm:p-6 lg:p-8 space-y-6">
      
      {/* ── 1. Top Header Executivo & Submodule Navigation ── */}
      <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                Marketplaces & Repasses
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 flex items-center gap-1.5 shadow-2xs">
                <Store className="w-3 h-3 text-amber-600" />
                CONCILIAÇÃO MULTICANAL
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Consolidação de extratos de vendas, auditoria de comissões, conciliação de fretes e divergências de ERP.
            </p>
          </div>

          {/* Top Controls: Period selector */}
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <div className="flex items-center bg-background border border-border rounded-lg p-0.5 shadow-2xs">
              <SmartMonthPicker
                value={selectedDate}
                onChange={(d) => setSelectedDate(d)}
              />
            </div>
          </div>
        </div>

        {/* Submodule Navigation Links (ERP Bar) */}
        <div className="flex items-center gap-1.5 mt-5 pt-4 border-t border-border overflow-x-auto pb-1 text-xs">
          <Link 
            href="/financeiro" 
            className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Landmark className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Visão Geral & Bancos</span>
          </Link>

          <Link 
            href="/financeiro/lancamentos" 
            className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <ReceiptText className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Lançamentos & Contas</span>
          </Link>

          <Link 
            href="/financeiro/dre" 
            className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-muted-foreground" />
            <span>DRE Gerencial</span>
          </Link>

          <Link 
            href="/financeiro/marketplaces" 
            className="px-3 py-1.5 font-semibold rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 flex items-center gap-1.5 shrink-0 shadow-2xs"
          >
            <Store className="w-3.5 h-3.5" />
            <span>Marketplaces & Repasses</span>
          </Link>

          <Link 
            href="/financeiro/categories" 
            className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
            <span>Plano de Contas</span>
          </Link>
        </div>
      </div>

      {/* ── 2. Top Segmented Tabs: Auditoria vs Resumo ── */}
      <div className="flex items-center gap-1.5 bg-muted/50 p-1 rounded-xl border border-border w-fit shadow-2xs">
        <button
          type="button"
          onClick={() => setInnerTab("consolidation")}
          className={cn(
            "flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer",
            innerTab === "consolidation"
              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Auditoria & Consolidação de Extratos</span>
        </button>

        <button
          type="button"
          onClick={() => setInnerTab("summary")}
          className={cn(
            "flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer",
            innerTab === "summary"
              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Resumo Gerencial & Lucratividade</span>
        </button>
      </div>

      {/* ── 3. Tab: Resumo Gerencial ── */}
      {innerTab === "summary" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* 4 KPI Global Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Faturamento Consolidado */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Faturamento Consolidado
                </span>
                <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-border flex items-center justify-center">
                  <DollarSign className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-xl font-bold font-display text-foreground tabular-nums">
                {fmt(globalSummaryStats.totalFaturamento)}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Soma bruta de vendas multicanal
              </p>
            </div>

            {/* Total Fretes */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Frete Retido
                </span>
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center">
                  <Truck className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-xl font-bold font-display text-amber-600 dark:text-amber-400 tabular-nums">
                {fmt(globalSummaryStats.totalFrete)}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {globalSummaryStats.totalFaturamento > 0 ? ((globalSummaryStats.totalFrete / globalSummaryStats.totalFaturamento) * 100).toFixed(1) : 0}% do faturamento bruto
              </p>
            </div>

            {/* Total Comissões */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Comissões & Taxas
                </span>
                <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center">
                  <Percent className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-xl font-bold font-display text-rose-600 dark:text-rose-400 tabular-nums">
                -{fmt(globalSummaryStats.totalComissoes)}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {globalSummaryStats.totalFaturamento > 0 ? ((globalSummaryStats.totalComissoes / globalSummaryStats.totalFaturamento) * 100).toFixed(1) : 0}% de taxa média
              </p>
            </div>

            {/* Lucro Líquido Repassado */}
            <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Lucro Líquido Repassado
                </span>
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                {fmt(globalSummaryStats.totalLucro)}
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                Margem média: {globalSummaryStats.margemMedia.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Grid de Cards por Canal / Marketplace */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-foreground font-display flex items-center gap-2">
              <Store className="w-4 h-4 text-primary" />
              <span>Desempenho Individual por Canal ({format(selectedDate, "MMMM 'de' yyyy", { locale: ptBR })})</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {summaryData && summaryData.map((mk) => {
                const style = MARKETPLACE_STYLES[mk.marketplace] || { 
                  color: "text-foreground", 
                  border: "border-border", 
                  bg: "bg-muted/40", 
                  dot: "bg-zinc-500" 
                };
                const margin = mk.total_faturamento > 0 ? (mk.total_lucro_liquido / mk.total_faturamento) * 100 : 0;

                return (
                  <div 
                    key={mk.marketplace} 
                    className="bg-card border border-border rounded-xl p-5 shadow-2xs hover:border-border/80 transition-all space-y-4"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex items-center gap-2.5">
                        <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shadow-2xs border", style.bg, style.border, style.color)}>
                          <Store className="w-4 h-4" />
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground font-display">
                            {MARKETPLACE_LABELS[mk.marketplace as MarketplaceKey] || mk.marketplace}
                          </h4>
                          <span className="text-[10px] text-muted-foreground">
                            {mk.total_records || 0} pedidos consolidados
                          </span>
                        </div>
                      </div>

                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border",
                        margin >= 15 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" : "bg-muted text-muted-foreground border-border"
                      )}>
                        {margin.toFixed(1)}% margem
                      </span>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-border/70 text-xs">
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Faturamento Bruto</span>
                        <span className="font-mono font-semibold text-foreground tabular-nums">{fmt(mk.total_faturamento)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Fretes Retidos</span>
                        <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">{fmt(mk.total_frete)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Comissões & Taxas</span>
                        <span className="font-mono text-rose-600 dark:text-rose-400 tabular-nums">-{fmt(mk.total_comissoes)}</span>
                      </div>
                      <div className="pt-2 border-t border-border flex justify-between items-center font-bold">
                        <span className="text-foreground">Lucro Líquido</span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums text-sm">{fmt(mk.total_lucro_liquido)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {(!summaryData || summaryData.length === 0) && (
                <div className="col-span-full border border-border bg-card rounded-xl p-12 text-center text-muted-foreground shadow-2xs">
                  <Store className="w-8 h-8 mx-auto text-muted-foreground/50 mb-2" />
                  <p className="text-xs font-semibold">Nenhum dado consolidado encontrado para o período de {format(selectedDate, "MMMM 'de' yyyy", { locale: ptBR })}.</p>
                  <p className="text-[11px] text-muted-foreground mt-1">Faça o upload do extrato na aba "Auditoria & Consolidação".</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── 4. Tab: Auditoria & Consolidação ── */}
      {innerTab === "consolidation" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* Upload Dropzone & Extrato Processado Hero */}
          <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden flex flex-col md:flex-row">
            
            {/* Upload Drag & Drop Area */}
            <div 
              onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => !isUploading && inputRef.current?.click()}
              className={cn(
                "md:w-1/3 p-8 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-border border-dashed transition-all cursor-pointer",
                isDragOver ? "bg-muted/70" : "bg-muted/20 hover:bg-muted/40",
                isUploading && "opacity-50 cursor-not-allowed"
              )}
            >
              <input 
                ref={inputRef} 
                type="file" 
                accept=".xlsx,.xls,.csv" 
                className="hidden" 
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} 
              />
              
              <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white border border-border flex items-center justify-center mb-3 shadow-2xs">
                {isUploading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                ) : (
                  <UploadCloud className="w-6 h-6" />
                )}
              </div>
              
              <p className="font-bold text-xs text-foreground text-center">
                {isUploading ? "Processando Extrato..." : (isDragOver ? "Solte o arquivo da planilha" : "Importar Extrato de Vendas")}
              </p>
              <p className="text-muted-foreground text-[11px] text-center mt-1">
                Arraste o arquivo Excel (.xlsx) ou CSV do marketplace
              </p>
            </div>

            {/* Resultado do Upload Processado */}
            <div className="md:w-2/3 flex flex-col justify-between bg-card">
              <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-muted/20">
                <div className="flex items-center gap-2">
                  <div className={cn(
                    "w-2 h-2 rounded-full",
                    lastResult ? "bg-emerald-500 animate-pulse" : "bg-zinc-300 dark:bg-zinc-700"
                  )} />
                  <h3 className="font-bold text-xs text-foreground font-display">
                    {lastResult ? `Extrato Validado: ${lastResult.marketplace_label || lastResult.marketplace}` : "Aguardando Envio de Extrato..."}
                  </h3>
                </div>
                {lastResult && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-zinc-100 dark:bg-zinc-800 text-foreground border border-border">
                    {lastResult.total_records} registros
                  </span>
                )}
              </div>

              <div className="p-6 grid grid-cols-2 lg:grid-cols-4 gap-4 items-center">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Faturamento</p>
                  <p className="text-base font-bold font-display text-foreground tabular-nums">{fmt(lastResult?.total_faturamento ?? 0)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Frete</p>
                  <p className="text-base font-bold font-display text-amber-600 dark:text-amber-400 tabular-nums">{fmt(lastResult?.total_frete ?? 0)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Comissões</p>
                  <p className="text-base font-bold font-display text-rose-600 dark:text-rose-400 tabular-nums">-{fmt(lastResult?.total_comissoes ?? 0)}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Lucro Líquido</p>
                  <p className="text-base font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">{fmt(lastResult?.total_lucro_liquido ?? 0)}</p>
                </div>
              </div>

              {lastResult && (
                <div className="px-6 py-3 border-t border-border bg-muted/10 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground text-[11px] truncate max-w-xs" title={lastResult.original_filename}>
                    Arquivo: {lastResult.original_filename}
                  </span>
                  <Button
                    size="sm"
                    disabled={isConfirming}
                    onClick={handleConsolidate}
                    className="h-7 px-3 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                  >
                    {isConfirming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                    <span>Confirmar Consolidação</span>
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Dados do Extrato & Painel Lateral de Saúde */}
          {lastResult && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Left Column (8 cols): Data Viewer with Sub-tabs */}
              <div className="lg:col-span-8 bg-card border border-border rounded-xl overflow-hidden shadow-2xs flex flex-col">
                
                {/* Sub-tabs Toolbar */}
                <div className="p-3 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 bg-background p-1 rounded-lg border border-border shadow-2xs">
                    <button 
                      onClick={() => setPillTab("upload")}
                      className={cn(
                        "px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer",
                        pillTab === "upload"
                          ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Auditoria da Planilha</span>
                    </button>

                    <button 
                      onClick={() => setPillTab("divergence")}
                      className={cn(
                        "px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer",
                        pillTab === "divergence"
                          ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Divergências de ERP ({divergenceRecords.length})</span>
                    </button>

                    <button 
                      onClick={() => setPillTab("gap")}
                      className={cn(
                        "px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer",
                        pillTab === "gap"
                          ? "bg-rose-600 text-white shadow-2xs"
                          : "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      )}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Lacunas ({totalGaps})</span>
                    </button>
                  </div>

                  {pillTab === "upload" && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-muted-foreground" />
                      <Input
                        placeholder="Filtrar produtos..."
                        value={searchTableQuery}
                        onChange={(e) => setSearchTableQuery(e.target.value)}
                        className="h-7 w-48 pl-7 pr-7 text-xs bg-background border-border shadow-2xs"
                      />
                      {searchTableQuery && (
                        <button onClick={() => setSearchTableQuery("")} className="absolute right-2 top-1.5 text-muted-foreground hover:text-foreground">
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Tables Content */}
                <div className="overflow-x-auto max-h-[520px]">
                  
                  {/* 1. Upload Items Table */}
                  {pillTab === "upload" && (
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border sticky top-0 bg-card z-10">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Produto / SKU</th>
                          <th className="px-4 py-3 font-semibold">Faturamento</th>
                          <th className="px-4 py-3 font-semibold text-right">Frete Retido</th>
                          <th className="px-4 py-3 font-semibold text-right">Comissões</th>
                          <th className="px-4 py-3 font-semibold text-right">Lucro Líquido</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredUploadRecords.map((row, idx) => (
                          <tr key={idx} className="hover:bg-muted/30 transition-colors">
                            <td className="px-4 py-3 max-w-[260px] truncate" title={row.product_name ?? row.sku ?? "—"}>
                              <span className="font-semibold text-foreground block truncate">{row.product_name || "Sem Nome"}</span>
                              <span className="text-[10px] text-muted-foreground font-mono">{row.sku || row.order_id || "—"}</span>
                            </td>
                            <td className="px-4 py-3 font-mono font-medium text-foreground tabular-nums">{fmt(row.faturamento)}</td>
                            <td className="px-4 py-3 text-right font-mono text-amber-600 dark:text-amber-400 tabular-nums">{fmt(row.frete)}</td>
                            <td className="px-4 py-3 text-right font-mono text-rose-600 dark:text-rose-400 tabular-nums">-{fmt(row.comissoes)}</td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">{fmt(row.lucro_liquido)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {/* 2. Divergence Table */}
                  {pillTab === "divergence" && (
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border sticky top-0 bg-card z-10">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Tipo de Divergência</th>
                          <th className="px-4 py-3 font-semibold">Pedido ERP</th>
                          <th className="px-4 py-3 font-semibold text-right">Deltas de Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {divergenceRecords.map((row, idx) => (
                          <tr key={`div-${idx}`} className="hover:bg-muted/30 transition-colors">
                            <td className="px-4 py-3 align-top">
                              <div className="flex flex-col gap-1">
                                {Math.abs(row.freight_delta) > 0.05 && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 w-fit">
                                    Delta Frete
                                  </span>
                                )}
                                {row.items?.some(i => Math.abs(i.commission_delta) > 0.05) && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/20 w-fit">
                                    Delta Comissão
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 align-top">
                              <span className="font-mono font-bold text-foreground block">Pedido #{row.erp_order_id}</span>
                              <span className="text-[10px] text-muted-foreground truncate block max-w-xs">
                                {row.items?.map(i => i.product_name || i.sku).join(", ") || "Itens mapeados"}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right align-top font-mono">
                              {Math.abs(row.freight_delta) > 0.05 && (
                                <div className="text-amber-600 dark:text-amber-400 font-semibold text-xs">
                                  Frete: {fmt(row.freight_delta)}
                                </div>
                              )}
                              {row.items?.filter(i => Math.abs(i.commission_delta) > 0.05).map((item, iIdx) => (
                                <div key={iIdx} className="text-rose-600 dark:text-rose-400 font-semibold text-xs">
                                  Comissão: {fmt(item.commission_delta)}
                                </div>
                              ))}
                            </td>
                          </tr>
                        ))}
                        {divergenceRecords.length === 0 && (
                          <tr>
                            <td colSpan={3} className="px-4 py-12 text-center text-muted-foreground">
                              Nenhuma divergência de frete ou comissão encontrada nos pedidos mapeados.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}

                  {/* 3. Gap Table */}
                  {pillTab === "gap" && (
                    <table className="w-full text-left text-xs whitespace-nowrap">
                      <thead className="bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold uppercase tracking-wider text-[10px] border-b border-rose-500/20 sticky top-0 bg-card z-10">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Tipo de Lacuna</th>
                          <th className="px-4 py-3 font-semibold">Identificador / Produto</th>
                          <th className="px-4 py-3 font-semibold text-right">Valor R$</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {gapUnmatchedRecords.map((row, idx) => (
                          <tr key={`unm-${idx}`} className="hover:bg-rose-500/5 transition-colors">
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                                Faltou no ERP
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-mono font-bold text-foreground block">Order: {row.order_id}</span>
                              <span className="text-[10px] text-muted-foreground truncate block max-w-xs">{row.product_name || row.sku || "—"}</span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                              {fmt(row.faturamento)}
                            </td>
                          </tr>
                        ))}
                        {gapUnmatchedSales.map((row, idx) => (
                          <tr key={`gap-${idx}`} className="hover:bg-amber-500/5 transition-colors">
                            <td className="px-4 py-3">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                Fantasma ERP
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="font-mono font-bold text-foreground block">ERP Order: #{row.erp_order_id}</span>
                              <span className="text-[10px] text-muted-foreground block">Emissão: {new Date(row.issue_date).toLocaleDateString("pt-BR")}</span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                              {fmt(row.total_value)}
                            </td>
                          </tr>
                        ))}
                        {totalGaps === 0 && (
                          <tr>
                            <td colSpan={3} className="px-4 py-12 text-center text-muted-foreground">
                              Sem lacunas identificadas entre a planilha e o ERP.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  )}

                </div>
              </div>

              {/* Right Column (4 cols): Health Panel */}
              <div className="lg:col-span-4 space-y-4">
                <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-border">
                    <h3 className="font-bold text-xs uppercase tracking-wider text-foreground flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Saúde da Conciliação</span>
                    </h3>
                  </div>

                  {/* Progress match score */}
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs mb-1.5 font-medium">
                        <span className="text-muted-foreground">Match de Pedidos</span>
                        <span className="font-mono text-foreground font-bold">
                          {previewData ? Math.round(((previewData.matched?.length || 0) / Math.max(1, (previewData.matched?.length || 0) + (previewData.unmatched_records?.length || 0))) * 100) : 0}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-emerald-500 rounded-full transition-all" 
                          style={{ width: `${previewData ? Math.round(((previewData.matched?.length || 0) / Math.max(1, (previewData.matched?.length || 0) + (previewData.unmatched_records?.length || 0))) * 100) : 0}%` }} 
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5 font-medium">
                        <span className="text-muted-foreground">Taxa de Divergências</span>
                        <span className="font-mono text-rose-600 dark:text-rose-400 font-bold">
                          {previewData ? Math.round(( (previewData.matched?.filter(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05))?.length || 0) / Math.max(1, previewData.matched?.length || 1) ) * 100) : 0}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-rose-500 rounded-full transition-all" 
                          style={{ width: `${previewData ? Math.round(( (previewData.matched?.filter(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05))?.length || 0) / Math.max(1, previewData.matched?.length || 1) ) * 100) : 0}%` }} 
                        />
                      </div>
                    </div>
                  </div>

                  {/* Real rates summary */}
                  {lastResult && lastResult.total_faturamento > 0 && (
                    <div className="p-3 rounded-lg bg-muted/30 border border-border space-y-2 text-xs">
                      <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground block">
                        Taxas Praticadas na Planilha
                      </span>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Comissão Real:</span>
                        <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                          {((lastResult.total_comissoes / lastResult.total_faturamento) * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Frete Real:</span>
                        <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                          {((lastResult.total_frete / lastResult.total_faturamento) * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Top Products by fee burden */}
                  {productStats.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-bold text-[10px] uppercase tracking-wider text-muted-foreground block">
                        Top Produtos por Taxa
                      </span>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {productStats.slice(0, 5).map((p, idx) => (
                          <div key={idx} className="p-2 bg-muted/20 border border-border rounded-lg text-xs space-y-1">
                            <span className="font-semibold text-foreground truncate block" title={p.name}>{p.name}</span>
                            <div className="flex justify-between items-center text-[10px] text-muted-foreground font-mono">
                              <span>Comissão: <strong className="text-rose-600 dark:text-rose-400">{p.pctComissao.toFixed(1)}%</strong></span>
                              <span>Frete: <strong className="text-amber-600 dark:text-amber-400">{p.pctFrete.toFixed(1)}%</strong></span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}

        </div>
      )}

    </div>
  );
}
