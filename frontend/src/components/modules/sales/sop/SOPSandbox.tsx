"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, AlertCircle, CheckCircle2, AlertTriangle, Layers, Eye, ShieldAlert, LayoutGrid, Sliders, ArrowDown, ArrowUp, ShoppingCart, Target, TrendingUp, Package, ChevronRight, Filter, SplitSquareVertical, BarChart3, PanelRightOpen, Table2, Layers3 } from "lucide-react";
import { cn } from "@/lib/utils";

// Dummy data for Air Fryer line
const MOCK_PRODUCTS = [
  { id: 1, sku: "5018", name: "Mini Air Fryer 2L RA220M 800W - 127V" },
  { id: 2, sku: "5019", name: "Mini Air Fryer 2L RA220M 800W - 220V" },
  { id: 3, sku: "5012", name: "Air Fryer 2.5L RA311M 1000W - 127V" },
  { id: 4, sku: "5013", name: "Air Fryer 2.5L RA311M 1000W - 220V" },
  { id: 5, sku: "5002", name: "Air Fryer 4.5L Digital RA430DV - 127V" },
  { id: 6, sku: "5003", name: "Air Fryer 4.5L Digital RA430DV - 220V" },
  { id: 7, sku: "5016", name: "Air Fryer 4.5L Analógica RA430M - 127V" },
  { id: 8, sku: "5017", name: "Air Fryer 4.5L Analógica RA430M - 220V" },
  { id: 9, sku: "5014", name: "Air Fryer 8L RA861D 1800W - 127V" },
  { id: 10, sku: "5015", name: "Air Fryer 8L RA861D 1800W - 220V" },
];

const MOCK_MONTHS = [
  { year: 2027, name: "Fevereiro de 2027" },
  { year: 2027, name: "Março de 2027" },
  { year: 2027, name: "Abril de 2027" },
  { year: 2027, name: "Maio de 2027" },
  { year: 2027, name: "Junho de 2027" },
];

const MOCK_MATRIX: Record<number, Record<number, { meta: number; proj: number; estoque: number; compras: number }>> = {
  1: {
    0: { meta: 0, proj: 250, estoque: 359, compras: 0 },
    1: { meta: 300, proj: 300, estoque: 109, compras: 0 },
    2: { meta: 300, proj: 300, estoque: 759, compras: 950 },
    3: { meta: 300, proj: 300, estoque: 459, compras: 0 },
    4: { meta: 300, proj: 300, estoque: 159, compras: 0 },
  },
  2: {
    0: { meta: 0, proj: 250, estoque: 527, compras: 0 },
    1: { meta: 300, proj: 300, estoque: 277, compras: 0 },
    2: { meta: 300, proj: 300, estoque: 927, compras: 950 },
    3: { meta: 300, proj: 300, estoque: 627, compras: 0 },
    4: { meta: 300, proj: 300, estoque: 327, compras: 0 },
  },
  3: {
    0: { meta: 0, proj: 150, estoque: -407, compras: 0 },
    1: { meta: 150, proj: 150, estoque: -557, compras: 0 },
    2: { meta: 150, proj: 150, estoque: 73, compras: 780 },
    3: { meta: 150, proj: 200, estoque: -77, compras: 0 },
    4: { meta: 200, proj: 200, estoque: 403, compras: 680 },
  },
  4: {
    0: { meta: 0, proj: 150, estoque: -182, compras: 0 },
    1: { meta: 150, proj: 150, estoque: -332, compras: 0 },
    2: { meta: 150, proj: 150, estoque: 298, compras: 780 },
    3: { meta: 200, proj: 200, estoque: 148, compras: 0 },
    4: { meta: 200, proj: 200, estoque: 368, compras: 420 },
  },
  5: {
    0: { meta: 0, proj: 120, estoque: 1272, compras: 0 },
    1: { meta: 120, proj: 120, estoque: 1152, compras: 0 },
    2: { meta: 120, proj: 120, estoque: 1032, compras: 0 },
    3: { meta: 120, proj: 120, estoque: 912, compras: 0 },
    4: { meta: 120, proj: 120, estoque: 792, compras: 0 },
  },
  6: {
    0: { meta: 0, proj: 120, estoque: 1137, compras: 0 },
    1: { meta: 120, proj: 120, estoque: 1017, compras: 0 },
    2: { meta: 120, proj: 120, estoque: 897, compras: 0 },
    3: { meta: 120, proj: 120, estoque: 777, compras: 0 },
    4: { meta: 120, proj: 120, estoque: 657, compras: 0 },
  },
  7: {
    0: { meta: 0, proj: 280, estoque: -48, compras: 0 },
    1: { meta: 280, proj: 280, estoque: 647, compras: 975 },
    2: { meta: 280, proj: 280, estoque: 367, compras: 0 },
    3: { meta: 280, proj: 280, estoque: 87, compras: 0 },
    4: { meta: 280, proj: 280, estoque: 782, compras: 975 },
  },
  8: {
    0: { meta: 0, proj: 320, estoque: 71, compras: 0 },
    1: { meta: 320, proj: 320, estoque: 726, compras: 975 },
    2: { meta: 320, proj: 320, estoque: 406, compras: 0 },
    3: { meta: 320, proj: 320, estoque: 86, compras: 0 },
    4: { meta: 320, proj: 320, estoque: 741, compras: 975 },
  },
  9: {
    0: { meta: 0, proj: 300, estoque: 542, compras: 621 },
    1: { meta: 300, proj: 300, estoque: 242, compras: 0 },
    2: { meta: 300, proj: 300, estoque: 563, compras: 621 },
    3: { meta: 300, proj: 300, estoque: 263, compras: 0 },
    4: { meta: 300, proj: 300, estoque: 584, compras: 621 },
  },
  10: {
    0: { meta: 0, proj: 300, estoque: 534, compras: 621 },
    1: { meta: 300, proj: 300, estoque: 234, compras: 0 },
    2: { meta: 300, proj: 300, estoque: 555, compras: 621 },
    3: { meta: 300, proj: 300, estoque: 255, compras: 0 },
    4: { meta: 300, proj: 300, estoque: 576, compras: 621 },
  },
};

