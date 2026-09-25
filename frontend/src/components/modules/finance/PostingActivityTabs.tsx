"use client";

import React, { useState } from "react";
import { format, parseISO, isBefore, isToday, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
    ShieldCheck,
    MessageSquare,
    User,
    TrendingUp,
    CheckCircle2,
    Calendar,
    Send,
    Trash2,
    Loader2,
    Repeat,
} from "lucide-react";
import { toast } from "sonner";
import { SegmentedControl, type SegmentedItem } from "@/components/ui/segmented-control";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUserContext } from "@/context/UserContext";
import {
    usePostingComments,
    useCreatePostingComment,
    useDeletePostingComment,
    usePostingAudit,
} from "@/hooks/use-finance";
import { FinancialPosting } from "@/types/finance";
import { cn } from "@/lib/utils";

export type ActivityTabType = "timeline" | "audit" | "comments";

const ACTIVITY_TAB_OPTIONS: SegmentedItem<ActivityTabType>[] = [
    { id: "timeline", label: "Linha do Tempo" },
    { id: "audit", label: "Auditoria" },
    { id: "comments", label: "Comentários" },
];

interface DraftData {
    amount?: string | number;
    dueDate?: string;
    competenceDate?: string;
    title?: string;
    beneficiary?: string;
    isRecurrent?: boolean;
    recurrencePeriod?: string;
    recurrenceCount?: number | string;
}

interface PostingActivityTabsProps {
    postingId?: number | null;
    posting?: FinancialPosting | null;
    draftData?: DraftData;
    initialObservation?: string;
    onObservationChange?: (val: string) => void;
    className?: string;
    defaultTab?: ActivityTabType;
}

