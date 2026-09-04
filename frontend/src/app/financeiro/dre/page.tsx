"use client";

import React, { useState, useMemo } from "react";
import { 
    format, 
    startOfMonth, 
    addMonths, 
    subMonths, 
    getYear, 
    getMonth 
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
    ChevronLeft, 
    ChevronRight, 
    FileText, 
    CheckCircle2, 
    AlertCircle, 
    Clock, 
    Send, 
    ThumbsUp, 
    RotateCcw, 
    Presentation, 
    Lock, 
    TrendingUp, 
    TrendingDown, 
    DollarSign, 
    Building2, 
    PieChart, 
    Info 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription, 
    DialogFooter 
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { 
    useDREPeriods, 
    useDREPeriodClosing, 
    useDREStatement, 
    useSubmitDREForReview, 
    useDecideDREReview, 
    usePresentDRE 
} from "@/hooks/use-dre-closing";
import { useMyCapability } from "@/hooks/use-organization";
import { DREClosingStatus } from "@/types/finance";
import type { LucideIcon } from "lucide-react";

function getErrorDetail(error: unknown): string {
    if (typeof error === "object" && error !== null && "response" in error) {
        const response = (error as { response?: { data?: { detail?: unknown } } }).response;
        if (typeof response?.data?.detail === "string") return response.data.detail;
    }
    return error instanceof Error ? error.message : "Erro ao processar ação.";
}

const formatCurrency = (val: number | null | undefined) => {
    if (val === null || val === undefined || isNaN(val)) return "R$ 0,00";
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val);
};

const formatPercent = (val: number | null | undefined) => {
    if (val === null || val === undefined || isNaN(val)) return "0,0%";
    return `${val.toFixed(1)}%`;
};

const STATUS_CONFIG: Record<
    DREClosingStatus,
    { label: string; color: string; badgeClass: string; icon: LucideIcon }
> = {
    draft: {
        label: "Rascunho",
        color: "text-slate-500",
        badgeClass: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
        icon: FileText,
    },
    in_review: {
        label: "Em Revisão",
        color: "text-amber-500",
        badgeClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
        icon: Clock,
    },
    changes_requested: {
        label: "Ajustes Solicitados",
        color: "text-rose-500",
        badgeClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
        icon: AlertCircle,
    },
    approved: {
        label: "Aprovada",
        color: "text-emerald-500",
        badgeClass: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
        icon: CheckCircle2,
    },
    presented: {
        label: "Apresentada",
        color: "text-indigo-500",
        badgeClass: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
        icon: Presentation,
    },
};

