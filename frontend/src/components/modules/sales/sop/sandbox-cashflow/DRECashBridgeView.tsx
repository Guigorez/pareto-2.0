import React, { useState } from "react";
import { 
  BarChart3, TrendingUp, DollarSign, PieChart, 
  ArrowDownRight, ArrowUpRight, FileSpreadsheet, Layers,
  CheckCircle2, AlertCircle, Info, Sparkles
} from "lucide-react";
import { 
  SANDBOX_MONTHLY_DRE, 
  SandboxMonthlyDRE 
} from "@/data/cashflow-sandbox-data";
import { Badge } from "@/components/ui/badge";

export function DRECashBridgeView() {
  const [monthlyDRE, setMonthlyDRE] = useState<SandboxMonthlyDRE[]>(SANDBOX_MONTHLY_DRE);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>("2026-07");

  // Formatter
  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(val);
  };

  const selectedMonth = monthlyDRE.find(m => m.monthKey === selectedMonthKey) || monthlyDRE[1];

  const totalGrossRevenue = monthlyDRE.reduce((acc, m) => acc + m.grossRevenue, 0);
  const totalEbitda = monthlyDRE.reduce((acc, m) => acc + m.ebitda, 0);
  const totalContainers = monthlyDRE.reduce((acc, m) => acc + m.containerDisbursements, 0);
  const avgMargin = (monthlyDRE.reduce((acc, m) => acc + m.grossMarginPct, 0) / monthlyDRE.length).toFixed(1);

  // Cálculo de Ponto de Equilíbrio (Break-Even)
  const breakEvenRevenue = (selectedMonth.fixedCosts + selectedMonth.lisaLogistics) / (selectedMonth.grossMarginPct / 100);

  return (
    <div className="space-y-4">
      {/* 1. KPI HIGHLIGHTS DRE */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Faturamento Bruto (6 Meses)
          </span>
          <div className="text-xl font-bold text-foreground font-mono tracking-tight">
            {formatBrl(totalGrossRevenue)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Média: R$ 460k/mês</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Margem Bruta Média
          </span>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tracking-tight">
            {avgMargin}%
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Pós-CMV e comissões</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            EBITDA Operacional Total
          </span>
          <div className="text-xl font-bold text-indigo-600 dark:text-indigo-400 font-mono tracking-tight">
            {formatBrl(totalEbitda)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Margem média: 16.4%</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Investimento em Contêineres
          </span>
          <div className="text-xl font-bold text-rose-600 dark:text-rose-400 font-mono tracking-tight">
            {formatBrl(totalContainers)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Reposição e expansão 2026</p>
        </div>
      </div>

      {/* 2. GRÁFICO INTERATIVO DE CASCATA: PONTE DE LUCRO CONTÁBIL -> CAIXA LIVRE (WATERFALL) */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
                Ponte Visual: Lucro Operacional vs. Geração de Caixa ({selectedMonth.monthName})
              </h3>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Entenda por que a empresa teve <strong>{formatBrl(selectedMonth.ebitda)} de Lucro</strong>, mas o caixa final variou <strong>{formatBrl(selectedMonth.freeCashFlow)}</strong>.
            </p>
          </div>

          {/* Month Selector Pills */}
          <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
            {monthlyDRE.map((m) => (
              <button
                key={m.monthKey}
                onClick={() => setSelectedMonthKey(m.monthKey)}
                className={`px-2 py-1 rounded text-xs font-mono font-bold transition-all cursor-pointer ${
                  selectedMonthKey === m.monthKey ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m.monthName.split("/")[0].slice(0, 3)}
              </button>
            ))}
          </div>
        </div>

        {/* WATERFALL VISUAL STEPS */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2">
          {/* 1. Receita Líquida */}
          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-center space-y-1">
            <span className="text-[10px] uppercase font-semibold text-primary block">(+) Receita Líquida</span>
            <div className="text-sm font-mono font-bold text-foreground">{formatBrl(selectedMonth.netRevenue)}</div>
            <span className="text-[9px] text-muted-foreground">Pós-comissões</span>
          </div>

          {/* 2. (-) CMV */}
          <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 text-center space-y-1">
            <span className="text-[10px] uppercase font-semibold text-rose-600 block">(-) CMV</span>
            <div className="text-sm font-mono font-bold text-rose-600">-{formatBrl(selectedMonth.cmv)}</div>
            <span className="text-[9px] text-muted-foreground">Custo produto</span>
          </div>

          {/* 3. (-) Custos Fixos & Operac */}
          <div className="p-3 rounded-xl bg-muted/50 border border-border text-center space-y-1">
            <span className="text-[10px] uppercase font-semibold text-muted-foreground block">(-) Desp. Operac.</span>
            <div className="text-sm font-mono font-bold text-foreground">
              -{formatBrl(selectedMonth.fixedCosts + selectedMonth.adsSpend + selectedMonth.lisaLogistics + selectedMonth.taxes)}
            </div>
            <span className="text-[9px] text-muted-foreground">Fixos + Ads + Lisa</span>
          </div>

          {/* 4. (=) EBITDA */}
          <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-center space-y-1 ring-1 ring-indigo-500/20">
            <span className="text-[10px] uppercase font-bold text-indigo-600 block">(=) EBITDA / Lucro</span>
            <div className="text-sm font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
              {formatBrl(selectedMonth.ebitda)}
            </div>
            <span className="text-[9px] text-muted-foreground">Margem: {selectedMonth.ebitdaPct}%</span>
          </div>

          {/* 5. (-) Contêineres */}
          <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 text-center space-y-1">
            <span className="text-[10px] uppercase font-semibold text-purple-600 block">(-) Contêineres</span>
            <div className="text-sm font-mono font-bold text-purple-600 dark:text-purple-400">
              {selectedMonth.containerDisbursements > 0 ? `-${formatBrl(selectedMonth.containerDisbursements)}` : "R$ 0"}
            </div>
            <span className="text-[9px] text-muted-foreground">Saída p/ estoque</span>
          </div>

          {/* 6. (=) Caixa Livre */}
          <div className={`p-3 rounded-xl border text-center space-y-1 ${
            selectedMonth.freeCashFlow < 0 
              ? "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300" 
              : "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
          }`}>
            <span className="text-[10px] uppercase font-extrabold block">(=) Caixa Livre</span>
            <div className="text-sm font-mono font-extrabold">
              {selectedMonth.freeCashFlow < 0 ? `-${formatBrl(Math.abs(selectedMonth.freeCashFlow))}` : `+${formatBrl(selectedMonth.freeCashFlow)}`}
            </div>
            <span className="text-[9px] opacity-80">Saldo final: {formatBrl(selectedMonth.cumulativeCash)}</span>
          </div>
        </div>

        {/* INDICADOR DE PONTO DE EQUILÍBRIO */}
        <div className="flex items-center justify-between p-2.5 rounded-lg bg-muted/40 border border-border text-xs">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Info className="w-3.5 h-3.5 text-primary" />
            <span>Ponto de Equilíbrio (Break-Even) em {selectedMonth.monthName}:</span>
            <strong className="text-foreground font-mono">{formatBrl(breakEvenRevenue)}</strong>
          </div>
          <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
            Faturamento Atual: +{Math.round(((selectedMonth.grossRevenue / breakEvenRevenue) - 1) * 100)}% acima do Break-even
          </Badge>
        </div>
      </div>

      {/* 3. TABELA DRE MÊS A MÊS CONSOLIDADA */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        <div className="p-3 bg-muted/40 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-foreground">
              DRE Gerencial Consolidada Mês a Mês (Visão Geral Novoon 2026)
            </span>
          </div>
          <Badge variant="outline" className="text-xs font-mono font-semibold bg-muted text-foreground border-border">
            Novoon Oficial 2026
          </Badge>
        </div>

        <div className="overflow-x-auto select-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/60 border-b border-border text-[11px] font-bold text-muted-foreground">
                <th className="sticky left-0 z-20 bg-muted/90 px-3 py-2 border-r border-border min-w-[260px] backdrop-blur-xs">
                  Linha do DRE / Mês
                </th>
                {monthlyDRE.map((m) => (
                  <th 
                    key={m.monthKey} 
                    onClick={() => setSelectedMonthKey(m.monthKey)}
                    className={`px-3 py-2 text-right min-w-[130px] font-mono border-r border-border/60 cursor-pointer transition-colors ${
                      selectedMonthKey === m.monthKey ? "bg-primary/20 text-primary border-primary/40 font-extrabold" : ""
                    }`}
                  >
                    <div className="font-bold text-foreground">{m.monthName.split("/")[0]}</div>
                    <div className="text-[10px] text-muted-foreground font-sans font-normal">2026</div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60 font-mono">
              {/* FATURAMENTO BRUTO */}
              <tr className="bg-background hover:bg-muted/20 font-bold">
                <td className="sticky left-0 z-10 bg-background px-3 py-2 font-sans text-foreground border-r border-border">
                  (+) Faturamento Bruto (Metas x Preço)
                </td>
                {monthlyDRE.map((m) => (
                  <td 
                    key={m.monthKey} 
                    className={`px-3 py-2 text-right border-r border-border/60 text-foreground ${
                      selectedMonthKey === m.monthKey ? "bg-primary/5 font-extrabold" : ""
                    }`}
                  >
                    {formatBrl(m.grossRevenue)}
                  </td>
                ))}
              </tr>

              {/* DEDUÇÕES COMERCIAIS */}
              <tr className="bg-muted/10 hover:bg-muted/20 text-muted-foreground">
                <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                  (-) Comissões Marketplace (21%)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                    -{formatBrl(m.marketplaceCommission)}
                  </td>
                ))}
              </tr>

              <tr className="bg-muted/10 hover:bg-muted/20 text-muted-foreground">
                <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                  (-) Fretes Operacionais
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                    -{formatBrl(m.freightCost)}
                  </td>
                ))}
              </tr>

              {/* FATURAMENTO LÍQUIDO */}
              <tr className="bg-muted/40 font-bold border-y border-border">
                <td className="sticky left-0 z-10 bg-muted/80 px-3 py-2 font-sans text-foreground border-r border-border">
                  (=) Faturamento Líquido
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-primary">
                    {formatBrl(m.netRevenue)}
                  </td>
                ))}
              </tr>

              {/* CMV */}
              <tr className="bg-background hover:bg-muted/20">
                <td className="sticky left-0 z-10 bg-background px-3 py-2 font-sans text-muted-foreground border-r border-border">
                  (-) CMV (Custo das Mercadorias Vendidas)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-rose-600 dark:text-rose-400">
                    -{formatBrl(m.cmv)}
                  </td>
                ))}
              </tr>

              {/* MARGEM BRUTA */}
              <tr className="bg-emerald-500/5 font-bold">
                <td className="sticky left-0 z-10 bg-card px-3 py-2 font-sans text-emerald-700 dark:text-emerald-400 border-r border-border flex items-center justify-between">
                  <span>(=) Margem Bruta (R$ e %)</span>
                  <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
                    Contribuição
                  </Badge>
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-emerald-600 dark:text-emerald-400">
                    <div>{formatBrl(m.grossMargin)}</div>
                    <div className="text-[10px] font-normal text-muted-foreground">({m.grossMarginPct}%)</div>
                  </td>
                ))}
              </tr>

              {/* DESPESAS OPERACIONAIS FIXAS & VARIÁVEIS */}
              <tr className="bg-muted/10 text-muted-foreground">
                <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                  (-) Impostos Fiscais (3%)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                    -{formatBrl(m.taxes)}
                  </td>
                ))}
              </tr>

              <tr className="bg-muted/10 text-muted-foreground">
                <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                  (-) Custos Fixos (Ambar, Motoboy, Salários)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                    -{formatBrl(m.fixedCosts)}
                  </td>
                ))}
              </tr>

              <tr className="bg-muted/10 text-muted-foreground">
                <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                  (-) Marketing & Ads (Mercado Ads / Shopee Ads)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                    -{formatBrl(m.adsSpend)}
                  </td>
                ))}
              </tr>

              <tr className="bg-muted/10 text-muted-foreground">
                <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                  (-) Operador LisaLog (Armazenagem & Picking)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                    -{formatBrl(m.lisaLogistics)}
                  </td>
                ))}
              </tr>

              {/* EBITDA / LUCRO OPERACIONAL */}
              <tr className="bg-indigo-500/10 font-bold border-y-2 border-indigo-500/30">
                <td className="sticky left-0 z-10 bg-card px-3 py-2.5 font-sans text-indigo-700 dark:text-indigo-300 border-r border-border">
                  (=) EBITDA / Lucro Operacional
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2.5 text-right border-r border-border/60 text-indigo-600 dark:text-indigo-400 font-bold">
                    <div>{formatBrl(m.ebitda)}</div>
                    <div className="text-[10px] font-normal text-muted-foreground">({m.ebitdaPct}%)</div>
                  </td>
                ))}
              </tr>

              {/* DESEMBOLSOS DE CONTÊINERES (PONTE DE CAIXA) */}
              <tr className="bg-rose-500/5">
                <td className="sticky left-0 z-10 bg-card px-3 py-2 font-sans text-rose-700 dark:text-rose-400 border-r border-border">
                  (-) Desembolsos de Contêineres (Capex/Estoque)
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-rose-600 dark:text-rose-400 font-semibold">
                    {m.containerDisbursements > 0 ? `-${formatBrl(m.containerDisbursements)}` : "—"}
                  </td>
                ))}
              </tr>

              {/* FLUXO DE CAIXA LÍQUIDO DO MÊS */}
              <tr className="bg-background font-bold">
                <td className="sticky left-0 z-10 bg-background px-3 py-2 font-sans text-foreground border-r border-border">
                  (=) Fluxo de Caixa Livre do Mês
                </td>
                {monthlyDRE.map((m) => (
                  <td 
                    key={m.monthKey} 
                    className={`px-3 py-2 text-right border-r border-border/60 ${
                      m.freeCashFlow < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {m.freeCashFlow < 0 ? `-${formatBrl(Math.abs(m.freeCashFlow))}` : `+${formatBrl(m.freeCashFlow)}`}
                  </td>
                ))}
              </tr>

              {/* SALDO DE CAIXA ACUMULADO AO FIM DO MÊS */}
              <tr className="bg-muted/80 font-bold border-t-2 border-primary/40">
                <td className="sticky left-0 z-10 bg-muted px-3 py-3 font-sans text-foreground border-r border-border text-sm">
                  (=) SALDO DE CAIXA NO FIM DO MÊS
                </td>
                {monthlyDRE.map((m) => (
                  <td key={m.monthKey} className="px-3 py-3 text-right border-r border-border/60 text-foreground font-mono text-xs font-extrabold">
                    {formatBrl(m.cumulativeCash)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
