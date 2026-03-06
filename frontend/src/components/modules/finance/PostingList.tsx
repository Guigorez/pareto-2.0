import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { FinancialPosting } from "@/types/finance";
import { format, isPast, isToday, addDays, isBefore, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
    CheckCircle2,
    Edit3,
    MoreHorizontal,
    ExternalLink,
    Clock,
    AlertCircle,
    CheckCircle,
    Trash2,
    X,
    Check
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import {
    useUpdatePosting,
    useDeletePosting
} from "@/hooks/use-finance";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useState, useMemo } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

interface PostingListProps {
    postings: FinancialPosting[];
    onSelectPosting: (posting: FinancialPosting) => void;
    onEditPosting?: (posting: FinancialPosting) => void;
}

export function PostingList({ postings, onSelectPosting, onEditPosting }: PostingListProps) {
    const { mutateAsync: updatePosting } = useUpdatePosting();
    const { mutateAsync: deletePosting } = useDeletePosting();

    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [confirmDeletePosting, setConfirmDeletePosting] = useState<FinancialPosting | null>(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

    const getStatusGravity = (posting: FinancialPosting) => {
        const dueDate = new Date(posting.due_date);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const isOverdue = posting.status !== "paid" && isBefore(dueDate, today);

        if (posting.status === "paid") {
            return {
                label: "Pago",
                color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400",
                isOverdue: false
            };
        }

        if (isOverdue) {
            return {
                label: "Vencido",
                color: "bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400",
                isOverdue: true
            };
        }

        if (isToday(dueDate)) {
            return {
                label: "Pagar hoje",
                color: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400",
                isOverdue: false
            };
        }

        const twoDaysFromNow = addDays(today, 2);
        if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
            return {
                label: "Próximo",
                color: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400",
                isOverdue: false
            };
        }

        return {
            label: "Pendente",
            color: "bg-slate-50 text-slate-500 dark:bg-slate-500/10 dark:text-slate-400",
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

    const handleDelete = async (posting: FinancialPosting) => {
        setConfirmDeletePosting(posting);
    };

    const executeDelete = async () => {
        if (!confirmDeletePosting) return;
        const posting = confirmDeletePosting;

        try {
            await deletePosting(posting.id);
            toast.success("Lançamento excluído com sucesso!");
            setSelectedIds(prev => {
                const next = new Set(prev);
                next.delete(posting.id);
                return next;
            });
        } catch (error) {
            toast.error("Erro ao excluir lançamento");
        }
    };

    const handleCopyWhatsApp = (posting: FinancialPosting) => {
        const amountFormatted = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(posting.amount);

        const dateFormatted = format(new Date(posting.due_date), "dd/MM/yyyy");

        const message = `*${posting.title}*\n\nValor de *${amountFormatted}*\nVencimento em *${dateFormatted}*\n\nFavorecido: ${posting.beneficiary}${posting.barcode ? `\nCódigo/Pix: ${posting.barcode}` : ""}${posting.observation ? `\n\n~${posting.observation}~` : ""}`;

        navigator.clipboard.writeText(message);
        toast.success("Mensagem copiada para o WhatsApp!");
    };

    // Group postings by month
    const groupedPostings = useMemo(() => {
        return postings.reduce((acc, posting) => {
            const date = new Date(posting.due_date);
            const monthKey = format(date, "MMMM yyyy", { locale: ptBR });
            if (!acc[monthKey]) {
                acc[monthKey] = [];
            }
            acc[monthKey].push(posting);
            return acc;
        }, {} as Record<string, FinancialPosting[]>);
    }, [postings]);

    const toggleSelectAllMonth = (monthKeys: number[], checked: boolean) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            monthKeys.forEach(id => {
                if (checked) next.add(id);
                else next.delete(id);
            });
            return next;
        });
    };

    const toggleSelectOne = (id: number) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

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

    const handleBulkDelete = async () => {
        const selectedCount = selectedIds.size;
        if (selectedCount === 0) return;
        setConfirmBulkDelete(true);
    };

    const executeBulkDelete = async () => {
        const selectedCount = selectedIds.size;

        try {
            await Promise.all(
                Array.from(selectedIds).map(id => deletePosting(id))
            );
            toast.success(`${selectedCount} lançamentos excluídos com sucesso!`);
            setSelectedIds(new Set());
        } catch (error) {
            toast.error("Erro ao excluir lançamentos em lote");
        }
    };

    return (
        <div className="space-y-8 relative pb-20">
            {Object.keys(groupedPostings).length === 0 ? (
                <div className="rounded-xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-[#102216] p-12 text-center text-gray-400 shadow-sm">
                    <div className="flex flex-col items-center gap-2">
                        <AlertCircle size={32} className="opacity-20" />
                        <p className="text-sm">Nenhum lançamento encontrado.</p>
                    </div>
                </div>
            ) : (
                Object.entries(groupedPostings).map(([month, monthPostings]) => {
                    const monthIds = monthPostings.map(p => p.id);
                    const allSelected = monthIds.every(id => selectedIds.has(id));
                    const someSelected = monthIds.some(id => selectedIds.has(id)) && !allSelected;

                    return (
                        <div key={month} className="space-y-4">
                            <div className="flex items-center gap-4 px-2">
                                <h2 className="text-sm font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest min-w-fit">
                                    {month}
                                </h2>
                                <div className="h-px flex-1 bg-gray-100 dark:bg-gray-800" />
                            </div>

                            <div className="rounded-xl border border-gray-100 dark:border-gray-800 bg-white dark:bg-[#102216] overflow-hidden shadow-sm">
                                <Table>
                                    <TableHeader className="bg-gray-50/50 dark:bg-gray-900/50">
                                        <TableRow className="hover:bg-transparent border-gray-100 dark:border-gray-800">
                                            <TableHead className="w-[40px] px-4">
                                                <div className="flex items-center gap-2">
                                                    <Checkbox
                                                        id={`select-${month}-header`}
                                                        checked={allSelected || (someSelected ? "indeterminate" : false)}
                                                        onCheckedChange={(checked) => toggleSelectAllMonth(monthIds, !!checked)}
                                                        className="h-3.5 w-3.5 border-gray-300 dark:border-gray-600"
                                                    />
                                                </div>
                                            </TableHead>
                                            <TableHead className="w-[140px] py-4 font-bold text-[10px] uppercase tracking-widest text-gray-400">Vencimento</TableHead>
                                            <TableHead className="py-4 font-bold text-[10px] uppercase tracking-widest text-gray-400">Descrição</TableHead>
                                            <TableHead className="w-[160px] py-4 font-bold text-[10px] uppercase tracking-widest text-gray-400">Categoria</TableHead>
                                            <TableHead className="w-[140px] py-4 font-bold text-[10px] uppercase tracking-widest text-gray-400 text-right">Valor</TableHead>
                                            <TableHead className="w-[100px] py-4 font-bold text-[10px] uppercase tracking-widest text-gray-400">Status</TableHead>
                                            <TableHead className="w-[120px] py-4 font-bold text-[10px] uppercase tracking-widest text-gray-400 text-center">Ações</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {monthPostings.map((posting) => {
                                            const status = getStatusGravity(posting);
                                            const isSelected = selectedIds.has(posting.id);

                                            return (
                                                <TableRow
                                                    key={posting.id}
                                                    className={cn(
                                                        "group border-gray-50 dark:border-gray-800 transition-colors",
                                                        isSelected ? "bg-blue-50/30 dark:bg-blue-900/10" : "hover:bg-gray-50/30 dark:hover:bg-gray-900/30"
                                                    )}
                                                >
                                                    <TableCell className="px-4">
                                                        <Checkbox
                                                            checked={isSelected}
                                                            onCheckedChange={() => toggleSelectOne(posting.id)}
                                                            className="h-4 w-4 border-gray-300 dark:border-gray-600 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                                                        />
                                                    </TableCell>
                                                    <TableCell className="py-4">
                                                        <div className="flex flex-col justify-center">
                                                            <span className={cn(
                                                                "font-semibold text-[13px] tracking-tight",
                                                                status.isOverdue ? "text-rose-600 dark:text-rose-400" : "text-gray-700 dark:text-gray-200"
                                                            )}>
                                                                {format(new Date(posting.due_date), "dd/MM/yyyy")}
                                                            </span>
                                                            {posting.payment_date && (
                                                                <span className="text-[10px] text-green-600 dark:text-green-500 font-medium">
                                                                    Pago em {format(new Date(posting.payment_date), "dd/MM")}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="py-4">
                                                        <div className="flex flex-col justify-center">
                                                            <span className={cn(
                                                                "font-bold text-sm tracking-tight",
                                                                status.isOverdue ? "text-rose-600 dark:text-rose-400" : "text-gray-900 dark:text-white"
                                                            )}>
                                                                {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                                                            </span>
                                                            <span className="text-[11px] text-gray-500 dark:text-gray-500 font-medium">
                                                                {posting.beneficiary}
                                                            </span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="py-4">
                                                        <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                                                            {posting.category_name ?? "—"}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="py-4 text-right">
                                                        <div className="flex flex-col items-end justify-center">
                                                            <span className={cn(
                                                                "font-bold text-sm tabular-nums tracking-tight",
                                                                status.isOverdue ? "text-rose-600 dark:text-rose-400" : (posting.type === 'payable' ? "text-red-500" : "text-[#13ec5b]")
                                                            )}>
                                                                {posting.type === 'payable' ? "- " : "+ "}
                                                                {new Intl.NumberFormat("pt-BR", {
                                                                    style: "currency",
                                                                    currency: "BRL",
                                                                }).format(Number(posting.amount) + Number(posting.fines || 0) + Number(posting.interest || 0))}
                                                            </span>
                                                            {((posting.fines || 0) > 0 || (posting.interest || 0) > 0) && (
                                                                <span className="text-[10px] text-gray-500 font-medium mt-0.5">
                                                                    (inclui taxas)
                                                                </span>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="py-4">
                                                        <Badge
                                                            className={cn(
                                                                "px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition-all border-none shadow-none",
                                                                status.color
                                                            )}
                                                            variant="secondary"
                                                        >
                                                            {status.label}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="py-4">
                                                        <div className="flex items-center justify-center gap-1">
                                                            <TooltipProvider delayDuration={0}>
                                                                {posting.status !== "paid" && (
                                                                    <Tooltip>
                                                                        <TooltipTrigger asChild>
                                                                            <Button
                                                                                variant="ghost"
                                                                                size="icon"
                                                                                className="h-8 w-8 rounded-full text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-500/10"
                                                                                onClick={() => handleMarkAsPaid(posting)}
                                                                            >
                                                                                <CheckCircle size={16} />
                                                                            </Button>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent>Marcar como Pago</TooltipContent>
                                                                    </Tooltip>
                                                                )}

                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 rounded-full text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                                                                            onClick={() => handleCopyWhatsApp(posting)}
                                                                        >
                                                                            <svg
                                                                                viewBox="0 0 24 24"
                                                                                fill="currentColor"
                                                                                className="h-4 w-4"
                                                                            >
                                                                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L0 24l6.335-1.662c1.72.937 3.659 1.432 5.628 1.433h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.415-8.417" />
                                                                            </svg>
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>Copiar para WhatsApp</TooltipContent>
                                                                </Tooltip>

                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 rounded-full text-gray-500 hover:text-gray-900 border-transparent hover:bg-gray-100 dark:hover:bg-gray-800"
                                                                            onClick={() => onEditPosting ? onEditPosting(posting) : onSelectPosting(posting)}
                                                                        >
                                                                            <Edit3 size={16} />
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>Editar</TooltipContent>
                                                                </Tooltip>

                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 rounded-full text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10"
                                                                            onClick={() => handleDelete(posting)}
                                                                        >
                                                                            <Trash2 size={16} />
                                                                        </Button>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>Excluir Lançamento</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    );
                })
            )}

            {/* Bulk Action Bar */}
            {selectedIds.size > 0 && (
                <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-4 duration-300">
                    <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white px-6 py-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] flex items-center gap-6 border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                            <div className="h-7 w-7 bg-blue-600 rounded-lg flex items-center justify-center font-bold text-xs text-white">
                                {selectedIds.size}
                            </div>
                            <span className="text-sm font-semibold tracking-tight">Selecionados</span>
                        </div>

                        <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

                        <div className="flex items-center gap-2">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleBulkPay}
                                className="h-9 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 gap-2 font-semibold text-xs"
                            >
                                <CheckCircle size={16} />
                                Pagar
                            </Button>

                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleBulkDelete}
                                className="h-9 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 gap-2 font-semibold text-xs"
                            >
                                <Trash2 size={16} />
                                Excluir
                            </Button>
                        </div>

                        <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setSelectedIds(new Set())}
                            className="h-8 w-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
                        >
                            <X size={18} />
                        </Button>
                    </div>
                </div>
            )}
            {/* Confirmation Dialogs */}
            <ConfirmDialog
                isOpen={!!confirmDeletePosting}
                onClose={() => setConfirmDeletePosting(null)}
                onConfirm={executeDelete}
                title="Excluir Lançamento"
                description={`Tem certeza que deseja remover o lançamento "${confirmDeletePosting?.title}"? Esta ação não pode ser desfeita.`}
            />

            <ConfirmDialog
                isOpen={confirmBulkDelete}
                onClose={() => setConfirmBulkDelete(false)}
                onConfirm={executeBulkDelete}
                title="Excluir Lançamentos"
                description={`Tem certeza que deseja remover os ${selectedIds.size} lançamentos selecionados? Esta ação não pode ser desfeita.`}
            />
        </div>
    );
}
