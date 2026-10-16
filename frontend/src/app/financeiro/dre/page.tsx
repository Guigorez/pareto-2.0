"use client";

import React, { useState, useMemo } from "react";
import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  useDREComparative,
  useDREPeriods,
} from "@/hooks/use-dre";
import { useUserContext } from "@/context/UserContext";
import {
  DREOperationalMonthRecord,
  DREViewMode,
  DREDensity,
  DRETaxesMode,
} from "@/types/dre";
import { SANDBOX_DRE_DATA } from "@/components/modules/sales/sop/CockpitDREMatrixView";
import {
  NOVOON_DRE_CONSOLIDATED,
  NOVOON_MONTHLY_BALANCES,
} from "@/data/novoon-dre-data";
import { DREKpiHeader } from "@/components/modules/finance/dre/DREKpiHeader";
import { DREFilterControls } from "@/components/modules/finance/dre/DREFilterControls";
import { DREMatrixTable } from "@/components/modules/finance/dre/DREMatrixTable";
import { DREMonthlyBalanceTable } from "@/components/modules/finance/dre/DREMonthlyBalanceTable";
import { DREChartsView } from "@/components/modules/finance/dre/DREChartsView";
import { DREClosingTab } from "@/components/modules/finance/dre/DREClosingTab";
import { DREClosingGovernanceModal } from "@/components/modules/finance/dre/DREClosingGovernanceModal";
import { DRESubcategoriesManager } from "@/components/modules/finance/dre/DRESubcategoriesManager";
import { exportDREToCSV } from "@/components/modules/finance/dre/dre-export";
import { Table, Package, BarChart3, ShieldCheck, Layers } from "lucide-react";

