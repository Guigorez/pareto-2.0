"use client";
import React, { useState, useRef, useCallback, useMemo } from "react";
import { UploadCloud, CheckCircle2, AlertTriangle, FileSpreadsheet, Loader2 } from "lucide-react";
import {
  useUploadMarketplace,
  useMarketplaceSummary,
  useConsolidationPreview,
  useMarketplaceGapReport,
  useConfirmConsolidation,
} from "@/hooks/use-marketplace";
import type { MarketplaceKey, MarketplaceUploadResponse, MarketplaceSalesRecord } from "@/types/marketplace";
import { MARKETPLACE_LABELS } from "@/types/marketplace";

const MARKETPLACES: MarketplaceKey[] = ["shopee", "amazon", "mercado_livre", "magalu", "olist", "madeira_madeira"];
const MONTHS = [
  { id: "1", label: "Janeiro" }, { id: "2", label: "Fevereiro" }, { id: "3", label: "Março" },
  { id: "4", label: "Abril" }, { id: "5", label: "Maio" }, { id: "6", label: "Junho" },
  { id: "7", label: "Julho" }, { id: "8", label: "Agosto" }, { id: "9", label: "Setembro" },
  { id: "10", label: "Outubro" }, { id: "11", label: "Novembro" }, { id: "12", label: "Dezembro" }
];

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

