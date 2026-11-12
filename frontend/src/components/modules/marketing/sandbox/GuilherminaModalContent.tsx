"use client";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Activity,
  ArrowRight,
  Filter,
  TrendingUp,
  Target,
  CheckCircle2,
  RotateCcw,
  Check,
  FileText,
  X,
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Bot,
} from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Spinner } from "@/components/ui/spinner";
import { StatusDot } from "@/components/ui/status-dot";
import { UnderlineTabs } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
  MOCK_RECOMMENDATIONS,
  MOCK_REPORT_SUMMARY,
  MOCK_AGENT_LOGS,
  type MockAgentLog,
} from "./mock-guilhermina-data";
import { toast } from "sonner";
import { exportGuilherminaNativePdf } from "@/lib/guilhermina-pdf";

export type ModalVariant = "sheet" | "dialog";

interface GuilherminaModalContentProps {
  onClose: () => void;
  variant: ModalVariant;
  initialStage?: "idle" | "running" | "completed";
}

const AGENTS = [
  {
    id: "triagem",
    name: "Triagem",
    step: "01",
    role: "Coleta & Carrinhos",
    icon: Filter,
    color: "blue",
    activeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30",
    checkBadge: "bg-blue-600",
  },
  {
    id: "analista",
    name: "Analista",
    step: "02",
    role: "Auditoria ACOS/TACOS",
    icon: TrendingUp,
    color: "indigo",
    activeBg: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30",
    checkBadge: "bg-indigo-600",
  },
  {
    id: "estrategista",
    name: "Estrategista",
    step: "03",
    role: "Cálculo de Lances",
    icon: Target,
    color: "amber",
    activeBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
    checkBadge: "bg-amber-600",
  },
  {
    id: "revisor",
    name: "Revisor",
    step: "04",
    role: "Aprovação Final",
    icon: ShieldCheck,
    color: "emerald",
    activeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    checkBadge: "bg-emerald-600",
  },
];

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
};

const formatPct = (value: number) => {
  return `${value.toFixed(1)}%`;
};

