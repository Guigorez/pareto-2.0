"use client";
import React, { useState } from "react";
import { UploadCloud, CheckCircle2, AlertTriangle, FileSpreadsheet, ChevronDown, ChevronUp } from "lucide-react";
import { MOCK_SUMMARY, MOCK_UPLOAD_RESULT, MOCK_UPLOAD_TABLE, MOCK_GAP_REPORT, MOCK_CONSOLIDATION_TABLE } from "../mockData";

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

export function Variant5Terminal() {
  const [innerTab, setInnerTab] = useState<"upload" | "consolidation" | "summary">("consolidation");
  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");
  const [tableOpen, setTableOpen] = useState(true);

  return (
    <div className="max-w-5xl mx-auto space-y-8 relative">
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Título */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Marketplace</h1>
        <p className="text-white/50 mt-1">Variante 5: Painel Executivo (Accordion + Pills)</p>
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
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500 space-y-8">
        
        {innerTab === "consolidation" && (
           <>
              {/* Painel Executivo Central de Saúde */}
              <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl overflow-hidden relative">
                 <div className="absolute right-0 top-0 w-64 h-full bg-red-500/5 blur-[50px] pointer-events-none" />
                 
                 <div className="p-8 grid grid-cols-1 md:grid-cols-3 gap-10">
                    <div className="col-span-1">
                       <h3 className="text-xl font-medium text-[#ededed] mb-2">Resumo da Operação</h3>
                       <p className="text-white/50 text-sm">Baseado nas planilhas de Shopee enviadas hoje.</p>
                       <button className="mt-8 bg-white text-black font-semibold px-6 py-2.5 rounded-lg hover:bg-white/90 transition-colors text-sm shadow-xl w-full">
                           Consolidar no ERP
                       </button>
                    </div>
                    
                    <div className="col-span-2 flex flex-col justify-center space-y-6">
                       <div>
                          <div className="flex justify-between text-sm mb-2">
                             <span className="text-white/80">Match de Pedidos (Sucesso)</span>
                             <span className="text-[#4ade80] font-mono">83%</span>
                          </div>
                          <div className="h-2.5 w-full bg-[#000] border border-white/5 rounded-full overflow-hidden">
                             <div className="h-full bg-[#4ade80] w-[83%]" />
                          </div>
                       </div>
                       <div>
                          <div className="flex justify-between text-sm mb-2">
                             <span className="text-white/80">Divergências e Lacunas</span>
                             <span className="text-red-400 font-mono">17%</span>
                          </div>
                          <div className="h-2.5 w-full bg-[#000] border border-white/5 rounded-full overflow-hidden">
                             <div className="h-full bg-red-400 w-[17%]" />
                          </div>
                       </div>
                    </div>
                 </div>
              </div>

              {/* Sanfona Híbrida Operada pelas Pill Tabs */}
              <div className="border border-white/[0.08] rounded-2xl bg-[#050505] shadow-xl">
                 <div className="px-6 py-4 flex items-center justify-between border-b border-white/[0.08]">
                     {/* Pill Tabs como Seletor */}
                     <div className="flex bg-[#000] p-1 rounded-lg border border-white/[0.08]">
                        <button 
                           onClick={() => setPillTab("upload")}
                           className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "upload" ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}
                        >
                           <FileSpreadsheet className="w-3.5 h-3.5" />
                           Dados do Upload
                        </button>
                        <button 
                           onClick={() => setPillTab("divergence")}
                           className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "divergence" ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}
                        >
                           <CheckCircle2 className="w-3.5 h-3.5" />
                           Divergências de Valor
                        </button>
                        <button 
                           onClick={() => setPillTab("gap")}
                           className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "gap" ? "bg-red-500/20 text-red-400" : "text-white/50 hover:text-white"}`}
                        >
                           <AlertTriangle className="w-3.5 h-3.5" />
                           Gaps Encontrados
                        </button>
                     </div>

                     <button onClick={() => setTableOpen(!tableOpen)} className="text-white/50 hover:text-white/80 transition-colors flex items-center gap-2 text-sm">
                        {tableOpen ? "Ocultar Detalhes" : "Ver Detalhes"}
                        {tableOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                     </button>
                 </div>

                 {tableOpen && (
                    <div className="bg-[#0a0a0a] rounded-b-2xl overflow-hidden animate-in slide-in-from-top-2 duration-300">
                        {pillTab === "upload" && (
                           <table className="w-full text-sm text-left">
                              <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                                 <tr>
                                    <th className="px-6 py-4 font-normal">SKU</th>
                                    <th className="px-6 py-4 font-normal text-right">Faturamento</th>
                                    <th className="px-6 py-4 font-normal text-right">Comissões</th>
                                    <th className="px-6 py-4 font-normal text-right">Lucro Líquido</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5">
                                 {MOCK_UPLOAD_TABLE.map(row => (
                                    <tr key={row.id} className="hover:bg-white/[0.02]">
                                       <td className="px-6 py-3.5 text-white/50 font-mono text-xs">{row.sku}</td>
                                       <td className="px-6 py-3.5 text-right tabular-nums text-[#ededed]">{fmt(row.faturamento)}</td>
                                       <td className="px-6 py-3.5 text-right tabular-nums text-red-400">{fmt(row.comissoes)}</td>
                                       <td className="px-6 py-3.5 text-right tabular-nums text-[#4ade80]">{fmt(row.lucro)}</td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                        )}

                        {pillTab === "divergence" && (
                           <table className="w-full text-sm text-left">
                              <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                                 <tr>
                                    <th className="px-6 py-4 font-normal">Pedido ERP</th>
                                    <th className="px-6 py-4 font-normal">Canal</th>
                                    <th className="px-6 py-4 font-normal text-right">Diferença Encontrada</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5">
                                 {MOCK_CONSOLIDATION_TABLE.map(row => (
                                    <tr key={row.id} className="hover:bg-white/[0.02]">
                                       <td className="px-6 py-3.5 text-[#ededed] font-mono text-xs flex items-center gap-2">
                                          {row.match ? <CheckCircle2 className="w-4 h-4 text-[#4ade80]" /> : <AlertTriangle className="w-4 h-4 text-red-400" />}
                                          {row.pedido_erp}
                                       </td>
                                       <td className="px-6 py-3.5 text-white/50">{row.canal}</td>
                                       <td className={`px-6 py-3.5 text-right tabular-nums ${row.dif_comissao !== 0 ? 'text-red-400' : 'text-white/40'}`}>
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
                                    <th className="px-6 py-4 font-normal">Data ERP</th>
                                    <th className="px-6 py-4 font-normal">Pedido ERP</th>
                                    <th className="px-6 py-4 font-normal text-right">Valor Pendente de Repasse</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-red-500/10">
                                 {MOCK_GAP_REPORT.items.map(row => (
                                    <tr key={row.id} className="hover:bg-red-500/5">
                                       <td className="px-6 py-3.5 text-white/50 tabular-nums">{row.data_erp}</td>
                                       <td className="px-6 py-3.5 text-[#ededed] font-mono text-xs">{row.pedido_erp}</td>
                                       <td className="px-6 py-3.5 text-right tabular-nums text-red-400">{fmt(row.valor)}</td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                        )}
                    </div>
                 )}
              </div>
           </>
        )}
      </div>
    </div>
  );
}
