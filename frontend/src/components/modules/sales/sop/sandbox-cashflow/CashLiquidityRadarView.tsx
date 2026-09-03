import React, { useState, useMemo } from "react";
import { 
  DollarSign, TrendingUp, AlertTriangle, CheckCircle2, 
  ShieldAlert, ShieldCheck, Zap, Sliders, Calendar, 
  ArrowUpRight, ArrowDownRight, RefreshCw, BarChart2, Info,
  Sparkles, Check, ArrowRight
} from "lucide-react";
import { 
  SANDBOX_WEEKS, 
  SANDBOX_CONTAINERS, 
  SandboxWeek 
} from "@/data/cashflow-sandbox-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function CashLiquidityRadarView() {
  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("weekly");
  const [salesStressPct, setSalesStressPct] = useState<number>(0); // 0 = 100% meta, -10%, -20%
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [isNalaActionApplied, setIsNalaActionApplied] = useState(false);

  // Formatter
  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { 
      style: "currency", 
      currency: "BRL", 
      maximumFractionDigits: 0 
    }).format(val);
  };

  // Recalcula as 24 semanas sob o teste de estresse de vendas e ações da Nala
  const simulatedWeeks = useMemo(() => {
    const factor = 1 + salesStressPct / 100;
    type DynamicWeek = SandboxWeek & {
      containerOutflows: number;
      isLowBuffer: boolean;
    };

    return SANDBOX_WEEKS.reduce<DynamicWeek[]>((weeks, w, idx) => {
      const adjustedWithdrawal = w.marketplaceWithdrawals * factor;
      const baseContainerOutflows = SANDBOX_CONTAINERS.flatMap(c => c.payments)
        .filter(p => p.weekId === w.id)
        .reduce((sum, p) => sum + p.amountBrl, 0);

      // Se a ação da Nala for aplicada, posterga pagamento de contêiner ou antecipa recebível
      const containerOutflows = isNalaActionApplied && w.id === "2026-07-W2"
        ? baseContainerOutflows - 98000
        : isNalaActionApplied && w.id === "2026-07-W4"
          ? baseContainerOutflows + 98000
          : baseContainerOutflows;

      const operationalCash = adjustedWithdrawal - w.operatingExpenses;
      const previousWeek = weeks[idx - 1];
      const initial = idx === 0 ? w.initialBalance : previousWeek.finalBalance;
      const final = initial + operationalCash + w.specialInflows - containerOutflows;

      return [...weeks, {
        ...w,
        initialBalance: initial,
        marketplaceWithdrawals: adjustedWithdrawal,
        operationalCashGeneration: operationalCash,
        containerOutflows,
        finalBalance: final,
        isAlertRupture: final < 0,
        isLowBuffer: final >= 0 && final < 120000,
      }];
    }, []);
  }, [salesStressPct, isNalaActionApplied]);

  // KPIs de Liquidez e Risco
  const minBalance = Math.min(...simulatedWeeks.map(w => w.finalBalance));
  const minWeek = simulatedWeeks.find(w => w.finalBalance === minBalance);
  const maxBalance = Math.max(...simulatedWeeks.map(w => w.finalBalance));
  const negativeWeeks = simulatedWeeks.filter(w => w.finalBalance < 0);
  const lowBufferWeeks = simulatedWeeks.filter(w => w.finalBalance >= 0 && w.finalBalance < 120000);
  const requiredCapitalInjection = negativeWeeks.length > 0 ? Math.abs(minBalance) + 100000 : 0;

  // Decomposição de Sobra de Caixa no Pico (Novembro)
  const safetyBufferAmount = 100000;
  const reinvestibleCash = Math.max(0, maxBalance - safetyBufferAmount);

  // SVG Path generator para o gráfico suave de altitude de voo
  const svgWidth = 800;
  const svgHeight = 160;
  const zeroY = 120; // Posição Y da linha de R$ 0

  const points = simulatedWeeks.map((w, i) => {
    const x = (i / (simulatedWeeks.length - 1)) * (svgWidth - 40) + 20;
    // Map value to Y: 0 -> zeroY (120), 450k -> 20, -100k -> 150
    const normalizedY = zeroY - (w.finalBalance / 450000) * 100;
    const y = Math.max(10, Math.min(svgHeight - 10, normalizedY));
    return { x, y, val: w.finalBalance, week: w };
  });

  const pathD = points.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx1 = prev.x + (pt.x - prev.x) / 2;
    const cy1 = prev.y;
    const cx2 = prev.x + (pt.x - prev.x) / 2;
    const cy2 = pt.y;
    return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${pt.x} ${pt.y}`;
  }, "");

  const areaD = `${pathD} L ${points[points.length - 1].x} ${zeroY} L ${points[0].x} ${zeroY} Z`;

  // Agrupamento Mensal
  const monthlyAggregated = useMemo(() => {
    const monthsMap: Record<string, {
      monthKey: string;
      monthName: string;
      initialBalance: number;
      totalWithdrawals: number;
      totalExpenses: number;
      totalContainers: number;
      finalBalance: number;
      minWeeklyBalance: number;
    }> = {};

    simulatedWeeks.forEach((w) => {
      if (!monthsMap[w.monthKey]) {
        monthsMap[w.monthKey] = {
          monthKey: w.monthKey,
          monthName: w.monthName,
          initialBalance: w.initialBalance,
          totalWithdrawals: 0,
          totalExpenses: 0,
          totalContainers: 0,
          finalBalance: 0,
          minWeeklyBalance: w.finalBalance,
        };
      }
      const m = monthsMap[w.monthKey];
      m.totalWithdrawals += w.marketplaceWithdrawals;
      m.totalExpenses += w.operatingExpenses;
      m.totalContainers += w.containerOutflows;
      m.finalBalance = w.finalBalance;
      m.minWeeklyBalance = Math.min(m.minWeeklyBalance, w.finalBalance);
    });

    return Object.values(monthsMap);
  }, [simulatedWeeks]);

  return (
    <div className="space-y-4">
      {/* 1. TOP HIGHLIGHTS DE LIQUIDEZ, DÉFICIT & SUPERÁVIT */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {/* Ponto Mais Crítico */}
        <div className={`border rounded-xl p-3.5 shadow-2xs transition-all ${
          minBalance < 0 
            ? "bg-rose-500/10 border-rose-500/30" 
            : minBalance < 120000 
            ? "bg-amber-500/10 border-amber-500/30" 
            : "bg-card border-border/80"
        }`}>
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Menor Saldo do Ano</span>
            <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${
              minBalance < 0 ? "bg-rose-500/20 text-rose-600" : "bg-amber-500/20 text-amber-600"
            }`}>
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className={`text-xl font-bold font-mono tracking-tight ${
            minBalance < 0 ? "text-rose-600 dark:text-rose-400 font-extrabold" : "text-foreground"
          }`}>
            {formatBrl(minBalance)}
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground">
            <span>Momento de aperto: <strong>{minWeek?.weekLabel}</strong></span>
          </div>
        </div>

        {/* Diagnóstico de Déficit / Superávit */}
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Semanas no Vermelho (Rombos)</span>
            <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${
              negativeWeeks.length > 0 ? "bg-rose-500/15 text-rose-600" : "bg-emerald-500/15 text-emerald-600"
            }`}>
              {negativeWeeks.length > 0 ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-foreground">
            {negativeWeeks.length === 0 ? "0 Semanas Negativas" : `${negativeWeeks.length} Semanas no Vermelho!`}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {lowBufferWeeks.length} semanas em alerta de caixa apertado (&lt; R$ 120k).
          </p>
        </div>

        {/* Necessidade de Injeção de Capital / Giro */}
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Necessidade de Capital Adicional</span>
            <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center">
              <Zap className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className={`text-xl font-bold font-mono tracking-tight ${
            requiredCapitalInjection > 0 ? "text-rose-600" : "text-emerald-600 dark:text-emerald-400"
          }`}>
            {requiredCapitalInjection > 0 ? formatBrl(requiredCapitalInjection) : "R$ 0 (Autossustentável)"}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {requiredCapitalInjection > 0 ? "Aporte necessário para não estourar" : "Vendas cobrem 100% dos contêineres"}
          </p>
        </div>

        {/* Pico Máximo com Decomposição de Sobra */}
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Pico Máximo de Caixa (Nov)</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
            {formatBrl(maxBalance)}
          </div>
          <div className="flex items-center justify-between mt-1 text-[11px] text-muted-foreground pt-0.5 border-t border-border/60">
            <span>🛡️ Reserva: {formatBrl(safetyBufferAmount)}</span>
            <span className="font-semibold text-primary">💰 Livre: {formatBrl(reinvestibleCash)}</span>
          </div>
        </div>
      </div>

      {/* 2. CARD DE AÇÕES TÁTICAS DA NALA (CASO HAJA ROMBO OU APERTO) */}
      {(negativeWeeks.length > 0 || minBalance < 120000) && (
        <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 via-primary/5 to-indigo-500/10 border border-amber-500/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-2xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-xs">
              <Sparkles className="w-4 h-4 text-amber-500 animate-spin-slow" />
              <span>Diagnóstico Tático Nala: Equilíbrio de Liquidez</span>
            </div>
            <p className="text-xs text-foreground/80 max-w-2xl">
              {negativeWeeks.length > 0
                ? `Detectamos ${negativeWeeks.length} semana(s) no vermelho com menor saldo de ${formatBrl(minBalance)}. Sugerimos postergar o pagamento de 70% do Contêiner #2 em 2 semanas.`
                : `O caixa passa por um vale de ${formatBrl(minBalance)} em ${minWeek?.weekLabel}. A Nala pode reequilibrar o cronograma para manter a reserva acima de R$ 150k.`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={() => setIsNalaActionApplied(!isNalaActionApplied)}
              className={`h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer shadow-xs ${
                isNalaActionApplied
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-primary hover:bg-primary/90 text-primary-foreground"
              }`}
            >
              {isNalaActionApplied ? <Check className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
              {isNalaActionApplied ? "Ação Nala Aplicada (Desfazer)" : "Aplicar Ajuste Nala (+R$ 98k Julho)"}
            </Button>
          </div>
        </div>
      )}

      {/* 3. SIMULADOR DE ESTRESSE INTERATIVO & SELETOR SEMANAL/MENSAL */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Simulador de Estresse de Vendas & Impacto no Caixa
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Alterne cenários para testar a robustez do fluxo de caixa sob diferentes volumes de venda.
          </p>
        </div>

        {/* PRESETS DE ESTRESSE */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-muted-foreground">Cenário de Vendas:</span>
          <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
            <button
              onClick={() => setSalesStressPct(0)}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                salesStressPct === 0 ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              100% Meta (Base)
            </button>
            <button
              onClick={() => setSalesStressPct(-10)}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                salesStressPct === -10 ? "bg-amber-500 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              -10% Vendas
            </button>
            <button
              onClick={() => setSalesStressPct(-20)}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                salesStressPct === -20 ? "bg-rose-500 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              -20% Vendas (Crítico)
            </button>
          </div>

          {/* TOGGLE SEMANAL VS MENSAL */}
          <div className="flex items-center gap-1 bg-muted p-1 rounded-lg ml-2">
            <button
              onClick={() => setViewMode("weekly")}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                viewMode === "weekly" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Semanal (24 Sem)
            </button>
            <button
              onClick={() => setViewMode("monthly")}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                viewMode === "monthly" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Mensal (6 Meses)
            </button>
          </div>
        </div>
      </div>

      {/* 4. GRÁFICO SUAVE DE ÁREA & ALTITUDE DE VOO DO CAIXA (SVG CURVE) */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Altitude de Voo do Caixa (Curva de Área com Linha de Risco)
            </h3>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> &gt; R$ 120k (Seguro)
            </span>
            <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
              <span className="w-2.5 h-2.5 rounded bg-amber-500" /> R$ 0 a R$ 120k (Aperto)
            </span>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
              <span className="w-2.5 h-2.5 rounded bg-rose-500" /> &lt; R$ 0 (Rombo de Caixa)
            </span>
          </div>
        </div>

        {/* SVG AREA RUNWAY */}
        <div className="relative pt-2 pb-1 border-b border-border/60">
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-36 overflow-visible">
            <defs>
              <linearGradient id="cashGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={minBalance < 0 ? "#f43f5e" : "#10b981"} stopOpacity="0.4" />
                <stop offset="100%" stopColor={minBalance < 0 ? "#f43f5e" : "#10b981"} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Linha de Reserva Mínima (R$ 120k) */}
            <line x1="0" y1="93" x2={svgWidth} y2="93" stroke="#f59e0b" strokeDasharray="4 4" strokeWidth="1" opacity="0.6" />
            <text x={svgWidth - 10} y="88" textAnchor="end" fill="#f59e0b" fontSize="9" fontFamily="monospace">
              Reserva Mínima (R$ 120k)
            </text>

            {/* Linha D'água (R$ 0) */}
            <line x1="0" y1={zeroY} x2={svgWidth} y2={zeroY} stroke="#f43f5e" strokeDasharray="3 3" strokeWidth="1.5" opacity="0.8" />
            <text x="10" y={zeroY - 4} fill="#f43f5e" fontSize="9" fontFamily="monospace" fontWeight="bold">
              Linha Zero (R$ 0)
            </text>

            {/* Curva de Área Suave */}
            <path d={areaD} fill="url(#cashGradient)" />
            <path d={pathD} fill="none" stroke={minBalance < 0 ? "#f43f5e" : "#10b981"} strokeWidth="2.5" strokeLinecap="round" />

            {/* Pontos Interativos */}
            {points.map((pt) => {
              const isNeg = pt.val < 0;
              const isSelected = selectedWeekId === pt.week.id;

              return (
                <g key={pt.week.id} onClick={() => setSelectedWeekId(pt.week.id)} className="cursor-pointer group">
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? "6" : "3.5"}
                    fill={isNeg ? "#f43f5e" : pt.val < 120000 ? "#f59e0b" : "#10b981"}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    className="transition-all group-hover:r-5"
                  />
                  <title>{`${pt.week.weekLabel}: ${formatBrl(pt.val)}`}</title>
                </g>
              );
            })}
          </svg>

          <div className="flex justify-between text-[9px] font-mono text-muted-foreground px-2 pt-1">
            <span>Jun / 2026 (Sem 1)</span>
            <span>Jul / 2026</span>
            <span>Ago / 2026</span>
            <span>Set / 2026</span>
            <span>Out / 2026</span>
            <span>Nov / 2026 (Black Friday)</span>
          </div>
        </div>
      </div>

      {/* 5. TABELA DE CASCATA DE LIQUIDEZ (WATERFALL) */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        <div className="p-3 bg-muted/40 border-b border-border flex items-center justify-between">
          <span className="text-xs font-bold text-foreground">
            {viewMode === "weekly" ? "Cascata Semanal de Entradas, Saídas e Saldo Final" : "Visão Consolidada Mês a Mês (2026)"}
          </span>
          <Badge variant="outline" className="text-xs font-mono font-semibold bg-muted text-foreground border-border">
            {salesStressPct === 0 ? "Cenário 100% Meta" : `Simulação ${salesStressPct}% Vendas`}
          </Badge>
        </div>

        <div className="overflow-x-auto select-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/60 border-b border-border text-[11px] font-bold text-muted-foreground">
                <th className="px-3 py-2 border-r border-border min-w-[140px]">Período</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[120px] font-mono">(+) Saldo Anterior</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-emerald-600">(+) Saques Vendas</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-rose-600">(-) Despesas Operac.</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[140px] font-mono text-purple-600">(-) Pagam. Contêineres</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-foreground">(=) Variação Líquida</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[140px] font-mono font-bold">(=) SALDO FINAL</th>
                <th className="px-3 py-2 text-center min-w-[110px]">Status Liquidez</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60 font-mono">
              {viewMode === "weekly" ? (
                simulatedWeeks.map((w) => {
                  const netChange = w.operationalCashGeneration + w.specialInflows - w.containerOutflows;
                  const isNegative = w.finalBalance < 0;
                  const isLow = !isNegative && w.finalBalance < 120000;

                  return (
                    <tr 
                      key={w.id} 
                      className={`hover:bg-muted/30 transition-colors ${
                        isNegative ? "bg-rose-500/10" : isLow ? "bg-amber-500/5" : ""
                      }`}
                    >
                      <td className="px-3 py-2 font-sans font-semibold text-foreground border-r border-border">
                        {w.monthName} • {w.weekLabel}
                      </td>
                      <td className="px-3 py-2 text-right border-r border-border text-muted-foreground">
                        {formatBrl(w.initialBalance)}
                      </td>
                      <td className="px-3 py-2 text-right border-r border-border text-emerald-600 dark:text-emerald-400 font-medium">
                        +{formatBrl(w.marketplaceWithdrawals)}
                      </td>
                      <td className="px-3 py-2 text-right border-r border-border text-rose-600 dark:text-rose-400">
                        -{formatBrl(w.operatingExpenses)}
                      </td>
                      <td className="px-3 py-2 text-right border-r border-border text-purple-600 dark:text-purple-400 font-medium">
                        {w.containerOutflows > 0 ? `-${formatBrl(w.containerOutflows)}` : "—"}
                      </td>
                      <td className={`px-3 py-2 text-right border-r border-border font-bold ${
                        netChange < 0 ? "text-rose-600" : "text-emerald-600"
                      }`}>
                        {netChange < 0 ? `-${formatBrl(Math.abs(netChange))}` : `+${formatBrl(netChange)}`}
                      </td>
                      <td className={`px-3 py-2 text-right border-r border-border font-bold text-xs ${
                        isNegative 
                          ? "bg-rose-500/20 text-rose-700 dark:text-rose-400 font-extrabold" 
                          : isLow 
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" 
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      }`}>
                        {formatBrl(w.finalBalance)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-sans font-semibold ${
                          isNegative 
                            ? "bg-rose-500/20 text-rose-700 border-rose-500/30" 
                            : isLow 
                            ? "bg-amber-500/20 text-amber-700 border-amber-500/30" 
                            : "bg-emerald-500/20 text-emerald-700 border-emerald-500/30"
                        }`}>
                          {isNegative ? "🔴 DÉFICIT" : isLow ? "🟠 APERTO" : "🟢 SEGURO"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              ) : (
                monthlyAggregated.map((m) => {
                  const netChange = m.totalWithdrawals - m.totalExpenses - m.totalContainers;
                  const isNegative = m.finalBalance < 0;
                  const isLow = !isNegative && m.minWeeklyBalance < 120000;

                  return (
                    <tr key={m.monthKey} className="hover:bg-muted/30 transition-colors">
                      <td className="px-3 py-2.5 font-sans font-bold text-foreground border-r border-border">
                        {m.monthName} / 2026
                      </td>
                      <td className="px-3 py-2.5 text-right border-r border-border text-muted-foreground">
                        {formatBrl(m.initialBalance)}
                      </td>
                      <td className="px-3 py-2.5 text-right border-r border-border text-emerald-600 dark:text-emerald-400 font-semibold">
                        +{formatBrl(m.totalWithdrawals)}
                      </td>
                      <td className="px-3 py-2.5 text-right border-r border-border text-rose-600 dark:text-rose-400">
                        -{formatBrl(m.totalExpenses)}
                      </td>
                      <td className="px-3 py-2.5 text-right border-r border-border text-purple-600 dark:text-purple-400 font-semibold">
                        {m.totalContainers > 0 ? `-${formatBrl(m.totalContainers)}` : "—"}
                      </td>
                      <td className={`px-3 py-2.5 text-right border-r border-border font-bold ${
                        netChange < 0 ? "text-rose-600" : "text-emerald-600"
                      }`}>
                        {netChange < 0 ? `-${formatBrl(Math.abs(netChange))}` : `+${formatBrl(netChange)}`}
                      </td>
                      <td className="px-3 py-2.5 text-right border-r border-border font-bold text-xs bg-muted/60 text-foreground font-mono">
                        {formatBrl(m.finalBalance)}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-sans font-semibold ${
                          isNegative 
                            ? "bg-rose-500/20 text-rose-700 border-rose-500/30" 
                            : isLow 
                            ? "bg-amber-500/20 text-amber-700 border-amber-500/30" 
                            : "bg-emerald-500/20 text-emerald-700 border-emerald-500/30"
                        }`}>
                          {isNegative ? "🔴 DÉFICIT" : isLow ? "🟠 APERTO" : "🟢 SEGURO"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