export function GuilherminaModalContent({
  onClose,
  variant,
  initialStage = "idle",
}: GuilherminaModalContentProps) {
  const [stage, setStage] = useState<"idle" | "running" | "completed" | "error">(initialStage);
  const [currentAgentIndex, setCurrentAgentIndex] = useState(initialStage === "completed" ? 3 : 0);
  const [progressPct, setProgressPct] = useState(initialStage === "completed" ? 100 : 0);
  const [elapsedSeconds, setElapsedSeconds] = useState(initialStage === "completed" ? 6.8 : 0);
  const [visibleLogs, setVisibleLogs] = useState<MockAgentLog[]>(initialStage === "completed" ? MOCK_AGENT_LOGS : []);
  const [selectedDate, setSelectedDate] = useState("2026-09-05");
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"suggestions" | "summary" | "logs">("suggestions");

  const logContainerRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const runSimulatedAnalysis = useCallback(() => {
    setStage("running");
    setProgressPct(0);
    setCurrentAgentIndex(0);
    setVisibleLogs([]);
    setElapsedSeconds(0);

    const startTime = Date.now();
    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      setElapsedSeconds(elapsed);
    }, 100);

    // Schedule mock logs sequentially
    MOCK_AGENT_LOGS.forEach((log, index) => {
      const delay = (index + 1) * 850;
      setTimeout(() => {
        setVisibleLogs((prev) => [...prev, log]);
        setCurrentAgentIndex(log.agentStep);
        setProgressPct(log.progress);

        if (index === MOCK_AGENT_LOGS.length - 1) {
          setTimeout(() => {
            if (timerRef.current) clearInterval(timerRef.current);
            setStage("completed");
            toast.success("Auditoria concluída com sucesso!");
          }, 600);
        }
      }, delay);
    });
  }, []);

  // Run analysis if initial stage is running
  useEffect(() => {
    if (initialStage === "running") {
      const timer = setTimeout(() => {
        runSimulatedAnalysis();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [initialStage, runSimulatedAnalysis]);

  // Scroll logs to bottom
  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [visibleLogs]);

  // Cleanup timer
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const filteredRecommendations = useMemo(() => {
    return MOCK_RECOMMENDATIONS.filter((rec) => {
      const matchesSearch =
        rec.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
        rec.sku.toLowerCase().includes(searchFilter.toLowerCase());
      const matchesDecision =
        decisionFilter === "all" || rec.suggestedDecision === decisionFilter;
      return matchesSearch && matchesDecision;
    });
  }, [searchFilter, decisionFilter]);

  const activeAgent = AGENTS[currentAgentIndex] || AGENTS[0];

  const getDecisionBadge = (decision: string) => {
    switch (decision) {
      case "Escalar":
        return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30";
      case "Aumentar":
        return "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30";
      case "Manter":
        return "bg-muted text-muted-foreground border-border";
      case "Reduzir":
        return "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30";
      case "Pausar":
        return "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  const getStatusDotVariant = (status: string): "online" | "warning" | "critical" | "neutral" => {
    switch (status) {
      case "Positivo":
        return "online";
      case "Atencao":
        return "warning";
      case "Critico":
        return "critical";
      default:
        return "neutral";
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#131316] text-foreground font-sans overflow-hidden select-none">
      {/* ── 1. HEADER PADRÃO PARETO ── */}
      <div className="px-6 pt-5 pb-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shrink-0">
        <div className="flex items-center justify-between gap-3">
          {/* Breadcrumb Contextual */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
            <span>Marketing</span>
            <span className="font-normal opacity-60">↳</span>
            <span>Central de ADS</span>
            <span className="font-normal opacity-60">↳</span>
            <span className="text-foreground font-semibold flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              Guilhermina IA
            </span>
          </div>

          {/* Badges & Close Button */}
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold border border-indigo-500/20 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              Agente Autônomo
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-muted-foreground">
              {variant === "sheet" ? "Gaveta Lateral (Sheet)" : "Modal Central (Dialog)"}
            </span>
            <BareButton
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </BareButton>
          </div>
        </div>

        {/* Hero Title & Subtitle */}
        <div className="mt-2.5 flex items-baseline justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
              Auditoria & Otimização de Lances
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 font-normal">
              Análise diária de métricas de Ads, cálculo de ACOS/TACOS e sugestões de escala de campanhas.
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="text-[11px] font-mono tabular-nums text-muted-foreground block">
              6 SKUs na conta
            </span>
            <span className="text-xs font-semibold text-foreground font-mono tabular-nums">
              {selectedDate.split("-").reverse().join("/")}
            </span>
          </div>
        </div>
      </div>

      {/* ── 2. STEPPER DO PIPELINE DE AGENTES (PADRONIZADO) ── */}
      <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] shrink-0">
        <div className="flex items-center justify-between gap-2 max-w-3xl mx-auto">
          {AGENTS.map((agent, index) => {
            const Icon = agent.icon;
            const isPast =
              (currentAgentIndex > index && stage !== "idle") || stage === "completed";
            const isCurrent = currentAgentIndex === index && stage === "running";

            return (
              <React.Fragment key={agent.id}>
                {/* Agent Node */}
                <div className="flex items-center gap-2.5">
                  <div className="relative">
                    <div
                      className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 border",
                        isCurrent
                          ? cn(agent.activeBg, "scale-105 ring-2 ring-indigo-500/20")
                          : isPast
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                          : "bg-white dark:bg-[#131316] text-muted-foreground border-zinc-200/80 dark:border-zinc-800/80"
                      )}
                    >
                      {isPast ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <Icon className="w-4 h-4 stroke-[2]" />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col text-left">
                    <span className="text-[11px] font-mono font-medium text-muted-foreground leading-none">
                      {agent.step}. {agent.name}
                    </span>
                    <span className="text-xs font-semibold text-foreground mt-0.5 tracking-tight leading-tight">
                      {agent.role}
                    </span>
                  </div>
                </div>

                {/* Connector Line */}
                {index < AGENTS.length - 1 && (
                  <div className="flex-1 h-[2px] mx-1 bg-zinc-200/80 dark:bg-zinc-800 relative overflow-hidden rounded-full min-w-[20px]">
                    <div
                      className={cn(
                        "h-full transition-all duration-300",
                        index < currentAgentIndex || stage === "completed"
                          ? "w-full bg-emerald-500"
                          : index === currentAgentIndex && stage === "running"
                          ? "w-1/2 bg-indigo-500"
                          : "w-0"
                      )}
                    />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* ── 3. BODY CONTENT (VARIÁVEL POR ESTADO) ── */}
      <div className="flex-1 overflow-y-auto p-6 flex flex-col">
        {/* ESTADO IDLE: SELETOR DE DATA E CONFIGURAÇÃO */}
        {stage === "idle" && (
          <div className="flex flex-col gap-5 max-w-3xl mx-auto w-full pb-8">
            {/* Card Principal de Seleção de Data */}
            <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <CalendarIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      Data da Auditoria de Ads
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Escolha o dia a ser consolidado pela Guilhermina IA.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-medium text-muted-foreground bg-zinc-50/70 dark:bg-[#18181b] px-2 py-0.5 rounded-md border border-zinc-200/80 dark:border-zinc-800/80">
                  Mercado Livre Ads
                </span>
              </div>

              {/* Controles de Data e Atalhos Rápidos */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                {/* Date Navigator */}
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <BareButton
                    type="button"
                    onClick={() => setSelectedDate("2026-09-04")}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] transition-colors cursor-pointer"
                    title="Dia anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </BareButton>

                  <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                    <PopoverTrigger asChild>
                      <BareButton
                        type="button"
                        className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 h-8 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800/80 transition-colors cursor-pointer"
                      >
                        <CalendarIcon className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="text-xs font-mono font-semibold text-foreground tabular-nums">
                          {selectedDate.split("-").reverse().join("/")}
                        </span>
                      </BareButton>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 rounded-xl shadow-2xl border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]" align="start">
                      <Calendar
                        mode="single"
                        selected={new Date(selectedDate + "T00:00:00")}
                        onSelect={(date) => {
                          if (date) {
                            const y = date.getFullYear();
                            const m = String(date.getMonth() + 1).padStart(2, "0");
                            const d = String(date.getDate()).padStart(2, "0");
                            setSelectedDate(`${y}-${m}-${d}`);
                            setIsCalendarOpen(false);
                          }
                        }}
                        locale={ptBR}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>

                  <BareButton
                    type="button"
                    onClick={() => setSelectedDate("2026-09-06")}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] transition-colors cursor-pointer"
                    title="Próximo dia"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </BareButton>
                </div>

                {/* Chips de Atalhos Rápidos */}
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedDate === "2026-09-05" ? "default" : "outline"}
                    onClick={() => setSelectedDate("2026-09-05")}
                    className="flex-1 sm:flex-none"
                  >
                    Ontem
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedDate === "2026-09-04" ? "default" : "outline"}
                    onClick={() => setSelectedDate("2026-09-04")}
                    className="flex-1 sm:flex-none"
                  >
                    Anteontem
                  </Button>
                </div>
              </div>

              <div className="p-3 bg-zinc-50/70 dark:bg-[#18181b] rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 text-xs text-muted-foreground leading-relaxed">
                A IA auditará dados de <strong className="text-foreground">ACOS, TACOS, margem líquida e carrinhos</strong> para 6 SKUs ativos, gerando lances calibrados e ações preventivas de corte de desperdício.
              </div>
            </div>

            {/* Prévia de Escopo em 3 Mini KPIs */}
            <div className="grid grid-cols-3 gap-3">
              <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <span className="text-[11px] font-medium text-muted-foreground block">
                  SKUs Elegíveis
                </span>
                <span className="text-lg font-bold text-foreground font-mono tabular-nums mt-0.5 block">
                  6 produtos
                </span>
              </div>
              <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <span className="text-[11px] font-medium text-muted-foreground block">
                  Investimento Médio
                </span>
                <span className="text-lg font-bold text-foreground font-mono tabular-nums mt-0.5 block">
                  R$ 1.010,00
                </span>
              </div>
              <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <span className="text-[11px] font-medium text-muted-foreground block">
                  Meta de ACOS
                </span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5 block">
                  ≤ 10.0%
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ESTADO RUNNING: MONITOR DE EXECUÇÃO E LOGS */}
        {stage === "running" && (
          <div className="flex flex-col gap-4 flex-1">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80">
              <div className="flex items-center gap-2">
                <Spinner size="xs" variant="warning" />
                <span className="text-xs font-semibold text-foreground">
                  {activeAgent.name} em processamento ({activeAgent.role})
                </span>
              </div>
              <span className="text-xs font-mono text-muted-foreground tabular-nums">
                {elapsedSeconds.toFixed(1)}s decorridos
              </span>
            </div>

            {/* Console de Logs */}
            <div
              ref={logContainerRef}
              className="card-surface-elevated flex-1 min-h-[260px] p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] font-mono text-xs flex flex-col gap-2.5 overflow-y-auto"
            >
              {visibleLogs.map((log, index) => (
                <div key={index} className="flex items-start gap-3 animate-in fade-in duration-200">
                  <span className="text-muted-foreground text-[11px] shrink-0 tabular-nums">
                    {log.time}
                  </span>
                  <span
                    className={cn(
                      "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0",
                      log.color === "blue" && "bg-blue-500",
                      log.color === "purple" && "bg-indigo-500",
                      log.color === "amber" && "bg-amber-500",
                      log.color === "emerald" && "bg-emerald-500"
                    )}
                  />
                  <div className="flex-1 text-foreground/90 leading-snug">
                    <strong className="text-foreground font-semibold">[{log.agent}]</strong>{" "}
                    {log.text}
                  </div>
                </div>
              ))}

              <div className="flex items-center gap-2 text-muted-foreground text-[11px] mt-1">
                <Spinner size="xs" variant="warning" />
                <span>Processando etapa de {activeAgent.role.toLowerCase()}...</span>
              </div>
            </div>
          </div>
        )}

        {/* ESTADO COMPLETED: RESULTADOS E SUGESTÕES */}
        {stage === "completed" && (
          <div className="flex flex-col gap-4 flex-1">
            {/* Top KPIs executivos */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Investimento Auditado
                </span>
                <p className="text-base font-bold text-foreground font-mono tabular-nums mt-0.5">
                  {formatCurrency(MOCK_REPORT_SUMMARY.totalSpend)}
                </p>
                <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                  {MOCK_REPORT_SUMMARY.totalOrders} pedidos gerados
                </span>
              </div>

              <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <span className="text-[11px] font-medium text-muted-foreground">
                  ACOS Médio
                </span>
                <p className="text-base font-bold text-indigo-600 dark:text-indigo-400 font-mono tabular-nums mt-0.5">
                  {formatPct(MOCK_REPORT_SUMMARY.avgAcos)}
                </p>
                <span className="text-[10px] text-muted-foreground font-mono tabular-nums">
                  TACOS: {formatPct(MOCK_REPORT_SUMMARY.avgTacos)}
                </span>
              </div>

              <div className="p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/10">
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  Oportunidades de Escala
                </span>
                <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
                  2 produtos
                </p>
                <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 font-mono">
                  Aumentar lances em horários nobres
                </span>
              </div>

              <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-500/5 dark:bg-amber-500/10">
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  Cortes & Pausas
                </span>
                <p className="text-base font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-0.5">
                  2 produtos
                </p>
                <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80 font-mono">
                  Estancar R$ 500,00 de queima
                </span>
              </div>
            </div>

            {/* Segmented Tabs */}
            <UnderlineTabs
              layoutId="guilhermina-sandbox-tabs"
              activeTab={activeTab}
              onTabChange={(id) => setActiveTab(id as "suggestions" | "summary" | "logs")}
              className="mb-1"
              tabs={[
                { id: "suggestions", label: `Sugestões de Ação (${filteredRecommendations.length})` },
                { id: "summary", label: "Diagnóstico Executivo" },
                { id: "logs", label: `Logs de Auditoria (${MOCK_AGENT_LOGS.length})` },
              ]}
              actions={
                <span className="text-[11px] font-mono tabular-nums text-muted-foreground pb-2">
                  Concluído em 6.8s
                </span>
              }
            />

            {/* Tab 1: Sugestões */}
            {activeTab === "suggestions" && (
              <div className="flex flex-col gap-3 flex-1">
                {/* Search & Filter bar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 max-w-sm">
                    <SearchInput
                      size="sm"
                      placeholder="Buscar por produto ou SKU..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      onClear={() => setSearchFilter("")}
                    />

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                        >
                          <span>{decisionFilter === "all" ? "Todas Ações" : decisionFilter}</span>
                          <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-40 shadow-xl">
                        {["all", "Escalar", "Aumentar", "Manter", "Reduzir", "Pausar"].map((opt) => (
                          <DropdownMenuItem
                            key={opt}
                            selected={decisionFilter === opt}
                            onClick={() => setDecisionFilter(opt)}
                          >
                            {opt === "all" ? "Todas Ações" : opt}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Lista de Produtos com Cards Padronizados */}
                <div className="flex flex-col gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {filteredRecommendations.map((rec) => (
                    <div
                      key={rec.id}
                      className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] hover:border-indigo-500/30 transition-colors flex flex-col gap-2 shadow-xs"
                    >
                      {/* Top Row: Produto, SKU, Decisão Atual -> Sugerida */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <StatusDot variant={getStatusDotVariant(rec.status)} size="sm" ping={false} pulse={false} />
                          <div className="truncate">
                            <span className="text-xs font-semibold text-foreground truncate block">
                              {rec.name}
                            </span>
                            <span className="text-[10px] font-mono text-muted-foreground">
                              SKU: {rec.sku}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-semibold border opacity-70", getDecisionBadge(rec.currentDecision))}>
                            {rec.currentDecision}
                          </span>
                          <ArrowRight className="w-3 h-3 text-muted-foreground" />
                          <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-bold border", getDecisionBadge(rec.suggestedDecision))}>
                            {rec.suggestedDecision}
                          </span>
                        </div>
                      </div>

                      {/* Leitura e Ação */}
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {rec.leitura}
                      </p>
                      <div className="p-2.5 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-xs text-foreground/90 flex items-start gap-1.5">
                        <span className="font-semibold text-foreground shrink-0">Ação Recomendada:</span>
                        <span>{rec.reason}</span>
                      </div>

                      {/* Métricas Tabulares */}
                      <div className="flex items-center gap-4 pt-1.5 text-[11px] font-mono tabular-nums text-muted-foreground border-t border-zinc-200/60 dark:border-zinc-800/60">
                        <span>Gasto: <strong className="text-foreground">{formatCurrency(rec.spend)}</strong></span>
                        <span>Pedidos: <strong className="text-foreground">{rec.orders}</strong></span>
                        <span>ACOS: <strong className="text-indigo-600 dark:text-indigo-400">{formatPct(rec.acos)}</strong></span>
                        <span>TACOS: <strong className="text-emerald-600 dark:text-emerald-400">{formatPct(rec.tacos)}</strong></span>
                        <span>Receita: <strong className="text-foreground">{formatCurrency(rec.revenue)}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tab 2: Diagnóstico Executivo */}
            {activeTab === "summary" && (
              <div className="card-surface-elevated flex flex-col gap-4 p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] shadow-xs">
                <div className="p-4 rounded-xl border border-amber-500/25 bg-amber-500/10 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Status da Conta: Atenção a Desperdícios
                    </h4>
                    <p className="text-xs text-foreground/90 mt-1 leading-relaxed">
                      {MOCK_REPORT_SUMMARY.analise_global}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                    <span className="text-[11px] font-medium text-muted-foreground">Produtos Auditados</span>
                    <p className="text-lg font-bold text-foreground font-mono tabular-nums mt-0.5">6</p>
                  </div>
                  <div className="p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Aceleração de Lances</span>
                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5">2</p>
                  </div>
                  <div className="p-3 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b]">
                    <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">Cortes Preventivos</span>
                    <p className="text-lg font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums mt-0.5">2</p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Logs */}
            {activeTab === "logs" && (
              <div className="card-surface-elevated p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] font-mono text-xs flex flex-col gap-2.5 max-h-[350px] overflow-y-auto">
                {MOCK_AGENT_LOGS.map((log, index) => (
                  <div key={index} className="flex items-start gap-3">
                    <span className="text-muted-foreground text-[11px] shrink-0 tabular-nums">
                      {log.time}
                    </span>
                    <span
                      className={cn(
                        "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0",
                        log.color === "blue" && "bg-blue-500",
                        log.color === "purple" && "bg-indigo-500",
                        log.color === "amber" && "bg-amber-500",
                        log.color === "emerald" && "bg-emerald-500"
                      )}
                    />
                    <div className="text-foreground/90 leading-snug">
                      <strong className="text-foreground font-semibold">[{log.agent}]</strong> {log.text}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── 4. RODAPÉ FIXO DE AÇÕES PADRONIZADO ── */}
      <div className="px-6 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] flex items-center justify-between shrink-0">
        {/* Status Text à Esquerda */}
        <div className="flex items-center gap-2 text-xs">
          {stage === "idle" ? (
            <span className="text-muted-foreground">
              Data selecionada: <strong className="text-foreground font-mono tabular-nums font-semibold">{selectedDate.split("-").reverse().join("/")}</strong>
            </span>
          ) : stage === "running" ? (
            <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
              <Spinner size="xs" variant="warning" />
              <span>Etapa {activeAgent.step}: {activeAgent.name} em execução...</span>
            </div>
          ) : stage === "completed" ? (
            <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>Auditoria concluída com sucesso ({MOCK_RECOMMENDATIONS.length} recomendações)</span>
            </div>
          ) : null}
        </div>

        {/* Botões de Ação à Direita */}
        <div className="flex items-center gap-2">
          {stage === "idle" && (
            <Button
              size="sm"
              variant="default"
              onClick={runSimulatedAnalysis}
              className="gap-1.5"
            >
              <Activity className="w-3.5 h-3.5" />
              Iniciar Análise
            </Button>
          )}

          {stage === "running" && (
            <Button
              size="sm"
              variant="outline"
              disabled
              className="gap-1.5"
            >
              <Spinner size="xs" variant="warning" />
              Processando...
            </Button>
          )}

          {stage === "completed" && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setStage("idle")}
                className="gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Nova Análise
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const toastId = toast.loading("Gerando PDF nativo...");
                  try {
                    await exportGuilherminaNativePdf(
                      {
                        status_conta: MOCK_REPORT_SUMMARY.status_conta,
                        analise_global: MOCK_REPORT_SUMMARY.analise_global,
                        analise_individual: MOCK_RECOMMENDATIONS.map((r) => ({
                          produto: `${r.name} (${r.sku})`,
                          status: r.status,
                          leitura: r.leitura,
                          comparacao_dia_anterior: r.comparacao_dia_anterior,
                          acao_sugerida: r.reason,
                          acao_marketing: r.acao_marketing,
                          metricas: {
                            investimento: r.spend,
                            total_pedidos: r.orders,
                            ads_pedidos: r.orders,
                            carrinho: r.carrinho,
                            acos: r.acos,
                            tacos: r.tacos,
                            ctr: r.ctr,
                            margem: 19.5,
                          },
                        })),
                      },
                      "2026-09-07",
                      "Guilhermina_Analise_Sandbox.pdf"
                    );
                    toast.success("PDF baixado com sucesso!", { id: toastId });
                  } catch (e) {
                    console.error(e);
                    toast.error("Erro ao gerar PDF.", { id: toastId });
                  }
                }}
                className="gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                Baixar PDF
              </Button>

              <Button
                size="sm"
                variant="default"
                onClick={onClose}
                className="gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Aplicar Decisões
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
