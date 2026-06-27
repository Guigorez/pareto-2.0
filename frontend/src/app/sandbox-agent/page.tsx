'use client'

import React, { useState } from 'react'
import { Bot, TrendingDown, CheckCircle2, Zap, CalendarIcon, AlertTriangle, MonitorSmartphone, Grid2X2 } from 'lucide-react'

const MOCK_REPORT = {
  status_conta: 'Crítico',
  analise_global: 'Hoje a conta não registrou nenhum gasto em Ads, resultando em ACOS e TACOS globais de 0%. Isso indica uma possível pausa nas campanhas ou falta de tração nos anúncios. É crucial investigar se as campanhas estão ativas e se há perda de relevância nos produtos.',
  analise_individual: [
    {
      produto: 'Kit Mixer Plástico (5010) - SHOPEE',
      leitura: 'Hoje não houve gasto nem pedidos Ads. O produto não gerou tração no dia.',
      acao_sugerida: 'Verificar se a campanha está ativa e ajustar estratégias de anúncio para aumentar a visibilidade.',
      metricas: {
        acos: '12.4%',
        tacos: '4.2%',
        ctr: '1.8%',
        margem: '22.0%'
      }
    },
    {
      produto: 'Air Fryer 4,5 litros Analógica (5016) - SHOPEE',
      leitura: 'Nenhum gasto ou pedido Ads registrado hoje. Performance nula no dia.',
      acao_sugerida: 'Avaliar a relevância do anúncio e considerar ajustes no targeting ou criativos.',
      metricas: {
        acos: '0.0%',
        tacos: '0.0%',
        ctr: '0.0%',
        margem: '18.5%'
      }
    }
  ]
}

function MetricBadge({ label, value }: { label: string, value: string }) {
  return (
    <div className="flex flex-col bg-white/[0.02] border border-white/[0.05] rounded-lg px-3 py-1.5 min-w-[70px]">
      <span className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5">{label}</span>
      <span className="text-[#ededed] font-mono text-[11px] font-bold">{value}</span>
    </div>
  )
}

