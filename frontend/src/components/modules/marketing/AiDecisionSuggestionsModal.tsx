"use client";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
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
import {
  Sparkles,
  ArrowRight,
  Filter,
  TrendingUp,
  Target,
  CheckCircle2,
  RotateCcw,
  Check,
  Zap,
  FileText,
  X,
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Search,
  Clock,
  Layers,
  Package,
  ArrowUpRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency, formatPct } from "@/components/modules/sales/ads-utils";
import { useProductDecisions } from "@/hooks/use-product-decisions";
import { toast } from "sonner";
import api from "@/services/api";
import { exportGuilherminaNativePdf } from "@/lib/guilhermina-pdf";

// ── Types ─────────────────────────────────────────────────

interface AiDecisionSuggestionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  grid: AiGridItem[];
}

interface AiGridDay {
  date: string;
  spent?: number | null;
  orders_with_ads?: number | null;
  total_orders?: number | null;
  budget?: number | null;
  impressions?: number | null;
  clicks?: number | null;
  revenue?: number | null;
  items_sold?: number | null;
  add_to_cart?: number | null;
}

interface AiGridItem {
  id?: string;
  product?: string;
  product_name?: string;
  name?: string;
  sku?: string;
  product_sku?: string;
  decision?: string;
  spent?: number | null;
  ads?: number | null;
  orders?: number | null;
  total?: number | null;
  budget?: number | null;
  date?: string;
  __isGroupHeader?: boolean;
  isDailyRowContainer?: boolean;
  days?: AiGridDay[];
  marketplaces?: Array<{ days?: AiGridDay[] }>;
  originalRow?: { marketplaces?: Array<{ days?: AiGridDay[] }> };
}

interface ProductInsight {
  produto: string;
  status?: "Critico" | "Atencao" | "Positivo" | "Neutro";
  leitura: string;
  comparacao_dia_anterior?: string;
  acao_sugerida: string;
  acao_marketing?: string;
  metricas?: {
    investimento?: string | number;
    total_pedidos?: string | number;
    ads_pedidos?: string | number;
    carrinho?: string | number;
    taxa_conversao_carrinho?: string | number;
    acos?: string | number;
    tacos?: string | number;
    ctr?: string | number;
    margem?: string | number;
  };
}

interface GuilherminaReport {
  status_conta: "Critico" | "Atencao" | "Positivo" | "Neutro";
  analise_global: string;
  analise_individual: ProductInsight[];
}

interface ProductAiRecommendation {
  id: string;
  name: string;
  sku?: string;
  currentDecision: string;
  suggestedDecision: "Escalar" | "Aumentar" | "Manter" | "Reduzir" | "Pausar";
  reason: string;
  leitura: string;
  comparacao_dia_anterior?: string;
  acao_marketing?: string;
  status?: "Critico" | "Atencao" | "Positivo" | "Neutro";
  spend: number;
  orders: number;
  acos: number;
  tacos: number;
  metricas?: ProductInsight["metricas"];
}

interface AgentLogEntry {
  time: string;
  color: "blue" | "purple" | "amber" | "emerald";
  agent: string;
  text: string;
  agentStep: number;
  progress: number;
}

interface AgentLogTemplate {
  delayMs: number;
  color: "blue" | "purple" | "amber" | "emerald";
  agent: string;
  text: string;
  agentStep: number;
  progress: number;
}

// ── Agent Pipeline Definition ─────────────────────────────

const AGENTS = [
  {
    id: "triagem",
    name: "Triagem",
    step: "01",
    role: "Coleta & Carrinhos",
    icon: Filter,
    color: "blue",
    activeBg: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30",
    glowColor: "bg-blue-500/20",
    checkBadge: "bg-blue-600",
    thumbColor: "bg-blue-500",
  },
  {
    id: "analista",
    name: "Analista",
    step: "02",
    role: "Auditoria ACOS/TACOS",
    icon: TrendingUp,
    color: "purple",
    activeBg: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30",
    glowColor: "bg-purple-500/20",
    checkBadge: "bg-purple-600",
    thumbColor: "bg-purple-500",
  },
  {
    id: "estrategista",
    name: "Estrategista",
    step: "03",
    role: "Cálculo de Lances",
    icon: Target,
    color: "amber",
    activeBg: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30",
    glowColor: "bg-amber-500/20",
    checkBadge: "bg-amber-600",
    thumbColor: "bg-amber-500",
  },
  {
    id: "revisor",
    name: "Revisor",
    step: "04",
    role: "Aprovação Final",
    icon: ShieldCheck,
    color: "emerald",
    activeBg: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
    glowColor: "bg-emerald-500/20",
    checkBadge: "bg-emerald-600",
    thumbColor: "bg-emerald-500",
  },
];

const STATUS_LABELS: Record<string, string> = {
  Critico: "Crítico",
  Atencao: "Atenção",
  Positivo: "Positivo",
  Neutro: "Neutro",
};

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  Critico: { bg: "bg-rose-50 dark:bg-rose-950/40", text: "text-rose-700 dark:text-rose-400", dot: "bg-rose-500" },
  Atencao: { bg: "bg-amber-50 dark:bg-amber-950/40", text: "text-amber-700 dark:text-amber-400", dot: "bg-amber-500" },
  Positivo: { bg: "bg-emerald-50 dark:bg-emerald-950/40", text: "text-emerald-700 dark:text-emerald-400", dot: "bg-emerald-500" },
  Neutro: { bg: "bg-muted/40", text: "text-muted-foreground", dot: "bg-muted-foreground/60" },
};

// ── Helpers ───────────────────────────────────────────────

function toApiDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function inferDecisionFromAction(acao: string): "Escalar" | "Aumentar" | "Manter" | "Reduzir" | "Pausar" {
  const lower = acao.toLowerCase();
  if (lower.includes("pausar") || lower.includes("pausa") || lower.includes("desligar") || lower.includes("desativar")) return "Pausar";
  if (lower.includes("reduzir") || lower.includes("redução") || lower.includes("corte") || lower.includes("freio") || lower.includes("diminuir") || lower.includes("baixar")) return "Reduzir";
  if (lower.includes("escalar") || lower.includes("escala") || lower.includes("dobrar") || lower.includes("agressiv")) return "Escalar";
  if (lower.includes("aumentar") || lower.includes("subir") || lower.includes("expandir") || lower.includes("elevar") || lower.includes("investir mais")) return "Aumentar";
  if (lower.includes("manter") || lower.includes("segurar") || lower.includes("observar") || lower.includes("monitorar") || lower.includes("observação")) return "Manter";
  return "Manter";
}

function parseNumericStr(val: string | number | undefined | null): number {
  if (val == null) return 0;
  if (typeof val === "number") return val;
  const cleanedValue = val.replace(/[^\d.,\-]/g, "");
  const lastComma = cleanedValue.lastIndexOf(",");
  const lastDot = cleanedValue.lastIndexOf(".");
  const cleaned = lastComma > lastDot
    ? cleanedValue.replace(/\./g, "").replace(",", ".")
    : cleanedValue.replace(/,/g, "");
  return parseFloat(cleaned) || 0;
}

function getGridDaysForDate(item: AiGridItem, selectedDate: string): AiGridDay[] {
  const nestedMarketplaces = item.originalRow?.marketplaces ?? item.marketplaces;
  if (nestedMarketplaces) {
    return nestedMarketplaces.flatMap((marketplace) => marketplace.days ?? [])
      .filter((day) => day.date === selectedDate);
  }
  if (item.days) {
    return item.days.filter((day) => day.date === selectedDate);
  }
  if (item.date === selectedDate) {
    return [{
      date: selectedDate,
      spent: item.spent,
      orders_with_ads: item.ads ?? item.orders,
      total_orders: item.total,
      budget: item.budget,
    }];
  }
  return [];
}

function hasDayActivity(day: AiGridDay): boolean {
  return [
    day.spent,
    day.orders_with_ads,
    day.total_orders,
    day.budget,
    day.impressions,
    day.clicks,
    day.revenue,
    day.items_sold,
    day.add_to_cart,
  ].some((value) => (value ?? 0) > 0);
}

// ── Main Component (Option A - Right-side Sheet) ──────────

