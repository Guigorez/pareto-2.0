"use client";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Download,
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
  Play,
  Clock,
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
  grid: any[];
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

// ── Constants ─────────────────────────────────────────────

const AGENTS = [
  {
    id: "triage",
    name: "Triagem",
    role: "COLETA",
    icon: Filter,
    color: "blue",
    activeBg: "bg-[#2563EB] text-white shadow-[0_4px_16px_rgba(37,99,235,0.35)]",
    glowColor: "bg-blue-400/30",
    completedBg: "bg-[#EBF2FE] text-[#2563EB]",
    checkBadge: "bg-[#2563EB]",
    thumbColor: "bg-[#2563EB]",
  },
  {
    id: "analyst",
    name: "Analista",
    role: "AUDITORIA",
    icon: TrendingUp,
    color: "purple",
    activeBg: "bg-[#7C3AED] text-white shadow-[0_4px_16px_rgba(124,58,237,0.35)]",
    glowColor: "bg-purple-400/30",
    completedBg: "bg-[#F3E8FF] text-[#7C3AED]",
    checkBadge: "bg-[#7C3AED]",
    thumbColor: "bg-[#7C3AED]",
  },
  {
    id: "strategist",
    name: "Estrategista",
    role: "LANCES",
    icon: Target,
    color: "amber",
    activeBg: "bg-[#F97316] text-white shadow-[0_4px_16px_rgba(249,115,22,0.35)]",
    glowColor: "bg-amber-400/30",
    completedBg: "bg-[#FFEDD5] text-[#EA580C]",
    checkBadge: "bg-[#EA580C]",
    thumbColor: "bg-[#F97316]",
  },
  {
    id: "reviewer",
    name: "Revisor",
    role: "APROVAÇÃO",
    icon: ShieldCheck,
    color: "emerald",
    activeBg: "bg-[#059669] text-white shadow-[0_4px_16px_rgba(5,150,105,0.35)]",
    glowColor: "bg-emerald-400/30",
    completedBg: "bg-[#D1FAE5] text-[#059669]",
    checkBadge: "bg-[#059669]",
    thumbColor: "bg-[#059669]",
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

const STATUS_COLORS: Record<string, "rose" | "amber" | "emerald" | "slate"> = {
  Critico: "rose",
  Atencao: "amber",
  Positivo: "emerald",
  Neutro: "slate",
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
  const cleaned = val.replace(/[^\d.,\-]/g, "").replace(",", ".");
  return parseFloat(cleaned) || 0;
}

// ── Main Component ────────────────────────────────────────

export function AiDecisionSuggestionsModal({
  isOpen,
  onClose,
  grid,
}: AiDecisionSuggestionsModalProps) {
  const { decisions, setProductDecision } = useProductDecisions();
  const [activeTab, setActiveTab] = useState<"suggestions" | "summary" | "logs">("suggestions");
  const [searchFilter, setSearchFilter] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [isExportingPdf, setIsExportingPdf] = useState(false);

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

  // ── Date navigation (single source of truth) ──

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
          return (
            insightLower.includes(name) ||
            name.includes(insightLower) ||
            insightLower.includes(sku) ||
            sku.includes(insightLower)
          );
        });

        const id = matched?.id || `ai-${idx}`;
        const sku = matched?.sku || matched?.product_sku || "";
        const currentDecision = matched
          ? decisions[matched.id] || matched.decision || "Manter"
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
  // ── Compute Active SKUs and Spend with actual metrics on the selectedDate ──

  const { activeCount, dailySpend } = useMemo(() => {
    if (!grid || !Array.isArray(grid) || !selectedDate) {
      return { activeCount: 0, dailySpend: 0 };
    }

    const validProducts = grid.filter(
      (p) => p && !p.__isGroupHeader && !p.isDailyRowContainer
    );

    let count = 0;
    let spend = 0;

    validProducts.forEach((p) => {
      let hasData = false;

      // 1. Check originalRow marketplaces (Astryx table structure)
      if (p.originalRow?.marketplaces && Array.isArray(p.originalRow.marketplaces)) {
        p.originalRow.marketplaces.forEach((m: any) => {
          if (m.days && Array.isArray(m.days)) {
            const d = m.days.find((day: any) => day.date === selectedDate);
            if (d) {
              const itemSpent = d.spent || 0;
              spend += itemSpent;
              if (
                itemSpent > 0 ||
                (d.orders_with_ads || 0) > 0 ||
                (d.total_orders || 0) > 0 ||
                (d.budget || 0) > 0 ||
                (d.impressions || 0) > 0 ||
                (d.clicks || 0) > 0 ||
                (d.revenue || 0) > 0 ||
                (d.items_sold || 0) > 0 ||
                (d.add_to_cart || 0) > 0
              ) {
                hasData = true;
              }
            }
          }
        });
      }
      // 2. Check direct days array on product (standard weekly grid)
      else if (p.days && Array.isArray(p.days)) {
        const d = p.days.find((day: any) => day.date === selectedDate);
        if (d) {
          const itemSpent = d.spent || 0;
          spend += itemSpent;
          if (
            itemSpent > 0 ||
            (d.orders_with_ads || 0) > 0 ||
            (d.total_orders || 0) > 0 ||
            (d.budget || 0) > 0 ||
            (d.impressions || 0) > 0 ||
            (d.clicks || 0) > 0 ||
            (d.revenue || 0) > 0 ||
            (d.items_sold || 0) > 0 ||
            (d.add_to_cart || 0) > 0
          ) {
            hasData = true;
          }
        }
      }
      // 3. Check direct marketplaces array on product
      else if (p.marketplaces && Array.isArray(p.marketplaces)) {
        p.marketplaces.forEach((m: any) => {
          if (m.days && Array.isArray(m.days)) {
            const d = m.days.find((day: any) => day.date === selectedDate);
            if (d) {
              const itemSpent = d.spent || 0;
              spend += itemSpent;
              if (
                itemSpent > 0 ||
                (d.orders_with_ads || 0) > 0 ||
                (d.total_orders || 0) > 0 ||
                (d.budget || 0) > 0 ||
                (d.impressions || 0) > 0 ||
                (d.clicks || 0) > 0 ||
                (d.revenue || 0) > 0 ||
                (d.items_sold || 0) > 0 ||
                (d.add_to_cart || 0) > 0
              ) {
                hasData = true;
              }
            }
          }
        });
      }
      // 4. Check if single row item has date matching selectedDate
      else if (p.date === selectedDate) {
        const itemSpent = p.spent || 0;
        spend += itemSpent;
        if (
          itemSpent > 0 ||
          (p.ads || 0) > 0 ||
          (p.total || 0) > 0 ||
          (p.budget || 0) > 0
        ) {
          hasData = true;
        }
      }

      if (hasData) {
        count++;
      }
    });

    return { activeCount: count, dailySpend: spend };
  }, [grid, selectedDate]);

  // ── Agent log template script ──

  const generateLogTemplates = useCallback(
    (productCount: number, spendAmount: number): AgentLogTemplate[] => {
      return [
        { delayMs: 400, color: "blue", agent: "Triagem", text: `Iniciando varredura de dados (${productCount} SKUs ativos)`, agentStep: 0, progress: 15 },
        { delayMs: 1500, color: "blue", agent: "Triagem", text: `Normalização de métricas concluída (${formatCurrency(spendAmount)})`, agentStep: 0, progress: 28 },
        { delayMs: 2700, color: "purple", agent: "Triagem → Analista", text: "Handoff enviado para auditoria de ACOS e margem", agentStep: 1, progress: 40 },
        { delayMs: 4200, color: "purple", agent: "Analista", text: "Calculando elasticidade e retorno de investimento por campanha", agentStep: 1, progress: 52 },
        { delayMs: 5800, color: "purple", agent: "Analista", text: "Cruzando dados com metas de preço e teto de verba", agentStep: 1, progress: 64 },
        { delayMs: 7400, color: "amber", agent: "Analista → Estrategista", text: "Diagnóstico consolidado anexado para planejamento", agentStep: 2, progress: 74 },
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
      const response = await api.post("/sales/ads_agent/run", { date: selectedDate });
      const rawReport = response.data.report ?? response.data.response ?? response.data;

      // Cancel pending intermediate steps
      timeoutsRef.current.forEach((t) => clearTimeout(t));
      timeoutsRef.current = [];

      let parsed: GuilherminaReport;
      if (typeof rawReport === "string") {
        let jsonString = rawReport;
        const match = rawReport.match(/\{[\s\S]*\}/);
        if (match) {
          jsonString = match[0];
        } else {
          jsonString = rawReport.replace(/```json|```/g, "").trim();
        }
        parsed = JSON.parse(jsonString);
      } else {
        parsed = rawReport;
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
    } catch (err: any) {
      console.error("Guilhermina API error:", err);
      // Cancel pending intermediate steps
      timeoutsRef.current.forEach((t) => clearTimeout(t));
      timeoutsRef.current = [];

      const errorMsg = err?.response?.data?.detail || err?.message || "Erro desconhecido";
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
  }, [grid, selectedDate, generateLogTemplates, buildRecommendations]);

  // ── Lifecycle: Reset to idle when modal opens ──

  useEffect(() => {
    if (isOpen) {
      setStage("idle");
      setProgressPct(0);
      setElapsedSeconds(0);
      setCurrentAgentIndex(0);
      setVisibleLogs([]);
      setSelectedDate(getYesterdayStr());
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timeoutsRef.current.forEach((t) => clearTimeout(t));
    };
  }, [isOpen]);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [visibleLogs]);

  // ── Actions ──

  const handleApply = () => {
    let appliedCount = 0;
    recommendations.forEach((r) => {
      if (r.suggestedDecision) {
        setProductDecision(r.id, r.suggestedDecision);
        appliedCount++;
      }
    });
    toast.success(`Decisões aplicadas! ${appliedCount} sugestões da Guilhermina foram gravadas na tabela.`);
    onClose();
  };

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
      case "Escalar": return "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800";
      case "Aumentar": return "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800";
      case "Manter": return "bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-800";
      case "Pausar": return "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800";
      case "Reduzir": return "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800";
      default: return "bg-muted text-muted-foreground border-border";
    }
  };

  const getStatusDot = (status?: string) => {
    return STATUS_STYLES[status || "Neutro"]?.dot || "bg-slate-400";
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
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        showCloseButton={false}
        className="max-w-4xl sm:max-w-4xl w-full bg-background border-0 rounded-[28px] shadow-2xl px-4 pt-[15px] pb-0 overflow-hidden text-foreground"
      >
        <DialogTitle className="sr-only">Sugestões de IA - Guilhermina</DialogTitle>
        
        {/* Outer Header: Guilhermina IA + Close Button */}
        <div className="flex items-center justify-between pt-1 pb-[10px] px-6">
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Guilhermina IA
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Inner White Card */}
        <div className="bg-card rounded-[22px] border border-border shadow-xs overflow-hidden flex flex-col">
          
          {/* Section 1: Clean TASK Banner */}
          <div className="px-6 py-3 flex items-center justify-between border-b border-border/80 dark:border-zinc-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold tracking-wider text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground uppercase shrink-0">
                TASK
              </span>
              <span className="text-xs font-semibold text-foreground truncate">
                Analisar Ads e gerar relatório com sugestões
              </span>
            </div>

            <span className="text-[10px] font-mono text-muted-foreground shrink-0 ml-2">
              run_ads_agent
            </span>
          </div>

          {/* Section 2: 4 Agent Nodes & Progress Bar */}
          <div className="px-6 pt-6 pb-5 flex flex-col items-center gap-5">
            {/* 4 Agent Nodes */}
            <div className="grid grid-cols-4 gap-4 w-full text-center">
              {AGENTS.map((agent, index) => {
                const Icon = agent.icon;
                const isPast = (currentAgentIndex > index && stage !== "idle") || stage === "completed";
                const isCurrent = currentAgentIndex === index && stage === "running";

                return (
                  <div key={agent.id} className="flex flex-col items-center">
                    <div className="relative">
                      {/* Active glowing aura halo */}
                      {isCurrent && (
                        <div className={cn("absolute inset-0 rounded-2xl blur-md -z-10 scale-125 animate-pulse", agent.glowColor)} />
                      )}

                      <div
                        className={cn(
                          "w-13 h-13 rounded-2xl flex items-center justify-center transition-all duration-300",
                          isCurrent
                            ? cn(agent.activeBg, "scale-105")
                            : isPast
                            ? agent.completedBg
                            : "bg-muted/70 text-muted-foreground border border-border/60"
                        )}
                      >
                        <Icon className="w-5 h-5 stroke-[2.2]" />
                      </div>

                      {/* Small Checkmark Badge */}
                      {isPast && (
                        <div
                          className={cn(
                            "absolute -top-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center text-white text-[9px] shadow-xs",
                            agent.checkBadge
                          )}
                        >
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </div>

                    <span className="text-xs font-semibold text-foreground mt-2 tracking-tight">
                      {agent.name}
                    </span>
                    <span className="text-[9px] font-mono tracking-widest text-muted-foreground uppercase mt-0.5">
                      {agent.role}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Progress Bar with Moving Thumb Slider */}
            <div className="w-5/6 relative flex items-center py-1">
              <div className="h-1 w-full bg-muted rounded-full overflow-hidden flex">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 via-purple-500 via-amber-500 to-emerald-500 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* Scrubber thumb circle with matching active agent color */}
              {stage === "running" && (
                <div
                  className={cn(
                    "absolute w-3 h-3 rounded-full ring-2 ring-white shadow-sm transition-all duration-300 -translate-x-1.5",
                    activeAgent.thumbColor
                  )}
                  style={{ left: `${progressPct}%` }}
                />
              )}
            </div>
          </div>

          {/* Section 3: IDLE State — SELETOR ÚNICO E INTEGRADO DE DATA */}
          {stage === "idle" && (
            <div className="px-6 py-5 flex flex-col gap-4 border-t border-border/80 dark:border-zinc-800 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                  Selecione a Data da Análise
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">
                  {activeCount} {activeCount === 1 ? "SKU na conta" : "SKUs na conta"}
                </span>
              </div>

              {/* Linha com Data Principal + Navegador + Atalhos Rápidos */}
              <div className="flex items-center justify-between gap-3 bg-card p-2.5 rounded-xl border border-border shadow-2xs">
                {/* Seletor com Setas + Popover de Calendário */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigateDate(-1)}
                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-border bg-card shadow-2xs cursor-pointer transition-colors"
                    title="Dia anterior"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        className="flex items-center gap-1.5 px-3 h-7 rounded-lg bg-muted/40 hover:bg-muted/70 border border-border shadow-2xs cursor-pointer transition-colors"
                        title="Abrir calendário"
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
                    className="h-7 w-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50 border border-border bg-card shadow-2xs disabled:opacity-30 cursor-pointer transition-colors"
                    title="Próximo dia"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Chips Rápidos Padronizados com o Sistema */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPresetDate("ontem")}
                    className={cn(
                      "h-7 px-3 text-xs font-semibold rounded-lg shadow-2xs transition-all cursor-pointer",
                      selectedDate === getYesterdayStr()
                        ? "bg-zinc-900 text-white hover:bg-zinc-800"
                        : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40 font-medium"
                    )}
                  >
                    Ontem
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresetDate("anteontem")}
                    className={cn(
                      "h-7 px-3 text-xs font-semibold rounded-lg shadow-2xs transition-all cursor-pointer",
                      selectedDate === getAnteontemStr()
                        ? "bg-zinc-900 text-white hover:bg-zinc-800"
                        : "bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-muted/40 font-medium"
                    )}
                  >
                    Anteontem
                  </button>
                </div>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                A Guilhermina irá auditar ACOS, TACOS, margem e carrinhos para o dia <strong className="text-foreground">{formatDisplayDate(selectedDate)}</strong> e sugerir ações de escala ou corte para cada campanha.
              </p>
            </div>
          )}

          {/* Section 3: Live Running Logs View */}
          {stage === "running" && (
            <div className="px-6 py-4 flex flex-col gap-3 border-t border-dashed border-border dark:border-zinc-800">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold tracking-wider text-[10px] uppercase text-muted-foreground">
                  HANDOFF LOG
                </span>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {elapsedSeconds.toFixed(1)}s decorridos
                </span>
              </div>

              {/* Direct clean log stream */}
              <div
                ref={logContainerRef}
                className="h-44 overflow-y-auto font-mono text-xs flex flex-col gap-2.5 pr-1 scrollbar-thin"
              >
                {visibleLogs.map((log, index) => (
                  <div key={index} className="flex items-start gap-2.5 animate-fadeIn">
                    <span className="text-muted-foreground font-mono text-[11px] shrink-0 w-8 tabular-nums">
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
                    <div className="flex-1 text-muted-foreground leading-snug break-words">
                      <strong className="font-semibold text-foreground">
                        {log.agent}{" "}
                      </strong>
                      {log.text}
                    </div>
                  </div>
                ))}

                <div className="flex items-center gap-2 text-muted-foreground text-[11px] animate-pulse mt-0.5">
                  <span className="w-8" />
                  <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", activeAgent.thumbColor)} />
                  <span>{activeAgent.name} em processamento...</span>
                </div>
              </div>
            </div>
          )}

          {/* Error State */}
          {stage === "error" && (
            <div className="px-6 py-6 flex flex-col gap-3 items-center text-center border-t border-dashed border-border">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">Erro na análise</h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  {apiError || "Não foi possível completar a análise. Tente novamente."}
                </p>
              </div>
              <Button
                size="sm"
                onClick={runAnalysis}
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg shadow-2xs cursor-pointer mt-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Tentar Novamente
              </Button>
            </div>
          )}

          {/* Completed Results View */}
          {stage === "completed" && (
            <div className="flex flex-col border-t border-border/80 dark:border-zinc-800">
              {/* Minimal Tabs */}
              <div className="px-6 border-b border-border flex items-center justify-between gap-2 bg-muted/20">
                <div className="flex items-center gap-4 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setActiveTab("suggestions")}
                    className={cn(
                      "py-2.5 border-b-2 transition-colors cursor-pointer",
                      activeTab === "suggestions"
                        ? "border-primary text-foreground font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Sugestões ({recommendations.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("summary")}
                    className={cn(
                      "py-2.5 border-b-2 transition-colors cursor-pointer",
                      activeTab === "summary"
                        ? "border-primary text-foreground font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Resumo Executivo
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("logs")}
                    className={cn(
                      "py-2.5 border-b-2 transition-colors cursor-pointer",
                      activeTab === "logs"
                        ? "border-primary text-foreground font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Logs
                  </button>
                </div>
              </div>

              {/* Tab 1: Suggestions */}
              {activeTab === "suggestions" && (
                <div className="p-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1">
                      <div className="relative flex-1 max-w-xs">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                        <input
                          type="text"
                          placeholder="Buscar produto..."
                          value={searchFilter}
                          onChange={(e) => setSearchFilter(e.target.value)}
                          className="h-8 pl-8 pr-3 text-xs w-full rounded-lg border border-border bg-white dark:bg-zinc-900 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                        />
                      </div>

                      {/* Standard DropdownMenu for Decision Filter */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1.5 px-3 text-xs font-medium text-foreground bg-white dark:bg-zinc-900 border border-border hover:bg-muted/40 shadow-2xs rounded-lg"
                          >
                            <span>{decisionFilter === "all" ? "Todas Decisões" : decisionFilter}</span>
                            <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-36 p-1 bg-card border border-border rounded-lg shadow-xl">
                          {["all", "Escalar", "Aumentar", "Manter", "Reduzir", "Pausar"].map((opt) => (
                            <DropdownMenuItem
                              key={opt}
                              onClick={() => setDecisionFilter(opt)}
                              className={cn(
                                "flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium cursor-pointer rounded-md",
                                decisionFilter === opt && "bg-muted font-semibold text-primary"
                              )}
                            >
                              {opt === "all" ? "Todas Decisões" : opt}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <span className="text-[11px] font-mono text-muted-foreground">
                      {filteredRecommendations.length} {filteredRecommendations.length === 1 ? "sugestão" : "sugestões"}
                    </span>
                  </div>

                  <div className="max-h-[320px] overflow-y-auto divide-y divide-border/60 pr-1">
                    {filteredRecommendations.map((rec) => (
                      <div
                        key={rec.id}
                        className="py-3 px-1 flex flex-col gap-1 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={cn("w-2 h-2 rounded-full shrink-0", getStatusDot(rec.status))} />
                            <span className="text-xs font-semibold text-foreground truncate">
                              {rec.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={cn("inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shadow-2xs opacity-70", getDecisionBadge(rec.currentDecision))}>
                              {rec.currentDecision}
                            </span>
                            <ArrowRight className="w-3 h-3 text-muted-foreground" />
                            <span className={cn("inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border shadow-2xs", getDecisionBadge(rec.suggestedDecision))}>
                              {rec.suggestedDecision}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                          {rec.leitura}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5 italic">
                          <span className="font-semibold not-italic text-foreground">Ação: </span>{rec.reason}
                        </p>
                        <div className="flex items-center gap-3 mt-1 text-[10px] font-mono text-muted-foreground">
                          <span>Gasto: <strong className="text-foreground">{formatCurrency(rec.spend)}</strong></span>
                          <span>Pedidos: <strong className="text-foreground">{rec.orders}</strong></span>
                          <span>ACOS: <strong className="text-blue-600 dark:text-blue-400">{formatPct(rec.acos)}</strong></span>
                          <span>TACOS: <strong className="text-emerald-600 dark:text-emerald-400">{formatPct(rec.tacos)}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 2: Executive Summary */}
              {activeTab === "summary" && (
                <div className="p-5 flex flex-col gap-3.5 text-xs leading-relaxed text-foreground max-h-[320px] overflow-y-auto">
                  {report && (
                    <div className={cn(
                      "p-3 border rounded-xl flex items-center gap-3",
                      STATUS_STYLES[report.status_conta]?.bg || "bg-muted/40",
                      report.status_conta === "Critico" && "border-rose-200 dark:border-rose-900",
                      report.status_conta === "Atencao" && "border-amber-200 dark:border-amber-900",
                      report.status_conta === "Positivo" && "border-emerald-200 dark:border-emerald-900",
                      report.status_conta === "Neutro" && "border-border",
                    )}>
                      <div className={cn(
                        "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                        report.status_conta === "Critico" && "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400",
                        report.status_conta === "Atencao" && "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400",
                        report.status_conta === "Positivo" && "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400",
                        report.status_conta === "Neutro" && "bg-muted text-muted-foreground",
                      )}>
                        {report.status_conta === "Positivo" ? <CheckCircle2 className="w-4 h-4" /> : report.status_conta === "Critico" ? <AlertTriangle className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                      </div>
                      <div>
                        <h4 className="font-semibold text-foreground">
                          Status da Conta: {STATUS_LABELS[report.status_conta] || "Neutro"}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {report.analise_global}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="p-2.5 rounded-lg border border-border bg-card shadow-2xs">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase">Produtos</span>
                      <p className="text-base font-bold text-foreground mt-0.5">{recommendations.length}</p>
                    </div>
                    <div className="p-2.5 rounded-lg border border-border bg-card shadow-2xs">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase">Escala</span>
                      <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {recommendations.filter((r) => r.suggestedDecision === "Escalar" || r.suggestedDecision === "Aumentar").length}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-lg border border-border bg-card shadow-2xs">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase">Ajustes</span>
                      <p className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                        {recommendations.filter((r) => r.suggestedDecision === "Reduzir" || r.suggestedDecision === "Pausar").length}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: Completed Logs */}
              {activeTab === "logs" && (
                <div className="p-4 max-h-[320px] overflow-y-auto font-mono text-xs flex flex-col gap-2">
                  {visibleLogs.map((log, index) => (
                    <div key={index} className="flex items-start gap-2.5">
                      <span className="text-muted-foreground text-[11px] shrink-0 w-8 tabular-nums">{log.time}</span>
                      <span
                        className={cn(
                          "w-1.5 h-1.5 rounded-full mt-1.5 shrink-0",
                          log.color === "blue" && "bg-blue-500",
                          log.color === "purple" && "bg-purple-500",
                          log.color === "amber" && "bg-amber-500",
                          log.color === "emerald" && "bg-emerald-500"
                        )}
                      />
                      <div className="text-foreground/80 break-words">
                        <strong className="font-semibold text-foreground">{log.agent} </strong>
                        {log.text}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Outer Footer: Status on the left, action buttons on the right */}
        <div className="py-3 px-6 flex items-center justify-between">
          {/* Status text */}
          <div className="flex items-center gap-1.5 text-xs leading-none">
            {stage === "idle" ? (
              <span className="text-muted-foreground font-medium">
                Data selecionada: <strong className="text-foreground font-semibold">{formatDisplayDate(selectedDate)}</strong>
              </span>
            ) : stage === "running" ? (
              <>
                <span className="font-semibold text-amber-600 dark:text-amber-400">
                  {activeAgent.name}
                </span>
                <span className="text-muted-foreground truncate max-w-[180px]">
                  · processando etapa...
                </span>
              </>
            ) : stage === "completed" ? (
              <>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Aprovado
                </span>
                <span className="text-muted-foreground font-mono text-[11px]">
                  em {elapsedSeconds.toFixed(1)}s ({formatDisplayDate(selectedDate)})
                </span>
              </>
            ) : stage === "error" ? (
              <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">Falha na execução</span>
            ) : null}
          </div>

          {/* Action buttons (Exact Standard App Button Style) */}
          <div className="flex items-center gap-2">
            {stage === "idle" && (
              <Button
                size="sm"
                onClick={runAnalysis}
                className="h-8 gap-1.5 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg shadow-2xs cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Iniciar Análise
              </Button>
            )}

            {stage === "running" && (
              <div className="h-8 px-3 text-xs font-medium text-muted-foreground bg-card border border-border rounded-lg flex items-center gap-2 select-none shadow-2xs">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                <span>Processando...</span>
              </div>
            )}

            {(stage === "completed" || stage === "error") && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStage("idle")}
                  className="h-8 gap-1.5 px-3 text-xs font-medium bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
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
                      className="h-8 gap-1.5 px-3 text-xs font-medium bg-white border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Baixar PDF
                    </Button>

                    <Button
                      size="sm"
                      onClick={onClose}
                      className="h-8 gap-1.5 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 rounded-lg shadow-2xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmar
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        </div>

      </DialogContent>
    </Dialog>
  );
}