export function PostingActivityTabs({
    postingId,
    posting,
    draftData,
    initialObservation,
    onObservationChange,
    className,
    defaultTab = "timeline",
}: PostingActivityTabsProps) {
    const [currentTab, setCurrentTab] = useState<ActivityTabType>(defaultTab);
    const [commentText, setCommentText] = useState("");
    const { currentUser } = useUserContext();

    // Backend queries and mutations
    const { data: comments = [], isLoading: isLoadingComments } = usePostingComments(postingId);
    const { data: auditEvents = [], isLoading: isLoadingAudit } = usePostingAudit(postingId);
    const { mutateAsync: createComment, isPending: isSubmittingComment } = useCreatePostingComment();
    const { mutateAsync: deleteComment, isPending: isDeletingComment } = useDeletePostingComment();

    const handleSendComment = async () => {
        if (!commentText.trim()) return;
        if (!postingId) {
            if (onObservationChange) {
                onObservationChange(commentText.trim());
                toast.success("Observação salva como rascunho inicial!");
            }
            return;
        }

        try {
            await createComment({ postingId, content: commentText.trim() });
            setCommentText("");
            toast.success("Comentário adicionado!");
        } catch {
            toast.error("Erro ao enviar comentário.");
        }
    };

    const handleDeleteComment = async (commentId: number) => {
        if (!postingId) return;
        try {
            await deleteComment({ postingId, commentId });
            toast.success("Comentário removido!");
        } catch {
            toast.error("Erro ao excluir comentário.");
        }
    };

    // Date and status helpers
    const effectiveDueDate = posting?.due_date || draftData?.dueDate;
    const effectiveCompetence = posting?.competence_date || (draftData?.competenceDate ? `${draftData.competenceDate}-01` : null);
    const isPaid = posting?.status === "paid";

    return (
        <div className={cn("rounded-xl border border-border bg-card p-4 space-y-4", className)}>
            {/* 1. Header com SegmentedControl */}
            <SegmentedControl<ActivityTabType>
                size="sm"
                fullWidth
                layoutId={`posting-activity-tabs-${postingId ?? "new"}`}
                value={currentTab}
                onChange={setCurrentTab}
                items={ACTIVITY_TAB_OPTIONS}
            />

            {/* 2. Conteúdo da Aba: LINHA DO TEMPO */}
            {currentTab === "timeline" && (
                <div className="space-y-3.5 text-xs">
                    {/* Item 1: Criação */}
                    <div className="flex items-start gap-3">
                        <div className="size-6 rounded-lg border border-border bg-muted/30 text-foreground flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                            <User className="size-3 text-primary" />
                        </div>
                        <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                                <span>Lançamento Criado no Sistema</span>
                                <span className="text-muted-foreground font-normal">
                                    · {posting ? (posting.beneficiary ? `Para ${posting.beneficiary}` : "Registrado") : (currentUser?.name ? currentUser.name : "Você")}
                                </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                                {posting?.created_at
                                    ? format(parseISO(posting.created_at), "dd MMM, yyyy • HH:mm", { locale: ptBR })
                                    : format(new Date(), "dd MMM, yyyy • HH:mm", { locale: ptBR })}
                            </div>
                        </div>
                    </div>

                    {/* Item 2: Impacto no Fluxo de Caixa / Competência */}
                    <div className="flex items-start gap-3">
                        <div className="size-6 rounded-lg border border-border bg-muted/30 text-foreground flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                            <TrendingUp className="size-3 text-emerald-500" />
                        </div>
                        <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                                <span>Impacto no Fluxo de Caixa</span>
                                <span className="text-muted-foreground font-normal">· Previsão Contábil DRE</span>
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">
                                {effectiveCompetence
                                    ? `Mês de Competência: ${effectiveCompetence.substring(0, 7)}`
                                    : "Mês de Competência: Não definido"}
                            </div>
                        </div>
                    </div>

                    {/* Item 2.5: Recorrência Contratada */}
                    {draftData?.isRecurrent && (
                        <div className="flex items-start gap-3">
                            <div className="size-6 rounded-lg border border-border bg-muted/30 text-foreground flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                                <Repeat className="size-3 text-indigo-500" />
                            </div>
                            <div className="space-y-0.5 min-w-0 flex-1">
                                <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                                    <span>Lançamento Recorrente</span>
                                    <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-500/10 px-1.5 py-0.2 rounded">
                                        Ativo
                                    </span>
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono">
                                    Ciclo {draftData?.recurrencePeriod || "mensal"}
                                    {draftData?.recurrenceCount ? ` · ${draftData.recurrenceCount} parcelas/ciclos` : ""}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Item 3: Vencimento */}
                    {effectiveDueDate && (
                        <div className="flex items-start gap-3">
                            <div className="size-6 rounded-lg border border-border bg-muted/30 text-foreground flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                                <Calendar className="size-3 text-amber-500" />
                            </div>
                            <div className="space-y-0.5 min-w-0 flex-1">
                                <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                                    <span>Vencimento Programado</span>
                                    {isPaid ? (
                                        <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.2 rounded">
                                            Liquidado
                                        </span>
                                    ) : (
                                        (() => {
                                            const d = new Date(effectiveDueDate + "T00:00:00");
                                            const today = new Date();
                                            today.setHours(0, 0, 0, 0);
                                            if (isBefore(d, today)) {
                                                const diff = differenceInDays(today, d);
                                                return (
                                                    <span className="text-[10px] font-semibold text-rose-600 bg-rose-500/10 px-1.5 py-0.2 rounded">
                                                        Atrasado ({diff}d)
                                                    </span>
                                                );
                                            }
                                            if (isToday(d)) {
                                                return (
                                                    <span className="text-[10px] font-semibold text-amber-600 bg-amber-500/10 px-1.5 py-0.2 rounded">
                                                        Vence Hoje
                                                    </span>
                                                );
                                            }
                                            return (
                                                <span className="text-[10px] font-semibold text-blue-600 bg-blue-500/10 px-1.5 py-0.2 rounded">
                                                    Em dia
                                                </span>
                                            );
                                        })()
                                    )}
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono">
                                    {format(new Date(effectiveDueDate + "T00:00:00"), "dd 'de' MMMM, yyyy", { locale: ptBR })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Item 4: Liquidação Confirmada */}
                    {isPaid && (
                        <div className="flex items-start gap-3">
                            <div className="size-6 rounded-lg border border-border bg-emerald-500/10 text-emerald-600 flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                                <CheckCircle2 className="size-3.5" />
                            </div>
                            <div className="space-y-0.5 min-w-0 flex-1">
                                <div className="font-semibold text-foreground flex items-center gap-1.5 flex-wrap">
                                    <span>Pagamento Liquidado</span>
                                    <span className="text-muted-foreground font-normal">
                                        · {posting?.payment_method ? `Via ${posting.payment_method.toUpperCase()}` : "Tesouraria"}
                                    </span>
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono">
                                    {posting?.payment_date
                                        ? format(new Date(posting.payment_date + "T00:00:00"), "dd MMM, yyyy", { locale: ptBR })
                                        : "Data de baixa confirmada"}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* 3. Conteúdo da Aba: AUDITORIA */}
            {currentTab === "audit" && (
                <div className="space-y-3 text-xs">
                    {!postingId ? (
                        <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-1.5">
                            <div className="flex items-center gap-2 text-foreground font-semibold">
                                <ShieldCheck className="size-4 text-primary" />
                                <span>Trilha de Auditoria Ativa</span>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-relaxed">
                                Este lançamento terá registro imutável com carimbo de tempo, usuário autenticado e snapshot contábil assim que for gravado no sistema.
                            </p>
                        </div>
                    ) : isLoadingAudit ? (
                        <div className="py-6 flex items-center justify-center gap-2 text-muted-foreground">
                            <Loader2 className="size-4 animate-spin text-primary" />
                            <span className="text-[11px]">Carregando trilha de auditoria...</span>
                        </div>
                    ) : auditEvents.length === 0 ? (
                        <div className="py-4 text-center space-y-1 text-muted-foreground">
                            <ShieldCheck className="size-5 mx-auto text-muted-foreground/60 mb-1" />
                            <p className="font-medium text-foreground">Lançamento em estado original</p>
                            <p className="text-[11px] text-muted-foreground">
                                Nenhuma alteração registrada após a criação inicial.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                            {auditEvents.map((event) => {
                                const actionLabels: Record<string, string> = {
                                    "finance.posting_created": "Lançamento criado",
                                    "finance.posting_updated": "Lançamento atualizado",
                                    "finance.posting_deleted": "Lançamento excluído",
                                    "finance.posting_comment_created": "Comentário adicionado",
                                };

                                return (
                                    <div
                                        key={event.id}
                                        className="p-2.5 rounded-lg border border-border bg-muted/20 space-y-1"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-foreground">
                                                {actionLabels[event.action] || event.action}
                                            </span>
                                            <span className="text-[10px] font-mono text-muted-foreground">
                                                {format(parseISO(event.occurred_at), "dd/MM/yyyy HH:mm")}
                                            </span>
                                        </div>
                                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                                            <span>Operador:</span>
                                            <span className="font-medium text-foreground">
                                                {event.actor_name || "Sistema"}
                                            </span>
                                        </div>

                                        {(() => {
                                            const beforeObj = event.changes?.before;
                                            const afterObj = event.changes?.after;
                                            if (!beforeObj || !afterObj) return null;

                                            return (
                                                <div className="mt-1 pt-1 border-t border-border/50 text-[10px] space-y-0.5 font-mono text-muted-foreground">
                                                    {Object.keys(afterObj).map((key) => {
                                                        const beforeVal = beforeObj[key];
                                                        const afterVal = afterObj[key];
                                                        if (beforeVal === afterVal) return null;
                                                        return (
                                                            <div key={key} className="truncate">
                                                                <span className="font-semibold text-foreground">{key}:</span>{" "}
                                                                <span>{String(beforeVal ?? "—")}</span> →{" "}
                                                                <span className="text-primary font-medium">{String(afterVal ?? "—")}</span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* 4. Conteúdo da Aba: COMENTÁRIOS */}
            {currentTab === "comments" && (
                <div className="space-y-3 text-xs">
                    {/* Lista de Comentários Existentes */}
                    {postingId ? (
                        isLoadingComments ? (
                            <div className="py-6 flex items-center justify-center gap-2 text-muted-foreground">
                                <Loader2 className="size-4 animate-spin text-primary" />
                                <span className="text-[11px]">Carregando comentários...</span>
                            </div>
                        ) : comments.length === 0 ? (
                            <div className="py-4 text-center space-y-1 text-muted-foreground">
                                <MessageSquare className="size-5 mx-auto text-muted-foreground/60 mb-1" />
                                <p className="font-medium text-foreground">Nenhum comentário registrado</p>
                                <p className="text-[11px] text-muted-foreground">
                                    Adicione notas operacionais ou alinhamentos sobre este lançamento abaixo.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                                {comments.map((comment) => (
                                    <div
                                        key={comment.id}
                                        className="p-2.5 rounded-lg border border-border bg-muted/20 space-y-1.5 group relative"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Avatar className="size-5">
                                                    {comment.user_avatar && <AvatarImage src={comment.user_avatar} />}
                                                    <AvatarFallback className="text-[9px] font-bold">
                                                        {comment.user_name.substring(0, 2).toUpperCase()}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <span className="font-semibold text-foreground text-xs">
                                                    {comment.user_name}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] font-mono text-muted-foreground">
                                                    {format(parseISO(comment.created_at), "dd MMM, HH:mm", { locale: ptBR })}
                                                </span>
                                                {(currentUser?.id === comment.user_id || currentUser?.role === "admin") && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteComment(comment.id)}
                                                        disabled={isDeletingComment}
                                                        className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity cursor-pointer p-0.5"
                                                        title="Excluir comentário"
                                                    >
                                                        <Trash2 className="size-3" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <p className="text-foreground text-xs whitespace-pre-wrap leading-relaxed pl-7">
                                            {comment.content}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )
                    ) : (
                        initialObservation ? (
                            <div className="p-2.5 rounded-lg border border-border bg-muted/20 space-y-1">
                                <div className="text-[11px] font-semibold text-foreground">Observação do Rascunho:</div>
                                <p className="text-muted-foreground text-xs whitespace-pre-wrap leading-relaxed">
                                    {initialObservation}
                                </p>
                            </div>
                        ) : null
                    )}

                    {/* Caixa de Entrada de Novo Comentário */}
                    <div className="space-y-2 pt-1 border-t border-border/50">
                        <Textarea
                            placeholder={postingId ? "Adicione uma nota ou comentário interno... (Ctrl+Enter para enviar)" : "Adicione uma observação inicial para este lançamento..."}
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                                    e.preventDefault();
                                    handleSendComment();
                                }
                            }}
                            rows={2}
                            className="text-xs resize-none"
                        />
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] text-muted-foreground">
                                Dica: Pressione Ctrl+Enter para enviar
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleSendComment}
                                disabled={isSubmittingComment || !commentText.trim()}
                                className="h-7 px-3 text-xs gap-1.5 cursor-pointer"
                            >
                                {isSubmittingComment ? (
                                    <Loader2 className="size-3 animate-spin" />
                                ) : (
                                    <Send className="size-3" />
                                )}
                                <span>{postingId ? "Comentar" : "Salvar Nota"}</span>
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
