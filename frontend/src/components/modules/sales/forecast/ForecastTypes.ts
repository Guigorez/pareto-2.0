export interface ForecastParameters {
  taxPercentage: number;
  commissionPercentage: number;
  freightPercentage: number;
  startingBalance: number;
}

export interface MonthlyData {
  grossRevenue: number;
  cogs: number; // CMV
  inventoryPurchases: number; // Compras de Estoque (Outflow)
  fixedCosts: number;
  variableCosts: number; // Ads, etc
  lisaVariable: number; // Lisa Variável
  aporteWeeks: [number, number, number, number]; // Aporte de Capital por semana
  emprestimoWeeks: [number, number, number, number]; // Empréstimo por semana
  withdrawals: number; // Saques (Marketplace)
}

export interface CashFlowEntry {
  id: string;
  name: string;
  type: 'INFLOW' | 'OUTFLOW';
  values: number[]; // 12 months array
}

export interface ForecastScenario {
  id: string;
  name: string;
  parameters: ForecastParameters;
  months: MonthlyData[]; // 12 elements for Jan-Dec
  customEntries: CashFlowEntry[];
  importedDetails?: any; // To store raw SOP data for debugging
  createdAt: string;
  updatedAt: string;
}

// Initial empty state
export const createEmptyScenario = (name: string): ForecastScenario => ({
  id: crypto.randomUUID(),
  name,
  parameters: {
    taxPercentage: 10,
    commissionPercentage: 15,
    freightPercentage: 5,
    startingBalance: 0,
  },
  months: Array.from({ length: 12 }, () => ({
    grossRevenue: 0,
    cogs: 0,
    inventoryPurchases: 0,
    fixedCosts: 0,
    variableCosts: 0,
    lisaVariable: 0,
    aporteWeeks: [0, 0, 0, 0],
    emprestimoWeeks: [0, 0, 0, 0],
    withdrawals: 0,
  })),
  customEntries: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});
