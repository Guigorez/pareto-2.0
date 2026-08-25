"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Plus,
  Reply,
  Send,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import api from "@/services/api";
import { toast } from "sonner";

// ── Types ─────────────────────────────────────────────────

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

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  report?: GuilherminaReport;
  date?: string;
  isLoading?: boolean;
}

// ── Date parsing ──────────────────────────────────────────

function toApiDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatContextDate(dateStr: string): string {
  const [, month, day] = dateStr.split("-");
  return `${day}/${month}`;
}

/**
 * Parses flexible date inputs from a `/ads` command.
 *
 * Supported formats:
 *   "/ads 05, 06, 07"           → days of current month
 *   "/ads 05-07"                → range of days (inclusive)
 *   "/ads 05/08, 06/08"         → specific day/month
 *   "/ads ontem"                → yesterday
 *   "/ads hoje"                 → today
 *   "/ads 05, 06, 07 desse mes" → days of current month (explicit)
 */
function parseDatesFromCommand(input: string): string[] {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Remove the "/ads" prefix and trim
  const args = input.replace(/^\/ads\s*/i, "").trim().toLowerCase();

  if (!args) return [];

  // Handle "ontem"
  if (args.includes("ontem")) {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    return [toApiDate(yesterday)];
  }

  // Handle "hoje"
  if (args.includes("hoje")) {
    return [toApiDate(now)];
  }

  // Clean up common natural language
  const cleaned = args
    .replace(/\b(desse|deste|do|de|mes|mês|atual|corrente)\b/gi, "")
    .trim();

  const dates: string[] = [];

  // Split by comma or space
  const parts = cleaned.split(/[,\s]+/).filter(Boolean);

  for (const part of parts) {
    // Handle range: "05-07" or "05 a 07"
    const rangeMatch = part.match(/^(\d{1,2})\s*[-a]\s*(\d{1,2})$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      for (let day = start; day <= end; day++) {
        const d = new Date(currentYear, currentMonth, day);
        dates.push(toApiDate(d));
      }
      continue;
    }

    // Handle "dd/mm" format
    const dmMatch = part.match(/^(\d{1,2})\/(\d{1,2})$/);
    if (dmMatch) {
      const day = parseInt(dmMatch[1], 10);
      const month = parseInt(dmMatch[2], 10) - 1;
      const d = new Date(currentYear, month, day);
      dates.push(toApiDate(d));
      continue;
    }

    // Handle plain day number
    const dayMatch = part.match(/^(\d{1,2})$/);
    if (dayMatch) {
      const day = parseInt(dayMatch[1], 10);
      if (day >= 1 && day <= 31) {
        const d = new Date(currentYear, currentMonth, day);
        dates.push(toApiDate(d));
      }
    }
  }

  // Deduplicate and sort
  return [...new Set(dates)].sort();
}

// ── Status config ─────────────────────────────────────────

