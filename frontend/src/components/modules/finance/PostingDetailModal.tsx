"use client";

import React, { useState } from "react";
import {
    Sheet,
    SheetContent,
    SheetClose,
} from "@/components/ui/sheet";
import { FinancialPosting } from "@/types/finance";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import {
    X,
    Check,
    Copy,
    ExternalLink,
    Landmark,
    CreditCard,
    ClipboardCheck,
    ChevronDown,
    ChevronRight,
    RotateCcw,
    DollarSign,
    Edit2,
    Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useUpdatePosting, useDeletePosting } from "@/hooks/use-finance";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { useMyCapability } from "@/hooks/use-organization";

interface PostingDetailModalProps {
    posting: FinancialPosting | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onEditPosting?: (posting: FinancialPosting) => void;
}

type BottomTabType = 'timeline' | 'audit' | 'comments' | 'ai';

export function PostingDetailModal({
    posting,
    open,
    onOpenChange,
    onEditPosting,
}: PostingDetailModalProps) {
    const { mutateAsync: updatePosting } = useUpdatePosting();
    const { mutateAsync: deletePosting } = useDeletePosting();
    const { allowed: canManageFinance } = useMyCapability("finance.manage");
    const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
    const [isPaymentConfirmOpen, setIsPaymentConfirmOpen] = useState(false);

    // Accordions state
    const [openSection, setOpenSection] = useState<'payment' | 'categories' | 'details' | null>('details');

    // Bottom tab
    const [bottomTab, setBottomTab] = useState<BottomTabType>("timeline");

    if (!posting) return null;

    const isPaid = posting.status === "paid";
    const isReceivable = posting.type === "receivable";

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
    };

    const copyBarcode = () => {
        if (posting.barcode) {
            navigator.clipboard.writeText(posting.barcode);
            toast.success("Código de barras copiado!");
        }
    };

    const copyPixKey = () => {
        if (posting.payment_pix_key) {
            navigator.clipboard.writeText(posting.payment_pix_key);
            toast.success("Chave PIX copiada!");
        }
    };

    const handleToggleStatus = async () => {
        if (!canManageFinance || !posting) return;

        if (isPaid) {
            try {
                await updatePosting({
                    id: posting.id,
                    data: { status: "pending", payment_date: null }
                });
                toast.success("Lançamento retornado para pendente!");
                onOpenChange(false);
            } catch {
                toast.error("Erro ao atualizar status");
            }
        } else {
            setIsPaymentConfirmOpen(true);
        }
    };

    const handleConfirmPayment = async () => {
        if (!canManageFinance || !posting) return;
        try {
            await updatePosting({
                id: posting.id,
                data: {
                    status: "paid",
                    payment_date: format(new Date(), "yyyy-MM-dd"),
                }
            });
            toast.success("Lançamento liquidado com sucesso!");
            setIsPaymentConfirmOpen(false);
            onOpenChange(false);
        } catch {
            toast.error("Erro ao confirmar pagamento");
        }
    };

    const handleDelete = async () => {
        if (!canManageFinance || !posting) return;
        try {
            await deletePosting(posting.id);
            toast.success("Lançamento excluído com sucesso!");
            setIsConfirmDeleteOpen(false);
            onOpenChange(false);
        } catch {
            toast.error("Erro ao excluir lançamento");
        }
    };

    return (
        <>
            <Sheet open={open} onOpenChange={onOpenChange}>
                <SheetContent 
                    side="right" 
                    className="w-full sm:max-w-[460px] md:max-w-[490px] p-6 bg-card text-foreground border-l border-border flex flex-col h-full overflow-y-auto font-sans shadow-2xl"
                    showCloseButton={false}
                >
                    {/* ── 1. Top Breadcrumb & Close ── */}
                    <div className="flex items-center justify-between pb-4">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                            <span>Tesouraria</span>
                            <span className="text-muted-foreground font-normal">↳</span>
                            <span className="text-foreground font-semibold truncate max-w-[200px]">
                                {posting.beneficiary || posting.title || `Lançamento #${posting.id}`}
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                                isReceivable 
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" 
                                    : "bg-muted text-muted-foreground border-border"
                            )}>
                                {isReceivable ? 'Receita' : 'Despesa'}
                            </span>

                            <SheetClose asChild>
                                <button 
                                    type="button"
                                    className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </SheetClose>
                        </div>
                    </div>

                    {/* ── 2. Hero Amount + Status Badge (Pareto Standard) ── */}
                    <div className="space-y-1 pb-6">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <span className={cn(
                                    "text-3xl font-bold font-display tracking-tight tabular-nums",
                                    isReceivable ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                                )}>
                                    {isReceivable ? '+' : '-'}{formatCurrency(posting.amount)}
                                </span>
                                <span className={cn(
                                    "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shadow-2xs",
                                    isPaid
                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                        : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
                                )}>
                                    {isPaid ? 'Pago' : 'Pendente'}
                                </span>
                            </div>

                            {onEditPosting && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        onOpenChange(false);
                                        onEditPosting(posting);
                                    }}
                                    className="h-7 px-2.5 text-xs font-semibold bg-card border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                                >
                                    <Edit2 className="w-3 h-3 text-muted-foreground" />
                                    <span>Editar</span>
                                </Button>
                            )}
                        </div>

                        <div className="text-xs text-muted-foreground font-normal">
                            Vencimento: {posting.due_date ? format(new Date(posting.due_date + "T00:00:00"), "dd 'de' MMMM, yyyy", { locale: ptBR }) : '—'}
                            {posting.payment_date && ` • Liquidado em ${format(new Date(posting.payment_date + "T00:00:00"), "dd/MM/yyyy")}`}
                        </div>
                    </div>

                    {/* ── 3. Accordion Section Rows ── */}
                    <div className="space-y-3 pb-6">
                        
                        {/* 🟢 Forma de Pagamento */}
                        <div className="rounded-xl border border-border overflow-hidden bg-card transition-all shadow-2xs">
                            <button
                                type="button"
                                onClick={() => setOpenSection(openSection === 'payment' ? null : 'payment')}
                                className="w-full p-3.5 flex items-center justify-between hover:bg-muted/30 cursor-pointer select-none text-left"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shadow-2xs">
                                        <Landmark className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        Forma de Pagamento
                                    </span>
                                </div>
                                <ChevronRight className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200", openSection === 'payment' && "rotate-90")} />
                            </button>

                            {openSection === 'payment' && (
                                <div className="p-3.5 pt-0 border-t border-border/60 space-y-2.5 text-xs bg-muted/10">
                                    {posting.barcode && (
                                        <div className="p-2.5 rounded-lg bg-card border border-border space-y-1 mt-2.5">
                                            <div className="flex items-center justify-between">
                                                <span className="font-medium text-muted-foreground text-[11px]">Código de Barras</span>
                                                <button
                                                    type="button"
                                                    onClick={copyBarcode}
                                                    className="text-[10px] font-bold text-primary flex items-center gap-1 hover:underline cursor-pointer"
                                                >
                                                    <Copy className="w-3 h-3" />
                                                    <span>Copiar</span>
                                                </button>
                                            </div>
                                            <p className="font-mono text-xs text-foreground select-all break-all bg-muted/40 p-1.5 rounded border border-border">
                                                {posting.barcode}
                                            </p>
                                        </div>
                                    )}

                                    {posting.payment_pix_key && (
                                        <div className="p-2.5 rounded-lg bg-card border border-border flex items-center justify-between mt-2.5">
                                            <div>
                                                <span className="font-medium text-muted-foreground text-[10px] block">Chave PIX</span>
                                                <span className="font-mono text-xs font-semibold text-foreground select-all">
                                                    {posting.payment_pix_key}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={copyPixKey}
                                                className="text-[10px] font-bold text-primary flex items-center gap-1 hover:underline cursor-pointer"
                                            >
                                                <Copy className="w-3 h-3" />
                                                <span>Copiar</span>
                                            </button>
                                        </div>
                                    )}

                                    {posting.payment_bank && (
                                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-card border border-border text-xs mt-2.5">
                                            <div>
                                                <span className="text-muted-foreground block text-[10px]">Banco</span>
                                                <span className="font-semibold text-foreground">{posting.payment_bank}</span>
                                            </div>
                                            <div>
                                                <span className="text-muted-foreground block text-[10px]">Agência</span>
                                                <span className="font-mono font-semibold text-foreground">{posting.payment_agency || '—'}</span>
                                            </div>
                                            <div>
                                                <span className="text-muted-foreground block text-[10px]">Conta</span>
                                                <span className="font-mono font-semibold text-foreground">{posting.payment_account || '—'}</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* 🟣 Classificação & DRE */}
                        <div className="rounded-xl border border-border overflow-hidden bg-card transition-all shadow-2xs">
                            <button
                                type="button"
                                onClick={() => setOpenSection(openSection === 'categories' ? null : 'categories')}
                                className="w-full p-3.5 flex items-center justify-between hover:bg-muted/30 cursor-pointer select-none text-left"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 flex items-center justify-center shadow-2xs">
                                        <CreditCard className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        Classificação & DRE
                                    </span>
                                </div>
                                <ChevronRight className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200", openSection === 'categories' && "rotate-90")} />
                            </button>

                            {openSection === 'categories' && (
                                <div className="p-3.5 pt-0 border-t border-border/60 space-y-2 text-xs bg-muted/10">
                                    <div className="grid grid-cols-2 gap-3 p-2.5 rounded-lg bg-card border border-border mt-2.5">
                                        <div>
                                            <span className="text-muted-foreground text-[10px] block">Categoria (Plano de Contas)</span>
                                            <span className="font-semibold text-foreground">{posting.category_name || 'Sem categoria'}</span>
                                        </div>
                                        <div>
                                            <span className="text-muted-foreground text-[10px] block">Classificação DRE</span>
                                            <span className="font-semibold text-foreground">{posting.dre_subcategory || 'Sem DRE'}</span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* 🔵 Transaction details */}
                        <div className="rounded-xl border border-border overflow-hidden bg-card transition-all shadow-2xs">
                            <button
                                type="button"
                                onClick={() => setOpenSection(openSection === 'details' ? null : 'details')}
                                className="w-full p-3.5 flex items-center justify-between hover:bg-muted/30 cursor-pointer select-none text-left"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center shadow-2xs">
                                        <ClipboardCheck className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        Detalhes da Transação
                                    </span>
                                </div>
                                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform duration-200", openSection !== 'details' && "-rotate-90")} />
                            </button>

                            {openSection === 'details' && (
                                <div className="p-3.5 pt-0 border-t border-border/60 bg-muted/10">
                                    <div className="divide-y divide-border/60 text-xs mt-1 border border-border rounded-lg bg-card overflow-hidden">
                                        <div className="py-2.5 px-3 flex items-center justify-between">
                                            <span className="text-muted-foreground font-medium">ID</span>
                                            <span className="font-mono text-foreground font-medium">#{posting.id}</span>
                                        </div>

                                        <div className="py-2 px-3 flex items-center justify-between">
                                            <span className="text-muted-foreground font-medium">Valor Total</span>
                                            <span className="font-mono font-bold text-foreground">{formatCurrency(posting.amount)}</span>
                                        </div>

                                        <div className="py-2 px-3 flex items-center justify-between">
                                            <span className="text-muted-foreground font-medium">Tipo de Operação</span>
                                            <span className="font-semibold text-foreground">
                                                {isReceivable ? 'Receita Operacional' : 'Despesa Operacional'}
                                            </span>
                                        </div>

                                        <div className="py-2 px-3 flex items-center justify-between gap-4">
                                            <span className="text-muted-foreground font-medium shrink-0">Descrição</span>
                                            <span className="font-semibold text-foreground text-right truncate max-w-[200px]">{posting.title}</span>
                                        </div>

                                        <div className="py-2 px-3 flex items-center justify-between gap-4">
                                            <span className="text-muted-foreground font-medium shrink-0">Favorecido</span>
                                            <span className="font-medium text-foreground text-right truncate max-w-[200px]">{posting.beneficiary || '—'}</span>
                                        </div>

                                        <div className="py-2.5 px-3 flex items-center justify-between">
                                            <span className="text-muted-foreground font-medium">Anexos</span>
                                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                                                {posting.attachments && posting.attachments.length > 0 ? (
                                                    posting.attachments.map((att, idx) => (
                                                        <a 
                                                            key={idx}
                                                            href={att.url} 
                                                            target="_blank" 
                                                            rel="noreferrer"
                                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-muted px-2 py-0.5 rounded-md hover:bg-muted/80 border border-border"
                                                        >
                                                            <span className="truncate max-w-[120px]">{att.name}</span>
                                                            <ExternalLink className="w-2.5 h-2.5" />
                                                        </a>
                                                    ))
                                                ) : (
                                                    <span className="text-muted-foreground text-[11px]">Nenhum anexo</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {posting.observation && (
                                        <div className="p-2.5 rounded-lg bg-card border border-border text-xs space-y-1 mt-2.5">
                                            <span className="font-semibold text-foreground text-[11px] block">Observações</span>
                                            <p className="text-muted-foreground leading-relaxed">{posting.observation}</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                    </div>

                    {/* ── 4. Bottom Tabs Card ── */}
                    <div className="rounded-2xl border border-border bg-card p-4 space-y-4 mb-6 shadow-2xs">
                        <div className="flex items-center gap-5 border-b border-border pb-2 text-xs font-medium">
                            {[
                                { key: 'timeline', label: 'Linha do Tempo' },
                                { key: 'audit', label: 'Auditoria' },
                                { key: 'comments', label: 'Comentários' },
                                { key: 'ai', label: 'Insights de IA' },
                            ].map(t => (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => setBottomTab(t.key as BottomTabType)}
                                    className={cn(
                                        "pb-1 transition-all cursor-pointer select-none font-semibold",
                                        bottomTab === t.key 
                                            ? "border-b-2 border-emerald-600 text-foreground" 
                                            : "text-muted-foreground hover:text-foreground"
                                    )}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div className="space-y-3 text-xs">
                            {isPaid && (
                                <div className="flex items-start gap-3">
                                    <div className="w-4 h-4 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                                        <Check className="w-2.5 h-2.5" />
                                    </div>
                                    <div className="space-y-0.5">
                                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                                            <span>Pagamento Liquidado</span>
                                            <span className="text-muted-foreground font-normal">👤 Tesouraria</span>
                                        </div>
                                        <div className="text-[11px] text-muted-foreground font-mono">
                                            {posting.payment_date ? format(new Date(posting.payment_date + "T00:00:00"), "dd MMM, yyyy") : 'Data confirmada'}
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-start gap-3">
                                <div className="w-4 h-4 rounded-full bg-blue-500/10 text-blue-600 flex items-center justify-center text-[10px] mt-0.5 shrink-0">
                                    <DollarSign className="w-2.5 h-2.5" />
                                </div>
                                <div className="space-y-0.5">
                                    <div className="font-semibold text-foreground flex items-center gap-1.5">
                                        <span>Lançamento Criado no Sistema</span>
                                        <span className="text-muted-foreground font-normal">👤 Sistema</span>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground font-mono">
                                        {posting.created_at ? format(new Date(posting.created_at), "dd MMM, yyyy • HH:mm", { locale: ptBR }) : 'Registrado'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── 5. Fixed Action Bar Footer ── */}
                    <div className="mt-auto pt-4 flex items-center justify-between gap-3 border-t border-border">
                        {canManageFinance && <Button
                            variant="outline" 
                            type="button"
                            onClick={() => setIsConfirmDeleteOpen(true)}
                            className="h-9 px-3 text-xs font-semibold text-rose-600 border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                        </Button>}

                        <div className="flex items-center gap-2">
                            {canManageFinance && (isPaid ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleToggleStatus}
                                    className="h-9 text-xs font-semibold bg-card border-border hover:bg-muted text-amber-700 dark:text-amber-400 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Reverter para Pendente</span>
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    onClick={handleToggleStatus}
                                    className="h-9 px-5 text-xs font-semibold bg-emerald-800 text-white hover:bg-emerald-700 shadow-2xs rounded-lg gap-1.5 cursor-pointer"
                                >
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>Marcar como Pago</span>
                                </Button>
                            ))}
                        </div>
                    </div>

                </SheetContent>
            </Sheet>

            {/* Confirm Payment Modal */}
            {isPaymentConfirmOpen && (
                <ConfirmDialog
                    isOpen={isPaymentConfirmOpen}
                    onClose={() => setIsPaymentConfirmOpen(false)}
                    onConfirm={handleConfirmPayment}
                    title="Confirmar Liquidação do Lançamento"
                    description={`Deseja marcar "${posting.title}" no valor de ${formatCurrency(posting.amount)} como pago?`}
                />
            )}

            {/* Confirm Delete Dialog */}
            <ConfirmDialog
                isOpen={isConfirmDeleteOpen}
                onClose={() => setIsConfirmDeleteOpen(false)}
                onConfirm={handleDelete}
                title="Excluir Lançamento"
                description={`Tem certeza que deseja remover permanentemente "${posting.title}"?`}
            />
        </>
    );
}
