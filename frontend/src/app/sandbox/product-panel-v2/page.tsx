"use client";

import React, { useState } from "react";
import {
  Package,
  Clock,
  Truck,
  MapPin,
  TrendingUp,
  AlertTriangle,
  Calculator,
  RotateCcw,
  BarChart3,
  Percent,
  DollarSign,
  ChevronRight,
  Info,
} from "lucide-react";
const formatBRL = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);

export default function ProductPanelV2Sandbox() {
  // Simulator State
  const [simPrice, setSimPrice] = useState(2499.0);
  const [simCost, setSimCost] = useState(1500.0);
  const simMargin = simPrice - simCost;
  const simMarginPct = (simMargin / simPrice) * 100;

  return (
    <div className="min-h-screen bg-slate-50/50 p-6 font-sans text-slate-900">
      <div className="max-w-7xl mx-auto space-y-6">
        
        {/* Header Section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Product Panel V2 (Pro Max)</h1>
            <p className="text-sm text-slate-500 mt-1">Exploração visual das novas funcionalidades sugeridas.</p>
          </div>
        </div>

        {/* TOP STRIP: Product + KPIs */}
        <div className="flex flex-col xl:flex-row bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {/* Product info */}
          <div className="flex items-center gap-5 px-8 py-6 xl:border-r border-slate-200 xl:w-[420px] shrink-0 bg-gradient-to-br from-white to-slate-50/50">
            <div className="w-20 h-20 shrink-0 rounded-2xl border border-slate-200 bg-white flex items-center justify-center overflow-hidden shadow-sm">
              <img src="https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=200&q=80" alt="Apple Watch" className="w-full h-full object-cover" />
            </div>
            <div className="flex flex-col gap-1.5 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900 tracking-tight leading-snug truncate">Apple Watch Series 9</h2>
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold uppercase tracking-widest">
                  <AlertTriangle className="w-3 h-3" />
                  Ruptura
                </span>
              </div>
              <span className="font-mono text-slate-500 text-[11px] tracking-widest uppercase">SKU: AW-S9-45MM-MID</span>
              <div className="flex flex-wrap gap-4 mt-2 text-xs">
                <span className="text-slate-600 flex items-center gap-1.5 font-medium">
                  <Package className="w-4 h-4 text-slate-400" />
                  45 un
                </span>
                <span className="text-red-600 flex items-center gap-1.5 font-semibold">
                  <Clock className="w-4 h-4 text-red-500" />
                  4 dias
                </span>
              </div>
            </div>
          </div>

          {/* KPI strip */}
          <div className="flex-1 flex flex-wrap items-center">
            {[
              { label: "Receita", value: "R$ 142.500,00", color: "text-slate-900", trend: "+12%" },
              { label: "Margem R$", value: "R$ 38.400,00", color: "text-emerald-600", trend: "+5%" },
              { label: "Margem %", value: "26.9%", color: "text-emerald-600", trend: "-1.2%" },
              { label: "Qtd Total", value: "57", color: "text-slate-700", trend: "+15%" },
              { label: "Pedidos", value: "55", color: "text-slate-700", trend: "+14%" },
              { label: "Ticket M.", value: "R$ 2.500,00", color: "text-slate-700", trend: "-2%" },
            ].map(({ label, value, color, trend }, i) => (
              <div key={label} className={`flex flex-col gap-1 px-6 py-5 border-b xl:border-b-0 xl:border-r border-slate-200 last:border-r-0 flex-1 min-w-[140px] hover:bg-slate-50 transition-colors`}>
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center justify-between">
                  {label}
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className={`font-mono text-lg font-bold tabular-nums ${color}`}>{value}</span>
                </div>
                <span className={`text-[10px] font-semibold ${trend.startsWith('+') ? 'text-emerald-500' : 'text-red-500'}`}>
                  {trend} vs mês ant.
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* MAIN GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* LEFT COLUMN (2/3) */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            
            {/* Chart Placeholder (Option A) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative overflow-hidden group">
              <div className="flex justify-between items-center mb-6 relative z-10">
                <span className="text-slate-800 text-sm font-bold uppercase tracking-widest font-mono flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-slate-400" />
                  Evolução de Vendas
                </span>
                <select className="text-xs border-none bg-slate-50 font-medium text-slate-600 rounded-lg py-1 px-2 outline-none cursor-pointer hover:bg-slate-100 transition-colors">
                  <option>Últimos 30 dias</option>
                  <option>Últimos 7 dias</option>
                </select>
              </div>
              <div className="h-64 flex items-center justify-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                <span className="text-sm font-medium text-slate-400 font-mono">Gráfico Principal (Já Implementado)</span>
              </div>
            </div>

            {/* Geographic Heatmap (Option A) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-0 overflow-hidden group hover:shadow-md transition-shadow">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-widest font-mono text-slate-800">Distribuição Geográfica</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Top cidades e impacto logístico</p>
                  </div>
                </div>
                <button className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1">
                  Ver Mapa Completo <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* List of top cities */}
                  <div className="space-y-5">
                    {[
                      { city: "São Paulo, SP", rev: 45000, pct: 31, freight: "R$ 15" },
                      { city: "Rio de Janeiro, RJ", rev: 28000, pct: 19, freight: "R$ 22" },
                      { city: "Belo Horizonte, MG", rev: 18000, pct: 12, freight: "R$ 18" },
                      { city: "Curitiba, PR", rev: 12000, pct: 8, freight: "R$ 20" },
                      { city: "Brasília, DF", rev: 9000, pct: 6, freight: "R$ 35" },
                    ].map((item, i) => (
                      <div key={i} className="flex items-center gap-4 group/item">
                        <span className="text-xs font-mono font-bold text-slate-300 w-4">{i + 1}</span>
                        <div className="flex-1">
                          <div className="flex justify-between items-baseline mb-1.5">
                            <span className="text-sm font-semibold text-slate-700">{item.city}</span>
                            <span className="text-xs font-mono font-medium text-slate-500">{formatBRL(item.rev)}</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div className="bg-indigo-500 h-full rounded-full transition-all duration-1000 ease-out" style={{ width: `${item.pct}%` }} />
                          </div>
                        </div>
                        <div className="flex flex-col items-end shrink-0 min-w-[60px] opacity-60 group-hover/item:opacity-100 transition-opacity">
                          <span className="text-[9px] uppercase tracking-widest font-bold text-slate-400">Frete Médio</span>
                          <span className="text-xs font-medium text-slate-600">{item.freight}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  
                  {/* Mini Insights */}
                  <div className="bg-slate-50 rounded-xl p-5 border border-slate-100 flex flex-col justify-center space-y-4">
                    <div className="flex gap-3 items-start">
                      <div className="mt-0.5 p-1.5 bg-white shadow-sm border border-slate-200 rounded-md text-amber-500">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-800">Alta Demanda no Nordeste</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">As buscas orgânicas na BA e PE subiram 40%, mas a conversão está baixa devido ao frete médio de R$ 65.</p>
                      </div>
                    </div>
                    <div className="flex gap-3 items-start">
                      <div className="mt-0.5 p-1.5 bg-white shadow-sm border border-slate-200 rounded-md text-emerald-500">
                        <Truck className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-sm font-semibold text-slate-800">Fulfillment Recomendado</h4>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">Otimize as vendas enviando 20 unidades para o CD do Mercado Livre em Cajamar (SP).</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

          </div>

          {/* RIGHT COLUMN (1/3) */}
          <div className="flex flex-col gap-6">

            {/* Stock Intelligence (Option B) */}
            <div className="bg-gradient-to-br from-red-500 to-rose-600 rounded-2xl border border-red-400/50 shadow-lg shadow-red-500/20 p-1 relative overflow-hidden text-white group">
              <div className="absolute top-0 right-0 p-4 opacity-20 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-500">
                <AlertTriangle className="w-24 h-24" />
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-6 relative z-10">
                <div className="flex items-center gap-2 mb-4">
                  <AlertTriangle className="w-5 h-5 text-red-100" />
                  <h3 className="text-xs font-bold uppercase tracking-widest font-mono text-red-50">Alerta de Ruptura</h3>
                </div>
                <div className="space-y-1 mb-5">
                  <span className="text-4xl font-black tracking-tight">4 Dias</span>
                  <p className="text-sm text-red-100 font-medium">Restam apenas 45 unidades</p>
                </div>
                
                <div className="bg-black/20 rounded-lg p-4 space-y-3">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-red-100/70">Velocidade de Venda</span>
                    <span>11 un / dia</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-red-100/70">Data de Falta Prevista</span>
                    <span>30/Jun</span>
                  </div>
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-red-100/70">Perda Estimada</span>
                    <span className="text-white">R$ 2.500 / dia</span>
                  </div>
                </div>
                
                <button className="w-full mt-4 bg-white text-red-600 hover:bg-red-50 font-bold text-sm py-3 rounded-lg shadow-sm transition-colors active:scale-[0.98]">
                  Criar Pedido de Compra
                </button>
              </div>
            </div>

            {/* Margin Simulator (Option C) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
                <div className="p-1.5 bg-blue-100 text-blue-600 rounded-md">
                  <Calculator className="w-4 h-4" />
                </div>
                <h3 className="text-xs font-bold uppercase tracking-widest font-mono text-slate-800">Simulador de Margem</h3>
              </div>
              
              <div className="p-5 space-y-6">
                {/* Sliders */}
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm font-semibold">
                      <span className="text-slate-600">Preço de Venda</span>
                      <span className="text-slate-900">{formatBRL(simPrice)}</span>
                    </div>
                    <input 
                      type="range" 
                      min="1000" max="4000" step="50" 
                      value={simPrice} 
                      onChange={(e) => setSimPrice(Number(e.target.value))}
                      className="w-full accent-blue-600"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-sm font-semibold">
                      <span className="text-slate-600">Custo Total (CMV + Taxas)</span>
                      <span className="text-slate-900">{formatBRL(simCost)}</span>
                    </div>
                    <input 
                      type="range" 
                      min="500" max="3500" step="50" 
                      value={simCost} 
                      onChange={(e) => setSimCost(Number(e.target.value))}
                      className="w-full accent-slate-400"
                    />
                  </div>
                </div>

                {/* Result Cards */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className={`p-4 rounded-xl border ${simMargin > 0 ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : 'bg-red-50 border-red-100 text-red-700'}`}>
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-70 block mb-1">Lucro Estimado</span>
                    <span className="text-lg font-bold">{formatBRL(simMargin)}</span>
                  </div>
                  <div className={`p-4 rounded-xl border ${simMarginPct > 15 ? 'bg-emerald-50 border-emerald-100 text-emerald-700' : simMarginPct > 0 ? 'bg-amber-50 border-amber-100 text-amber-700' : 'bg-red-50 border-red-100 text-red-700'}`}>
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-70 block mb-1">Margem %</span>
                    <span className="text-lg font-bold">{simMarginPct.toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quality / Returns (Option D) */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
              <div className="flex justify-between items-center mb-5">
                <div className="flex items-center gap-2 text-slate-800">
                  <RotateCcw className="w-4 h-4 text-slate-400" />
                  <h3 className="text-xs font-bold uppercase tracking-widest font-mono">Qualidade e Retornos</h3>
                </div>
                <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded-md text-[10px] font-bold">4.2% Tx. Devolução</span>
              </div>
              
              <div className="space-y-3">
                <p className="text-[11px] font-mono text-slate-400 uppercase tracking-widest font-semibold mb-2">Principais Motivos</p>
                {[
                  { reason: "Arrependimento", pct: 45, color: "bg-amber-500" },
                  { reason: "Tamanho / Incompatível", pct: 30, color: "bg-slate-400" },
                  { reason: "Defeito de Fabricação", pct: 25, color: "bg-red-400" },
                ].map((item, i) => (
                  <div key={i} className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs font-medium text-slate-700">
                      <span>{item.reason}</span>
                      <span>{item.pct}%</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5">
                      <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
