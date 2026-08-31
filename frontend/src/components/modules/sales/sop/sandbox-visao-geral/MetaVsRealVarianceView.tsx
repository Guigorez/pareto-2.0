import React, { useState } from "react";
import { 
  TrendingUp, TrendingDown, Target, CheckCircle2, 
  AlertTriangle, Sparkles, BarChart2, ArrowUpRight, 
  ArrowDownRight, Percent, Zap, FileSpreadsheet, Check, RefreshCw
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function MetaVsRealVarianceView() {
  const [isNalaCorrectionApplied, setIsNalaCorrectionApplied] = useState(false);

  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(val);
  };

  // Comparativo dos meses realizados e em andamento
  const comparisonData = [
    {
      month: "Maio / 2026",
      metaRevenue: 286224.36,
      realRevenue: 286224.36,
      diffRevenue: 0,
      diffRevenuePct: 0.0,
      metaMarginPct: 40.29,
      realMarginPct: 40.29,
      metaProfit: 27781.00,
      realProfit: 27781.00,
      diffProfit: 0,
      driver: "Volume Neutro",
      status: "hit",
    },
    {
      month: "Junho / 2026",
      metaRevenue: 282261.03,
      realRevenue: 282261.03,
      diffRevenue: 0,
      diffRevenuePct: 0.0,
      metaMarginPct: 40.26,
      realMarginPct: 40.26,
      metaProfit: 22241.80,
      realProfit: 22241.80,
      diffProfit: 0,
      driver: "Preço Estável",
      status: "hit",
    },
    {
      month: "Julho / 2026",
      metaRevenue: 454906.60,
      realRevenue: isNalaCorrectionApplied ? 472500.00 : 468300.00,
      diffRevenue: isNalaCorrectionApplied ? 17593.40 : 13393.40,
      diffRevenuePct: isNalaCorrectionApplied ? +3.8 : +2.9,
      metaMarginPct: 42.94,
      realMarginPct: isNalaCorrectionApplied ? 44.20 : 43.80,
      metaProfit: 56119.74,
      realProfit: isNalaCorrectionApplied ? 65800.00 : 62450.00,
      diffProfit: isNalaCorrectionApplied ? +9680.26 : +6330.26,
      driver: "Mix Air Fryer 12L (+)",
      status: "above",
    },
    {
      month: "Agosto / 2026 (Projeção)",
      metaRevenue: 426800.10,
      realRevenue: isNalaCorrectionApplied ? 438000.00 : 421000.00,
      diffRevenue: isNalaCorrectionApplied ? +11199.90 : -5800.10,
      diffRevenuePct: isNalaCorrectionApplied ? +2.6 : -1.4,
      metaMarginPct: 42.72,
      realMarginPct: isNalaCorrectionApplied ? 43.10 : 42.10,
      metaProfit: 48833.71,
      realProfit: isNalaCorrectionApplied ? 51200.00 : 46200.00,
      diffProfit: isNalaCorrectionApplied ? +2366.29 : -2633.71,
      driver: isNalaCorrectionApplied ? "Campanha Shopee (+)" : "Queda sazonal (-)",
      status: isNalaCorrectionApplied ? "above" : "below",
    },
  ];

  return (
    <div className="space-y-4">
      {/* 1. TOP CARDS DE VARIÂNCIA */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Atingimento de Meta (Julho)</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Target className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
            {isNalaCorrectionApplied ? "103.8%" : "102.9%"}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {isNalaCorrectionApplied ? "+R$ 17.593 acima do orçado" : "+R$ 13.393 acima do orçado"}
          </p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Variância de Margem Bruta</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Percent className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
            {isNalaCorrectionApplied ? "+126 bps" : "+86 bps"}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Margem real: {isNalaCorrectionApplied ? "44.2%" : "43.8%"} (Meta: 42.9%)</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Superávit de Lucro / EBITDA</span>
            <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-indigo-600 dark:text-indigo-400">
            {isNalaCorrectionApplied ? "+R$ 9.680" : "+R$ 6.330"}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">EBITDA Real superando projeção</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Acurácia do Planejamento</span>
            <div className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-foreground">
            98.6%
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Desvio médio global &lt; 2.0%</p>
        </div>
      </div>

      {/* 2. CARD DIAGNÓSTICO NALA AI COM BOTÃO DE CORREÇÃO INTERATIVA */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-500/10 via-primary/5 to-emerald-500/10 border border-primary/20 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-bold text-xs">
            <Sparkles className="w-4 h-4 text-primary" />
            <span>Diagnóstico Tático Nala AI: Fechamento de Gaps de Vendas</span>
          </div>
          <p className="text-xs text-foreground/80 leading-relaxed max-w-3xl">
            {isNalaCorrectionApplied 
              ? "Ação Nala aplicada: Otimizamos a alocação de R$ 4k em campanhas de Ads na Shopee e ajustamos o preço de Air Fryer 4.5L, eliminando o gap projetado em Agosto!"
              : "Detectamos risco de queda de -1.4% em Agosto por desaceleração sazonal. A Nala pode simular um reforço tático em Ads para garantir a meta de EBITDA de R$ 51.200."}
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => setIsNalaCorrectionApplied(!isNalaCorrectionApplied)}
          className={`h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer shrink-0 shadow-xs ${
            isNalaCorrectionApplied
              ? "bg-emerald-600 hover:bg-emerald-700 text-white"
              : "bg-primary hover:bg-primary/90 text-primary-foreground"
          }`}
        >
          {isNalaCorrectionApplied ? <Check className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
          {isNalaCorrectionApplied ? "Ação Nala Ativa (Desfazer)" : "Simular Ajuste Tático Nala (+R$ 17k)"}
        </Button>
      </div>

      {/* 3. GRÁFICO VISUAL DE BARRAS SOBREPOSTAS (BULLET CHART / META VS REAL) */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Bullet Chart: Faturamento Realizado (Barra Cheia) vs Meta S&OP (Fundo)
            </h3>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-muted-foreground/30" /> Meta S&OP (Orçado)
            </span>
            <span className="flex items-center gap-1 text-emerald-600 font-semibold">
              <span className="w-3 h-3 rounded bg-emerald-500" /> Real / Projetado
            </span>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          {comparisonData.map((item, idx) => {
            const maxVal = 500000;
            const metaWidth = (item.metaRevenue / maxVal) * 100;
            const realWidth = (item.realRevenue / maxVal) * 100;
            const isAbove = item.realRevenue >= item.metaRevenue;

            return (
              <div key={idx} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-foreground">{item.month}</span>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-muted-foreground">Meta: {formatBrl(item.metaRevenue)}</span>
                    <span className="text-foreground font-bold">Real: {formatBrl(item.realRevenue)}</span>
                    <Badge variant="outline" className={`text-[9px] px-1 py-0 ${
                      isAbove ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30" : "bg-rose-500/15 text-rose-600 border-rose-500/30"
                    }`}>
                      {isAbove ? `+${item.diffRevenuePct}%` : `${item.diffRevenuePct}%`}
                    </Badge>
                  </div>
                </div>

                {/* Overlapping Progress Bar */}
                <div className="h-4 w-full bg-muted rounded-full overflow-hidden relative flex items-center">
                  {/* Meta Bar (Background Target) */}
                  <div 
                    className="absolute top-0 bottom-0 left-0 bg-muted-foreground/20 rounded-full border-r-2 border-primary"
                    style={{ width: `${metaWidth}%` }}
                    title={`Meta: ${formatBrl(item.metaRevenue)}`}
                  />
                  {/* Real Bar */}
                  <div 
                    className={`h-2.5 rounded-full transition-all duration-300 ml-0.5 ${
                      isAbove ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                    style={{ width: `${realWidth}%` }}
                    title={`Realizado: ${formatBrl(item.realRevenue)}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. TABELA DE COMPARAÇÃO DE VARIÂNCIA */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        <div className="p-3 bg-muted/40 border-b border-border flex items-center justify-between">
          <span className="text-xs font-bold text-foreground">
            Tabela de Análise de Variância & Drivers de Desvio
          </span>
          <Badge variant="outline" className="text-xs font-mono font-semibold bg-muted text-foreground border-border">
            Auditoria S&OP
          </Badge>
        </div>

        <div className="overflow-x-auto select-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/60 border-b border-border text-[11px] font-bold text-muted-foreground">
                <th className="px-3 py-2 border-r border-border min-w-[160px]">Mês / Período</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[125px] font-mono">Meta Faturam.</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[125px] font-mono">Real Faturam.</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[120px] font-mono text-emerald-600">Dif. Faturamento</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[105px] font-mono">Margem Meta</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[105px] font-mono">Margem Real</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[125px] font-mono">Meta EBITDA</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[125px] font-mono font-bold">Real EBITDA</th>
                <th className="px-3 py-2 text-center min-w-[140px]">Driver Principal</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60 font-mono">
              {comparisonData.map((row, idx) => {
                const isPositive = row.diffRevenue >= 0;

                return (
                  <tr key={idx} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-2.5 font-sans font-bold text-foreground border-r border-border">
                      {row.month}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-muted-foreground">
                      {formatBrl(row.metaRevenue)}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-foreground font-semibold">
                      {formatBrl(row.realRevenue)}
                    </td>
                    <td className={`px-3 py-2.5 text-right border-r border-border font-bold ${
                      isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                    }`}>
                      {isPositive ? `+${formatBrl(row.diffRevenue)} (${row.diffRevenuePct}%)` : `-${formatBrl(Math.abs(row.diffRevenue))} (${row.diffRevenuePct}%)`}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-muted-foreground">
                      {row.metaMarginPct}%
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-emerald-600 dark:text-emerald-400 font-bold">
                      {row.realMarginPct}%
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-muted-foreground">
                      {formatBrl(row.metaProfit)}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border font-bold text-foreground">
                      {formatBrl(row.realProfit)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge variant="outline" className="text-[10px] px-2 py-0.5 font-sans font-semibold bg-muted text-foreground border-border">
                        {row.driver}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
