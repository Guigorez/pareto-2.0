import React, { useState } from "react";
import { 
  PieChart, BarChart3, TrendingUp, DollarSign, 
  Percent, ArrowRight, Sparkles, Layers, Sliders, 
  CheckCircle2, AlertCircle, Info, Calculator, Target
} from "lucide-react";
import { SANDBOX_DRE_DATA, DREMonthRecord } from "./CockpitDREMatrixView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function WaterfallMarginUnitEconomicsView() {
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>("2026-07");
  const [mktFeePct, setMktFeePct] = useState<number>(21.0); // 21%
  const [adsPctSimulated, setAdsPctSimulated] = useState<number>(5.0); // 5% base
  const [cmvDeltaPct, setCmvDeltaPct] = useState<number>(0); // 0%, +3%, -3%

  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(val);
  };

  const baseMonth = SANDBOX_DRE_DATA.find(m => m.monthKey === selectedMonthKey) || SANDBOX_DRE_DATA[2];

  // Recálculo dinâmico sob a sensibilidade simulada
  const gross = baseMonth.grossRevenue;
  const mktAmount = gross * (mktFeePct / 100);
  const freightAmount = baseMonth.freightCost;
  const netRev = gross - mktAmount - freightAmount;
  
  const cmvFactor = 1 + cmvDeltaPct / 100;
  const cmvAmount = baseMonth.cmv * cmvFactor;
  const grossMarginAmount = netRev - cmvAmount;
  const grossMarginPct = (grossMarginAmount / netRev) * 100;

  const taxesAmount = baseMonth.taxes;
  const fixedAmount = baseMonth.fixedCosts;
  const adsAmount = gross * (adsPctSimulated / 100);
  const lisaAmount = baseMonth.lisaLogistics;
  const totalExpenses = taxesAmount + fixedAmount + adsAmount + lisaAmount;

  const netProfitAmount = grossMarginAmount - totalExpenses;
  const netProfitPct = (netProfitAmount / gross) * 100;

  // Cálculo de Ponto de Equilíbrio (Break-Even)
  const totalFixedStructure = fixedAmount + lisaAmount;
  const contributionMarginRatio = grossMarginAmount / gross;
  const breakEvenRevenue = contributionMarginRatio > 0 ? totalFixedStructure / contributionMarginRatio : 0;
  const avgTicket = 320; // R$ 320 ticket médio
  const breakEvenUnits = Math.round(breakEvenRevenue / avgTicket);

  // Passos da Cascata Waterfall
  const waterfallSteps = [
    { label: "(+) Faturamento Bruto", amount: gross, pct: 100, isTotal: true, color: "fill-primary" },
    { label: "(-) Comissões", amount: mktAmount, pct: (mktAmount / gross) * 100, isDeduction: true, color: "fill-rose-500" },
    { label: "(-) Frete", amount: freightAmount, pct: (freightAmount / gross) * 100, isDeduction: true, color: "fill-rose-500" },
    { label: "(=) Receita Líquida", amount: netRev, pct: (netRev / gross) * 100, isSubtotal: true, color: "fill-indigo-500" },
    { label: "(-) CMV Produto", amount: cmvAmount, pct: (cmvAmount / gross) * 100, isDeduction: true, color: "fill-rose-600" },
    { label: "(=) Margem Bruta", amount: grossMarginAmount, pct: (grossMarginAmount / gross) * 100, isSubtotal: true, color: "fill-emerald-600" },
    { label: "(-) Impostos", amount: taxesAmount, pct: (taxesAmount / gross) * 100, isDeduction: true, color: "fill-amber-500" },
    { label: "(-) Custos Fixos", amount: fixedAmount, pct: (fixedAmount / gross) * 100, isDeduction: true, color: "fill-amber-500" },
    { label: "(-) Marketing/Ads", amount: adsAmount, pct: (adsAmount / gross) * 100, isDeduction: true, color: "fill-amber-500" },
    { label: "(-) LisaLog", amount: lisaAmount, pct: (lisaAmount / gross) * 100, isDeduction: true, color: "fill-amber-500" },
    { label: "(=) Lucro Líquido", amount: netProfitAmount, pct: netProfitPct, isTotal: true, color: "fill-emerald-500" },
  ];

  return (
    <div className="space-y-4">
      {/* 1. SELETOR DE MÊS NO TOPO */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Visão 3: Unit Economics & Cascata de Margem (Waterfall de Cada R$ 100)
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Selecione o mês para inspecionar e simular sensibilidade de custos e lucratividade final.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
          {SANDBOX_DRE_DATA.map((m) => (
            <button
              key={m.monthKey}
              onClick={() => setSelectedMonthKey(m.monthKey)}
              className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-all cursor-pointer ${
                selectedMonthKey === m.monthKey ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {m.monthName.split("/")[0]}
            </button>
          ))}
        </div>
      </div>

      {/* 2. CARD DO PONTO DE EQUILÍBRIO (BREAK-EVEN POINT) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 space-y-1">
          <div className="flex items-center justify-between text-primary text-[11px] font-semibold uppercase">
            <span>Ponto de Equilíbrio (Break-Even)</span>
            <Target className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold font-mono text-foreground">
            {formatBrl(breakEvenRevenue)}
          </div>
          <p className="text-[11px] text-muted-foreground">Faturamento mínimo para zerar custos fixos</p>
        </div>

        <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-1">
          <div className="flex items-center justify-between text-indigo-600 text-[11px] font-semibold uppercase">
            <span>Meta em Peças (Unidades)</span>
            <Layers className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400">
            {breakEvenUnits.toLocaleString()} unidades
          </div>
          <p className="text-[11px] text-muted-foreground">Considerando ticket médio de R$ {avgTicket}</p>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-1">
          <div className="flex items-center justify-between text-emerald-600 text-[11px] font-semibold uppercase">
            <span>Margem de Segurança Atual</span>
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            +{Math.round(((gross / breakEvenRevenue) - 1) * 100)}% acima
          </div>
          <p className="text-[11px] text-muted-foreground">Operando com folga confortável de volume</p>
        </div>
      </div>

      {/* 3. SIMULADOR DE SENSIBILIDADE MULTIVARIÁVEL */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs space-y-3">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-primary" />
          <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
            Simulador de Sensibilidade de Variáveis (O que acontece com a Margem Líquida?)
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {/* 1. Taxa Marketplace */}
          <div className="p-3 rounded-lg border border-border bg-background space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span>Comissão Marketplace:</span>
              <strong className="text-primary font-mono">{mktFeePct}%</strong>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMktFeePct(19.0)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${mktFeePct === 19 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                19% (Shopee)
              </button>
              <button
                onClick={() => setMktFeePct(21.0)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${mktFeePct === 21 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                21% (Base ML)
              </button>
              <button
                onClick={() => setMktFeePct(23.0)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${mktFeePct === 23 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                23% (Premium)
              </button>
            </div>
          </div>

          {/* 2. Verba Ads */}
          <div className="p-3 rounded-lg border border-border bg-background space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span>Intensidade Ads:</span>
              <strong className="text-primary font-mono">{adsPctSimulated}%</strong>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setAdsPctSimulated(3.5)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${adsPctSimulated === 3.5 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                3.5% (Baixo)
              </button>
              <button
                onClick={() => setAdsPctSimulated(5.0)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${adsPctSimulated === 5.0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                5.0% (Normal)
              </button>
              <button
                onClick={() => setAdsPctSimulated(7.5)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${adsPctSimulated === 7.5 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                7.5% (Agressivo)
              </button>
            </div>
          </div>

          {/* 3. Dólar / CMV */}
          <div className="p-3 rounded-lg border border-border bg-background space-y-2">
            <div className="flex justify-between text-xs font-semibold">
              <span>Variação CMV / Câmbio:</span>
              <strong className="text-primary font-mono">{cmvDeltaPct > 0 ? `+${cmvDeltaPct}%` : `${cmvDeltaPct}%`}</strong>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCmvDeltaPct(-5)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${cmvDeltaPct === -5 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                -5% Dólar
              </button>
              <button
                onClick={() => setCmvDeltaPct(0)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${cmvDeltaPct === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                0% (Meta)
              </button>
              <button
                onClick={() => setCmvDeltaPct(5)}
                className={`flex-1 py-1 rounded text-[11px] font-bold cursor-pointer ${cmvDeltaPct === 5 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                +5% Dólar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. CASCATA INTERATIVA WATERFALL DE MARGEM */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-foreground uppercase tracking-wider">
            Cascata de Rentabilidade ({baseMonth.monthName})
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Margem Líquida Resultante:</span>
            <Badge variant="outline" className={`text-xs font-mono font-bold ${
              netProfitAmount > 0 ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" : "bg-rose-500/15 text-rose-600 border-rose-500/30"
            }`}>
              {formatBrl(netProfitAmount)} ({netProfitPct.toFixed(1)}%)
            </Badge>
          </div>
        </div>

        {/* CASCATA DE CARDS COMPACTOS COM BARRA DE CONEXÃO */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 pt-1">
          {waterfallSteps.map((step, idx) => (
            <div 
              key={idx} 
              className={`p-3 rounded-xl border border-border/70 space-y-1 ${
                step.isDeduction 
                  ? "bg-rose-500/5 text-rose-700 dark:text-rose-400" 
                  : step.isSubtotal 
                  ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                  : step.label.includes("Lucro")
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold ring-1 ring-emerald-500/30"
                  : "bg-primary/5 text-primary"
              }`}
            >
              <span className="text-[10px] uppercase font-semibold block truncate" title={step.label}>
                {step.label}
              </span>
              <div className="text-sm font-mono font-bold">
                {step.isDeduction ? `-${formatBrl(step.amount)}` : formatBrl(step.amount)}
              </div>
              <div className="text-[10px] font-mono opacity-80 pt-0.5 border-t border-current/20 flex justify-between">
                <span>Peso:</span>
                <strong>{step.pct.toFixed(1)}%</strong>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
