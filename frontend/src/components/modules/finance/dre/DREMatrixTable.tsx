"use client";

import { BareButton } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useMemo } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  ChevronDown,
  Receipt,
  Store,
  Wallet,
  TrendingUp,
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
  type SectionKey =
    | "revenueBreakdown"
    | "productBreakdown"
    | "salesExpenses"
    | "fixedBreakdown"
    | "difalBlock"
    | "repasseBlock"
    | "repasseExpenses"
    | "unitEconomics"
    | "withdrawalEngine"
    | "expensesEngine";

  const [sectionState, setSectionState] = useState<{
    density: DREDensity;
    overrides: Partial<Record<SectionKey, boolean>>;
  }>({ density, overrides: {} });

  const isSectionOpen = (key: SectionKey) =>
    sectionState.density === density && sectionState.overrides[key] !== undefined
      ? Boolean(sectionState.overrides[key])
      : density === "analytical";

  const setSectionOpen = (key: SectionKey, nextValue: boolean) => {
    setSectionState((prev) => ({
      density,
      overrides: {
        ...(prev.density === density ? prev.overrides : {}),
        [key]: nextValue,
      },
    }));
  };

  const showRevenueBreakdown = isSectionOpen("revenueBreakdown");
  const setShowRevenueBreakdown = (v: boolean) => setSectionOpen("revenueBreakdown", v);
  const showProductBreakdown = isSectionOpen("productBreakdown");
  const setShowProductBreakdown = (v: boolean) => setSectionOpen("productBreakdown", v);
  const showSalesExpenses = isSectionOpen("salesExpenses");
  const setShowSalesExpenses = (v: boolean) => setSectionOpen("salesExpenses", v);
  const showFixedBreakdown = isSectionOpen("fixedBreakdown");
  const setShowFixedBreakdown = (v: boolean) => setSectionOpen("fixedBreakdown", v);
  const showDifalBlock = isSectionOpen("difalBlock");
  const setShowDifalBlock = (v: boolean) => setSectionOpen("difalBlock", v);
  const showRepasseBlock = isSectionOpen("repasseBlock");
  const setShowRepasseBlock = (v: boolean) => setSectionOpen("repasseBlock", v);
  const showRepasseExpenses = isSectionOpen("repasseExpenses");
  const setShowRepasseExpenses = (v: boolean) => setSectionOpen("repasseExpenses", v);
  const showUnitEconomics = isSectionOpen("unitEconomics");
  const setShowUnitEconomics = (v: boolean) => setSectionOpen("unitEconomics", v);
  const showWithdrawalEngine = isSectionOpen("withdrawalEngine");
  const setShowWithdrawalEngine = (v: boolean) => setSectionOpen("withdrawalEngine", v);
  const showExpensesEngine = isSectionOpen("expensesEngine");
  const setShowExpensesEngine = (v: boolean) => setSectionOpen("expensesEngine", v);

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

  const plannedByMonth = useMemo(() => {
    const map = new Map<string, DREOperationalMonthRecord>();
    plannedData.forEach((p) => map.set(p.monthKey, p));
    return map;
  }, [plannedData]);

  const renderVarianceDelta = (actual: number, plannedVal?: number) => {
    if (viewMode !== "variance" || plannedVal === undefined) return null;
    const diff = actual - plannedVal;
    const isPos = diff >= 0;
    return (
      <div
        className={cn(
          "text-[10px] font-normal font-mono",
          isPos ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
        )}
      >
        {isPos ? "+" : ""}
        {formatCurrency(diff)} vs Orç.
      </div>
    );
  };

  const taxBreakdownRows = useMemo(() => {
    const defs = [
      { key: "difalShopee", label: "DIFAL Shopee" },
      { key: "difalMeli", label: "DIFAL Mercado Livre" },
      { key: "difalPe", label: "DIFAL Pernambuco" },
      { key: "icms", label: "ICMS Normal" },
      { key: "icmsTtd", label: "ICMS TTD" },
      { key: "fundoSocial", label: "Fundo Social" },
      { key: "pisCofins", label: "PIS e COFINS" },
      { key: "csllIrpj", label: "CSLL e IRPJ" },
      { key: "darfIpiFilial", label: "DARF IPI Filial" },
      { key: "irrfCsrf", label: "IRRF e CSRF" },
      { key: "outrasDarfs", label: "Outras DARFs" },
    ] as const;

    return defs
      .map((def) => {
        const total = activeData.reduce(
          (acc, m) => acc + (m.taxBreakdown?.[def.key] ?? 0),
          0
        );
        return { ...def, total };
      })
      .filter((item) => item.total > 0);
  }, [activeData]);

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
      <div className="card-surface-elevated p-8 text-center text-muted-foreground border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl bg-white dark:bg-[#131316] text-xs">
        Nenhum dado financeiro encontrado para o período selecionado.
      </div>
    );
  }

  return (
    <div className="w-full font-sans overflow-hidden rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
      <div className="overflow-auto max-h-[calc(100dvh-250px)]">
        <Table className="w-full text-left border-separate border-spacing-0 text-xs font-sans">
          {/* ── CABEÇALHO NOTION GRADE ── */}
          <TableHeader className="sticky top-0 z-40 bg-zinc-50 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400 font-medium text-[11px]">
            <TableRow className="bg-zinc-50 dark:bg-[#18181b]">
              <TableHead className="sticky left-0 z-50 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-2.5 font-semibold text-zinc-800 dark:text-zinc-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                Plano de Contas Gerencial / Mês
              </TableHead>

              {activeData.map((m) => (
                <TableHead
                  key={m.monthKey}
                  className="px-3 py-2 text-right min-w-[130px] font-mono tabular-nums border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]"
                >
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                    {m.monthName.split("/")[0].trim()}
                  </div>
                  <span
                    className={cn(
                      "text-[10px] px-1 py-0.5 rounded font-normal inline-block mt-0.5",
                      m.isRealized
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                        : "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                    )}
                  >
                    {m.isRealized ? "Realizado" : "Planejado"}
                  </span>
                </TableHead>
              ))}

              <TableHead className="px-3 py-2 text-right min-w-[145px] font-mono tabular-nums border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">Total do Período</div>
                <div className="text-[10px] text-muted-foreground font-normal">Consolidado</div>
              </TableHead>
            </TableRow>
          </TableHeader>

          <TableBody className="font-mono tabular-nums text-xs">
            {/* ════════════════════════════════════════════════════════════════
                1. BLOCO DE RECEITA (FATURAMENTO BRUTO & RECEITA LÍQUIDA)
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-sm bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shrink-0 font-bold text-[10px]">
                      1
                    </div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      1. BLOCO DE RECEITA
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowRevenueBreakdown(!showRevenueBreakdown)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showRevenueBreakdown ? "Recolher Linhas" : "Detalhar Canais & Impostos"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showRevenueBreakdown && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {/* (+) FATURAMENTO BRUTO TOTAL */}
            {matchesSearch("Faturamento Bruto Total") && (
              <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 transition-colors">
                <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                  (+) FATURAMENTO BRUTO TOTAL
                </TableCell>
                {activeData.map((m) => (
                  <TableCell
                    key={`gross-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    <div>{formatCurrency(m.grossRevenue)}</div>
                    {renderVarianceDelta(m.grossRevenue, plannedByMonth.get(m.monthKey)?.grossRevenue)}
                  </TableCell>
                ))}
                <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                  <div>{formatCurrency(totalGrossRevenue)}</div>
                  {renderVarianceDelta(
                    totalGrossRevenue,
                    plannedData.reduce((acc, p) => acc + p.grossRevenue, 0)
                  )}
                </TableCell>
              </TableRow>
            )}

            {showRevenueBreakdown && (
              <>
                {/* ↳ Faturamento Loja Virtual */}
                {matchesSearch("Loja Virtual") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ Faturamento Loja Virtual
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`vstore-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {formatCurrency(m.virtualStoreRevenue ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {formatCurrency(totalVirtualStore)}
                    </TableCell>
                  </TableRow>
                )}

                {/* ↳ Faturamento Marketplaces */}
                {matchesSearch("Marketplaces") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ Faturamento Marketplaces
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`mkt-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {formatCurrency(m.marketplaceRevenue ?? m.grossRevenue)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {formatCurrency(totalMarketplaces)}
                    </TableCell>
                  </TableRow>
                )}

                {/* ↳ (-) Impostos sobre Faturamento */}
                {matchesSearch("Impostos") && (
                  <>
                    <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-rose-600 dark:text-rose-400">
                      <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                        ↳ (-) Impostos Fiscais (Simples / ICMS / DIFAL / Federais)
                      </TableCell>
                      {activeData.map((m) => (
                        <TableCell
                          key={`tax-${m.monthKey}`}
                          className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                        >
                          -{formatCurrency(m.taxes)}
                        </TableCell>
                      ))}
                      <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                        -{formatCurrency(totalTaxes)}
                      </TableCell>
                    </TableRow>
                    {taxBreakdownRows.map((sub) => (
                      <TableRow
                        key={`tax-sub-${sub.key}`}
                        className="bg-zinc-50/20 dark:bg-zinc-900/20 text-[10px] text-zinc-500 dark:text-zinc-400"
                      >
                        <TableCell className="sticky left-0 z-20 bg-zinc-50/90 dark:bg-[#161619] px-3.5 py-0.5 pl-11 font-sans border-b border-r border-zinc-200/60 dark:border-zinc-800/60">
                          • {sub.label}
                        </TableCell>
                        {activeData.map((m) => {
                          const v = m.taxBreakdown?.[sub.key] ?? 0;
                          return (
                            <TableCell
                              key={`tax-sub-${sub.key}-${m.monthKey}`}
                              className="px-3 py-0.5 text-right font-mono border-b border-r border-zinc-200/60 dark:border-zinc-800/60"
                            >
                              {v > 0 ? `-${formatCurrency(v)}` : "—"}
                            </TableCell>
                          );
                        })}
                        <TableCell className="px-3 py-0.5 text-right font-mono border-b border-r border-zinc-200/60 dark:border-zinc-800/60 bg-zinc-50 dark:bg-[#18181b]">
                          -{formatCurrency(sub.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </>
                )}

                {/* ↳ (-) Devoluções e Cancelamentos */}
                {matchesSearch("Devoluções") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ (-) Devoluções e Cancelamentos
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`ret-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {m.returns ? `-${formatCurrency(m.returns)}` : "R$ 0,00"}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {totalReturns ? `-${formatCurrency(totalReturns)}` : "R$ 0,00"}
                    </TableCell>
                  </TableRow>
                )}
              </>
            )}

            {/* (=) RECEITA LÍQUIDA */}
            {matchesSearch("Receita Líquida") && (
              <TableRow className="bg-blue-50/40 dark:bg-blue-950/20 font-semibold border-b border-zinc-200/80 dark:border-zinc-800/80">
                <TableCell className="sticky left-0 z-20 bg-[#eff6ff] dark:bg-[#141c2b] px-3.5 py-1.5 font-sans text-blue-900 dark:text-blue-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                  (=) RECEITA LÍQUIDA
                </TableCell>
                {activeData.map((m) => (
                  <TableCell
                    key={`netrev-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-blue-700 dark:text-blue-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    <div>{formatCurrency(m.netRevenue)}</div>
                    {renderVarianceDelta(m.netRevenue, plannedByMonth.get(m.monthKey)?.netRevenue)}
                  </TableCell>
                ))}
                <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-blue-700 dark:text-blue-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#eff6ff] dark:bg-[#141c2b]">
                  <div>{formatCurrency(totalNetRevenue)}</div>
                  {renderVarianceDelta(
                    totalNetRevenue,
                    plannedData.reduce((acc, p) => acc + p.netRevenue, 0)
                  )}
                </TableCell>
              </TableRow>
            )}

            {/* ════════════════════════════════════════════════════════════════
                2. BLOCO DO PRODUTO (O CUSTO DA MERCADORIA & LUCRO BRUTO)
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-sm bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0 font-bold text-[10px]">
                      2
                    </div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      2. BLOCO DO PRODUTO (Custo da Mercadoria)
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowProductBreakdown(!showProductBreakdown)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showProductBreakdown ? "Recolher" : "Ver CMV & Lisa Variável"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showProductBreakdown && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {/* (-) CMV */}
            {matchesSearch("CMV") && (
              <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-rose-600 dark:text-rose-400">
                <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1.5 font-sans font-medium border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                  (-) CMV (Custo da Mercadoria Vendida)
                </TableCell>
                {activeData.map((m) => (
                  <TableCell
                    key={`cmv-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    -{formatCurrency(m.cmv)}
                  </TableCell>
                ))}
                <TableCell className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                  -{formatCurrency(totalCMV)}
                </TableCell>
              </TableRow>
            )}

            {/* ↳ (-) Lisa Variável */}
            {showProductBreakdown && matchesSearch("Lisa Variável") && (
              <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-rose-500 dark:text-rose-400">
                <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                  ↳ (-) Lisa Variável (Picking & Packing)
                </TableCell>
                {activeData.map((m) => (
                  <TableCell
                    key={`lisav-${m.monthKey}`}
                    className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    -{formatCurrency(m.lisaVariable ?? 0)}
                  </TableCell>
                ))}
                <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                  -{formatCurrency(totalLisaVar)}
                </TableCell>
              </TableRow>
            )}

            {/* (=) LUCRO BRUTO */}
            {matchesSearch("Lucro Bruto") && (
              <TableRow className="bg-emerald-50/30 dark:bg-emerald-950/20 font-semibold border-b border-zinc-200/80 dark:border-zinc-800/80">
                <TableCell className="sticky left-0 z-20 bg-[#ecfdf5] dark:bg-[#12201b] px-3.5 py-1.5 font-sans text-emerald-900 dark:text-emerald-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>(=) LUCRO BRUTO</span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono font-normal">
                      ({avgGrossMarginPct}%)
                    </span>
                  </div>
                </TableCell>
                {activeData.map((m) => (
                  <TableCell
                    key={`gp-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    <div>{formatCurrency(m.grossProfit ?? m.grossMargin)}</div>
                    <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                      ({m.grossMarginPct}%)
                    </div>
                  </TableCell>
                ))}
                <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#ecfdf5] dark:bg-[#12201b]">
                  <div>{formatCurrency(totalGrossProfit)}</div>
                  <div className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                    ({avgGrossMarginPct}%)
                  </div>
                </TableCell>
              </TableRow>
            )}

            {/* ════════════════════════════════════════════════════════════════
                3. BLOCO DE VENDAS (DESPESAS VARIÁVEIS & MARGEM DE CONTRIBUIÇÃO)
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-sm bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0 font-bold text-[10px]">
                      3
                    </div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      3. BLOCO DE VENDAS (Despesas Variáveis)
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowSalesExpenses(!showSalesExpenses)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showSalesExpenses ? "Recolher" : "Ver Comissões, Frete & Ads"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showSalesExpenses && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showSalesExpenses && (
              <>
                {/* (-) Taxas de Marketplace / Comissões */}
                {matchesSearch("Comissões") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ (-) Comissões Marketplaces (~18-20%)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`comm-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.marketplaceCommission)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalCommissions)}
                    </TableCell>
                  </TableRow>
                )}

                {/* (-) Frete de Envio (Expedição) */}
                {matchesSearch("Frete") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ (-) Frete de Envio (Expedição / Aton)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`freight-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.freightCost)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalFreights)}
                    </TableCell>
                  </TableRow>
                )}

                {/* (-) ADS */}
                {matchesSearch("ADS") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ (-) ADS (Mercado Ads / Shopee Ads)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`ads-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.adsSpend)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalAds)}
                    </TableCell>
                  </TableRow>
                )}
              </>
            )}

            {/* (=) MARGEM DE CONTRIBUIÇÃO */}
            {matchesSearch("Margem de Contribuição") && (
              <TableRow className="bg-indigo-50/40 dark:bg-indigo-950/20 font-semibold border-b border-zinc-200/80 dark:border-zinc-800/80">
                <TableCell className="sticky left-0 z-20 bg-[#eef2ff] dark:bg-[#17182b] px-3.5 py-1.5 font-sans text-indigo-950 dark:text-indigo-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>(=) MARGEM DE CONTRIBUIÇÃO</span>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-mono font-normal">
                      ({avgContribMarginPct}%)
                    </span>
                  </div>
                </TableCell>
                {activeData.map((m) => {
                  const mcVal = m.contributionMargin ?? (m.grossMargin - m.adsSpend);
                  const mcPct = m.contributionMarginPct ?? (m.netRevenue > 0 ? (mcVal / m.netRevenue) * 100 : 0);
                  return (
                    <TableCell
                      key={`cm-${m.monthKey}`}
                      className="px-3 py-1.5 text-right font-mono font-bold text-indigo-700 dark:text-indigo-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      <div>{formatCurrency(mcVal)}</div>
                      <div className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">
                        ({typeof mcPct === "number" ? mcPct.toFixed(1) : mcPct}%)
                      </div>
                    </TableCell>
                  );
                })}
                <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-indigo-700 dark:text-indigo-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#eef2ff] dark:bg-[#17182b]">
                  <div>{formatCurrency(totalContributionMargin)}</div>
                  <div className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">
                    ({avgContribMarginPct}%)
                  </div>
                </TableCell>
              </TableRow>
            )}

            {/* ════════════════════════════════════════════════════════════════
                4. BLOCO DE ESTRUTURA (DESPESAS FIXAS OPERACIONAIS)
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded-sm bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20 flex items-center justify-center shrink-0 font-bold text-[10px]">
                      4
                    </div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      4. BLOCO DE ESTRUTURA (Despesas Fixas)
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowFixedBreakdown(!showFixedBreakdown)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showFixedBreakdown ? "Recolher" : "Ver Lisa Fixo, Salários, Terceiros"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showFixedBreakdown && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {/* (-) GASTOS FIXOS TOTAIS */}
            {matchesSearch("Gastos Fixos Totais") && (
              <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-rose-600 dark:text-rose-400">
                <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1.5 font-sans font-medium border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                  (-) GASTOS FIXOS TOTAIS
                </TableCell>
                {activeData.map((m) => (
                  <TableCell
                    key={`fixed-${m.monthKey}`}
                    className="px-3 py-1.5 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                  >
                    -{formatCurrency(m.fixedCosts)}
                  </TableCell>
                ))}
                <TableCell className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                  -{formatCurrency(totalFixedCosts)}
                </TableCell>
              </TableRow>
            )}

            {showFixedBreakdown && (
              <>
                {/* ↳ • Logística: Lisa Fixo */}
                {matchesSearch("Lisa Fixo") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ • Logística: Lisa Fixo (Armazenagem &amp; Franquia)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`lisafix-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.lisaFixed ?? m.lisaLogistics)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalLisaFixed)}
                    </TableCell>
                  </TableRow>
                )}

                {/* ↳ • Pessoal: Salários Novoon */}
                {matchesSearch("Salários") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ • Pessoal: Salários Novoon
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`sal-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.salariesNovoon ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalSalaries)}
                    </TableCell>
                  </TableRow>
                )}

                {/* ↳ • Pagamento de Terceiros */}
                {matchesSearch("Terceiros") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ • Pagamento de Terceiros (Contabilidade, etc.)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`third-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.thirdPartyPayments ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalThirdParty)}
                    </TableCell>
                  </TableRow>
                )}

                {/* ↳ • Tecnologia e Sistemas */}
                {matchesSearch("Tecnologia") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ • Tecnologia e Sistemas (ERP Ambar, Licenças)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`tech-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.techAndSystems ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalTech)}
                    </TableCell>
                  </TableRow>
                )}

                {/* ↳ • Outras Despesas Admin */}
                {matchesSearch("Admin") && (
                  <TableRow className="bg-zinc-50/40 dark:bg-zinc-900/40 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-zinc-50 dark:bg-[#18181b] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ • Outras Despesas Admin (GS1, Taxas Diversas)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`other-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        -{formatCurrency(m.otherAdminExpenses ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      -{formatCurrency(totalOtherAdmin)}
                    </TableCell>
                  </TableRow>
                )}
              </>
            )}

            {/* (=) EBITDA / LUCRO LÍQUIDO DO EXERCÍCIO */}
            {matchesSearch("EBITDA Lucro Líquido") && (
              <TableRow className="bg-zinc-200/50 dark:bg-zinc-800/50 font-bold border-b border-zinc-300/80 dark:border-zinc-700/80">
                <TableCell className="sticky left-0 z-20 bg-zinc-200 dark:bg-[#202026] px-3.5 py-2 font-sans text-zinc-900 dark:text-zinc-100 border-b border-r border-zinc-300/80 dark:border-zinc-700/80 min-w-[290px]">
                  <div className="flex items-center justify-between gap-2">
                    <span>(=) EBITDA / LUCRO LÍQUIDO DO EXERCÍCIO</span>
                    <span className="text-[10px] font-mono font-normal text-muted-foreground">
                      ({avgNetMarginPct}%)
                    </span>
                  </div>
                </TableCell>
                {activeData.map((m) => {
                  const isPos = m.netProfit >= 0;
                  return (
                    <TableCell
                      key={`ebitda-${m.monthKey}`}
                      className={cn(
                        "px-3 py-2 text-right font-mono font-bold border-b border-r border-zinc-300/80 dark:border-zinc-700/80",
                        isPos ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                      )}
                    >
                      <div>{formatCurrency(m.netProfit)}</div>
                      <div className="text-[10px] font-normal opacity-85">
                        ({m.netProfitPct}%)
                      </div>
                      {renderVarianceDelta(m.netProfit, plannedByMonth.get(m.monthKey)?.netProfit)}
                    </TableCell>
                  );
                })}
                <TableCell className="px-3 py-2 text-right font-mono font-bold border-b border-r border-zinc-300/80 dark:border-zinc-700/80 bg-zinc-100 dark:bg-[#1d1d22]">
                  <div className={totalNetProfit >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                    {formatCurrency(totalNetProfit)}
                  </div>
                  <div className="text-[10px] font-normal text-muted-foreground">
                    ({avgNetMarginPct}%)
                  </div>
                  {renderVarianceDelta(
                    totalNetProfit,
                    plannedData.reduce((acc, p) => acc + p.netProfit, 0)
                  )}
                </TableCell>
              </TableRow>
            )}

            {/* ════════════════════════════════════════════════════════════════
                5. BLOCO FISCAL & DIFAL (CONCILIAÇÃO TRIBUTÁRIA OFICIAL)
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-amber-50 dark:bg-[#211b13] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-amber-50 dark:bg-[#211b13] px-3.5 py-1.5 font-sans font-semibold text-amber-900 dark:text-amber-200 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Receipt className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="text-xs font-semibold tracking-tight">
                      5. CONCILIAÇÃO FISCAL & DIFAL
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowDifalBlock(!showDifalBlock)}
                    className="text-[10px] text-amber-700 dark:text-amber-300 hover:underline font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showDifalBlock ? "Ocultar DIFAL" : "Exibir DIFAL & Resultado Real"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showDifalBlock && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showDifalBlock && (
              <>
                {matchesSearch("DIFAL Geral") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ DIFAL GERAL (Diferencial de Alíquota)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`difal-gen-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {formatCurrency(m.difalGeneral ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {formatCurrency(totalDifalGeneral)}
                    </TableCell>
                  </TableRow>
                )}

                {matchesSearch("DIFAL Pago") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-zinc-600 dark:text-zinc-400">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ (-) DIFAL PAGO
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`difal-paid-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {formatCurrency(m.difalPaid ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {formatCurrency(totalDifalPaid)}
                    </TableCell>
                  </TableRow>
                )}

                {matchesSearch("DIFAL a Pagar") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-rose-600 dark:text-rose-400">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ (=) DIFAL A PAGAR (Saldo do Mês)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`difal-payable-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {formatCurrency(m.difalPayable ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {formatCurrency(totalDifalPayable)}
                    </TableCell>
                  </TableRow>
                )}

                {matchesSearch("DIFAL Acumulado") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                      ↳ DIFAL ACUMULADO
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`difal-accum-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        {formatCurrency(m.difalAccumulated ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      {formatCurrency(latestDifalAccum)}
                    </TableCell>
                  </TableRow>
                )}

                {/* RESULTADO REAL (COM DIFAL) */}
                <TableRow className="bg-amber-100/30 dark:bg-amber-950/30 font-semibold border-b border-zinc-200/80 dark:border-zinc-800/80">
                  <TableCell className="sticky left-0 z-20 bg-[#fef3c7] dark:bg-[#261d12] px-3.5 py-1.5 font-sans text-amber-900 dark:text-amber-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                    (=) RESULTADO REAL (DRE COM DIFAL)
                  </TableCell>
                  {activeData.map((m) => {
                    const resReal = m.netResultReal ?? (m.netProfit - (m.difalGeneral ?? 0));
                    return (
                      <TableCell
                        key={`res-real-${m.monthKey}`}
                        className={cn(
                          "px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80",
                          resReal >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {formatCurrency(resReal)}
                      </TableCell>
                    );
                  })}
                  <TableCell className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#fef3c7] dark:bg-[#261d12]">
                    <span className={totalNetResultReal >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                      {formatCurrency(totalNetResultReal)}
                    </span>
                  </TableCell>
                </TableRow>

                {/* PROJETO NOVOON ACUMULADO COM DIFAL */}
                <TableRow className="bg-amber-100/20 dark:bg-amber-950/20 font-semibold border-b border-zinc-200/80 dark:border-zinc-800/80">
                  <TableCell className="sticky left-0 z-20 bg-[#fffbeb] dark:bg-[#211a12] px-3.5 py-1.5 font-sans text-amber-900 dark:text-amber-200 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                    (=) PROJETO NOVOON ACUMULADO COM DIFAL
                  </TableCell>
                  {activeData.map((m) => {
                    const projAccum = m.projectNovoonAccumulated ?? 0;
                    return (
                      <TableCell
                        key={`proj-accum-${m.monthKey}`}
                        className={cn(
                          "px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80",
                          projAccum >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {formatCurrency(projAccum)}
                      </TableCell>
                    );
                  })}
                  <TableCell className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#fffbeb] dark:bg-[#211a12]">
                    <span className={latestProjectAccum >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                      {formatCurrency(latestProjectAccum)}
                    </span>
                  </TableCell>
                </TableRow>
              </>
            )}

            {/* ════════════════════════════════════════════════════════════════
                6. FLUXO REAL DE REPASSES DOS MARKETPLACES
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Store className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      6. FLUXO REAL DE REPASSES DOS MARKETPLACES
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowRepasseBlock(!showRepasseBlock)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showRepasseBlock ? "Recolher Repasses" : "Exibir Shopee, Meli, Amazon, Magalu"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showRepasseBlock && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showRepasseBlock && (
              <>
                {/* Shopee */}
                {matchesSearch("Repasse Shopee") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                      ↳ Shopee (Repasse Líquido)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`rep-shopee-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.shopee ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      +{formatCurrency(totalRepasseShopee)}
                    </TableCell>
                  </TableRow>
                )}

                {/* Mercado Livre */}
                {matchesSearch("Repasse Meli") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                      ↳ Mercado Livre (Meli)
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`rep-meli-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.meli ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      +{formatCurrency(totalRepasseMeli)}
                    </TableCell>
                  </TableRow>
                )}

                {/* Amazon */}
                {matchesSearch("Repasse Amazon") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                      ↳ Amazon
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`rep-amz-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.amazon ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      +{formatCurrency(totalRepasseAmazon)}
                    </TableCell>
                  </TableRow>
                )}

                {/* Magalu */}
                {matchesSearch("Repasse Magalu") && (
                  <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                    <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                      ↳ Magalu
                    </TableCell>
                    {activeData.map((m) => (
                      <TableCell
                        key={`rep-mag-${m.monthKey}`}
                        className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                      >
                        +{formatCurrency(m.withdrawalsMarketplaces?.magalu ?? 0)}
                      </TableCell>
                    ))}
                    <TableCell className="px-3 py-1 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                      +{formatCurrency(totalRepasseMagalu)}
                    </TableCell>
                  </TableRow>
                )}
              </>
            )}

            {/* (=) REPASSE TOTAL RECEBIDO */}
            <TableRow className="bg-emerald-50/40 dark:bg-emerald-950/20 font-bold border-b border-zinc-200/80 dark:border-zinc-800/80">
              <TableCell className="sticky left-0 z-20 bg-[#ecfdf5] dark:bg-[#12201b] px-3.5 py-1.5 font-sans text-emerald-900 dark:text-emerald-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                <div className="flex items-center justify-between gap-2">
                  <span>(=) REPASSE TOTAL RECEBIDO</span>
                  <TagBadge color="#10b981">Entrada Real</TagBadge>
                </div>
              </TableCell>
              {activeData.map((m) => (
                <TableCell
                  key={`tot-rep-${m.monthKey}`}
                  className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                >
                  +{formatCurrency(m.withdrawalsMarketplaces?.total ?? m.totalWithdrawals)}
                </TableCell>
              ))}
              <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#ecfdf5] dark:bg-[#12201b]">
                +{formatCurrency(totalRepasseAll || totalAllWithdrawals)}
              </TableCell>
            </TableRow>

            {/* ════════════════════════════════════════════════════════════════
                7. DESPESAS ABATIDAS NO REPASSE
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      7. DESPESAS ABATIDAS NO REPASSE
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowRepasseExpenses(!showRepasseExpenses)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showRepasseExpenses ? "Recolher Despesas" : "Ver Simples, Ads, Armazenamento, Salários"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showRepasseExpenses && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showRepasseExpenses && (
              <>
                {/* Simples */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-rose-600 dark:text-rose-400">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                    ↳ (-) Simples Nacional Abatido
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`rep-simp-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {formatCurrency(m.operatingExpenses?.simples ?? 0)}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {formatCurrency(totalSimplesRepasse)}
                  </TableCell>
                </TableRow>

                {/* Ads */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-rose-600 dark:text-rose-400">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                    ↳ (-) Ads Faturado em Conta
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`rep-ads-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {formatCurrency(m.operatingExpenses?.ads ?? 0)}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {formatCurrency(totalAdsRepasse)}
                  </TableCell>
                </TableRow>

                {/* Armazenamento */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-rose-600 dark:text-rose-400">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                    ↳ (-) Armazenamento / Armazém
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`rep-stor-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {formatCurrency(m.operatingExpenses?.storage ?? 0)}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {formatCurrency(totalStorageRepasse)}
                  </TableCell>
                </TableRow>

                {/* Escritório + Salários */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px] text-rose-600 dark:text-rose-400">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80">
                    ↳ (-) Escritório + Salários
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`rep-sal-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {formatCurrency(m.operatingExpenses?.officeSalaries ?? 0)}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {formatCurrency(totalSalariesRepasse)}
                  </TableCell>
                </TableRow>
              </>
            )}

            {/* (=) SALDO FINAL DO REPASSE */}
            <TableRow className="bg-rose-50/40 dark:bg-rose-950/20 font-bold border-b border-zinc-200/80 dark:border-zinc-800/80">
              <TableCell className="sticky left-0 z-20 bg-[#fff1f2] dark:bg-[#241418] px-3.5 py-1.5 font-sans text-rose-950 dark:text-rose-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px]">
                <div className="flex items-center justify-between gap-2">
                  <span>(=) SALDO FINAL DO REPASSE DE CAIXA</span>
                  <TagBadge color="#f43f5e">Líquido de Repasse</TagBadge>
                </div>
              </TableCell>
              {activeData.map((m) => {
                const sFinal = m.operatingExpenses?.finalBalance ?? m.netOperatingCash;
                return (
                  <TableCell
                    key={`rep-fin-${m.monthKey}`}
                    className={cn(
                      "px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80",
                      sFinal >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {formatCurrency(sFinal)}
                  </TableCell>
                );
              })}
              <TableCell className="px-3 py-1.5 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#fff1f2] dark:bg-[#241418]">
                <span className={totalSaldoFinalRepasse >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                  {formatCurrency(totalSaldoFinalRepasse || totalOperatingCash)}
                </span>
              </TableCell>
            </TableRow>

            {/* ════════════════════════════════════════════════════════════════
                8. INDICADORES UNIT ECONOMICS & PERFIL DA VENDA
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      8. PERFIL DA VENDA & UNIT ECONOMICS
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowUnitEconomics(!showUnitEconomics)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showUnitEconomics ? "Recolher" : "Ver Ticket Médio, Pedidos, Markup"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showUnitEconomics && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showUnitEconomics && (
              <>
                {/* Ticket Médio */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                    Ticket Médio
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`ticket-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {formatCurrency(m.salesProfile?.avgTicket ?? (m.grossRevenue / (m.salesProfile?.ordersCount || 1)))}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono font-medium border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {formatCurrency(avgTicketPeriod)}
                  </TableCell>
                </TableRow>

                {/* Frete Médio */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                    Frete Médio por Pedido
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`freight-avg-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {formatCurrency(m.salesProfile?.avgFreight ?? (m.freightCost / (m.salesProfile?.ordersCount || 1)))}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {formatCurrency(totalOrders > 0 ? totalFreights / totalOrders : 0)}
                  </TableCell>
                </TableRow>

                {/* Pedidos Totais */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                    Pedidos Totais
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`orders-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono font-medium border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {(m.salesProfile?.ordersCount ?? 0).toLocaleString("pt-BR")}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {totalOrders.toLocaleString("pt-BR")}
                  </TableCell>
                </TableRow>

                {/* Produtos Vendidos */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                    Produtos / Unidades Vendidas
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`prods-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono font-medium border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {(m.salesProfile?.productsSold ?? 0).toLocaleString("pt-BR")}
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono font-bold border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {totalItemsSold.toLocaleString("pt-BR")}
                  </TableCell>
                </TableRow>

                {/* Markup Médio */}
                <TableRow className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 text-[11px]">
                  <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1 pl-7 font-sans border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-zinc-700 dark:text-zinc-300">
                    Markup Médio de Venda
                  </TableCell>
                  {activeData.map((m) => (
                    <TableCell
                      key={`markup-${m.monthKey}`}
                      className="px-3 py-1 text-right font-mono font-semibold text-indigo-600 dark:text-indigo-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80"
                    >
                      {(m.salesProfile?.markup ?? 2.1).toFixed(2)}x
                    </TableCell>
                  ))}
                  <TableCell className="px-3 py-1 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b]">
                    {avgMarkupPeriod}x
                  </TableCell>
                </TableRow>
              </>
            )}

            {/* ════════════════════════════════════════════════════════════════
                9. MOTOR SEMANAL DE SAQUES (FIFO ROLLING D+7 / D+14)
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      9. MOTOR SEMANAL DE SAQUES BANCÁRIOS (FIFO ROLLING D+7 / D+14)
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowWithdrawalEngine(!showWithdrawalEngine)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showWithdrawalEngine ? "Recolher Semanas" : "Expandir Semanas 1 a 4"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showWithdrawalEngine && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showWithdrawalEngine && (
              <>
                {[1, 2, 3, 4].map((semNum) => {
                  const totalW = [totalWithdrawalW1, totalWithdrawalW2, totalWithdrawalW3, totalWithdrawalW4][semNum - 1];

                  return (
                    <TableRow
                      key={`saque-sem-${semNum}`}
                      className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 transition-colors text-[11px]"
                    >
                      <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px] text-zinc-700 dark:text-zinc-300">
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span>↳ (+) Saque Semana {semNum}</span>
                          <span className="text-[10px] text-zinc-400 font-mono">
                            {semNum === 1 ? "D+7" : semNum === 2 ? "D+14" : semNum === 3 ? "D+21" : "D+28"}
                          </span>
                        </div>
                      </TableCell>
                      {activeData.map((m) => (
                        <TableCell
                          key={`saque-${semNum}-${m.monthKey}`}
                          className="px-3 py-1.5 text-right font-mono text-emerald-600 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-[11px]"
                        >
                          +{formatCurrency(m.withdrawalsWeeks[semNum - 1])}
                        </TableCell>
                      ))}
                      <TableCell className="px-3 py-1.5 text-right font-mono font-medium text-emerald-700 dark:text-emerald-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] text-[11px]">
                        +{formatCurrency(totalW)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </>
            )}

            {/* TOTAL SAQUES DO MÊS */}
            <TableRow className="bg-emerald-50/40 dark:bg-emerald-950/20 font-bold border-b border-zinc-200/80 dark:border-zinc-800/80">
              <TableCell className="sticky left-0 z-20 bg-[#ecfdf5] dark:bg-[#12201b] px-3.5 py-1.5 font-sans text-emerald-900 dark:text-emerald-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px] text-xs">
                <div className="flex items-center justify-between gap-2 w-full">
                  <span>(=) TOTAL DE SAQUES RECEBIDOS</span>
                  <TagBadge color="#10b981">Entrada Semanal</TagBadge>
                </div>
              </TableCell>
              {activeData.map((m) => (
                <TableCell
                  key={`tot-saque-${m.monthKey}`}
                  className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-xs"
                >
                  +{formatCurrency(m.totalWithdrawals)}
                </TableCell>
              ))}
              <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#ecfdf5] dark:bg-[#12201b] text-xs">
                +{formatCurrency(totalAllWithdrawals)}
              </TableCell>
            </TableRow>

            {/* ════════════════════════════════════════════════════════════════
                10. CRONOGRAMA SEMANAL DE DESPESAS OPERACIONAIS
               ════════════════════════════════════════════════════════════════ */}
            <TableRow className="bg-zinc-100 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 h-8">
              <TableCell
                colSpan={activeData.length + 2}
                className="sticky left-0 z-20 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-1.5 font-sans font-semibold text-zinc-900 dark:text-zinc-100 text-xs border-b border-zinc-200/80 dark:border-zinc-800/80"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="flex items-center gap-2">
                    <ArrowDownRight className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                      10. CRONOGRAMA SEMANAL DE DESPESAS OPERACIONAIS
                    </span>
                  </div>
                  <BareButton
                    type="button"
                    onClick={() => setShowExpensesEngine(!showExpensesEngine)}
                    className="text-[10px] text-muted-foreground hover:text-foreground font-normal cursor-pointer flex items-center gap-1"
                  >
                    <span>{showExpensesEngine ? "Recolher Semanas" : "Expandir Semanas 1 a 4"}</span>
                    <ChevronDown className={cn("w-3 h-3 transition-transform", showExpensesEngine && "rotate-180")} />
                  </BareButton>
                </div>
              </TableCell>
            </TableRow>

            {showExpensesEngine && (
              <>
                {[1, 2, 3, 4].map((semNum) => {
                  const totalE = [totalExpensesW1, totalExpensesW2, totalExpensesW3, totalExpensesW4][semNum - 1];

                  return (
                    <TableRow
                      key={`desp-sem-${semNum}`}
                      className="bg-white hover:bg-zinc-50/70 dark:bg-[#131316] dark:hover:bg-zinc-900/50 transition-colors text-[11px]"
                    >
                      <TableCell className="sticky left-0 z-20 bg-white dark:bg-[#131316] px-3.5 py-1.5 font-sans pl-7 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px] text-zinc-700 dark:text-zinc-300">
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
                      </TableCell>
                      {activeData.map((m) => (
                        <TableCell
                          key={`desp-${semNum}-${m.monthKey}`}
                          className="px-3 py-1.5 text-right font-mono text-rose-600 dark:text-rose-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-[11px]"
                        >
                          -{formatCurrency(m.expensesWeeks[semNum - 1])}
                        </TableCell>
                      ))}
                      <TableCell className="px-3 py-1.5 text-right font-mono font-medium text-rose-700 dark:text-rose-400 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] text-[11px]">
                        -{formatCurrency(totalE)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </>
            )}

            {/* TOTAL DESPESAS DO MÊS */}
            <TableRow className="bg-rose-50/40 dark:bg-rose-950/20 font-bold border-b border-zinc-200/80 dark:border-zinc-800/80">
              <TableCell className="sticky left-0 z-20 bg-[#fff1f2] dark:bg-[#241418] px-3.5 py-1.5 font-sans text-rose-950 dark:text-rose-100 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px] text-xs">
                <div className="flex items-center justify-between gap-2 w-full">
                  <span>(=) TOTAL DE DESPESAS PAGAS</span>
                  <TagBadge color="#f43f5e">Saída Semanal</TagBadge>
                </div>
              </TableCell>
              {activeData.map((m) => (
                <TableCell
                  key={`tot-desp-${m.monthKey}`}
                  className="px-3 py-1.5 text-right font-mono font-bold text-rose-700 dark:text-rose-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 text-xs"
                >
                  -{formatCurrency(m.totalExpenses)}
                </TableCell>
              ))}
              <TableCell className="px-3 py-1.5 text-right font-mono font-bold text-rose-700 dark:text-rose-300 border-b border-r border-zinc-200/80 dark:border-zinc-800/80 bg-[#fff1f2] dark:bg-[#241418] text-xs">
                -{formatCurrency(totalAllExpenses)}
              </TableCell>
            </TableRow>
          </TableBody>

          {/* ════════════════════════════════════════════════════════════════
              11. RODAPÉ FIXO: GERAÇÃO OPERACIONAL LÍQUIDA (GIRO LIVRE)
             ════════════════════════════════════════════════════════════════ */}
          <TableFooter className="sticky bottom-0 z-30 bg-zinc-100 dark:bg-[#18181b] text-xs font-semibold">
            <TableRow className="bg-zinc-100 dark:bg-[#18181b]">
              <TableCell className="sticky left-0 z-30 bg-zinc-100 dark:bg-[#18181b] px-3.5 py-2.5 border-t border-zinc-300/80 dark:border-zinc-700/80 border-r border-zinc-200/80 dark:border-zinc-800/80 min-w-[290px] font-sans">
                <div className="flex items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-5 h-5 rounded-sm bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0 font-bold text-xs">
                      =
                    </div>
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                      Geração Operacional Líquida
                    </span>
                  </div>
                  <TagBadge color="#10b981">Giro Livre</TagBadge>
                </div>
              </TableCell>

              {activeData.map((m) => {
                const isPos = m.netOperatingCash >= 0;
                return (
                  <TableCell
                    key={`foot-m-${m.monthKey}`}
                    className={cn(
                      "px-3 py-2.5 text-right border-t border-zinc-300/80 dark:border-zinc-700/80 border-r border-zinc-200/80 dark:border-zinc-800/80 font-mono tabular-nums font-bold text-xs bg-zinc-100 dark:bg-[#18181b]",
                      isPos ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {isPos ? `+${formatCurrency(m.netOperatingCash)}` : formatCurrency(m.netOperatingCash)}
                  </TableCell>
                );
              })}

              <TableCell className="px-3 py-2.5 text-right border-t border-zinc-300/80 dark:border-zinc-700/80 border-r border-zinc-200/80 dark:border-zinc-800/80 font-mono tabular-nums font-bold text-xs bg-zinc-200 dark:bg-[#202026]">
                <span className={totalOperatingCash >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-rose-600 dark:text-rose-400"}>
                  {totalOperatingCash >= 0 ? `+${formatCurrency(totalOperatingCash)}` : formatCurrency(totalOperatingCash)}
                </span>
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </div>
  );
}