const NEW_PARADIGMS = [
  {
    id: 1,
    name: "1. Abas por Métrica Única (Focus Mode)",
    badge: "ULTRA LIMPO",
    desc: "A tabela mostra APENAS UMA MÉTRICA por vez (ex: só Estoque, ou só Metas). Elimina 100% da poluição visual e permite alternar em 1 clique!",
  },
  {
    id: 2,
    name: "2. Visual Timeline Gantt/Heatmap (Barra de Saúde)",
    badge: "VISUAL IMPACT",
    desc: "Substitui tabelas numéricas densas por uma barra contínua de saúde por mês. Passar o mouse exibe a ficha completa.",
  },
  {
    id: 3,
    name: "3. Assistente de Compras & Sugestões (Action Center)",
    badge: "FOCO EM DECISÃO",
    desc: "Em vez de mostrar todos os meses, mostra um painel focado nas ações de COMPRA exigidas com data de ruptura e sugestão.",
  },
  {
    id: 4,
    name: "4. Visão Split-Screen (Lista + Painel de Detalhes Lateral)",
    badge: "DASHBOARD MODERN",
    desc: "Lista de produtos limpa à esquerda. Ao clicar em um produto, o painel lateral abre com gráficos e curva de estoque em alta definição.",
  },
  {
    id: 5,
    name: "5. Matriz Empilhada de Célula Única (Stacked Cell Matrix)",
    badge: "1 COLUNA POR MÊS",
    desc: "Apenas 1 coluna por mês. Cada célula empilha os números em formato compacto elegante (Estoque no topo, Meta e Compras abaixo).",
  },
  {
    id: 6,
    name: "6. Estilo Excel Premium 365 (Numbers / Minimalist Grid)",
    badge: "CLÁSSICO REFINADO",
    desc: "Visual inspirado no Apple Numbers e Excel 365 Pro: grade ultrafina, números alinhados em monospace e cores sutis em tons pastéis de cinza.",
  },
];