export default function DREPage() {
    const [selectedDate, setSelectedDate] = useState<Date>(() => startOfMonth(new Date()));
    const year = getYear(selectedDate);
    const month = getMonth(selectedDate) + 1;

    // Capabilities
    const { allowed: canManage } = useMyCapability("finance.manage");
    const { allowed: canApprove } = useMyCapability("finance.approve");
    const { allowed: canManageDRE } = useMyCapability("finance.dre_manage");

    // Queries
    const { data: yearPeriods, isLoading: isLoadingPeriods } = useDREPeriods(year);
    const { data: closing, isLoading: isLoadingClosing } = useDREPeriodClosing(year, month);
    const { data: statement, isLoading: isLoadingStatement } = useDREStatement(year, month);

    // Mutations
    const submitReviewMutation = useSubmitDREForReview();
    const decideReviewMutation = useDecideDREReview();
    const presentMutation = usePresentDRE();

    // Modals
    const [modalAction, setModalAction] = useState<
        "submit" | "approve" | "changes_requested" | "reopen" | "present" | null
    >(null);
    const [actionNotes, setActionNotes] = useState("");

    const currentStatus: DREClosingStatus = closing?.status || "draft";
    const statusMeta = STATUS_CONFIG[currentStatus];
    const StatusIcon = statusMeta.icon;

    const handlePrevMonth = () => setSelectedDate(prev => subMonths(prev, 1));
    const handleNextMonth = () => setSelectedDate(prev => addMonths(prev, 1));

    const handleExecuteAction = async () => {
        if (!modalAction) return;
        try {
            if (modalAction === "submit") {
                await submitReviewMutation.mutateAsync({ year, month, notes: actionNotes });
            } else if (modalAction === "approve") {
                await decideReviewMutation.mutateAsync({
                    year,
                    month,
                    decision: "approve",
                    notes: actionNotes,
                });
            } else if (modalAction === "changes_requested") {
                await decideReviewMutation.mutateAsync({
                    year,
                    month,
                    decision: "changes_requested",
                    notes: actionNotes,
                });
            } else if (modalAction === "reopen") {
                await decideReviewMutation.mutateAsync({
                    year,
                    month,
                    decision: "reopen",
                    notes: actionNotes,
                });
            } else if (modalAction === "present") {
                await presentMutation.mutateAsync({ year, month, notes: actionNotes });
            }
            setModalAction(null);
            setActionNotes("");
        } catch (err: unknown) {
            alert(getErrorDetail(err));
        }
    };

    const isLocked = currentStatus === "presented";

    return (
        <div className="p-6 max-w-7xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/40 pb-5">
                <div>
                    <div className="flex items-center gap-3">
                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            DRE Gerencial
                        </h1>
                        <Badge
                            variant="outline"
                            className={cn("px-2.5 py-0.5 text-xs font-semibold flex items-center gap-1.5", statusMeta.badgeClass)}
                        >
                            <StatusIcon className="w-3.5 h-3.5" />
                            {statusMeta.label}
                        </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                        Demonstrativo de Resultado com fluxo formal de revisão e aprovação pela supervisão.
                    </p>
                </div>

                {/* Date Navigation & Actions */}
                <div className="flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center bg-card border border-border rounded-lg shadow-sm">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            onClick={handlePrevMonth}
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className="px-3 text-sm font-semibold min-w-[140px] text-center capitalize text-foreground">
                            {format(selectedDate, "MMMM 'de' yyyy", { locale: ptBR })}
                        </span>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            onClick={handleNextMonth}
                        >
                            <ChevronRight className="w-4 h-4" />
                        </Button>
                    </div>

                    {/* Contextual Action Buttons */}
                    {(canManage || canManageDRE) && (currentStatus === "draft" || currentStatus === "changes_requested") && (
                        <Button
                            size="sm"
                            className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5 shadow-sm"
                            onClick={() => {
                                setModalAction("submit");
                                setActionNotes("");
                            }}
                        >
                            <Send className="w-3.5 h-3.5" />
                            Enviar para Revisão
                        </Button>
                    )}

                    {(canApprove || canManageDRE) && currentStatus === "in_review" && (
                        <>
                            <Button
                                size="sm"
                                variant="outline"
                                className="text-rose-600 border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1.5"
                                onClick={() => {
                                    setModalAction("changes_requested");
                                    setActionNotes("");
                                }}
                            >
                                <AlertCircle className="w-3.5 h-3.5" />
                                Solicitar Ajustes
                            </Button>
                            <Button
                                size="sm"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm"
                                onClick={() => {
                                    setModalAction("approve");
                                    setActionNotes("");
                                }}
                            >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                Aprovar DRE
                            </Button>
                        </>
                    )}

                    {(canApprove || canManageDRE) && currentStatus === "approved" && (
                        <>
                            <Button
                                size="sm"
                                variant="outline"
                                className="text-slate-600 dark:text-slate-400 gap-1.5"
                                onClick={() => {
                                    setModalAction("reopen");
                                    setActionNotes("");
                                }}
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reabrir
                            </Button>
                            <Button
                                size="sm"
                                className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 shadow-sm"
                                onClick={() => {
                                    setModalAction("present");
                                    setActionNotes("");
                                }}
                            >
                                <Presentation className="w-3.5 h-3.5" />
                                Marcar como Apresentada
                            </Button>
                        </>
                    )}

                    {(canApprove || canManageDRE) && currentStatus === "presented" && (
                        <Button
                            size="sm"
                            variant="outline"
                            className="text-slate-600 dark:text-slate-400 gap-1.5"
                            onClick={() => {
                                setModalAction("reopen");
                                setActionNotes("");
                            }}
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reabrir DRE
                        </Button>
                    )}
                </div>
            </div>

            {/* Year Monthly Status Ribbon */}
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 bg-card/60 p-2 border border-border/40 rounded-xl">
                {yearPeriods?.map(item => {
                    const isSelected = item.month === month;
                    const itemMeta = STATUS_CONFIG[item.status];
                    return (
                        <button
                            key={item.month}
                            onClick={() => setSelectedDate(new Date(year, item.month - 1, 1))}
                            className={cn(
                                "flex flex-col items-center justify-center p-2 rounded-lg text-xs transition-all border",
                                isSelected
                                    ? "bg-primary/10 border-primary/40 font-bold text-foreground ring-1 ring-primary/20"
                                    : "border-transparent hover:bg-muted/50 text-muted-foreground"
                            )}
                        >
                            <span className="font-semibold">{item.month_name.slice(0, 3)}</span>
                            <span className={cn("text-[10px] mt-1 font-medium", itemMeta.color)}>
                                {itemMeta.label}
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* Closing / Review Snapshot Card */}
            {closing && (closing.submitted_by || closing.reviewed_by || closing.review_notes) && (
                <div className="bg-card border border-border/60 rounded-xl p-4 shadow-sm space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                        <Info className="w-4 h-4 text-primary" />
                        Histórico de Revisão e Governança
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        {closing.submitted_by_name && (
                            <div className="p-3 bg-muted/30 rounded-lg border border-border/40">
                                <span className="text-xs text-muted-foreground block font-medium">Submetido por:</span>
                                <span className="font-semibold text-foreground">{closing.submitted_by_name}</span>
                                {closing.submitted_at && (
                                    <span className="text-xs text-muted-foreground block mt-0.5">
                                        em {format(new Date(closing.submitted_at), "dd/MM/yyyy 'às' HH:mm")}
                                    </span>
                                )}
                            </div>
                        )}

                        {closing.reviewed_by_name && (
                            <div className="p-3 bg-muted/30 rounded-lg border border-border/40">
                                <span className="text-xs text-muted-foreground block font-medium">
                                    {closing.review_decision === "approved"
                                        ? "Aprovado por:"
                                        : "Revisado por:"}
                                </span>
                                <span className="font-semibold text-foreground">{closing.reviewed_by_name}</span>
                                {closing.reviewed_at && (
                                    <span className="text-xs text-muted-foreground block mt-0.5">
                                        em {format(new Date(closing.reviewed_at), "dd/MM/yyyy 'às' HH:mm")}
                                    </span>
                                )}
                            </div>
                        )}

                        {closing.presented_by_name && (
                            <div className="p-3 bg-indigo-500/10 rounded-lg border border-indigo-500/20">
                                <span className="text-xs text-indigo-600 dark:text-indigo-400 block font-medium">Apresentado por:</span>
                                <span className="font-semibold text-foreground">{closing.presented_by_name}</span>
                                {closing.presented_at && (
                                    <span className="text-xs text-muted-foreground block mt-0.5">
                                        em {format(new Date(closing.presented_at), "dd/MM/yyyy 'às' HH:mm")}
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    {closing.review_notes && (
                        <div className="text-xs bg-muted/40 p-3 rounded-lg border border-border/40 text-foreground">
                            <span className="font-semibold text-muted-foreground block mb-1">Notas / Observações:</span>
                            <p className="whitespace-pre-line">{closing.review_notes}</p>
                        </div>
                    )}
                </div>
            )}

            {/* KPI Summary Cards */}
            {statement && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <div className="bg-card border border-border/60 p-4 rounded-xl shadow-sm">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Faturamento Bruto</span>
                        <div className="text-xl font-bold text-foreground mt-1">
                            {formatCurrency(statement.gross_revenue)}
                        </div>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-0.5 block">100% da receita</span>
                    </div>

                    <div className="bg-card border border-border/60 p-4 rounded-xl shadow-sm">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Receita Líquida</span>
                        <div className="text-xl font-bold text-foreground mt-1">
                            {formatCurrency(statement.net_revenue)}
                        </div>
                        <span className="text-xs text-muted-foreground font-medium mt-0.5 block">
                            {formatPercent((statement.net_revenue / (statement.gross_revenue || 1)) * 100)} do bruto
                        </span>
                    </div>

                    <div className="bg-card border border-border/60 p-4 rounded-xl shadow-sm">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Lucro Bruto</span>
                        <div className="text-xl font-bold text-foreground mt-1">
                            {formatCurrency(statement.gross_profit)}
                        </div>
                        <span className="text-xs text-muted-foreground font-medium mt-0.5 block">
                            {formatPercent((statement.gross_profit / (statement.gross_revenue || 1)) * 100)} margem bruta
                        </span>
                    </div>

                    <div className="bg-card border border-border/60 p-4 rounded-xl shadow-sm">
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">EBITDA Operacional</span>
                        <div className="text-xl font-bold text-foreground mt-1">
                            {formatCurrency(statement.ebitda)}
                        </div>
                        <span className="text-xs text-muted-foreground font-medium mt-0.5 block">
                            {formatPercent((statement.ebitda / (statement.gross_revenue || 1)) * 100)} margem EBITDA
                        </span>
                    </div>

                    <div className={cn(
                        "p-4 rounded-xl shadow-sm border",
                        statement.net_income >= 0
                            ? "bg-emerald-500/5 border-emerald-500/30"
                            : "bg-rose-500/5 border-rose-500/30"
                    )}>
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Lucro Líquido Real</span>
                        <div className={cn("text-xl font-bold mt-1", statement.net_income >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                            {formatCurrency(statement.net_income)}
                        </div>
                        <span className={cn("text-xs font-medium mt-0.5 block", statement.net_income >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                            {formatPercent((statement.net_income / (statement.gross_revenue || 1)) * 100)} margem líquida
                        </span>
                    </div>
                </div>
            )}

            {/* DRE Detailed Table */}
            {isLoadingStatement ? (
                <div className="p-12 text-center text-muted-foreground bg-card border border-border/60 rounded-xl">
                    <Clock className="w-8 h-8 animate-spin mx-auto mb-2 text-primary" />
                    Carregando demonstrativo financeiro...
                </div>
            ) : statement ? (
                <div className="bg-card border border-border/60 rounded-xl shadow-sm overflow-hidden divide-y divide-border/40">
                    {statement.blocks.map(block => (
                        <div key={block.id} className="p-5 space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-bold tracking-wider text-muted-foreground uppercase">
                                    {block.label}
                                </h3>
                                <span className="text-xs text-muted-foreground font-mono">
                                    {block.pct_gross !== null && block.pct_gross !== undefined ? `${block.pct_gross.toFixed(1)}% do bruto` : ""}
                                </span>
                            </div>

                            <div className="space-y-1 text-sm font-mono">
                                {block.items.map(item => (
                                    <div
                                        key={item.key}
                                        className={cn(
                                            "flex items-center justify-between py-1 px-2.5 rounded transition-colors",
                                            item.is_result
                                                ? "bg-muted/40 font-bold border-t border-b border-border/60 text-foreground"
                                                : item.is_subitem
                                                ? "pl-6 text-xs text-muted-foreground hover:bg-muted/20"
                                                : "hover:bg-muted/30 text-foreground"
                                        )}
                                    >
                                        <span className={cn(item.is_subitem ? "text-muted-foreground" : "font-medium")}>
                                            {item.label}
                                        </span>
                                        <div className="flex items-center gap-4">
                                            <span
                                                className={cn(
                                                    item.is_deduction ? "text-rose-600 dark:text-rose-400" : "",
                                                    item.is_result ? "text-foreground font-bold" : ""
                                                )}
                                            >
                                                {item.display_mode === "percent"
                                                    ? formatPercent(item.value)
                                                    : formatCurrency(item.value)}
                                            </span>
                                            <span className="text-[11px] text-muted-foreground/70 w-12 text-right">
                                                {item.pct_gross !== null && item.pct_gross !== undefined ? `${item.pct_gross.toFixed(1)}%` : ""}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ) : null}

            {/* Action Confirmation Modal */}
            <Dialog open={modalAction !== null} onOpenChange={open => !open && setModalAction(null)}>
                <DialogContent className="sm:max-w-[480px]">
                    <DialogHeader>
                        <DialogTitle>
                            {modalAction === "submit" && "Submeter DRE para Revisão"}
                            {modalAction === "approve" && "Aprovar Fechamento da DRE"}
                            {modalAction === "changes_requested" && "Solicitar Ajustes na DRE"}
                            {modalAction === "reopen" && "Reabrir Período da DRE"}
                            {modalAction === "present" && "Marcar DRE como Apresentada"}
                        </DialogTitle>
                        <DialogDescription>
                            {modalAction === "submit" &&
                                "A DRE será encaminhada para a fila de supervisão de André (ou gerência) para validação formal."}
                            {modalAction === "approve" &&
                                "Ao aprovar, você valida formalmente os números contábeis e operacionais deste mês."}
                            {modalAction === "changes_requested" &&
                                "Descreva quais ajustes ou verificações adicionais devem ser realizados pela equipe executora."}
                            {modalAction === "reopen" &&
                                "O status retornará para rascunho, permitindo novos lançamentos e reavaliações."}
                            {modalAction === "present" &&
                                "A DRE será travada com carimbo de apresentação à diretoria e aos sócios."}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3 py-2">
                        <label className="text-xs font-semibold text-muted-foreground block">
                            Notas Explicativas / Observações (Opcional):
                        </label>
                        <Textarea
                            value={actionNotes}
                            onChange={e => setActionNotes(e.target.value)}
                            placeholder={
                                modalAction === "changes_requested"
                                    ? "Ex: Conferir despesas de frete e notas de devolução de marketplaces..."
                                    : "Adicione qualquer observação relevante..."
                            }
                            rows={3}
                        />
                    </div>

                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setModalAction(null)}>
                            Cancelar
                        </Button>
                        <Button
                            onClick={handleExecuteAction}
                            disabled={
                                submitReviewMutation.isPending ||
                                decideReviewMutation.isPending ||
                                presentMutation.isPending
                            }
                            className={cn(
                                modalAction === "approve" ? "bg-emerald-600 hover:bg-emerald-700" : "",
                                modalAction === "changes_requested" ? "bg-rose-600 hover:bg-rose-700" : "",
                                modalAction === "present" ? "bg-indigo-600 hover:bg-indigo-700" : ""
                            )}
                        >
                            Confirmar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
