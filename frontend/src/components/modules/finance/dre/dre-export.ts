import { DREOperationalMonthRecord } from "@/types/dre";

export function exportDREToCSV(
  data: DREOperationalMonthRecord[],
  year: number,
  viewMode: string
) {
  const formatNumber = (num: number) =>
    num.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const headers = [
    "Conta Gerencial",
    ...data.map((m) => m.monthName),
    "Total Consolidado",
  ];

  const totalGrossRevenue = data.reduce((acc, m) => acc + m.grossRevenue, 0);
  const totalCommissions = data.reduce((acc, m) => acc + m.marketplaceCommission, 0);
  const totalFreights = data.reduce((acc, m) => acc + m.freightCost, 0);
  const totalNetRevenue = data.reduce((acc, m) => acc + m.netRevenue, 0);
  const totalCMV = data.reduce((acc, m) => acc + m.cmv, 0);
  const totalGrossMargin = data.reduce((acc, m) => acc + m.grossMargin, 0);
  const totalTaxes = data.reduce((acc, m) => acc + m.taxes, 0);
  const totalFixedCosts = data.reduce((acc, m) => acc + m.fixedCosts, 0);
  const totalAdsSpend = data.reduce((acc, m) => acc + m.adsSpend, 0);
  const totalLisaLogistics = data.reduce((acc, m) => acc + m.lisaLogistics, 0);
  const totalNetProfit = data.reduce((acc, m) => acc + m.netProfit, 0);

  const totalW1 = data.reduce((acc, m) => acc + m.withdrawalsWeeks[0], 0);
  const totalW2 = data.reduce((acc, m) => acc + m.withdrawalsWeeks[1], 0);
  const totalW3 = data.reduce((acc, m) => acc + m.withdrawalsWeeks[2], 0);
  const totalW4 = data.reduce((acc, m) => acc + m.withdrawalsWeeks[3], 0);
  const totalAllWithdrawals = data.reduce((acc, m) => acc + m.totalWithdrawals, 0);

  const totalE1 = data.reduce((acc, m) => acc + m.expensesWeeks[0], 0);
  const totalE2 = data.reduce((acc, m) => acc + m.expensesWeeks[1], 0);
  const totalE3 = data.reduce((acc, m) => acc + m.expensesWeeks[2], 0);
  const totalE4 = data.reduce((acc, m) => acc + m.expensesWeeks[3], 0);
  const totalAllExpenses = data.reduce((acc, m) => acc + m.totalExpenses, 0);

  const totalOperatingCash = data.reduce((acc, m) => acc + m.netOperatingCash, 0);

  const rows: string[][] = [];

  // Metadata
  rows.push([`DRE GERENCIAL E OPERACIONAL - PARETO 2.0 (ANO ${year})`]);
  rows.push([`Modo de Dados: ${viewMode.toUpperCase()}`, `Data de Emissão: ${new Date().toLocaleDateString("pt-BR")}`]);
  rows.push([]);
  rows.push(headers);

  // 1. DRE GERENCIAL
  rows.push(["1. DRE GERENCIAL (MÊS A MÊS)"]);
  rows.push([
    "(+) Faturamento Bruto",
    ...data.map((m) => formatNumber(m.grossRevenue)),
    formatNumber(totalGrossRevenue),
  ]);
  rows.push([
    "  (-) Comissões Marketplaces",
    ...data.map((m) => `-${formatNumber(m.marketplaceCommission)}`),
    `-${formatNumber(totalCommissions)}`,
  ]);
  rows.push([
    "  (-) Fretes Operacionais",
    ...data.map((m) => `-${formatNumber(m.freightCost)}`),
    `-${formatNumber(totalFreights)}`,
  ]);
  rows.push([
    "(=) Faturamento Líquido",
    ...data.map((m) => formatNumber(m.netRevenue)),
    formatNumber(totalNetRevenue),
  ]);
  rows.push([
    "(-) CMV (Custo de Mercadoria Vendida)",
    ...data.map((m) => `-${formatNumber(m.cmv)}`),
    `-${formatNumber(totalCMV)}`,
  ]);
  rows.push([
    "(=) Margem Bruta de Contribuição",
    ...data.map((m) => formatNumber(m.grossMargin)),
    formatNumber(totalGrossMargin),
  ]);
  rows.push([
    "  (-) Impostos Fiscais",
    ...data.map((m) => `-${formatNumber(m.taxes)}`),
    `-${formatNumber(totalTaxes)}`,
  ]);
  rows.push([
    "  (-) Custos Fixos",
    ...data.map((m) => `-${formatNumber(m.fixedCosts)}`),
    `-${formatNumber(totalFixedCosts)}`,
  ]);
  rows.push([
    "  (-) Marketing & Ads",
    ...data.map((m) => `-${formatNumber(m.adsSpend)}`),
    `-${formatNumber(totalAdsSpend)}`,
  ]);
  rows.push([
    "  (-) Operador LisaLog",
    ...data.map((m) => `-${formatNumber(m.lisaLogistics)}`),
    `-${formatNumber(totalLisaLogistics)}`,
  ]);
  rows.push([
    "(=) Lucro Líquido / EBITDA Operacional",
    ...data.map((m) => formatNumber(m.netProfit)),
    formatNumber(totalNetProfit),
  ]);

  rows.push([]);
  // 2. MOTOR SEMANAL DE SAQUES
  rows.push(["2. MOTOR SEMANAL DE SAQUES BANCÁRIOS (FIFO ROLLING D+7 / D+14)"]);
  rows.push([
    "  ↳ Saque Semana 1 (D+7)",
    ...data.map((m) => formatNumber(m.withdrawalsWeeks[0])),
    formatNumber(totalW1),
  ]);
  rows.push([
    "  ↳ Saque Semana 2 (D+14)",
    ...data.map((m) => formatNumber(m.withdrawalsWeeks[1])),
    formatNumber(totalW2),
  ]);
  rows.push([
    "  ↳ Saque Semana 3 (D+21)",
    ...data.map((m) => formatNumber(m.withdrawalsWeeks[2])),
    formatNumber(totalW3),
  ]);
  rows.push([
    "  ↳ Saque Semana 4 (D+28)",
    ...data.map((m) => formatNumber(m.withdrawalsWeeks[3])),
    formatNumber(totalW4),
  ]);
  rows.push([
    "(=) TOTAL DE SAQUES RECEBIDOS",
    ...data.map((m) => formatNumber(m.totalWithdrawals)),
    formatNumber(totalAllWithdrawals),
  ]);

  rows.push([]);
  // 3. CRONOGRAMA SEMANAL DE DESPESAS
  rows.push(["3. CRONOGRAMA SEMANAL DE DESPESAS PAGAS"]);
  rows.push([
    "  ↳ Despesas Semana 1 (Taxas)",
    ...data.map((m) => `-${formatNumber(m.expensesWeeks[0])}`),
    `-${formatNumber(totalE1)}`,
  ]);
  rows.push([
    "  ↳ Despesas Semana 2 (Boletos/Impostos)",
    ...data.map((m) => `-${formatNumber(m.expensesWeeks[1])}`),
    `-${formatNumber(totalE2)}`,
  ]);
  rows.push([
    "  ↳ Despesas Semana 3 (Folha/Salários)",
    ...data.map((m) => `-${formatNumber(m.expensesWeeks[2])}`),
    `-${formatNumber(totalE3)}`,
  ]);
  rows.push([
    "  ↳ Despesas Semana 4 (Ajustes/Fornecedores)",
    ...data.map((m) => `-${formatNumber(m.expensesWeeks[3])}`),
    `-${formatNumber(totalE4)}`,
  ]);
  rows.push([
    "(=) TOTAL DE DESPESAS PAGAS",
    ...data.map((m) => `-${formatNumber(m.totalExpenses)}`),
    `-${formatNumber(totalAllExpenses)}`,
  ]);

  rows.push([]);
  // 4. GERAÇÃO OPERACIONAL LÍQUIDA
  rows.push([
    "(=) GERAÇÃO OPERACIONAL LÍQUIDA (GIRO LIVRE)",
    ...data.map((m) => formatNumber(m.netOperatingCash)),
    formatNumber(totalOperatingCash),
  ]);

  const csvContent = rows
    .map((row) =>
      row
        .map((cell) => {
          const escaped = String(cell ?? "").replace(/"/g, '""');
          return `"${escaped}"`;
        })
        .join(";")
    )
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `DRE_Pareto_${year}_${viewMode}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
