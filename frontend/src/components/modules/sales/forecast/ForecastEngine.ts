import { ForecastScenario, MonthlyData } from "./ForecastTypes";

export interface CalculatedWeek {
  startingBalance: number;
  netRevenue: number;
  saldoDisponivel: number;
  aporte: number;
  emprestimo: number;
  inventoryPurchases: number;
  totalCashExpenses: number;
  customInflows: number;
  customOutflows: number;
  cashFlowResult: number;
  endingBalance: number;
}

export interface CalculatedMonth {
  grossRevenue: number;
  commissions: number;
  freight: number;
  netRevenue: number;
  taxes: number;
  fixedCosts: number;
  variableCosts: number; // ads
  lisaVariable: number;
  customGrossProfit: number; // Receita Bruta
  cogs: number;
  customNetProfit: number; // Lucro Líquido
  realNetProfit: number; // Lucro Líquido Real
  
  // Cash Flow
  startingBalance: number;
  saldoDisponivel: number;
  aporte: number; // Total month
  emprestimo: number; // Total month
  inventoryPurchases: number;
  totalCashExpenses: number;
  customInflows: number;
  customOutflows: number;
  cashFlowResult: number;
  endingBalance: number;
  
  // Weekly breakdown
  weeks: CalculatedWeek[];
}

export const calculateForecast = (scenario: ForecastScenario): CalculatedMonth[] => {
  const { parameters, months, customEntries, importedDetails } = scenario;
  const calculatedMonths: CalculatedMonth[] = [];
  
  // If backend provided weekly operations data, we use it. Otherwise, default to [0,0,0,0].
  const weeklyOperations = importedDetails?.weekly_payments || Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  
  let currentBalance = parameters.startingBalance;

  for (let i = 0; i < 12; i++) {
    const data = months[i];
    
    // --- MONTHLY DRE CALCULATION ---
    const commissions = data.grossRevenue * (parameters.commissionPercentage / 100);
    const freight = data.grossRevenue * (parameters.freightPercentage / 100);
    const taxes = data.grossRevenue * (parameters.taxPercentage / 100);
    const netRevenue = data.grossRevenue - commissions - freight;
    
    const customGrossProfit = netRevenue - taxes - data.fixedCosts - data.variableCosts - (data.lisaVariable || 0);
    const customNetProfit = customGrossProfit;
    const realNetProfit = customNetProfit - data.cogs;
    
    let customInflows = 0;
    let customOutflows = 0;
    customEntries.forEach(entry => {
      const val = entry.values[i] || 0;
      if (entry.type === 'INFLOW') customInflows += val;
      if (entry.type === 'OUTFLOW') customOutflows += val;
    });
    
    // --- WEEKLY CASH FLOW CALCULATION ---
    const totalCashExpenses = data.fixedCosts + data.variableCosts + (data.lisaVariable || 0);
    const netRevenueWeekly = netRevenue / 4;
    const taxesWeekly = taxes / 4;
    const cashExpensesWeekly = totalCashExpenses / 4;
    const customInflowsWeekly = customInflows / 4;
    const customOutflowsWeekly = customOutflows / 4;
    
    const weeks: CalculatedWeek[] = [];
    const aporteWeeks = data.aporteWeeks || [0,0,0,0];
    const emprestimoWeeks = data.emprestimoWeeks || [0,0,0,0];
    
    const monthStartingBalance = currentBalance;
    let monthTotalAporte = 0;
    let monthTotalEmprestimo = 0;

    for (let w = 0; w < 4; w++) {
      const wAporte = aporteWeeks[w] || 0;
      const wEmprestimo = emprestimoWeeks[w] || 0;
      const wInventoryPurchases = weeklyOperations[i][w] || 0; // Weekly operation payment
      
      monthTotalAporte += wAporte;
      monthTotalEmprestimo += wEmprestimo;
      
      const wSaldoDisponivel = currentBalance + netRevenueWeekly - taxesWeekly + customInflowsWeekly - customOutflowsWeekly;
      const wCashFlowResult = netRevenueWeekly - taxesWeekly + customInflowsWeekly + wAporte + wEmprestimo - wInventoryPurchases - cashExpensesWeekly - customOutflowsWeekly;
      const wEndingBalance = currentBalance + wCashFlowResult;
      
      weeks.push({
        startingBalance: currentBalance,
        netRevenue: netRevenueWeekly,
        saldoDisponivel: wSaldoDisponivel,
        aporte: wAporte,
        emprestimo: wEmprestimo,
        inventoryPurchases: wInventoryPurchases,
        totalCashExpenses: cashExpensesWeekly,
        customInflows: customInflowsWeekly,
        customOutflows: customOutflowsWeekly,
        cashFlowResult: wCashFlowResult,
        endingBalance: wEndingBalance,
      });
      
      currentBalance = wEndingBalance;
    }
    
    // The monthly totals for cash flow
    const monthSaldoDisponivel = monthStartingBalance + netRevenue - taxes + customInflows - customOutflows;
    // We already advanced currentBalance through the weeks, so currentBalance is the true ending balance
    const cashFlowResult = currentBalance - monthStartingBalance;

    calculatedMonths.push({
      grossRevenue: data.grossRevenue,
      commissions,
      freight,
      netRevenue,
      taxes,
      fixedCosts: data.fixedCosts,
      variableCosts: data.variableCosts,
      lisaVariable: data.lisaVariable || 0,
      customGrossProfit,
      cogs: data.cogs,
      customNetProfit,
      realNetProfit,
      
      startingBalance: monthStartingBalance,
      saldoDisponivel: monthSaldoDisponivel,
      aporte: monthTotalAporte,
      emprestimo: monthTotalEmprestimo,
      inventoryPurchases: data.inventoryPurchases, // Usually the sum of weekly ops, handled by syncSOP
      totalCashExpenses,
      customInflows,
      customOutflows,
      cashFlowResult,
      endingBalance: currentBalance,
      
      weeks
    });
  }
  
  return calculatedMonths;
};
