"use client";

import React, { useState, useEffect, useMemo } from "react";
import { 
  ForecastScenario, 
  createEmptyScenario,
  MonthlyData
} from "./ForecastTypes";
import { calculateForecast } from "./ForecastEngine";
import { ForecastDRETable } from "./ForecastDRETable";
import { ForecastCashflowTable } from "./ForecastCashflowTable";
import { ForecastDetailTable } from "./ForecastDetailTable";
import { ForecastParametersDialog } from "./ForecastParametersDialog";
import { Save, Plus, Settings2, Calculator, ArrowRightLeft, TrendingUp, DownloadCloud, Loader2, Table2, Search } from "lucide-react";
import api from "@/services/api";
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config";
import { useProductProfileCatalog } from "@/hooks/use-product-profile";
import { calcMarketplacePrices } from "@/components/modules/sales/goals/LunetaTable";

export default function ForecastSimulator() {
  const [scenarios, setScenarios] = useState<ForecastScenario[]>([]);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [isEditingParams, setIsEditingParams] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [activeTab, setActiveTab] = useState<"cashflow" | "dre" | "details">("cashflow");

  const financialConfigs = useFinancialConfigs();
  const { marketplaceConfigs, isLoading: isMkpLoading } = useMarketplaceConfigs();
  const { data: catalogData = [] } = useProductProfileCatalog('', true);

  const taxCreditMap = useMemo(() => {
    const m: Record<string, number> = {};
    (catalogData as any[]).forEach((item) => {
      if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0;
    });
    return m;
  }, [catalogData]);

  useEffect(() => {
    const saved = localStorage.getItem("forecast_scenarios");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.length > 0) {
          setScenarios(parsed);
          setActiveScenarioId(parsed[0].id);
        }
      } catch (e) {
        console.error(e);
      }
    }
    
    if (!saved || JSON.parse(saved).length === 0) {
      const initial = createEmptyScenario("Simulação Base 2026");
      setScenarios([initial]);
      setActiveScenarioId(initial.id);
    }
  }, []);

  const activeScenario = useMemo(() => 
    scenarios.find(s => s.id === activeScenarioId) || scenarios[0]
  , [scenarios, activeScenarioId]);

  const calculatedData = useMemo(() => {
    if (!activeScenario) return [];
    return calculateForecast(activeScenario);
  }, [activeScenario]);

  const handleSave = () => {
    localStorage.setItem("forecast_scenarios", JSON.stringify(scenarios));
    alert("Simulação salva com sucesso!");
  };

  const createNewScenario = () => {
    const newScen = createEmptyScenario(`Cenário ${scenarios.length + 1}`);
    setScenarios([...scenarios, newScen]);
    setActiveScenarioId(newScen.id);
  };

  const updateScenario = (updated: ForecastScenario) => {
    setScenarios(scenarios.map(s => s.id === updated.id ? updated : s));
  };

  const handleUpdateMonth = (monthIndex: number, field: keyof MonthlyData, value: any) => {
    if (!activeScenario) return;
    const newScenario = { ...activeScenario };
    newScenario.months = [...newScenario.months];
    newScenario.months[monthIndex] = { ...newScenario.months[monthIndex], [field]: value };
    updateScenario(newScenario);
  };

  const handleUpdateParams = (newParams: any) => {
    if (!activeScenario) return;
    updateScenario({ ...activeScenario, parameters: newParams });
  };

  // Auto-Sync with S&OP
  useEffect(() => {
    let isMounted = true;
    if (financialConfigs.isLoading || isMkpLoading) return;

    const syncSOP = async () => {
      if (!activeScenario) return;
      
      try {
        const { data: sheets } = await api.get('/sales/sop/sheets');
        if (!sheets || sheets.length === 0) {
          if (!activeScenario.importedDetails) {
            setScenarios(prev => prev.map(s => s.id === activeScenario.id ? { ...s, importedDetails: { rows: [] } } : s));
          }
          return;
        }
        
        const sheetId = sheets[0].id;
        const currentYear = new Date().getFullYear();
        const { data: matrixData } = await api.get(`/sales/sop/matrix?sheet_id=${sheetId}&start_year=${currentYear}&start_month=1&end_year=${currentYear}&end_month=12`);
        
        if (!matrixData || !matrixData.rows) {
          if (!activeScenario.importedDetails) {
            setScenarios(prev => prev.map(s => s.id === activeScenario.id ? { ...s, importedDetails: { rows: [] } } : s));
          }
          return;
        }

        // LUNETA (GOALS) SHOPEE PRICE INTEGRATION
        try {
          const currentMonthStr = String(new Date().getMonth() + 1).padStart(2, '0');
          const { data: periodsData } = await api.get(`/sales/goals/periods/${currentYear}/${currentMonthStr}`);
          const currentPeriodIndex = Math.max(0, (periodsData?.current_period || 1) - 1);
          
          const { data: goalsData } = await api.get(`/sales/goals/${currentYear}/${currentMonthStr}`);
          
          if (goalsData && goalsData.products) {
            matrixData.rows = matrixData.rows.map((row: any) => {
              const pCodeRow = (row.product_sku || "").trim();
              const goalProduct = goalsData.products.find((p: any) => (p.product_code || "").trim() === pCodeRow);
              if (goalProduct) {
                const wc = goalProduct.weekly_config || [];
                const weekData = wc[currentPeriodIndex] || wc[0] || null;
                if (weekData) {
                  const targetMargin = weekData.target_margin !== undefined ? weekData.target_margin : (weekData.price || 20);
                  const taxCredit = taxCreditMap[pCodeRow] || 0;
                  const calculatedPrices = calcMarketplacePrices(targetMargin, row.unit_cost, taxCredit, financialConfigs, marketplaceConfigs || {});
                  const shpPrice = calculatedPrices.find(cp => cp.id === 'sho')?.price;
                  if (shpPrice && shpPrice > 0) {
                    // Update all months' target_price so that they are calculated correctly
                    row.months = row.months.map((m: any) => ({ ...m, target_price: shpPrice }));
                    return { ...row, target_price: shpPrice };
                  }
                }
              }
              return row;
            });
          }
        } catch (e) {
          console.error("Failed to override prices from goals", e);
        }

        // FINANCIAL PURCHASES INTEGRATION
        let paymentsData: any = null;
        try {
          const { data: resp } = await api.get(`/purchase/operations/forecast/payments?year=${currentYear}`);
          paymentsData = resp;
        } catch (e) {
          console.error("Failed to fetch forecast payments", e);
        }

        if (!isMounted) return;
        
        const newMonths = [...activeScenario.months];
        let hasChanges = false;
        
        for (let m = 0; m < 12; m++) {
          let monthRevenue = 0;
          let monthCogs = 0;
          let monthPurchases = paymentsData?.monthly_payments?.[m] || 0;
          
          matrixData.rows.forEach((row: any) => {
             const monthData = row.months[m];
             const unitCost = row.unit_cost || 0;
             if (monthData) {
               monthRevenue += (monthData.target_qty || 0) * (monthData.target_price || 0);
               monthCogs += (monthData.target_qty || 0) * unitCost;
               // monthPurchases is now driven by actual financial operations
             }
          });
          
          if (newMonths[m].grossRevenue !== monthRevenue || newMonths[m].cogs !== monthCogs || newMonths[m].inventoryPurchases !== monthPurchases) {
            hasChanges = true;
            newMonths[m] = {
              ...newMonths[m],
              grossRevenue: monthRevenue,
              cogs: monthCogs,
              inventoryPurchases: monthPurchases
            };
          }
        }
        
        if (paymentsData?.operations_breakdown) {
          matrixData.operations_breakdown = paymentsData.operations_breakdown;
          matrixData.weekly_payments = paymentsData.weekly_payments;
        }

        // Only update state if there are actual changes or if importedDetails is missing
        if (hasChanges || !activeScenario.importedDetails) {
          const newScenario = { ...activeScenario, months: newMonths, importedDetails: matrixData };
          setScenarios(prev => prev.map(s => s.id === newScenario.id ? newScenario : s));
        }
        
      } catch (e) {
        console.error("Auto-sync SOP Error", e);
        // Fallback to empty details on error to clear loading state if needed
        if (!activeScenario.importedDetails) {
          const newScenario = { ...activeScenario, importedDetails: { rows: [] } };
          setScenarios(prev => prev.map(s => s.id === newScenario.id ? newScenario : s));
        }
      }
    };
    
    syncSOP();
    
    return () => { isMounted = false; };
  }, [activeScenario?.id, financialConfigs.isLoading, isMkpLoading, taxCreditMap]);

  if (!activeScenario) return <div className="p-8">Carregando Simulador...</div>;

  return (
    <div className="flex flex-col min-h-[calc(100vh-64px)] bg-slate-50 dark:bg-[#000000] w-full overflow-hidden text-slate-900 dark:text-[#ededed] font-sans selection:bg-indigo-500/30 dark:selection:bg-white/20">
      {/* Global Header */}
      <div className="flex items-center justify-end px-6 py-4 bg-white dark:bg-[#000000] border-b border-slate-200/60 dark:border-white/[0.08]">

        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsEditingParams(true)}
            className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.03] dark:hover:bg-white/[0.08] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-white/80 rounded-lg transition-all text-sm font-medium"
          >
            <Settings2 className="w-4 h-4" />
            Parâmetros
          </button>
          
          <button 
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors text-sm font-medium shadow-[0_0_15px_-3px_rgba(79,70,229,0.4)]"
          >
            <Save className="w-4 h-4" />
            Salvar Simulação
          </button>
        </div>
      </div>



      <div className="flex-1 overflow-auto p-8 pb-32">
        <div className="max-w-7xl mx-auto">


        {/* Resumo Financeiro */}
        <div className="p-6 max-w-7xl mx-auto">
          {activeTab === 'cashflow' && (
            <ForecastCashflowTable 
              scenario={activeScenario} 
              calculatedData={calculatedData} 
              onUpdateMonth={handleUpdateMonth} 
            />
          )}
          {activeTab === 'dre' && (
            <ForecastDRETable 
              scenario={activeScenario} 
              calculatedData={calculatedData} 
              onUpdateMonth={handleUpdateMonth} 
            />
          )}
          {activeTab === 'details' && (
            <ForecastDetailTable scenario={activeScenario} />
          )}
        </div>
      </div>
      
      <ForecastParametersDialog 
        open={isEditingParams} 
        onOpenChange={setIsEditingParams} 
        parameters={activeScenario.parameters} 
        onSave={handleUpdateParams} 
      />
    </div>
    </div>
  );
}