export default function SOPSandbox() {
  const [selectedParadigm, setSelectedParadigm] = useState(1);

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 p-6 font-sans">
      {/* Top Bar */}
      <div className="max-w-7xl mx-auto mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Link 
              href="/vendas/planejamento" 
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center gap-1.5">
              <Sparkles className="w-3 h-3" /> Sandbox 3.0 — Novas Abordagens
            </span>
            <h1 className="text-xl font-bold tracking-tight text-white">S&OP Design Lab — 6 Paradigmas Inéditos</h1>
          </div>
          <p className="text-xs text-slate-400">
            Conceitos criados do zero focados em eliminação de ruído, clareza executiva e tomada de decisão rápida.
          </p>
        </div>

        {/* Paradigm Select Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {NEW_PARADIGMS.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedParadigm(p.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5",
                selectedParadigm === p.id
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/25 ring-2 ring-blue-400/30"
                  : "bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-700/50"
              )}
            >
              <span>{p.id}. {p.name.split(" ")[1]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Description Banner */}
      <div className="max-w-7xl mx-auto mb-6 bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-white">{NEW_PARADIGMS.find(p => p.id === selectedParadigm)?.name}</h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
                {NEW_PARADIGMS.find(p => p.id === selectedParadigm)?.badge}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              {NEW_PARADIGMS.find(p => p.id === selectedParadigm)?.desc}
            </p>
          </div>
        </div>
      </div>

      {/* Main Sandbox Render Area */}
      <div className="max-w-7xl mx-auto bg-[#0b0e17] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100 p-1">
        {selectedParadigm === 1 && <Paradigm1SingleMetricTabs />}
        {selectedParadigm === 2 && <Paradigm2TimelineGantt />}
        {selectedParadigm === 3 && <Paradigm3PurchaseAssistant />}
        {selectedParadigm === 4 && <Paradigm4SplitScreenDashboard />}
        {selectedParadigm === 5 && <Paradigm5StackedCellMatrix />}
        {selectedParadigm === 6 && <Paradigm6ExcelPremium />}
      </div>

      {/* Selector Cards Footer */}
      <div className="max-w-7xl mx-auto mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
        {NEW_PARADIGMS.map((p) => (
          <div 
            key={p.id}
            onClick={() => setSelectedParadigm(p.id)}
            className={cn(
              "p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between",
              selectedParadigm === p.id 
                ? "bg-slate-900 border-blue-500 shadow-xl ring-1 ring-blue-500/50" 
                : "bg-slate-900/40 border-slate-800 hover:border-slate-700 hover:bg-slate-900/80"
            )}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Paradigma 0{p.id}</span>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                  {p.badge}
                </span>
              </div>
              <h3 className="text-sm font-bold text-white mb-1">{p.name.split(". ")[1]}</h3>
              <p className="text-xs text-slate-400 leading-relaxed">{p.desc}</p>
            </div>
            <button className={cn(
              "mt-4 text-xs font-semibold py-1.5 px-3 rounded-lg w-full transition-colors text-center",
              selectedParadigm === p.id ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
            )}>
              {selectedParadigm === p.id ? "Visualizando Agora" : "Ver Este Layout"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================================
   PARADIGMA 1: Abas por Métrica Única (Focus Mode)
   ========================================================================= */
function Paradigm1SingleMetricTabs() {
  const [activeTab, setActiveTab] = useState<'estoque' | 'meta' | 'compras' | 'proj'>('estoque');

  return (
    <div className="p-3">
      {/* Metric Mode Selector Bar */}
      <div className="mb-4 flex items-center justify-between bg-slate-950 p-2 rounded-xl border border-slate-800">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('estoque')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2",
              activeTab === 'estoque' ? "bg-blue-600 text-white shadow-lg" : "bg-slate-900 text-slate-400 hover:text-white"
            )}
          >
            <Package className="w-4 h-4" /> 📦 ESTOQUE FINAL
          </button>
          <button
            onClick={() => setActiveTab('meta')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2",
              activeTab === 'meta' ? "bg-blue-600 text-white shadow-lg" : "bg-slate-900 text-slate-400 hover:text-white"
            )}
          >
            <Target className="w-4 h-4" /> 🎯 METAS DE VENDA
          </button>
          <button
            onClick={() => setActiveTab('compras')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2",
              activeTab === 'compras' ? "bg-blue-600 text-white shadow-lg" : "bg-slate-900 text-slate-400 hover:text-white"
            )}
          >
            <ShoppingCart className="w-4 h-4" /> 🛒 COMPRAS PLANEJADAS
          </button>
          <button
            onClick={() => setActiveTab('proj')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2",
              activeTab === 'proj' ? "bg-blue-600 text-white shadow-lg" : "bg-slate-900 text-slate-400 hover:text-white"
            )}
          >
            <TrendingUp className="w-4 h-4" /> 📈 PROJEÇÃO (RUN-RATE)
          </button>
        </div>

        <span className="text-xs text-slate-400 font-mono pr-2">
          Visualizando: <b className="text-white uppercase">{activeTab}</b> (1 Métrica por Célula)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs font-mono">
          <thead>
            <tr className="bg-slate-950 text-slate-300 border-b border-slate-800">
              <th className="px-4 py-3 text-left font-bold min-w-[280px] sticky left-0 bg-slate-950 z-10 border-r border-slate-800 text-white">
                PRODUTO / SKU
              </th>
              {MOCK_MONTHS.map((m, idx) => (
                <th key={idx} className="px-4 py-3 text-center font-bold text-slate-100 min-w-[130px] border-r border-slate-800">
                  {m.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {MOCK_PRODUCTS.map((p) => (
              <tr key={p.id} className="hover:bg-slate-900/60 transition-colors">
                <td className="px-4 py-3 font-sans font-medium text-slate-200 sticky left-0 bg-[#0b0e17] z-10 border-r border-slate-800">
                  <div className="truncate w-64">{p.name}</div>
                  <div className="text-[10px] text-slate-500 font-mono">{p.sku}</div>
                </td>
                {MOCK_MONTHS.map((_, mIdx) => {
                  const data = MOCK_MATRIX[p.id][mIdx];
                  const isRed = data.estoque < data.meta || data.estoque < 0;

                  return (
                    <td key={mIdx} className="px-4 py-3 text-center border-r border-slate-800/60">
                      {activeTab === 'estoque' && (
                        <span className={cn(
                          "px-2.5 py-1 rounded text-xs font-bold inline-block min-w-[60px]",
                          isRed ? "bg-rose-500/20 text-rose-400 border border-rose-500/40" : "text-emerald-400 bg-emerald-500/10"
                        )}>
                          {data.estoque}
                        </span>
                      )}

                      {activeTab === 'meta' && (
                        <span className="font-bold text-white text-xs bg-slate-900 px-2 py-1 rounded border border-slate-800">
                          {data.meta || '-'}
                        </span>
                      )}

                      {activeTab === 'compras' && (
                        <span className={cn(
                          "font-bold text-xs px-2 py-1 rounded",
                          data.compras > 0 ? "bg-blue-500/20 text-blue-400 border border-blue-500/30" : "text-slate-600"
                        )}>
                          {data.compras > 0 ? data.compras : '-'}
                        </span>
                      )}

                      {activeTab === 'proj' && (
                        <span className="text-slate-400">
                          {data.proj}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================================
   PARADIGMA 2: Visual Timeline Gantt/Heatmap (Barra de Saúde por Produto)
   ========================================================================= */
function Paradigm2TimelineGantt() {
  return (
    <div className="p-4 space-y-3 font-sans">
      <div className="text-xs text-slate-400 mb-2 flex items-center gap-2">
        <BarChart3 className="w-4 h-4 text-blue-400" />
        <span>Linha do Tempo Visual de Saúde do Estoque (Meses):</span>
      </div>

      {MOCK_PRODUCTS.map((p) => {
        return (
          <div key={p.id} className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-slate-700 transition-colors">
            {/* Product Title */}
            <div className="min-w-[260px]">
              <h4 className="text-xs font-bold text-white truncate">{p.name}</h4>
              <span className="text-[10px] font-mono text-slate-500">SKU: {p.sku}</span>
            </div>

            {/* Timeline Segmented Bar */}
            <div className="flex-1 grid grid-cols-5 gap-2">
              {MOCK_MONTHS.map((m, mIdx) => {
                const data = MOCK_MATRIX[p.id][mIdx];
                const isRed = data.estoque < data.meta || data.estoque < 0;
                const isYellow = !isRed && data.estoque < data.meta * 1.3 && data.meta > 0;

                return (
                  <div 
                    key={mIdx}
                    className={cn(
                      "p-2 rounded-lg border flex flex-col justify-between transition-all group relative cursor-pointer",
                      isRed && "bg-rose-950/30 border-rose-500/50 hover:bg-rose-950/50",
                      isYellow && "bg-amber-950/30 border-amber-500/50 hover:bg-amber-950/50",
                      !isRed && !isYellow && "bg-slate-900 border-slate-800 hover:bg-slate-800"
                    )}
                  >
                    <div className="flex justify-between items-center text-[10px] text-slate-400 font-bold mb-1">
                      <span>{m.name.split(" de ")[0]}</span>
                      {data.compras > 0 && <span className="text-blue-400 font-mono">🛒{data.compras}</span>}
                    </div>

                    <div className="flex items-center justify-between font-mono">
                      <span className="text-[10px] text-slate-500">Estoque:</span>
                      <span className={cn(
                        "text-xs font-bold",
                        isRed && "text-rose-400",
                        isYellow && "text-amber-300",
                        !isRed && !isYellow && "text-emerald-400"
                      )}>
                        {data.estoque}
                      </span>
                    </div>

                    {/* Visual Segment Pill Bar */}
                    <div className="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
                      <div 
                        className={cn(
                          "h-full rounded-full transition-all",
                          isRed && "bg-rose-500 w-full animate-pulse",
                          isYellow && "bg-amber-400 w-3/4",
                          !isRed && !isYellow && "bg-emerald-500 w-full"
                        )} 
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* =========================================================================
   PARADIGMA 3: Assistente de Compras & Sugestão (Action Center)
   ========================================================================= */
function Paradigm3PurchaseAssistant() {
  return (
    <div className="p-4 space-y-4 font-sans">
      <div className="bg-blue-950/40 border border-blue-500/30 rounded-xl p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/20 text-blue-400 rounded-xl">
            <ShoppingCart className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Central de Sugestão de Compras (S&OP Inteligente)</h3>
            <p className="text-xs text-slate-400">O sistema calcula exatamente quando e quanto comprar para cada SKU sem poluição de tabelas.</p>
          </div>
        </div>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-blue-500 transition-colors shadow-lg">
          Gerar Pedido em Lote
        </button>
      </div>

      <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-900 text-slate-300 border-b border-slate-800 text-[11px] uppercase">
              <th className="px-4 py-3 text-left font-bold">Produto / SKU</th>
              <th className="px-4 py-3 text-center font-bold">Estoque Atual</th>
              <th className="px-4 py-3 text-center font-bold">Mês da Ruptura</th>
              <th className="px-4 py-3 text-center font-bold text-amber-400">Meta do Mês</th>
              <th className="px-4 py-3 text-center font-bold text-blue-400">Compra Sugerida</th>
              <th className="px-4 py-3 text-center font-bold">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 font-mono">
            {MOCK_PRODUCTS.slice(0, 6).map((p) => {
              const ruptureMonthIdx = MOCK_MONTHS.findIndex((_, mIdx) => MOCK_MATRIX[p.id][mIdx].estoque < MOCK_MATRIX[p.id][mIdx].meta);
              const hasRupture = ruptureMonthIdx !== -1;
              const monthData = hasRupture ? MOCK_MATRIX[p.id][ruptureMonthIdx] : MOCK_MATRIX[p.id][0];

              return (
                <tr key={p.id} className="hover:bg-slate-900/60 transition-colors">
                  <td className="px-4 py-3 font-sans font-medium text-slate-200">
                    <div className="truncate w-64 font-bold">{p.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{p.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-slate-300">
                    {MOCK_MATRIX[p.id][0].estoque} un
                  </td>
                  <td className="px-4 py-3 text-center font-sans font-bold">
                    {hasRupture ? (
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px]">
                        ⚠️ {MOCK_MONTHS[ruptureMonthIdx].name.split(" de ")[0]}
                      </span>
                    ) : (
                      <span className="text-emerald-400 text-[11px]">Sem Ruptura</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-amber-300">
                    {monthData.meta} un
                  </td>
                  <td className="px-4 py-3 text-center font-bold text-blue-400 text-sm">
                    {hasRupture ? `${monthData.meta * 3} un` : '0 un'}
                  </td>
                  <td className="px-4 py-3 text-center font-sans">
                    {hasRupture ? (
                      <button className="bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white border border-blue-500/40 px-3 py-1 rounded-lg text-xs font-bold transition-all">
                        Aprovar Compra
                      </button>
                    ) : (
                      <span className="text-slate-600 text-xs">Ok</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================================
   PARADIGMA 4: Visão Split-Screen (Master List + Painel Lateral)
   ========================================================================= */
function Paradigm4SplitScreenDashboard() {
  const [selectedProductId, setSelectedProductId] = useState<number>(1);
  const activeProduct = MOCK_PRODUCTS.find(p => p.id === selectedProductId) || MOCK_PRODUCTS[0];

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-0 font-sans min-h-[500px]">
      {/* Left List (5 cols) */}
      <div className="md:col-span-5 border-r border-slate-800 bg-slate-950 p-3 space-y-2 overflow-y-auto max-h-[550px]">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
          Lista de Produtos da Linha
        </div>

        {MOCK_PRODUCTS.map((p) => {
          const isSelected = p.id === selectedProductId;
          const hasRupture = MOCK_MONTHS.some((_, mIdx) => MOCK_MATRIX[p.id][mIdx].estoque < MOCK_MATRIX[p.id][mIdx].meta);

          return (
            <div
              key={p.id}
              onClick={() => setSelectedProductId(p.id)}
              className={cn(
                "p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between",
                isSelected 
                  ? "bg-blue-600/15 border-blue-500 shadow-md ring-1 ring-blue-500/30" 
                  : "bg-slate-900/60 border-slate-800 hover:bg-slate-800/80"
              )}
            >
              <div>
                <h4 className="text-xs font-bold text-white truncate w-48">{p.name}</h4>
                <span className="text-[10px] text-slate-400 font-mono">SKU: {p.sku}</span>
              </div>

              {hasRupture ? (
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" title="Ruptura prevista" />
              ) : (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" title="Estoque Ok" />
              )}
            </div>
          );
        })}
      </div>

      {/* Right Detail Panel (7 cols) */}
      <div className="md:col-span-7 bg-[#0b0e17] p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between pb-4 border-b border-slate-800 mb-6">
            <div>
              <span className="text-xs font-bold text-blue-400 uppercase tracking-widest">Painel Detalhado S&OP</span>
              <h2 className="text-lg font-bold text-white mt-0.5">{activeProduct.name}</h2>
              <span className="text-xs text-slate-400 font-mono">SKU: {activeProduct.sku}</span>
            </div>
          </div>

          {/* Monthly Detailed Grid for Selected Product */}
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3">Planejamento 12 Meses:</h3>
          <div className="space-y-3 font-mono">
            {MOCK_MONTHS.map((m, mIdx) => {
              const data = MOCK_MATRIX[activeProduct.id][mIdx];
              const isRed = data.estoque < data.meta;

              return (
                <div key={mIdx} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-center justify-between">
                  <span className="font-sans font-bold text-xs text-slate-200 w-36">{m.name}</span>

                  <div className="flex items-center gap-6 text-xs">
                    <div>
                      <span className="text-[10px] font-sans text-slate-500 block">Meta</span>
                      <b className="text-white">{data.meta}</b>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans text-slate-500 block">Projeção</span>
                      <span className="text-slate-400">{data.proj}</span>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans text-slate-500 block">Estoque</span>
                      <b className={isRed ? "text-rose-400 font-black" : "text-emerald-400"}>{data.estoque}</b>
                    </div>
                    <div>
                      <span className="text-[10px] font-sans text-blue-400 block">Compras</span>
                      <b className="text-blue-400">{data.compras > 0 ? data.compras : '-'}</b>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   PARADIGMA 5: Matriz Empilhada de Célula Única (Stacked Cell Matrix)
   ========================================================================= */
function Paradigm5StackedCellMatrix() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs font-mono">
        <thead>
          <tr className="bg-slate-950 text-slate-300 border-b border-slate-800">
            <th className="px-4 py-3 text-left font-bold min-w-[260px] sticky left-0 bg-slate-950 z-10 border-r border-slate-800 text-white">
              PRODUTO (1 Coluna por Mês)
            </th>
            {MOCK_MONTHS.map((m, idx) => (
              <th key={idx} className="px-3 py-3 text-center font-bold text-slate-100 min-w-[140px] border-r border-slate-800">
                {m.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800">
          {MOCK_PRODUCTS.map((p) => (
            <tr key={p.id} className="hover:bg-slate-900/50 transition-colors">
              <td className="px-4 py-3 font-sans font-medium text-slate-200 sticky left-0 bg-slate-950 z-10 border-r border-slate-800">
                <div className="truncate w-64">{p.name}</div>
                <div className="text-[10px] text-slate-500 font-mono">{p.sku}</div>
              </td>
              {MOCK_MONTHS.map((_, mIdx) => {
                const data = MOCK_MATRIX[p.id][mIdx];
                const isRed = data.estoque < data.meta || data.estoque < 0;

                return (
                  <td key={mIdx} className="p-2 border-r border-slate-800/80">
                    <div className={cn(
                      "p-2 rounded-lg border text-center space-y-1",
                      isRed ? "bg-rose-950/20 border-rose-500/40" : "bg-slate-950 border-slate-800/80"
                    )}>
                      {/* Top: Estoque Main Badge */}
                      <div className={cn(
                        "text-xs font-bold py-0.5 rounded",
                        isRed ? "bg-rose-500 text-white font-black" : "text-emerald-400 bg-emerald-500/10"
                      )}>
                        📦 {data.estoque}
                      </div>

                      {/* Sub values stacked */}
                      <div className="flex justify-between text-[10px] font-mono text-slate-400 px-1 pt-1 border-t border-slate-800/60">
                        <span>🎯 {data.meta}</span>
                        <span className="text-blue-400 font-bold">🛒 {data.compras > 0 ? data.compras : '-'}</span>
                      </div>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================================
   PARADIGMA 6: Estilo Excel Premium 365 (Numbers / Minimalist Grid)
   ========================================================================= */
function Paradigm6ExcelPremium() {
  return (
    <div className="overflow-x-auto bg-slate-950">
      <table className="w-full border-collapse text-xs tabular-nums font-mono border border-slate-800">
        <thead>
          <tr className="bg-slate-900 text-slate-300 border-b border-slate-800">
            <th className="px-4 py-2.5 text-left font-bold min-w-[260px] sticky left-0 bg-slate-900 z-10 border-r border-slate-800 text-slate-200">
              PLANILHA S&OP — AIR FRYER
            </th>
            {MOCK_MONTHS.map((m, idx) => (
              <th key={idx} colSpan={4} className="px-2 py-2 text-center font-bold text-slate-200 border-r border-slate-800 bg-slate-900/80">
                {m.name}
              </th>
            ))}
          </tr>
          <tr className="bg-slate-950 text-[10px] text-slate-400 uppercase border-b border-slate-800">
            <th className="sticky left-0 bg-slate-950 z-10 border-r border-slate-800"></th>
            {MOCK_MONTHS.map((_, idx) => (
              <React.Fragment key={idx}>
                <th className="px-2 py-1 text-center font-semibold text-slate-400 w-[60px] border-r border-slate-800/40">Meta</th>
                <th className="px-2 py-1 text-center text-slate-600 w-[55px] border-r border-slate-800/40">Proj</th>
                <th className="px-2 py-1 text-center font-bold text-slate-300 w-[65px] border-r border-slate-800/40">Estoque</th>
                <th className="px-2 py-1 text-center font-bold text-sky-400 bg-sky-950/20 w-[60px] border-r border-slate-800">Compras</th>
              </React.Fragment>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/50">
          {MOCK_PRODUCTS.map((p) => (
            <tr key={p.id} className="hover:bg-slate-900/60 transition-colors">
              <td className="px-4 py-2 font-sans font-medium text-slate-300 sticky left-0 bg-slate-950 z-10 border-r border-slate-800">
                <div className="truncate w-64">{p.name}</div>
              </td>
              {MOCK_MONTHS.map((_, mIdx) => {
                const data = MOCK_MATRIX[p.id][mIdx];
                const isRed = data.estoque < data.meta || data.estoque < 0;

                return (
                  <React.Fragment key={mIdx}>
                    <td className="px-2 py-1.5 text-center text-slate-200 font-bold border-r border-slate-800/40">{data.meta || '-'}</td>
                    <td className="px-2 py-1.5 text-center text-slate-500 font-normal border-r border-slate-800/40">{data.proj}</td>
                    <td className={cn(
                      "px-2 py-1.5 text-center font-bold border-r border-slate-800/40",
                      isRed ? "text-rose-400 bg-rose-950/30" : "text-slate-300"
                    )}>
                      {data.estoque}
                    </td>
                    <td className="px-2 py-1.5 text-center font-bold text-sky-400 bg-sky-950/20 border-r border-slate-800">
                      {data.compras > 0 ? data.compras : '-'}
                    </td>
                  </React.Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