export function AiDecisionSuggestionsModal({
  isOpen,
  onClose,
  grid,
}: AiDecisionSuggestionsModalProps) {
  const { decisions } = useProductDecisions();
  const [activeTab, setActiveTab] = useState<"suggestions" | "summary" | "logs">("suggestions");
  const [searchFilter, setSearchFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [targetAcos, setTargetAcos] = useState<number>(10);
  const [strategyMode, setStrategyMode] = useState<"balanced" | "growth" | "margin">("balanced");

  // Date selector defaults to Yesterday
  const getYesterdayStr = () => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return toApiDate(y);
  };
  const getAnteontemStr = () => {
    const a = new Date();
    a.setDate(a.getDate() - 2);
    return toApiDate(a);
  };
  const [selectedDate, setSelectedDate] = useState<string>(getYesterdayStr);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const selectedDateObj = useMemo(() => {
    if (!selectedDate) return new Date();
    const [y, m, d] = selectedDate.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }, [selectedDate]);

  // Agent Pipeline state: starts at "idle"
  const [stage, setStage] = useState<"idle" | "running" | "completed" | "error">("idle");
  const [currentAgentIndex, setCurrentAgentIndex] = useState(0);
  const [visibleLogs, setVisibleLogs] = useState<AgentLogEntry[]>([]);
  const [progressPct, setProgressPct] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0.0);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Real AI state
  const [report, setReport] = useState<GuilherminaReport | null>(null);
  const [recommendations, setRecommendations] = useState<ProductAiRecommendation[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  // ── Date navigation ──

  const navigateDate = (direction: -1 | 1) => {
    const d = new Date(selectedDate + "T12:00:00");
    d.setDate(d.getDate() + direction);
    const today = new Date();
    if (d > today) return;
    setSelectedDate(toApiDate(d));
    if (stage === "completed" || stage === "error") {
      setStage("idle");
    }
  };

  const setPresetDate = (type: "ontem" | "anteontem" | "hoje") => {
    const d = new Date();
    if (type === "ontem") d.setDate(d.getDate() - 1);
    else if (type === "anteontem") d.setDate(d.getDate() - 2);
    setSelectedDate(toApiDate(d));
    if (stage === "completed" || stage === "error") {
      setStage("idle");
    }
  };

  // ── Build recommendations from API report + grid data ──

  const buildRecommendations = useCallback(
    (apiReport: GuilherminaReport): ProductAiRecommendation[] => {
      const gridItems = grid.filter(
        (p) => p && !p.__isGroupHeader && !p.isDailyRowContainer
      );

      return apiReport.analise_individual.map((insight, idx) => {
        const prodName = insight.produto || "";
        const matched = gridItems.find((p) => {
          const name = (p.product || p.product_name || p.name || "").toLowerCase();
          const sku = (p.sku || p.product_sku || "").toLowerCase();
          const insightLower = prodName.toLowerCase();
          return Boolean(
            insightLower && (
              (name && (insightLower.includes(name) || name.includes(insightLower))) ||
              (sku && (insightLower.includes(sku) || sku.includes(insightLower)))
            ),
          );
        });

        const id = matched?.id || matched?.product_sku || matched?.sku || `ai-${idx}`;
        const sku = matched?.sku || matched?.product_sku || "";
        const currentDecision = matched
          ? decisions[id] || matched.decision || "Manter"
          : "Manter";

        const suggestedDecision = inferDecisionFromAction(insight.acao_sugerida);
        const spend = parseNumericStr(insight.metricas?.investimento) || (matched?.spent ?? 0);
        const orders = parseNumericStr(insight.metricas?.total_pedidos) || (matched?.ads ?? matched?.orders ?? 0);
        const acos = parseNumericStr(insight.metricas?.acos) || 0;
        const tacos = parseNumericStr(insight.metricas?.tacos) || 0;

        return {
          id,
          name: prodName,
          sku,
          currentDecision,
          suggestedDecision,
          reason: insight.acao_sugerida,
          leitura: insight.leitura,
          comparacao_dia_anterior: insight.comparacao_dia_anterior,
          acao_marketing: insight.acao_marketing,
          status: insight.status,
          spend,
          orders,
          acos,
          tacos,
          metricas: insight.metricas,
        };
      });
    },
    [grid, decisions]
  );

  // ── Compute Active SKUs, Valid Products and Spend on selectedDate ──

  const validProducts = useMemo(() => {
    if (!grid || !Array.isArray(grid)) return [];
    return grid.filter(
      (p) => p && !p.__isGroupHeader && !p.isDailyRowContainer
    );
  }, [grid]);

  // Compute available dates with recorded spend from grid
  const availableDatesWithSpend = useMemo(() => {
    const datesMap = new Map<string, number>();
    validProducts.forEach((p) => {
      const nested = (p.originalRow as { marketplaces?: Array<{ days?: AiGridDay[] }> })?.marketplaces ?? p.marketplaces;
      if (nested && Array.isArray(nested)) {
        nested.forEach((m) => {
          m.days?.forEach((d) => {
            if (d.date && (d.spent ?? 0) > 0) {
              datesMap.set(d.date, (datesMap.get(d.date) || 0) + (d.spent ?? 0));
            }
          });
        });
      }
      if (p.days) {
        p.days.forEach((d) => {
          if (d.date && (d.spent ?? 0) > 0) {
            datesMap.set(d.date, (datesMap.get(d.date) || 0) + (d.spent ?? 0));
          }
        });
      }
      if (p.date && (p.spent ?? 0) > 0) {
        datesMap.set(p.date, (datesMap.get(p.date) || 0) + (p.spent ?? 0));
      }
    });
    return Array.from(datesMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, spend]) => ({ date, spend }));
  }, [validProducts]);

  const { activeCount, dailySpend } = useMemo(() => {
    if (!selectedDate || validProducts.length === 0) {
      return { activeCount: 0, dailySpend: 0 };
    }

    let count = 0;
    let spend = 0;

    validProducts.forEach((p) => {
      const selectedDays = getGridDaysForDate(p, selectedDate);
      spend += selectedDays.reduce((total, day) => total + (day.spent ?? 0), 0);
      if (selectedDays.some(hasDayActivity)) {
        count++;
      }
    });

    return { activeCount: count, dailySpend: spend };
  }, [validProducts, selectedDate]);

  // ── Agent log template script ──

  const generateLogTemplates = useCallback(
    (productCount: number, spendAmount: number): AgentLogTemplate[] => {
      return [
        { delayMs: 400, color: "blue", agent: "Triagem", text: `Iniciando varredura de métricas (${productCount} SKUs identificados)`, agentStep: 0, progress: 15 },
        { delayMs: 1500, color: "blue", agent: "Triagem", text: `Coleta de dados concluída (${formatCurrency(spendAmount)} rastreados)`, agentStep: 0, progress: 28 },
        { delayMs: 2700, color: "purple", agent: "Triagem → Analista", text: "Handoff enviado para auditoria de ACOS, TACOS e eficiência", agentStep: 1, progress: 40 },
        { delayMs: 4200, color: "purple", agent: "Analista", text: "Calculando elasticidade e taxas de conversão por campanha", agentStep: 1, progress: 52 },
        { delayMs: 5800, color: "purple", agent: "Analista", text: "Cruzando dados com metas de margem e limites de verba", agentStep: 1, progress: 64 },
        { delayMs: 7400, color: "amber", agent: "Analista → Estrategista", text: "Diagnóstico consolidado anexado para rebalanceamento", agentStep: 2, progress: 74 },
        { delayMs: 9000, color: "amber", agent: "Estrategista", text: "Simulando rebalanceamento de verba e reatribuição de lances", agentStep: 2, progress: 82 },
        { delayMs: 10600, color: "amber", agent: "Estrategista", text: "Definindo ações recomendadas e gatilhos de escala", agentStep: 2, progress: 88 },
        { delayMs: 12200, color: "emerald", agent: "Estrategista → Revisor", text: "Proposta de otimização anexada para revisão de risco", agentStep: 3, progress: 93 },
        { delayMs: 13800, color: "emerald", agent: "Revisor", text: "Checagem de consistência operacional e cobertura em andamento", agentStep: 3, progress: 96 },
      ];
    },
    []
  );

  // ── Run analysis ──

  const runAnalysis = useCallback(async () => {
    setStage("running");
    setReport(null);
    setRecommendations([]);
    setApiError(null);
    setCurrentAgentIndex(0);
    setVisibleLogs([]);
    setProgressPct(8);
    setElapsedSeconds(0);
    setActiveTab("suggestions");

    const templates = generateLogTemplates(activeCount, dailySpend);
    const startTime = Date.now();

    timerRef.current = setInterval(() => {
      setElapsedSeconds(Number(((Date.now() - startTime) / 1000).toFixed(1)));
    }, 100);

    const newTimeouts: ReturnType<typeof setTimeout>[] = [];
    templates.forEach((tpl) => {
      const t = setTimeout(() => {
        const currentElapsed = ((Date.now() - startTime) / 1000).toFixed(1) + "s";
        setVisibleLogs((prev) => [
          ...prev,
          {
            time: currentElapsed,
            color: tpl.color,
            agent: tpl.agent,
            text: tpl.text,
            agentStep: tpl.agentStep,
            progress: tpl.progress,
          },
        ]);
        setCurrentAgentIndex(tpl.agentStep);
        setProgressPct(tpl.progress);
      }, tpl.delayMs);
      newTimeouts.push(t);
    });
    timeoutsRef.current = newTimeouts;

    try {
      const response = await api.post("/sales/ads_agent/run", {
        date: selectedDate,
        target_acos: targetAcos,
        strategy: strategyMode,
      });
      const rawReport = response.data.report ?? response.data.response ?? response.data;

      // Cancel pending intermediate steps
      timeoutsRef.current.forEach((t) => clearTimeout(t));
      timeoutsRef.current = [];

      let parsed: GuilherminaReport;
      if (typeof rawReport === "string") {
        if (rawReport.startsWith("Erro")) {
          throw new Error(rawReport);
        }
        let jsonString = rawReport;
        const match = rawReport.match(/\{[\s\S]*\}/);
        if (match) {
          jsonString = match[0];
        } else {
          jsonString = rawReport.replace(/```json|```/g, "").trim();
        }
        try {
          parsed = JSON.parse(jsonString);
        } catch (parseErr) {
          console.error("JSON.parse error on rawReport:", rawReport);
          throw new Error("A resposta da IA não pôde ser convertida em formato estruturado. Tente novamente.");
        }
      } else {
        parsed = rawReport;
      }

      if (!parsed || !Array.isArray(parsed.analise_individual)) {
        parsed = {
          status_conta: parsed?.status_conta || "Atencao",
          analise_global: parsed?.analise_global || "Análise executada sem produtos suficientes para o dia.",
          analise_individual: Array.isArray(parsed?.analise_individual) ? parsed.analise_individual : [],
        };
      }

      setReport(parsed);
      const recs = buildRecommendations(parsed);
      setRecommendations(recs);

      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      setVisibleLogs((prev) => [
        ...prev,
        {
          time: `${elapsed}s`,
          color: "emerald",
          agent: "Revisor",
          text: `Aprovado! ${parsed.analise_individual.length} produtos analisados com sucesso.`,
          agentStep: 3,
          progress: 100,
        },
      ]);

      if (timerRef.current) clearInterval(timerRef.current);
      setElapsedSeconds(Number(elapsed));
      setCurrentAgentIndex(3);
      setProgressPct(100);
      setStage("completed");
    } catch (err: unknown) {
      console.error("Guilhermina API error:", err);
      timeoutsRef.current.forEach((t) => clearTimeout(t));
      timeoutsRef.current = [];

      const errorMsg = err instanceof Error ? err.message : "Erro desconhecido";
      setApiError(errorMsg);

      if (timerRef.current) clearInterval(timerRef.current);
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
      setVisibleLogs((prev) => [
        ...prev,
        {
          time: `${elapsed}s`,
          color: "amber",
          agent: "Revisor",
          text: `Falha na análise: ${errorMsg}`,
          agentStep: 3,
          progress: 95,
        },
      ]);
      setStage("error");
    }
  }, [activeCount, dailySpend, selectedDate, targetAcos, strategyMode, generateLogTemplates, buildRecommendations]);

  // ── Lifecycle ──

  useEffect(() => {
    if (isOpen) {
      setStage("idle");
      setProgressPct(0);
      setElapsedSeconds(0);
      setCurrentAgentIndex(0);
      setVisibleLogs([]);
      if (availableDatesWithSpend.length > 0) {
        setSelectedDate(availableDatesWithSpend[0].date);
      } else {
        setSelectedDate(getYesterdayStr());
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timeoutsRef.current.forEach((t) => clearTimeout(t));
    };
  }, [isOpen, availableDatesWithSpend]);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [visibleLogs]);

  // ── Download PDF ──

  const handleDownloadPdf = async () => {
    if (!report) return;
    setIsExportingPdf(true);
    const toastId = toast.loading("Gerando PDF nativo...");
    try {
      await exportGuilherminaNativePdf(
        report,
        selectedDate,
        `Guilhermina_Analise_${selectedDate}.pdf`
      );
      toast.success("PDF baixado com sucesso!", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Erro ao gerar PDF.", { id: toastId });
    } finally {
      setIsExportingPdf(false);
    }
  };

  // ── UI Helpers ──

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

  const getStatusDot = (status?: string) => {
    return STATUS_STYLES[status || "Neutro"]?.dot || "bg-zinc-400";
  };

  const filteredRecommendations = useMemo(() => {
    return recommendations.filter((r) => {
      if (searchFilter && !r.name.toLowerCase().includes(searchFilter.toLowerCase())) return false;
      if (decisionFilter !== "all" && r.suggestedDecision !== decisionFilter) return false;
      return true;
    });
  }, [recommendations, searchFilter, decisionFilter]);

  const activeAgent = AGENTS[currentAgentIndex] || AGENTS[0];

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl p-0 bg-card text-foreground border-l border-border flex flex-col h-full shadow-2xl overflow-hidden font-sans"
        showCloseButton={false}
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Guilhermina IA - Auditoria de Ads</SheetTitle>
        </SheetHeader>

        {/* ── 1. HEADER PADRÃO PARETO ── */}
        <div className="px-6 pt-5 pb-4 border-b border-border bg-card shrink-0">
          <div className="flex items-center justify-between gap-3">
            {/* Breadcrumb Contextual */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
              <span>Marketing</span>
              <span className="font-normal opacity-60">↳</span>
              <span>Central de ADS</span>
              <span className="font-normal opacity-60">↳</span>
              <span className="text-foreground font-semibold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                Guilhermina IA
              </span>
            </div>

            {/* Badges & Close Button */}
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-primary/20 bg-primary/10 text-primary">
                Agente Autônomo
              </span>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Hero Title & Subtitle */}
          <div className="mt-2.5 flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground font-display flex items-center gap-2">
                Auditoria & Otimização de Lances
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5 font-normal">
                Análise diária de métricas de Ads, cálculo de ACOS/TACOS e sugestões de escala de campanhas.
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[11px] font-mono text-muted-foreground block">
                {activeCount} {activeCount === 1 ? "SKU ativo" : "SKUs ativos"}
              </span>
              <span className="text-xs font-semibold text-foreground font-mono">
                {formatDisplayDate(selectedDate)}
              </span>
            </div>
          </div>
        </div>

        {/* ── 2. STEPPER DO PIPELINE DE AGENTES (PADRONIZADO) ── */}
        <div className="px-6 py-4 border-b border-border bg-muted/15 shrink-0">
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
                      {isCurrent && (
                        <div
                          className={cn(
                            "absolute inset-0 rounded-xl blur-sm -z-10 animate-pulse",
                            agent.glowColor
                          )}
                        />
                      )}

                      <div
                        className={cn(
                          "w-9 h-9 rounded-xl flex items-center justify-center transition-all duration-200 border shadow-2xs",
                          isCurrent
                            ? cn(agent.activeBg, "scale-105 ring-2 ring-primary/20")
                            : isPast
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                            : "bg-card text-muted-foreground border-border"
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
                      <span className="text-[10px] font-mono font-medium text-muted-foreground uppercase leading-none">
                        {agent.step}. {agent.name}
                      </span>
                      <span className="text-xs font-semibold text-foreground mt-0.5 tracking-tight leading-tight">
                        {agent.role}
                      </span>
                    </div>
                  </div>

                  {/* Connector Line */}
                  {index < AGENTS.length - 1 && (
                    <div className="flex-1 h-[2px] mx-1 bg-border/60 relative overflow-hidden rounded-full min-w-[20px]">
                      <div
                        className={cn(
                          "h-full transition-all duration-300",
                          index < currentAgentIndex || stage === "completed"
                            ? "w-full bg-emerald-500"
                            : index === currentAgentIndex && stage === "running"
                            ? "w-1/2 bg-primary animate-pulse"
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
          {/* ESTADO IDLE: SELETOR DE DATA, PARÂMETROS E ESCOPO */}
          {stage === "idle" && (
            <div className="flex flex-col gap-5 max-w-4xl mx-auto w-full pb-8">
              {/* Alerta de Investimento Zerado com Atalho para Última Data com Dados */}
              {dailySpend === 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
                  <div className="flex items-start sm:items-center gap-2.5 text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5 sm:mt-0" />
                    <span>
                      Nenhum investimento registrado em <strong>{formatDisplayDate(selectedDate)}</strong>.
                      {availableDatesWithSpend.length > 0 && availableDatesWithSpend[0] && (
                        <> Último dia com movimentação: <strong className="font-mono">{formatDisplayDate(availableDatesWithSpend[0].date)}</strong> ({formatCurrency(availableDatesWithSpend[0].spend)}).</>
                      )}
                    </span>
                  </div>
                  {availableDatesWithSpend.length > 0 && availableDatesWithSpend[0] && (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(availableDatesWithSpend[0].date)}
                      className="self-start sm:self-auto shrink-0 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-100 font-semibold text-xs border border-amber-500/30 transition-colors cursor-pointer"
                    >
                      Ir para {formatDisplayDate(availableDatesWithSpend[0].date)}
                    </button>
                  )}
                </div>
              )}

              {/* Card Principal: Configuração de Escopo e Parâmetros */}
              <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <CalendarIcon className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">
                        Escopo da Auditoria de Ads
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Defina o dia base e os parâmetros de inteligência para os 4 agentes Guilhermina.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono font-medium text-foreground bg-muted/60 px-2.5 py-1 rounded-lg border border-border">
                      {validProducts.length} {validProducts.length === 1 ? "SKU no catálogo" : "SKUs no catálogo"}
                    </span>
                    {activeCount > 0 && (
                      <span className="text-xs font-mono font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                        {activeCount} com atividade
                      </span>
                    )}
                  </div>
                </div>

                {/* Seleção de Data & Atalhos */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Data de Referência
                  </label>
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                    {/* Date Navigator */}
                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => navigateDate(-1)}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-border bg-card shadow-2xs transition-colors cursor-pointer"
                        title="Dia anterior"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>

                      <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-3 h-8 rounded-lg bg-muted/40 hover:bg-muted/70 border border-border shadow-2xs transition-colors cursor-pointer"
                          >
                            <CalendarIcon className="w-3.5 h-3.5 text-muted-foreground" />
                            <span className="text-xs font-mono font-semibold text-foreground tabular-nums">
                              {formatDisplayDate(selectedDate)}
                            </span>
                          </button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0 rounded-xl shadow-2xl border-border bg-card" align="start">
                          <Calendar
                            mode="single"
                            selected={selectedDateObj}
                            onSelect={(newDate) => {
                              if (newDate) {
                                setSelectedDate(toApiDate(newDate));
                                setIsCalendarOpen(false);
                              }
                            }}
                            disabled={(date) => date > new Date()}
                            locale={ptBR}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>

                      <button
                        type="button"
                        onClick={() => navigateDate(1)}
                        disabled={selectedDate >= toApiDate(new Date())}
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-border bg-card shadow-2xs disabled:opacity-30 transition-colors cursor-pointer"
                        title="Próximo dia"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Chips de Atalhos Rápidos */}
                    <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => setPresetDate("ontem")}
                        className={cn(
                          "flex-1 sm:flex-none h-8 px-3 text-xs font-semibold rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap",
                          selectedDate === getYesterdayStr()
                            ? "bg-foreground text-background font-semibold"
                            : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                        )}
                      >
                        Ontem
                      </button>
                      <button
                        type="button"
                        onClick={() => setPresetDate("anteontem")}
                        className={cn(
                          "flex-1 sm:flex-none h-8 px-3 text-xs font-semibold rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap",
                          selectedDate === getAnteontemStr()
                            ? "bg-foreground text-background font-semibold"
                            : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                        )}
                      >
                        Anteontem
                      </button>
                      {availableDatesWithSpend.length > 0 && availableDatesWithSpend[0] && (
                        <button
                          type="button"
                          onClick={() => setSelectedDate(availableDatesWithSpend[0].date)}
                          className={cn(
                            "flex-1 sm:flex-none h-8 px-3 text-xs font-semibold rounded-lg shadow-2xs transition-all cursor-pointer whitespace-nowrap",
                            selectedDate === availableDatesWithSpend[0].date
                              ? "bg-foreground text-background font-semibold"
                              : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                          )}
                        >
                          Último com dados ({formatDisplayDate(availableDatesWithSpend[0].date)})
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Parâmetros de Auditoria: ACOS e Diretriz */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-border/60">
                  {/* Meta de ACOS */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                        <Target className="w-3 h-3 text-primary" />
                        Meta de ACOS Alvo
                      </label>
                      <span className="text-xs font-mono font-bold text-foreground">
                        ≤ {targetAcos}.0%
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[8, 10, 12, 15].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setTargetAcos(val)}
                          className={cn(
                            "h-8 text-xs rounded-lg font-mono font-semibold transition-all cursor-pointer",
                            targetAcos === val
                              ? "bg-foreground text-background shadow-2xs"
                              : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                          )}
                        >
                          ≤ {val}%
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Diretriz Estratégica */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <TrendingUp className="w-3 h-3 text-primary" />
                      Diretriz da Otimização
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: "margin" as const, label: "Margem", desc: "Priorizar lucro" },
                        { id: "balanced" as const, label: "Equilibrado", desc: "ACOS balanceado" },
                        { id: "growth" as const, label: "Escala", desc: "Acelerar volume" },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setStrategyMode(mode.id)}
                          className={cn(
                            "h-8 px-2 text-xs rounded-lg font-semibold transition-all cursor-pointer truncate",
                            strategyMode === mode.id
                              ? "bg-foreground text-background shadow-2xs"
                              : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                          )}
                          title={mode.desc}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Mini KPIs do Escopo */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl border border-border bg-card shadow-2xs">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Catálogo Analisado
                  </span>
                  <span className="text-xl font-bold text-foreground font-display tabular-nums mt-0.5 block">
                    {validProducts.length} <span className="text-xs font-normal text-muted-foreground">SKUs</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground mt-0.5 block font-mono">
                    {activeCount} com gasto no dia
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-border bg-card shadow-2xs">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Investimento no Dia
                  </span>
                  <span className="text-xl font-bold text-foreground font-display tabular-nums mt-0.5 block">
                    {formatCurrency(dailySpend)}
                  </span>
                  <span className="text-[11px] text-muted-foreground mt-0.5 block font-mono">
                    {formatDisplayDate(selectedDate)}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-border bg-card shadow-2xs">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Meta de ACOS
                  </span>
                  <span className="text-xl font-bold text-foreground font-display tabular-nums mt-0.5 block">
                    ≤ {targetAcos}.0%
                  </span>
                  <span className="text-[11px] text-muted-foreground mt-0.5 block">
                    teto recomendado
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-border bg-card shadow-2xs">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                    Diretriz Ativa
                  </span>
                  <span className="text-xl font-bold text-foreground font-display tabular-nums mt-0.5 block">
                    {strategyMode === "balanced" ? "Equilibrado" : strategyMode === "growth" ? "Escala" : "Margem"}
                  </span>
                  <span className="text-[11px] text-muted-foreground mt-0.5 block">
                    rebalanceamento IA
                  </span>
                </div>
              </div>

              {/* Lista Prévia dos Produtos no Escopo */}
              <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-2xs flex flex-col">
                <div className="px-5 py-3.5 border-b border-border bg-muted/20 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-foreground flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-muted-foreground" />
                      Produtos & Campanhas no Escopo ({validProducts.length})
                    </h4>
                    <p className="text-[11px] text-muted-foreground">
                      Análise individual de ACOS, conversão e lances para o dia selecionado.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Data: {formatDisplayDate(selectedDate)}
                  </span>
                </div>

                <div className="divide-y divide-border/60 max-h-[280px] overflow-y-auto">
                  {validProducts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      Nenhum produto cadastrado na tabela de Ads.
                    </div>
                  ) : (
                    validProducts.map((p, idx) => {
                      const id = p.id || p.product_sku || p.sku || `p-${idx}`;
                      const name = p.product || p.product_name || p.name || "Produto";
                      const sku = p.sku || p.product_sku || "—";
                      const currentDecision = decisions[id] || p.decision || "Manter";
                      
                      const selectedDays = getGridDaysForDate(p, selectedDate);
                      const itemSpend = selectedDays.reduce((total, d) => total + (d.spent ?? 0), 0);
                      const itemOrders = selectedDays.reduce((total, d) => total + (d.orders_with_ads ?? d.total_orders ?? 0), 0);

                      return (
                        <div
                          key={id}
                          className="px-5 py-2.5 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-foreground truncate block">
                              {name}
                            </span>
                            <span className="text-[10px] font-mono text-muted-foreground">
                              SKU: {sku}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 text-right">
                            <div className="text-right">
                              <span className="font-mono font-semibold text-foreground block">
                                {formatCurrency(itemSpend)}
                              </span>
                              <span className="text-[10px] font-mono text-muted-foreground">
                                {itemOrders} {itemOrders === 1 ? "pedido" : "pedidos"}
                              </span>
                            </div>

                            <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-semibold border shadow-2xs", getDecisionBadge(currentDecision))}>
                              {currentDecision}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Launch CTA Banner */}
              <div className="p-4 rounded-2xl border border-primary/20 bg-primary/5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-foreground">
                      Pronto para iniciar auditoria completa
                    </h4>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Os 4 agentes processarão lances, ACOS alvo de ≤ {targetAcos}% e diretriz {strategyMode === "balanced" ? "equilibrada" : strategyMode === "growth" ? "de escala" : "de margem"}.
                    </p>
                  </div>
                </div>

                <Button
                  onClick={runAnalysis}
                  className="w-full sm:w-auto h-9 px-5 text-xs font-semibold bg-foreground hover:bg-foreground/90 text-background rounded-xl shadow-2xs cursor-pointer gap-2 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Iniciar Auditoria Guilhermina IA
                </Button>
              </div>
            </div>
          )}

          {/* ESTADO RUNNING: MONITOR DE EXECUÇÃO E LOGS */}
          {stage === "running" && (
            <div className="flex flex-col gap-4 flex-1">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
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
                className="flex-1 min-h-[280px] p-4 rounded-xl border border-border bg-muted/20 font-mono text-xs flex flex-col gap-2.5 overflow-y-auto shadow-inner"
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
                        log.color === "purple" && "bg-purple-500",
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

                <div className="flex items-center gap-2 text-muted-foreground text-[11px] animate-pulse mt-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  <span>{activeAgent.name} processando etapa de {activeAgent.role.toLowerCase()}...</span>
                </div>
              </div>
            </div>
          )}

          {/* ESTADO ERROR: ALERTA E RETRY */}
          {stage === "error" && (
            <div className="p-6 my-auto max-w-md mx-auto text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">Falha na execução da análise</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {apiError || "Não foi possível completar a análise. Verifique a conexão com o servidor ou tente novamente."}
              </p>
              <Button
                size="sm"
                onClick={runAnalysis}
                className="mt-2 h-8 gap-1.5 px-3.5 text-xs font-semibold bg-foreground hover:bg-foreground/90 text-background rounded-lg shadow-2xs cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Tentar Novamente
              </Button>
            </div>
          )}

          {/* ESTADO COMPLETED: RESULTADOS E SUGESTÕES */}
          {stage === "completed" && (
            <div className="flex flex-col gap-4 flex-1">
              {/* Top KPIs Executivos */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl border border-border bg-card shadow-2xs">
                  <span className="text-[10px] font-medium text-muted-foreground uppercase">
                    Investimento Auditado
                  </span>
                  <p className="text-base font-bold text-foreground font-display tabular-nums mt-0.5">
                    {formatCurrency(dailySpend)}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {activeCount} SKUs auditados
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-border bg-card shadow-2xs">
                  <span className="text-[10px] font-medium text-muted-foreground uppercase">
                    Status Geral
                  </span>
                  <p className={cn(
                    "text-base font-bold font-display mt-0.5",
                    report?.status_conta === "Positivo" ? "text-emerald-600 dark:text-emerald-400" :
                    report?.status_conta === "Critico" ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"
                  )}>
                    {STATUS_LABELS[report?.status_conta || "Neutro"]}
                  </p>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {recommendations.length} recomendações
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 shadow-2xs">
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 uppercase">
                    Oportunidades de Escala
                  </span>
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 font-display tabular-nums mt-0.5">
                    {recommendations.filter((r) => r.suggestedDecision === "Escalar" || r.suggestedDecision === "Aumentar").length} produtos
                  </p>
                  <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 font-mono">
                    Acelerar lances lucrativos
                  </span>
                </div>

                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 shadow-2xs">
                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase">
                    Cortes & Pausas
                  </span>
                  <p className="text-base font-bold text-amber-600 dark:text-amber-400 font-display tabular-nums mt-0.5">
                    {recommendations.filter((r) => r.suggestedDecision === "Reduzir" || r.suggestedDecision === "Pausar").length} produtos
                  </p>
                  <span className="text-[10px] text-amber-600/80 dark:text-amber-400/80 font-mono">
                    Estancar queima de margem
                  </span>
                </div>
              </div>

              {/* Segmented Tabs */}
              <div className="flex items-center justify-between border-b border-border pt-1">
                <div className="flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab("suggestions")}
                    className={cn(
                      "pb-2 font-semibold border-b-2 transition-colors cursor-pointer",
                      activeTab === "suggestions"
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Sugestões de Ação ({filteredRecommendations.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("summary")}
                    className={cn(
                      "pb-2 font-semibold border-b-2 transition-colors cursor-pointer",
                      activeTab === "summary"
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Diagnóstico Executivo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("logs")}
                    className={cn(
                      "pb-2 font-semibold border-b-2 transition-colors cursor-pointer",
                      activeTab === "logs"
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Logs de Auditoria ({visibleLogs.length})
                  </button>
                </div>

                <span className="text-[11px] font-mono text-muted-foreground pb-2">
                  em {elapsedSeconds.toFixed(1)}s ({formatDisplayDate(selectedDate)})
                </span>
              </div>

              {/* Tab 1: Sugestões */}
              {activeTab === "suggestions" && (
                <div className="flex flex-col gap-3 flex-1">
                  {/* Search & Filter bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 max-w-sm">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                        <input
                          type="text"
                          placeholder="Buscar por produto ou SKU..."
                          value={searchFilter}
                          onChange={(e) => setSearchFilter(e.target.value)}
                          className="h-8 pl-8 pr-3 text-xs w-full rounded-lg border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                        />
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border-border hover:bg-muted/50 rounded-lg cursor-pointer shadow-2xs"
                          >
                            <span>{decisionFilter === "all" ? "Todas Ações" : decisionFilter}</span>
                            <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-36 p-1 bg-card border-border rounded-lg shadow-xl">
                          {["all", "Escalar", "Aumentar", "Manter", "Reduzir", "Pausar"].map((opt) => (
                            <DropdownMenuItem
                              key={opt}
                              onClick={() => setDecisionFilter(opt)}
                              className={cn(
                                "text-xs cursor-pointer rounded-md",
                                decisionFilter === opt && "bg-muted font-semibold text-primary"
                              )}
                            >
                              {opt === "all" ? "Todas Ações" : opt}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <span className="text-[11px] font-mono text-muted-foreground">
                      {filteredRecommendations.length} {filteredRecommendations.length === 1 ? "produto" : "produtos"}
                    </span>
                  </div>

                  {/* Lista de Produtos com Cards Padronizados */}
                  <div className="flex flex-col gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                    {filteredRecommendations.map((rec) => (
                      <div
                        key={rec.id}
                        className="p-3.5 rounded-xl border border-border bg-card hover:border-primary/40 transition-colors shadow-2xs flex flex-col gap-2"
                      >
                        {/* Top Row: Produto, SKU, Decisão Atual -> Sugerida */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={cn("w-2 h-2 rounded-full shrink-0", getStatusDot(rec.status))} />
                            <div className="truncate">
                              <span className="text-xs font-bold text-foreground truncate block">
                                {rec.name}
                              </span>
                              {rec.sku && (
                                <span className="text-[10px] font-mono text-muted-foreground">
                                  SKU: {rec.sku}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-semibold border shadow-2xs opacity-70", getDecisionBadge(rec.currentDecision))}>
                              {rec.currentDecision}
                            </span>
                            <ArrowRight className="w-3 h-3 text-muted-foreground" />
                            <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-bold border shadow-2xs", getDecisionBadge(rec.suggestedDecision))}>
                              {rec.suggestedDecision}
                            </span>
                          </div>
                        </div>

                        {/* Leitura e Ação */}
                        {rec.leitura && (
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {rec.leitura}
                          </p>
                        )}
                        <div className="p-2 rounded-lg bg-muted/30 border border-border/60 text-xs text-foreground/90 flex items-start gap-1.5">
                          <span className="font-bold text-foreground shrink-0">Ação Recomendada:</span>
                          <span>{rec.reason}</span>
                        </div>

                        {/* Métricas Tabulares */}
                        <div className="flex items-center gap-4 pt-1 text-[11px] font-mono text-muted-foreground border-t border-border/40">
                          <span>Gasto: <strong className="text-foreground">{formatCurrency(rec.spend)}</strong></span>
                          <span>Pedidos: <strong className="text-foreground">{rec.orders}</strong></span>
                          <span>ACOS: <strong className="text-primary">{formatPct(rec.acos)}</strong></span>
                          <span>TACOS: <strong className="text-emerald-600 dark:text-emerald-400">{formatPct(rec.tacos)}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 2: Diagnóstico Executivo */}
              {activeTab === "summary" && (
                <div className="flex flex-col gap-4 p-4 rounded-xl border border-border bg-card">
                  {report && (
                    <div className={cn(
                      "p-4 rounded-xl border flex items-start gap-3",
                      report.status_conta === "Critico" && "border-rose-300 bg-rose-500/10",
                      report.status_conta === "Atencao" && "border-amber-300 bg-amber-500/10",
                      report.status_conta === "Positivo" && "border-emerald-300 bg-emerald-500/10",
                      report.status_conta === "Neutro" && "border-border bg-muted/20",
                    )}>
                      {report.status_conta === "Positivo" ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : report.status_conta === "Critico" ? (
                        <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      ) : (
                        <Zap className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                          Status da Conta: {STATUS_LABELS[report.status_conta] || "Neutro"}
                        </h4>
                        <p className="text-xs text-foreground/90 mt-1 leading-relaxed">
                          {report.analise_global}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-lg border border-border bg-muted/20">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase">Total Analisado</span>
                      <p className="text-lg font-bold text-foreground font-display mt-0.5">{recommendations.length}</p>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-muted/20">
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase">Oportunidades de Escala</span>
                      <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 font-display mt-0.5">
                        {recommendations.filter((r) => r.suggestedDecision === "Escalar" || r.suggestedDecision === "Aumentar").length}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-muted/20">
                      <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase">Ajustes & Cortes</span>
                      <p className="text-lg font-bold text-amber-600 dark:text-amber-400 font-display mt-0.5">
                        {recommendations.filter((r) => r.suggestedDecision === "Reduzir" || r.suggestedDecision === "Pausar").length}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Logs */}
              {activeTab === "logs" && (
                <div className="p-4 rounded-xl border border-border bg-muted/20 font-mono text-xs flex flex-col gap-2.5 max-h-[350px] overflow-y-auto">
                  {visibleLogs.map((log, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <span className="text-muted-foreground text-[11px] shrink-0 tabular-nums">
                        {log.time}
                      </span>
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0",
                          log.color === "blue" && "bg-blue-500",
                          log.color === "purple" && "bg-purple-500",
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
        <div className="px-6 py-3.5 border-t border-border bg-muted/20 flex items-center justify-between shrink-0">
          {/* Status Text à Esquerda */}
          <div className="flex items-center gap-2 text-xs">
            {stage === "idle" ? (
              <span className="text-muted-foreground">
                Data selecionada: <strong className="text-foreground font-semibold">{formatDisplayDate(selectedDate)}</strong>
              </span>
            ) : stage === "running" ? (
              <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                <span>Etapa {activeAgent.step}: {activeAgent.name} em execução...</span>
              </div>
            ) : stage === "completed" ? (
              <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>Auditoria concluída com sucesso ({recommendations.length} recomendações)</span>
              </div>
            ) : stage === "error" ? (
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">Falha na execução</span>
            ) : null}
          </div>

          {/* Botões de Ação à Direita */}
          <div className="flex items-center gap-2">
            {stage === "idle" && (
              <Button
                size="sm"
                onClick={runAnalysis}
                className="h-8 gap-1.5 px-3.5 text-xs font-semibold bg-foreground hover:bg-foreground/90 text-background rounded-lg shadow-2xs cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Iniciar Análise
              </Button>
            )}

            {stage === "running" && (
              <Button
                size="sm"
                variant="outline"
                disabled
                className="h-8 gap-1.5 px-3 text-xs font-medium text-muted-foreground rounded-lg"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                Processando...
              </Button>
            )}

            {(stage === "completed" || stage === "error") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStage("idle")}
                  className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border-border hover:bg-muted/50 rounded-lg cursor-pointer shadow-2xs"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Nova Análise
                </Button>

                {stage === "completed" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isExportingPdf}
                      onClick={handleDownloadPdf}
                      className="h-8 gap-1.5 px-3 text-xs font-medium bg-card border-border hover:bg-muted/50 rounded-lg cursor-pointer shadow-2xs"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Baixar PDF
                    </Button>

                    <Button
                      size="sm"
                      onClick={onClose}
                      className="h-8 gap-1.5 px-3.5 text-xs font-semibold bg-foreground hover:bg-foreground/90 text-background rounded-lg shadow-2xs cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Confirmar
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        </div>

      </SheetContent>
    </Sheet>
  );
}
