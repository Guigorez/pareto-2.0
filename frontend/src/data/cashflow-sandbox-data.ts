// Mock dataset for Cash Flow & Container Planning Sandbox (2026) - 22 Containers Complete Simulation

export interface SandboxWeek {
  id: string; // e.g. "2026-06-W1"
  monthKey: string; // "2026-06"
  monthName: string; // "Junho"
  weekNumber: number; // 1, 2, 3, 4
  weekLabel: string; // "Semana 1", "Semana 2", etc.
  displayDate: string; // "06/06", "13/06", "20/06", "27/06"
  initialBalance: number;
  marketplaceWithdrawals: number; // (+) Saques ML / Shopee / Amazon
  operatingExpenses: number; // (-) Custos Fixos + Variáveis semanais
  operationalCashGeneration: number; // Saques - Despesas
  specialInflows: number; // Aportes / Empréstimos
  finalBalance: number;
  isAlertRupture: boolean;
}

export interface SandboxContainerPayment {
  weekId: string;
  type: "signal_30" | "shipping_70" | "nationalization";
  label: string; // "30% Sinal", "70% Embarque", "Desembaraço"
  amountBrl: number;
  amountUsd: number;
  status: "paid" | "scheduled" | "simulated";
}

export interface SandboxContainer {
  id: number;
  code: string; // "Contêiner #2"
  title: string; // "2L + 2,5L + 4,5L Digital 2026"
  skus: { sku: string; name: string; qty: number; cbm: number }[];
  totalCbm: number; // e.g. 68.5 CBM (40HC)
  totalCostBrl: number;
  totalCostUsd: number;
  supplier: string; // "Zhongshan Hom-Aide"
  departurePort: string; // "Ningbo"
  arrivalPort: string; // "Itajaí (LisaLog)"
  etdDate: string; // Estimated Time of Departure
  etaDate: string; // Estimated Time of Arrival
  payments: SandboxContainerPayment[];
}

export interface SandboxMonthlyDRE {
  monthKey: string;
  monthName: string;
  grossRevenue: number;
  marketplaceCommission: number; // 21%
  freightCost: number;
  netRevenue: number;
  cmv: number;
  grossMargin: number;
  grossMarginPct: number;
  taxes: number; // 3%
  fixedCosts: number; // Ambar, Motoboy, Salários
  adsSpend: number;
  lisaLogistics: number;
  ebitda: number;
  ebitdaPct: number;
  containerDisbursements: number;
  freeCashFlow: number;
  cumulativeCash: number;
}

