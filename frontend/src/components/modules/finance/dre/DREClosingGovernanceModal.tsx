"use client";

import { Textarea } from "@/components/ui/textarea"
import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { TagBadge } from "@/components/ui/tag-badge";
import { formatCurrency } from "@/lib/utils";
import {
  useDREPeriodClosing,
  useSubmitDREReview,
  useDecideDREReview,
  usePresentDRE,
} from "@/hooks/use-dre";
import {
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Send,
  RotateCcw,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";

interface DREClosingGovernanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: number;
  month: number;
}

export function DREClosingGovernanceModal({
  open,
  onOpenChange,
  year,
  month,
}: DREClosingGovernanceModalProps) {
  const [notes, setNotes] = useState("");
  const [activeAction, setActiveAction] = useState<
    "submit" | "approve" | "changes" | "reopen" | "present" | null
  >(null);

  const { data: closing, isLoading } = useDREPeriodClosing(year, month, open);

  const submitMutation = useSubmitDREReview();
  const decideMutation = useDecideDREReview();
  const presentMutation = usePresentDRE();

  const monthNames = [
    "",
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];

  const currentStatus = closing?.status || "draft";

  const handleExecute = async () => {
    try {
      if (activeAction === "submit") {
        await submitMutation.mutateAsync({
          year,
          month,
          payload: { notes: notes.trim() || undefined },
        });
      } else if (
        activeAction === "approve" ||
        activeAction === "changes" ||
        activeAction === "reopen"
      ) {
        const decisionMap = {
          approve: "approve" as const,
          changes: "changes_requested" as const,
          reopen: "reopen" as const,
        };
        await decideMutation.mutateAsync({
          year,
          month,
          payload: {
            decision: decisionMap[activeAction],
            notes: notes.trim() || undefined,
          },
        });
      } else if (activeAction === "present") {
        await presentMutation.mutateAsync({
          year,
          month,
          payload: { notes: notes.trim() || undefined },
        });
      }
      setNotes("");
      setActiveAction(null);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { detail?: string } }; message?: string };
      alert(e?.response?.data?.detail || e?.message || "Erro ao atualizar fechamento.");
    }
  };

  const isPending =
    submitMutation.isPending || decideMutation.isPending || presentMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base font-semibold">
              Fechamento & Governança — {monthNames[month]} / {year}
            </DialogTitle>
            <TagBadge color={currentStatus === "approved" ? "#10b981" : "#6366f1"}>
              {currentStatus}
            </TagBadge>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Acompanhe o ciclo de validação oficial, auditoria e aprovação supervisory deste DRE mensal.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Spinner size="sm" variant="primary" />
            <span>Carregando dados de fechamento...</span>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Snapshots gravados */}
            {closing?.net_revenue_snapshot != null && (
              <div className="card-surface-elevated grid grid-cols-3 gap-2 p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] text-xs">
                <div>
                  <span className="text-[10px] text-muted-foreground">Rec. Líquida Gravada</span>
                  <div className="font-mono tabular-nums font-bold mt-0.5">
                    {formatCurrency(Number(closing.net_revenue_snapshot))}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Lucro Gravado</span>
                  <div className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatCurrency(Number(closing.net_profit_snapshot))}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Margem Gravada</span>
                  <div className="font-mono tabular-nums font-bold mt-0.5">
                    {Number(closing.margin_snapshot).toFixed(1)}%
                  </div>
                </div>
              </div>
            )}

            {/* Histórico do ciclo */}
            {(closing?.submitted_by || closing?.reviewed_by || closing?.presented_by) && (
              <div className="card-surface-elevated space-y-2 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] p-3 text-xs">
                {closing?.submitted_by && (
                  <div>
                    <span className="text-muted-foreground text-[11px]">Submetido por:</span>{" "}
                    <strong className="text-foreground">{closing.submitted_by_name || closing.submitted_by}</strong>
                    {closing.submitted_at && (
                      <span className="text-muted-foreground text-[10px] block font-mono tabular-nums">
                        {new Date(closing.submitted_at).toLocaleString("pt-BR")}
                      </span>
                    )}
                  </div>
                )}

                {closing?.reviewed_by && (
                  <div>
                    <span className="text-muted-foreground text-[11px]">Revisado por:</span>{" "}
                    <strong className="text-foreground">{closing.reviewed_by_name || closing.reviewed_by}</strong>
                    {closing.review_decision && (
                      <span className="text-indigo-600 dark:text-indigo-400 font-medium ml-1">
                        ({closing.review_decision})
                      </span>
                    )}
                    {closing.review_notes && (
                      <p className="italic text-muted-foreground text-[11px] mt-0.5">
                        &ldquo;{closing.review_notes}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {closing?.presented_by && (
                  <div>
                    <span className="text-muted-foreground text-[11px]">Apresentado por:</span>{" "}
                    <strong className="text-foreground">{closing.presented_by_name || closing.presented_by}</strong>
                  </div>
                )}
              </div>
            )}

            {/* Ações disponíveis de acordo com o status atual */}
            <div className="pt-2">
              <span className="text-[11px] font-semibold text-foreground block mb-2">
                Ações de Transição de Estado:
              </span>

              <div className="flex flex-wrap gap-2">
                {(currentStatus === "draft" || currentStatus === "changes_requested") && (
                  <Button
                    size="sm"
                    variant={activeAction === "submit" ? "default" : "outline"}
                    className="text-xs h-8 gap-1.5"
                    onClick={() => setActiveAction("submit")}
                  >
                    <Send className="w-3 h-3" />
                    Submeter para Revisão
                  </Button>
                )}

                {currentStatus === "in_review" && (
                  <>
                    <Button
                      size="sm"
                      variant={activeAction === "approve" ? "default" : "outline"}
                      className="text-xs h-8 gap-1.5"
                      onClick={() => setActiveAction("approve")}
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                      Aprovar DRE
                    </Button>
                    <Button
                      size="sm"
                      variant={activeAction === "changes" ? "default" : "outline"}
                      className="text-xs h-8 gap-1.5 text-rose-600 dark:text-rose-400 hover:text-rose-700"
                      onClick={() => setActiveAction("changes")}
                    >
                      <AlertCircle className="w-3 h-3" />
                      Pedir Ajustes
                    </Button>
                  </>
                )}

                {currentStatus === "approved" && (
                  <>
                    <Button
                      size="sm"
                      variant={activeAction === "present" ? "default" : "outline"}
                      className="text-xs h-8 gap-1.5"
                      onClick={() => setActiveAction("present")}
                    >
                      <ShieldCheck className="w-3 h-3 text-indigo-500" />
                      Marcar Apresentado
                    </Button>
                    <Button
                      size="sm"
                      variant={activeAction === "reopen" ? "default" : "outline"}
                      className="text-xs h-8 gap-1.5"
                      onClick={() => setActiveAction("reopen")}
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reabrir Período
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Campo de notas quando uma ação está selecionada */}
            {activeAction && (
              <div className="space-y-1.5 pt-2">
                <label className="text-xs font-medium text-foreground">
                  Notas da Ação ({activeAction}):
                </label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Descreva o parecer contábil, conferências ou motivo da solicitação..."
                  className="w-full h-20 p-2 text-xs border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg bg-zinc-50/70 dark:bg-[#18181b] focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
            className="text-xs"
          >
            Fechar
          </Button>

          {activeAction && (
            <Button
              variant="default"
              size="sm"
              onClick={handleExecute}
              disabled={isPending}
              className="text-xs"
            >
              {isPending ? "Processando..." : "Confirmar Ação"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
