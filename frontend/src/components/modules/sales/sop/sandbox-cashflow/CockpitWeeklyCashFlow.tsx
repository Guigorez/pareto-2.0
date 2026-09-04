import React, { useState, useRef, useMemo } from "react";
import { 
  DollarSign, TrendingUp, AlertTriangle, CheckCircle2, 
  Ship, Calendar, ArrowUpRight, ArrowDownRight, Layers,
  ChevronDown, ChevronUp, Info, Zap, Sparkles, Filter,
  ArrowLeft, ArrowRight, RotateCcw, Check, Clock
} from "lucide-react";
import { 
  SANDBOX_WEEKS, 
  SANDBOX_CONTAINERS, 
  SandboxWeek, 
  SandboxContainer,
  SandboxContainerPayment 
} from "@/data/cashflow-sandbox-data";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function CockpitWeeklyCashFlow() {
  const [containers, setContainers] = useState<SandboxContainer[]>(SANDBOX_CONTAINERS);
  const [containerFilter, setContainerFilter] = useState<"all" | "active_only">("all");
  const [expandedContainers, setExpandedContainers] = useState(true);
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);

  // Ref do container com scroll horizontal
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const weekColumnRefs = useRef<Record<string, HTMLTableCellElement | null>>({});

  // Formatter
  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { 
      style: "currency", 
      currency: "BRL", 
      maximumFractionDigits: 0 
    }).format(val);
  };

  // Recálculo dinâmico em cascata de todas as 24 semanas quando contêineres são movidos/simulados
  const dynamicWeeks = useMemo(() => {
    type DynamicWeek = SandboxWeek & {
      containerOutflows: number;
      isRealized: boolean;
      isLowBuffer: boolean;
    };

    return SANDBOX_WEEKS.reduce<DynamicWeek[]>((weeks, baseWeek, idx) => {
      // Total de saídas de contêineres nesta semana específica
      const containerOutflows = containers.flatMap(c => c.payments)
        .filter(p => p.weekId === baseWeek.id)
        .reduce((sum, p) => sum + p.amountBrl, 0);

      const previousWeek = weeks[idx - 1];
      const initial = idx === 0 ? baseWeek.initialBalance : previousWeek.finalBalance;
      const operationalCash = baseWeek.marketplaceWithdrawals - baseWeek.operatingExpenses;
      const final = initial + operationalCash + baseWeek.specialInflows - containerOutflows;

      // Status: Junho é Realizado, Julho em diante é Previsão
      const isRealized = baseWeek.monthKey === "2026-06";

      return [...weeks, {
        ...baseWeek,
        initialBalance: initial,
        operationalCashGeneration: operationalCash,
        containerOutflows,
        finalBalance: final,
        isRealized,
        isAlertRupture: final < 0,
        isLowBuffer: final >= 0 && final < 150000,
      }];
    }, []);
  }, [containers]);

  // Ação What-If: Mover pagamento de um contêiner para a semana anterior ou seguinte
  const handleMovePayment = (containerId: number, paymentType: string, currentWeekId: string, direction: "prev" | "next") => {
    const weekIndex = SANDBOX_WEEKS.findIndex(w => w.id === currentWeekId);
    if (weekIndex === -1) return;

    const targetWeekIndex = direction === "next" ? weekIndex + 1 : weekIndex - 1;
    if (targetWeekIndex < 0 || targetWeekIndex >= SANDBOX_WEEKS.length) return;

    const targetWeekId = SANDBOX_WEEKS[targetWeekIndex].id;

    setContainers(prevContainers => 
      prevContainers.map(c => {
        if (c.id !== containerId) return c;
        return {
          ...c,
          payments: c.payments.map(p => {
            if (p.type === paymentType && p.weekId === currentWeekId) {
              return { ...p, weekId: targetWeekId, status: "simulated" };
            }
            return p;
          })
        };
      })
    );

    // Foca na semana de destino
    handleSelectWeek(targetWeekId);
  };

  // Resetar simulação para o cronograma oficial
  const handleResetSchedule = () => {
    setContainers(SANDBOX_CONTAINERS);
    setSelectedWeekId(null);
  };

  // KPIs dinâmicos recalculados em tempo real
  const minBalance = Math.min(...dynamicWeeks.map(w => w.finalBalance));
  const minBalanceWeek = dynamicWeeks.find(w => w.finalBalance === minBalance);
  const totalContainersCost = containers.reduce((acc, c) => acc + c.totalCostBrl, 0);
  const totalWithdrawals = dynamicWeeks.reduce((acc, w) => acc + w.marketplaceWithdrawals, 0);
  const totalExpenses = dynamicWeeks.reduce((acc, w) => acc + w.operatingExpenses, 0);
  const negativeWeeks = dynamicWeeks.filter(w => w.finalBalance < 0);

  // Filtragem de contêineres (Todos vs Apenas Ativos)
  const displayedContainers = useMemo(() => {
    if (containerFilter === "all") return containers;
    return containers.filter(c => c.payments.some(p => dynamicWeeks.some(w => w.id === p.weekId)));
  }, [containers, containerFilter, dynamicWeeks]);

  // Scroll suave até a semana clicada no gráfico
  const handleSelectWeek = (weekId: string) => {
    setSelectedWeekId(weekId);
    const targetCell = weekColumnRefs.current[weekId];
    if (targetCell && tableContainerRef.current) {
      targetCell.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. KPI STRIP DE LIQUIDEZ COM MONITORAMENTO DE ROMBO */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className={`border rounded-xl p-3.5 shadow-2xs transition-all ${
          minBalance < 0 
            ? "bg-rose-500/10 border-rose-500/30" 
            : minBalance < 150000 
            ? "bg-amber-500/10 border-amber-500/30" 
            : "bg-card border-border/80"
        }`}>
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Menor Saldo do Ano</span>
            <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${
              minBalance < 0 ? "bg-rose-500/20 text-rose-600" : "bg-amber-500/20 text-amber-600 dark:text-amber-400"
            }`}>
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className={`text-xl font-bold font-mono tracking-tight ${
            minBalance < 0 ? "text-rose-600 dark:text-rose-400 font-extrabold" : "text-foreground"
          }`}>
            {formatBrl(minBalance)}
          </div>
          <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground">
            <span className={`inline-block w-1.5 h-1.5 rounded-full ${minBalance < 0 ? "bg-rose-500 animate-ping" : "bg-amber-500"}`} />
            <span>Ponto crítico: <strong>{minBalanceWeek?.weekLabel}</strong></span>
          </div>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">22 Contêineres (Total 2026)</span>
            <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Ship className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold text-foreground font-mono tracking-tight">
            R$ 6.275.022
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] text-muted-foreground">
            <span>Volume total: <strong>1.496 CBM</strong> (~22 x 40HC)</span>
          </div>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Geração de Saques (24 Sem)</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-bold text-foreground font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
            {formatBrl(totalWithdrawals)}
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] text-muted-foreground">
            <span>(-) Despesas: {formatBrl(totalExpenses)}</span>
          </div>
        </div>

        <div className="border border-border/80 rounded-xl bg-card p-3.5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted-foreground mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Saúde de Caixa Semanal</span>
            <div className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              {negativeWeeks.length > 0 ? <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={`font-semibold px-2 py-0.5 text-xs ${
              negativeWeeks.length > 0
                ? "bg-rose-500/10 text-rose-600 border-rose-500/30"
                : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
            }`}>
              {negativeWeeks.length > 0 ? `🔴 ${negativeWeeks.length} Rombos Previstos` : "🟢 Liquidez Segura"}
            </Badge>
          </div>
          <p className="text-[11px] text-muted-foreground mt-1">
            {negativeWeeks.length > 0 ? "Use a simulação what-if para reescalonar pagamentos." : "Reserva de segurança acima de R$ 100k."}
          </p>
        </div>
      </div>

      {/* 2. MINI GRÁFICO INTERATIVO DE PISTA DE POUSO (RUNWAY SPARKLINE) COM SCROLL SYNC */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">
              Curva de Evolução do Saldo Bancário Semanal (Clique para rolar até a semana)
            </h3>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500" /> Seguro (&gt; R$ 150k)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-amber-500" /> Aperto (R$ 0 a 150k)
            </span>
            <span className="flex items-center gap-1 text-rose-600 font-semibold">
              <span className="w-2.5 h-2.5 rounded bg-rose-500" /> Rombo (&lt; R$ 0)
            </span>
          </div>
        </div>

        {/* Visual Bar Sparkline */}
        <div className="h-20 w-full flex items-end gap-1.5 pt-2 border-b border-border/60">
          {dynamicWeeks.map((w) => {
            const isNegative = w.finalBalance < 0;
            const isLow = !isNegative && w.finalBalance < 150000;
            const heightPct = Math.max(12, Math.min(100, (Math.abs(w.finalBalance) / 450000) * 100));
            const isSelected = selectedWeekId === w.id;

            return (
              <div 
                key={w.id} 
                onClick={() => handleSelectWeek(w.id)}
                className="flex-1 flex flex-col items-center gap-1 group cursor-pointer"
                title={`${w.weekLabel}: ${formatBrl(w.finalBalance)} (Clique para focar na tabela)`}
              >
                <div 
                  className={`w-full rounded-t transition-all duration-200 ${
                    isNegative
                      ? "bg-rose-500 group-hover:bg-rose-400 animate-pulse ring-2 ring-rose-400"
                      : isLow 
                      ? "bg-amber-500 group-hover:bg-amber-400" 
                      : "bg-primary/70 group-hover:bg-primary"
                  } ${isSelected ? "ring-2 ring-foreground scale-y-105 bg-primary" : ""}`}
                  style={{ height: `${heightPct}%` }}
                />
                <span className={`text-[9px] font-mono leading-none ${isSelected ? "font-bold text-primary" : "text-muted-foreground"}`}>
                  {w.displayDate.split("/")[0]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. BARRA DE CONTROLE E FILTROS INTELIGENTES */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-muted/40 border border-border rounded-xl shadow-2xs">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-primary" />
          <span className="text-xs font-bold text-foreground">
            Matriz Semanal de Tesouraria & Contêineres (Comparativo Real x Previsão)
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* FILTRO: TODOS VS APENAS COM PAGAMENTO */}
          <div className="flex items-center gap-1 bg-background p-1 rounded-lg border border-border">
            <button
              onClick={() => setContainerFilter("all")}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                containerFilter === "all" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Todos ({containers.length} Contêineres)
            </button>
            <button
              onClick={() => setContainerFilter("active_only")}
              className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                containerFilter === "active_only" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Apenas Ativos no Período ({displayedContainers.length})
            </button>
          </div>

          <Button 
            variant="outline" 
            size="sm" 
            onClick={() => setExpandedContainers(!expandedContainers)}
            className="h-8 text-xs gap-1.5 border-border cursor-pointer bg-background"
          >
            <Ship className="w-3.5 h-3.5 text-indigo-500" />
            {expandedContainers ? "Ocultar Contêineres" : `Expandir Contêineres (${displayedContainers.length})`}
            {expandedContainers ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleResetSchedule}
            className="h-8 text-xs gap-1 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Resetar para o cronograma oficial da planilha"
          >
            <RotateCcw className="w-3 h-3" /> Resetar
          </Button>
        </div>
      </div>

      {/* 4. TABELA SEMANAL MESTRE COM TODAS AS 5 MELHORIAS INTEGRoverflow-x-auto */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        {/* CONTAINER COM SCROLL HORIZONTAL E VERTICAL */}
        <div 
          ref={tableContainerRef}
          className="overflow-x-auto max-h-[600px] overflow-y-auto select-none relative"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-30 shadow-xs">
              {/* Header Meses com Tag Realizado vs Previsão */}
              <tr className="bg-muted/95 border-b border-border/80 text-[11px] font-bold text-muted-foreground backdrop-blur-md">
                <th className="sticky left-0 z-40 bg-muted/95 px-3 py-2 border-r border-border min-w-[260px] backdrop-blur-md">
                  Linha / Contêiner
                </th>
                {dynamicWeeks.map((w, idx) => {
                  const isFirstOfMonth = idx === 0 || dynamicWeeks[idx - 1].monthKey !== w.monthKey;
                  const isSelected = selectedWeekId === w.id;
                  const isCriticalWeek = w.isLowBuffer || w.isAlertRupture;

                  return (
                    <th 
                      key={w.id} 
                      ref={(el) => { weekColumnRefs.current[w.id] = el; }}
                      className={`px-3 py-2 text-center min-w-[125px] font-mono border-r border-border/60 transition-colors ${
                        isSelected 
                          ? "bg-primary/20 text-primary border-primary/40 font-extrabold" 
                          : isCriticalWeek
                          ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : isFirstOfMonth 
                          ? "bg-muted/90 font-bold text-foreground" 
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 mb-0.5">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-sans">
                          {w.monthName}
                        </span>
                        {isFirstOfMonth && (
                          <Badge variant="outline" className={`text-[8px] px-1 py-0 font-sans ${
                            w.isRealized ? "bg-zinc-500/10 text-zinc-600 border-zinc-500/20" : "bg-primary/10 text-primary border-primary/20"
                          }`}>
                            {w.isRealized ? "Realizado" : "Previsão"}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-foreground">
                        {w.weekLabel.split("(")[0]} <span className="text-[10px] text-muted-foreground font-normal">({w.displayDate})</span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-border/60 font-mono">
              {/* (+) SALDO INICIAL */}
              <tr className="bg-background hover:bg-muted/20 transition-colors">
                <td className="sticky left-0 z-20 bg-background px-3 py-2 font-sans font-semibold text-foreground border-r border-border">
                  (+) Saldo Inicial de Caixa
                </td>
                {dynamicWeeks.map((w) => (
                  <td 
                    key={w.id} 
                    className={`px-3 py-2 text-right border-r border-border/60 text-muted-foreground font-medium ${
                      selectedWeekId === w.id ? "bg-primary/5 font-bold text-foreground" : ""
                    }`}
                  >
                    {formatBrl(w.initialBalance)}
                  </td>
                ))}
              </tr>

              {/* (+) SAQUES MARKETPLACE */}
              <tr className="bg-emerald-500/5 hover:bg-emerald-500/10 transition-colors">
                <td className="sticky left-0 z-20 bg-card px-3 py-2 font-sans font-medium text-emerald-700 dark:text-emerald-400 border-r border-border flex items-center gap-1.5">
                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  (+) Saques Marketplaces (ML / Shopee)
                </td>
                {dynamicWeeks.map((w) => (
                  <td 
                    key={w.id} 
                    className={`px-3 py-2 text-right border-r border-border/60 text-emerald-600 dark:text-emerald-400 font-semibold ${
                      selectedWeekId === w.id ? "bg-emerald-500/15" : ""
                    }`}
                  >
                    +{formatBrl(w.marketplaceWithdrawals)}
                  </td>
                ))}
              </tr>

              {/* (-) DESPESAS OPERACIONAIS */}
              <tr className="bg-rose-500/5 hover:bg-rose-500/10 transition-colors">
                <td className="sticky left-0 z-20 bg-card px-3 py-2 font-sans font-medium text-rose-700 dark:text-rose-400 border-r border-border flex items-center gap-1.5">
                  <ArrowDownRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  (-) Despesas Operacionais (Fixos + Var)
                </td>
                {dynamicWeeks.map((w) => (
                  <td 
                    key={w.id} 
                    className={`px-3 py-2 text-right border-r border-border/60 text-rose-600 dark:text-rose-400 ${
                      selectedWeekId === w.id ? "bg-rose-500/15" : ""
                    }`}
                  >
                    -{formatBrl(w.operatingExpenses)}
                  </td>
                ))}
              </tr>

              {/* (=) GERAÇÃO OPERACIONAL LÍQUIDA */}
              <tr className="bg-muted/40 font-bold border-y border-border">
                <td className="sticky left-0 z-20 bg-muted/90 px-3 py-2 font-sans text-foreground border-r border-border">
                  (=) Geração Operacional Líquida
                </td>
                {dynamicWeeks.map((w) => (
                  <td 
                    key={w.id} 
                    className={`px-3 py-2 text-right border-r border-border/60 text-foreground ${
                      selectedWeekId === w.id ? "bg-primary/10 font-extrabold" : ""
                    }`}
                  >
                    +{formatBrl(w.operationalCashGeneration)}
                  </td>
                ))}
              </tr>

              {/* (+) APORTES / ENTRADAS ESPECIAIS */}
              <tr className="bg-background hover:bg-muted/20 transition-colors">
                <td className="sticky left-0 z-20 bg-background px-3 py-2 font-sans text-muted-foreground border-r border-border">
                  (+) Aportes / Empréstimos
                </td>
                {dynamicWeeks.map((w) => (
                  <td 
                    key={w.id} 
                    className={`px-3 py-2 text-right border-r border-border/60 text-muted-foreground ${
                      selectedWeekId === w.id ? "bg-primary/5" : ""
                    }`}
                  >
                    {w.specialInflows > 0 ? `+${formatBrl(w.specialInflows)}` : ""}
                  </td>
                ))}
              </tr>

              {/* SEÇÃO EXPANSÍVEL: OS 22 CONTÊINERES COM SIMULAÇÃO WHAT-IF */}
              {expandedContainers && (
                <>
                  <tr className="bg-indigo-500/10 border-y border-indigo-500/20">
                    <td colSpan={dynamicWeeks.length + 1} className="px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 font-sans flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Ship className="w-3.5 h-3.5" />
                        <span>CRONOGRAMA DOS CONTÊINERES DE IMPORTAÇÃO ({displayedContainers.length} DE 22 EXIBIDOS)</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground font-normal">
                        Clique em qualquer pill para simular adiantar ou postergar semanas
                      </span>
                    </td>
                  </tr>

                  {displayedContainers.map((c) => (
                    <tr key={c.id} className="bg-background hover:bg-muted/30 transition-colors">
                      <td className="sticky left-0 z-20 bg-background px-3 py-2 font-sans border-r border-border">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px] px-1 py-0 font-mono bg-muted text-foreground border-border">
                            {c.code}
                          </Badge>
                          <span className="font-medium text-foreground truncate max-w-[180px]" title={c.title}>
                            {c.title}
                          </span>
                        </div>
                      </td>

                      {dynamicWeeks.map((w) => {
                        const payment = c.payments.find(p => p.weekId === w.id);
                        const isColSelected = selectedWeekId === w.id;

                        if (!payment) {
                          return (
                            <td 
                              key={w.id} 
                              className={`px-3 py-2 text-center border-r border-border/60 transition-colors ${
                                isColSelected ? "bg-primary/5" : ""
                              }`}
                            />
                          );
                        }

                        // Pill color based on payment type
                        const pillConfig = {
                          signal_30: { bg: "bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300", icon: "🟡" },
                          shipping_70: { bg: "bg-purple-500/15 border-purple-500/30 text-purple-700 dark:text-purple-300", icon: "🟣" },
                          nationalization: { bg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300", icon: "🟢" },
                        }[payment.type];

                        return (
                          <td 
                            key={w.id} 
                            className={`px-1.5 py-1 text-center border-r border-border/60 ${
                              isColSelected ? "bg-primary/10" : ""
                            }`}
                          >
                            <Popover>
                              <PopoverTrigger asChild>
                                <button className={`w-full py-1 px-1.5 rounded border text-[10px] font-bold text-center cursor-pointer transition-all hover:scale-102 shadow-2xs ${pillConfig.bg} ${
                                  payment.status === "simulated" ? "ring-2 ring-primary ring-offset-1" : ""
                                }`}>
                                  <div className="leading-none text-[9px] uppercase tracking-wider flex items-center justify-center gap-0.5">
                                    <span>{payment.label}</span>
                                    {payment.status === "simulated" && <Sparkles className="w-2.5 h-2.5 text-primary" />}
                                  </div>
                                  <div className="font-mono text-[10px] mt-0.5">{formatBrl(payment.amountBrl)}</div>
                                </button>
                              </PopoverTrigger>
                              <PopoverContent side="top" align="center" className="w-72 p-3.5 bg-card border border-border shadow-xl rounded-xl">
                                <div className="space-y-2.5 text-xs">
                                  <div className="flex items-center justify-between border-b border-border pb-2">
                                    <span className="font-bold text-foreground">{c.code}: {c.title}</span>
                                    <Badge variant="outline" className="text-[9px] bg-primary/10 text-primary border-primary/20">
                                      {payment.label}
                                    </Badge>
                                  </div>

                                  <div className="space-y-1 text-muted-foreground text-[11px]">
                                    <p>🚢 <strong>Fornecedor:</strong> {c.supplier}</p>
                                    <p>📦 <strong>Cubagem:</strong> {c.totalCbm} CBM (40HC)</p>
                                    <p>💵 <strong>Valor:</strong> <strong className="text-foreground">{formatBrl(payment.amountBrl)}</strong> (US$ {payment.amountUsd.toLocaleString()})</p>
                                    <p>📅 <strong>Semana Atual:</strong> {w.monthName} • {w.weekLabel}</p>
                                  </div>

                                  {/* SIMULADOR WHAT-IF: MOVER TRANCHE */}
                                  <div className="pt-2 border-t border-border/70 space-y-1.5">
                                    <span className="text-[10px] font-bold uppercase tracking-wide text-foreground block">
                                      Simular Alteração de Cronograma:
                                    </span>
                                    <div className="grid grid-cols-2 gap-1.5">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleMovePayment(c.id, payment.type, w.id, "prev")}
                                        className="h-7 text-[10px] gap-1 cursor-pointer"
                                      >
                                        <ArrowLeft className="w-3 h-3" /> Adiantar 1 Sem
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleMovePayment(c.id, payment.type, w.id, "next")}
                                        className="h-7 text-[10px] gap-1 cursor-pointer bg-primary/10 text-primary border-primary/30 hover:bg-primary/20"
                                      >
                                        Postergar 1 Sem <ArrowRight className="w-3 h-3" />
                                      </Button>
                                    </div>
                                  </div>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </>
              )}

              {/* 5. LINHA SOMATÓRIA: (-) TOTAL SAÍDAS DE CONTÊINERES NA SEMANA */}
              <tr className="bg-purple-500/10 font-bold border-y-2 border-purple-500/30">
                <td className="sticky left-0 z-20 bg-purple-500/15 px-3 py-2 font-sans text-purple-800 dark:text-purple-300 border-r border-border flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Ship className="w-3.5 h-3.5 text-purple-600" />
                    <span>(-) Total Saídas em Contêineres</span>
                  </div>
                  <Badge variant="outline" className="text-[9px] bg-purple-500/20 text-purple-700 border-purple-500/30">
                    Importação
                  </Badge>
                </td>
                {dynamicWeeks.map((w) => (
                  <td 
                    key={w.id} 
                    className={`px-3 py-2 text-right border-r border-border/60 font-mono text-purple-700 dark:text-purple-300 ${
                      w.containerOutflows > 0 ? "font-extrabold" : "text-muted-foreground/40 font-normal"
                    }`}
                  >
                    {w.containerOutflows > 0 ? `-${formatBrl(w.containerOutflows)}` : "—"}
                  </td>
                ))}
              </tr>
            </tbody>

            {/* (=) SALDO FINAL DE CAIXA SEMANAL FIXO NO RODAPÉ (STICKY BOTTOM) */}
            <tfoot className="sticky bottom-0 z-30 shadow-lg">
              <tr className="bg-card/95 font-bold border-t-2 border-primary/50 backdrop-blur-md">
                <td className="sticky left-0 z-40 bg-card/95 px-3 py-3 font-sans text-foreground border-r border-border text-sm flex items-center justify-between backdrop-blur-md">
                  <span>(=) SALDO FINAL DE CAIXA</span>
                  <Badge variant="outline" className="text-[10px] bg-primary/10 text-primary border-primary/20">
                    Semanal
                  </Badge>
                </td>
                {dynamicWeeks.map((w) => {
                  const isLow = w.finalBalance < 150000;
                  const isNegative = w.finalBalance < 0;
                  const isColSelected = selectedWeekId === w.id;

                  return (
                    <td 
                      key={w.id} 
                      className={`px-3 py-3 text-right border-r border-border/60 font-mono text-xs ${
                        isNegative
                          ? "bg-rose-500/25 text-rose-700 dark:text-rose-400 font-extrabold"
                          : isLow
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold"
                          : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold"
                      } ${isColSelected ? "ring-2 ring-primary ring-inset" : ""}`}
                    >
                      <div className="flex items-center justify-end gap-1">
                        {isNegative && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 animate-pulse shrink-0" />}
                        {isLow && !isNegative && <Info className="w-3 h-3 text-amber-600 shrink-0" />}
                        <span>{formatBrl(w.finalBalance)}</span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
