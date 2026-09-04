// Real dataset for Cash Flow & Container Planning Cockpit (2026 - 2027) - 28 Real Official Containers

export interface SandboxWeek {
  id: string;
  monthKey: string;
  monthName: string;
  weekNumber: number;
  weekLabel: string;
  displayDate: string;
  initialBalance: number;
  marketplaceWithdrawals: number;
  operatingExpenses: number;
  operationalCashGeneration: number;
  specialInflows: number;
  finalBalance: number;
  isAlertRupture: boolean;
}

export interface SandboxContainerPayment {
  weekId: string;
  type: "signal_30" | "shipping_70" | "nationalization";
  label: string;
  amountBrl: number;
  amountUsd: number;
  status: "paid" | "scheduled" | "simulated";
}

export interface SandboxContainer {
  id: number;
  code: string;
  title: string;
  skus: { sku: string; name: string; qty: number; cbm: number }[];
  totalCbm: number;
  totalCostBrl: number;
  totalCostUsd: number;
  supplier: string;
  departurePort: string;
  arrivalPort: string;
  etdDate: string;
  etaDate: string;
  payments: SandboxContainerPayment[];
}

export interface SandboxMonthlyDRE {
  monthKey: string;
  monthName: string;
  grossRevenue: number;
  marketplaceCommission: number;
  freightCost: number;
  netRevenue: number;
  cmv: number;
  grossMargin: number;
  grossMarginPct: number;
  taxes: number;
  fixedCosts: number;
  adsSpend: number;
  lisaLogistics: number;
  ebitda: number;
  ebitdaPct: number;
  containerDisbursements: number;
  freeCashFlow: number;
  cumulativeCash: number;
}

