"use client";
import React, { useState } from "react";
import { UploadCloud, CheckCircle2, AlertTriangle, FileSpreadsheet } from "lucide-react";
import { MOCK_SUMMARY, MOCK_UPLOAD_RESULT, MOCK_UPLOAD_TABLE, MOCK_CONSOLIDATION_TABLE, MOCK_GAP_REPORT } from "../mockData";

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

export function Variant2Flow() {
  const [innerTab, setInnerTab] = useState<"upload" | "consolidation" | "summary">("consolidation");
  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Título */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Marketplace</h1>
        <p className="text-white/50 mt-1">Variante 2: Saúde Lateral (Tabs + Side Panel)</p>
      </div>

      {/* Abas Clássicas da V1 */}
      <div className="flex gap-6 border-b border-white/[0.08]">
        {[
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
        
        {innerTab === "summary" && (
          <div className="flex flex-col gap-6">
            {/* Toolbar de Filtros (Discreta) */}
            <div className="flex items-center justify-between mb-2">
               <h3 className="text-[#ededed] font-medium text-sm">Visão Geral de Lucratividade</h3>
               
               <div className="flex items-center gap-2 bg-[#000] border border-white/[0.04] rounded-lg p-0.5">
                  <select className="bg-transparent text-white/50 hover:text-[#ededed] text-xs font-medium rounded-md px-3 py-1.5 focus:outline-none cursor-pointer transition-colors appearance-none">
                     <option>Janeiro</option>
                     <option>Fevereiro</option>
                     <option>Março</option>
                     <option>Abril</option>
                     <option>Maio</option>
                     <option selected>Junho</option>
                     <option>Julho</option>
                     <option>Agosto</option>
                     <option>Setembro</option>
                     <option>Outubro</option>
                     <option>Novembro</option>
                     <option>Dezembro</option>
                  </select>
                  <div className="w-px h-3 bg-white/10" />
                  <select className="bg-transparent text-white/50 hover:text-[#ededed] text-xs font-medium rounded-md px-3 py-1.5 focus:outline-none cursor-pointer transition-colors appearance-none">
                     <option>2023</option>
                     <option selected>2024</option>
                  </select>
               </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
               {MOCK_SUMMARY.marketplaces.map((mk, index) => (
                 <div key={mk.name} className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 hover:bg-white/[0.02] transition-colors relative overflow-hidden">
                    <div className="flex justify-between items-start mb-6">
                       <h3 className="text-[#ededed] font-medium">{mk.name}</h3>
                       
                       {/* Sparkline de Uploads Anuais por Marketplace */}
                       <div className="flex gap-[3px] group" title="Histórico de Uploads 2024">
                          {[
                             { m: 'Jan', status: 'ok' },
                             { m: 'Fev', status: 'ok' },
                             { m: 'Mar', status: 'ok' },
                             // Simulando que o segundo marketplace falhou em Abril e o terceiro falhou em Maio
                             { m: 'Abr', status: index === 1 ? 'missing' : 'ok' },
                             { m: 'Mai', status: index === 2 ? 'missing' : 'ok' },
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
                                   month.status === 'ok' ? 'bg-[#4ade80]/40 group-hover:bg-[#4ade80]/60' : 
                                   month.status === 'missing' ? 'bg-red-500 shadow-[0_0_5px_rgba(239,68,68,0.5)]' : 
                                   'bg-white/5'
                                }`}
                                title={month.status === 'missing' ? `${month.m}: Planilha Pendente!` : `${month.m}: OK`}
                             />
                          ))}
                       </div>
                    </div>
                    <div className="space-y-3">
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-white/40">Faturamento</span>
                         <span className="tabular-nums text-[#ededed] font-mono">{fmt(mk.revenue)}</span>
                       </div>
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-white/40">Frete</span>
                         <span className="tabular-nums text-white/60 font-mono">{fmt(mk.frete)}</span>
                       </div>
                       <div className="flex justify-between items-center text-sm">
                         <span className="text-white/40">Comissões</span>
                         <span className="tabular-nums text-red-400 font-mono">-{fmt(mk.comissao)}</span>
                       </div>
                       <div className="pt-3 border-t border-white/5 flex justify-between items-center font-medium">
                         <span className="text-[#ededed]">Lucro</span>
                         <span className="tabular-nums text-[#4ade80] font-mono">{fmt(mk.lucro)}</span>
                       </div>
                    </div>
                 </div>
               ))}
            </div>
          </div>
        )}

        {innerTab === "consolidation" && (
          <div className="flex flex-col gap-6">
            {/* Upload & Resultado Combinados */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] shadow-xl flex flex-col md:flex-row overflow-hidden">
               
               {/* Upload Area (Lateral) */}
               <div className="md:w-1/3 p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-white/10 bg-[#050505] hover:bg-white/[0.02] cursor-pointer transition-colors border-dashed">
                  <UploadCloud className="w-6 h-6 text-white/40 mb-3" />
                  <p className="text-[#ededed] font-medium text-sm text-center">Arraste a planilha aqui</p>
                  <p className="text-white/40 text-xs mt-1">Excel ou CSV</p>
                  <button className="mt-4 border border-white/10 px-4 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/80 hover:text-white text-xs">
                     Selecionar
                  </button>
               </div>

               {/* Resultado do Upload */}
               <div className="md:w-2/3 flex flex-col">
                  <div className="px-6 py-4 border-b border-white/[0.08] flex justify-between items-center bg-[#050505]">
                     <h3 className="text-[#ededed] font-medium flex items-center gap-2 text-sm">
                        <CheckCircle2 className="w-4 h-4 text-[#4ade80]" />
                        Upload Validado com Sucesso
                     </h3>
                     <span className="text-white/40 text-xs">{MOCK_UPLOAD_RESULT.total_records} registros</span>
                  </div>
                  <div className="p-6 grid grid-cols-2 lg:grid-cols-4 gap-4 flex-1 items-center">
                     <div>
                        <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Faturamento</p>
                        <p className="text-lg tabular-nums text-[#ededed]">{fmt(MOCK_UPLOAD_RESULT.faturamento)}</p>
                     </div>
                     <div>
                        <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Frete</p>
                        <p className="text-lg tabular-nums text-white/80">{fmt(MOCK_UPLOAD_RESULT.frete)}</p>
                     </div>
                     <div>
                        <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Comissões</p>
                        <p className="text-lg tabular-nums text-red-400">-{fmt(MOCK_UPLOAD_RESULT.comissoes)}</p>
                     </div>
                     <div>
                        <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Lucro</p>
                        <p className="text-lg tabular-nums text-[#4ade80]">{fmt(MOCK_UPLOAD_RESULT.lucro)}</p>
                     </div>
                  </div>
               </div>
            </div>

            {/* Layout 75/25 (Data Viewer vs Health Panel) */}
            <div className="flex flex-col md:flex-row gap-6">
            
            {/* Esquerda: 75% - Data Viewer com Pill Tabs */}
            <div className="flex-1 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl flex flex-col">
               {/* Pill Tabs Toolbar */}
               <div className="px-6 py-4 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between shrink-0">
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
                        Divergências de ERP
                     </button>
                     <button 
                        onClick={() => setPillTab("gap")}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "gap" ? "bg-red-500/20 text-red-400" : "text-white/50 hover:text-white"}`}
                     >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Lacunas Identificadas
                     </button>
                  </div>
               </div>

               {/* Tabelas Dynamicas */}
               <div className="p-6 overflow-auto">
                  {pillTab === "upload" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-[#050505] text-white/40 text-[10px] uppercase tracking-wider">
                           <tr>
                              <th className="px-4 py-2 font-normal rounded-l-md">SKU</th>
                              <th className="px-4 py-2 font-normal">Faturamento</th>
                              <th className="px-4 py-2 font-normal text-right">Comissões</th>
                              <th className="px-4 py-2 font-normal text-right rounded-r-md">Lucro</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                           {MOCK_UPLOAD_TABLE.map(row => (
                              <tr key={row.id} className="hover:bg-white/[0.02]">
                                 <td className="px-4 py-3 text-white/50 font-mono text-xs">{row.sku}</td>
                                 <td className="px-4 py-3 tabular-nums text-[#ededed]">{fmt(row.faturamento)}</td>
                                 <td className="px-4 py-3 text-right tabular-nums text-red-400">{fmt(row.comissoes)}</td>
                                 <td className="px-4 py-3 text-right tabular-nums text-[#4ade80]">{fmt(row.lucro)}</td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}

                  {pillTab === "divergence" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-[#050505] text-white/40 text-[10px] uppercase tracking-wider">
                           <tr>
                              <th className="px-4 py-2 font-normal rounded-l-md">Status</th>
                              <th className="px-4 py-2 font-normal">Pedido ERP</th>
                              <th className="px-4 py-2 font-normal text-right rounded-r-md">Dif. Comissão</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                           {MOCK_CONSOLIDATION_TABLE.map(row => (
                              <tr key={row.id} className="hover:bg-white/[0.02]">
                                 <td className="px-4 py-3 text-white/80">
                                    {row.match ? <span className="text-[#4ade80] text-xs">Match</span> : <span className="text-red-400 text-xs">Mismatch</span>}
                                 </td>
                                 <td className="px-4 py-3 text-[#ededed] font-mono text-xs">{row.pedido_erp}</td>
                                 <td className={`px-4 py-3 text-right tabular-nums ${row.dif_comissao !== 0 ? 'text-red-400' : 'text-white/40'}`}>
                                    {fmt(row.dif_comissao)}
                                 </td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}

                  {pillTab === "gap" && (
                     <table className="w-full text-sm text-left">
                        <thead className="bg-[#050505] text-red-400/60 text-[10px] uppercase tracking-wider">
                           <tr>
                              <th className="px-4 py-2 font-normal rounded-l-md">Data ERP</th>
                              <th className="px-4 py-2 font-normal">Pedido ERP</th>
                              <th className="px-4 py-2 font-normal text-right rounded-r-md">Valor Aberto</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-red-500/10">
                           {MOCK_GAP_REPORT.items.map(row => (
                              <tr key={row.id} className="hover:bg-red-500/5">
                                 <td className="px-4 py-3 text-white/50 tabular-nums">{row.data_erp}</td>
                                 <td className="px-4 py-3 text-[#ededed] font-mono text-xs">{row.pedido_erp}</td>
                                 <td className="px-4 py-3 text-right tabular-nums text-red-400">{fmt(row.valor)}</td>
                              </tr>
                           ))}
                        </tbody>
                     </table>
                  )}
               </div>
            </div>

            {/* Direita: 25% - Saúde da Integração (Panel) */}
            <div className="w-[320px] shrink-0 border border-white/[0.08] rounded-2xl bg-[#050505] p-6 shadow-xl flex flex-col">
               <h3 className="text-white/80 font-medium mb-6 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400" />
                  Saúde da Integração
               </h3>

               {/* Health Score Visual */}
               <div className="space-y-6 mb-8">
                  <div>
                     <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-white/50">Match de Pedidos</span>
                        <span className="text-white/80 font-mono">83%</span>
                     </div>
                     <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-[#4ade80] w-[83%]" />
                     </div>
                  </div>
                  <div>
                     <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-white/50">Divergências</span>
                        <span className="text-red-400 font-mono">17%</span>
                     </div>
                     <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div className="h-full bg-red-400 w-[17%]" />
                     </div>
                  </div>
               </div>

               <div className="border-t border-white/[0.08] pt-6 flex-1 flex flex-col">
                  <p className="text-[#ededed] font-medium text-sm mb-2">Ação Recomendada</p>
                  <p className="text-xs text-white/50 mb-6">Você tem <span className="text-red-400 font-medium">{MOCK_GAP_REPORT.gap_sales} lacunas</span> pendentes. Revise antes de consolidar no ERP.</p>
                   <button className="mt-auto w-full bg-white text-black font-semibold py-2.5 rounded-lg hover:bg-white/90 transition-colors text-sm">
                     Confirmar Consolidação
                  </button>
               </div>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
