"use client";
import React, { useState } from "react";
import { UploadCloud, CheckCircle2, AlertTriangle, FileSpreadsheet } from "lucide-react";
import { MOCK_SUMMARY, MOCK_UPLOAD_RESULT, MOCK_UPLOAD_TABLE, MOCK_CONSOLIDATION_TABLE, MOCK_GAP_REPORT } from "../mockData";

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

export function Variant3Split() {
  const [innerTab, setInnerTab] = useState<"upload" | "consolidation" | "summary">("consolidation");
  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Título */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Marketplace</h1>
        <p className="text-white/50 mt-1">Variante 3: Cabeçalho de Saúde (Top-Heavy)</p>
      </div>

      {/* Abas Clássicas da V1 */}
      <div className="flex gap-6 border-b border-white/[0.08]">
        {[
          { id: "upload", label: "Enviar Planilha" },
          { id: "consolidation", label: "Auditoria & Consolidação" },
          { id: "summary", label: "Resumo Gerencial" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setInnerTab(tab.id as any)}
            className={`pb-3 text-sm font-medium transition-colors border-b-2 ${
              innerTab === tab.id
                ? "border-white text-[#ededed]"
                : "border-transparent text-white/50 hover:text-white/80"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Conteúdo das Abas */}
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        
        {innerTab === "upload" && (
           <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl p-12 flex flex-col items-center justify-center border-dashed cursor-pointer hover:border-white/20 transition-all">
             <UploadCloud className="w-10 h-10 text-white/40 mb-4" />
             <p className="text-[#ededed] font-medium text-lg">Área de Upload</p>
           </div>
        )}

        {innerTab === "summary" && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
             {MOCK_SUMMARY.marketplaces.map(mk => (
               <div key={mk.name} className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6">
                  <h3 className="text-[#ededed] font-medium">{mk.name}</h3>
               </div>
             ))}
          </div>
        )}

        {innerTab === "consolidation" && (
          <div className="space-y-6">
            
            {/* Cabeçalho Horizontal de Saúde */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#050505] p-6 shadow-xl flex items-center justify-between gap-12">
               <div>
                  <h3 className="text-white/80 font-medium flex items-center gap-2 mb-2">
                     <AlertTriangle className="w-4 h-4 text-red-400" />
                     Saúde da Integração
                  </h3>
                  <p className="text-xs text-white/50 max-w-xs">Visão geral do alinhamento entre as planilhas recebidas e os registros do ERP.</p>
               </div>

               <div className="flex-1 max-w-xl flex gap-10">
                  <div className="flex-1">
                     <div className="flex justify-between text-xs mb-2">
                        <span className="text-white/50">Match de Pedidos</span>
                        <span className="text-[#4ade80] font-mono">83%</span>
                     </div>
                     <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-[#4ade80] w-[83%]" />
                     </div>
                  </div>
                  <div className="flex-1">
                     <div className="flex justify-between text-xs mb-2">
                        <span className="text-white/50">Divergências</span>
                        <span className="text-red-400 font-mono">17%</span>
                     </div>
                     <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-red-400 w-[17%]" />
                     </div>
                  </div>
               </div>

               <div>
                  <button className="bg-white text-black font-semibold px-6 py-2.5 rounded-lg hover:bg-white/90 transition-colors text-sm shadow-xl">
                     Aprovar Lote
                  </button>
               </div>
            </div>

            {/* Data Viewer Full Width */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
               {/* Pill Tabs Toolbar */}
               <div className="px-6 py-4 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between">
                  <div className="flex bg-[#000] p-1 rounded-lg border border-white/[0.08]">
                     <button 
                        onClick={() => setPillTab("upload")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "upload" ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}
                     >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Auditoria de Planilha
                     </button>
                     <button 
                        onClick={() => setPillTab("divergence")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "divergence" ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}
                     >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Divergências
                     </button>
                     <button 
                        onClick={() => setPillTab("gap")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "gap" ? "bg-red-500/20 text-red-400" : "text-white/50 hover:text-white"}`}
                     >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Lacunas ({MOCK_GAP_REPORT.gap_sales})
                     </button>
                  </div>
               </div>

               {/* Tabelas Dynamicas */}
               <div className="overflow-auto">
                  {pillTab === "upload" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                           <tr>
                              <th className="px-6 py-3 font-normal">SKU</th>
                              <th className="px-6 py-3 font-normal">Faturamento</th>
                              <th className="px-6 py-3 font-normal text-right">Comissões</th>
                              <th className="px-6 py-3 font-normal text-right">Lucro</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                           {MOCK_UPLOAD_TABLE.map(row => (
                              <tr key={row.id} className="hover:bg-white/[0.02]">
                                 <td className="px-6 py-3 text-white/50 font-mono text-xs">{row.sku}</td>
                                 <td className="px-6 py-3 tabular-nums text-[#ededed]">{fmt(row.faturamento)}</td>
                                 <td className="px-6 py-3 text-right tabular-nums text-red-400">{fmt(row.comissoes)}</td>
                                 <td className="px-6 py-3 text-right tabular-nums text-[#4ade80]">{fmt(row.lucro)}</td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}

                  {pillTab === "divergence" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                           <tr>
                              <th className="px-6 py-3 font-normal">Status</th>
                              <th className="px-6 py-3 font-normal">Pedido ERP</th>
                              <th className="px-6 py-3 font-normal text-right">Dif. Comissão</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                           {MOCK_CONSOLIDATION_TABLE.map(row => (
                              <tr key={row.id} className="hover:bg-white/[0.02]">
                                 <td className="px-6 py-3 text-white/80">
                                    {row.match ? <span className="text-[#4ade80] text-xs">Match</span> : <span className="text-red-400 text-xs">Mismatch</span>}
                                 </td>
                                 <td className="px-6 py-3 text-[#ededed] font-mono text-xs">{row.pedido_erp}</td>
                                 <td className={`px-6 py-3 text-right tabular-nums ${row.dif_comissao !== 0 ? 'text-red-400' : 'text-white/40'}`}>
                                    {fmt(row.dif_comissao)}
                                 </td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}

                  {pillTab === "gap" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-[#050505] border-b border-white/5 text-red-400/60 text-[10px] uppercase tracking-wider">
                           <tr>
                              <th className="px-6 py-3 font-normal">Data ERP</th>
                              <th className="px-6 py-3 font-normal">Pedido ERP</th>
                              <th className="px-6 py-3 font-normal text-right">Valor Aberto</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-red-500/10">
                           {MOCK_GAP_REPORT.items.map(row => (
                              <tr key={row.id} className="hover:bg-red-500/5">
                                 <td className="px-6 py-3 text-white/50 tabular-nums">{row.data_erp}</td>
                                 <td className="px-6 py-3 text-[#ededed] font-mono text-xs">{row.pedido_erp}</td>
                                 <td className="px-6 py-3 text-right tabular-nums text-red-400">{fmt(row.valor)}</td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}
               </div>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}
