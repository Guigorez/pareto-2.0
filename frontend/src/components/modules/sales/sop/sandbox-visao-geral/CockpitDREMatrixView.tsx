import React, { useState } from "react";
import { 
  DollarSign, TrendingUp, TrendingDown, Percent, 
  Layers, FileSpreadsheet, ArrowUpRight, ArrowDownRight,
  ChevronDown, ChevronUp, BadgePercent, Calendar,
  Sparkles, CheckCircle2, AlertCircle, Eye, EyeOff,
  Info, Clock, HelpCircle
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface DREMonthRecord {
  monthKey: string;
  monthName: string;
  isRealized: boolean;
  grossRevenue: number;
  marketplaceCommission: number;
  freightCost: number;
  netRevenue: number;
  taxes: number;
  fixedCosts: number;
  adsSpend: number;
  lisaLogistics: number;
  cmv: number;
  grossMargin: number;
  grossMarginPct: number;
  netProfit: number;
  netProfitPct: number;
  withdrawalsWeeks: [number, number, number, number];
  expensesWeeks: [number, number, number, number];
  totalWithdrawals: number;
  totalExpenses: number;
  netOperatingCash: number;
}

export const SANDBOX_DRE_DATA: DREMonthRecord[] = [
  {
    monthKey: "2026-05",
    monthName: "Mai / 2026",
    isRealized: true,
    grossRevenue: 286224.36,
    marketplaceCommission: 51215.17,
    freightCost: 18809.40,
    netRevenue: 216199.79,
    taxes: 8809.83,
    fixedCosts: 34561.43,
    adsSpend: 11078.11,
    lisaLogistics: 4872.17,
    cmv: 129097.27,
    grossMargin: 87102.52,
    grossMarginPct: 40.29,
    netProfit: 27781.00,
    netProfitPct: 9.71,
    withdrawalsWeeks: [21445.43, 32278.20, 59876.35, 71556.09],
    expensesWeeks: [1490.38, 29541.44, 15520.38, 1131.38],
    totalWithdrawals: 185156.07,
    totalExpenses: 47683.58,
    netOperatingCash: 137472.49,
  },
  {
    monthKey: "2026-06",
    monthName: "Jun / 2026",
    isRealized: true,
    grossRevenue: 282261.03,
    marketplaceCommission: 40045.74,
    freightCost: 13890.62,
    netRevenue: 228324.67,
    taxes: 11072.69,
    fixedCosts: 40634.15,
    adsSpend: 10785.95,
    lisaLogistics: 7195.15,
    cmv: 136394.93,
    grossMargin: 91929.74,
    grossMarginPct: 40.26,
    netProfit: 22241.80,
    netProfitPct: 7.88,
    withdrawalsWeeks: [32278.20, 59876.35, 54049.95, 51221.71],
    expensesWeeks: [1490.38, 27961.63, 14500.36, 1116.20],
    totalWithdrawals: 197426.21,
    totalExpenses: 45068.57,
    netOperatingCash: 152357.64,
  },
  {
    monthKey: "2026-07",
    monthName: "Jul / 2026",
    isRealized: false,
    grossRevenue: 454906.60,
    marketplaceCommission: 95530.39,
    freightCost: 15012.21,
    netRevenue: 344364.00,
    taxes: 14102.10,
    fixedCosts: 44828.00,
    adsSpend: 22745.33,
    lisaLogistics: 10070.73,
    cmv: 196497.84,
    grossMargin: 147866.16,
    grossMarginPct: 42.94,
    netProfit: 56119.74,
    netProfitPct: 12.34,
    withdrawalsWeeks: [59876.35, 54049.95, 51221.71, 74294.82],
    expensesWeeks: [1490.38, 32914.25, 13791.38, 1777.52],
    totalWithdrawals: 239442.83,
    totalExpenses: 49973.53,
    netOperatingCash: 189469.30,
  },
  {
    monthKey: "2026-08",
    monthName: "Ago / 2026",
    isRealized: false,
    grossRevenue: 426800.10,
    marketplaceCommission: 89628.02,
    freightCost: 14084.40,
    netRevenue: 323087.68,
    taxes: 13230.80,
    fixedCosts: 44828.00,
    adsSpend: 21340.01,
    lisaLogistics: 9789.17,
    cmv: 185066.00,
    grossMargin: 138021.68,
    grossMarginPct: 42.72,
    netProfit: 48833.71,
    netProfitPct: 11.44,
    withdrawalsWeeks: [54049.95, 51221.71, 74294.82, 78163.09],
    expensesWeeks: [1490.38, 33056.81, 11778.95, 1669.86],
    totalWithdrawals: 257729.57,
    totalExpenses: 47996.00,
    netOperatingCash: 209733.57,
  },
  {
    monthKey: "2026-09",
    monthName: "Set / 2026",
    isRealized: false,
    grossRevenue: 443114.50,
    marketplaceCommission: 93054.05,
    freightCost: 14622.78,
    netRevenue: 335437.67,
    taxes: 13736.55,
    fixedCosts: 44828.00,
    adsSpend: 22155.73,
    lisaLogistics: 10189.64,
    cmv: 201600.00,
    grossMargin: 133837.67,
    grossMarginPct: 39.90,
    netProfit: 42927.75,
    netProfitPct: 9.69,
    withdrawalsWeeks: [51221.71, 74294.82, 78163.09, 89988.19],
    expensesWeeks: [1490.38, 33496.46, 12111.88, 1732.35],
    totalWithdrawals: 293667.81,
    totalExpenses: 48831.07,
    netOperatingCash: 244836.74,
  },
  {
    monthKey: "2026-10",
    monthName: "Out / 2026",
    isRealized: false,
    grossRevenue: 451509.00,
    marketplaceCommission: 94816.89,
    freightCost: 14899.80,
    netRevenue: 341792.31,
    taxes: 13996.78,
    fixedCosts: 44828.00,
    adsSpend: 22575.45,
    lisaLogistics: 10382.48,
    cmv: 208289.00,
    grossMargin: 133503.31,
    grossMarginPct: 39.06,
    netProfit: 41720.54,
    netProfitPct: 9.24,
    withdrawalsWeeks: [74294.82, 78163.09, 89988.19, 86670.82],
    expensesWeeks: [1490.38, 33722.68, 14068.06, 1764.51],
    totalWithdrawals: 329116.92,
    totalExpenses: 51045.63,
    netOperatingCash: 278071.29,
  },
  {
    monthKey: "2026-11",
    monthName: "Nov / 2026 (BF)",
    isRealized: false,
    grossRevenue: 706148.00,
    marketplaceCommission: 148291.08,
    freightCost: 23302.88,
    netRevenue: 534554.04,
    taxes: 21890.59,
    fixedCosts: 44828.00,
    adsSpend: 35307.40,
    lisaLogistics: 16235.95,
    cmv: 354530.00,
    grossMargin: 180024.04,
    grossMarginPct: 33.68,
    netProfit: 61762.10,
    netProfitPct: 8.75,
    withdrawalsWeeks: [78163.09, 89988.19, 86670.82, 139906.00],
    expensesWeeks: [1490.38, 40584.93, 16858.67, 2739.91],
    totalWithdrawals: 394728.10,
    totalExpenses: 61673.89,
    netOperatingCash: 333054.21,
  },
  {
    monthKey: "2026-12",
    monthName: "Dez / 2026",
    isRealized: false,
    grossRevenue: 922573.00,
    marketplaceCommission: 193740.33,
    freightCost: 30444.91,
    netRevenue: 698387.76,
    taxes: 28599.76,
    fixedCosts: 44828.00,
    adsSpend: 46128.65,
    lisaLogistics: 21210.18,
    cmv: 462528.00,
    grossMargin: 235859.76,
    grossMarginPct: 33.77,
    netProfit: 95163.27,
    netProfitPct: 10.32,
    withdrawalsWeeks: [89988.19, 86670.82, 139906.00, 156043.72],
    expensesWeeks: [1490.38, 46417.35, 20014.43, 3568.93],
    totalWithdrawals: 472608.73,
    totalExpenses: 71491.09,
    netOperatingCash: 401117.64,
  }
];

export function CockpitDREMatrixView() {
  const [showDeductions, setShowDeductions] = useState(true);
  const [showExpenses, setShowExpenses] = useState(true);
  const [showWithdrawalEngine, setShowWithdrawalEngine] = useState(true);
  const [showExpensesEngine, setShowExpensesEngine] = useState(true);

  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(val);
  };

  // Totais do Ano Completo (Full Year Sums)
  const totalGrossRevenue = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.grossRevenue, 0);
  const totalCommissions = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.marketplaceCommission, 0);
  const totalFreights = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.freightCost, 0);
  const totalNetRevenue = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.netRevenue, 0);
  const totalTaxes = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.taxes, 0);
  const totalFixedCosts = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.fixedCosts, 0);
  const totalAdsSpend = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.adsSpend, 0);
  const totalLisaLogistics = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.lisaLogistics, 0);
  const totalCMV = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.cmv, 0);
  const totalGrossMargin = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.grossMargin, 0);
  const totalNetProfit = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.netProfit, 0);
  const totalOperatingCash = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.netOperatingCash, 0);
  const avgMargin = (totalGrossMargin / totalNetRevenue * 100).toFixed(1);
  const avgNetMargin = (totalNetProfit / totalGrossRevenue * 100).toFixed(1);

  // Totais Semanais de Saques do Ano
  const totalWithdrawalW1 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.withdrawalsWeeks[0], 0);
  const totalWithdrawalW2 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.withdrawalsWeeks[1], 0);
  const totalWithdrawalW3 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.withdrawalsWeeks[2], 0);
  const totalWithdrawalW4 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.withdrawalsWeeks[3], 0);
  const totalAllWithdrawals = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.totalWithdrawals, 0);

  // Totais Semanais de Despesas do Ano
  const totalExpensesW1 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.expensesWeeks[0], 0);
  const totalExpensesW2 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.expensesWeeks[1], 0);
  const totalExpensesW3 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.expensesWeeks[2], 0);
  const totalExpensesW4 = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.expensesWeeks[3], 0);
  const totalAllExpenses = SANDBOX_DRE_DATA.reduce((acc, m) => acc + m.totalExpenses, 0);

  const maxMonthProfit = Math.max(...SANDBOX_DRE_DATA.map(m => m.netProfit));

  return (
    <div className="space-y-4">
      {/* 1. TOP HIGHLIGHTS EXECUTIVOS */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Faturamento Bruto (8 Meses)
          </span>
          <div className="text-xl font-bold font-mono tracking-tight text-foreground">
            {formatBrl(totalGrossRevenue)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Metas de todas as famílias</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Total Saques de Vendas (FIFO)
          </span>
          <div className="text-xl font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
            +{formatBrl(totalAllWithdrawals)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Repasses D+7/D+14 recebidos na conta</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Total Despesas Operacionais
          </span>
          <div className="text-xl font-bold font-mono tracking-tight text-rose-600 dark:text-rose-400">
            -{formatBrl(totalAllExpenses)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Contas e estrutura da empresa</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block mb-1">
            Geração Operacional Líquida
          </span>
          <div className="text-xl font-bold font-mono tracking-tight text-indigo-600 dark:text-indigo-400">
            +{formatBrl(totalOperatingCash)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Caixa livre para contêineres</p>
        </div>
      </div>

      {/* 2. TABELA COMPLETA COM DRE + MOTOR SEMANAL DE SAQUES + MOTOR DE DESPESAS */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        <div className="p-3 bg-muted/40 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-foreground">
              Visão 1: DRE Gerencial Completo & Motor Semanal de Saques e Despesas (Planilha Oficial)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const next = !showDeductions;
                setShowDeductions(next);
                setShowExpenses(next);
                setShowWithdrawalEngine(next);
                setShowExpensesEngine(next);
              }}
              className="h-7 text-[11px] gap-1 cursor-pointer"
            >
              {showDeductions ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              {showDeductions ? "Visão Sintética (Resumida)" : "Visão Analítica (Detalhada)"}
            </Button>
            <Badge variant="outline" className="text-xs font-mono font-semibold bg-muted text-foreground border-border">
              Novoon Oficial 2026
            </Badge>
          </div>
        </div>

        <div className="overflow-x-auto select-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/60 border-b border-border text-[11px] font-bold text-muted-foreground">
                <th className="sticky left-0 z-20 bg-muted/90 px-3 py-2 border-r border-border min-w-[280px] backdrop-blur-xs">
                  Conta Gerencial / Mês
                </th>
                {/* COLUNA TOTAL ANO COMPLETO */}
                <th className="px-3 py-2 text-right min-w-[140px] font-mono border-r-2 border-primary/40 bg-primary/10 text-primary">
                  <div className="font-extrabold">TOTAL ANO 2026</div>
                  <div className="text-[9px] font-sans font-normal">Consolidado</div>
                </th>
                {SANDBOX_DRE_DATA.map((m) => (
                  <th key={m.monthKey} className="px-3 py-2 text-right min-w-[125px] font-mono border-r border-border/60">
                    <div className="font-bold text-foreground">{m.monthName.split("/")[0]}</div>
                    <Badge variant="outline" className={`text-[8px] px-1 py-0 mt-0.5 font-sans ${
                      m.isRealized ? "bg-zinc-500/10 text-zinc-600 border-zinc-500/20" : "bg-primary/10 text-primary border-primary/20"
                    }`}>
                      {m.isRealized ? "Realizado" : "Previsão"}
                    </Badge>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60 font-mono">
              {/* ── SEÇÃO 1: DRE CONTÁBIL MÊS A MÊS ── */}
              <tr className="bg-muted/30 border-y border-border">
                <td colSpan={SANDBOX_DRE_DATA.length + 2} className="px-3 py-1.5 font-sans font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-primary" />
                  1. DRE GERENCIAL (MÊS A MÊS)
                </td>
              </tr>

              {/* FATURAMENTO BRUTO */}
              <tr className="bg-background hover:bg-muted/20 font-bold">
                <td className="sticky left-0 z-10 bg-background px-3 py-2 font-sans text-foreground border-r border-border flex items-center justify-between">
                  <span>(+) Faturamento Bruto (Metas)</span>
                  <button 
                    onClick={() => setShowDeductions(!showDeductions)}
                    className="text-[10px] text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-0.5"
                  >
                    {showDeductions ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </td>
                <td className="px-3 py-2 text-right border-r-2 border-primary/40 bg-primary/5 text-foreground font-extrabold">
                  {formatBrl(totalGrossRevenue)}
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-foreground font-bold">
                    {formatBrl(m.grossRevenue)}
                  </td>
                ))}
              </tr>

              {/* DEDUÇÕES */}
              {showDeductions && (
                <>
                  <tr className="bg-muted/10 text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                      (-) Comissões Marketplaces (21%)
                    </td>
                    <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-primary/5 text-[11px]">
                      -{formatBrl(totalCommissions)}
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                        -{formatBrl(m.marketplaceCommission)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-muted/10 text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                      (-) Fretes Operacionais
                    </td>
                    <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-primary/5 text-[11px]">
                      -{formatBrl(totalFreights)}
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                        -{formatBrl(m.freightCost)}
                      </td>
                    ))}
                  </tr>
                </>
              )}

              {/* FATURAMENTO LÍQUIDO */}
              <tr className="bg-muted/40 font-bold border-y border-border">
                <td className="sticky left-0 z-10 bg-muted/80 px-3 py-2 font-sans text-foreground border-r border-border">
                  (=) Faturamento Líquido
                </td>
                <td className="px-3 py-2 text-right border-r-2 border-primary/40 bg-primary/10 text-primary font-extrabold">
                  {formatBrl(totalNetRevenue)}
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-primary font-bold">
                    {formatBrl(m.netRevenue)}
                  </td>
                ))}
              </tr>

              {/* CMV */}
              <tr className="bg-background hover:bg-muted/20">
                <td className="sticky left-0 z-10 bg-background px-3 py-2 font-sans text-muted-foreground border-r border-border">
                  (-) CMV (Custo das Mercadorias Vendidas)
                </td>
                <td className="px-3 py-2 text-right border-r-2 border-primary/40 bg-primary/5 text-rose-600 font-bold">
                  -{formatBrl(totalCMV)}
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-rose-600 dark:text-rose-400">
                    -{formatBrl(m.cmv)}
                  </td>
                ))}
              </tr>

              {/* MARGEM BRUTA */}
              <tr className="bg-emerald-500/5 font-bold">
                <td className="sticky left-0 z-10 bg-card px-3 py-2 font-sans text-emerald-700 dark:text-emerald-400 border-r border-border flex items-center justify-between">
                  <span>(=) Margem Bruta de Contribuição</span>
                  <button 
                    onClick={() => setShowExpenses(!showExpenses)}
                    className="text-[10px] text-emerald-700 dark:text-emerald-400 hover:opacity-80 cursor-pointer flex items-center gap-0.5"
                  >
                    {showExpenses ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </td>
                <td className="px-3 py-2 text-right border-r-2 border-primary/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-extrabold">
                  <div>{formatBrl(totalGrossMargin)}</div>
                  <div className="text-[9px] font-normal">({avgMargin}%)</div>
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-emerald-600 dark:text-emerald-400">
                    <div>{formatBrl(m.grossMargin)}</div>
                    <div className="text-[10px] font-normal text-muted-foreground">({m.grossMarginPct}%)</div>
                  </td>
                ))}
              </tr>

              {/* DESPESAS OPERACIONAIS */}
              {showExpenses && (
                <>
                  <tr className="bg-muted/10 text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                      (-) Impostos Fiscais (~3%)
                    </td>
                    <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-primary/5 text-[11px]">
                      -{formatBrl(totalTaxes)}
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                        -{formatBrl(m.taxes)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-muted/10 text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                      (-) Custos Fixos (Ambar, Motoboy, Folha)
                    </td>
                    <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-primary/5 text-[11px]">
                      -{formatBrl(totalFixedCosts)}
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                        -{formatBrl(m.fixedCosts)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-muted/10 text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                      (-) Marketing & Ads (Mercado Ads/Shopee)
                    </td>
                    <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-primary/5 text-[11px]">
                      -{formatBrl(totalAdsSpend)}
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                        -{formatBrl(m.adsSpend)}
                      </td>
                    ))}
                  </tr>

                  <tr className="bg-muted/10 text-muted-foreground">
                    <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-[11px]">
                      (-) Operador LisaLog (Armazenagem)
                    </td>
                    <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-primary/5 text-[11px]">
                      -{formatBrl(totalLisaLogistics)}
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-[11px]">
                        -{formatBrl(m.lisaLogistics)}
                      </td>
                    ))}
                  </tr>
                </>
              )}

              {/* LUCRO LÍQUIDO / EBITDA */}
              <tr className="bg-indigo-500/10 font-bold border-y-2 border-indigo-500/30">
                <td className="sticky left-0 z-10 bg-card px-3 py-2.5 font-sans text-indigo-700 dark:text-indigo-300 border-r border-border">
                  (=) Lucro Líquido / EBITDA Operacional
                </td>
                <td className="px-3 py-2.5 text-right border-r-2 border-primary/40 bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-extrabold">
                  <div>{formatBrl(totalNetProfit)}</div>
                  <div className="text-[9px] font-normal">({avgNetMargin}%)</div>
                </td>
                {SANDBOX_DRE_DATA.map((m) => {
                  const intensityPct = Math.round((m.netProfit / maxMonthProfit) * 100);

                  return (
                    <td key={m.monthKey} className="px-3 py-2.5 text-right border-r border-border/60 text-indigo-600 dark:text-indigo-400 font-bold relative">
                      <div 
                        className="absolute bottom-0 left-0 h-1 bg-indigo-500/40 rounded-t"
                        style={{ width: `${intensityPct}%` }}
                      />
                      <div>{formatBrl(m.netProfit)}</div>
                      <div className="text-[10px] font-normal text-muted-foreground">({m.netProfitPct}%)</div>
                    </td>
                  );
                })}
              </tr>

              {/* ── SEÇÃO 2: MOTOR SEMANAL DE SAQUES (FIFO LAG D+7 / D+14) ── */}
              <tr className="bg-emerald-500/15 border-y-2 border-emerald-500/40">
                <td colSpan={SANDBOX_DRE_DATA.length + 2} className="px-3 py-2 font-sans font-bold text-emerald-900 dark:text-emerald-300 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ArrowUpRight className="w-4 h-4 text-emerald-600" />
                    <span>2. MOTOR SEMANAL DE SAQUES BANCÁRIOS (REGRA FIFO ROLLING D+7 / D+14)</span>
                  </div>
                  <button
                    onClick={() => setShowWithdrawalEngine(!showWithdrawalEngine)}
                    className="text-[11px] text-emerald-800 dark:text-emerald-400 font-normal hover:underline cursor-pointer flex items-center gap-1"
                  >
                    {showWithdrawalEngine ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    {showWithdrawalEngine ? "Recolher 4 Semanas" : "Expandir 4 Semanas"}
                  </button>
                </td>
              </tr>

              {showWithdrawalEngine && (
                <>
                  {[1, 2, 3, 4].map((semNum) => {
                    const totalW = [totalWithdrawalW1, totalWithdrawalW2, totalWithdrawalW3, totalWithdrawalW4][semNum - 1];

                    return (
                      <tr key={`saque-sem-${semNum}`} className="bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors">
                        <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-foreground flex items-center justify-between">
                          <span>(+) Saque Semana {semNum}</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {semNum === 1 ? "D+7" : semNum === 2 ? "D+14" : semNum === 3 ? "D+21" : "D+28"}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold text-[11px]">
                          +{formatBrl(totalW)}
                        </td>
                        {SANDBOX_DRE_DATA.map((m) => (
                          <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-emerald-600 dark:text-emerald-400 text-[11px]">
                            +{formatBrl(m.withdrawalsWeeks[semNum - 1])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </>
              )}

              {/* TOTAL SAQUES DO MÊS */}
              <tr className="bg-emerald-500/10 font-bold border-y border-emerald-500/30">
                <td className="sticky left-0 z-10 bg-emerald-500/20 px-3 py-2 font-sans text-emerald-800 dark:text-emerald-300 border-r border-border flex items-center justify-between">
                  <span>(=) TOTAL DE SAQUES RECEBIDOS</span>
                  <Badge variant="outline" className="text-[9px] bg-emerald-500/20 text-emerald-700 border-emerald-500/30">
                    Entrada
                  </Badge>
                </td>
                <td className="px-3 py-2 text-right border-r-2 border-primary/40 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-extrabold">
                  +{formatBrl(totalAllWithdrawals)}
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-emerald-700 dark:text-emerald-300 font-bold">
                    +{formatBrl(m.totalWithdrawals)}
                  </td>
                ))}
              </tr>

              {/* ── SEÇÃO 3: CRONOGRAMA SEMANAL DE DESPESAS ── */}
              <tr className="bg-rose-500/15 border-y-2 border-rose-500/40">
                <td colSpan={SANDBOX_DRE_DATA.length + 2} className="px-3 py-2 font-sans font-bold text-rose-900 dark:text-rose-300 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ArrowDownRight className="w-4 h-4 text-rose-600" />
                    <span>3. CRONOGRAMA SEMANAL DE DESPESAS OPERACIONAIS (FIXAS + VARIÁVEIS)</span>
                  </div>
                  <button
                    onClick={() => setShowExpensesEngine(!showExpensesEngine)}
                    className="text-[11px] text-rose-800 dark:text-rose-400 font-normal hover:underline cursor-pointer flex items-center gap-1"
                  >
                    {showExpensesEngine ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    {showExpensesEngine ? "Recolher 4 Semanas" : "Expandir 4 Semanas"}
                  </button>
                </td>
              </tr>

              {showExpensesEngine && (
                <>
                  {[1, 2, 3, 4].map((semNum) => {
                    const totalE = [totalExpensesW1, totalExpensesW2, totalExpensesW3, totalExpensesW4][semNum - 1];

                    return (
                      <tr key={`despesa-sem-${semNum}`} className="bg-rose-500/5 hover:bg-rose-500/10 transition-colors">
                        <td className="sticky left-0 z-10 bg-background px-3 py-1.5 font-sans pl-6 border-r border-border text-foreground flex items-center justify-between">
                          <span>(-) Despesas Semana {semNum}</span>
                          <span className="text-[10px] text-muted-foreground font-sans">
                            {semNum === 1 ? "Taxas" : semNum === 2 ? "Boletos/Impostos" : semNum === 3 ? "Folha/Salários" : "Ajustes"}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-right border-r-2 border-primary/40 bg-rose-500/10 text-rose-700 dark:text-rose-400 font-semibold text-[11px]">
                          -{formatBrl(totalE)}
                        </td>
                        {SANDBOX_DRE_DATA.map((m) => (
                          <td key={m.monthKey} className="px-3 py-1.5 text-right border-r border-border/60 text-rose-600 dark:text-rose-400 text-[11px]">
                            -{formatBrl(m.expensesWeeks[semNum - 1])}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </>
              )}

              {/* TOTAL DESPESAS DO MÊS */}
              <tr className="bg-rose-500/10 font-bold border-y border-rose-500/30">
                <td className="sticky left-0 z-10 bg-rose-500/20 px-3 py-2 font-sans text-rose-800 dark:text-rose-300 border-r border-border flex items-center justify-between">
                  <span>(=) TOTAL DE DESPESAS PAGAS</span>
                  <Badge variant="outline" className="text-[9px] bg-rose-500/20 text-rose-700 border-rose-500/30">
                    Saída
                  </Badge>
                </td>
                <td className="px-3 py-2 text-right border-r-2 border-primary/40 bg-rose-500/20 text-rose-800 dark:text-rose-300 font-extrabold">
                  -{formatBrl(totalAllExpenses)}
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-2 text-right border-r border-border/60 text-rose-700 dark:text-rose-300 font-bold">
                    -{formatBrl(m.totalExpenses)}
                  </td>
                ))}
              </tr>

              {/* ── LINHA MESTRE: GERAÇÃO OPERACIONAL LÍQUIDA (SAQUES - DESPESAS) ── */}
              <tr className="bg-indigo-500/15 font-bold border-t-2 border-indigo-500/50">
                <td className="sticky left-0 z-10 bg-indigo-500/25 px-3 py-3 font-sans text-indigo-900 dark:text-indigo-200 border-r border-border text-sm flex items-center justify-between">
                  <span>(=) GERAÇÃO OPERACIONAL LÍQUIDA (SAQUES - DESPESAS)</span>
                  <Badge variant="outline" className="text-[10px] bg-indigo-500/30 text-indigo-700 dark:text-indigo-300 border-indigo-500/40">
                    Giro Livre
                  </Badge>
                </td>
                <td className="px-3 py-3 text-right border-r-2 border-primary/40 bg-indigo-500/20 text-indigo-900 dark:text-indigo-200 font-extrabold text-xs">
                  +{formatBrl(totalOperatingCash)}
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td key={m.monthKey} className="px-3 py-3 text-right border-r border-border/60 text-indigo-800 dark:text-indigo-300 font-extrabold text-xs">
                    +{formatBrl(m.netOperatingCash)}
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
