import React, { useState } from "react";
import { 
  DollarSign, TrendingUp, TrendingDown, Calendar, 
  ArrowUpRight, ArrowDownRight, Zap, RefreshCw, 
  PieChart, Layers, Wallet, Building2, Ship, CreditCard, 
  ShieldCheck, AlertCircle, Info, Calculator
} from "lucide-react";
import { 
  SANDBOX_WEEKS, 
  SANDBOX_CONTAINERS 
} from "@/data/cashflow-sandbox-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function TreasuryCashFlowPlanner() {
  const [advanceAmount, setAdvanceAmount] = useState<number>(0); // Simulação de antecipação de recebíveis
  const [advanceFeePct, setAdvanceFeePct] = useState<number>(1.8); // Taxa de 1.8%
  const [selectedDestino, setSelectedDestino] = useState<string | null>(null);

  // Formatter
  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { 
      style: "currency", 
      currency: "BRL", 
      maximumFractionDigits: 0 
    }).format(val);
  };

  // Agregações de Fluxo de Caixa Puro (Método Direto)
  const totalInflows = SANDBOX_WEEKS.reduce((acc, w) => acc + w.marketplaceWithdrawals + w.specialInflows, 0) + advanceAmount;
  const totalOperatingOutflows = SANDBOX_WEEKS.reduce((acc, w) => acc + w.operatingExpenses, 0);
  const totalContainerOutflows = SANDBOX_CONTAINERS.flatMap(c => c.payments).reduce((acc, p) => acc + p.amountBrl, 0);
  const totalOutflows = totalOperatingOutflows + totalContainerOutflows;
  const netCashGeneration = totalInflows - totalOutflows - (advanceAmount * (advanceFeePct / 100));
  const finalProjectedBalance = SANDBOX_WEEKS[0].initialBalance + netCashGeneration;

  // Decomposição das Saídas de Caixa
  const factoryFobOutflows = SANDBOX_CONTAINERS.flatMap(c => c.payments)
    .filter(p => p.type === "signal_30" || p.type === "shipping_70")
    .reduce((sum, p) => sum + p.amountBrl, 0);

  const nationalizationOutflows = SANDBOX_CONTAINERS.flatMap(c => c.payments)
    .filter(p => p.type === "nationalization")
    .reduce((sum, p) => sum + p.amountBrl, 0);

  const fixedCostsOutflows = totalOperatingOutflows * 0.65;
  const variableCostsOutflows = totalOperatingOutflows * 0.35;

  const costBreakdown = [
    { label: "Fábricas na China (FOB 30% + 70%)", amount: factoryFobOutflows, pct: Math.round((factoryFobOutflows / totalOutflows) * 100), color: "bg-indigo-500", icon: Ship },
    { label: "Desembaraço & Impostos Importação (LisaLog)", amount: nationalizationOutflows, pct: Math.round((nationalizationOutflows / totalOutflows) * 100), color: "bg-purple-500", icon: Building2 },
    { label: "Custos Fixos & Equipe (Ambar, Folha, Motoboy)", amount: fixedCostsOutflows, pct: Math.round((fixedCostsOutflows / totalOutflows) * 100), color: "bg-amber-500", icon: Wallet },
    { label: "Custos Variáveis & Taxas Operacionais", amount: variableCostsOutflows, pct: Math.round((variableCostsOutflows / totalOutflows) * 100), color: "bg-rose-500", icon: CreditCard },
  ];

  // Tabela Mês a Mês de Fluxo de Caixa Direto (Método Direto da Tesouraria 100% Dinâmica dos 22 Contêineres)
  const monthlyDirectFlow = React.useMemo(() => {
    const monthsMap: Record<string, {
      month: string;
      initial: number;
      inflows: number;
      factory: number;
      importTaxes: number;
      operating: number;
      netChange: number;
      final: number;
    }> = {};

    let currentBalance = SANDBOX_WEEKS[0].initialBalance;

    SANDBOX_WEEKS.forEach((w) => {
      const monthKey = w.monthKey;
      if (!monthsMap[monthKey]) {
        monthsMap[monthKey] = {
          month: `${w.monthName} / 2026`,
          initial: currentBalance,
          inflows: 0,
          factory: 0,
          importTaxes: 0,
          operating: 0,
          netChange: 0,
          final: 0,
        };
      }

      const m = monthsMap[monthKey];
      const weekInflows = w.marketplaceWithdrawals + w.specialInflows;
      m.inflows += weekInflows;
      m.operating += w.operatingExpenses;

      const weekPayments = SANDBOX_CONTAINERS.flatMap(c => c.payments).filter(p => p.weekId === w.id);
      const weekFactory = weekPayments.filter(p => p.type === "signal_30" || p.type === "shipping_70").reduce((s, p) => s + p.amountBrl, 0);
      const weekImportTaxes = weekPayments.filter(p => p.type === "nationalization").reduce((s, p) => s + p.amountBrl, 0);

      m.factory += weekFactory;
      m.importTaxes += weekImportTaxes;

      const weekNet = weekInflows - w.operatingExpenses - weekFactory - weekImportTaxes;
      currentBalance += weekNet;
      m.final = currentBalance;
      m.netChange = m.final - m.initial;
    });

    return Object.values(monthsMap);
  }, []);

  return (
    <div className="space-y-4">
      {/* 1. KPI STRIP DE FLUXO DE CAIXA DIRETO (TESOURARIA) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Entradas de Caixa</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
            {formatBrl(totalInflows)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">100% Repasses de Vendas + Aportes</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Saídas de Caixa</span>
            <div className="w-6 h-6 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <ArrowDownRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-rose-600 dark:text-rose-400">
            {formatBrl(totalOutflows)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Contêineres ({formatBrl(totalContainerOutflows)}) + Despesas</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Geração Líquida de Caixa</span>
            <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-indigo-600 dark:text-indigo-400">
            +{formatBrl(netCashGeneration)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Sobra após pagar todos os contêineres</p>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Saldo Final Acumulado</span>
            <div className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold font-mono tracking-tight text-foreground">
            {formatBrl(finalProjectedBalance)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">Posição bancária ao final do período</p>
        </div>
      </div>

      {/* 2. DECOMPOSIÇÃO VISUAL DO DESTINO DE CADA R$ QUE SAI DO CAIXA */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PieChart className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Destino do Dinheiro: Onde o Caixa está sendo Queimado / Aplicado
            </h3>
          </div>
          <Badge variant="outline" className="text-xs font-mono text-muted-foreground">
            Total Saídas: {formatBrl(totalOutflows)}
          </Badge>
        </div>

        {/* Stacked Progress Bar */}
        <div className="h-3 w-full rounded-full bg-muted overflow-hidden flex shadow-inner">
          {costBreakdown.map((item, idx) => (
            <div
              key={idx}
              className={`${item.color} transition-all hover:opacity-90 cursor-pointer`}
              style={{ width: `${item.pct}%` }}
              title={`${item.label}: ${formatBrl(item.amount)} (${item.pct}%)`}
            />
          ))}
        </div>

        {/* Cards de Categorias de Saída */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
          {costBreakdown.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div key={idx} className="p-2.5 rounded-lg border border-border/70 bg-background/60 space-y-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                    <span className={`w-2 h-2 rounded-full ${item.color}`} />
                    <span className="truncate max-w-[150px]">{item.label.split("(")[0]}</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-foreground">{item.pct}%</span>
                </div>
                <div className="text-xs font-mono font-semibold text-muted-foreground">
                  {formatBrl(item.amount)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. SIMULADOR PRÁTICO DE ANTECIPAÇÃO DE RECEBÍVEIS / GIRO (TESOURARIA) */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Simulador de Antecipação de Recebíveis (Mercado Pago / Shopee)
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Simule a antecipação de repasses de vendas para irrigar o caixa nas semanas de pagamento de contêineres.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-muted p-1 rounded-lg">
            <button
              onClick={() => setAdvanceAmount(0)}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                advanceAmount === 0 ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Sem Antecipação (R$ 0)
            </button>
            <button
              onClick={() => setAdvanceAmount(50000)}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                advanceAmount === 50000 ? "bg-indigo-600 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              +R$ 50k Antecipados
            </button>
            <button
              onClick={() => setAdvanceAmount(100000)}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                advanceAmount === 100000 ? "bg-indigo-600 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              +R$ 100k Antecipados
            </button>
          </div>

          {advanceAmount > 0 && (
            <Badge variant="outline" className="bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 text-xs py-1">
              Custo da Taxa (1.8%): {formatBrl(advanceAmount * (advanceFeePct / 100))}
            </Badge>
          )}
        </div>
      </div>

      {/* 4. TABELA DE FLUXO DE CAIXA DIRETO MÊS A MÊS (MÉTODO DIRETO) */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        <div className="p-3 bg-muted/40 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-foreground">
              Demonstrativo de Fluxo de Caixa Direto Mês a Mês (Método Direto de Tesouraria)
            </span>
          </div>
          <Badge variant="outline" className="text-xs font-mono font-semibold bg-muted text-foreground border-border">
            Novoon 2026
          </Badge>
        </div>

        <div className="overflow-x-auto select-none">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-muted/60 border-b border-border text-[11px] font-bold text-muted-foreground">
                <th className="px-3 py-2 border-r border-border min-w-[140px]">Mês / Ano</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[120px] font-mono">(+) Saldo Inicial</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-emerald-600">(+) Saques Vendas</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-indigo-600">(-) Fábrica (FOB)</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-purple-600">(-) Desembaraço/Lisa</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-rose-600">(-) Despesas Fix/Var</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[130px] font-mono text-foreground">(=) Variação Líquida</th>
                <th className="px-3 py-2 text-right border-r border-border min-w-[140px] font-mono font-bold">(=) SALDO FINAL</th>
                <th className="px-3 py-2 text-center min-w-[110px]">Situação</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60 font-mono">
              {monthlyDirectFlow.map((m, idx) => {
                const isNegative = m.final < 0;
                const isLow = !isNegative && m.final < 120000;

                return (
                  <tr key={idx} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-2.5 font-sans font-bold text-foreground border-r border-border">
                      {m.month}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-muted-foreground">
                      {formatBrl(m.initial)}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-emerald-600 dark:text-emerald-400 font-semibold">
                      +{formatBrl(m.inflows)}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-indigo-600 dark:text-indigo-400">
                      {m.factory > 0 ? `-${formatBrl(m.factory)}` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-purple-600 dark:text-purple-400">
                      {m.importTaxes > 0 ? `-${formatBrl(m.importTaxes)}` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right border-r border-border text-rose-600 dark:text-rose-400">
                      -{formatBrl(m.operating)}
                    </td>
                    <td className={`px-3 py-2.5 text-right border-r border-border font-bold ${
                      m.netChange < 0 ? "text-rose-600" : "text-emerald-600"
                    }`}>
                      {m.netChange < 0 ? `-${formatBrl(Math.abs(m.netChange))}` : `+${formatBrl(m.netChange)}`}
                    </td>
                    <td className={`px-3 py-2.5 text-right border-r border-border font-bold text-xs ${
                      isNegative
                        ? "bg-rose-500/20 text-rose-700 dark:text-rose-400 font-extrabold"
                        : isLow
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    }`}>
                      {formatBrl(m.final)}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-sans font-semibold ${
                        isNegative
                          ? "bg-rose-500/20 text-rose-700 border-rose-500/30"
                          : isLow
                          ? "bg-amber-500/20 text-amber-700 border-amber-500/30"
                          : "bg-emerald-500/20 text-emerald-700 border-emerald-500/30"
                      }`}>
                        {isNegative ? "🔴 DÉFICIT" : isLow ? "🟠 APERTO" : "🟢 SEGURO"}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
