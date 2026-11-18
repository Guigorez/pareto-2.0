"use client";

import React, { useState, useMemo } from "react";
import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { UnderlineTabs, type UnderlineTabItem } from "@/components/ui/tabs";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TagBadge } from "@/components/ui/tag-badge";
import { useDREComparative, useDREPeriods } from "@/hooks/use-dre";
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
  type NovoonDREMonthRecord,
} from "@/data/novoon-dre-data";
import { DREKpiHeader } from "@/components/modules/finance/dre/DREKpiHeader";
import { DREFilterControls } from "@/components/modules/finance/dre/DREFilterControls";
import { DREMatrixTable } from "@/components/modules/finance/dre/DREMatrixTable";
import { DREMonthlyBalanceTable } from "@/components/modules/finance/dre/DREMonthlyBalanceTable";
import { DREPatrimonyTab } from "@/components/modules/finance/dre/DREPatrimonyTab";
import { DREClosingGovernanceModal } from "@/components/modules/finance/dre/DREClosingGovernanceModal";
import { DRESubcategoriesManager } from "@/components/modules/finance/dre/DRESubcategoriesManager";
import { exportDREToCSV } from "@/components/modules/finance/dre/dre-export";
import {
  Table,
  Package,
  Scale,
  FileSpreadsheet,
  Database,
} from "lucide-react";

type DREMainTab = "matrix" | "monthly_balance" | "patrimony";

type DREDataSourceMode = "hybrid" | "erp";

