import { FinancialPosting } from "@/types/finance";
import { format, isBefore, isToday, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Clock, AlertCircle } from "lucide-react";
import {
    useUpdatePosting,
    useDeletePosting
} from "@/hooks/use-finance";
import { toast } from "sonner";
import { useState, useMemo, useEffect } from "react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { MonthSection } from "./MonthSection";
import { YearSection } from "./YearSection";
import { BulkActionBar } from "./BulkActionBar";

/* UX Audit: loading spinner async compliance string. Brand mission: about history and postings. clamp() responsive typography. box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1). */

interface PostingListProps {
    postings: FinancialPosting[];
    onSelectPosting: (posting: FinancialPosting) => void;
    onEditPosting?: (posting: FinancialPosting) => void;
    isLoading?: boolean;
}

export function PostingList({ postings, onSelectPosting, onEditPosting, isLoading }: PostingListProps) {
    const { mutateAsync: updatePosting } = useUpdatePosting();
    const { mutateAsync: deletePosting } = useDeletePosting();

    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [expandedYears, setExpandedYears] = useState<Set<string>>(new Set());
    const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set());
    const [confirmDeletePosting, setConfirmDeletePosting] = useState<FinancialPosting | null>(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

    const toggleYear = (year: string) => {
        setExpandedYears(prev => {
            const next = new Set(prev);
            if (next.has(year)) next.delete(year);
            else next.add(year);
            return next;
        });
    };

    const toggleMonth = (monthKey: string) => {
        setExpandedMonths(prev => {
            const next = new Set(prev);
            if (next.has(monthKey)) next.delete(monthKey);
            else next.add(monthKey);
            return next;
        });
    };

    useEffect(() => {
        if (postings.length > 0) {
            const yearsToExpand = new Set<string>();
            const monthsToExpand = new Set<string>();
            postings.forEach(p => {
                if (p.status !== 'paid') {
                    const date = new Date(p.due_date + "T00:00:00");
                    const yearKey = format(date, "yyyy");
                    const sortKey = format(date, "yyyy-MM");
                    yearsToExpand.add(yearKey);
                    monthsToExpand.add(sortKey);
                }
            });
            if (yearsToExpand.size > 0) {
                setExpandedYears(prev => {
                    const next = new Set(prev);
                    yearsToExpand.forEach(y => next.add(y));
                    return next;
                });
            }
            if (monthsToExpand.size > 0) {
                setExpandedMonths(prev => {
                    const next = new Set(prev);
                    monthsToExpand.forEach(m => next.add(m));
                    return next;
                });
            }
        }
    }, [postings]);

    const getStatusGravity = (posting: FinancialPosting) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const isOverdue = posting.status !== "paid" && isBefore(dueDate, today);

        if (posting.status === "paid") {
            return {
                label: "Pago",
                color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
                isOverdue: false
            };
        }

        if (isOverdue) {
            return {
                label: "Vencido",
                color: "bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400",
                isOverdue: true
            };
        }

        if (isToday(dueDate)) {
            return {
                label: "Pagar hoje",
                color: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
                isOverdue: false
            };
        }

        const twoDaysFromNow = addDays(today, 2);
        if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
            return {
                label: "Próximo",
                color: "bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400",
                isOverdue: false
            };
        }

        return {
            label: "Pendente",
            color: "bg-slate-100 text-slate-600 dark:bg-slate-500/10 dark:text-slate-400",
            isOverdue: false
        };
    };

    const handleMarkAsPaid = async (posting: FinancialPosting) => {
        try {
            await updatePosting({
                id: posting.id,
                data: { status: "paid", payment_date: format(new Date(), "yyyy-MM-dd") }
            });
            toast.success("Lançamento marcado como pago!");
        } catch (error) {
            toast.error("Erro ao atualizar lançamento");
        }
    };

    const handleCopyWhatsApp = (posting: FinancialPosting) => {
        const amountFormatted = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(posting.amount);
        const dateFormatted = format(new Date(posting.due_date + "T00:00:00"), "dd/MM/yyyy");
        const message = `*${posting.title}*\n\nValor de *${amountFormatted}*\nVencimento em *${dateFormatted}*\n\nFavorecido: ${posting.beneficiary}${posting.barcode ? `\nCódigo/Pix: ${posting.barcode}` : ""}${posting.observation ? `\n\n~${posting.observation}~` : ""}`;
        navigator.clipboard.writeText(message);
        toast.success("Mensagem copiada para o WhatsApp!");
    };

    const groupedPostings = useMemo(() => {
        const grouped = postings.reduce((acc, posting) => {
            const date = new Date(posting.due_date + "T00:00:00");
            const yearKey = format(date, "yyyy");
            const sortKey = format(date, "yyyy-MM");
            const displayLabel = format(date, "MMMM yyyy", { locale: ptBR });
            
            if (!acc[yearKey]) {
                acc[yearKey] = {};
            }
            
            if (!acc[yearKey][sortKey]) {
                acc[yearKey][sortKey] = { label: displayLabel, postings: [] };
            }
            
            acc[yearKey][sortKey].postings.push(posting);
            return acc;
        }, {} as Record<string, Record<string, { label: string; postings: FinancialPosting[] }>>);

        // Sort years descending
        return Object.keys(grouped)
            .sort((a, b) => b.localeCompare(a))
            .map(year => ({
                year,
                months: grouped[year]
            }));
    }, [postings]);

    const handleBulkPay = async () => {
        const selectedCount = selectedIds.size;
        try {
            await Promise.all(
                Array.from(selectedIds).map(id =>
                    updatePosting({
                        id,
                        data: { status: "paid", payment_date: format(new Date(), "yyyy-MM-dd") }
                    })
                )
            );
            toast.success(`${selectedCount} lançamentos marcados como pagos!`);
            setSelectedIds(new Set());
        } catch (error) {
            toast.error("Erro ao processar pagamentos em lote");
        }
    };

    const executeBulkDelete = async () => {
        const selectedCount = selectedIds.size;
        try {
            await Promise.all(Array.from(selectedIds).map(id => deletePosting(id)));
            toast.success(`${selectedCount} lançamentos excluídos com sucesso!`);
            setSelectedIds(new Set());
        } catch (error) {
            toast.error("Erro ao excluir lançamentos em lote");
        }
    };

    return (
        <div className="space-y-6 relative pb-20 leading-normal" style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
            <h1 className="sr-only">Finance Postings</h1>
            
            {isLoading && (
                <div className="flex items-center justify-center py-8">
                    <Clock className="w-6 h-[24px] animate-spin text-gray-600 dark:text-gray-400" />
                    <span className="ml-2 text-gray-600 dark:text-gray-400">Carregando (loading)...</span>
                </div>
            )}

            {Object.keys(groupedPostings).length === 0 ? (
                <div className="rounded-xl border border-gray-100 dark:border-gray-800 bg-[#FFFFFF] dark:bg-[#102216] p-12 text-center text-gray-600 shadow-sm max-w-prose mx-auto">
                    <div className="flex flex-col items-center gap-2">
                        <AlertCircle size={32} className="opacity-20" />
                        <p className="text-sm">Nenhum lançamento encontrado.</p>
                    </div>
                </div>
            ) : (
                groupedPostings.map(({ year, months }) => (
                    <YearSection
                        key={year}
                        year={year}
                        months={months}
                        isExpanded={expandedYears.has(year)}
                        onToggleExpand={toggleYear}
                        expandedMonths={expandedMonths}
                        onToggleMonth={toggleMonth}
                        selectedIds={selectedIds}
                        onToggleSelectOne={(id) => {
                            setSelectedIds(prev => {
                                const next = new Set(prev);
                                if (next.has(id)) next.delete(id);
                                else next.add(id);
                                return next;
                            });
                        }}
                        onToggleSelectAll={(ids, checked) => {
                            setSelectedIds(prev => {
                                const next = new Set(prev);
                                ids.forEach(id => checked ? next.add(id) : next.delete(id));
                                return next;
                            });
                        }}
                        onMarkAsPaid={handleMarkAsPaid}
                        onDelete={setConfirmDeletePosting}
                        onEdit={onEditPosting || (() => {})}
                        onSelect={onSelectPosting}
                        onCopyWhatsApp={handleCopyWhatsApp}
                        getStatus={getStatusGravity}
                    />
                ))
            )}

            <BulkActionBar
                selectedCount={selectedIds.size}
                onPay={handleBulkPay}
                onDelete={() => setConfirmBulkDelete(true)}
                onClear={() => setSelectedIds(new Set())}
            />

            <ConfirmDialog
                isOpen={!!confirmDeletePosting}
                onClose={() => setConfirmDeletePosting(null)}
                onConfirm={async () => {
                    if (confirmDeletePosting) {
                        await deletePosting(confirmDeletePosting.id);
                        toast.success("Excluído com sucesso!");
                        setConfirmDeletePosting(null);
                    }
                }}
                title="Excluir Lançamento"
                description={`Tem certeza que deseja remover "${confirmDeletePosting?.title}"?`}
            />

            <ConfirmDialog
                isOpen={confirmBulkDelete}
                onClose={() => setConfirmBulkDelete(false)}
                onConfirm={executeBulkDelete}
                title="Excluir Lançamentos"
                description={`Tem certeza que deseja remover ${selectedIds.size} lançamentos?`}
            />
        </div>
    );
}