export default function MarketplacePage() {
  const [innerTab, setInnerTab] = useState<"consolidation" | "summary">("consolidation");
  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");
  
  const [selectedMonth, setSelectedMonth] = useState<string>("6");
  const [selectedYear, setSelectedYear] = useState<number>(2024);
  const [lastResult, setLastResult] = useState<MarketplaceUploadResponse | null>(null);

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

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-slate-200/50 dark:bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Título */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-[#ededed]">Marketplace</h1>
        <p className="text-slate-500 dark:text-white/50 mt-1">Gestão e Consolidação de Repasses</p>
      </div>

      {/* Abas Clássicas da V1 */}
      <div className="flex gap-6 border-b border-slate-200 dark:border-white/[0.08]">
        {[
          { id: "consolidation", label: "Auditoria & Consolidação" },
          { id: "summary", label: "Resumo Gerencial" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setInnerTab(tab.id as any)}
            className={`pb-3 text-sm font-medium transition-colors border-b-2 ${
              innerTab === tab.id
                ? "border-slate-900 text-slate-900 dark:border-white dark:text-[#ededed]"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-white/50 dark:hover:text-white/80"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Conteúdo das Abas */}
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        
        {innerTab === "summary" && (
          <div className="flex flex-col gap-6">
            {/* Toolbar de Filtros (Discreta) */}
            <div className="flex items-center justify-between mb-2">
               <h3 className="text-slate-900 dark:text-[#ededed] font-medium text-sm">Visão Geral de Lucratividade</h3>
               
               <div className="flex items-center gap-2 bg-white dark:bg-[#000] border border-slate-200 dark:border-white/[0.04] rounded-lg p-0.5 shadow-sm dark:shadow-none">
                  <select 
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-transparent text-slate-600 dark:text-white/50 hover:text-slate-900 dark:hover:text-[#ededed] text-xs font-medium rounded-md px-3 py-1.5 focus:outline-none cursor-pointer transition-colors appearance-none"
                  >
                     {MONTHS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  <div className="w-px h-3 bg-slate-200 dark:bg-white/10" />
                  <select 
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="bg-transparent text-slate-600 dark:text-white/50 hover:text-slate-900 dark:hover:text-[#ededed] text-xs font-medium rounded-md px-3 py-1.5 focus:outline-none cursor-pointer transition-colors appearance-none"
                  >
                     <option value={2023}>2023</option>
                     <option value={2024}>2024</option>
                  </select>
               </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
               {summaryData && summaryData.map((mk, index) => (
                 <div key={mk.marketplace} className="border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] p-6 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors shadow-sm dark:shadow-none relative overflow-hidden">
                    <div className="flex justify-between items-start mb-6">
                       <h3 className="text-slate-900 dark:text-[#ededed] font-medium">{MARKETPLACE_LABELS[mk.marketplace as keyof typeof MARKETPLACE_LABELS] || mk.marketplace}</h3>
                       
                       {/* Sparkline Visual (Placeholder dinâmico) */}
                       <div className="flex gap-[3px] group" title="Histórico de Uploads 2024">
                          {[
                             { m: 'Jan', status: 'ok' },
                             { m: 'Fev', status: 'ok' },
                             { m: 'Mar', status: 'ok' },
                             { m: 'Abr', status: 'ok' },
                             { m: 'Mai', status: 'ok' },
                             { m: 'Jun', status: 'ok' },
                             { m: 'Jul', status: 'future' },
                             { m: 'Ago', status: 'future' },
                             { m: 'Set', status: 'future' },
                             { m: 'Out', status: 'future' },
                             { m: 'Nov', status: 'future' },
                             { m: 'Dez', status: 'future' },
                          ].map((month, i) => (
                             <div 
                                key={i} 
                                className={`w-1.5 h-3 rounded-sm transition-all ${
                                   month.status === 'ok' ? 'bg-emerald-400/60 dark:bg-[#4ade80]/40 group-hover:bg-emerald-400 dark:group-hover:bg-[#4ade80]/60' : 
                                   month.status === 'missing' ? 'bg-red-500 shadow-[0_0_5px_rgba(239,68,68,0.5)]' : 
                                   'bg-slate-200 dark:bg-white/5'
                                }`}
                             />
                          ))}
                       </div>
                    </div>
                    <div className="space-y-3">
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-slate-500 dark:text-white/40">Faturamento</span>
                         <span className="tabular-nums text-slate-900 dark:text-[#ededed] font-mono">{fmt(mk.total_faturamento)}</span>
                       </div>
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-slate-500 dark:text-white/40">Frete</span>
                         <span className="tabular-nums text-slate-600 dark:text-white/60 font-mono">{fmt(mk.total_frete)}</span>
                       </div>
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-slate-500 dark:text-white/40">Comissões</span>
                         <span className="tabular-nums text-red-600 dark:text-red-400 font-mono">-{fmt(mk.total_comissoes)}</span>
                       </div>
                       <div className="pt-3 border-t border-slate-100 dark:border-white/5 flex justify-between items-center font-medium">
                         <span className="text-slate-900 dark:text-[#ededed]">Lucro</span>
                         <span className="tabular-nums text-emerald-600 dark:text-[#4ade80] font-mono">{fmt(mk.total_lucro_liquido)}</span>
                       </div>
                    </div>
                 </div>
               ))}
               {!summaryData?.length && (
                 <p className="text-slate-500 dark:text-white/40 col-span-full">Nenhum dado consolidado encontrado para este período.</p>
               )}
            </div>
          </div>
        )}

        {innerTab === "consolidation" && (
          <div className="flex flex-col gap-6">
            
            {/* Upload & Resultado Combinados */}
            <div className="border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] shadow-sm dark:shadow-xl flex flex-col md:flex-row overflow-hidden">
               
               {/* Upload Area (Lateral) */}
               <div 
                  onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => !isUploading && inputRef.current?.click()}
                  className={`md:w-1/3 p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/10 transition-colors border-dashed ${
                    isDragOver ? "bg-slate-100 dark:bg-white/[0.05]" : "bg-slate-50 dark:bg-[#050505] hover:bg-slate-100 dark:hover:bg-white/[0.02]"
                  } ${isUploading ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                >
                  <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
                  
                  {isUploading ? (
                     <Loader2 className="w-6 h-6 animate-spin text-slate-400 dark:text-white/40 mb-3" />
                  ) : (
                     <UploadCloud className="w-6 h-6 text-slate-400 dark:text-white/40 mb-3" />
                  )}
                  <p className="text-slate-900 dark:text-[#ededed] font-medium text-sm text-center">
                    {isUploading ? "Enviando..." : (isDragOver ? "Solte o arquivo" : "Arraste a planilha aqui")}
                  </p>
                  <p className="text-slate-500 dark:text-white/40 text-xs mt-1">Excel ou CSV</p>
               </div>

               {/* Resultado do Upload */}
               <div className="md:w-2/3 flex flex-col">
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex justify-between items-center bg-white dark:bg-[#050505]">
                     <h3 className="text-slate-900 dark:text-[#ededed] font-medium flex items-center gap-2 text-sm">
                        <CheckCircle2 className={`w-4 h-4 ${lastResult ? 'text-emerald-500 dark:text-[#4ade80]' : 'text-slate-300 dark:text-white/20'}`} />
                        {lastResult ? "Upload Validado com Sucesso" : "Aguardando Upload..."}
                     </h3>
                     {lastResult && <span className="text-slate-500 dark:text-white/40 text-xs">{lastResult.total_records} registros</span>}
                  </div>
                  <div className="p-6 grid grid-cols-2 lg:grid-cols-4 gap-4 flex-1 items-center bg-white dark:bg-transparent">
                     <div>
                        <p className="text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider mb-1">Faturamento</p>
                        <p className="text-lg tabular-nums text-slate-900 dark:text-[#ededed]">{fmt(lastResult?.total_faturamento ?? 0)}</p>
                     </div>
                     <div>
                        <p className="text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider mb-1">Frete</p>
                        <p className="text-lg tabular-nums text-slate-600 dark:text-white/80">{fmt(lastResult?.total_frete ?? 0)}</p>
                     </div>
                     <div>
                        <p className="text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider mb-1">Comissões</p>
                        <p className="text-lg tabular-nums text-red-600 dark:text-red-400">-{fmt(lastResult?.total_comissoes ?? 0)}</p>
                     </div>
                     <div>
                        <p className="text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider mb-1">Lucro</p>
                        <p className="text-lg tabular-nums text-emerald-600 dark:text-[#4ade80]">{fmt(lastResult?.total_lucro_liquido ?? 0)}</p>
                     </div>
                  </div>
               </div>
            </div>

            {/* Layout 75/25 (Data Viewer vs Health Panel) */}
            {lastResult && (
            <div className="flex flex-col md:flex-row gap-6">
            
            {/* Esquerda: 75% - Data Viewer com Pill Tabs */}
            <div className="flex-1 border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] overflow-hidden shadow-sm dark:shadow-xl flex flex-col">
               {/* Pill Tabs Toolbar */}
               <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505] flex items-center justify-between shrink-0">
                  <div className="flex bg-white dark:bg-[#000] p-1 rounded-lg border border-slate-200 dark:border-white/[0.08] shadow-sm dark:shadow-none">
                     <button 
                        onClick={() => setPillTab("upload")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "upload" ? "bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-none" : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"}`}
                     >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Auditoria de Planilha
                     </button>
                     <button 
                        onClick={() => setPillTab("divergence")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "divergence" ? "bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-none" : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"}`}
                     >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Divergências de ERP
                     </button>
                     <button 
                        onClick={() => setPillTab("gap")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "gap" ? "bg-red-50 dark:bg-red-500/20 text-red-600 dark:text-red-400 shadow-sm dark:shadow-none" : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"}`}
                     >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Lacunas Identificadas
                     </button>
                  </div>
                  <button 
                     disabled={isConfirming}
                     onClick={handleConsolidate}
                     className="bg-slate-900 dark:bg-white text-white dark:text-black font-semibold px-4 py-2 rounded-lg hover:bg-slate-800 dark:hover:bg-white/90 transition-colors text-xs shadow-sm dark:shadow-none disabled:opacity-50 flex items-center gap-2"
                  >
                     {isConfirming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Confirmar Consolidação"}
                  </button>
               </div>

               {/* Tabelas Dynamicas */}
               <div className="p-6 overflow-auto max-h-[500px]">
                  {pillTab === "upload" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 dark:bg-[#050505] text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider border-b border-slate-100 dark:border-transparent">
                           <tr>
                              <th className="px-4 py-2 font-medium dark:font-normal rounded-l-md w-1/3">Produto</th>
                              <th className="px-4 py-2 font-medium dark:font-normal">Faturamento</th>
                              <th className="px-4 py-2 font-medium dark:font-normal text-right">Frete</th>
                              <th className="px-4 py-2 font-medium dark:font-normal text-right">Comissões</th>
                              <th className="px-4 py-2 font-medium dark:font-normal text-right rounded-r-md">Lucro</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                           {lastResult.records.map((row, idx) => (
                              <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                 <td className="px-4 py-3 text-slate-600 dark:text-white/50 text-[11px] max-w-[200px] truncate" title={row.product_name ?? row.sku ?? "—"}>
                                     {row.product_name ?? row.sku ?? "—"}
                                 </td>
                                 <td className="px-4 py-3 tabular-nums text-slate-900 dark:text-[#ededed] text-xs">{fmt(row.faturamento)}</td>
                                 <td className="px-4 py-3 text-right tabular-nums text-amber-600 dark:text-amber-400 text-xs">{fmt(row.frete)}</td>
                                 <td className="px-4 py-3 text-right tabular-nums text-red-600 dark:text-red-400 text-xs">{fmt(row.comissoes)}</td>
                                 <td className="px-4 py-3 text-right tabular-nums text-emerald-600 dark:text-[#4ade80] font-medium text-xs">{fmt(row.lucro_liquido)}</td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}

                  {pillTab === "divergence" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 dark:bg-[#050505] text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider border-b border-slate-100 dark:border-transparent">
                           <tr>
                              <th className="px-4 py-2 font-medium dark:font-normal rounded-l-md">Status</th>
                              <th className="px-4 py-2 font-medium dark:font-normal">Pedido ERP</th>
                              <th className="px-4 py-2 font-medium dark:font-normal text-right rounded-r-md">Valores Divergentes</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                           {previewData?.matched?.filter(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05)).map((row, idx) => (
                              <tr key={`div-${idx}`} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                 <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                    <div className="flex flex-col gap-1.5 mt-1">
                                        {Math.abs(row.freight_delta) > 0.05 && (
                                            <span className="text-amber-600 dark:text-amber-400 text-[9px] uppercase tracking-wider font-semibold bg-amber-50 dark:bg-amber-500/10 px-1.5 py-0.5 rounded w-fit">Frete</span>
                                        )}
                                        {row.items?.some(i => Math.abs(i.commission_delta) > 0.05) && (
                                            <span className="text-orange-600 dark:text-orange-400 text-[9px] uppercase tracking-wider font-semibold bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded w-fit">Comissão</span>
                                        )}
                                    </div>
                                 </td>
                                 <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-mono text-xs align-top">
                                     <div className="font-semibold text-slate-800 dark:text-white/90">{row.erp_order_id}</div>
                                     <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5 max-w-[200px] truncate" title={row.items?.map(i => i.product_name || i.sku).join(", ")}>
                                         {row.items?.map(i => i.product_name || i.sku).join(", ") || "Produto Desconhecido"}
                                     </div>
                                 </td>
                                 <td className={`px-4 py-3 text-right tabular-nums font-medium align-top`}>
                                     <div className="flex flex-col items-end gap-1.5 text-[11px] mt-0.5">
                                         {Math.abs(row.freight_delta) > 0.05 && (
                                             <div className="text-amber-600 dark:text-amber-400 flex items-center justify-end gap-2">
                                                 <span className="text-slate-400 dark:text-white/30 font-normal">Frete:</span> {fmt(row.freight_delta)}
                                             </div>
                                         )}
                                         {row.items?.filter(i => Math.abs(i.commission_delta) > 0.05).map((item, iIdx) => (
                                             <div key={iIdx} className="text-orange-600 dark:text-orange-400 flex items-center justify-end gap-2">
                                                 <span className="text-slate-400 dark:text-white/30 font-normal">Comissão:</span> {fmt(item.commission_delta)}
                                             </div>
                                         ))}
                                     </div>
                                 </td>
                              </tr>
                           ))}
                           {(!previewData?.matched?.some(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05))) && (
                             <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500 dark:text-white/40">Nenhuma divergência encontrada nos matches!</td></tr>
                           )}
                        </tbody>
                     </table>
                  )}

                  {pillTab === "gap" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-red-50 dark:bg-[#050505] text-red-600 dark:text-red-400/60 text-[10px] uppercase tracking-wider border-b border-red-100 dark:border-transparent">
                           <tr>
                              <th className="px-4 py-2 font-medium dark:font-normal rounded-l-md">Tipo de Lacuna</th>
                              <th className="px-4 py-2 font-medium dark:font-normal">Pedido / Produto</th>
                              <th className="px-4 py-2 font-medium dark:font-normal text-right rounded-r-md">Valor R$</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-red-100 dark:divide-red-500/10">
                           {previewData?.unmatched_records?.map((row, idx) => (
                              <tr key={`unm-${idx}`} className="hover:bg-red-50/50 dark:hover:bg-red-500/5">
                                 <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                    <span className="text-red-600 dark:text-red-400 text-[9px] uppercase tracking-wider font-semibold bg-red-50 dark:bg-red-500/10 px-1.5 py-0.5 rounded w-fit">
                                        Faltou no ERP
                                    </span>
                                 </td>
                                 <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-mono text-xs align-top">
                                     <div className="font-semibold text-slate-800 dark:text-white/90">{row.order_id}</div>
                                     <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5 max-w-[200px] truncate" title={(row.product_name || row.sku) as string | undefined}>
                                         {row.product_name || row.sku || "Produto Desconhecido"}
                                     </div>
                                 </td>
                                 <td className="px-4 py-3 text-right tabular-nums text-red-600 dark:text-red-400 font-medium align-top">
                                    {fmt(row.faturamento)}
                                 </td>
                              </tr>
                           ))}
                           {previewData?.unmatched_sales?.map((row, idx) => (
                              <tr key={`gap-${idx}`} className="hover:bg-red-50/50 dark:hover:bg-red-500/5">
                                 <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                    <span className="text-orange-600 dark:text-orange-400 text-[9px] uppercase tracking-wider font-semibold bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded w-fit">
                                        Fantasma ERP
                                    </span>
                                 </td>
                                 <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-mono text-xs align-top">
                                     <div className="font-semibold text-slate-800 dark:text-white/90">{row.erp_order_id}</div>
                                     <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5">Emissão: {new Date(row.issue_date).toLocaleDateString("pt-BR")}</div>
                                 </td>
                                 <td className="px-4 py-3 text-right tabular-nums text-orange-600 dark:text-orange-400 font-medium align-top">{fmt(row.total_value)}</td>
                              </tr>
                           ))}
                           {(!previewData?.unmatched_records?.length && !previewData?.unmatched_sales?.length) && (
                             <tr><td colSpan={3} className="px-4 py-6 text-center text-slate-500 dark:text-white/40">Sem lacunas identificadas.</td></tr>
                           )}
                        </tbody>
                     </table>
                  )}
               </div>
            </div>

            {/* Direita: 25% - Saúde da Integração (Panel) */}
            <div className="w-[320px] shrink-0 border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#050505] p-6 shadow-sm dark:shadow-xl flex flex-col">
               <h3 className="text-slate-900 dark:text-white/80 font-medium mb-6 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400" />
                  Saúde da Integração
               </h3>

               {/* Health Score Visual (Derived from Real Data) */}
               <div className="space-y-6 mb-8">
                  <div>
                     <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-slate-500 dark:text-white/50">Match de Pedidos</span>
                        <span className="text-slate-700 dark:text-white/80 font-mono font-medium dark:font-normal">
                           {previewData ? Math.round(((previewData.matched?.length || 0) / Math.max(1, (previewData.matched?.length || 0) + (previewData.unmatched_records?.length || 0))) * 100) : 0}%
                        </span>
                     </div>
                     <div className="h-1.5 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 dark:bg-[#4ade80]" style={{ width: `${previewData ? Math.round(((previewData.matched?.length || 0) / Math.max(1, (previewData.matched?.length || 0) + (previewData.unmatched_records?.length || 0))) * 100) : 0}%`}} />
                     </div>
                  </div>
                  <div>
                     <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-slate-500 dark:text-white/50">Divergências</span>
                        <span className="text-red-600 dark:text-red-400 font-mono font-medium dark:font-normal">
                           {previewData ? Math.round(( (previewData.matched?.filter(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05))?.length || 0) / Math.max(1, previewData.matched?.length || 1) ) * 100) : 0}%
                        </span>
                     </div>
                     <div className="h-1.5 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-red-500 dark:bg-red-400" style={{ width: `${previewData ? Math.round(( (previewData.matched?.filter(m => Math.abs(m.freight_delta) > 0.05 || m.items?.some(i => Math.abs(i.commission_delta) > 0.05))?.length || 0) / Math.max(1, previewData.matched?.length || 1) ) * 100) : 0}%`}} />
                     </div>
                  </div>
               </div>

               <div className="border-t border-slate-100 dark:border-white/[0.08] pt-6 flex-1 flex flex-col">
                  <p className="text-slate-900 dark:text-[#ededed] font-medium text-sm mb-2">Ação Recomendada</p>
                  <p className="text-xs text-slate-500 dark:text-white/50 mb-6">Você tem <span className="text-red-600 dark:text-red-400 font-medium">{(previewData?.unmatched_records?.length || 0) + (previewData?.unmatched_sales?.length || 0)} lacunas</span> pendentes neste período.</p>
                  
                  {lastResult && lastResult.total_faturamento > 0 && (
                      <div className="mb-6 space-y-3 bg-slate-50 dark:bg-white/[0.02] p-3 rounded-lg border border-slate-100 dark:border-white/[0.05]">
                         <p className="text-xs font-medium text-slate-700 dark:text-white/80 mb-1">Taxas Praticadas (Média)</p>
                         <div className="flex justify-between items-center text-[11px]">
                            <span className="text-slate-500 dark:text-white/50">Comissão (Planilha)</span>
                            <span className="font-mono text-orange-600 dark:text-orange-400 font-medium">
                               {((lastResult.total_comissoes / lastResult.total_faturamento) * 100).toFixed(1)}%
                            </span>
                         </div>
                         <div className="flex justify-between items-center text-[11px]">
                            <span className="text-slate-500 dark:text-white/50">Frete (Planilha)</span>
                            <span className="font-mono text-amber-600 dark:text-amber-400 font-medium">
                               {((lastResult.total_frete / lastResult.total_faturamento) * 100).toFixed(1)}%
                            </span>
                         </div>
                      </div>
                  )}

                  {lastResult?.segregation?.find(s => s.empresa_tag === "Novoon na AnimoShop") && (
                      <div className="mb-6 space-y-3 bg-purple-50 dark:bg-purple-900/10 p-3 rounded-lg border border-purple-100 dark:border-purple-500/20">
                         <div className="flex justify-between items-center mb-1">
                            <p className="text-xs font-medium text-purple-700 dark:text-purple-400">Novoon na AnimoShop</p>
                            <span className="text-[10px] font-mono text-purple-600 dark:text-purple-300 bg-purple-100 dark:bg-purple-500/20 px-1.5 py-0.5 rounded">
                               {lastResult.segregation.find(s => s.empresa_tag === "Novoon na AnimoShop")?.total_records || 0} itens
                            </span>
                         </div>
                         <div className="flex justify-between items-center text-[11px]">
                            <span className="text-purple-600/70 dark:text-purple-300/70">Faturamento</span>
                            <span className="font-mono text-purple-700 dark:text-purple-400 font-medium">
                               {fmt(lastResult.segregation.find(s => s.empresa_tag === "Novoon na AnimoShop")?.total_faturamento || 0)}
                            </span>
                         </div>
                         <div className="flex justify-between items-center text-[11px]">
                            <span className="text-purple-600/70 dark:text-purple-300/70">Frete</span>
                            <span className="font-mono text-purple-700 dark:text-purple-400 font-medium">
                               {fmt(lastResult.segregation.find(s => s.empresa_tag === "Novoon na AnimoShop")?.total_frete || 0)}
                            </span>
                         </div>
                         <div className="flex justify-between items-center text-[11px]">
                            <span className="text-purple-600/70 dark:text-purple-300/70">Comissões</span>
                            <span className="font-mono text-purple-700 dark:text-purple-400 font-medium">
                               -{fmt(lastResult.segregation.find(s => s.empresa_tag === "Novoon na AnimoShop")?.total_comissoes || 0)}
                            </span>
                         </div>
                         <div className="pt-2 mt-2 border-t border-purple-200/50 dark:border-purple-500/20 flex justify-between items-center text-[11px]">
                            <span className="text-purple-700 dark:text-purple-400 font-medium">Lucro</span>
                            <span className="font-mono text-emerald-600 dark:text-[#4ade80] font-medium">
                               {fmt(lastResult.segregation.find(s => s.empresa_tag === "Novoon na AnimoShop")?.total_lucro_liquido || 0)}
                            </span>
                         </div>
                      </div>
                  )}

                  {productStats.length > 0 && (
                      <div className="mb-6 flex-1 min-h-0 flex flex-col space-y-3 bg-slate-50 dark:bg-white/[0.02] p-3 rounded-lg border border-slate-100 dark:border-white/[0.05]">
                         <p className="text-xs font-medium text-slate-700 dark:text-white/80 shrink-0">Taxas por Produto (Top 10)</p>
                         <div className="overflow-y-auto pr-1 space-y-2 flex-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-white/10">
                            {productStats.slice(0, 10).map((p, idx) => (
                               <div key={idx} className="bg-white dark:bg-[#0a0a0a] border border-slate-100 dark:border-white/[0.04] p-2 rounded shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                                  <p className="text-[10px] font-semibold text-slate-700 dark:text-white/90 truncate mb-1.5" title={p.name}>{p.name}</p>
                                  <div className="flex justify-between items-center text-[9px] mb-0.5">
                                     <span className="text-slate-500 dark:text-white/50">Comissão</span>
                                     <span className="font-mono text-orange-600 dark:text-orange-400 font-medium">{p.pctComissao.toFixed(1)}%</span>
                                  </div>
                                  <div className="flex justify-between items-center text-[9px]">
                                     <span className="text-slate-500 dark:text-white/50">Frete</span>
                                     <span className="font-mono text-amber-600 dark:text-amber-400 font-medium">{p.pctFrete.toFixed(1)}%</span>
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
    </div>
  );
}