// 73 Semanas de Simulação e Controle (Junho/2026 a Dezembro/2027)
export const SANDBOX_WEEKS: SandboxWeek[] = [
  {
    "id": "2026-06-W1",
    "monthKey": "2026-06",
    "monthName": "Junho 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (06/Jun)",
    "displayDate": "06/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-06-W2",
    "monthKey": "2026-06",
    "monthName": "Junho 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (13/Jun)",
    "displayDate": "13/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-06-W3",
    "monthKey": "2026-06",
    "monthName": "Junho 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (20/Jun)",
    "displayDate": "20/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-06-W4",
    "monthKey": "2026-06",
    "monthName": "Junho 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (27/Jun)",
    "displayDate": "27/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-07-W1",
    "monthKey": "2026-07",
    "monthName": "Julho 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (06/Jul)",
    "displayDate": "06/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-07-W2",
    "monthKey": "2026-07",
    "monthName": "Julho 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (13/Jul)",
    "displayDate": "13/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-07-W3",
    "monthKey": "2026-07",
    "monthName": "Julho 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (20/Jul)",
    "displayDate": "20/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 80000.0,
    "finalBalance": 433000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-07-W4",
    "monthKey": "2026-07",
    "monthName": "Julho 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (27/Jul)",
    "displayDate": "27/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-08-W1",
    "monthKey": "2026-08",
    "monthName": "Agosto 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (03/Ago)",
    "displayDate": "03/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-08-W2",
    "monthKey": "2026-08",
    "monthName": "Agosto 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (10/Ago)",
    "displayDate": "10/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-08-W3",
    "monthKey": "2026-08",
    "monthName": "Agosto 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (17/Ago)",
    "displayDate": "17/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-08-W4",
    "monthKey": "2026-08",
    "monthName": "Agosto 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (24/Ago)",
    "displayDate": "24/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-09-W1",
    "monthKey": "2026-09",
    "monthName": "Setembro 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (07/Set)",
    "displayDate": "07/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-09-W2",
    "monthKey": "2026-09",
    "monthName": "Setembro 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (14/Set)",
    "displayDate": "14/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-09-W3",
    "monthKey": "2026-09",
    "monthName": "Setembro 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (21/Set)",
    "displayDate": "21/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-09-W4",
    "monthKey": "2026-09",
    "monthName": "Setembro 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (28/Set)",
    "displayDate": "28/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-10-W1",
    "monthKey": "2026-10",
    "monthName": "Outubro 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (05/Out)",
    "displayDate": "05/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-10-W2",
    "monthKey": "2026-10",
    "monthName": "Outubro 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (12/Out)",
    "displayDate": "12/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-10-W3",
    "monthKey": "2026-10",
    "monthName": "Outubro 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (19/Out)",
    "displayDate": "19/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-10-W4",
    "monthKey": "2026-10",
    "monthName": "Outubro 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (26/Out)",
    "displayDate": "26/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 65000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 43000.0,
    "specialInflows": 0.0,
    "finalBalance": 353000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-11-W1",
    "monthKey": "2026-11",
    "monthName": "Novembro 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (02/Nov)",
    "displayDate": "02/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 104000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 82000.0,
    "specialInflows": 0.0,
    "finalBalance": 392000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-11-W2",
    "monthKey": "2026-11",
    "monthName": "Novembro 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (09/Nov)",
    "displayDate": "09/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 104000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 82000.0,
    "specialInflows": 0.0,
    "finalBalance": 392000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-11-W3",
    "monthKey": "2026-11",
    "monthName": "Novembro 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (16/Nov)",
    "displayDate": "16/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 104000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 82000.0,
    "specialInflows": 0.0,
    "finalBalance": 392000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-11-W4",
    "monthKey": "2026-11",
    "monthName": "Novembro 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (23/Nov)",
    "displayDate": "23/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 104000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 82000.0,
    "specialInflows": 600000.0,
    "finalBalance": 992000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-12-W1",
    "monthKey": "2026-12",
    "monthName": "Dezembro 2026",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (07/Dez)",
    "displayDate": "07/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 91000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 69000.0,
    "specialInflows": 0.0,
    "finalBalance": 379000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-12-W2",
    "monthKey": "2026-12",
    "monthName": "Dezembro 2026",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (14/Dez)",
    "displayDate": "14/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 91000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 69000.0,
    "specialInflows": 0.0,
    "finalBalance": 379000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-12-W3",
    "monthKey": "2026-12",
    "monthName": "Dezembro 2026",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (21/Dez)",
    "displayDate": "21/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 91000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 69000.0,
    "specialInflows": 600000.0,
    "finalBalance": 979000.0,
    "isAlertRupture": false
  },
  {
    "id": "2026-12-W4",
    "monthKey": "2026-12",
    "monthName": "Dezembro 2026",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (28/Dez)",
    "displayDate": "28/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 91000.0,
    "operatingExpenses": 22000.0,
    "operationalCashGeneration": 69000.0,
    "specialInflows": 0.0,
    "finalBalance": 379000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-01-W1",
    "monthKey": "2027-01",
    "monthName": "Janeiro 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (04/Jan)",
    "displayDate": "04/Jan",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-01-W2",
    "monthKey": "2027-01",
    "monthName": "Janeiro 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (11/Jan)",
    "displayDate": "11/Jan",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-01-W3",
    "monthKey": "2027-01",
    "monthName": "Janeiro 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (18/Jan)",
    "displayDate": "18/Jan",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-01-W4",
    "monthKey": "2027-01",
    "monthName": "Janeiro 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (25/Jan)",
    "displayDate": "25/Jan",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-02-W1",
    "monthKey": "2027-02",
    "monthName": "Fevereiro 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (01/Fev)",
    "displayDate": "01/Fev",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 600000.0,
    "finalBalance": 977000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-02-W2",
    "monthKey": "2027-02",
    "monthName": "Fevereiro 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (08/Fev)",
    "displayDate": "08/Fev",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-02-W3",
    "monthKey": "2027-02",
    "monthName": "Fevereiro 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (15/Fev)",
    "displayDate": "15/Fev",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-02-W4",
    "monthKey": "2027-02",
    "monthName": "Fevereiro 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (22/Fev)",
    "displayDate": "22/Fev",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-03-W1",
    "monthKey": "2027-03",
    "monthName": "Março 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (01/Mar)",
    "displayDate": "01/Mar",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-03-W2",
    "monthKey": "2027-03",
    "monthName": "Março 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (08/Mar)",
    "displayDate": "08/Mar",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-03-W3",
    "monthKey": "2027-03",
    "monthName": "Março 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (15/Mar)",
    "displayDate": "15/Mar",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-03-W4",
    "monthKey": "2027-03",
    "monthName": "Março 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (22/Mar)",
    "displayDate": "22/Mar",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-04-W1",
    "monthKey": "2027-04",
    "monthName": "Abril 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (05/Abr)",
    "displayDate": "05/Abr",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-04-W2",
    "monthKey": "2027-04",
    "monthName": "Abril 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (12/Abr)",
    "displayDate": "12/Abr",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-04-W3",
    "monthKey": "2027-04",
    "monthName": "Abril 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (19/Abr)",
    "displayDate": "19/Abr",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-04-W4",
    "monthKey": "2027-04",
    "monthName": "Abril 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (26/Abr)",
    "displayDate": "26/Abr",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-05-W1",
    "monthKey": "2027-05",
    "monthName": "Maio 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (03/Mai)",
    "displayDate": "03/Mai",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-05-W2",
    "monthKey": "2027-05",
    "monthName": "Maio 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (10/Mai)",
    "displayDate": "10/Mai",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-05-W3",
    "monthKey": "2027-05",
    "monthName": "Maio 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (17/Mai)",
    "displayDate": "17/Mai",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-05-W4",
    "monthKey": "2027-05",
    "monthName": "Maio 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (24/Mai)",
    "displayDate": "24/Mai",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-06-W1",
    "monthKey": "2027-06",
    "monthName": "Junho 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (07/Jun)",
    "displayDate": "07/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-06-W2",
    "monthKey": "2027-06",
    "monthName": "Junho 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (14/Jun)",
    "displayDate": "14/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-06-W3",
    "monthKey": "2027-06",
    "monthName": "Junho 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (21/Jun)",
    "displayDate": "21/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-06-W4",
    "monthKey": "2027-06",
    "monthName": "Junho 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (28/Jun)",
    "displayDate": "28/Jun",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-07-W1",
    "monthKey": "2027-07",
    "monthName": "Julho 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (05/Jul)",
    "displayDate": "05/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-07-W2",
    "monthKey": "2027-07",
    "monthName": "Julho 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (12/Jul)",
    "displayDate": "12/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-07-W3",
    "monthKey": "2027-07",
    "monthName": "Julho 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (19/Jul)",
    "displayDate": "19/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-07-W4",
    "monthKey": "2027-07",
    "monthName": "Julho 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (26/Jul)",
    "displayDate": "26/Jul",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-08-W1",
    "monthKey": "2027-08",
    "monthName": "Agosto 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (02/Ago)",
    "displayDate": "02/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-08-W2",
    "monthKey": "2027-08",
    "monthName": "Agosto 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (09/Ago)",
    "displayDate": "09/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-08-W3",
    "monthKey": "2027-08",
    "monthName": "Agosto 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (16/Ago)",
    "displayDate": "16/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-08-W4",
    "monthKey": "2027-08",
    "monthName": "Agosto 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (23/Ago)",
    "displayDate": "23/Ago",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-09-W1",
    "monthKey": "2027-09",
    "monthName": "Setembro 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (06/Set)",
    "displayDate": "06/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-09-W2",
    "monthKey": "2027-09",
    "monthName": "Setembro 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (13/Set)",
    "displayDate": "13/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-09-W3",
    "monthKey": "2027-09",
    "monthName": "Setembro 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (20/Set)",
    "displayDate": "20/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-09-W4",
    "monthKey": "2027-09",
    "monthName": "Setembro 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (27/Set)",
    "displayDate": "27/Set",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-10-W1",
    "monthKey": "2027-10",
    "monthName": "Outubro 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (04/Out)",
    "displayDate": "04/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-10-W2",
    "monthKey": "2027-10",
    "monthName": "Outubro 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (11/Out)",
    "displayDate": "11/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-10-W3",
    "monthKey": "2027-10",
    "monthName": "Outubro 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (18/Out)",
    "displayDate": "18/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-10-W4",
    "monthKey": "2027-10",
    "monthName": "Outubro 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (25/Out)",
    "displayDate": "25/Out",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 95000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 67000.0,
    "specialInflows": 0.0,
    "finalBalance": 377000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-11-W1",
    "monthKey": "2027-11",
    "monthName": "Novembro 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (01/Nov)",
    "displayDate": "01/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 152000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 124000.0,
    "specialInflows": 0.0,
    "finalBalance": 434000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-11-W2",
    "monthKey": "2027-11",
    "monthName": "Novembro 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (08/Nov)",
    "displayDate": "08/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 152000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 124000.0,
    "specialInflows": 0.0,
    "finalBalance": 434000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-11-W3",
    "monthKey": "2027-11",
    "monthName": "Novembro 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (15/Nov)",
    "displayDate": "15/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 152000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 124000.0,
    "specialInflows": 0.0,
    "finalBalance": 434000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-11-W4",
    "monthKey": "2027-11",
    "monthName": "Novembro 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (22/Nov)",
    "displayDate": "22/Nov",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 152000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 124000.0,
    "specialInflows": 0.0,
    "finalBalance": 434000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-12-W1",
    "monthKey": "2027-12",
    "monthName": "Dezembro 2027",
    "weekNumber": 1,
    "weekLabel": "Sem 1 (06/Dez)",
    "displayDate": "06/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 133000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 105000.0,
    "specialInflows": 0.0,
    "finalBalance": 415000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-12-W2",
    "monthKey": "2027-12",
    "monthName": "Dezembro 2027",
    "weekNumber": 2,
    "weekLabel": "Sem 2 (13/Dez)",
    "displayDate": "13/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 133000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 105000.0,
    "specialInflows": 0.0,
    "finalBalance": 415000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-12-W3",
    "monthKey": "2027-12",
    "monthName": "Dezembro 2027",
    "weekNumber": 3,
    "weekLabel": "Sem 3 (20/Dez)",
    "displayDate": "20/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 133000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 105000.0,
    "specialInflows": 0.0,
    "finalBalance": 415000.0,
    "isAlertRupture": false
  },
  {
    "id": "2027-12-W4",
    "monthKey": "2027-12",
    "monthName": "Dezembro 2027",
    "weekNumber": 4,
    "weekLabel": "Sem 4 (27/Dez)",
    "displayDate": "27/Dez",
    "initialBalance": 310000.0,
    "marketplaceWithdrawals": 133000.0,
    "operatingExpenses": 28000.0,
    "operationalCashGeneration": 105000.0,
    "specialInflows": 0.0,
    "finalBalance": 415000.0,
    "isAlertRupture": false
  }
];