function NeoDashboardA() {
  // A original Option 3 (Neo Dashboard com Sidebar na Esquerda)
  return (
    <div className="bg-[#0a0a0a] border border-white/[0.08] rounded-3xl overflow-hidden p-8 space-y-6 font-sans shadow-2xl animate-in fade-in duration-700">
      {/* Header Compacto */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Bot className="w-8 h-8 text-[#ededed] opacity-80" />
          <div>
            <h2 className="text-2xl font-bold text-[#ededed] tracking-tight">Guilhermina Megatron</h2>
            <p className="text-white/40 text-sm mt-0.5">Analista de Tráfego Pago</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-white/40 text-sm font-mono tracking-widest bg-black px-4 py-2 rounded-lg border border-white/5">25 DE JUNHO</div>
          <button className="flex items-center gap-2 bg-[#ededed] text-black px-5 py-2.5 rounded-lg hover:bg-white transition-colors text-sm font-semibold shadow-lg">
            Rodar Análise
          </button>
        </div>
      </div>

      <div className="h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent my-8" />

      {/* Grid de Conteúdo */}
      <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
        
        {/* Sidebar Status */}
        <div className="border border-rose-500/20 bg-[#050505] rounded-2xl p-6 relative overflow-hidden h-fit">
          <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[60px] opacity-10 pointer-events-none bg-rose-500" />
          <div className="flex flex-col gap-4 relative z-10">
             <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
                <span className="text-rose-400 text-[10px] uppercase tracking-wider font-bold">Crítico</span>
             </div>
             <p className="text-[#ededed] text-sm leading-relaxed">{MOCK_REPORT.analise_global}</p>
          </div>
        </div>

        {/* Lista de Produtos */}
        <div className="border border-white/[0.08] bg-[#050505] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.05]">
             <span className="text-white/40 text-[10px] uppercase tracking-wider">Detalhamento por Produto (Visão Diária)</span>
          </div>
          <div className="divide-y divide-white/[0.05]">
            {MOCK_REPORT.analise_individual.map((item, idx) => (
              <div key={idx} className="p-6 hover:bg-black/50 transition-colors flex flex-col gap-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.03] pb-4">
                   <h3 className="text-[#ededed] text-[14px] font-medium leading-tight max-w-[50%]">{item.produto}</h3>
                   <div className="flex gap-1">
                      <MetricBadge label="ACOS" value={item.metricas.acos} />
                      <MetricBadge label="TACOS" value={item.metricas.tacos} />
                      <MetricBadge label="CTR" value={item.metricas.ctr} />
                      <MetricBadge label="MARGEM" value={item.metricas.margem} />
                   </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div>
                     <span className="block text-white/30 text-[10px] uppercase tracking-wider mb-2">Leitura</span>
                     <p className="text-white/60 text-[13px] leading-relaxed">{item.leitura}</p>
                   </div>
                   <div>
                     <span className="block text-white/30 text-[10px] uppercase tracking-wider mb-2">Ação Sugerida</span>
                     <div className="flex items-start gap-2">
                       <CheckCircle2 className="w-4 h-4 text-[#4ade80] shrink-0 mt-0.5" />
                       <p className="text-[#ededed] text-[13px] leading-relaxed">{item.acao_sugerida}</p>
                     </div>
                   </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  )
}

function NeoDashboardB() {
  // Variação 2 do Neo Dashboard: Layout fluido, Sidebar na direita, cards de produtos soltos.
  return (
    <div className="bg-[#000000] border border-white/[0.08] rounded-3xl p-8 space-y-8 font-sans shadow-2xl animate-in fade-in duration-700">
      {/* Header Fundo Escuro Absoluto */}
      <div className="flex items-center justify-between bg-[#0a0a0a] border border-white/[0.08] p-4 px-6 rounded-2xl">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center">
            <Bot className="w-5 h-5 text-[#ededed]" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#ededed] tracking-tight">Guilhermina Megatron</h2>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-white/40 text-sm font-mono tracking-widest bg-transparent">25 DE JUNHO</div>
          <button className="flex items-center gap-2 bg-[#ededed] text-black px-6 py-2 rounded-xl hover:bg-white transition-colors text-sm font-bold shadow-[0_0_15px_rgba(255,255,255,0.1)]">
            Rodar Análise
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8">
        
        {/* Lista de Produtos (Solta, sem container grande abraçando tudo) */}
        <div className="space-y-4">
          <div className="px-2">
             <span className="text-white/40 text-[10px] uppercase tracking-wider font-semibold">Detalhamento por Produto</span>
          </div>
          {MOCK_REPORT.analise_individual.map((item, idx) => (
            <div key={idx} className="bg-[#0a0a0a] border border-white/[0.05] rounded-2xl p-6 hover:border-white/[0.12] transition-colors flex flex-col gap-5 shadow-lg">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                 <div className="flex items-center gap-3">
                   <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
                   <h3 className="text-[#ededed] text-[15px] font-medium leading-tight max-w-[400px]">{item.produto}</h3>
                 </div>
                 <div className="flex gap-1.5 flex-wrap">
                    <MetricBadge label="ACOS" value={item.metricas.acos} />
                    <MetricBadge label="TACOS" value={item.metricas.tacos} />
                    <MetricBadge label="CTR" value={item.metricas.ctr} />
                    <MetricBadge label="MARGEM" value={item.metricas.margem} />
                 </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4 border-t border-white/[0.03]">
                 <div>
                   <span className="block text-white/30 text-[10px] uppercase tracking-wider mb-2">Leitura</span>
                   <p className="text-white/60 text-[13px] leading-relaxed">{item.leitura}</p>
                 </div>
                 <div>
                   <span className="block text-white/30 text-[10px] uppercase tracking-wider mb-2">Ação Sugerida</span>
                   <div className="flex items-start gap-2">
                     <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                     <p className="text-[#ededed] text-[13px] leading-relaxed">{item.acao_sugerida}</p>
                   </div>
                 </div>
              </div>
            </div>
          ))}
        </div>

        {/* Sidebar Status (Na Direita) */}
        <div className="bg-rose-500/5 border border-rose-500/20 rounded-2xl p-6 h-fit relative">
          <div className="flex flex-col gap-4 relative z-10">
             <div className="flex items-center gap-2 mb-2">
                <AlertTriangle className="w-5 h-5 text-rose-500" />
                <span className="text-rose-500 text-[10px] uppercase tracking-wider font-bold">Status Crítico</span>
             </div>
             <p className="text-rose-100/80 text-[13px] leading-relaxed">{MOCK_REPORT.analise_global}</p>
          </div>
        </div>

      </div>
    </div>
  )
}

function BentoBoxA() {
  // A original Option 4 (Dashboard com Grid Bento 3 colunas)
  return (
    <div className="bg-[#000000] p-4 space-y-6 font-sans animate-in fade-in duration-700">
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 bg-[#0a0a0a] border border-white/[0.08] p-4 rounded-2xl">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
            <Bot className="w-5 h-5 text-[#ededed]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#ededed]">Guilhermina Megatron</h2>
            <p className="text-white/40 text-[11px] uppercase tracking-wider">Analista de Tráfego</p>
          </div>
        </div>
        <button className="w-full md:w-auto flex items-center justify-center gap-2 bg-[#ededed] text-black px-6 py-2.5 rounded-xl hover:bg-white transition-all text-sm font-bold">
          <Zap className="w-4 h-4 fill-black" />
          Executar Análise
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Status Card (Col-span-1) */}
        <div className="col-span-1 bg-gradient-to-b from-rose-500/10 to-[#0a0a0a] border border-rose-500/20 rounded-3xl p-8 flex flex-col justify-between shadow-xl">
          <div className="flex items-center justify-between mb-8">
             <div className="w-12 h-12 bg-rose-500/20 rounded-2xl flex items-center justify-center border border-rose-500/30">
               <AlertTriangle className="w-6 h-6 text-rose-500" />
             </div>
             <span className="text-rose-400 text-[10px] uppercase tracking-widest font-bold bg-rose-500/10 px-3 py-1 rounded-full border border-rose-500/20">Crítico</span>
          </div>
          <div>
            <h3 className="text-[#ededed] text-xl font-bold mb-3 tracking-tight">Alerta Geral</h3>
            <p className="text-white/60 text-sm leading-relaxed">{MOCK_REPORT.analise_global}</p>
          </div>
        </div>

        {/* Produtos Grid (Col-span-2) */}
        <div className="col-span-1 md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-6">
          {MOCK_REPORT.analise_individual.map((item, idx) => (
            <div key={idx} className="bg-[#0a0a0a] border border-white/[0.08] rounded-3xl p-6 hover:bg-white/[0.02] transition-colors flex flex-col justify-between shadow-lg">
              <div>
                <h4 className="text-[#ededed] text-sm font-semibold mb-4 leading-snug h-10 line-clamp-2">{item.produto}</h4>
                <div className="grid grid-cols-2 gap-2 mb-6">
                  <div className="bg-black border border-white/5 p-2.5 rounded-xl flex flex-col items-center justify-center">
                    <span className="text-white/30 text-[9px] uppercase tracking-widest mb-1">ACOS</span>
                    <span className="text-[#ededed] font-mono text-sm font-bold">{item.metricas.acos}</span>
                  </div>
                  <div className="bg-black border border-white/5 p-2.5 rounded-xl flex flex-col items-center justify-center">
                    <span className="text-white/30 text-[9px] uppercase tracking-widest mb-1">TACOS</span>
                    <span className="text-[#ededed] font-mono text-sm font-bold">{item.metricas.tacos}</span>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <p className="text-white/50 text-[12px] leading-relaxed italic border-l-2 border-white/10 pl-3">"{item.leitura}"</p>
                <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-xl flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="text-emerald-400/90 text-[12px] leading-relaxed font-medium">{item.acao_sugerida}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function BentoBoxB() {
  // Variação 2 do Bento Box: Header Status ocupa toda a largura (horizontal banner), Produtos logo abaixo.
  return (
    <div className="bg-[#000000] p-4 space-y-4 font-sans animate-in fade-in duration-700">
      <div className="flex items-center justify-between bg-black px-2 py-4">
        <div className="flex items-center gap-3">
           <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
             <Bot className="w-4 h-4 text-emerald-400" />
           </div>
           <h2 className="text-[#ededed] font-bold text-lg">Guilhermina.AI</h2>
        </div>
        <button className="bg-white/10 text-white px-5 py-2 rounded-lg text-sm hover:bg-white/20 transition-colors font-semibold">
           Rodar Análise (25 Jun)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Banner Horizontal Status (col-span-full) */}
        <div className="col-span-1 md:col-span-3 bg-gradient-to-r from-rose-500/20 via-[#0a0a0a] to-[#0a0a0a] border border-rose-500/20 rounded-2xl p-6 flex items-center gap-6 shadow-xl">
           <div className="w-14 h-14 bg-rose-500/20 rounded-full flex items-center justify-center shrink-0 border border-rose-500/30 shadow-[0_0_20px_rgba(244,63,94,0.3)]">
             <AlertTriangle className="w-7 h-7 text-rose-500" />
           </div>
           <div>
             <div className="flex items-center gap-3 mb-1">
               <h3 className="text-rose-400 text-lg font-bold tracking-tight">Status Crítico</h3>
               <span className="bg-rose-500/10 text-rose-400 text-[10px] px-2 py-0.5 rounded-full border border-rose-500/20 font-bold uppercase">ALERTA</span>
             </div>
             <p className="text-white/70 text-sm leading-relaxed max-w-4xl">{MOCK_REPORT.analise_global}</p>
           </div>
        </div>

        {/* Produtos em 3 colunas, flexiveis se houver 2 */}
        {MOCK_REPORT.analise_individual.map((item, idx) => (
          <div key={idx} className="col-span-1 bg-[#0a0a0a] border border-white/[0.08] rounded-2xl p-6 hover:-translate-y-1 transition-transform flex flex-col justify-between h-full shadow-lg">
            <div>
              <div className="flex justify-between items-start mb-4 gap-4">
                 <h4 className="text-[#ededed] text-[13px] font-semibold leading-snug">{item.produto}</h4>
                 <div className="bg-emerald-500/10 w-6 h-6 rounded-full flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                 </div>
              </div>

              {/* Badges de Metricas Compactas Inline */}
              <div className="flex flex-wrap gap-2 mb-6">
                <span className="bg-black border border-white/5 px-2 py-1 text-[10px] text-white/60 rounded-md font-mono"><span className="text-white/30 mr-1">ACOS</span>{item.metricas.acos}</span>
                <span className="bg-black border border-white/5 px-2 py-1 text-[10px] text-white/60 rounded-md font-mono"><span className="text-white/30 mr-1">TACOS</span>{item.metricas.tacos}</span>
                <span className="bg-black border border-white/5 px-2 py-1 text-[10px] text-white/60 rounded-md font-mono"><span className="text-white/30 mr-1">CTR</span>{item.metricas.ctr}</span>
              </div>
              
              <div className="space-y-3">
                 <div>
                   <span className="text-white/30 text-[9px] uppercase tracking-wider block mb-1">Leitura</span>
                   <p className="text-white/50 text-[12px] leading-relaxed line-clamp-3">{item.leitura}</p>
                 </div>
                 <div>
                   <span className="text-white/30 text-[9px] uppercase tracking-wider block mb-1">Ação Sugerida</span>
                   <p className="text-emerald-400/90 text-[12px] leading-relaxed font-medium line-clamp-3">{item.acao_sugerida}</p>
                 </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function SandboxAgentPage() {
  const [activeTab, setActiveTab] = useState(1);

  return (
    <div className="bg-[#000000] min-h-screen text-[#ededed] p-12">
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-12">
          <h1 className="text-3xl font-sans font-bold text-white mb-2 tracking-tight">Sandbox Visual</h1>
          <p className="text-white/50">Variações do Neo Dashboard e Bento Box (Vercel Design System)</p>
        </div>

        {/* Custom Tabs */}
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-[#0a0a0a] border border-white/[0.08] rounded-xl w-fit mb-8 shadow-2xl">
          <button 
            onClick={() => setActiveTab(1)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 1 ? 'bg-[#222] text-white shadow-md' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.02]'}`}
          >
            <MonitorSmartphone className="w-4 h-4" />
            Neo Dashboard A (Clássico)
          </button>
          <button 
            onClick={() => setActiveTab(2)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 2 ? 'bg-[#222] text-white shadow-md' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.02]'}`}
          >
            <MonitorSmartphone className="w-4 h-4" />
            Neo Dashboard B (Sidebar Dir.)
          </button>
          <div className="w-[1px] h-6 bg-white/10 mx-2" />
          <button 
            onClick={() => setActiveTab(3)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 3 ? 'bg-[#222] text-white shadow-md' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.02]'}`}
          >
            <Grid2X2 className="w-4 h-4" />
            Bento Box A (Clássico)
          </button>
          <button 
            onClick={() => setActiveTab(4)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${activeTab === 4 ? 'bg-[#222] text-white shadow-md' : 'text-white/50 hover:text-white/80 hover:bg-white/[0.02]'}`}
          >
            <Grid2X2 className="w-4 h-4" />
            Bento Box B (Banner Horizontal)
          </button>
        </div>

        {/* Content */}
        <div>
          {activeTab === 1 && <NeoDashboardA />}
          {activeTab === 2 && <NeoDashboardB />}
          {activeTab === 3 && <BentoBoxA />}
          {activeTab === 4 && <BentoBoxB />}
        </div>
      </div>
    </div>
  )
}