export default function DREPage() {
  const { activeCompanySlug } = useUserContext();
  const isNovoon = (activeCompanySlug || "").toLowerCase().includes("novoon");

  const [year, setYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number | "all">("all");
  const [viewMode, setViewMode] = useState<DREViewMode>("realized");
  const [density, setDensity] = useState<DREDensity>("analytical");
  const [taxesMode, setTaxesMode] = useState<DRETaxesMode>("auto");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [activeTab, setActiveTab] = useState<string>("matrix");

  // Modals
  const [closingModalOpen, setClosingModalOpen] = useState(false);
  const [subcategoriesModalOpen, setSubcategoriesModalOpen] = useState(false);

  // Backend Queries
  const { data: comparativeData, isLoading: isLoadingComp } = useDREComparative({
    year,
    taxesMode,
    monthStart: 1,
    monthEnd: 12,
  });

  const { data: periodsSummary } = useDREPeriods(year);

  // Mapeamento dos 12 meses oficiais do ano selecionado
  const allMonthsKeys = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const monthNum = i + 1;
      const monthStr = String(monthNum).padStart(2, "0");
      const names = [
        "Jan",
        "Fev",
        "Mar",
        "Abr",
        "Mai",
        "Jun",
        "Jul",
        "Ago",
        "Set",
        "Out",
        "Nov",
        "Dez",
      ];
      return {
        monthNum,
        monthKey: `${year}-${monthStr}`,
        monthName: `${names[i]} / ${year}`,
      };
    });
  }, [year]);

  // Planejamento Oficial (Budget / S&OP)
  const plannedDataset: DREOperationalMonthRecord[] = useMemo(() => {
    return allMonthsKeys.map((mk) => {
      if (isNovoon) {
        const match = SANDBOX_DRE_DATA.find((s) => s.monthKey === mk.monthKey);
        if (match) return match;

        // Se for 2025 ou mês sem sandbox de S&OP, usa a base histórica oficial
        const realMatch = NOVOON_DRE_CONSOLIDATED.find((n) => n.monthKey === mk.monthKey);
        if (realMatch) {
          return {
            monthKey: realMatch.monthKey,
            monthName: realMatch.monthName,
            isRealized: false,
            grossRevenue: realMatch.grossRevenue,
            marketplaceCommission: realMatch.marketplaceCommission,
            freightCost: realMatch.freightCost,
            netRevenue: realMatch.netRevenue,
            taxes: realMatch.taxes,
            fixedCosts: realMatch.fixedCosts,
            adsSpend: realMatch.adsSpend,
            lisaLogistics: realMatch.lisaFixed || realMatch.lisaVariable,
            cmv: realMatch.cmv,
            grossMargin: realMatch.grossProfit,
            grossMarginPct: realMatch.grossMarginPct,
            netProfit: realMatch.netProfit,
            netProfitPct: realMatch.netProfitPct,
            withdrawalsWeeks: realMatch.withdrawalsWeeks,
            expensesWeeks: realMatch.expensesWeeks,
            totalWithdrawals: realMatch.totalWithdrawals,
            totalExpenses: realMatch.totalExpenses,
            netOperatingCash: realMatch.netOperatingCash,
          };
        }
      }

      // Período sem orçamento cadastrado: retorna estrutura zerada (sem falsa normalidade)
      return {
        monthKey: mk.monthKey,
        monthName: mk.monthName,
        isRealized: false,
        grossRevenue: 0.0,
        marketplaceCommission: 0.0,
        freightCost: 0.0,
        netRevenue: 0.0,
        taxes: 0.0,
        fixedCosts: 0.0,
        adsSpend: 0.0,
        lisaLogistics: 0.0,
        cmv: 0.0,
        grossMargin: 0.0,
        grossMarginPct: 0.0,
        netProfit: 0.0,
        netProfitPct: 0.0,
        withdrawalsWeeks: [0.0, 0.0, 0.0, 0.0],
        expensesWeeks: [0.0, 0.0, 0.0, 0.0],
        totalWithdrawals: 0.0,
        totalExpenses: 0.0,
        netOperatingCash: 0.0,
      };
    });
  }, [allMonthsKeys, isNovoon]);

  // Dataset Realizado Oficial (alimentado pelos dados reais do arquivo Novoon DRE + API)
  const realizedDataset: DREOperationalMonthRecord[] = useMemo(() => {
    return allMonthsKeys.map((mk, idx) => {
      // 1. Verificar se existe registro oficial no histórico extraído da planilha (apenas Novoon)
      const novoonReal = isNovoon ? NOVOON_DRE_CONSOLIDATED.find((n) => n.monthKey === mk.monthKey) : undefined;

      // 2. Verificar se o backend ao vivo retornou números para este mês
      const blockRev = comparativeData?.blocks.find((b) => b.id === "revenue");
      const revCol = blockRev?.result_months?.[idx];
      const liveNetRev = revCol?.value ?? 0;

      if (liveNetRev > 0) {
        const blockCogs = comparativeData?.blocks.find((b) => b.id === "cogs");
        const blockVar = comparativeData?.blocks.find((b) => b.id === "variable");
        const blockFixed = comparativeData?.blocks.find((b) => b.id === "fixed");

        const cogsVal = blockCogs?.result_months?.[idx]?.value ?? 0;
        const varVal = blockVar?.result_months?.[idx]?.value ?? 0;
        const fixedVal = blockFixed?.result_months?.[idx]?.value ?? 0;
        const grossRev = (blockRev?.items.find((i) => i.key === "faturamento_bruto")
          ?.months?.[idx]?.value ?? liveNetRev);
        const commVal =
          blockVar?.items.find((i) => i.key.includes("comissao"))?.months?.[idx]
            ?.value ?? 0;
        const freightVal =
          blockVar?.items.find((i) => i.key.includes("frete"))?.months?.[idx]
            ?.value ?? 0;
        const taxesVal =
          blockRev?.items.find((i) => i.key === "impostos")?.months?.[idx]
            ?.value ?? 0;
        const adsVal =
          blockVar?.items.find((i) => i.key === "ads")?.months?.[idx]?.value ?? 0;

        const grossMargin = liveNetRev - cogsVal;
        const netProfit = grossMargin - varVal - fixedVal;

        return {
          monthKey: mk.monthKey,
          monthName: mk.monthName,
          isRealized: true,
          grossRevenue: grossRev,
          marketplaceCommission: commVal,
          freightCost: freightVal,
          netRevenue: liveNetRev,
          cmv: cogsVal,
          grossMargin: grossMargin,
          grossMarginPct: liveNetRev > 0 ? (grossMargin / liveNetRev) * 100 : 0,
          taxes: taxesVal,
          fixedCosts: fixedVal,
          adsSpend: adsVal,
          lisaLogistics: novoonReal ? (novoonReal.lisaVariable || novoonReal.lisaFixed) : 0,
          netProfit: netProfit,
          netProfitPct: grossRev > 0 ? (netProfit / grossRev) * 100 : 0,
          withdrawalsWeeks: novoonReal ? novoonReal.withdrawalsWeeks : [0, 0, 0, 0],
          expensesWeeks: novoonReal ? novoonReal.expensesWeeks : [0, 0, 0, 0],
          totalWithdrawals: novoonReal ? novoonReal.totalWithdrawals : 0,
          totalExpenses: novoonReal ? novoonReal.totalExpenses : 0,
          netOperatingCash: novoonReal ? novoonReal.netOperatingCash : netProfit,
        };
      }

      // Se temos o registro histórico oficial do Excel (2025-01 até 2026-08)
      if (novoonReal) {
        return {
          monthKey: novoonReal.monthKey,
          monthName: novoonReal.monthName,
          isRealized: true,
          grossRevenue: novoonReal.grossRevenue,
          marketplaceCommission: novoonReal.marketplaceCommission,
          freightCost: novoonReal.freightCost,
          netRevenue: novoonReal.netRevenue,
          taxes: novoonReal.taxes,
          fixedCosts: novoonReal.fixedCosts,
          adsSpend: novoonReal.adsSpend,
          lisaLogistics: novoonReal.lisaFixed || novoonReal.lisaVariable,
          cmv: novoonReal.cmv,
          grossMargin: novoonReal.grossProfit,
          grossMarginPct: novoonReal.grossMarginPct,
          netProfit: novoonReal.netProfit,
          netProfitPct: novoonReal.netProfitPct,
          withdrawalsWeeks: novoonReal.withdrawalsWeeks,
          expensesWeeks: novoonReal.expensesWeeks,
          totalWithdrawals: novoonReal.totalWithdrawals,
          totalExpenses: novoonReal.totalExpenses,
          netOperatingCash: novoonReal.netOperatingCash,
          virtualStoreRevenue: novoonReal.virtualStoreRevenue,
          marketplaceRevenue: novoonReal.marketplaceRevenue,
          returns: novoonReal.returns,
          lisaVariable: novoonReal.lisaVariable,
          grossProfit: novoonReal.grossProfit,
          contributionMargin: novoonReal.contributionMargin,
          contributionMarginPct: novoonReal.contributionMarginPct,
          lisaFixed: novoonReal.lisaFixed,
          salariesNovoon: novoonReal.salariesNovoon,
          thirdPartyPayments: novoonReal.thirdPartyPayments,
          techAndSystems: novoonReal.techAndSystems,
          otherAdminExpenses: novoonReal.otherAdminExpenses,
          ebitda: novoonReal.ebitda,
          difalGeneral: novoonReal.difalGeneral,
          difalPaid: novoonReal.difalPaid,
          difalPayable: novoonReal.difalPayable,
          difalAccumulated: novoonReal.difalAccumulated,
          netResultReal: novoonReal.netResultReal,
          projectNovoonAccumulated: novoonReal.projectNovoonAccumulated,
          withdrawalsMarketplaces: novoonReal.withdrawalsMarketplaces,
          operatingExpenses: novoonReal.operatingExpenses,
          salesProfile: novoonReal.salesProfile,
          inventoryInvestments: novoonReal.inventoryInvestments,
        };
      }

      // Para meses futuros (Set a Dez de 2026), usa o planejamento projetado
      const planMonth = plannedDataset[idx];
      return planMonth;
    });
  }, [allMonthsKeys, comparativeData, plannedDataset, isNovoon]);

  // Dataset Ativo filtrado por mês se selecionado
  const displayedData = useMemo(() => {
    const base = viewMode === "planned" ? plannedDataset : realizedDataset;
    if (selectedMonth === "all") return base;
    const monthKeyPart = String(selectedMonth).padStart(2, "0");
    return base.filter((d) => d.monthKey.endsWith(`-${monthKeyPart}`));
  }, [viewMode, plannedDataset, realizedDataset, selectedMonth]);

  // KPIs Totais do conjunto exibido
  const kpis = useMemo(() => {
    const gross = displayedData.reduce((acc, m) => acc + m.grossRevenue, 0);
    const net = displayedData.reduce((acc, m) => acc + m.netRevenue, 0);
    const margin = displayedData.reduce((acc, m) => acc + m.grossMargin, 0);
    const profit = displayedData.reduce((acc, m) => acc + m.netProfit, 0);
    const cash = displayedData.reduce((acc, m) => acc + m.netOperatingCash, 0);
    const withdrawals = displayedData.reduce((acc, m) => acc + m.totalWithdrawals, 0);
    const expenses = displayedData.reduce((acc, m) => acc + m.totalExpenses, 0);

    const currentMonthNum = selectedMonth === "all" ? 8 : Number(selectedMonth);
    const currentPeriod = periodsSummary?.find((p) => p.month === currentMonthNum);

    return {
      gross,
      net,
      margin,
      profit,
      cash,
      withdrawals,
      expenses,
      status: currentPeriod?.status || (currentMonthNum <= 8 && year === 2026 ? "approved" : "draft"),
    };
  }, [displayedData, selectedMonth, periodsSummary, year]);

  // Mês chave para o Balanço Mensal
  const currentMonthKey = useMemo(() => {
    if (selectedMonth === "all") {
      return year === 2025 ? "2025-12" : "2026-08";
    }
    return `${year}-${String(selectedMonth).padStart(2, "0")}`;
  }, [year, selectedMonth]);

  const handleExportCSV = () => {
    exportDREToCSV(displayedData, year, viewMode);
  };

  const handlePrintReport = () => {
    window.print();
  };

  return (
    <PageShell>
      {/* ── CABEÇALHO DA PÁGINA ── */}
      <PageHeader
        title="DRE Gerencial & Operações"
        subtitle={`Demonstrativo de Resultado do Exercício e Fluxo Semanal de Caixa (${year})`}
      />

      {/* ── TOP KPI STRIP ── */}
      <DREKpiHeader
        grossRevenue={kpis.gross}
        netRevenue={kpis.net}
        grossMargin={kpis.margin}
        netProfit={kpis.profit}
        operatingCash={kpis.cash}
        totalWithdrawals={kpis.withdrawals}
        totalExpenses={kpis.expenses}
        currentClosingStatus={kpis.status}
        periodLabel={selectedMonth === "all" ? `Ano ${year}` : `Mês ${selectedMonth}/${year}`}
        onOpenClosingModal={() => setClosingModalOpen(true)}
        isLoading={isLoadingComp}
      />

      {/* ── BARRA DE FILTROS E CONTROLES ── */}
      <DREFilterControls
        year={year}
        onYearChange={setYear}
        selectedMonth={selectedMonth}
        onMonthChange={setSelectedMonth}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        density={density}
        onDensityChange={setDensity}
        taxesMode={taxesMode}
        onTaxesModeChange={setTaxesMode}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onExportCSV={handleExportCSV}
        onPrintReport={handlePrintReport}
        onOpenClosingModal={() => setClosingModalOpen(true)}
        onOpenSubcategoriesModal={() => setSubcategoriesModalOpen(true)}
      />

      {/* ── ABAS PRINCIPAIS ── */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-muted/40 p-1 border border-border rounded-lg h-10 flex flex-wrap">
          <TabsTrigger
            value="matrix"
            className="text-xs font-medium gap-1.5 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Table className="w-3.5 h-3.5" />
            <span>DRE Consolidado (Mês a Mês)</span>
          </TabsTrigger>
          <TabsTrigger
            value="monthly_balance"
            className="text-xs font-medium gap-1.5 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Package className="w-3.5 h-3.5" />
            <span>Balanço Mensal (Produtos & Canais)</span>
          </TabsTrigger>
          <TabsTrigger
            value="charts"
            className="text-xs font-medium gap-1.5 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Análise Gráfica & Waterfall</span>
          </TabsTrigger>
          <TabsTrigger
            value="closing"
            className="text-xs font-medium gap-1.5 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Governança & Fechamentos</span>
          </TabsTrigger>
          <TabsTrigger
            value="categories"
            className="text-xs font-medium gap-1.5 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-xs"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Plano de Contas DRE</span>
          </TabsTrigger>
        </TabsList>

        {/* ABA 1: MATRIZ CONSOLIDADA DRE + SAQUES + DESPESAS */}
        <TabsContent value="matrix" className="space-y-4">
          <DREMatrixTable
            data={displayedData}
            plannedData={plannedDataset}
            viewMode={viewMode}
            density={density}
            searchTerm={searchTerm}
          />
        </TabsContent>

        {/* ABA 2: BALANÇO MENSAL POR PRODUTO & CANAIS */}
        <TabsContent value="monthly_balance" className="space-y-4">
          <DREMonthlyBalanceTable
            selectedMonthKey={currentMonthKey}
            onSelectMonthKey={(mKey) => {
              const [y, m] = mKey.split("-");
              setYear(Number(y));
              setSelectedMonth(Number(m));
            }}
          />
        </TabsContent>

        {/* ABA 3: ANÁLISE GRÁFICA & WATERFALL */}
        <TabsContent value="charts" className="space-y-4">
          <DREChartsView data={displayedData} selectedMonth={selectedMonth} />
        </TabsContent>

        {/* ABA 4: GOVERNANÇA & FECHAMENTOS */}
        <TabsContent value="closing" className="space-y-4">
          <DREClosingTab year={year} />
        </TabsContent>

        {/* ABA 5: PLANO DE CONTAS */}
        <TabsContent value="categories" className="space-y-4">
          <div className="rounded-lg border border-border bg-card p-5 shadow-sm">
            <DRESubcategoriesManager isInline />
          </div>
        </TabsContent>
      </Tabs>

      {/* ── MODAIS SUSPENSOS ── */}
      <DREClosingGovernanceModal
        open={closingModalOpen}
        onOpenChange={setClosingModalOpen}
        year={year}
        month={selectedMonth === "all" ? 8 : Number(selectedMonth)}
      />

      <DRESubcategoriesManager
        open={subcategoriesModalOpen}
        onOpenChange={setSubcategoriesModalOpen}
      />
    </PageShell>
  );
}