const STATUS_STYLES: Record<string, { bg: string; text: string; border: string; dot: string }> = {
  Critico: { bg: "bg-rose-50", text: "text-rose-700", border: "border-rose-200", dot: "bg-rose-500" },
  Atencao: { bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", dot: "bg-amber-500" },
  Positivo: { bg: "bg-emerald-50", text: "text-emerald-700", border: "border-emerald-200", dot: "bg-emerald-500" },
  Neutro: { bg: "bg-slate-50", text: "text-slate-600", border: "border-slate-200", dot: "bg-slate-400" },
};

const statusLabels: Record<string, string> = {
  Critico: "Crítico",
  Atencao: "Atenção",
  Positivo: "Positivo",
  Neutro: "Neutro",
};

const statusColors: Record<string, "rose" | "amber" | "emerald" | "slate"> = {
  Critico: "rose",
  Atencao: "amber",
  Positivo: "emerald",
  Neutro: "slate",
};

// ── Report card (Document Layout) ─────────────────────────

function ReportCard({ report, date }: { report: GuilherminaReport; date?: string }) {
  return (
    <div className="flex flex-col gap-8 max-w-2xl mx-auto py-2">
      <div className="flex flex-col gap-3">
        <h3 className="text-xl font-semibold tracking-tight">Resumo Geral</h3>
        <p className="text-sm">
          O status da conta no período avaliado é classificado como{" "}
          <span className={`font-semibold text-${statusColors[report.status_conta] ?? "slate"}-700`}>
            {statusLabels[report.status_conta] ?? "Neutro"}
          </span>
          .
        </p>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {report.analise_global}
        </p>
      </div>

      <div className="flex flex-col gap-6">
        <h3 className="text-xl font-semibold tracking-tight">Produtos</h3>

        {report.analise_individual.map((item, idx) => (
          <div key={idx} className="flex flex-col gap-3 pb-6 border-b border-border last:border-0 last:pb-0">
            <h4 className="text-base font-semibold">{item.produto}</h4>

            {item.metricas && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 my-2">
                {item.metricas.investimento != null && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">INVESTIMENTO</span>
                    <span className="text-sm">{item.metricas.investimento}</span>
                  </div>
                )}
                {item.metricas.total_pedidos != null && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">PEDIDOS</span>
                    <span className="text-sm">{item.metricas.total_pedidos}</span>
                  </div>
                )}
                {item.metricas.acos != null && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">ACOS</span>
                    <span className="text-sm">{item.metricas.acos}%</span>
                  </div>
                )}
                {item.metricas.tacos != null && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">TACOS</span>
                    <span className="text-sm">{item.metricas.tacos}%</span>
                  </div>
                )}
                {item.metricas.margem != null && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">MARGEM</span>
                    <span className="text-sm">{item.metricas.margem}%</span>
                  </div>
                )}
                {item.metricas.ctr != null && (
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-muted-foreground uppercase">CTR</span>
                    <span className="text-sm">{item.metricas.ctr}%</span>
                  </div>
                )}
              </div>
            )}

            <p className="text-sm leading-relaxed">
              {item.leitura}
            </p>

            {item.acao_sugerida && (
              <div className="flex flex-col gap-1 mt-2">
                <span className="text-sm font-semibold">Ação Recomendada</span>
                <span className="text-sm text-muted-foreground">{item.acao_sugerida}</span>
              </div>
            )}

            {item.acao_marketing && (
              <div className="flex flex-col gap-1 mt-1">
                <span className="text-sm font-semibold">Estratégia de Marketing</span>
                <span className="text-sm text-muted-foreground">{item.acao_marketing}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Slash command dropdown ─────────────────────────────────

function CommandSuggestions({
  onSelect,
}: {
  onSelect: (command: string) => void;
}) {
  return (
    <div className="absolute bottom-full left-0 z-20 mb-1 w-64 rounded-lg border bg-background p-1 shadow-lg">
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
        onClick={() => onSelect("/ads ")}
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-50">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        </div>
        <div>
          <div className="text-xs font-semibold">/ads</div>
          <div className="text-[10px] text-muted-foreground">
            Relatório de Ads por data
          </div>
        </div>
      </button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────

export function GuilherminaChat() {
  const [activeReportId, setActiveReportId] = useState<string | null>(null);

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Olá! Como posso ajudar você hoje? Estou pronta para analisar seus dados de Ads e responder suas perguntas.",
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [showCommands, setShowCommands] = useState(false);

  const contextDates = useMemo(() => {
    const reportMsgs = messages.filter((m) => m.role === "assistant" && m.date);
    return reportMsgs.map((m) => m.date!);
  }, [messages]);

  const handleSubmit = useCallback(async () => {
    const trimmed = message.trim();
    if (!trimmed || loading) return;

    setMessage("");

    // Check if it's a /ads command
    if (trimmed.toLowerCase().startsWith("/ads")) {
      const dates = parseDatesFromCommand(trimmed);

      if (dates.length === 0) {
        setMessages((prev) => [
          ...prev,
          {
            id: `user-${Date.now()}`,
            role: "user",
            content: trimmed,
          },
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            content:
              'Não consegui identificar as datas. Tente algo como:\n• /ads 05, 06, 07\n• /ads ontem\n• /ads 01-05',
          },
        ]);
        return;
      }

      // Add user message
      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: "user",
          content: trimmed,
        },
      ]);

      setLoading(true);

      // Process each date sequentially
      for (const dateStr of dates) {
        const loadingId = `loading-${dateStr}-${Date.now()}`;

        setMessages((prev) => [
          ...prev,
          {
            id: loadingId,
            role: "assistant",
            content: `Analisando Ads de ${formatContextDate(dateStr)}...`,
            date: dateStr,
            isLoading: true,
          },
        ]);

        try {
          const response = await api.post("/sales/ads_agent/run", {
            date: dateStr,
          });
          const rawReport =
            response.data.report ?? response.data.response ?? response.data;
          
          let jsonString = rawReport;
          if (typeof rawReport === "string") {
            const match = rawReport.match(/\{[\s\S]*\}/);
            if (match) {
              jsonString = match[0];
            } else {
              jsonString = rawReport.replace(/```json|```/g, "").trim();
            }
          }

          const parsed: GuilherminaReport =
            typeof rawReport === "string"
              ? JSON.parse(jsonString)
              : rawReport;

          setMessages((prev) =>
            prev.map((m) =>
              m.id === loadingId
                ? {
                    ...m,
                    content: `Análise de ${formatContextDate(dateStr)} concluída.`,
                    report: parsed,
                    isLoading: false,
                  }
                : m
            )
          );
        } catch (err) {
          console.error(err);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === loadingId
                ? {
                    ...m,
                    content: `Erro ao analisar ${formatContextDate(dateStr)}. Tente novamente.`,
                    isLoading: false,
                  }
                : m
            )
          );
        }
      }

      setLoading(false);
      return;
    }

    // Non-command message — just acknowledge for now
    setMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, role: "user", content: trimmed },
      {
        id: `ack-${Date.now()}`,
        role: "assistant",
        content:
          'Use /ads seguido das datas para gerar relatórios. Ex: "/ads 05, 06, 07"',
      },
    ]);
  }, [message, loading]);

  const downloadPdf = async (msgId: string) => {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg?.report) return;
    const toastId = toast.loading("Gerando PDF...");
    try {
      const reportEl = document.getElementById(`report-print-${msgId}`);
      if (reportEl) {
        const htmlToImage = await import("html-to-image");
        const { jsPDF } = await import("jspdf/dist/jspdf.es.min.js" as any);
        const imgData = await htmlToImage.toPng(reportEl, {
          quality: 1,
          pixelRatio: 2,
          backgroundColor: "#ffffff",
        });
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "px",
          format: [reportEl.offsetWidth * 2, reportEl.offsetHeight * 2],
        });
        pdf.addImage(
          imgData,
          "PNG",
          0,
          0,
          reportEl.offsetWidth * 2,
          reportEl.offsetHeight * 2
        );
        pdf.save(
          `Guilhermina_Analise_${msg.date ?? "report"}.pdf`
        );
        toast.success("PDF baixado!", { id: toastId });
      } else {
        toast.error("Relatório não encontrado na tela.", { id: toastId });
      }
    } catch (err) {
      console.error(err);
      toast.error("Erro ao gerar PDF.", { id: toastId });
    }
  };

  const dispatchToWhatsApp = async (msgId: string) => {
    const msg = messages.find((m) => m.id === msgId);
    if (!msg?.report) return;
    const toastId = toast.loading("Enviando relatório para o WhatsApp...");

    let excel_b64 = null;
    try {
      excel_b64 = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => resolve(null), 1500); // Se não estiver na página de Ads, ignora e envia sem Excel
        window.dispatchEvent(
          new CustomEvent("request-ads-excel", {
            detail: {
              callback: (b64: string) => {
                clearTimeout(timeout);
                resolve(b64);
              },
            },
          })
        );
      });
    } catch (e) {
      console.warn("Nao foi possivel obter o Excel silenciosamente.", e);
    }

    setDispatching(true);
    try {
      await api.post("/sales/ads_agent/dispatch", {
        target_date: msg.date,
        report: msg.report,
        excel_b64: excel_b64,
      });
      toast.success("Relatório enviado para o WhatsApp!", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("Erro ao enviar para o WhatsApp.", { id: toastId });
    } finally {
      setDispatching(false);
    }
  };

  const handleInputChange = useCallback((value: string) => {
    setMessage(value);
    setShowCommands(value === "/");
  }, []);

  const handleCommandSelect = useCallback((cmd: string) => {
    setMessage(cmd);
    setShowCommands(false);
  }, []);

  return (
    <div className="flex flex-col h-full w-full overflow-hidden border border-border rounded-lg bg-card shadow-2xs">
      {/* Header */}
      <div className="px-6 py-3.5 border-b border-border bg-muted/20 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <Avatar className="h-7 w-7 border border-border">
            <AvatarImage src="/guilhermina-avatar.png" alt="Guilhermina" />
            <AvatarFallback className="text-xs font-bold bg-muted text-foreground">G</AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">Guilhermina AI</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <p className="text-[10px] text-muted-foreground">Assistente de Ads e Otimizações</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col flex-1 min-h-0 bg-background relative [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        
        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "justify-end" : ""}`}>
              {msg.role === "assistant" && (
                <Avatar className="h-8 w-8 mt-0.5 shrink-0 border border-border">
                  <AvatarImage src="/guilhermina-avatar.png" alt="Guilhermina" />
                  <AvatarFallback className="text-xs font-bold bg-muted text-foreground">G</AvatarFallback>
                </Avatar>
              )}
              
              <div className={`flex flex-col gap-2 max-w-[80%] ${msg.role === "user" ? "items-end" : ""}`}>
                {msg.isLoading ? (
                  <div className="bg-muted/50 rounded-lg p-3 text-sm flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                    <span>{msg.content}</span>
                  </div>
                ) : msg.content ? (
                  <div
                    className={`rounded-lg p-3 text-sm ${
                      msg.role === "assistant" ? "bg-muted/50 text-foreground" : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {msg.content}
                  </div>
                ) : null}

                {msg.report && !msg.isLoading && (
                  <div className="flex flex-col gap-4 mt-2 mb-3">
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      O status da conta no período avaliado é classificado como{" "}
                      <span className={`font-semibold text-${statusColors[msg.report.status_conta] ?? "slate"}-700`}>
                        {statusLabels[msg.report.status_conta] ?? "Neutro"}
                      </span>
                      . {msg.report.analise_global}
                    </p>

                    <div className="w-full max-w-sm rounded-md border overflow-hidden">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-muted border-b">
                          <tr>
                            <th className="px-3 py-2 font-medium text-muted-foreground">Produto</th>
                            <th className="px-3 py-2 font-medium text-muted-foreground w-16 text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y bg-card">
                          {msg.report.analise_individual.map((item, idx) => {
                            const icon =
                              item.status === "Positivo" ? "✅" : item.status === "Atencao" ? "⚠️" : item.status === "Critico" ? "🔴" : "⚪";
                            return (
                              <tr key={idx}>
                                <td className="px-3 py-2">{item.produto}</td>
                                <td className="px-3 py-2 text-center" title={item.status}>
                                  {icon}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {msg.report && (
                  <div
                    onClick={() => setActiveReportId(msg.id)}
                    className="flex items-center gap-3 w-full max-w-sm p-3 rounded-md border bg-muted/30 hover:bg-muted/50 cursor-pointer transition-colors mt-2"
                  >
                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                    <div className="flex-1 flex flex-col min-w-0">
                      <span className="text-sm font-medium truncate">
                        {`Relatório de Ads: ${msg.date ? formatContextDate(msg.date) : ""}`}
                      </span>
                      <span className="text-xs text-muted-foreground">Documento</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </div>
                )}

                {msg.report && !msg.isLoading && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    <Button variant="secondary" size="sm" onClick={() => void downloadPdf(msg.id)}>
                      Baixar PDF
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={dispatching}
                      onClick={() => void dispatchToWhatsApp(msg.id)}
                    >
                      {dispatching && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                      Mandar para o WhatsApp
                    </Button>
                  </div>
                )}

                {/* Hidden print container */}
                {msg.report && (
                  <div style={{ position: "absolute", top: "-9999px", left: "-9999px" }}>
                    <div id={`report-print-${msg.id}`} style={{ width: 800, padding: 32, background: "white", color: "black" }}>
                      <ReportCard report={msg.report} date={msg.date} />
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Composer Area */}
        <div className="relative p-4 border-t bg-background">
          {showCommands && (
            <div className="absolute bottom-full left-4 mb-2">
              <CommandSuggestions onSelect={handleCommandSelect} />
            </div>
          )}

          {contextDates.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2">
              {contextDates.map((date) => (
                <Badge key={date} variant="secondary" className="text-xs font-normal px-2 py-0.5">
                  Ads {formatContextDate(date)}
                </Badge>
              ))}
            </div>
          )}

          <div className="flex flex-col border rounded-md focus-within:ring-1 focus-within:ring-ring bg-background overflow-hidden">
            <textarea
              value={message}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="/ads 05, 06, 07"
              disabled={loading}
              className="w-full min-h-[44px] max-h-[120px] resize-none p-3 bg-transparent outline-none text-sm placeholder:text-muted-foreground"
              rows={1}
            />
            <div className="flex items-center justify-between p-2 bg-muted/20">
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setMessage("/ads ");
                    setShowCommands(false);
                  }}
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" className="h-8 gap-1 text-muted-foreground hover:text-foreground">
                  <Sparkles className="h-3.5 w-3.5" />
                  Guilhermina 1.5
                  <ChevronDown className="h-3.5 w-3.5 opacity-50" />
                </Button>
              </div>
              <Button
                size="icon"
                className="h-8 w-8"
                disabled={loading || !message.trim()}
                onClick={() => void handleSubmit()}
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Report Dialog */}
      <Dialog
        open={activeReportId !== null}
        onOpenChange={(open) => !open && setActiveReportId(null)}
      >
        <DialogContent className="max-w-[800px] max-h-[85vh] overflow-y-auto p-0">
          <DialogHeader className="p-6 border-b sticky top-0 bg-background z-10">
            <DialogTitle>
              Relatório de Ads: {activeReportId ? formatContextDate(messages.find((m) => m.id === activeReportId)?.date || "") : ""}
            </DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">Documento</p>
          </DialogHeader>
          <div className="p-6">
            {activeReportId && messages.find((m) => m.id === activeReportId)?.report && (
              <ReportCard
                report={messages.find((m) => m.id === activeReportId)!.report!}
                date={messages.find((m) => m.id === activeReportId)?.date || ""}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
