"use client";
import React, { useState } from "react";
import { UploadCloud, CheckCircle2, AlertTriangle, FileSpreadsheet, LayoutGrid } from "lucide-react";
import { MOCK_SUMMARY, MOCK_UPLOAD_RESULT, MOCK_UPLOAD_TABLE, MOCK_GAP_REPORT, MOCK_CONSOLIDATION_TABLE } from "../mockData";

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

export function Variant4Drawer() {
  const [mainTab, setMainTab] = useState<"summary" | "upload" | "divergence" | "gap">("divergence");

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Cabeçalho */}
      <div className="flex justify-between items-end">
         <div>
            <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Marketplace</h1>
            <p className="text-white/50 mt-1">Variante 4: Pill Tabs (Navegação Direta)</p>
         </div>
         <button className="bg-white/10 text-white px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/20 transition-colors flex items-center gap-2">
            <UploadCloud className="w-4 h-4" /> Enviar Nova Planilha
         </button>
      </div>

      {/* Pill Tabs Promovidas a Navegação Principal */}
      <div className="flex bg-[#050505] p-1.5 rounded-xl border border-white/[0.08] w-fit shadow-xl">
         <button 
            onClick={() => setMainTab("summary")}
            className={`px-6 py-2 text-sm font-medium rounded-lg transition-all flex items-center gap-2 ${mainTab === "summary" ? "bg-white/10 text-white shadow-sm" : "text-white/50 hover:text-white"}`}
         >
            <LayoutGrid className="w-4 h-4" />
            Resumo Operacional
         </button>
         <button 
            onClick={() => setMainTab("upload")}
            className={`px-6 py-2 text-sm font-medium rounded-lg transition-all flex items-center gap-2 ${mainTab === "upload" ? "bg-white/10 text-white shadow-sm" : "text-white/50 hover:text-white"}`}
         >
            <FileSpreadsheet className="w-4 h-4" />
            Planilhas Processadas
         </button>
         <button 
            onClick={() => setMainTab("divergence")}
            className={`px-6 py-2 text-sm font-medium rounded-lg transition-all flex items-center gap-2 ${mainTab === "divergence" ? "bg-white/10 text-white shadow-sm" : "text-white/50 hover:text-white"}`}
         >
            <CheckCircle2 className="w-4 h-4" />
            Conferência ERP
         </button>
         <button 
            onClick={() => setMainTab("gap")}
            className={`px-6 py-2 text-sm font-medium rounded-lg transition-all flex items-center gap-2 ${mainTab === "gap" ? "bg-red-500/20 text-red-400 shadow-sm" : "text-white/50 hover:text-white"}`}
         >
            <AlertTriangle className="w-4 h-4" />
            Lacunas (Gaps)
         </button>
      </div>

      <div className="flex flex-col md:flex-row gap-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
         
         {/* Lado Esquerdo (Conteúdo Principal) */}
         <div className="flex-1 space-y-6">
            
            {mainTab === "summary" && (
               <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {MOCK_SUMMARY.marketplaces.map(mk => (
                     <div key={mk.name} className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6">
                        <h3 className="text-[#ededed] font-medium mb-4">{mk.name}</h3>
                        <div className="space-y-3">
                           <div className="flex justify-between items-center text-sm">
                             <span className="text-white/40">Faturamento</span>
                             <span className="tabular-nums text-[#ededed] font-mono">{fmt(mk.revenue)}</span>
                           </div>
                           <div className="pt-3 border-t border-white/5 flex justify-between items-center font-medium">
                             <span className="text-[#ededed]">Lucro</span>
                             <span className="tabular-nums text-[#4ade80] font-mono">{fmt(mk.lucro)}</span>
                           </div>
                        </div>
                     </div>
                  ))}
               </div>
            )}

            {mainTab === "upload" && (
               <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
                  <div className="p-4 border-b border-white/[0.08] bg-[#050505]">
                     <h3 className="text-white/80 font-medium">Última Planilha Recebida</h3>
                  </div>
                  <table className="w-full text-sm text-left">
                     <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                        <tr>
                           <th className="px-6 py-3 font-normal">SKU</th>
                           <th className="px-6 py-3 font-normal text-right">Faturamento</th>
                           <th className="px-6 py-3 font-normal text-right">Comissões</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-white/5">
                        {MOCK_UPLOAD_TABLE.map(row => (
                           <tr key={row.id} className="hover:bg-white/[0.02]">
                              <td className="px-6 py-3 text-white/50 font-mono text-xs">{row.sku}</td>
                              <td className="px-6 py-3 text-right tabular-nums text-[#ededed]">{fmt(row.faturamento)}</td>
                              <td className="px-6 py-3 text-right tabular-nums text-red-400">{fmt(row.comissoes)}</td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
            )}

            {mainTab === "divergence" && (
               <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
                  <div className="p-4 border-b border-white/[0.08] bg-[#050505]">
                     <h3 className="text-white/80 font-medium">Resultado da Conciliação</h3>
                  </div>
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
               </div>
            )}

            {mainTab === "gap" && (
               <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
                  <div className="p-4 border-b border-white/[0.08] bg-[#050505]">
                     <h3 className="text-red-400 font-medium">Relatório de Lacunas</h3>
                  </div>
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
               </div>
            )}

         </div>

         {/* Lado Direito (Barra de Saúde Condicional) */}
         {(mainTab === "divergence" || mainTab === "gap") && (
            <div className="w-[340px] shrink-0 border border-white/[0.08] rounded-2xl bg-[#050505] p-6 shadow-xl flex flex-col animate-in slide-in-from-right-4 duration-300">
               <h3 className="text-white/80 font-medium mb-6 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400" />
                  Saúde da Integração
               </h3>

               {/* Health Score Visual */}
               <div className="space-y-6 mb-8">
                  <div>
                     <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-white/50">Sincronizados com Sucesso</span>
                        <span className="text-white/80 font-mono">83%</span>
                     </div>
                     <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-[#4ade80] w-[83%]" />
                     </div>
                  </div>
                  <div>
                     <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-white/50">Avisos e Lacunas</span>
                        <span className="text-red-400 font-mono">17%</span>
                     </div>
                     <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-red-400 w-[17%]" />
                     </div>
                  </div>
               </div>

               <div className="border-t border-white/[0.08] pt-6 flex-1 flex flex-col">
                  <p className="text-[#ededed] font-medium text-sm mb-2">Próximos Passos</p>
                  <p className="text-xs text-white/50 mb-6">Revise as divergências antes de executar o fechamento mensal.</p>
                  <button className="mt-auto w-full bg-white text-black font-semibold py-2.5 rounded-lg hover:bg-white/90 transition-colors text-sm">
                     Confirmar e Fechar Lote
                  </button>
               </div>
            </div>
         )}
      </div>
    </div>
  );
}