// 28 CONTÊINERES REAIS E OFICIAIS (CONSOLIDADOS 2026 #2 a #6 + OFICIAIS 2027 #7 a #26 + ESPECIAIS #27 a #29)
export const SANDBOX_CONTAINERS: SandboxContainer[] = [
  {
    "id": 2,
    "code": "Contêiner #2",
    "title": "2L + 2,5L + 4,5L Digital 2026",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.2,
    "totalCostBrl": 242782.43,
    "totalCostUsd": 44142.26,
    "etdDate": "2026-06-15",
    "etaDate": "2026-07-28",
    "skus": [
      {
        "sku": "AF-2L-127",
        "name": "Fritadeira 2L 127V",
        "qty": 650,
        "cbm": 18.5
      },
      {
        "sku": "AF-2.5L-127",
        "name": "Fritadeira 2.5L 127V",
        "qty": 520,
        "cbm": 19.8
      },
      {
        "sku": "AF-4.5L-DIG-127",
        "name": "Fritadeira 4.5L Digital 127V",
        "qty": 480,
        "cbm": 29.9
      }
    ],
    "payments": [
      {
        "weekId": "2026-07-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 152457.13,
        "amountUsd": 27719.48,
        "status": "paid"
      },
      {
        "weekId": "2026-08-W4",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 90325.3,
        "amountUsd": 16422.78,
        "status": "paid"
      }
    ]
  },
  {
    "id": 3,
    "code": "Contêiner #3",
    "title": "2,5L + 8L + 12L 2026",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Shenzhen",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.0,
    "totalCostBrl": 408796.45,
    "totalCostUsd": 74326.63,
    "etdDate": "2026-07-20",
    "etaDate": "2026-09-02",
    "skus": [
      {
        "sku": "AF-2.5L-220",
        "name": "Fritadeira 2.5L 220V",
        "qty": 450,
        "cbm": 16.5
      },
      {
        "sku": "AF-8L-127",
        "name": "Fritadeira Forno 8L 127V",
        "qty": 380,
        "cbm": 24.2
      },
      {
        "sku": "AF-12L-127",
        "name": "Fritadeira Forno 12L 127V",
        "qty": 320,
        "cbm": 27.3
      }
    ],
    "payments": [
      {
        "weekId": "2026-09-W2",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 236444.13,
        "amountUsd": 42989.84,
        "status": "paid"
      },
      {
        "weekId": "2026-11-W2",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 172352.32,
        "amountUsd": 31336.79,
        "status": "paid"
      }
    ]
  },
  {
    "id": 4,
    "code": "Contêiner #4",
    "title": "2L + 12L + 4,5L Digital 2026",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.5,
    "totalCostBrl": 548022.16,
    "totalCostUsd": 99640.39,
    "etdDate": "2026-08-10",
    "etaDate": "2026-09-25",
    "skus": [
      {
        "sku": "AF-2L-220",
        "name": "Fritadeira 2L 220V",
        "qty": 600,
        "cbm": 17.5
      },
      {
        "sku": "AF-12L-220",
        "name": "Fritadeira Forno 12L 220V",
        "qty": 340,
        "cbm": 28.5
      },
      {
        "sku": "AF-4.5L-DIG-220",
        "name": "Fritadeira 4.5L Digital 220V",
        "qty": 360,
        "cbm": 22.5
      }
    ],
    "payments": [
      {
        "weekId": "2026-07-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 93184.31,
        "amountUsd": 16942.6,
        "status": "paid"
      },
      {
        "weekId": "2026-10-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 222945.03,
        "amountUsd": 40535.46,
        "status": "paid"
      },
      {
        "weekId": "2026-12-W3",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 231892.82,
        "amountUsd": 42162.33,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 5,
    "code": "Contêiner #5",
    "title": "Panela de Pressão Elétrica 5L",
    "supplier": "Foshan Shunde Electric",
    "departurePort": "Shenzhen",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 67.8,
    "totalCostBrl": 250477.33,
    "totalCostUsd": 45541.33,
    "etdDate": "2026-09-15",
    "etaDate": "2026-10-30",
    "skus": [
      {
        "sku": "PP-5L-127",
        "name": "Panela de Pressão Elétrica 5L 127V",
        "qty": 550,
        "cbm": 33.9
      },
      {
        "sku": "PP-5L-220",
        "name": "Panela de Pressão Elétrica 5L 220V",
        "qty": 550,
        "cbm": 33.9
      }
    ],
    "payments": [
      {
        "weekId": "2026-09-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 42230.16,
        "amountUsd": 7678.21,
        "status": "paid"
      },
      {
        "weekId": "2026-11-W2",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 98537.04,
        "amountUsd": 17915.82,
        "status": "scheduled"
      },
      {
        "weekId": "2027-01-W2",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 109710.13,
        "amountUsd": 19947.3,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 6,
    "code": "Contêiner #6",
    "title": "Air Fryer Forno 8L 2026 (Jan/27)",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.85,
    "totalCostBrl": 236935.1,
    "totalCostUsd": 43079.11,
    "etdDate": "2026-11-15",
    "etaDate": "2027-01-05",
    "skus": [
      {
        "sku": "AF-8L-127",
        "name": "Fritadeira Forno 8L 127V",
        "qty": 507,
        "cbm": 26.5
      },
      {
        "sku": "AF-8L-220",
        "name": "Fritadeira Forno 8L 220V",
        "qty": 733,
        "cbm": 38.3
      }
    ],
    "payments": [
      {
        "weekId": "2026-09-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40904.78,
        "amountUsd": 7437.23,
        "status": "paid"
      },
      {
        "weekId": "2026-11-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 95444.46,
        "amountUsd": 17353.54,
        "status": "scheduled"
      },
      {
        "weekId": "2027-01-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 100585.86,
        "amountUsd": 18288.34,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 7,
    "code": "Contêiner #7",
    "title": "Mixer + 2L (Jan/27)",
    "supplier": "Ningbo Haishu Electrical",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 65.55,
    "totalCostBrl": 449382.72,
    "totalCostUsd": 79106.8,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "MIX-KIT-PLAS",
        "name": "Kit Mixer 3 em 1 Plástico",
        "qty": 4000,
        "cbm": 35.65
      },
      {
        "sku": "AF-2L",
        "name": "Fritadeira Sem Óleo 2L",
        "qty": 1800,
        "cbm": 29.9
      }
    ],
    "payments": [
      {
        "weekId": "2026-09-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 85114.8,
        "amountUsd": 15762.0,
        "status": "scheduled"
      },
      {
        "weekId": "2026-11-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 222901.2,
        "amountUsd": 41278.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-01-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 141366.72,
        "amountUsd": 23956.8,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 8,
    "code": "Contêiner #8",
    "title": "Misto 2.5L + 4.5D (Jan/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 62.32,
    "totalCostBrl": 278601.02,
    "totalCostUsd": 47480.56,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-2.5L",
        "name": "Fritadeira Sem Óleo 2.5L",
        "qty": 1457,
        "cbm": 31.07
      },
      {
        "sku": "AF-4.5D",
        "name": "Fritadeira Digital 4.5L",
        "qty": 940,
        "cbm": 31.25
      }
    ],
    "payments": [
      {
        "weekId": "2026-09-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 49034.16,
        "amountUsd": 9080.4,
        "status": "scheduled"
      },
      {
        "weekId": "2026-11-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 138713.04,
        "amountUsd": 25687.6,
        "status": "scheduled"
      },
      {
        "weekId": "2027-01-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 90853.82,
        "amountUsd": 14602.56,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 9,
    "code": "Contêiner #9",
    "title": "Solo 4.5A (Fev/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 62.49,
    "totalCostBrl": 238236.67,
    "totalCostUsd": 40005.68,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-4.5A",
        "name": "Fritadeira Analógica 4.5L",
        "qty": 1880,
        "cbm": 62.49
      }
    ],
    "payments": [
      {
        "weekId": "2026-10-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40506.48,
        "amountUsd": 7501.2,
        "status": "scheduled"
      },
      {
        "weekId": "2026-12-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 118815.12,
        "amountUsd": 22002.8,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 78915.07,
        "amountUsd": 12391.68,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 10,
    "code": "Contêiner #10",
    "title": "Solo 12L (Fev/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.45,
    "totalCostBrl": 308326.49,
    "totalCostUsd": 52985.28,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-12L",
        "name": "Fritadeira Forno 12L",
        "qty": 1128,
        "cbm": 68.45
      }
    ],
    "payments": [
      {
        "weekId": "2026-10-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 55314.19,
        "amountUsd": 10243.37,
        "status": "scheduled"
      },
      {
        "weekId": "2026-12-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 153366.44,
        "amountUsd": 28401.19,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 99645.86,
        "amountUsd": 16230.72,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 11,
    "code": "Contêiner #11",
    "title": "Solo 8L (Mar/27)",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.85,
    "totalCostBrl": 239810.15,
    "totalCostUsd": 40297.06,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-8L",
        "name": "Fritadeira Forno 8L",
        "qty": 1240,
        "cbm": 64.85
      }
    ],
    "payments": [
      {
        "weekId": "2026-11-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40838.9,
        "amountUsd": 7562.76,
        "status": "scheduled"
      },
      {
        "weekId": "2027-01-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 119590.78,
        "amountUsd": 22146.44,
        "status": "scheduled"
      },
      {
        "weekId": "2027-03-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 79380.47,
        "amountUsd": 12477.86,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 12,
    "code": "Contêiner #12",
    "title": "Misto 2L + 4.5D (Abr/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.8,
    "totalCostBrl": 319057.39,
    "totalCostUsd": 54972.48,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-2L",
        "name": "Fritadeira Sem Óleo 2L",
        "qty": 2100,
        "cbm": 34.88
      },
      {
        "sku": "AF-4.5D",
        "name": "Fritadeira Digital 4.5L",
        "qty": 900,
        "cbm": 29.92
      }
    ],
    "payments": [
      {
        "weekId": "2026-12-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 57581.28,
        "amountUsd": 10663.2,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 158656.32,
        "amountUsd": 29380.8,
        "status": "scheduled"
      },
      {
        "weekId": "2027-04-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 102819.79,
        "amountUsd": 16818.48,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 13,
    "code": "Contêiner #13",
    "title": "Misto 2.5L + 4.5D (Abr/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 65.96,
    "totalCostBrl": 293154.89,
    "totalCostUsd": 50175.72,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-2.5L",
        "name": "Fritadeira Sem Óleo 2.5L",
        "qty": 1690,
        "cbm": 36.04
      },
      {
        "sku": "AF-4.5D",
        "name": "Fritadeira Digital 4.5L",
        "qty": 900,
        "cbm": 29.92
      }
    ],
    "payments": [
      {
        "weekId": "2026-12-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 52108.92,
        "amountUsd": 9649.8,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 145887.48,
        "amountUsd": 27016.2,
        "status": "scheduled"
      },
      {
        "weekId": "2027-04-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 95158.49,
        "amountUsd": 15399.72,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 14,
    "code": "Contêiner #14",
    "title": "Misto Mixers + 2L (Mai/27)",
    "supplier": "Ningbo Haishu Electrical",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 67.69,
    "totalCostBrl": 529590.0,
    "totalCostUsd": 93960.0,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "MIX-KIT-PLAS",
        "name": "Kit Mixer 3 em 1 Plástico",
        "qty": 6000,
        "cbm": 53.48
      },
      {
        "sku": "MIX-KIT-INOX",
        "name": "Kit Mixer 3 em 1 Inox",
        "qty": 300,
        "cbm": 2.67
      },
      {
        "sku": "MIX-UNI-INOX",
        "name": "Mixer Single Inox",
        "qty": 600,
        "cbm": 1.57
      },
      {
        "sku": "AF-2L",
        "name": "Fritadeira Sem Óleo 2L",
        "qty": 600,
        "cbm": 9.97
      }
    ],
    "payments": [
      {
        "weekId": "2027-01-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 102060.0,
        "amountUsd": 18900.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-03-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 262440.0,
        "amountUsd": 48600.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-05-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 165090.0,
        "amountUsd": 28350.0,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 15,
    "code": "Contêiner #15",
    "title": "Solo 4.5A (Mai/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 62.49,
    "totalCostBrl": 238236.67,
    "totalCostUsd": 40005.68,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-4.5A",
        "name": "Fritadeira Analógica 4.5L",
        "qty": 1880,
        "cbm": 62.49
      }
    ],
    "payments": [
      {
        "weekId": "2027-01-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40506.48,
        "amountUsd": 7501.2,
        "status": "scheduled"
      },
      {
        "weekId": "2027-03-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 118815.12,
        "amountUsd": 22002.8,
        "status": "scheduled"
      },
      {
        "weekId": "2027-05-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 78915.07,
        "amountUsd": 12391.68,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 16,
    "code": "Contêiner #16",
    "title": "Solo 8L (Jun/27)",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.85,
    "totalCostBrl": 239810.15,
    "totalCostUsd": 40297.06,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-8L",
        "name": "Fritadeira Forno 8L",
        "qty": 1240,
        "cbm": 64.85
      }
    ],
    "payments": [
      {
        "weekId": "2027-02-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40838.9,
        "amountUsd": 7562.76,
        "status": "scheduled"
      },
      {
        "weekId": "2027-04-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 119590.78,
        "amountUsd": 22146.44,
        "status": "scheduled"
      },
      {
        "weekId": "2027-06-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 79380.47,
        "amountUsd": 12477.86,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 17,
    "code": "Contêiner #17",
    "title": "Solo 12L (Jun/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.45,
    "totalCostBrl": 308326.49,
    "totalCostUsd": 52985.28,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-12L",
        "name": "Fritadeira Forno 12L",
        "qty": 1128,
        "cbm": 68.45
      }
    ],
    "payments": [
      {
        "weekId": "2027-02-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 55314.19,
        "amountUsd": 10243.37,
        "status": "scheduled"
      },
      {
        "weekId": "2027-04-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 153366.44,
        "amountUsd": 28401.19,
        "status": "scheduled"
      },
      {
        "weekId": "2027-06-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 99645.86,
        "amountUsd": 16230.72,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 18,
    "code": "Contêiner #18",
    "title": "Misto 2L + 2.5L (Jul/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.25,
    "totalCostBrl": 314809.32,
    "totalCostUsd": 54185.8,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-2L",
        "name": "Fritadeira Sem Óleo 2L",
        "qty": 1300,
        "cbm": 21.59
      },
      {
        "sku": "AF-2.5L",
        "name": "Fritadeira Sem Óleo 2.5L",
        "qty": 2000,
        "cbm": 42.65
      }
    ],
    "payments": [
      {
        "weekId": "2027-03-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 56683.8,
        "amountUsd": 10497.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-05-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 156562.2,
        "amountUsd": 28993.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-07-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 101563.32,
        "amountUsd": 16585.8,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 19,
    "code": "Contêiner #19",
    "title": "Solo 8L (Ago/27)",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.85,
    "totalCostBrl": 239810.15,
    "totalCostUsd": 40297.06,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-8L",
        "name": "Fritadeira Forno 8L",
        "qty": 1240,
        "cbm": 64.85
      }
    ],
    "payments": [
      {
        "weekId": "2027-04-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40838.9,
        "amountUsd": 7562.76,
        "status": "scheduled"
      },
      {
        "weekId": "2027-06-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 119590.78,
        "amountUsd": 22146.44,
        "status": "scheduled"
      },
      {
        "weekId": "2027-08-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 79380.47,
        "amountUsd": 12477.86,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 20,
    "code": "Contêiner #20",
    "title": "Solo 4.5A (Set/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 62.49,
    "totalCostBrl": 238236.67,
    "totalCostUsd": 40005.68,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-4.5A",
        "name": "Fritadeira Analógica 4.5L",
        "qty": 1880,
        "cbm": 62.49
      }
    ],
    "payments": [
      {
        "weekId": "2027-05-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40506.48,
        "amountUsd": 7501.2,
        "status": "scheduled"
      },
      {
        "weekId": "2027-07-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 118815.12,
        "amountUsd": 22002.8,
        "status": "scheduled"
      },
      {
        "weekId": "2027-09-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 78915.07,
        "amountUsd": 12391.68,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 21,
    "code": "Contêiner #21",
    "title": "Solo 12L (Set/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.45,
    "totalCostBrl": 308326.49,
    "totalCostUsd": 52985.28,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-12L",
        "name": "Fritadeira Forno 12L",
        "qty": 1128,
        "cbm": 68.45
      }
    ],
    "payments": [
      {
        "weekId": "2027-05-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 55314.19,
        "amountUsd": 10243.37,
        "status": "scheduled"
      },
      {
        "weekId": "2027-07-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 153366.44,
        "amountUsd": 28401.19,
        "status": "scheduled"
      },
      {
        "weekId": "2027-09-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 99645.86,
        "amountUsd": 16230.72,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 22,
    "code": "Contêiner #22",
    "title": "Solo 8L (Out/27)",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.85,
    "totalCostBrl": 239810.15,
    "totalCostUsd": 40297.06,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-8L",
        "name": "Fritadeira Forno 8L",
        "qty": 1240,
        "cbm": 64.85
      }
    ],
    "payments": [
      {
        "weekId": "2027-06-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40838.9,
        "amountUsd": 7562.76,
        "status": "scheduled"
      },
      {
        "weekId": "2027-08-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 119590.78,
        "amountUsd": 22146.44,
        "status": "scheduled"
      },
      {
        "weekId": "2027-10-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 79380.47,
        "amountUsd": 12477.86,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 23,
    "code": "Contêiner #23",
    "title": "Misto 2L + 2.5L (Nov/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.49,
    "totalCostBrl": 321557.16,
    "totalCostUsd": 55435.4,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-2L",
        "name": "Fritadeira Sem Óleo 2L",
        "qty": 1700,
        "cbm": 28.24
      },
      {
        "sku": "AF-2.5L",
        "name": "Fritadeira Sem Óleo 2.5L",
        "qty": 1700,
        "cbm": 36.26
      }
    ],
    "payments": [
      {
        "weekId": "2027-07-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 58109.4,
        "amountUsd": 10761.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-09-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 159888.6,
        "amountUsd": 29609.0,
        "status": "scheduled"
      },
      {
        "weekId": "2027-11-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 103559.16,
        "amountUsd": 16955.4,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 24,
    "code": "Contêiner #24",
    "title": "Misto 4.5A + 4.5D (Nov/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 62.49,
    "totalCostBrl": 253805.78,
    "totalCostUsd": 42888.85,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-4.5A",
        "name": "Fritadeira Analógica 4.5L",
        "qty": 940,
        "cbm": 31.25
      },
      {
        "sku": "AF-4.5D",
        "name": "Fritadeira Digital 4.5L",
        "qty": 940,
        "cbm": 31.25
      }
    ],
    "payments": [
      {
        "weekId": "2027-07-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 43795.73,
        "amountUsd": 8110.32,
        "status": "scheduled"
      },
      {
        "weekId": "2027-09-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 126490.03,
        "amountUsd": 23424.08,
        "status": "scheduled"
      },
      {
        "weekId": "2027-11-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 83520.02,
        "amountUsd": 13244.45,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 25,
    "code": "Contêiner #25",
    "title": "Solo 8L (Dez/27)",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 64.85,
    "totalCostBrl": 239810.15,
    "totalCostUsd": 40297.06,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-8L",
        "name": "Fritadeira Forno 8L",
        "qty": 1240,
        "cbm": 64.85
      }
    ],
    "payments": [
      {
        "weekId": "2027-08-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 40838.9,
        "amountUsd": 7562.76,
        "status": "scheduled"
      },
      {
        "weekId": "2027-10-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 119590.78,
        "amountUsd": 22146.44,
        "status": "scheduled"
      },
      {
        "weekId": "2027-12-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 79380.47,
        "amountUsd": 12477.86,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 26,
    "code": "Contêiner #26",
    "title": "Solo 12L (Dez/27)",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.45,
    "totalCostBrl": 308326.49,
    "totalCostUsd": 52985.28,
    "etdDate": "2027-01-15",
    "etaDate": "2027-03-01",
    "skus": [
      {
        "sku": "AF-12L",
        "name": "Fritadeira Forno 12L",
        "qty": 1128,
        "cbm": 68.45
      }
    ],
    "payments": [
      {
        "weekId": "2027-08-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 55314.19,
        "amountUsd": 10243.37,
        "status": "scheduled"
      },
      {
        "weekId": "2027-10-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 153366.44,
        "amountUsd": 28401.19,
        "status": "scheduled"
      },
      {
        "weekId": "2027-12-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 99645.86,
        "amountUsd": 16230.72,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 27,
    "code": "Contêiner #27",
    "title": "Cesto duplo + Cesto de vidro",
    "supplier": "Zhongshan Hom-Aide Co.",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.0,
    "totalCostBrl": 359526.61,
    "totalCostUsd": 65368.47,
    "etdDate": "2026-12-20",
    "etaDate": "2027-02-22",
    "skus": [
      {
        "sku": "ACC-CESTO-DUP",
        "name": "Cesto Duplo Antiaderente",
        "qty": 1500,
        "cbm": 34.0
      },
      {
        "sku": "ACC-CESTO-VID",
        "name": "Cesto de Vidro Borossilicato",
        "qty": 1500,
        "cbm": 34.0
      }
    ],
    "payments": [
      {
        "weekId": "2026-10-W3",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 64200.6,
        "amountUsd": 11672.84,
        "status": "scheduled"
      },
      {
        "weekId": "2026-12-W3",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 149801.4,
        "amountUsd": 27236.62,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W4",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 145524.61,
        "amountUsd": 26459.02,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 28,
    "code": "Contêiner #28",
    "title": "Panela de Arroz 1.5L",
    "supplier": "Foshan Shunde Electric",
    "departurePort": "Shenzhen",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.0,
    "totalCostBrl": 248122.89,
    "totalCostUsd": 45113.25,
    "etdDate": "2027-02-01",
    "etaDate": "2027-03-22",
    "skus": [
      {
        "sku": "PA-1.5L-127",
        "name": "Panela de Arroz Elétrica 1.5L 127V",
        "qty": 800,
        "cbm": 34.0
      },
      {
        "sku": "PA-1.5L-220",
        "name": "Panela de Arroz Elétrica 1.5L 220V",
        "qty": 800,
        "cbm": 34.0
      }
    ],
    "payments": [
      {
        "weekId": "2026-12-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 39890.88,
        "amountUsd": 7252.89,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 93078.72,
        "amountUsd": 16923.4,
        "status": "scheduled"
      },
      {
        "weekId": "2027-03-W4",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 115153.29,
        "amountUsd": 20936.96,
        "status": "scheduled"
      }
    ]
  },
  {
    "id": 29,
    "code": "Contêiner #29",
    "title": "Air Fryer 16L Oven",
    "supplier": "Guangdong Midea Kitchen",
    "departurePort": "Ningbo",
    "arrivalPort": "Itajaí (LisaLog)",
    "totalCbm": 68.0,
    "totalCostBrl": 268899.79,
    "totalCostUsd": 48890.87,
    "etdDate": "2027-02-01",
    "etaDate": "2027-04-05",
    "skus": [
      {
        "sku": "AF-16L-OVEN-127",
        "name": "Fritadeira Forno Master 16L 127V",
        "qty": 400,
        "cbm": 34.0
      },
      {
        "sku": "AF-16L-OVEN-220",
        "name": "Fritadeira Forno Master 16L 220V",
        "qty": 400,
        "cbm": 34.0
      }
    ],
    "payments": [
      {
        "weekId": "2026-12-W1",
        "type": "signal_30",
        "label": "30% Sinal",
        "amountBrl": 45416.7,
        "amountUsd": 8257.58,
        "status": "scheduled"
      },
      {
        "weekId": "2027-02-W1",
        "type": "shipping_70",
        "label": "70% Embarque",
        "amountBrl": 105972.3,
        "amountUsd": 19267.69,
        "status": "scheduled"
      },
      {
        "weekId": "2027-04-W1",
        "type": "nationalization",
        "label": "Desembaraço",
        "amountBrl": 117510.79,
        "amountUsd": 21365.6,
        "status": "scheduled"
      }
    ]
  }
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
    containerDisbursements: 245641.44,
    freeCashFlow: -173107.33,
    cumulativeCash: 332745.00,
  },
  {
    monthKey: "2027-01",
    monthName: "Janeiro / 2027",
    grossRevenue: 520000.00,
    marketplaceCommission: 109200.00,
    freightCost: 32000.00,
    netRevenue: 378800.00,
    cmv: 210000.00,
    grossMargin: 168800.00,
    grossMarginPct: 44.56,
    taxes: 15600.00,
    fixedCosts: 38000.00,
    adsSpend: 25000.00,
    lisaLogistics: 8500.00,
    ebitda: 81700.00,
    ebitdaPct: 21.57,
    containerDisbursements: 494377.80,
    freeCashFlow: -412677.80,
    cumulativeCash: 415300.00,
  },
];
