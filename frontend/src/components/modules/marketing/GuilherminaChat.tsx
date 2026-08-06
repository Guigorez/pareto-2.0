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
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import {
  ChatComposer,
  ChatComposerInput,
  ChatLayout,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
  ChatToolCalls,
} from "@astryxdesign/core/Chat";
import { Avatar } from "@astryxdesign/core/Avatar";
import { HStack, VStack, Layout, LayoutContent, StackItem } from "@astryxdesign/core/Layout";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { Icon } from "@astryxdesign/core/Icon";
import { Text, Heading } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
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
    <VStack gap={8} className="max-w-2xl mx-auto py-2">
      <VStack gap={3}>
        <Heading level={3}>Resumo Geral</Heading>
        <Text>
          O status da conta no período avaliado é classificado como{" "}
          <span className={`font-semibold text-${statusColors[report.status_conta] ?? "slate"}-700`}>
            {statusLabels[report.status_conta] ?? "Neutro"}
          </span>
          .
        </Text>
        <Text type="body" color="secondary" className="leading-relaxed">
          {report.analise_global}
        </Text>

      </VStack>

      <VStack gap={6}>
        <Heading level={3}>Produtos</Heading>

        {report.analise_individual.map((item, idx) => (
          <VStack key={idx} gap={3} className="pb-6 border-b border-slate-200 last:border-0 last:pb-0">
            <Heading level={4}>{item.produto}</Heading>

            {item.metricas && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 my-2">
                {item.metricas.investimento != null && (
                  <VStack gap={1}>
                    <Text type="label" color="secondary" weight="semibold">INVESTIMENTO</Text>
                    <Text>{item.metricas.investimento}</Text>
                  </VStack>
                )}
                {item.metricas.total_pedidos != null && (
                  <VStack gap={1}>
                    <Text type="label" color="secondary" weight="semibold">PEDIDOS</Text>
                    <Text>{item.metricas.total_pedidos}</Text>
                  </VStack>
                )}
                {item.metricas.acos != null && (
                  <VStack gap={1}>
                    <Text type="label" color="secondary" weight="semibold">ACOS</Text>
                    <Text>{item.metricas.acos}%</Text>
                  </VStack>
                )}
                {item.metricas.tacos != null && (
                  <VStack gap={1}>
                    <Text type="label" color="secondary" weight="semibold">TACOS</Text>
                    <Text>{item.metricas.tacos}%</Text>
                  </VStack>
                )}
                {item.metricas.margem != null && (
                  <VStack gap={1}>
                    <Text type="label" color="secondary" weight="semibold">MARGEM</Text>
                    <Text>{item.metricas.margem}%</Text>
                  </VStack>
                )}
                {item.metricas.ctr != null && (
                  <VStack gap={1}>
                    <Text type="label" color="secondary" weight="semibold">CTR</Text>
                    <Text>{item.metricas.ctr}%</Text>
                  </VStack>
                )}
              </div>
            )}

            <Text type="body" className="leading-relaxed">
              {item.leitura}
            </Text>

            {item.acao_sugerida && (
              <VStack gap={1} className="mt-2">
                <Text type="label" weight="semibold">Ação Recomendada</Text>
                <Text color="secondary">{item.acao_sugerida}</Text>
              </VStack>
            )}

            {item.acao_marketing && (
              <VStack gap={1} className="mt-1">
                <Text type="label" weight="semibold">Estratégia de Marketing</Text>
                <Text color="secondary">{item.acao_marketing}</Text>
              </VStack>
            )}
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}

// ── Slash command dropdown ─────────────────────────────────

function CommandSuggestions({
  onSelect,
}: {
  onSelect: (command: string) => void;
}) {
  return (
    <div className="absolute bottom-full left-0 z-20 mb-1 w-64 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-slate-50"
        onClick={() => onSelect("/ads ")}
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-50">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-900">/ads</div>
          <div className="text-[10px] text-slate-500">
            Relatório de Ads por data
          </div>
        </div>
      </button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────

export function GuilherminaChat() {
  const [isRefreshing, setIsRefreshing] = useState(false);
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

  const latestReport = useMemo(() => {
    const reportMsgs = messages.filter(
      (m) => m.role === "assistant" && m.report
    );
    return reportMsgs.at(-1);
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
          const parsed: GuilherminaReport =
            typeof rawReport === "string"
              ? JSON.parse(rawReport.replace(/```json|```/g, "").trim())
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
    <Card className="flex flex-col h-full w-full overflow-hidden">
      <ChatLayout
        density="compact"
        style={{ flex: 1, minHeight: 0 }}
        className="[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
        composer={
          <ChatComposer
            value={message}
            onChange={handleInputChange}
            onSubmit={() => void handleSubmit()}
            placeholder="/ads 05, 06, 07"
            isDisabled={loading}
            style={{ minHeight: 100 }}
            headerActions={
              contextDates.length > 0 ? (
                <HStack gap={1} wrap="wrap">
                  {contextDates.map((date) => (
                    <Token
                      key={date}
                      label={`Ads ${formatContextDate(date)}`}
                      size="sm"
                      color="purple"
                    />
                  ))}
                </HStack>
              ) : undefined
            }
            input={
              <ChatComposerInput
                value={message}
                onChange={handleInputChange}
                placeholder="/ads 05, 06, 07"
                maxRows={3}
                style={{ minHeight: 44 }}
              />
            }
            footerActions={
              <HStack gap={1} vAlign="center">
                <Button
                  label="Adicionar contexto"
                  variant="ghost"
                  size="sm"
                  isIconOnly
                  icon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setMessage("/ads ");
                    setShowCommands(false);
                  }}
                />
              </HStack>
            }
            sendActions={
              <HStack gap={1} vAlign="center">
                <Button
                  label="Guilhermina 1.5"
                  variant="ghost"
                  size="sm"
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  endContent={<ChevronDown className="h-3.5 w-3.5" />}
                />
              </HStack>
            }
          />
        }
      >
        {/* Command suggestions (absolute positioned) */}
        {showCommands && <CommandSuggestions onSelect={handleCommandSelect} />}

        <ChatMessageList className="[&>div>div[aria-hidden]]:!hidden">
          {messages.map((msg) => (
            <ChatMessage
              key={msg.id}
              sender={msg.role}
              avatar={
                msg.role === "assistant" ? (
                  <Avatar name="Guilhermina" src="/guilhermina-avatar.png" size="md" />
                ) : undefined
              }
            >
            {msg.isLoading ? (
              <ChatMessageBubble variant="ghost">
                <HStack gap={2} vAlign="center">
                  <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                  <span>{msg.content}</span>
                </HStack>
              </ChatMessageBubble>
            ) : msg.content ? (
              <ChatMessageBubble variant={msg.role === "assistant" ? "ghost" : "filled"}>
                {msg.content}
              </ChatMessageBubble>
            ) : null}
            
            {msg.report && !msg.isLoading && (
              <VStack gap={4} className="mt-2 mb-3">
                <Text type="body" color="secondary" className="leading-relaxed text-sm">
                  O status da conta no período avaliado é classificado como{" "}
                  <span className={`font-semibold text-${statusColors[msg.report.status_conta] ?? "slate"}-700`}>
                    {statusLabels[msg.report.status_conta] ?? "Neutro"}
                  </span>
                  . {msg.report.analise_global}
                </Text>

                <div className="w-full max-w-sm rounded-md border border-slate-200 overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 font-medium text-slate-700">Produto</th>
                        <th className="px-3 py-2 font-medium text-slate-700 w-16 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {msg.report.analise_individual.map((item, idx) => {
                        const icon = item.status === "Positivo" ? "✅" : item.status === "Atencao" ? "⚠️" : item.status === "Critico" ? "🔴" : "⚪";
                        return (
                          <tr key={idx}>
                            <td className="px-3 py-2 text-slate-700">{item.produto}</td>
                            <td className="px-3 py-2 text-center" title={item.status}>{icon}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </VStack>
            )}

            {msg.report && (
              <ClickableCard
                label="Abrir relatório"
                onClick={() => setActiveReportId(msg.id)}
                variant="muted"
                padding={3}
                className="mt-2 w-full max-w-sm"
              >
                <HStack gap={3} vAlign="center" width="100%">
                  <Icon icon={FileText} size="md" color="secondary" />
                  <StackItem size="fill">
                    <VStack gap={0}>
                      <Text type="label" weight="semibold">
                        {`Relatório de Ads: ${msg.date ? formatContextDate(msg.date) : ""}`}
                      </Text>
                      <Text type="supporting" color="secondary">
                        Documento
                      </Text>
                    </VStack>
                  </StackItem>
                  <Icon icon={ChevronRight} size="sm" color="secondary" />
                </HStack>
              </ClickableCard>
            )}
            
            {/* Actions on reports */}
            {msg.report && !msg.isLoading && (
              <HStack gap={1} wrap="wrap" className="mt-2">
                <Button
                  label="Baixar PDF"
                  variant="secondary"
                  size="sm"
                  onClick={() => void downloadPdf(msg.id)}
                />
                <Button
                  label="Mandar para o WhatsApp"
                  variant="secondary"
                  size="sm"
                  isLoading={dispatching}
                  onClick={() => void dispatchToWhatsApp(msg.id)}
                />
              </HStack>
            )}

            {/* Hidden container strictly for PDF rendering without dialog interference */}
            {msg.report && (
              <div style={{ position: "absolute", top: "-9999px", left: "-9999px" }}>
                <div
                  id={`report-print-${msg.id}`}
                  style={{ width: 800, padding: 32, background: "white" }}
                >
                  <ReportCard report={msg.report} date={msg.date} />
                </div>
              </div>
            )}
          </ChatMessage>
          ))}
        </ChatMessageList>
      </ChatLayout>

      <Dialog
        isOpen={activeReportId !== null}
        onOpenChange={(open) => !open && setActiveReportId(null)}
        purpose="info"
        variant="standard"
        width={800}
      >
        <Layout
          header={
            <DialogHeader
              title={`Relatório de Ads: ${activeReportId ? formatContextDate(messages.find((m) => m.id === activeReportId)?.date || "") : ""}`}
              subtitle="Documento"
              hasDivider
              onOpenChange={(open) => !open && setActiveReportId(null)}
            />
          }
          content={
            <LayoutContent padding={4}>
              {activeReportId && messages.find((m) => m.id === activeReportId)?.report && (
                <ReportCard
                  report={messages.find((m) => m.id === activeReportId)!.report!}
                  date={messages.find((m) => m.id === activeReportId)?.date || ""}
                />
              )}
            </LayoutContent>
          }
        />
      </Dialog>
    </Card>
  );
}
