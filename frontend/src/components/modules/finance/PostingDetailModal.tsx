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
    Edit2,
    Trash2,
} from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
import { PostingActivityTabs } from "@/components/modules/finance/PostingActivityTabs";
import { toast } from "sonner";
import { useUpdatePosting, useDeletePosting } from "@/hooks/use-finance";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { useMyCapability } from "@/hooks/use-organization";

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

interface PostingDetailModalProps {
    posting: FinancialPosting | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onEditPosting?: (posting: FinancialPosting) => void;
}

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

    if (!posting) return null;

    const isPaid = posting.status === "paid";
    const isReceivable = posting.type === "receivable";

    const formatCurrency = (value: number) => {
        return currencyFormatter.format(value);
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
                    className="w-full sm:max-w-md md:max-w-lg p-6 max-sm:px-4 max-sm:pt-5 max-sm:pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-white dark:bg-[#131316] text-foreground border-l border-zinc-200/80 dark:border-zinc-800/80 flex flex-col h-full overflow-y-auto font-sans shadow-2xl ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:duration-300 data-[state=closed]:duration-200 motion-reduce:duration-0"
                    showCloseButton={false}
                >
                    {/* ── 1. Top Breadcrumb & Close ── */}
                    <div className="flex items-center justify-between gap-2 pb-4 animate-enter-smooth motion-reduce:animate-none">
                        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground font-medium">
                            <span>Tesouraria</span>
                            <span className="text-muted-foreground font-normal">↳</span>
                            <span className="text-foreground font-semibold truncate max-w-[200px]">
                                {posting.beneficiary || posting.title || `Lançamento #${posting.id}`}
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className={cn(
                                "px-2 py-0.5 rounded-full text-[10px] font-bold border transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                                isReceivable 
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" 
                                    : "bg-muted text-muted-foreground border-border"
                            )}>
                                {isReceivable ? 'Receita' : 'Despesa'}
                            </span>

                            <SheetClose asChild>
                                <BareButton 
                                    type="button"
                                    className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 cursor-pointer motion-reduce:transform-none"
                                >
                                    <X className="w-4 h-4" />
                                </BareButton>
                            </SheetClose>
                        </div>
                    </div>

                    {/* ── 2. Hero Amount + Status Badge (Pareto Standard) ── */}
                    <div className="space-y-1 pb-6 animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "40ms" }}>
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <span className={cn(
                                    "text-3xl font-bold font-mono tracking-tight tabular-nums",
                                    isReceivable ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                                )}>
                                    {isReceivable ? '+' : '-'}{formatCurrency(posting.amount)}
                                </span>
                                <span className={cn(
                                    "px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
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
                                    className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transform-none"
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
                    <div className="space-y-3 pb-6 animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "80ms" }}>
                        
                        {/* Forma de Pagamento */}
                        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316] transition-[border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-sm">
                            <BareButton
                                type="button"
                                onClick={() => setOpenSection(openSection === 'payment' ? null : 'payment')}
                                className="w-full p-3.5 flex items-center justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer select-none text-left transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.995] motion-reduce:transform-none"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                                        <Landmark className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        Forma de Pagamento
                                    </span>
                                </div>
                                <ChevronRight className={cn("w-4 h-4 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", openSection === 'payment' && "rotate-90")} />
                            </BareButton>

                            {openSection === 'payment' && (
                                <div className="p-3.5 pt-0 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5 text-xs bg-zinc-50/70 dark:bg-[#18181b] animate-enter-smooth motion-reduce:animate-none">
                                    {posting.barcode && (
                                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 space-y-1 mt-2.5">
                                            <div className="flex items-center justify-between">
                                                <span className="font-medium text-muted-foreground text-[11px]">Código de Barras</span>
                                                <BareButton
                                                    type="button"
                                                    onClick={copyBarcode}
                                                    className="text-[10px] font-bold text-primary flex items-center gap-1 hover:underline cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 motion-reduce:transform-none"
                                                >
                                                    <Copy className="w-3 h-3" />
                                                    <span>Copiar</span>
                                                </BareButton>
                                            </div>
                                            <p className="font-mono text-xs text-foreground select-all break-all bg-zinc-50/70 dark:bg-[#18181b] p-1.5 rounded border border-zinc-200/80 dark:border-zinc-800/80">
                                                {posting.barcode}
                                            </p>
                                        </div>
                                    )}

                                    {posting.payment_pix_key && (
                                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between mt-2.5">
                                            <div>
                                                <span className="font-medium text-muted-foreground text-[10px] block">Chave PIX</span>
                                                <span className="font-mono text-xs font-semibold text-foreground select-all">
                                                    {posting.payment_pix_key}
                                                </span>
                                            </div>
                                            <BareButton
                                                type="button"
                                                onClick={copyPixKey}
                                                className="text-[10px] font-bold text-primary flex items-center gap-1 hover:underline cursor-pointer"
                                            >
                                                <Copy className="w-3 h-3" />
                                                <span>Copiar</span>
                                            </BareButton>
                                        </div>
                                    )}

                                    {posting.payment_bank && (
                                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 text-xs mt-2.5">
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

                        {/* Classificação & DRE */}
                        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316] transition-[border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-sm">
                            <BareButton
                                type="button"
                                onClick={() => setOpenSection(openSection === 'categories' ? null : 'categories')}
                                className="w-full p-3.5 flex items-center justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer select-none text-left transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.995] motion-reduce:transform-none"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center justify-center">
                                        <CreditCard className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        Classificação & DRE
                                    </span>
                                </div>
                                <ChevronRight className={cn("w-4 h-4 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", openSection === 'categories' && "rotate-90")} />
                            </BareButton>

                            {openSection === 'categories' && (
                                <div className="p-3.5 pt-0 border-t border-zinc-200/80 dark:border-zinc-800/80 space-y-2 text-xs bg-zinc-50/70 dark:bg-[#18181b] animate-enter-smooth motion-reduce:animate-none">
                                    <div className="grid grid-cols-2 gap-3 p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 mt-2.5">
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

                        {/* Transaction details */}
                        <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-white dark:bg-[#131316] transition-[border-color,box-shadow,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-sm">
                            <BareButton
                                type="button"
                                onClick={() => setOpenSection(openSection === 'details' ? null : 'details')}
                                className="w-full p-3.5 flex items-center justify-between hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 cursor-pointer select-none text-left transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.995] motion-reduce:transform-none"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 flex items-center justify-center">
                                        <ClipboardCheck className="w-4 h-4" />
                                    </div>
                                    <span className="text-sm font-semibold text-foreground">
                                        Detalhes da Transação
                                    </span>
                                </div>
                                <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", openSection !== 'details' && "-rotate-90")} />
                            </BareButton>

                            {openSection === 'details' && (
                                <div className="p-3.5 pt-0 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] animate-enter-smooth motion-reduce:animate-none">
                                    <div className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60 text-xs mt-2.5 border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg bg-white dark:bg-[#131316] overflow-hidden">
                                        <div className="py-2.5 px-3 flex items-center justify-between">
                                            <span className="text-muted-foreground font-medium">ID</span>
                                            <span className="font-mono tabular-nums text-foreground font-medium">#{posting.id}</span>
                                        </div>

                                        <div className="py-2 px-3 flex items-center justify-between">
                                            <span className="text-muted-foreground font-medium">Valor Total</span>
                                            <span className="font-mono tabular-nums font-bold text-foreground">{formatCurrency(posting.amount)}</span>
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
                                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-zinc-100 dark:bg-[#18181b] px-2 py-0.5 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800/80 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
                                        <div className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 text-xs space-y-1 mt-2.5">
                                            <span className="font-semibold text-foreground text-[11px] block">Observações</span>
                                            <p className="text-muted-foreground leading-relaxed">{posting.observation}</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                    </div>

                    {/* ── 4. Comentários ── */}
                    <PostingActivityTabs
                        postingId={posting.id}
                        className="mb-6 animate-enter-smooth motion-reduce:animate-none"
                    />

                    {/* ── 5. Fixed Action Bar Footer ── */}
                    <div className="mt-auto pt-4 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 dark:border-zinc-800/80 animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "120ms" }}>
                        {canManageFinance && <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => setIsConfirmDeleteOpen(true)}
                            className="text-rose-600 dark:text-rose-400 border-rose-500/30 hover:bg-rose-500/10 gap-1.5 cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transform-none"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                        </Button>}

                        <div className="flex flex-wrap items-center gap-2">
                            {canManageFinance && (isPaid ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleToggleStatus}
                                    className="text-amber-600 dark:text-amber-400 gap-1.5 cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transform-none"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Reverter para Pendente</span>
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={handleToggleStatus}
                                    className="px-4 gap-1.5 cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] motion-reduce:transform-none"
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
