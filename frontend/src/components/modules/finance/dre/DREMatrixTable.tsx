"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  Percent,
  Coins,
  Receipt,
  Store,
  Wallet,
  TrendingUp,
  Layers,
  Sparkles,
} from "lucide-react";
import { TagBadge } from "@/components/ui/tag-badge";
import { cn, formatCurrency } from "@/lib/utils";
import { DREOperationalMonthRecord, DREViewMode, DREDensity } from "@/types/dre";

interface DREMatrixTableProps {
  data: DREOperationalMonthRecord[];
  plannedData?: DREOperationalMonthRecord[];
  viewMode: DREViewMode;
  density: DREDensity;
  searchTerm?: string;
}

export function DREMatrixTable({
  data,
  plannedData = [],
  viewMode,
  density,
  searchTerm = "",
}: DREMatrixTableProps) {
  // Collapsible Block States
  const [showRevenueBreakdown, setShowRevenueBreakdown] = useState(density === "analytical");
  const [showProductBreakdown, setShowProductBreakdown] = useState(density === "analytical");
  const [showSalesExpenses, setShowSalesExpenses] = useState(density === "analytical");
  const [showFixedBreakdown, setShowFixedBreakdown] = useState(density === "analytical");
  const [showDifalBlock, setShowDifalBlock] = useState(density === "analytical");
  const [showRepasseBlock, setShowRepasseBlock] = useState(density === "analytical");
  const [showRepasseExpenses, setShowRepasseExpenses] = useState(density === "analytical");
  const [showUnitEconomics, setShowUnitEconomics] = useState(density === "analytical");
  const [showWithdrawalEngine, setShowWithdrawalEngine] = useState(density === "analytical");
  const [showExpensesEngine, setShowExpensesEngine] = useState(density === "analytical");

  // Sync density changes
  useEffect(() => {
    const isAnalytical = density === "analytical";
    setShowRevenueBreakdown(isAnalytical);
    setShowProductBreakdown(isAnalytical);
    setShowSalesExpenses(isAnalytical);
    setShowFixedBreakdown(isAnalytical);
    setShowDifalBlock(isAnalytical);
    setShowRepasseBlock(isAnalytical);
    setShowRepasseExpenses(isAnalytical);
    setShowUnitEconomics(isAnalytical);
    setShowWithdrawalEngine(isAnalytical);
    setShowExpensesEngine(isAnalytical);
  }, [density]);

  const activeData = useMemo(() => {
    if (viewMode === "planned" && plannedData.length > 0) {
      return plannedData;
    }
    return data;
  }, [viewMode, data, plannedData]);

  // Full Period Sums
  const totalGrossRevenue = activeData.reduce((acc, m) => acc + m.grossRevenue, 0);
  const totalVirtualStore = activeData.reduce((acc, m) => acc + (m.virtualStoreRevenue ?? 0), 0);
  const totalMarketplaces = activeData.reduce((acc, m) => acc + (m.marketplaceRevenue ?? m.grossRevenue), 0);
  const totalTaxes = activeData.reduce((acc, m) => acc + m.taxes, 0);
  const totalReturns = activeData.reduce((acc, m) => acc + (m.returns ?? 0), 0);
  const totalNetRevenue = activeData.reduce((acc, m) => acc + m.netRevenue, 0);

  const totalCMV = activeData.reduce((acc, m) => acc + m.cmv, 0);
  const totalLisaVar = activeData.reduce((acc, m) => acc + (m.lisaVariable ?? 0), 0);
  const totalGrossProfit = activeData.reduce((acc, m) => acc + (m.grossProfit ?? m.grossMargin), 0);

  const totalCommissions = activeData.reduce((acc, m) => acc + m.marketplaceCommission, 0);
  const totalFreights = activeData.reduce((acc, m) => acc + m.freightCost, 0);
  const totalAds = activeData.reduce((acc, m) => acc + m.adsSpend, 0);
  const totalContributionMargin = activeData.reduce(
    (acc, m) => acc + (m.contributionMargin ?? (m.grossMargin - m.adsSpend)),
    0
  );

  const totalFixedCosts = activeData.reduce((acc, m) => acc + m.fixedCosts, 0);
  const totalLisaFixed = activeData.reduce((acc, m) => acc + (m.lisaFixed ?? m.lisaLogistics), 0);
  const totalSalaries = activeData.reduce((acc, m) => acc + (m.salariesNovoon ?? 0), 0);
  const totalThirdParty = activeData.reduce((acc, m) => acc + (m.thirdPartyPayments ?? 0), 0);
  const totalTech = activeData.reduce((acc, m) => acc + (m.techAndSystems ?? 0), 0);
  const totalOtherAdmin = activeData.reduce((acc, m) => acc + (m.otherAdminExpenses ?? 0), 0);

  const totalEbitda = activeData.reduce((acc, m) => acc + (m.ebitda ?? m.netProfit), 0);
  const totalNetProfit = activeData.reduce((acc, m) => acc + m.netProfit, 0);

  // DIFAL Sums
  const totalDifalGeneral = activeData.reduce((acc, m) => acc + (m.difalGeneral ?? 0), 0);
  const totalDifalPaid = activeData.reduce((acc, m) => acc + (m.difalPaid ?? 0), 0);
  const totalDifalPayable = activeData.reduce((acc, m) => acc + (m.difalPayable ?? 0), 0);
  const latestDifalAccum = activeData[activeData.length - 1]?.difalAccumulated ?? 0;
  const totalNetResultReal = activeData.reduce((acc, m) => acc + (m.netResultReal ?? (m.netProfit - (m.difalGeneral ?? 0))), 0);
  const latestProjectAccum = activeData[activeData.length - 1]?.projectNovoonAccumulated ?? 0;

  // Repasse Sums
  const totalRepasseShopee = activeData.reduce((acc, m) => acc + (m.withdrawalsMarketplaces?.shopee ?? 0), 0);
  const totalRepasseMeli = activeData.reduce((acc, m) => acc + (m.withdrawalsMarketplaces?.meli ?? 0), 0);
  const totalRepasseAmazon = activeData.reduce((acc, m) => acc + (m.withdrawalsMarketplaces?.amazon ?? 0), 0);
  const totalRepasseMagalu = activeData.reduce((acc, m) => acc + (m.withdrawalsMarketplaces?.magalu ?? 0), 0);
  const totalRepasseAll = activeData.reduce((acc, m) => acc + (m.withdrawalsMarketplaces?.total ?? 0), 0);

  const totalSimplesRepasse = activeData.reduce((acc, m) => acc + (m.operatingExpenses?.simples ?? 0), 0);
  const totalAdsRepasse = activeData.reduce((acc, m) => acc + (m.operatingExpenses?.ads ?? 0), 0);
  const totalStorageRepasse = activeData.reduce((acc, m) => acc + (m.operatingExpenses?.storage ?? 0), 0);
  const totalSalariesRepasse = activeData.reduce((acc, m) => acc + (m.operatingExpenses?.officeSalaries ?? 0), 0);
  const totalSaldoFinalRepasse = activeData.reduce((acc, m) => acc + (m.operatingExpenses?.finalBalance ?? 0), 0);

  // Weekly sums
  const totalWithdrawalW1 = activeData.reduce((acc, m) => acc + m.withdrawalsWeeks[0], 0);
  const totalWithdrawalW2 = activeData.reduce((acc, m) => acc + m.withdrawalsWeeks[1], 0);
  const totalWithdrawalW3 = activeData.reduce((acc, m) => acc + m.withdrawalsWeeks[2], 0);
  const totalWithdrawalW4 = activeData.reduce((acc, m) => acc + m.withdrawalsWeeks[3], 0);
  const totalAllWithdrawals = activeData.reduce((acc, m) => acc + m.totalWithdrawals, 0);

  const totalExpensesW1 = activeData.reduce((acc, m) => acc + m.expensesWeeks[0], 0);
  const totalExpensesW2 = activeData.reduce((acc, m) => acc + m.expensesWeeks[1], 0);
  const totalExpensesW3 = activeData.reduce((acc, m) => acc + m.expensesWeeks[2], 0);
  const totalExpensesW4 = activeData.reduce((acc, m) => acc + m.expensesWeeks[3], 0);
  const totalAllExpenses = activeData.reduce((acc, m) => acc + m.totalExpenses, 0);
  const totalOperatingCash = activeData.reduce((acc, m) => acc + m.netOperatingCash, 0);

  // Unit Economics aggregates
  const totalOrders = activeData.reduce((acc, m) => acc + (m.salesProfile?.ordersCount ?? 0), 0);
  const totalItemsSold = activeData.reduce((acc, m) => acc + (m.salesProfile?.productsSold ?? 0), 0);
  const avgTicketPeriod = totalOrders > 0 ? totalGrossRevenue / totalOrders : 0;
  const avgMarkupPeriod =
    totalCMV > 0 ? (totalGrossRevenue / totalCMV).toFixed(2) : "0.00";

  // Percentages
  const avgGrossMarginPct = totalNetRevenue > 0 ? ((totalGrossProfit / totalNetRevenue) * 100).toFixed(1) : "0.0";
  const avgContribMarginPct = totalNetRevenue > 0 ? ((totalContributionMargin / totalNetRevenue) * 100).toFixed(1) : "0.0";
  const avgNetMarginPct = totalGrossRevenue > 0 ? ((totalNetProfit / totalGrossRevenue) * 100).toFixed(1) : "0.0";

  const matchesSearch = (label: string) => {
    if (!searchTerm.trim()) return true;
    return label.toLowerCase().includes(searchTerm.toLowerCase().trim());
  };

  if (!activeData || activeData.length === 0) {
    return (
      <div className="p-8 text-center text-muted-foreground border border-border rounded-lg bg-card text-xs">
        Nenhum dado financeiro encontrado para o período selecionado.
      </div>
    );
  }

  return (
    <div className="w-full font-sans overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="overflow-auto max-h-[calc(100dvh-250px)]">
        <table className="w-full text-left border-separate border-spacing-0 text-xs font-sans">
          {/* ── CABEÇALHO NOTION GRADE ── */}
          <thead className="sticky top-0 z-40 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 font-normal text-xs">
            <tr className="bg-white dark:bg-zinc-900">
              <th className="sticky left-0 z-50 bg-white dark:bg-zinc-900 px-3.5 py-2.5 font-semibold text-zinc-800 dark:text-zinc-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                Plano de Contas Gerencial / Mês
              </th>

              {activeData.map((m) => (
                <th
                  key={m.monthKey}
                  className="px-3 py-2 text-right min-w-[130px] font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                >
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                    {m.monthName.split("/")[0].trim()}
                  </div>
                  <span
                    className={cn(
                      "text-[9px] px-1 py-0.2 rounded font-normal inline-block mt-0.5",
                      m.isRealized
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/50"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                    )}
                  >
                    {m.isRealized ? "Realizado" : "Planejado"}
                  </span>
                </th>
              ))}

              <th className="px-3 py-2 text-right min-w-[145px] font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">TOTAL PERÍODO</div>
                <div className="text-[10px] text-muted-foreground font-normal">Consolidado</div>
              </th>
            </tr>
          </thead>

          <tbody className="font-mono text-xs">
            {/* ════════════════════════════════════════════════════════════════
                1. BLOCO DE RECEITA (FATURAMENTO BRUTO & RECEITA LÍQUIDA)
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-[4px] bg-blue-600 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                      1
                    </div>
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      1. BLOCO DE RECEITA
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRevenueBreakdown(!showRevenueBreakdown)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showRevenueBreakdown ? "Recolher Linhas" : "Detalhar Canais & Impostos"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showRevenueBreakdown && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {/* (+) FATURAMENTO BRUTO TOTAL */}
            {matchesSearch("Faturamento Bruto Total") && (
              <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 transition-colors">
                <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                  (+) FATURAMENTO BRUTO TOTAL
                </td>
                {activeData.map((m) => (
                  <td
                    key={`gross-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800"
                  >
                    {formatCurrency(m.grossRevenue)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  {formatCurrency(totalGrossRevenue)}
                </td>
              </tr>
            )}

            {showRevenueBreakdown && (
              <>
                {/* ↳ Faturamento Loja Virtual */}
                {matchesSearch("Loja Virtual") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ Faturamento Loja Virtual
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`vstore-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        {formatCurrency(m.virtualStoreRevenue ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      {formatCurrency(totalVirtualStore)}
                    </td>
                  </tr>
                )}

                {/* ↳ Faturamento Marketplaces */}
                {matchesSearch("Marketplaces") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ Faturamento Marketplaces
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`mkt-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        {formatCurrency(m.marketplaceRevenue ?? m.grossRevenue)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      {formatCurrency(totalMarketplaces)}
                    </td>
                  </tr>
                )}

                {/* ↳ (-) Impostos sobre Faturamento */}
                {matchesSearch("Impostos") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-rose-600 dark:text-rose-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ (-) Impostos Fiscais (Simples / ICMS)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`tax-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.taxes)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalTaxes)}
                    </td>
                  </tr>
                )}

                {/* ↳ (-) Devoluções e Cancelamentos */}
                {matchesSearch("Devoluções") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ (-) Devoluções e Cancelamentos
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`ret-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        {m.returns ? `-${formatCurrency(m.returns)}` : "R$ 0,00"}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      {totalReturns ? `-${formatCurrency(totalReturns)}` : "R$ 0,00"}
                    </td>
                  </tr>
                )}
              </>
            )}

            {/* (=) RECEITA LÍQUIDA */}
            {matchesSearch("Receita Líquida") && (
              <tr className="bg-blue-50/40 dark:bg-blue-950/20 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-blue-50/60 dark:bg-blue-950/40 px-3.5 py-1.5 font-sans text-blue-900 dark:text-blue-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                  (=) RECEITA LÍQUIDA
                </td>
                {activeData.map((m) => (
                  <td
                    key={`netrev-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-blue-700 dark:text-blue-300 border-b border-r border-zinc-200 dark:border-zinc-800"
                  >
                    {formatCurrency(m.netRevenue)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-blue-700 dark:text-blue-300 border-b border-r border-zinc-200 dark:border-zinc-800 bg-blue-100/40 dark:bg-blue-950/40">
                  {formatCurrency(totalNetRevenue)}
                </td>
              </tr>
            )}

            {/* ════════════════════════════════════════════════════════════════
                2. BLOCO DO PRODUTO (O CUSTO DA MERCADORIA & LUCRO BRUTO)
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-[4px] bg-amber-600 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                      2
                    </div>
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      2. BLOCO DO PRODUTO (Custo da Mercadoria)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProductBreakdown(!showProductBreakdown)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showProductBreakdown ? "Recolher" : "Ver CMV & Lisa Variável"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showProductBreakdown && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {/* (-) CMV */}
            {matchesSearch("CMV") && (
              <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-rose-600 dark:text-rose-400">
                <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-medium border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                  (-) CMV (Custo da Mercadoria Vendida)
                </td>
                {activeData.map((m) => (
                  <td
                    key={`cmv-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                  >
                    -{formatCurrency(m.cmv)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  -{formatCurrency(totalCMV)}
                </td>
              </tr>
            )}

            {/* ↳ (-) Lisa Variável */}
            {showProductBreakdown && matchesSearch("Lisa Variável") && (
              <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-rose-500 dark:text-rose-400">
                <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                  ↳ (-) Lisa Variável (Picking & Packing)
                </td>
                {activeData.map((m) => (
                  <td
                    key={`lisav-${m.monthKey}`}
                    className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                  >
                    -{formatCurrency(m.lisaVariable ?? 0)}
                  </td>
                ))}
                <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  -{formatCurrency(totalLisaVar)}
                </td>
              </tr>
            )}

            {/* (=) LUCRO BRUTO */}
            {matchesSearch("Lucro Bruto") && (
              <tr className="bg-emerald-50/30 dark:bg-emerald-950/20 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-emerald-50/50 dark:bg-emerald-950/30 px-3.5 py-1.5 font-sans text-emerald-900 dark:text-emerald-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>(=) LUCRO BRUTO</span>
                    <span className="text-[10px] text-emerald-600 font-mono font-normal">
                      ({avgGrossMarginPct}%)
                    </span>
                  </div>
                </td>
                {activeData.map((m) => (
                  <td
                    key={`gp-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200 dark:border-zinc-800"
                  >
                    <div>{formatCurrency(m.grossProfit ?? m.grossMargin)}</div>
                    <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                      ({m.grossMarginPct}%)
                    </div>
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200 dark:border-zinc-800 bg-emerald-100/30 dark:bg-emerald-950/30">
                  <div>{formatCurrency(totalGrossProfit)}</div>
                  <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                    ({avgGrossMarginPct}%)
                  </div>
                </td>
              </tr>
            )}

            {/* ════════════════════════════════════════════════════════════════
                3. BLOCO DE VENDAS (DESPESAS VARIÁVEIS & MARGEM DE CONTRIBUIÇÃO)
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-[4px] bg-indigo-600 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                      3
                    </div>
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      3. BLOCO DE VENDAS (Despesas Variáveis)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSalesExpenses(!showSalesExpenses)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showSalesExpenses ? "Recolher" : "Ver Comissões, Frete & Ads"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showSalesExpenses && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {showSalesExpenses && (
              <>
                {/* (-) Taxas de Marketplace / Comissões */}
                {matchesSearch("Comissões") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ (-) Comissões Marketplaces (~18-20%)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`comm-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.marketplaceCommission)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalCommissions)}
                    </td>
                  </tr>
                )}

                {/* (-) Frete de Envio (Expedição) */}
                {matchesSearch("Frete") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ (-) Frete de Envio (Expedição / Aton)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`freight-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.freightCost)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalFreights)}
                    </td>
                  </tr>
                )}

                {/* (-) ADS */}
                {matchesSearch("ADS") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ (-) ADS (Mercado Ads / Shopee Ads)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`ads-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.adsSpend)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalAds)}
                    </td>
                  </tr>
                )}
              </>
            )}

            {/* (=) MARGEM DE CONTRIBUIÇÃO */}
            {matchesSearch("Margem de Contribuição") && (
              <tr className="bg-indigo-50/40 dark:bg-indigo-950/20 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                <td className="sticky left-0 z-20 bg-indigo-50/60 dark:bg-indigo-950/40 px-3.5 py-1.5 font-sans text-indigo-950 dark:text-indigo-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>(=) MARGEM DE CONTRIBUIÇÃO</span>
                    <span className="text-[10px] text-indigo-600 font-mono font-normal">
                      ({avgContribMarginPct}%)
                    </span>
                  </div>
                </td>
                {activeData.map((m) => {
                  const mcVal = m.contributionMargin ?? (m.grossMargin - m.adsSpend);
                  const mcPct = m.contributionMarginPct ?? (m.netRevenue > 0 ? (mcVal / m.netRevenue) * 100 : 0);
                  return (
                    <td
                      key={`cm-${m.monthKey}`}
                      className="px-3 py-1.5 text-right font-mono font-bold text-indigo-700 dark:text-indigo-300 border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      <div>{formatCurrency(mcVal)}</div>
                      <div className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">
                        ({typeof mcPct === "number" ? mcPct.toFixed(1) : mcPct}%)
                      </div>
                    </td>
                  );
                })}
                <td className="px-3 py-1.5 text-right font-mono font-bold text-indigo-700 dark:text-indigo-300 border-b border-r border-zinc-200 dark:border-zinc-800 bg-indigo-100/40 dark:bg-indigo-950/40">
                  <div>{formatCurrency(totalContributionMargin)}</div>
                  <div className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">
                    ({avgContribMarginPct}%)
                  </div>
                </td>
              </tr>
            )}

            {/* ════════════════════════════════════════════════════════════════
                4. BLOCO DE ESTRUTURA (DESPESAS FIXAS OPERACIONAIS)
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-[4px] bg-rose-700 text-white flex items-center justify-center shrink-0 font-bold text-[10px]">
                      4
                    </div>
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      4. BLOCO DE ESTRUTURA (Despesas Fixas)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFixedBreakdown(!showFixedBreakdown)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showFixedBreakdown ? "Recolher" : "Ver Lisa Fixo, Salários, Terceiros"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showFixedBreakdown && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {/* (-) GASTOS FIXOS TOTAIS */}
            {matchesSearch("Gastos Fixos Totais") && (
              <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-rose-600 dark:text-rose-400">
                <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-medium border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                  (-) GASTOS FIXOS TOTAIS
                </td>
                {activeData.map((m) => (
                  <td
                    key={`fixed-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                  >
                    -{formatCurrency(m.fixedCosts)}
                  </td>
                ))}
                <td className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                  -{formatCurrency(totalFixedCosts)}
                </td>
              </tr>
            )}

            {showFixedBreakdown && (
              <>
                {/* ↳ • Logística: Lisa Fixo */}
                {matchesSearch("Lisa Fixo") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ • Logística: Lisa Fixo (Armazenagem &amp; Franquia)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`lisafix-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.lisaFixed ?? m.lisaLogistics)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalLisaFixed)}
                    </td>
                  </tr>
                )}

                {/* ↳ • Pessoal: Salários Novoon */}
                {matchesSearch("Salários") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ • Pessoal: Salários Novoon
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`sal-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.salariesNovoon ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalSalaries)}
                    </td>
                  </tr>
                )}

                {/* ↳ • Pagamento de Terceiros */}
                {matchesSearch("Terceiros") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ • Pagamento de Terceiros (Contabilidade, etc.)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`third-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.thirdPartyPayments ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalThirdParty)}
                    </td>
                  </tr>
                )}

                {/* ↳ • Tecnologia e Sistemas */}
                {matchesSearch("Tecnologia") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ • Tecnologia e Sistemas (ERP Ambar, Licenças)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`tech-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.techAndSystems ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalTech)}
                    </td>
                  </tr>
                )}

                {/* ↳ • Outras Despesas Admin */}
                {matchesSearch("Admin") && (
                  <tr className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-zinc-50 dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ • Outras Despesas Admin (GS1, Taxas Diversas)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`other-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        -{formatCurrency(m.otherAdminExpenses ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      -{formatCurrency(totalOtherAdmin)}
                    </td>
                  </tr>
                )}
              </>
            )}

            {/* (=) EBITDA / LUCRO LÍQUIDO DO EXERCÍCIO */}
            {matchesSearch("EBITDA Lucro Líquido") && (
              <tr className="bg-zinc-200/50 dark:bg-zinc-800/50 font-bold border-b-2 border-zinc-300 dark:border-zinc-700">
                <td className="sticky left-0 z-20 bg-zinc-200/70 dark:bg-zinc-800 px-3.5 py-2 font-sans text-zinc-900 dark:text-zinc-100 border-b-2 border-r border-zinc-300 dark:border-zinc-700 min-w-[290px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>(=) EBITDA / LUCRO LÍQUIDO DO EXERCÍCIO</span>
                    <span className="text-[10px] font-mono font-normal text-muted-foreground">
                      ({avgNetMarginPct}%)
                    </span>
                  </div>
                </td>
                {activeData.map((m) => {
                  const isPos = m.netProfit >= 0;
                  return (
                    <td
                      key={`ebitda-${m.monthKey}`}
                      className={cn(
                        "px-3 py-2 text-right font-mono font-bold border-b-2 border-r border-zinc-300 dark:border-zinc-700",
                        isPos ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      <div>{formatCurrency(m.netProfit)}</div>
                      <div className="text-[10px] font-normal opacity-85">
                        ({m.netProfitPct}%)
                      </div>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right font-mono font-bold border-b-2 border-r border-zinc-300 dark:border-zinc-700 bg-zinc-300/40 dark:bg-zinc-800">
                  <div className={totalNetProfit >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                    {formatCurrency(totalNetProfit)}
                  </div>
                  <div className="text-[10px] font-normal text-muted-foreground">
                    ({avgNetMarginPct}%)
                  </div>
                </td>
              </tr>
            )}

            {/* ════════════════════════════════════════════════════════════════
                5. BLOCO FISCAL & DIFAL (CONCILIAÇÃO TRIBUTÁRIA OFICIAL)
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-amber-50/50 dark:bg-amber-950/20 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-amber-50/50 dark:bg-amber-950/20 px-3.5 py-1.5 font-sans font-semibold text-amber-900 dark:text-amber-200 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-3.5 h-3.5 text-amber-600" />
                    <span className="text-[12px] font-bold tracking-tight">
                      5. CONCILIAÇÃO FISCAL & DIFAL
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDifalBlock(!showDifalBlock)}
                    className="text-[10px] text-amber-700 dark:text-amber-300 hover:underline font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showDifalBlock ? "Ocultar DIFAL" : "Exibir DIFAL & Resultado Real"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showDifalBlock && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {showDifalBlock && (
              <>
                {matchesSearch("DIFAL Geral") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ DIFAL GERAL (Diferencial de Alíquota)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`difal-gen-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        {formatCurrency(m.difalGeneral ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      {formatCurrency(totalDifalGeneral)}
                    </td>
                  </tr>
                )}

                {matchesSearch("DIFAL Pago") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ DIFAL PAGO
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`difal-paid-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        {formatCurrency(m.difalPaid ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      {formatCurrency(totalDifalPaid)}
                    </td>
                  </tr>
                )}

                {matchesSearch("DIFAL Acumulado") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                      ↳ DIFAL ACUMULADO
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`difal-accum-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        {formatCurrency(m.difalAccumulated ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      {formatCurrency(latestDifalAccum)}
                    </td>
                  </tr>
                )}

                {/* RESULTADO REAL (COM DIFAL) */}
                <tr className="bg-amber-100/30 dark:bg-amber-950/30 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                  <td className="sticky left-0 z-20 bg-amber-100/50 dark:bg-amber-950/40 px-3.5 py-1.5 font-sans text-amber-900 dark:text-amber-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                    (=) RESULTADO REAL (DRE COM DIFAL)
                  </td>
                  {activeData.map((m) => {
                    const resReal = m.netResultReal ?? (m.netProfit - (m.difalGeneral ?? 0));
                    return (
                      <td
                        key={`res-real-${m.monthKey}`}
                        className={cn(
                          "px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800",
                          resReal >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {formatCurrency(resReal)}
                      </td>
                    );
                  })}
                  <td className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-amber-100/50 dark:bg-amber-950/40">
                    <span className={totalNetResultReal >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                      {formatCurrency(totalNetResultReal)}
                    </span>
                  </td>
                </tr>

                {/* PROJETO NOVOON ACUMULADO COM DIFAL */}
                <tr className="bg-amber-100/20 dark:bg-amber-950/20 font-semibold border-b border-zinc-200 dark:border-zinc-800">
                  <td className="sticky left-0 z-20 bg-amber-100/40 dark:bg-amber-950/30 px-3.5 py-1.5 font-sans text-amber-900 dark:text-amber-200 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                    (=) PROJETO NOVOON ACUMULADO COM DIFAL
                  </td>
                  {activeData.map((m) => {
                    const projAccum = m.projectNovoonAccumulated ?? 0;
                    return (
                      <td
                        key={`proj-accum-${m.monthKey}`}
                        className={cn(
                          "px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800",
                          projAccum >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {formatCurrency(projAccum)}
                      </td>
                    );
                  })}
                  <td className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-amber-100/40 dark:bg-amber-950/30">
                    <span className={latestProjectAccum >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                      {formatCurrency(latestProjectAccum)}
                    </span>
                  </td>
                </tr>
              </>
            )}

            {/* ════════════════════════════════════════════════════════════════
                6. FLUXO REAL DE REPASSES DOS MARKETPLACES
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Store className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      6. FLUXO REAL DE REPASSES DOS MARKETPLACES
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRepasseBlock(!showRepasseBlock)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showRepasseBlock ? "Recolher Repasses" : "Exibir Shopee, Meli, Amazon, Magalu"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showRepasseBlock && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {showRepasseBlock && (
              <>
                {/* Shopee */}
                {matchesSearch("Repasse Shopee") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                      ↳ Shopee (Repasse Líquido)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`rep-shopee-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.shopee ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      +{formatCurrency(totalRepasseShopee)}
                    </td>
                  </tr>
                )}

                {/* Mercado Livre */}
                {matchesSearch("Repasse Meli") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                      ↳ Mercado Livre (Meli)
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`rep-meli-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.meli ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      +{formatCurrency(totalRepasseMeli)}
                    </td>
                  </tr>
                )}

                {/* Amazon */}
                {matchesSearch("Repasse Amazon") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                      ↳ Amazon
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`rep-amz-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.amazon ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      +{formatCurrency(totalRepasseAmazon)}
                    </td>
                  </tr>
                )}

                {/* Magalu */}
                {matchesSearch("Repasse Magalu") && (
                  <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                    <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                      ↳ Magalu
                    </td>
                    {activeData.map((m) => (
                      <td
                        key={`rep-mag-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.magalu ?? 0)}
                      </td>
                    ))}
                    <td className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                      +{formatCurrency(totalRepasseMagalu)}
                    </td>
                  </tr>
                )}
              </>
            )}

            {/* (=) REPASSE TOTAL RECEBIDO */}
            <tr className="bg-emerald-50/40 dark:bg-emerald-950/20 font-bold border-b border-zinc-200 dark:border-zinc-800">
              <td className="sticky left-0 z-20 bg-emerald-50/60 dark:bg-emerald-950/30 px-3.5 py-1.5 font-sans text-emerald-900 dark:text-emerald-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                <div className="flex items-center justify-between gap-2">
                  <span>(=) REPASSE TOTAL RECEBIDO</span>
                  <TagBadge color="#10b981">Entrada Real</TagBadge>
                </div>
              </td>
              {activeData.map((m) => (
                <td
                  key={`tot-rep-${m.monthKey}`}
                  className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200 dark:border-zinc-800"
                >
                  +{formatCurrency(m.withdrawalsMarketplaces?.total ?? m.totalWithdrawals)}
                </td>
              ))}
              <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200 dark:border-zinc-800 bg-emerald-100/40 dark:bg-emerald-950/30">
                +{formatCurrency(totalRepasseAll || totalAllWithdrawals)}
              </td>
            </tr>

            {/* ════════════════════════════════════════════════════════════════
                7. DESPESAS ABATIDAS NO REPASSE
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-3.5 h-3.5 text-rose-600" />
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      7. DESPESAS ABATIDAS NO REPASSE
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowRepasseExpenses(!showRepasseExpenses)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showRepasseExpenses ? "Recolher Despesas" : "Ver Simples, Ads, Armazenamento, Salários"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showRepasseExpenses && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {showRepasseExpenses && (
              <>
                {/* Simples */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-rose-600 dark:text-rose-400">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                    ↳ (-) Simples Nacional Abatido
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`rep-simp-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {formatCurrency(m.operatingExpenses?.simples ?? 0)}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {formatCurrency(totalSimplesRepasse)}
                  </td>
                </tr>

                {/* Ads */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-rose-600 dark:text-rose-400">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                    ↳ (-) Ads Faturado em Conta
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`rep-ads-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {formatCurrency(m.operatingExpenses?.ads ?? 0)}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {formatCurrency(totalAdsRepasse)}
                  </td>
                </tr>

                {/* Armazenamento */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-rose-600 dark:text-rose-400">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                    ↳ (-) Armazenamento / Armazém
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`rep-stor-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {formatCurrency(m.operatingExpenses?.storage ?? 0)}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {formatCurrency(totalStorageRepasse)}
                  </td>
                </tr>

                {/* Escritório + Salários */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px] text-rose-600 dark:text-rose-400">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800">
                    ↳ (-) Escritório + Salários
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`rep-sal-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {formatCurrency(m.operatingExpenses?.officeSalaries ?? 0)}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {formatCurrency(totalSalariesRepasse)}
                  </td>
                </tr>
              </>
            )}

            {/* (=) SALDO FINAL DO REPASSE */}
            <tr className="bg-rose-50/40 dark:bg-rose-950/20 font-bold border-b border-zinc-200 dark:border-zinc-800">
              <td className="sticky left-0 z-20 bg-rose-50/60 dark:bg-rose-950/30 px-3.5 py-1.5 font-sans text-rose-950 dark:text-rose-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px]">
                <div className="flex items-center justify-between gap-2">
                  <span>(=) SALDO FINAL DO REPASSE DE CAIXA</span>
                  <TagBadge color="#f43f5e">Líquido de Repasse</TagBadge>
                </div>
              </td>
              {activeData.map((m) => {
                const sFinal = m.operatingExpenses?.finalBalance ?? m.netOperatingCash;
                return (
                  <td
                    key={`rep-fin-${m.monthKey}`}
                    className={cn(
                      "px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800",
                      sFinal >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {formatCurrency(sFinal)}
                  </td>
                );
              })}
              <td className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-rose-100/40 dark:bg-rose-950/30">
                <span className={totalSaldoFinalRepasse >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                  {formatCurrency(totalSaldoFinalRepasse || totalOperatingCash)}
                </span>
              </td>
            </tr>

            {/* ════════════════════════════════════════════════════════════════
                8. INDICADORES UNIT ECONOMICS & PERFIL DA VENDA
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      8. PERFIL DA VENDA & UNIT ECONOMICS
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowUnitEconomics(!showUnitEconomics)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showUnitEconomics ? "Recolher" : "Ver Ticket Médio, Pedidos, Markup"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showUnitEconomics && "rotate-180")} />
                  </button>
                </div>
              </td>
            </tr>

            {showUnitEconomics && (
              <>
                {/* Ticket Médio */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                    Ticket Médio
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`ticket-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {formatCurrency(m.salesProfile?.avgTicket ?? (m.grossRevenue / (m.salesProfile?.ordersCount || 1)))}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono font-medium border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {formatCurrency(avgTicketPeriod)}
                  </td>
                </tr>

                {/* Frete Médio */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                    Frete Médio por Pedido
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`freight-avg-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {formatCurrency(m.salesProfile?.avgFreight ?? (m.freightCost / (m.salesProfile?.ordersCount || 1)))}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {formatCurrency(totalOrders > 0 ? totalFreights / totalOrders : 0)}
                  </td>
                </tr>

                {/* Pedidos Totais */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                    Pedidos Totais
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`orders-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono font-medium border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {(m.salesProfile?.ordersCount ?? 0).toLocaleString("pt-BR")}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {totalOrders.toLocaleString("pt-BR")}
                  </td>
                </tr>

                {/* Produtos Vendidos */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                    Produtos / Unidades Vendidas
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`prods-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono font-medium border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {(m.salesProfile?.productsSold ?? 0).toLocaleString("pt-BR")}
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono font-bold border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {totalItemsSold.toLocaleString("pt-BR")}
                  </td>
                </tr>

                {/* Markup Médio */}
                <tr className="bg-white hover:bg-zinc-50 dark:bg-zinc-900 dark:hover:bg-zinc-800/40 text-[11px]">
                  <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300">
                    Markup Médio de Venda
                  </td>
                  {activeData.map((m) => (
                    <td
                      key={`markup-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono font-semibold text-indigo-600 dark:text-indigo-400 border-b border-r border-zinc-200 dark:border-zinc-800"
                    >
                      {(m.salesProfile?.markup ?? 2.1).toFixed(2)}x
                    </td>
                  ))}
                  <td className="px-3 py-1 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900">
                    {avgMarkupPeriod}x
                  </td>
                </tr>
              </>
            )}

            {/* ════════════════════════════════════════════════════════════════
                9. MOTOR SEMANAL DE SAQUES (FIFO ROLLING D+7 / D+14)
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      9. MOTOR SEMANAL DE SAQUES BANCÁRIOS (FIFO ROLLING D+7 / D+14)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowWithdrawalEngine(!showWithdrawalEngine)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showWithdrawalEngine ? "Recolher Semanas" : "Expandir Semanas 1 a 4"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showWithdrawalEngine && "rotate-180")} />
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
                      <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px] text-zinc-700 dark:text-zinc-300">
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span>↳ (+) Saque Semana {semNum}</span>
                          <span className="text-[10px] text-zinc-400 font-mono">
                            {semNum === 1 ? "D+7" : semNum === 2 ? "D+14" : semNum === 3 ? "D+21" : "D+28"}
                          </span>
                        </div>
                      </td>
                      {activeData.map((m) => (
                        <td
                          key={`saque-${semNum}-${m.monthKey}`}
                          className="px-3 py-1.5 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]"
                        >
                          +{formatCurrency(m.withdrawalsWeeks[semNum - 1])}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 text-right font-mono font-medium text-emerald-700 dark:text-emerald-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-[11px]">
                        +{formatCurrency(totalW)}
                      </td>
                    </tr>
                  );
                })}
              </>
            )}

            {/* TOTAL SAQUES DO MÊS */}
            <tr className="bg-emerald-50/40 dark:bg-emerald-950/20 font-bold border-b border-zinc-200 dark:border-zinc-800">
              <td className="sticky left-0 z-20 bg-emerald-50/60 dark:bg-emerald-950/30 px-3.5 py-1.5 font-sans text-emerald-900 dark:text-emerald-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px] text-xs">
                <div className="flex items-center justify-between gap-2 w-full">
                  <span>(=) TOTAL DE SAQUES RECEBIDOS</span>
                  <TagBadge color="#10b981">Entrada Semanal</TagBadge>
                </div>
              </td>
              {activeData.map((m) => (
                <td
                  key={`tot-saque-${m.monthKey}`}
                  className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                >
                  +{formatCurrency(m.totalWithdrawals)}
                </td>
              ))}
              <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200 dark:border-zinc-800 bg-emerald-100/40 dark:bg-emerald-950/30 text-xs">
                +{formatCurrency(totalAllWithdrawals)}
              </td>
            </tr>

            {/* ════════════════════════════════════════════════════════════════
                10. CRONOGRAMA SEMANAL DE DESPESAS OPERACIONAIS
               ════════════════════════════════════════════════════════════════ */}
            <tr className="bg-zinc-100/70 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-8">
              <td
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100/70 dark:bg-zinc-900 px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200 dark:border-zinc-800"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" />
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      10. CRONOGRAMA SEMANAL DE DESPESAS OPERACIONAIS
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowExpensesEngine(!showExpensesEngine)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showExpensesEngine ? "Recolher Semanas" : "Expandir Semanas 1 a 4"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showExpensesEngine && "rotate-180")} />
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
                      <td className="sticky left-0 z-20 bg-white dark:bg-zinc-900 px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px] text-zinc-700 dark:text-zinc-300">
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span>↳ (-) Despesas Semana {semNum}</span>
                          <span className="text-[10px] text-zinc-400 font-sans">
                            {semNum === 1
                              ? "Taxas"
                              : semNum === 2
                              ? "Boletos/Impostos"
                              : semNum === 3
                              ? "Folha/Salários"
                              : "Ajustes/Fornecedores"}
                          </span>
                        </div>
                      </td>
                      {activeData.map((m) => (
                        <td
                          key={`desp-${semNum}-${m.monthKey}`}
                          className="px-3 py-1.5 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 text-[11px]"
                        >
                          -{formatCurrency(m.expensesWeeks[semNum - 1])}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 text-right font-mono font-medium text-rose-700 dark:text-rose-400 border-b border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/50 text-[11px]">
                        -{formatCurrency(totalE)}
                      </td>
                    </tr>
                  );
                })}
              </>
            )}

            {/* TOTAL DESPESAS DO MÊS */}
            <tr className="bg-rose-50/40 dark:bg-rose-950/20 font-bold border-b border-zinc-200 dark:border-zinc-800">
              <td className="sticky left-0 z-20 bg-rose-50/60 dark:bg-rose-950/30 px-3.5 py-1.5 font-sans text-rose-950 dark:text-rose-100 border-b border-r border-zinc-200 dark:border-zinc-800 min-w-[290px] text-xs">
                <div className="flex items-center justify-between gap-2 w-full">
                  <span>(=) TOTAL DE DESPESAS PAGAS</span>
                  <TagBadge color="#f43f5e">Saída Semanal</TagBadge>
                </div>
              </td>
              {activeData.map((m) => (
                <td
                  key={`tot-desp-${m.monthKey}`}
                  className="px-3 py-1.5 text-right font-mono font-bold text-rose-700 dark:text-rose-300 border-b border-r border-zinc-200 dark:border-zinc-800 text-xs"
                >
                  -{formatCurrency(m.totalExpenses)}
                </td>
              ))}
              <td className="px-3 py-1.5 text-right font-mono font-bold text-rose-700 dark:text-rose-300 border-b border-r border-zinc-200 dark:border-zinc-800 bg-rose-100/40 dark:bg-rose-950/30 text-xs">
                -{formatCurrency(totalAllExpenses)}
              </td>
            </tr>
          </tbody>

          {/* ════════════════════════════════════════════════════════════════
              11. RODAPÉ FIXO: GERAÇÃO OPERACIONAL LÍQUIDA (GIRO LIVRE)
             ════════════════════════════════════════════════════════════════ */}
          <tfoot className="sticky bottom-0 z-30 bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold">
            <tr className="bg-zinc-100 dark:bg-zinc-900">
              <td className="sticky left-0 z-30 bg-zinc-100 dark:bg-zinc-900 px-3.5 py-2.5 border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 min-w-[290px] font-sans">
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-5 h-5 rounded-[4px] bg-emerald-700 text-white flex items-center justify-center shrink-0 font-bold text-xs">
                      =
                    </div>
                    <span className="text-[12px] font-bold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      Geração Operacional Líquida
                    </span>
                  </div>
                  <TagBadge color="#10b981">Giro Livre</TagBadge>
                </div>
              </td>

              {activeData.map((m) => {
                const isPos = m.netOperatingCash >= 0;
                return (
                  <td
                    key={`foot-m-${m.monthKey}`}
                    className={cn(
                      "px-3 py-2.5 text-right border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 font-mono font-bold text-xs bg-zinc-100 dark:bg-zinc-900",
                      isPos ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {isPos ? `+${formatCurrency(m.netOperatingCash)}` : formatCurrency(m.netOperatingCash)}
                  </td>
                );
              })}

              <td className="px-3 py-2.5 text-right border-t-2 border-zinc-300 dark:border-zinc-700 border-r border-zinc-200 dark:border-zinc-800 font-mono font-bold text-xs bg-zinc-200/60 dark:bg-zinc-800">
                <span className={totalOperatingCash >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                  {totalOperatingCash >= 0 ? `+${formatCurrency(totalOperatingCash)}` : formatCurrency(totalOperatingCash)}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
