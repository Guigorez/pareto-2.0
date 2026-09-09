import React, { useState, useMemo } from "react";
import { 
  ArrowUpRight, ArrowDownRight,
  ChevronDown, ChevronUp, Search, Eye, EyeOff,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { TagBadge } from "@/components/ui/tag-badge";
import { cn } from "@/lib/utils";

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
  const [searchTerm, setSearchTerm] = useState("");
  const [showDeductions, setShowDeductions] = useState(true);
  const [showExpenses, setShowExpenses] = useState(true);
  const [showWithdrawalEngine, setShowWithdrawalEngine] = useState(true);
  const [showExpensesEngine, setShowExpensesEngine] = useState(true);

  // Formatter BRL com 2 casas decimais (ex: 1.000,00)
  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);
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
  const avgMargin = ((totalGrossMargin / totalNetRevenue) * 100).toFixed(1);
  const avgNetMargin = ((totalNetProfit / totalGrossRevenue) * 100).toFixed(1);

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

  const isAnalytical = showDeductions || showExpenses || showWithdrawalEngine || showExpensesEngine;

  return (
    <section aria-label="Visão geral financeira" className="w-full font-sans">
      <div
        data-slot="sop-general-overview"
        className="overflow-hidden rounded-lg border border-border bg-card shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/20 px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">Visão Geral Financeira</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">DRE consolidada, saques bancários e despesas operacionais por mês.</p>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground">Mai–Dez · 2026</span>
        </div>

        {/* ── 1. BARRA DE CONTROLE SUPERIOR ── */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-card px-4 py-3 sm:px-6 sm:py-4">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Busca textual */}
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar conta gerencial, receita, despesa..."
              className="h-8 pl-8 text-xs bg-card border-border rounded-md shadow-none placeholder:text-muted-foreground"
            />
          </div>

          {/* Alternador Sintética vs Analítica em estilo Notion */}
          <div className="flex items-center rounded-md border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setShowDeductions(false);
                setShowExpenses(false);
                setShowWithdrawalEngine(false);
                setShowExpensesEngine(false);
              }}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer flex items-center gap-1",
                !isAnalytical
                  ? "bg-card text-foreground shadow-2xs font-medium"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title="Visão resumida com os totais consolidados"
            >
              <EyeOff className="w-3 h-3 text-zinc-400" />
              <span>Visão Sintética</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDeductions(true);
                setShowExpenses(true);
                setShowWithdrawalEngine(true);
                setShowExpensesEngine(true);
              }}
              className={cn(
                "px-2.5 py-1 rounded-[4px] text-[11px] font-normal transition-all cursor-pointer flex items-center gap-1",
                isAnalytical
                  ? "bg-card text-foreground shadow-2xs font-medium"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title="Visão analítica detalhada com deduções e semanas abertas"
            >
              <Eye className="w-3 h-3 text-zinc-400" />
              <span>Visão Analítica</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. MATRIZ DRE ── */}
        <div className="overflow-auto select-none max-h-[calc(100dvh-304px)]">
          <table className="w-full text-left border-separate border-spacing-0 text-xs font-sans">
            {/* CABEÇALHO PURAMENTE NOTION: BRANCO, BORDAS SUTIS */}
            <thead className="sticky top-0 z-40 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-normal text-xs">
              <tr className="bg-white dark:bg-zinc-900">
                {/* 1. CONTA GERENCIAL */}
                <th className="sticky left-0 z-50 bg-white dark:bg-zinc-900 px-3.5 py-2 font-medium text-zinc-700 dark:text-zinc-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]">
                  Conta Gerencial / Mês
                </th>

                {/* 2. MESES INDIVIDUAIS */}
                {SANDBOX_DRE_DATA.map((m) => (
                  <th
                    key={m.monthKey}
                    className="px-3 py-2 text-right min-w-[125px] font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                  >
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                      {m.monthName.split("/")[0].trim()}
                    </div>
                    <span className="text-[9px] px-1 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-normal inline-block mt-0.5">
                      {m.isRealized ? "Realizado" : "Previsão"}
                    </span>
                  </th>
                ))}

                {/* 3. TOTAL ANO CONSOLIDADO (AO FINAL DE DEZEMBRO) */}
                <th className="px-3 py-2 text-right min-w-[140px] font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">TOTAL ANO 2026</div>
                  <div className="text-[10px] text-zinc-400 font-normal">Consolidado</div>
                </th>
              </tr>
            </thead>

            <tbody className="font-mono">
              {/* ── SEÇÃO 1: DRE GERENCIAL (MÊS A MÊS) ── */}
              <tr className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-9">
                <td
                  colSpan={SANDBOX_DRE_DATA.length + 2}
                  className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-[4px] bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 flex items-center justify-center shrink-0 font-bold text-[10px]">
                      1
                    </div>
                    <span className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100">
                      1. DRE GERENCIAL (MÊS A MÊS)
                    </span>
                  </div>
                </td>
              </tr>

              {/* FATURAMENTO BRUTO */}
              <tr className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors">
                <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="font-medium text-xs">(+) Faturamento Bruto (Metas)</span>
                    <button
                      type="button"
                      onClick={() => setShowDeductions(!showDeductions)}
                      className="text-[10px] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer flex items-center gap-0.5 shrink-0"
                      title={showDeductions ? "Ocultar comissões e fretes" : "Exibir comissões e fretes"}
                    >
                      <span>{showDeductions ? "Ocultar" : "Detalhes"}</span>
                      <ChevronDown className={cn("w-2.5 h-2.5 transition-transform", showDeductions && "rotate-180")} />
                    </button>
                  </div>
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`gross-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-semibold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs bg-white dark:bg-zinc-900"
                  >
                    {formatBrl(m.grossRevenue)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-xs">
                  {formatBrl(totalGrossRevenue)}
                </td>
              </tr>

              {/* DEDUÇÕES DA RECEITA */}
              {showDeductions && (
                <>
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-colors text-[11px]">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-500 dark:text-zinc-400">
                      ↳ (-) Comissões Marketplaces (21%)
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td
                        key={`comm-${m.monthKey}`}
                        className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatBrl(m.marketplaceCommission)}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatBrl(totalCommissions)}
                    </td>
                  </tr>

                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-colors text-[11px]">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-500 dark:text-zinc-400">
                      ↳ (-) Fretes Operacionais
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td
                        key={`freight-${m.monthKey}`}
                        className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatBrl(m.freightCost)}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatBrl(totalFreights)}
                    </td>
                  </tr>
                </>
              )}

              {/* FATURAMENTO LÍQUIDO */}
              <tr className="bg-zinc-50/70 dark:bg-zinc-900/60 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/60 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-xs">
                  (=) Faturamento Líquido
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`netrev-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-blue-600 dark:text-blue-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    {formatBrl(m.netRevenue)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-blue-600 dark:text-blue-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-100/40 dark:bg-zinc-800/30 text-xs">
                  {formatBrl(totalNetRevenue)}
                </td>
              </tr>

              {/* CMV */}
              <tr className="bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors">
                <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans text-zinc-700 dark:text-zinc-300 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-xs">
                  (-) CMV (Custo das Mercadorias Vendidas)
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`cmv-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    -{formatBrl(m.cmv)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-semibold text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-xs">
                  -{formatBrl(totalCMV)}
                </td>
              </tr>

              {/* MARGEM BRUTA DE CONTRIBUIÇÃO */}
              <tr className="bg-muted/30 hover:bg-muted/50 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-muted/30 px-3.5 py-1.5 font-sans text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-xs font-semibold">(=) Margem Bruta de Contribuição</span>
                    <button
                      type="button"
                      onClick={() => setShowExpenses(!showExpenses)}
                      className="text-[10px] text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-0.5 shrink-0"
                      title={showExpenses ? "Ocultar despesas operacionais" : "Exibir despesas operacionais"}
                    >
                      <span>{showExpenses ? "Ocultar" : "Detalhes"}</span>
                      <ChevronDown className={cn("w-2.5 h-2.5 transition-transform", showExpenses && "rotate-180")} />
                    </button>
                  </div>
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`gm-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-semibold text-emerald-800 dark:text-emerald-200 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    <div>{formatBrl(m.grossMargin)}</div>
                    <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">({m.grossMarginPct}%)</div>
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 bg-muted/50 text-xs">
                  <div>{formatBrl(totalGrossMargin)}</div>
                  <div className="text-[10px] font-normal text-emerald-700 dark:text-emerald-300">({avgMargin}%)</div>
                </td>
              </tr>

              {/* DESPESAS OPERACIONAIS DETALHADAS */}
              {showExpenses && (
                <>
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-colors text-[11px]">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-500 dark:text-zinc-400">
                      ↳ (-) Impostos Fiscais (~3%)
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td
                        key={`tax-${m.monthKey}`}
                        className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatBrl(m.taxes)}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatBrl(totalTaxes)}
                    </td>
                  </tr>

                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-colors text-[11px]">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-500 dark:text-zinc-400">
                      ↳ (-) Custos Fixos (Ambar, Motoboy, Folha)
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td
                        key={`fixed-${m.monthKey}`}
                        className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatBrl(m.fixedCosts)}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatBrl(totalFixedCosts)}
                    </td>
                  </tr>

                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-colors text-[11px]">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-500 dark:text-zinc-400">
                      ↳ (-) Marketing & Ads (Mercado Ads/Shopee)
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td
                        key={`ads-${m.monthKey}`}
                        className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatBrl(m.adsSpend)}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatBrl(totalAdsSpend)}
                    </td>
                  </tr>

                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/50 transition-colors text-[11px]">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-500 dark:text-zinc-400">
                      ↳ (-) Operador LisaLog (Armazenagem)
                    </td>
                    {SANDBOX_DRE_DATA.map((m) => (
                      <td
                        key={`lisa-${m.monthKey}`}
                        className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatBrl(m.lisaLogistics)}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-mono text-zinc-500 dark:text-zinc-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatBrl(totalLisaLogistics)}
                    </td>
                  </tr>
                </>
              )}

              {/* LUCRO LÍQUIDO / EBITDA OPERACIONAL */}
              <tr className="bg-muted/40 hover:bg-muted/60 font-bold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-muted/40 px-3.5 py-1.5 font-sans text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-xs">
                  (=) Lucro Líquido / EBITDA Operacional
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`profit-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    <div>{formatBrl(m.netProfit)}</div>
                    <div className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">({m.netProfitPct}%)</div>
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 bg-muted/50 text-xs">
                  <div>{formatBrl(totalNetProfit)}</div>
                  <div className="text-[10px] font-normal text-indigo-700 dark:text-indigo-300">({avgNetMargin}%)</div>
                </td>
              </tr>

              {/* ── SEÇÃO 2: MOTOR SEMANAL DE SAQUES (FIFO D+7 / D+14) ── */}
              <tr className="bg-muted/40 border-b border-zinc-200 dark:border-zinc-800">
                <td
                  colSpan={SANDBOX_DRE_DATA.length + 2}
                  className="sticky left-0 z-20 bg-muted/40 px-3.5 py-1.5 font-sans font-semibold text-foreground text-xs border-b border-zinc-200 dark:border-zinc-800"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-[4px] bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <ArrowUpRight className="w-3 h-3" />
                      </div>
                      <span className="text-[12px] font-semibold text-foreground">
                        2. MOTOR SEMANAL DE SAQUES BANCÁRIOS (REGRA FIFO ROLLING D+7 / D+14)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowWithdrawalEngine(!showWithdrawalEngine)}
                      className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-0.5"
                    >
                      <span>{showWithdrawalEngine ? "Recolher 4 Semanas" : "Expandir 4 Semanas"}</span>
                      <ChevronDown className={cn("w-2.5 h-2.5 transition-transform", showWithdrawalEngine && "rotate-180")} />
                    </button>
                  </div>
                </td>
              </tr>

              {showWithdrawalEngine && (
                <>
                  {[1, 2, 3, 4].map((semNum) => {
                    const totalW = [totalWithdrawalW1, totalWithdrawalW2, totalWithdrawalW3, totalWithdrawalW4][semNum - 1];

                    return (
                      <tr
                        key={`saque-sem-${semNum}`}
                        className="bg-white hover:bg-muted/40 dark:bg-zinc-900 transition-colors text-[11px]"
                      >
                        <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-700 dark:text-zinc-300">
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span>↳ (+) Saque Semana {semNum}</span>
                            <span className="text-[10px] text-zinc-400 font-mono">
                              {semNum === 1 ? "D+7" : semNum === 2 ? "D+14" : semNum === 3 ? "D+21" : "D+28"}
                            </span>
                          </div>
                        </td>
                        {SANDBOX_DRE_DATA.map((m) => (
                          <td
                            key={`saque-${semNum}-${m.monthKey}`}
                            className="px-3 py-1.5 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]"
                          >
                            +{formatBrl(m.withdrawalsWeeks[semNum - 1])}
                          </td>
                        ))}
                        <td className="px-3 py-1.5 text-right font-mono font-medium text-emerald-700 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-[11px]">
                          +{formatBrl(totalW)}
                        </td>
                      </tr>
                    );
                  })}
                </>
              )}

              {/* TOTAL SAQUES DO MÊS */}
              <tr className="bg-muted/30 hover:bg-muted/50 font-bold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-muted/30 px-3.5 py-1.5 font-sans text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-xs">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span>(=) TOTAL DE SAQUES RECEBIDOS</span>
                    <TagBadge color="#10b981">Entrada</TagBadge>
                  </div>
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`tot-saque-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-emerald-800 dark:text-emerald-200 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    +{formatBrl(m.totalWithdrawals)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-muted/50 text-xs">
                  +{formatBrl(totalAllWithdrawals)}
                </td>
              </tr>

              {/* ── SEÇÃO 3: CRONOGRAMA SEMANAL DE DESPESAS ── */}
              <tr className="bg-muted/40 border-b border-zinc-200 dark:border-zinc-800">
                <td
                  colSpan={SANDBOX_DRE_DATA.length + 2}
                  className="sticky left-0 z-20 bg-muted/40 px-3.5 py-1.5 font-sans font-semibold text-foreground text-xs border-b border-zinc-200 dark:border-zinc-800"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-[4px] bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                        <ArrowDownRight className="w-3 h-3" />
                      </div>
                      <span className="text-[12px] font-semibold text-foreground">
                        3. CRONOGRAMA SEMANAL DE DESPESAS OPERACIONAIS (FIXAS + VARIÁVEIS)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExpensesEngine(!showExpensesEngine)}
                      className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-0.5"
                    >
                      <span>{showExpensesEngine ? "Recolher 4 Semanas" : "Expandir 4 Semanas"}</span>
                      <ChevronDown className={cn("w-2.5 h-2.5 transition-transform", showExpensesEngine && "rotate-180")} />
                    </button>
                  </div>
                </td>
              </tr>

              {showExpensesEngine && (
                <>
                  {[1, 2, 3, 4].map((semNum) => {
                    const totalE = [totalExpensesW1, totalExpensesW2, totalExpensesW3, totalExpensesW4][semNum - 1];

                    return (
                      <tr
                        key={`desp-sem-${semNum}`}
                        className="bg-white hover:bg-muted/40 dark:bg-zinc-900 transition-colors text-[11px]"
                      >
                        <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-zinc-700 dark:text-zinc-300">
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span>↳ (-) Despesas Semana {semNum}</span>
                            <span className="text-[10px] text-zinc-400 font-sans">
                              {semNum === 1 ? "Taxas" : semNum === 2 ? "Boletos/Impostos" : semNum === 3 ? "Folha/Salários" : "Ajustes"}
                            </span>
                          </div>
                        </td>
                        {SANDBOX_DRE_DATA.map((m) => (
                          <td
                            key={`desp-${semNum}-${m.monthKey}`}
                            className="px-3 py-1.5 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]"
                          >
                            -{formatBrl(m.expensesWeeks[semNum - 1])}
                          </td>
                        ))}
                        <td className="px-3 py-1.5 text-right font-mono font-medium text-rose-700 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-[11px]">
                          -{formatBrl(totalE)}
                        </td>
                      </tr>
                    );
                  })}
                </>
              )}

              {/* TOTAL DESPESAS DO MÊS */}
              <tr className="bg-muted/30 hover:bg-muted/50 font-bold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-muted/30 px-3.5 py-1.5 font-sans text-foreground border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] text-xs">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span>(=) TOTAL DE DESPESAS PAGAS</span>
                    <TagBadge color="#f43f5e">Saída</TagBadge>
                  </div>
                </td>
                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`tot-desp-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-rose-800 dark:text-rose-200 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                  >
                    -{formatBrl(m.totalExpenses)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-rose-700 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-muted/50 text-xs">
                  -{formatBrl(totalAllExpenses)}
                </td>
              </tr>
            </tbody>

            {/* ── 3. O RODAPÉ FIXO COM GERAÇÃO OPERACIONAL LÍQUIDA ── */}
            <tfoot className="sticky bottom-0 z-30 bg-zinc-50 dark:bg-zinc-900 text-xs shadow-[0_-3px_6px_-2px_rgba(0,0,0,0.06)]">
              <tr className="bg-zinc-50 dark:bg-zinc-900 text-xs">
                <td className="sticky left-0 z-30 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-2 border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 min-w-[280px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.04)] font-sans">
                  <div className="flex items-center justify-between gap-2 w-full">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-4 h-4 rounded-[4px] bg-zinc-800 text-white dark:bg-zinc-200 dark:text-zinc-900 flex items-center justify-center shrink-0 font-bold text-[10px]">
                        =
                      </div>
                      <span className="text-[12px] font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        Geração Operacional Líquida
                      </span>
                    </div>
                    <TagBadge color="#10b981">Giro Livre</TagBadge>
                  </div>
                </td>

                {SANDBOX_DRE_DATA.map((m) => (
                  <td
                    key={`foot-m-${m.monthKey}`}
                    className="px-3 py-2 text-right border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-zinc-50 dark:bg-zinc-900 text-xs"
                  >
                    +{formatBrl(m.netOperatingCash)}
                  </td>
                ))}

                <td className="px-3 py-2 text-right border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-zinc-50 dark:bg-zinc-900 text-xs">
                  +{formatBrl(totalOperatingCash)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}