const MONTH_SHORT_NAMES = [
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

function mapNovoonRecordToOperational(
  rec: NovoonDREMonthRecord,
  isRealized: boolean
): DREOperationalMonthRecord {
  return {
    monthKey: rec.monthKey,
    monthName: rec.monthName,
    isRealized,
    grossRevenue: rec.grossRevenue,
    virtualStoreRevenue: rec.virtualStoreRevenue,
    marketplaceRevenue: rec.marketplaceRevenue,
    taxes: rec.taxes,
    taxBreakdown: rec.taxBreakdown,
    returns: rec.returns,
    netRevenue: rec.netRevenue,
    cmv: rec.cmv,
    lisaVariable: rec.lisaVariable,
    grossProfit: rec.grossProfit,
    grossMargin: rec.grossProfit,
    grossMarginPct: rec.grossMarginPct,
    marketplaceCommission: rec.marketplaceCommission,
    freightCost: rec.freightCost,
    adsSpend: rec.adsSpend,
    contributionMargin: rec.contributionMargin,
    contributionMarginPct: rec.contributionMarginPct,
    fixedCosts: rec.fixedCosts,
    lisaFixed: rec.lisaFixed,
    lisaLogistics: rec.lisaFixed || rec.lisaVariable,
    salariesNovoon: rec.salariesNovoon,
    thirdPartyPayments: rec.thirdPartyPayments,
    techAndSystems: rec.techAndSystems,
    otherAdminExpenses: rec.otherAdminExpenses,
    ebitda: rec.ebitda,
    netProfit: rec.netProfit,
    netProfitPct: rec.netProfitPct,
    difalGeneral: rec.difalGeneral,
    difalPaid: rec.difalPaid,
    difalPayable: rec.difalPayable,
    difalAccumulated: rec.difalAccumulated,
    netResultReal: rec.netResultReal,
    projectNovoonAccumulated: rec.projectNovoonAccumulated,
    projectNovoonAnnual: rec.projectNovoonAnnual,
    projectNovoonAccumulatedNoDifal: rec.projectNovoonAccumulatedNoDifal,
    projectNovoonAnnualWithDifal: rec.projectNovoonAnnualWithDifal,
    withdrawalsMarketplaces: rec.withdrawalsMarketplaces,
    operatingExpenses: rec.operatingExpenses,
    animoRepasse: rec.animoRepasse,
    salesProfile: rec.salesProfile,
    inventoryInvestments: rec.inventoryInvestments,
    withdrawalsWeeks: rec.withdrawalsWeeks,
    expensesWeeks: rec.expensesWeeks,
    totalWithdrawals: rec.totalWithdrawals,
    totalExpenses: rec.totalExpenses,
    netOperatingCash: rec.netOperatingCash,
  };
}

function createEmptyMonthRecord(
  monthKey: string,
  monthName: string,
  isRealized: boolean
): DREOperationalMonthRecord {
  return {
    monthKey,
    monthName,
    isRealized,
    grossRevenue: 0,
    marketplaceCommission: 0,
    freightCost: 0,
    netRevenue: 0,
    taxes: 0,
    fixedCosts: 0,
    adsSpend: 0,
    lisaLogistics: 0,
    cmv: 0,
    grossMargin: 0,
    grossMarginPct: 0,
    netProfit: 0,
    netProfitPct: 0,
    withdrawalsWeeks: [0, 0, 0, 0],
    expensesWeeks: [0, 0, 0, 0],
    totalWithdrawals: 0,
    totalExpenses: 0,
    netOperatingCash: 0,
  };
}

export default function DREPage() {
  const { activeCompanySlug } = useUserContext();
  const isNovoon =
    !activeCompanySlug || activeCompanySlug.toLowerCase().includes("novoon");

  const [year, setYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number | "all">("all");
  const [viewMode, setViewMode] = useState<DREViewMode>("realized");
  const [density, setDensity] = useState<DREDensity>("analytical");
  const [taxesMode, setTaxesMode] = useState<DRETaxesMode>("auto");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [activeTab, setActiveTab] = useState<DREMainTab>("matrix");
  const [sourceMode, setSourceMode] = useState<DREDataSourceMode>("hybrid");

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

  const allMonthsKeys = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const monthNum = i + 1;
      return {
        monthNum,
        monthKey: `${year}-${String(monthNum).padStart(2, "0")}`,
        monthName: `${MONTH_SHORT_NAMES[i]} / ${year}`,
      };
    });
  }, [year]);

  // Planejamento Oficial (Budget / S&OP)
  const plannedDataset: DREOperationalMonthRecord[] = useMemo(() => {
    return allMonthsKeys.map((mk) => {
      if (isNovoon) {
        const match = SANDBOX_DRE_DATA.find((s) => s.monthKey === mk.monthKey);
        if (match) {
          return {
            ...match,
            isRealized: false,
            grossProfit: match.grossMargin,
            contributionMargin:
              match.grossMargin -
              match.marketplaceCommission -
              match.freightCost -
              match.adsSpend,
          };
        }

        const realMatch = NOVOON_DRE_CONSOLIDATED.find(
          (n) => n.monthKey === mk.monthKey
        );
        if (realMatch) {
          return mapNovoonRecordToOperational(realMatch, false);
        }
      }

      return createEmptyMonthRecord(mk.monthKey, mk.monthName, false);
    });
  }, [allMonthsKeys, isNovoon]);

  // Dataset Realizado (Híbrido: Planilha Oficial Novoon até 09/2026 + ERP Ao Vivo para demais meses/empresas)
  const realizedDataset: DREOperationalMonthRecord[] = useMemo(() => {
    return allMonthsKeys.map((mk, idx) => {
      const novoonReal = isNovoon
        ? NOVOON_DRE_CONSOLIDATED.find((n) => n.monthKey === mk.monthKey)
        : undefined;

      // Em modo híbrido, meses com fechamento oficial na planilha usam os dados completos da planilha
      if (sourceMode === "hybrid" && novoonReal) {
        return mapNovoonRecordToOperational(novoonReal, true);
      }

      const blockRev = comparativeData?.blocks.find((b) => b.id === "revenue");
      const blockCogs = comparativeData?.blocks.find((b) => b.id === "cogs");
      const blockVar = comparativeData?.blocks.find((b) => b.id === "variable");
      const blockFixed = comparativeData?.blocks.find((b) => b.id === "fixed");
      const blockFin = comparativeData?.blocks.find((b) => b.id === "financial");

      const grossRev =
        blockRev?.items.find((i) => i.key === "faturamento_bruto")?.months?.[idx]
          ?.value ?? 0;
      const liveNetRev = blockRev?.result_months?.[idx]?.value ?? 0;

      if (grossRev > 0 || liveNetRev > 0) {
        const virtualStoreRev =
          blockRev?.items.find((i) => i.key === "faturamento_loja_virtual")
            ?.months?.[idx]?.value ?? 0;
        const mktRev =
          blockRev?.items.find((i) => i.key === "faturamento_marketplaces")
            ?.months?.[idx]?.value ?? grossRev;
        const taxesVal =
          blockRev?.items.find((i) => i.key === "impostos")?.months?.[idx]
            ?.value ?? 0;
        const returnsVal =
          blockRev?.items.find((i) => i.key === "devolucoes")?.months?.[idx]
            ?.value ?? 0;

        const cmvVal =
          blockCogs?.items.find((i) => i.key === "cmv")?.months?.[idx]?.value ??
          0;
        const lisaVarVal =
          blockCogs?.items.find((i) => i.key === "lisa_variavel")?.months?.[idx]
            ?.value ?? 0;
        const grossProfit =
          blockCogs?.result_months?.[idx]?.value ??
          liveNetRev - cmvVal - lisaVarVal;

        const commVal =
          blockVar?.items.find((i) => i.key.includes("taxas_marketplace"))
            ?.months?.[idx]?.value ?? 0;
        const freightVal =
          blockVar?.items.find((i) => i.key === "frete")?.months?.[idx]?.value ??
          0;
        const adsVal =
          blockVar?.items.find((i) => i.key === "ads")?.months?.[idx]?.value ?? 0;
        const contribMargin =
          blockVar?.result_months?.[idx]?.value ??
          grossProfit - commVal - freightVal - adsVal;

        const lisaFixVal =
          blockFixed?.items.find((i) => i.key === "lisa_fixo")?.months?.[idx]
            ?.value ?? 0;
        const salVal =
          blockFixed?.items.find((i) => i.key === "salarios")?.months?.[idx]
            ?.value ?? 0;
        const thirdVal =
          blockFixed?.items.find((i) => i.key === "pagamento_terceiros")
            ?.months?.[idx]?.value ?? 0;
        const techVal =
          blockFixed?.items.find((i) => i.key === "tecnologia_sistemas")
            ?.months?.[idx]?.value ?? 0;
        const otherAdminVal =
          blockFixed?.items.find((i) => i.key === "outras_despesas_admin")
            ?.months?.[idx]?.value ?? 0;

        const fixedTotal =
          blockFixed?.items
            .filter((i) => i.is_subitem)
            .reduce((s, i) => s + (i.months?.[idx]?.value ?? 0), 0) ?? 0;
        const ebitdaVal =
          blockFixed?.result_months?.[idx]?.value ?? contribMargin - fixedTotal;
        const netIncomeVal = blockFin?.result_months?.[idx]?.value ?? ebitdaVal;

        return {
          monthKey: mk.monthKey,
          monthName: mk.monthName,
          isRealized: true,
          grossRevenue: grossRev,
          virtualStoreRevenue: virtualStoreRev,
          marketplaceRevenue: mktRev,
          taxes: taxesVal,
          returns: returnsVal,
          netRevenue: liveNetRev,
          cmv: cmvVal,
          lisaVariable: lisaVarVal,
          grossProfit,
          grossMargin: grossProfit,
          grossMarginPct:
            liveNetRev > 0
              ? Number(((grossProfit / liveNetRev) * 100).toFixed(2))
              : 0,
          marketplaceCommission: commVal,
          freightCost: freightVal,
          adsSpend: adsVal,
          contributionMargin: contribMargin,
          contributionMarginPct:
            grossRev > 0
              ? Number(((contribMargin / grossRev) * 100).toFixed(2))
              : 0,
          fixedCosts: fixedTotal,
          lisaFixed: lisaFixVal,
          lisaLogistics: lisaFixVal || lisaVarVal,
          salariesNovoon: salVal,
          thirdPartyPayments: thirdVal,
          techAndSystems: techVal,
          otherAdminExpenses: otherAdminVal,
          ebitda: ebitdaVal,
          netProfit: netIncomeVal,
          netProfitPct:
            grossRev > 0
              ? Number(((netIncomeVal / grossRev) * 100).toFixed(2))
              : 0,
          withdrawalsWeeks: [0, 0, 0, 0],
          expensesWeeks: [0, 0, 0, 0],
          totalWithdrawals: 0,
          totalExpenses: 0,
          netOperatingCash: netIncomeVal,
        };
      }

      return createEmptyMonthRecord(mk.monthKey, mk.monthName, false);
    });
  }, [allMonthsKeys, comparativeData, isNovoon, sourceMode]);

  // Dataset ativo filtrado por mês quando selecionado
  const displayedData = useMemo(() => {
    const base = viewMode === "planned" ? plannedDataset : realizedDataset;
    if (selectedMonth === "all") return base;
    const monthKeyPart = String(selectedMonth).padStart(2, "0");
    return base.filter((d) => d.monthKey.endsWith(`-${monthKeyPart}`));
  }, [viewMode, plannedDataset, realizedDataset, selectedMonth]);

  // KPIs totais do recorte exibido
  const kpis = useMemo(() => {
    const gross = displayedData.reduce((acc, m) => acc + m.grossRevenue, 0);
    const net = displayedData.reduce((acc, m) => acc + m.netRevenue, 0);
    const grossMargin = displayedData.reduce(
      (acc, m) => acc + (m.grossProfit ?? m.grossMargin),
      0
    );
    const contributionMargin = displayedData.reduce(
      (acc, m) =>
        acc +
        (m.contributionMargin ??
          m.grossMargin - m.marketplaceCommission - m.freightCost - m.adsSpend),
      0
    );
    const profit = displayedData.reduce((acc, m) => acc + m.netProfit, 0);
    const cash = displayedData.reduce((acc, m) => acc + m.netOperatingCash, 0);
    const withdrawals = displayedData.reduce(
      (acc, m) => acc + m.totalWithdrawals,
      0
    );
    const expenses = displayedData.reduce((acc, m) => acc + m.totalExpenses, 0);

    const currentMonthNum = selectedMonth === "all" ? 9 : Number(selectedMonth);
    const currentPeriod = periodsSummary?.find(
      (p) => p.month === currentMonthNum
    );

    return {
      gross,
      net,
      grossMargin,
      contributionMargin,
      profit,
      cash,
      withdrawals,
      expenses,
      status:
        currentPeriod?.status ||
        (year === 2025 || (year === 2026 && currentMonthNum <= 9)
          ? "approved"
          : "draft"),
    };
  }, [displayedData, selectedMonth, periodsSummary, year]);

  // Chave do mês ativo para Balanço por SKU
  const currentMonthKey = useMemo(() => {
    if (selectedMonth === "all") {
      return year === 2025 ? "2025-12" : "2026-09";
    }
    return `${year}-${String(selectedMonth).padStart(2, "0")}`;
  }, [year, selectedMonth]);

  const topTabs: UnderlineTabItem[] = useMemo(
    () => [
      {
        id: "matrix",
        label: "DRE Consolidado (Mês a Mês)",
        icon: Table,
      },
      {
        id: "monthly_balance",
        label: "Balanço Mensal (Produtos & Canais)",
        icon: Package,
      },
      {
        id: "patrimony",
        label: "Conciliação Patrimonial & Ajustes",
        icon: Scale,
      },
    ],
    []
  );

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
        title="DRE Gerencial"
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <span>
              Demonstrativo de Resultado do Exercício, Balanço por SKU e Fluxo de Caixa ({year})
            </span>
            {isNovoon && (
              <TagBadge
                color={sourceMode === "hybrid" ? "#10b981" : "#3b82f6"}
                className="text-[10px]"
              >
                {sourceMode === "hybrid"
                  ? "Base Oficial Planilha (01/25–09/26) + ERP"
                  : "Somente ERP Ao Vivo"}
              </TagBadge>
            )}
          </span>
        }
        actions={
          isNovoon ? (
            <SegmentedControl<DREDataSourceMode>
              size="sm"
              layoutId="dre-source-seg"
              value={sourceMode}
              onChange={setSourceMode}
              items={[
                {
                  id: "hybrid",
                  label: "Híbrido (Planilha + ERP)",
                  icon: FileSpreadsheet,
                },
                {
                  id: "erp",
                  label: "ERP Ao Vivo",
                  icon: Database,
                },
              ]}
            />
          ) : undefined
        }
      />

      {/* ── TOP KPI STRIP ── */}
      <DREKpiHeader
        grossRevenue={kpis.gross}
        netRevenue={kpis.net}
        grossMargin={kpis.grossMargin}
        contributionMargin={kpis.contributionMargin}
        netProfit={kpis.profit}
        operatingCash={kpis.cash}
        totalWithdrawals={kpis.withdrawals}
        totalExpenses={kpis.expenses}
        currentClosingStatus={kpis.status}
        periodLabel={
          selectedMonth === "all"
            ? `Ano ${year}`
            : `${MONTH_SHORT_NAMES[Number(selectedMonth) - 1]}/${year}`
        }
        onOpenClosingModal={() => setClosingModalOpen(true)}
        isLoading={isLoadingComp && sourceMode === "erp"}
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

      {/* ── ABAS PRINCIPAIS (PADRONIZADAS COM UNDERLINE TABS) ── */}
      <div className="space-y-5">
        <div className="border-b border-border">
          <UnderlineTabs
            tabs={topTabs}
            activeTab={activeTab}
            onTabChange={(id) => setActiveTab(id as DREMainTab)}
            layoutId="dre-main-tabs"
          />
        </div>

        {activeTab === "matrix" && (
          <DREMatrixTable
            data={displayedData}
            plannedData={plannedDataset}
            viewMode={viewMode}
            density={density}
            searchTerm={searchTerm}
          />
        )}

        {activeTab === "monthly_balance" && (
          <DREMonthlyBalanceTable
            selectedMonthKey={currentMonthKey}
            onSelectMonthKey={(mKey) => {
              const [y, m] = mKey.split("-");
              setYear(Number(y));
              setSelectedMonth(Number(m));
            }}
          />
        )}

        {activeTab === "patrimony" && <DREPatrimonyTab />}
      </div>

      {/* ── MODAIS SUSPENSOS ── */}
      <DREClosingGovernanceModal
        open={closingModalOpen}
        onOpenChange={setClosingModalOpen}
        year={year}
        month={selectedMonth === "all" ? 9 : Number(selectedMonth)}
      />

      <DRESubcategoriesManager
        open={subcategoriesModalOpen}
        onOpenChange={setSubcategoriesModalOpen}
      />
    </PageShell>
  );
}