// 24 Semanas de Simulação (Junho/2026 a Novembro/2026)
export const SANDBOX_WEEKS: SandboxWeek[] = [
  // Junho / 2026
  { id: "2026-06-W1", monthKey: "2026-06", monthName: "Junho", weekNumber: 1, weekLabel: "Sem 1 (06/06)", displayDate: "06/Jun", initialBalance: 310000, marketplaceWithdrawals: 32278.20, operatingExpenses: 17278.20, operationalCashGeneration: 15000.00, specialInflows: 0, finalBalance: 325000.00, isAlertRupture: false },
  { id: "2026-06-W2", monthKey: "2026-06", monthName: "Junho", weekNumber: 2, weekLabel: "Sem 2 (13/06)", displayDate: "13/Jun", initialBalance: 325000, marketplaceWithdrawals: 59876.35, operatingExpenses: 16500.00, operationalCashGeneration: 43376.35, specialInflows: 0, finalBalance: 368385.96, isAlertRupture: false },
  { id: "2026-06-W3", monthKey: "2026-06", monthName: "Junho", weekNumber: 3, weekLabel: "Sem 3 (20/06)", displayDate: "20/Jun", initialBalance: 368385.96, marketplaceWithdrawals: 54049.95, operatingExpenses: 18450.00, operationalCashGeneration: 35599.95, specialInflows: 0, finalBalance: 403985.91, isAlertRupture: false },
  { id: "2026-06-W4", monthKey: "2026-06", monthName: "Junho", weekNumber: 4, weekLabel: "Sem 4 (27/06)", displayDate: "27/Jun", initialBalance: 403985.91, marketplaceWithdrawals: 51221.71, operatingExpenses: 12200.00, operationalCashGeneration: 39021.71, specialInflows: 0, finalBalance: 443007.62, isAlertRupture: false },

  // Julho / 2026
  { id: "2026-07-W1", monthKey: "2026-07", monthName: "Julho", weekNumber: 1, weekLabel: "Sem 1 (06/07)", displayDate: "06/Jul", initialBalance: 443007.62, marketplaceWithdrawals: 59876.35, operatingExpenses: 15520.38, operationalCashGeneration: 44355.97, specialInflows: 0, finalBalance: 445363.59, isAlertRupture: false },
  { id: "2026-07-W2", monthKey: "2026-07", monthName: "Julho", weekNumber: 2, weekLabel: "Sem 2 (13/07)", displayDate: "13/Jul", initialBalance: 445363.59, marketplaceWithdrawals: 54049.95, operatingExpenses: 29541.44, operationalCashGeneration: 24508.51, specialInflows: 0, finalBalance: 224230.17, isAlertRupture: false },
  { id: "2026-07-W3", monthKey: "2026-07", monthName: "Julho", weekNumber: 3, weekLabel: "Sem 3 (20/07)", displayDate: "20/Jul", initialBalance: 224230.17, marketplaceWithdrawals: 51221.71, operatingExpenses: 15520.38, operationalCashGeneration: 35701.33, specialInflows: 80000, finalBalance: 243272.44, isAlertRupture: false },
  { id: "2026-07-W4", monthKey: "2026-07", monthName: "Julho", weekNumber: 4, weekLabel: "Sem 4 (27/07)", displayDate: "27/Jul", initialBalance: 243272.44, marketplaceWithdrawals: 74294.82, operatingExpenses: 1131.38, operationalCashGeneration: 73163.44, specialInflows: 0, finalBalance: 316435.88, isAlertRupture: false },

  // Agosto / 2026
  { id: "2026-08-W1", monthKey: "2026-08", monthName: "Agosto", weekNumber: 1, weekLabel: "Sem 1 (03/08)", displayDate: "03/Ago", initialBalance: 316435.88, marketplaceWithdrawals: 54049.95, operatingExpenses: 1490.38, operationalCashGeneration: 52559.57, specialInflows: 0, finalBalance: 368995.45, isAlertRupture: false },
  { id: "2026-08-W2", monthKey: "2026-08", monthName: "Agosto", weekNumber: 2, weekLabel: "Sem 2 (10/08)", displayDate: "10/Ago", initialBalance: 368995.45, marketplaceWithdrawals: 51221.71, operatingExpenses: 33496.46, operationalCashGeneration: 17725.25, specialInflows: 0, finalBalance: 264081.76, isAlertRupture: false },
  { id: "2026-08-W3", monthKey: "2026-08", monthName: "Agosto", weekNumber: 3, weekLabel: "Sem 3 (17/08)", displayDate: "17/Ago", initialBalance: 264081.76, marketplaceWithdrawals: 74294.82, operatingExpenses: 12111.88, operationalCashGeneration: 62182.94, specialInflows: 0, finalBalance: 326264.70, isAlertRupture: false },
  { id: "2026-08-W4", monthKey: "2026-08", monthName: "Agosto", weekNumber: 4, weekLabel: "Sem 4 (24/08)", displayDate: "24/Ago", initialBalance: 326264.70, marketplaceWithdrawals: 78163.09, operatingExpenses: 1732.35, operationalCashGeneration: 76430.74, specialInflows: 0, finalBalance: 251695.44, isAlertRupture: false },

  // Setembro / 2026
  { id: "2026-09-W1", monthKey: "2026-09", monthName: "Setembro", weekNumber: 1, weekLabel: "Sem 1 (07/09)", displayDate: "07/Set", initialBalance: 251695.44, marketplaceWithdrawals: 51221.71, operatingExpenses: 1490.38, operationalCashGeneration: 49731.33, specialInflows: 0, finalBalance: 260521.99, isAlertRupture: false },
  { id: "2026-09-W2", monthKey: "2026-09", monthName: "Setembro", weekNumber: 2, weekLabel: "Sem 2 (14/09)", displayDate: "14/Set", initialBalance: 260521.99, marketplaceWithdrawals: 74294.82, operatingExpenses: 33722.68, operationalCashGeneration: 40572.14, specialInflows: 0, finalBalance: 122864.13, isAlertRupture: false },
  { id: "2026-09-W3", monthKey: "2026-09", monthName: "Setembro", weekNumber: 3, weekLabel: "Sem 3 (21/09)", displayDate: "21/Set", initialBalance: 122864.13, marketplaceWithdrawals: 78163.09, operatingExpenses: 14068.06, operationalCashGeneration: 64095.03, specialInflows: 0, finalBalance: 114589.16, isAlertRupture: false },
  { id: "2026-09-W4", monthKey: "2026-09", monthName: "Setembro", weekNumber: 4, weekLabel: "Sem 4 (28/09)", displayDate: "28/Set", initialBalance: 114589.16, marketplaceWithdrawals: 89988.19, operatingExpenses: 1764.51, operationalCashGeneration: 88223.68, specialInflows: 0, finalBalance: 102655.33, isAlertRupture: false },

  // Outubro / 2026
  { id: "2026-10-W1", monthKey: "2026-10", monthName: "Outubro", weekNumber: 1, weekLabel: "Sem 1 (05/10)", displayDate: "05/Out", initialBalance: 102655.33, marketplaceWithdrawals: 74294.82, operatingExpenses: 1490.38, operationalCashGeneration: 72804.44, specialInflows: 0, finalBalance: 134555.00, isAlertRupture: false },
  { id: "2026-10-W2", monthKey: "2026-10", monthName: "Outubro", weekNumber: 2, weekLabel: "Sem 2 (12/10)", displayDate: "12/Out", initialBalance: 134555.00, marketplaceWithdrawals: 78163.09, operatingExpenses: 40584.93, operationalCashGeneration: 37578.16, specialInflows: 0, finalBalance: 112133.16, isAlertRupture: false },
  { id: "2026-10-W3", monthKey: "2026-10", monthName: "Outubro", weekNumber: 3, weekLabel: "Sem 3 (19/10)", displayDate: "19/Out", initialBalance: 112133.16, marketplaceWithdrawals: 89988.19, operatingExpenses: 16858.67, operationalCashGeneration: 73129.52, specialInflows: 0, finalBalance: 185262.68, isAlertRupture: false },
  { id: "2026-10-W4", monthKey: "2026-10", monthName: "Outubro", weekNumber: 4, weekLabel: "Sem 4 (26/10)", displayDate: "26/Out", initialBalance: 185262.68, marketplaceWithdrawals: 86670.82, operatingExpenses: 2739.91, operationalCashGeneration: 83930.91, specialInflows: 0, finalBalance: 269193.59, isAlertRupture: false },

  // Novembro / 2026 (Black Friday)
  { id: "2026-11-W1", monthKey: "2026-11", monthName: "Novembro", weekNumber: 1, weekLabel: "Sem 1 (02/11)", displayDate: "02/Nov", initialBalance: 269193.59, marketplaceWithdrawals: 78163.09, operatingExpenses: 1490.38, operationalCashGeneration: 76672.71, specialInflows: 0, finalBalance: 345866.30, isAlertRupture: false },
  { id: "2026-11-W2", monthKey: "2026-11", monthName: "Novembro", weekNumber: 2, weekLabel: "Sem 2 (09/11)", displayDate: "09/Nov", initialBalance: 345866.30, marketplaceWithdrawals: 89988.19, operatingExpenses: 46417.35, operationalCashGeneration: 43570.84, specialInflows: 0, finalBalance: 165437.14, isAlertRupture: false },
  { id: "2026-11-W3", monthKey: "2026-11", monthName: "Novembro", weekNumber: 3, weekLabel: "Sem 3 (16/11)", displayDate: "16/Nov", initialBalance: 165437.14, marketplaceWithdrawals: 86670.82, operatingExpenses: 20014.43, operationalCashGeneration: 66656.39, specialInflows: 0, finalBalance: 232093.53, isAlertRupture: false },
  { id: "2026-11-W4", monthKey: "2026-11", monthName: "Novembro", weekNumber: 4, weekLabel: "Sem 4 (23/11)", displayDate: "23/Nov", initialBalance: 232093.53, marketplaceWithdrawals: 139906.00, operatingExpenses: 3568.93, operationalCashGeneration: 136337.07, specialInflows: 0, finalBalance: 368430.60, isAlertRupture: false },
];

