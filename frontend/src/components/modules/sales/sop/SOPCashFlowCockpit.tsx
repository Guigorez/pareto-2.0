"use client";

import React, { useState, useRef, useMemo, useEffect } from "react";
import { 
  DollarSign, TrendingUp, AlertTriangle, CheckCircle2, 
  Ship, Calendar, ArrowUpRight, ArrowDownRight, Layers,
  ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Info, Zap, Sparkles, Filter,
  ArrowLeft, ArrowRight, RotateCcw, Check, Clock, Pin, PinOff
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

export function SOPCashFlowCockpit() {
  const [containers, setContainers] = useState<SandboxContainer[]>(SANDBOX_CONTAINERS);
  const [containerFilter, setContainerFilter] = useState<"visible_month" | "all" | "active_only">("visible_month");
  const [expandedContainers, setExpandedContainers] = useState(true);
  const [pinSummaryRows, setPinSummaryRows] = useState(true);
  const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
  const [activeVisibleMonth, setActiveVisibleMonth] = useState<string>("2026-06");

  // Semanas atualmente visíveis no viewport da tela do usuário
  const [visibleWeekIds, setVisibleWeekIds] = useState<Set<string>>(() => {
    return new Set(SANDBOX_WEEKS.slice(0, 8).map(w => w.id));
  });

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

  // Lista única de meses para navegação rápida
  const uniqueMonths = useMemo(() => {
    const map = new Map<string, { key: string; name: string; firstWeekId: string; isRealized: boolean }>();
    dynamicWeeks.forEach(w => {
      if (!map.has(w.monthKey)) {
        map.set(w.monthKey, {
          key: w.monthKey,
          name: w.monthName,
          firstWeekId: w.id,
          isRealized: w.isRealized
        });
      }
    });
    return Array.from(map.values());
  }, [dynamicWeeks]);

  // Cálculo das semanas e meses em tempo real conforme o usuário rola horizontalmente
  const updateVisibleWeeks = () => {
    if (!tableContainerRef.current) return;
    const container = tableContainerRef.current;
    const containerRect = container.getBoundingClientRect();
    
    const visible = new Set<string>();
    const monthCounts: Record<string, number> = {};

    Object.entries(weekColumnRefs.current).forEach(([weekId, el]) => {
      if (!el) return;
      const cellRect = el.getBoundingClientRect();
      // Verifica se a célula de semana está dentro da área visível (com folga para a coluna sticky)
      const isVisible = cellRect.right > (containerRect.left + 220) && cellRect.left < (containerRect.right + 20);
      if (isVisible) {
        visible.add(weekId);
        const week = dynamicWeeks.find(w => w.id === weekId);
        if (week) {
          monthCounts[week.monthKey] = (monthCounts[week.monthKey] || 0) + 1;
        }
      }
    });

    if (visible.size > 0) {
      setVisibleWeekIds(visible);

      // Descobre qual mês tem mais colunas na tela para atualizar o indicador de mês
      let dominantMonth = activeVisibleMonth;
      let maxCount = 0;
      Object.entries(monthCounts).forEach(([mKey, count]) => {
        if (count > maxCount) {
          maxCount = count;
          dominantMonth = mKey;
        }
      });
      setActiveVisibleMonth(dominantMonth);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      updateVisibleWeeks();
    }, 100);

    const handleResize = () => updateVisibleWeeks();
    window.addEventListener("resize", handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", handleResize);
    };
  }, [dynamicWeeks]);

  // Filtragem dinâmica contínua: Aparece e some conforme a rolagem horizontal
  const displayedContainers = useMemo(() => {
    if (containerFilter === "all") return containers;
    if (containerFilter === "active_only") {
      return containers.filter(c => c.payments.some(p => dynamicWeeks.some(w => w.id === p.weekId)));
    }
    // "visible_month": Filtra os contêineres que possuem pagamentos nas semanas VISÍVEIS na tela
    return containers.filter(c => c.payments.some(p => visibleWeekIds.has(p.weekId)));
  }, [containers, containerFilter, dynamicWeeks, visibleWeekIds]);

  const activeMonthName = uniqueMonths.find(m => m.key === activeVisibleMonth)?.name || "Mês Selecionado";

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

  // Scroll suave até o mês selecionado
  const handleScrollToMonth = (monthKey: string) => {
    setActiveVisibleMonth(monthKey);
    const month = uniqueMonths.find(m => m.key === monthKey);
    if (month) {
      handleSelectWeek(month.firstWeekId);
    }
  };

  // Scroll suave com botões Anterior / Próximo (sincronizado com os meses)
  const handleScrollStep = (direction: "left" | "right") => {
    const currentIdx = uniqueMonths.findIndex(m => m.key === activeVisibleMonth);
    const targetIdx = direction === "left" 
      ? Math.max(0, currentIdx - 1)
      : Math.min(uniqueMonths.length - 1, currentIdx + 1);
    
    const targetMonth = uniqueMonths[targetIdx];
    if (targetMonth) {
      handleScrollToMonth(targetMonth.key);
    }
  };

  // Scroll suave até a semana clicada
  const handleSelectWeek = (weekId: string) => {
    setSelectedWeekId(weekId);
    const selectedWeek = dynamicWeeks.find(w => w.id === weekId);
    if (selectedWeek && selectedWeek.monthKey !== activeVisibleMonth) {
      setActiveVisibleMonth(selectedWeek.monthKey);
    }

    const targetCell = weekColumnRefs.current[weekId];
    if (targetCell && tableContainerRef.current) {
      targetCell.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };

  return (
    <div className="space-y-4">
      {/* TABELA SEMANAL MESTRE COM BARRA DE CONTROLE INTEGRADA & SEM SCROLL TRAP */}
      <div className="border border-border rounded-xl bg-card shadow-2xs overflow-hidden flex flex-col">
        {/* BARRA DE CONTROLE INTEGRADA (HEADER DA TABELA LIMPO) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-muted/40 border-b border-border">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-foreground">
              Matriz Semanal de Tesouraria & Contêineres (Comparativo Real x Previsão)
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* FILTRO DINÂMICO: VISÍVEIS NA TELA VS ATIVOS VS TODOS */}
            <div className="flex items-center gap-1 bg-background p-1 rounded-lg border border-border">
              <button
                onClick={() => setContainerFilter("visible_month")}
                className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  containerFilter === "visible_month" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
                title="Exibir em tempo real apenas os contêineres com desembolsos nas semanas visíveis na tela"
              >
                <Zap className="w-3 h-3 text-amber-400" />
                <span>Dinâmico na Tela ({displayedContainers.length})</span>
              </button>
              <button
                onClick={() => setContainerFilter("active_only")}
                className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                  containerFilter === "active_only" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Ativos no Ano ({containers.filter(c => c.payments.some(p => dynamicWeeks.some(w => w.id === p.weekId))).length})
              </button>
              <button
                onClick={() => setContainerFilter("all")}
                className={`px-2.5 py-1 rounded text-xs font-bold transition-all cursor-pointer ${
                  containerFilter === "all" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Todos ({containers.length})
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

            {/* BOTÃO DE FIXAR LINHAS DE ENTRADAS & SAÍDAS NO TOPO */}
            <Button
              variant={pinSummaryRows ? "secondary" : "outline"}
              size="sm"
              onClick={() => setPinSummaryRows(!pinSummaryRows)}
              className={`h-8 text-xs gap-1.5 cursor-pointer transition-all ${
                pinSummaryRows 
                  ? "bg-primary/10 text-primary border-primary/30 hover:bg-primary/15 font-semibold" 
                  : "border-border text-muted-foreground hover:text-foreground bg-background"
              }`}
              title="Fixar cabeçalho com Saques e Despesas no topo enquanto rola os contêineres"
            >
              {pinSummaryRows ? <Pin className="w-3.5 h-3.5 text-primary fill-primary/30" /> : <PinOff className="w-3.5 h-3.5" />}
              <span>{pinSummaryRows ? "Topo Fixado (Saques/Mês)" : "Fixar Linhas no Topo"}</span>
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

        {/* CONTAINER DA TABELA COM CONGELAMENTO DE PAINÉIS (EXCEL FREEZE PANES) */}
        <div 
          ref={tableContainerRef}
          onScroll={updateVisibleWeeks}
          className="overflow-auto select-none relative max-h-[calc(100vh-210px)]"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-30 shadow-xs backdrop-blur-md">
              {/* Header Meses com Tag Realizado vs Previsão e Setas de Navegação */}
              <tr className="bg-muted/95 border-b border-border/80 text-[11px] font-bold text-muted-foreground backdrop-blur-md">
                <th className="sticky left-0 z-40 bg-muted/95 px-3 py-2 border-r border-border min-w-[260px] backdrop-blur-md">
                  <div className="flex items-center justify-between">
                    <span>Linha / Contêiner</span>
                    {/* SETAS DE ROLAGEM HORIZONTAL EMBUTIDAS NO CABEÇALHO */}
                    <div className="flex items-center gap-0.5 bg-background/90 border border-border/80 p-0.5 rounded-lg shadow-2xs">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                        onClick={() => handleScrollStep("left")}
                        title="Rolar semanas para a esquerda"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                        onClick={() => handleScrollStep("right")}
                        title="Rolar semanas para a direita"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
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

              {/* LINHAS FINANCEIRAS FIXADAS NO TOPO (QUANDO PIN = TRUE) */}
              {pinSummaryRows && (
                <>
                  {/* (+) SAQUES MARKETPLACE FIXADO */}
                  <tr className="bg-emerald-500/10 border-b border-border/60 text-xs backdrop-blur-md">
                    <th className="sticky left-0 z-40 bg-card px-3 py-1.5 font-sans font-medium text-emerald-700 dark:text-emerald-400 border-r border-border text-left">
                      <div className="flex items-center gap-1.5">
                        <ArrowUpRight className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>(+) Saques Marketplaces (ML / Shopee)</span>
                      </div>
                    </th>
                    {dynamicWeeks.map((w) => (
                      <th 
                        key={w.id} 
                        className={`px-3 py-1.5 text-right border-r border-border/60 text-emerald-600 dark:text-emerald-400 font-mono font-semibold text-xs ${
                          selectedWeekId === w.id ? "bg-emerald-500/20" : ""
                        }`}
                      >
                        +{formatBrl(w.marketplaceWithdrawals)}
                      </th>
                    ))}
                  </tr>

                  {/* (-) DESPESAS OPERACIONAIS FIXADO */}
                  <tr className="bg-rose-500/10 border-b border-border/60 text-xs backdrop-blur-md">
                    <th className="sticky left-0 z-40 bg-card px-3 py-1.5 font-sans font-medium text-rose-700 dark:text-rose-400 border-r border-border text-left">
                      <div className="flex items-center gap-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span>(-) Despesas Operacionais (Fixos + Var)</span>
                      </div>
                    </th>
                    {dynamicWeeks.map((w) => (
                      <th 
                        key={w.id} 
                        className={`px-3 py-1.5 text-right border-r border-border/60 text-rose-600 dark:text-rose-400 font-mono font-medium text-xs ${
                          selectedWeekId === w.id ? "bg-rose-500/20" : ""
                        }`}
                      >
                        -{formatBrl(w.operatingExpenses)}
                      </th>
                    ))}
                  </tr>

                  {/* (=) GERAÇÃO OPERACIONAL LÍQUIDA FIXADA COM DIVISOR FORTE */}
                  <tr className="bg-muted/90 border-b-2 border-primary/40 text-xs font-bold backdrop-blur-md shadow-xs">
                    <th className="sticky left-0 z-40 bg-muted/95 px-3 py-1.5 font-sans text-foreground border-r border-border text-left flex items-center justify-between">
                      <span>(=) Geração Operacional Líquida</span>
                      <Badge variant="outline" className="text-[9px] px-1 py-0 bg-primary/10 text-primary border-primary/20">
                        Fixado
                      </Badge>
                    </th>
                    {dynamicWeeks.map((w) => (
                      <th 
                        key={w.id} 
                        className={`px-3 py-1.5 text-right border-r border-border/60 text-foreground font-mono font-bold text-xs ${
                          selectedWeekId === w.id ? "bg-primary/20" : ""
                        }`}
                      >
                        +{formatBrl(w.operationalCashGeneration)}
                      </th>
                    ))}
                  </tr>
                </>
              )}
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

              {/* SE PIN FOR FALSO, RENDERIZA NO CORPO DA TABELA */}
              {!pinSummaryRows && (
                <>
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
                </>
              )}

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

              {/* SEÇÃO EXPANSÍVEL: OS CONTÊINERES COM FILTRAGEM DINÂMICA */}
              {expandedContainers && (
                <>
                  {displayedContainers.length === 0 ? (
                    <tr>
                      <td 
                        colSpan={dynamicWeeks.length + 1} 
                        className="px-4 py-8 text-center text-xs text-muted-foreground bg-muted/5 font-sans"
                      >
                        <div className="flex flex-col items-center justify-center gap-1.5">
                          <Ship className="w-5 h-5 text-muted-foreground/50" />
                          <span>Nenhum desembolso de contêiner programado para as semanas visíveis na tela.</span>
                          <button 
                            onClick={() => setContainerFilter("all")}
                            className="text-primary underline text-[11px] hover:opacity-80 cursor-pointer mt-1"
                          >
                            Exibir todos os 22 contêineres do ano
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    displayedContainers.map((c) => (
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
                  ))
                )}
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
