"use client";
import React from "react";
import { UploadCloud, CheckCircle2, AlertCircle } from "lucide-react";
import { MOCK_SUMMARY, MOCK_UPLOAD_RESULT, MOCK_UPLOAD_TABLE, MOCK_CONSOLIDATION_TABLE, MOCK_GAP_REPORT } from "../mockData";

const fmt = (val: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);

export function Variant1Classic() {
  const [innerTab, setInnerTab] = React.useState<"upload" | "consolidation" | "gap" | "summary">("upload");

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      {/* Glow background */}
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Título */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Marketplace</h1>
        <p className="text-white/50 mt-1">Variante 1: O Clássico Modular (Tab-Driven)</p>
      </div>

      {/* Abas Secundárias */}
      <div className="flex gap-6 border-b border-white/[0.08]">
        {[
          { id: "upload", label: "Upload & Validação" },
          { id: "consolidation", label: "Conferência ERP" },
          { id: "gap", label: "Auditoria de Lacunas" },
          { id: "summary", label: "Resumo Consolidado" },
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
          <div className="space-y-6">
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl p-8 flex flex-col items-center justify-center border-dashed cursor-pointer hover:border-white/20 transition-all">
              <UploadCloud className="w-8 h-8 text-white/40 mb-4" />
              <p className="text-[#ededed] font-medium">Arraste a planilha do marketplace aqui</p>
              <p className="text-white/40 text-sm mt-1">Suporta arquivos Excel ou CSV</p>
              <button className="mt-6 border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white/80 hover:text-white text-sm">
                Selecionar Arquivo
              </button>
            </div>

            {/* Resultado Rápido */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
              <div className="px-6 py-4 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#4ade80]" />
                  <span className="font-medium text-[#ededed]">Upload Validado com Sucesso</span>
                </div>
                <span className="text-white/40 text-xs font-mono">{MOCK_UPLOAD_RESULT.total_records} registros encontrados</span>
              </div>
              <div className="p-6 grid grid-cols-4 divide-x divide-white/5">
                <div className="px-4">
                  <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Faturamento</p>
                  <p className="text-xl font-mono tabular-nums text-[#ededed]">{fmt(MOCK_UPLOAD_RESULT.faturamento)}</p>
                </div>
                <div className="px-4">
                  <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Frete</p>
                  <p className="text-xl font-mono tabular-nums text-white/60">{fmt(MOCK_UPLOAD_RESULT.frete)}</p>
                </div>
                <div className="px-4">
                  <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Comissões</p>
                  <p className="text-xl font-mono tabular-nums text-red-400">-{fmt(MOCK_UPLOAD_RESULT.comissoes)}</p>
                </div>
                <div className="px-4">
                  <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Lucro</p>
                  <p className="text-xl font-mono tabular-nums text-[#4ade80]">{fmt(MOCK_UPLOAD_RESULT.lucro)}</p>
                </div>
              </div>
            </div>

            {/* Tabela do Upload */}
            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
              <div className="px-6 py-4 border-b border-white/[0.08] bg-[#050505] flex justify-between items-center">
                <h3 className="font-medium text-[#ededed]">Detalhes da Planilha</h3>
                <button className="border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-white text-sm font-medium">
                  Consolidar no ERP
                </button>
              </div>
              <table className="w-full text-sm text-left">
                <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3 font-normal">Produto</th>
                    <th className="px-6 py-3 font-normal">SKU</th>
                    <th className="px-6 py-3 font-normal text-right">Faturamento</th>
                    <th className="px-6 py-3 font-normal text-right">Frete</th>
                    <th className="px-6 py-3 font-normal text-right">Comissões</th>
                    <th className="px-6 py-3 font-normal text-right">Lucro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {MOCK_UPLOAD_TABLE.map(row => (
                    <tr key={row.id} className="hover:bg-white/[0.02] transition-colors group">
                      <td className="px-6 py-3 text-white/80">{row.produto}</td>
                      <td className="px-6 py-3 text-white/50 font-mono text-xs">{row.sku}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-[#ededed]">{fmt(row.faturamento)}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-white/50">{fmt(row.frete)}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-red-400">{fmt(row.comissoes)}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-[#4ade80]">{fmt(row.lucro)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {innerTab === "consolidation" && (
          <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
             <div className="px-6 py-4 border-b border-white/[0.08] bg-[#050505]">
                <h3 className="font-medium text-[#ededed]">Conferência e Consolidação</h3>
                <p className="text-white/40 text-sm mt-1">Confira as divergências entre a planilha e o ERP antes de confirmar.</p>
              </div>
              <table className="w-full text-sm text-left">
                <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-3 font-normal">Match</th>
                    <th className="px-6 py-3 font-normal">Pedido ERP</th>
                    <th className="px-6 py-3 font-normal">Canal</th>
                    <th className="px-6 py-3 font-normal text-right">Comissão</th>
                    <th className="px-6 py-3 font-normal text-right">Dif. Comissão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {MOCK_CONSOLIDATION_TABLE.map(row => (
                    <tr key={row.id} className="hover:bg-white/[0.02] transition-colors group">
                      <td className="px-6 py-3">
                        {row.match ? <span className="text-[#4ade80] font-medium text-xs">Sim</span> : <span className="text-red-400 font-medium text-xs">Não</span>}
                      </td>
                      <td className="px-6 py-3 text-white/80 font-mono text-xs">{row.pedido_erp}</td>
                      <td className="px-6 py-3 text-white/50">{row.canal}</td>
                      <td className="px-6 py-3 text-right tabular-nums text-[#ededed]">{fmt(row.comissao)}</td>
                      <td className={`px-6 py-3 text-right tabular-nums ${row.dif_comissao !== 0 ? 'text-red-400 font-medium' : 'text-white/40'}`}>
                        {fmt(row.dif_comissao)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
        )}

        {innerTab === "gap" && (
          <div className="space-y-6">
            <div className="grid grid-cols-3 gap-6">
              <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] p-6 text-center">
                 <p className="text-white/40 text-[10px] uppercase tracking-wider mb-2">Pedidos ERP</p>
                 <p className="text-3xl font-mono tabular-nums text-[#ededed]">{MOCK_GAP_REPORT.total_erp_sales}</p>
              </div>
              <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] p-6 text-center">
                 <p className="text-white/40 text-[10px] uppercase tracking-wider mb-2">Consolidados (Match)</p>
                 <p className="text-3xl font-mono tabular-nums text-[#4ade80]">{MOCK_GAP_REPORT.consolidated_sales}</p>
              </div>
              <div className="border border-red-500/20 rounded-xl bg-red-950/20 p-6 text-center">
                 <p className="text-red-400/80 text-[10px] uppercase tracking-wider mb-2">Sem Match na Planilha</p>
                 <p className="text-3xl font-mono tabular-nums text-red-400">{MOCK_GAP_REPORT.gap_sales}</p>
              </div>
            </div>

            <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
               <div className="px-6 py-4 border-b border-white/[0.08] bg-[#050505]">
                  <h3 className="font-medium text-[#ededed]">Auditoria de Lacunas</h3>
                  <p className="text-white/40 text-sm mt-1">Pedidos que constam no ERP mas não vieram em nenhum upload.</p>
                </div>
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#050505] border-b border-white/5 text-white/40 text-[10px] uppercase tracking-wider">
                    <tr>
                      <th className="px-6 py-3 font-normal">Data ERP</th>
                      <th className="px-6 py-3 font-normal">Pedido ERP</th>
                      <th className="px-6 py-3 font-normal">ID Plataforma</th>
                      <th className="px-6 py-3 font-normal">Status ERP</th>
                      <th className="px-6 py-3 font-normal text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {MOCK_GAP_REPORT.items.map(row => (
                      <tr key={row.id} className="hover:bg-white/[0.02] transition-colors group">
                        <td className="px-6 py-3 text-white/50 tabular-nums">{row.data_erp}</td>
                        <td className="px-6 py-3 text-[#ededed] font-mono text-xs">{row.pedido_erp}</td>
                        <td className="px-6 py-3 text-white/40 font-mono text-xs">{row.pedido_mkp || "—"}</td>
                        <td className="px-6 py-3 text-white/50"><span className="bg-white/5 px-2 py-0.5 rounded text-xs">{row.status_erp}</span></td>
                        <td className="px-6 py-3 text-right tabular-nums text-[#ededed]">{fmt(row.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
            </div>
          </div>
        )}

        {innerTab === "summary" && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
             {MOCK_SUMMARY.marketplaces.map(mk => (
               <div key={mk.name} className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-6 hover:bg-white/[0.02] transition-colors">
                  <h3 className="text-[#ededed] font-medium mb-4">{mk.name}</h3>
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
        )}
      </div>
    </div>
  );
}