// OS 22 CONTÊINERES COMPLETOS DA PLANILHA OFICIAL NOVOON 2026 (TOTAL: R$ 6.275.022,28)
export const SANDBOX_CONTAINERS: SandboxContainer[] = [
  {
    id: 2,
    code: "Contêiner #2",
    title: "2L + 2,5L + 4,5L Digital 2026",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.2,
    totalCostBrl: 236659.06,
    totalCostUsd: 43028.92,
    etdDate: "2026-06-15",
    etaDate: "2026-07-28",
    skus: [
      { sku: "AF-2L-127", name: "Fritadeira 2L 127V", qty: 650, cbm: 18.5 },
      { sku: "AF-2.5L-127", name: "Fritadeira 2.5L 127V", qty: 520, cbm: 19.8 },
      { sku: "AF-4.5L-DIG-127", name: "Fritadeira 4.5L Digital 127V", qty: 480, cbm: 29.9 },
    ],
    payments: [
      { weekId: "2026-07-W1", type: "signal_30", label: "30% Sinal", amountBrl: 42000.00, amountUsd: 7636.36, status: "paid" },
      { weekId: "2026-07-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 98000.00, amountUsd: 17818.18, status: "paid" },
      { weekId: "2026-07-W3", type: "nationalization", label: "Desembaraço", amountBrl: 96659.06, amountUsd: 17574.38, status: "paid" },
    ],
  },
  {
    id: 3,
    code: "Contêiner #3",
    title: "2,5L + 8L + 12L 2026",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Shenzhen",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 408796.45,
    totalCostUsd: 74326.63,
    etdDate: "2026-07-20",
    etaDate: "2026-09-02",
    skus: [
      { sku: "AF-2.5L-220", name: "Fritadeira 2.5L 220V", qty: 450, cbm: 16.5 },
      { sku: "AF-8L-127", name: "Fritadeira Forno 8L 127V", qty: 380, cbm: 24.2 },
      { sku: "AF-12L-127", name: "Fritadeira Forno 12L 127V", qty: 320, cbm: 27.3 },
    ],
    payments: [
      { weekId: "2026-08-W2", type: "signal_30", label: "30% Sinal", amountBrl: 122638.94, amountUsd: 22297.99, status: "scheduled" },
      { weekId: "2026-09-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 236000.00, amountUsd: 42909.09, status: "scheduled" },
      { weekId: "2026-09-W4", type: "nationalization", label: "Desembaraço", amountBrl: 50157.51, amountUsd: 9119.55, status: "scheduled" },
    ],
  },
  {
    id: 4,
    code: "Contêiner #4",
    title: "2L + 12L + 4,5L Digital 2026",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.5,
    totalCostBrl: 548022.16,
    totalCostUsd: 99640.39,
    etdDate: "2026-08-10",
    etaDate: "2026-09-25",
    skus: [
      { sku: "AF-2L-220", name: "Fritadeira 2L 220V", qty: 600, cbm: 17.5 },
      { sku: "AF-12L-220", name: "Fritadeira Forno 12L 220V", qty: 340, cbm: 28.5 },
      { sku: "AF-4.5L-DIG-220", name: "Fritadeira 4.5L Digital 220V", qty: 360, cbm: 22.5 },
    ],
    payments: [
      { weekId: "2026-08-W4", type: "signal_30", label: "30% Sinal", amountBrl: 151000.00, amountUsd: 27454.55, status: "scheduled" },
      { weekId: "2026-09-W4", type: "shipping_70", label: "70% Embarque", amountBrl: 250000.00, amountUsd: 45454.55, status: "scheduled" },
      { weekId: "2026-10-W2", type: "nationalization", label: "Desembaraço", amountBrl: 147022.16, amountUsd: 26731.29, status: "scheduled" },
    ],
  },
  {
    id: 5,
    code: "Contêiner #5",
    title: "Panela de Pressão Elétrica 5L",
    supplier: "Foshan Shunde Electric",
    departurePort: "Shenzhen",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 67.8,
    totalCostBrl: 250477.33,
    totalCostUsd: 45541.33,
    etdDate: "2026-09-15",
    etaDate: "2026-10-30",
    skus: [
      { sku: "PP-5L-127", name: "Panela de Pressão Elétrica 5L 127V", qty: 550, cbm: 33.9 },
      { sku: "PP-5L-220", name: "Panela de Pressão Elétrica 5L 220V", qty: 550, cbm: 33.9 },
    ],
    payments: [
      { weekId: "2026-09-W2", type: "signal_30", label: "30% Sinal", amountBrl: 42230.16, amountUsd: 7678.21, status: "scheduled" },
      { weekId: "2026-10-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 98537.04, amountUsd: 17915.82, status: "scheduled" },
      { weekId: "2026-10-W4", type: "nationalization", label: "Desembaraço", amountBrl: 109710.13, amountUsd: 19947.30, status: "scheduled" },
    ],
  },
  {
    id: 6,
    code: "Contêiner #6",
    title: "Air Fryer Forno 8L 2026",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 236935.10,
    totalCostUsd: 43079.11,
    etdDate: "2026-09-05",
    etaDate: "2026-10-20",
    skus: [
      { sku: "AF-8L-127", name: "Fritadeira Forno 8L 127V", qty: 380, cbm: 34.0 },
      { sku: "AF-8L-220", name: "Fritadeira Forno 8L 220V", qty: 380, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-09-W1", type: "signal_30", label: "30% Sinal", amountBrl: 40904.78, amountUsd: 7437.23, status: "scheduled" },
      { weekId: "2026-10-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 95444.46, amountUsd: 17353.54, status: "scheduled" },
      { weekId: "2026-11-W1", type: "nationalization", label: "Desembaraço", amountBrl: 100585.86, amountUsd: 18288.34, status: "scheduled" },
    ],
  },
  {
    id: 7,
    code: "Contêiner #7",
    title: "Mixer Multifuncional 2027",
    supplier: "Ningbo Haishu Electrical",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 67.5,
    totalCostBrl: 334044.19,
    totalCostUsd: 60735.31,
    etdDate: "2026-09-18",
    etaDate: "2026-11-02",
    skus: [
      { sku: "MIX-127", name: "Mixer 3 em 1 127V", qty: 1200, cbm: 33.7 },
      { sku: "MIX-220", name: "Mixer 3 em 1 220V", qty: 1200, cbm: 33.8 },
    ],
    payments: [
      { weekId: "2026-09-W3", type: "signal_30", label: "30% Sinal", amountBrl: 65804.40, amountUsd: 11964.44, status: "scheduled" },
      { weekId: "2026-10-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 153543.60, amountUsd: 27917.02, status: "scheduled" },
      { weekId: "2026-11-W2", type: "nationalization", label: "Desembaraço", amountBrl: 114696.19, amountUsd: 20853.85, status: "scheduled" },
    ],
  },
  {
    id: 8,
    code: "Contêiner #8",
    title: "2L + 4,5L Analógica 2027",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 284081.41,
    totalCostUsd: 51651.17,
    etdDate: "2026-09-20",
    etaDate: "2026-11-05",
    skus: [
      { sku: "AF-2L-127", name: "Fritadeira 2L 127V", qty: 500, cbm: 14.5 },
      { sku: "AF-4.5L-ANA-127", name: "Fritadeira 4.5L Analógica 127V", qty: 850, cbm: 53.5 },
    ],
    payments: [
      { weekId: "2026-09-W3", type: "signal_30", label: "30% Sinal", amountBrl: 53443.80, amountUsd: 9717.05, status: "scheduled" },
      { weekId: "2026-10-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 124702.20, amountUsd: 22673.13, status: "scheduled" },
      { weekId: "2026-11-W2", type: "nationalization", label: "Desembaraço", amountBrl: 105935.41, amountUsd: 19260.98, status: "scheduled" },
    ],
  },
  {
    id: 9,
    code: "Contêiner #9",
    title: "Air Fryer 4,5L Digital",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Shenzhen",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.2,
    totalCostBrl: 266764.28,
    totalCostUsd: 48502.60,
    etdDate: "2026-09-22",
    etaDate: "2026-11-08",
    skus: [
      { sku: "AF-4.5L-DIG-127", name: "Fritadeira 4.5L Digital 127V", qty: 550, cbm: 34.1 },
      { sku: "AF-4.5L-DIG-220", name: "Fritadeira 4.5L Digital 220V", qty: 550, cbm: 34.1 },
    ],
    payments: [
      { weekId: "2026-09-W3", type: "signal_30", label: "30% Sinal", amountBrl: 48838.14, amountUsd: 8879.66, status: "scheduled" },
      { weekId: "2026-10-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 113955.66, amountUsd: 20719.21, status: "scheduled" },
      { weekId: "2026-11-W2", type: "nationalization", label: "Desembaraço", amountBrl: 103970.48, amountUsd: 18903.72, status: "scheduled" },
    ],
  },
  {
    id: 10,
    code: "Contêiner #10",
    title: "Air Fryer Forno 12L 2027",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.5,
    totalCostBrl: 280420.04,
    totalCostUsd: 50985.46,
    etdDate: "2026-09-25",
    etaDate: "2026-11-10",
    skus: [
      { sku: "AF-12L-127", name: "Fritadeira Forno 12L 127V", qty: 400, cbm: 34.2 },
      { sku: "AF-12L-220", name: "Fritadeira Forno 12L 220V", qty: 400, cbm: 34.3 },
    ],
    payments: [
      { weekId: "2026-09-W3", type: "signal_30", label: "30% Sinal", amountBrl: 52470.07, amountUsd: 9540.01, status: "scheduled" },
      { weekId: "2026-10-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 122429.99, amountUsd: 22259.99, status: "scheduled" },
      { weekId: "2026-11-W2", type: "nationalization", label: "Desembaraço", amountBrl: 105519.98, amountUsd: 19185.45, status: "scheduled" },
    ],
  },
  {
    id: 11,
    code: "Contêiner #11",
    title: "Air Fryer Forno 8L 2027",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 236935.10,
    totalCostUsd: 43079.11,
    etdDate: "2026-10-02",
    etaDate: "2026-11-18",
    skus: [
      { sku: "AF-8L-127", name: "Fritadeira Forno 8L 127V", qty: 380, cbm: 34.0 },
      { sku: "AF-8L-220", name: "Fritadeira Forno 8L 220V", qty: 380, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-10-W1", type: "signal_30", label: "30% Sinal", amountBrl: 40904.78, amountUsd: 7437.23, status: "scheduled" },
      { weekId: "2026-11-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 95444.46, amountUsd: 17353.54, status: "scheduled" },
      { weekId: "2026-11-W3", type: "nationalization", label: "Desembaraço", amountBrl: 100585.86, amountUsd: 18288.34, status: "scheduled" },
    ],
  },
  {
    id: 12,
    code: "Contêiner #12",
    title: "Air Fryer 4,5L Analógica 2027",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 241108.38,
    totalCostUsd: 43837.89,
    etdDate: "2026-10-10",
    etaDate: "2026-11-25",
    skus: [
      { sku: "AF-4.5L-ANA-127", name: "Fritadeira 4.5L Analógica 127V", qty: 500, cbm: 34.0 },
      { sku: "AF-4.5L-ANA-220", name: "Fritadeira 4.5L Analógica 220V", qty: 500, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-11-W1", type: "signal_30", label: "30% Sinal", amountBrl: 42014.70, amountUsd: 7639.04, status: "scheduled" },
      { weekId: "2026-11-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 98034.30, amountUsd: 17824.42, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 101059.38, amountUsd: 18374.43, status: "scheduled" },
    ],
  },
  {
    id: 13,
    code: "Contêiner #13",
    title: "2L + 2,5L 2027",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.3,
    totalCostBrl: 304961.85,
    totalCostUsd: 55447.61,
    etdDate: "2026-10-15",
    etaDate: "2026-12-01",
    skus: [
      { sku: "AF-2L-127", name: "Fritadeira 2L 127V", qty: 650, cbm: 18.5 },
      { sku: "AF-2.5L-127", name: "Fritadeira 2.5L 127V", qty: 750, cbm: 49.8 },
    ],
    payments: [
      { weekId: "2026-10-W2", type: "signal_30", label: "30% Sinal", amountBrl: 58997.16, amountUsd: 10726.76, status: "scheduled" },
      { weekId: "2026-11-W1", type: "shipping_70", label: "70% Embarque", amountBrl: 137660.04, amountUsd: 25029.10, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 108304.65, amountUsd: 19691.75, status: "scheduled" },
    ],
  },
  {
    id: 14,
    code: "Contêiner #14",
    title: "Air Fryer Forno 8L 2027 (2)",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 236935.10,
    totalCostUsd: 43079.11,
    etdDate: "2026-10-18",
    etaDate: "2026-12-05",
    skus: [
      { sku: "AF-8L-127", name: "Fritadeira Forno 8L 127V", qty: 380, cbm: 34.0 },
      { sku: "AF-8L-220", name: "Fritadeira Forno 8L 220V", qty: 380, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-10-W2", type: "signal_30", label: "30% Sinal", amountBrl: 40904.78, amountUsd: 7437.23, status: "scheduled" },
      { weekId: "2026-11-W1", type: "shipping_70", label: "70% Embarque", amountBrl: 95444.46, amountUsd: 17353.54, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 100585.86, amountUsd: 18288.34, status: "scheduled" },
    ],
  },
  {
    id: 15,
    code: "Contêiner #15",
    title: "Air Fryer Forno 12L 2027 (2)",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.5,
    totalCostBrl: 280420.04,
    totalCostUsd: 50985.46,
    etdDate: "2026-10-20",
    etaDate: "2026-12-08",
    skus: [
      { sku: "AF-12L-127", name: "Fritadeira Forno 12L 127V", qty: 400, cbm: 34.2 },
      { sku: "AF-12L-220", name: "Fritadeira Forno 12L 220V", qty: 400, cbm: 34.3 },
    ],
    payments: [
      { weekId: "2026-10-W2", type: "signal_30", label: "30% Sinal", amountBrl: 52470.07, amountUsd: 9540.01, status: "scheduled" },
      { weekId: "2026-11-W1", type: "shipping_70", label: "70% Embarque", amountBrl: 122429.99, amountUsd: 22259.99, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 105519.98, amountUsd: 19185.45, status: "scheduled" },
    ],
  },
  {
    id: 16,
    code: "Contêiner #16",
    title: "Mixer Multifuncional 2027 (2)",
    supplier: "Ningbo Haishu Electrical",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 67.5,
    totalCostBrl: 439950.10,
    totalCostUsd: 79990.93,
    etdDate: "2026-10-25",
    etaDate: "2026-12-12",
    skus: [
      { sku: "MIX-127", name: "Mixer 3 em 1 127V", qty: 1500, cbm: 33.7 },
      { sku: "MIX-220", name: "Mixer 3 em 1 220V", qty: 1500, cbm: 33.8 },
    ],
    payments: [
      { weekId: "2026-10-W4", type: "signal_30", label: "30% Sinal", amountBrl: 94089.60, amountUsd: 17107.20, status: "scheduled" },
      { weekId: "2026-11-W2", type: "shipping_70", label: "70% Embarque", amountBrl: 219542.40, amountUsd: 39916.80, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 126318.10, amountUsd: 22966.93, status: "scheduled" },
    ],
  },
  {
    id: 17,
    code: "Contêiner #17",
    title: "Air Fryer 2,5L 2027",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 67.0,
    totalCostBrl: 155497.35,
    totalCostUsd: 28272.25,
    etdDate: "2026-10-28",
    etaDate: "2026-12-15",
    skus: [
      { sku: "AF-2.5L-127", name: "Fritadeira 2.5L 127V", qty: 850, cbm: 33.5 },
      { sku: "AF-2.5L-220", name: "Fritadeira 2.5L 220V", qty: 850, cbm: 33.5 },
    ],
    payments: [
      { weekId: "2026-10-W3", type: "signal_30", label: "30% Sinal", amountBrl: 19245.60, amountUsd: 3499.20, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 44906.40, amountUsd: 8164.80, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 91345.35, amountUsd: 16608.25, status: "scheduled" },
    ],
  },
  {
    id: 18,
    code: "Contêiner #18",
    title: "Air Fryer 4,5L Analógica (2)",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 241108.38,
    totalCostUsd: 43837.89,
    etdDate: "2026-10-30",
    etaDate: "2026-12-18",
    skus: [
      { sku: "AF-4.5L-ANA-127", name: "Fritadeira 4.5L Analógica 127V", qty: 500, cbm: 34.0 },
      { sku: "AF-4.5L-ANA-220", name: "Fritadeira 4.5L Analógica 220V", qty: 500, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-10-W3", type: "signal_30", label: "30% Sinal", amountBrl: 42014.70, amountUsd: 7639.04, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 98034.30, amountUsd: 17824.42, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 101059.38, amountUsd: 18374.43, status: "scheduled" },
    ],
  },
  {
    id: 19,
    code: "Contêiner #19",
    title: "Air Fryer Forno 8L 2027 (3)",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 236935.10,
    totalCostUsd: 43079.11,
    etdDate: "2026-11-02",
    etaDate: "2026-12-20",
    skus: [
      { sku: "AF-8L-127", name: "Fritadeira Forno 8L 127V", qty: 380, cbm: 34.0 },
      { sku: "AF-8L-220", name: "Fritadeira Forno 8L 220V", qty: 380, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-10-W3", type: "signal_30", label: "30% Sinal", amountBrl: 40904.78, amountUsd: 7437.23, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 95444.46, amountUsd: 17353.54, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 100585.86, amountUsd: 18288.34, status: "scheduled" },
    ],
  },
  {
    id: 20,
    code: "Contêiner #20",
    title: "2L + 4,5L Digital 2027",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.4,
    totalCostBrl: 296507.34,
    totalCostUsd: 53910.43,
    etdDate: "2026-11-05",
    etaDate: "2026-12-22",
    skus: [
      { sku: "AF-2L-127", name: "Fritadeira 2L 127V", qty: 500, cbm: 14.5 },
      { sku: "AF-4.5L-DIG-127", name: "Fritadeira 4.5L Digital 127V", qty: 850, cbm: 53.9 },
    ],
    payments: [
      { weekId: "2026-10-W4", type: "signal_30", label: "30% Sinal", amountBrl: 56748.60, amountUsd: 10317.93, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 132413.40, amountUsd: 24075.16, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 107345.34, amountUsd: 19517.33, status: "scheduled" },
    ],
  },
  {
    id: 21,
    code: "Contêiner #21",
    title: "Air Fryer Forno 12L 2027 (3)",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.5,
    totalCostBrl: 280420.04,
    totalCostUsd: 50985.46,
    etdDate: "2026-11-08",
    etaDate: "2026-12-25",
    skus: [
      { sku: "AF-12L-127", name: "Fritadeira Forno 12L 127V", qty: 400, cbm: 34.2 },
      { sku: "AF-12L-220", name: "Fritadeira Forno 12L 220V", qty: 400, cbm: 34.3 },
    ],
    payments: [
      { weekId: "2026-10-W4", type: "signal_30", label: "30% Sinal", amountBrl: 52470.07, amountUsd: 9540.01, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 122429.99, amountUsd: 22259.99, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 105519.98, amountUsd: 19185.45, status: "scheduled" },
    ],
  },
  {
    id: 22,
    code: "Contêiner #22",
    title: "Air Fryer Forno 8L 2027 (4)",
    supplier: "Guangdong Midea Kitchen",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 236935.10,
    totalCostUsd: 43079.11,
    etdDate: "2026-11-10",
    etaDate: "2026-12-28",
    skus: [
      { sku: "AF-8L-127", name: "Fritadeira Forno 8L 127V", qty: 380, cbm: 34.0 },
      { sku: "AF-8L-220", name: "Fritadeira Forno 8L 220V", qty: 380, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-11-W1", type: "signal_30", label: "30% Sinal", amountBrl: 40904.78, amountUsd: 7437.23, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 95444.46, amountUsd: 17353.54, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 100585.86, amountUsd: 18288.34, status: "scheduled" },
    ],
  },
  {
    id: 23,
    code: "Contêiner #23",
    title: "Air Fryer 4,5L Analógica (3)",
    supplier: "Zhongshan Hom-Aide Co.",
    departurePort: "Ningbo",
    arrivalPort: "Itajaí (LisaLog)",
    totalCbm: 68.0,
    totalCostBrl: 241108.38,
    totalCostUsd: 43837.89,
    etdDate: "2026-11-12",
    etaDate: "2026-12-30",
    skus: [
      { sku: "AF-4.5L-ANA-127", name: "Fritadeira 4.5L Analógica 127V", qty: 500, cbm: 34.0 },
      { sku: "AF-4.5L-ANA-220", name: "Fritadeira 4.5L Analógica 220V", qty: 500, cbm: 34.0 },
    ],
    payments: [
      { weekId: "2026-11-W1", type: "signal_30", label: "30% Sinal", amountBrl: 42014.70, amountUsd: 7639.04, status: "scheduled" },
      { weekId: "2026-11-W3", type: "shipping_70", label: "70% Embarque", amountBrl: 98034.30, amountUsd: 17824.42, status: "scheduled" },
      { weekId: "2026-11-W4", type: "nationalization", label: "Desembaraço", amountBrl: 101059.38, amountUsd: 18374.43, status: "scheduled" },
    ],
  },
];

export const SANDBOX_MONTHLY_DRE: SandboxMonthlyDRE[] = [
  {
    monthKey: "2026-06",
    monthName: "Junho / 2026",
    grossRevenue: 282261.03,
    marketplaceCommission: 59274.82,
    freightCost: 19809.40,
    netRevenue: 203176.81,
    cmv: 129097.27,
    grossMargin: 74079.54,
    grossMarginPct: 36.46,
    taxes: 8809.83,
    fixedCosts: 34561.43,
    adsSpend: 11078.11,
    lisaLogistics: 4872.17,
    ebitda: 14758.00,
    ebitdaPct: 7.26,
    containerDisbursements: 0.00,
    freeCashFlow: 14758.00,
    cumulativeCash: 443007.62,
  },
  {
    monthKey: "2026-07",
    monthName: "Julho / 2026",
    grossRevenue: 454906.60,
    marketplaceCommission: 95530.39,
    freightCost: 28540.00,
    netRevenue: 330836.21,
    cmv: 184500.00,
    grossMargin: 146336.21,
    grossMarginPct: 44.23,
    taxes: 14102.10,
    fixedCosts: 35000.00,
    adsSpend: 18500.00,
    lisaLogistics: 6200.00,
    ebitda: 72534.11,
    ebitdaPct: 21.92,
    containerDisbursements: 236659.06,
    freeCashFlow: -164124.95,
    cumulativeCash: 332745.00,
  },
  {
    monthKey: "2026-08",
    monthName: "Agosto / 2026",
    grossRevenue: 426800.00,
    marketplaceCommission: 89628.02,
    freightCost: 26800.00,
    netRevenue: 310371.98,
    cmv: 172000.00,
    grossMargin: 138371.98,
    grossMarginPct: 44.58,
    taxes: 13230.80,
    fixedCosts: 35000.00,
    adsSpend: 16000.00,
    lisaLogistics: 5900.00,
    ebitda: 68241.18,
    ebitdaPct: 21.99,
    containerDisbursements: 273638.94,
    freeCashFlow: -205397.76,
    cumulativeCash: 268003.50,
  },
  {
    monthKey: "2026-09",
    monthName: "Setembro / 2026",
    grossRevenue: 443100.00,
    marketplaceCommission: 93054.05,
    freightCost: 27900.00,
    netRevenue: 322145.95,
    cmv: 179500.00,
    grossMargin: 142645.95,
    grossMarginPct: 44.28,
    taxes: 13736.55,
    fixedCosts: 35000.00,
    adsSpend: 17500.00,
    lisaLogistics: 6400.00,
    ebitda: 70009.40,
    ebitdaPct: 21.73,
    containerDisbursements: 536157.51,
    freeCashFlow: -466148.11,
    cumulativeCash: 124625.68,
  },
  {
    monthKey: "2026-10",
    monthName: "Outubro / 2026",
    grossRevenue: 451500.00,
    marketplaceCommission: 94816.89,
    freightCost: 28400.00,
    netRevenue: 328283.11,
    cmv: 182000.00,
    grossMargin: 146283.11,
    grossMarginPct: 44.56,
    taxes: 13996.78,
    fixedCosts: 35000.00,
    adsSpend: 22000.00,
    lisaLogistics: 6800.00,
    ebitda: 68486.33,
    ebitdaPct: 20.86,
    containerDisbursements: 222165.36,
    freeCashFlow: -153679.03,
    cumulativeCash: 267068.71,
  },
  {
    monthKey: "2026-11",
    monthName: "Novembro / 2026",
    grossRevenue: 706150.00,
    marketplaceCommission: 148291.08,
    freightCost: 45000.00,
    netRevenue: 512858.92,
    cmv: 285000.00,
    grossMargin: 227858.92,
    grossMarginPct: 44.43,
    taxes: 21890.59,
    fixedCosts: 36000.00,
    adsSpend: 38000.00,
    lisaLogistics: 11200.00,
    ebitda: 120768.33,
    ebitdaPct: 23.55,
    containerDisbursements: 246414.66,
    freeCashFlow: -125646.33,
    cumulativeCash: 375305.72,
  },
];
