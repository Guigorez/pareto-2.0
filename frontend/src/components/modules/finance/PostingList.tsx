import { FinancialPosting } from "@/types/finance";
import { format, isBefore, isToday, addDays } from "date-fns";
import { Clock, AlertCircle, ReceiptText } from "lucide-react";
import {
    useUpdatePosting,
    useDeletePosting
} from "@/hooks/use-finance";
import { toast } from "sonner";
import { useState } from "react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { BulkActionBar } from "./BulkActionBar";
import { Table, TableHeader, TableBody, TableRow, TableHead } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { PostingRow } from "./PostingRow";

interface PostingListProps {
    postings: FinancialPosting[];
    onSelectPosting: (posting: FinancialPosting) => void;
    onEditPosting?: (posting: FinancialPosting) => void;
    isLoading?: boolean;
}

export function PostingList({ postings, onSelectPosting, isLoading }: PostingListProps) {
    const { mutateAsync: updatePosting } = useUpdatePosting();
    const { mutateAsync: deletePosting } = useDeletePosting();

    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [confirmDeletePosting, setConfirmDeletePosting] = useState<FinancialPosting | null>(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

    const getStatusSemantic = (posting: FinancialPosting) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        if (posting.status === "paid") {
            return { 
                label: "Pago", 
                color: "text-emerald-700 dark:text-emerald-300", 
                indicator: "bg-emerald-500",
                bg: "bg-emerald-500/10 border-emerald-500/20"
            };
        }
        
        const isOverdue = isBefore(dueDate, today);
        if (isOverdue) {
            return { 
                label: "Vencido", 
                color: "text-rose-700 dark:text-rose-300", 
                indicator: "bg-rose-500 animate-pulse",
                bg: "bg-rose-500/10 border-rose-500/20"
            };
        }
        
        if (isToday(dueDate)) {
            return { 
                label: "Pagar hoje", 
                color: "text-amber-700 dark:text-amber-300", 
                indicator: "bg-amber-500",
                bg: "bg-amber-500/10 border-amber-500/20"
            };
        }

        const twoDaysFromNow = addDays(today, 2);
        if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
            return { 
                label: "Próximo", 
                color: "text-blue-700 dark:text-blue-300", 
                indicator: "bg-blue-500",
                bg: "bg-blue-500/10 border-blue-500/20"
            };
        }
        
        return { 
            label: "Pendente", 
            color: "text-muted-foreground", 
            indicator: "bg-muted-foreground/40",
            bg: "bg-muted/40 border-border"
        };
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

    const handleBulkRevert = async () => {
        const selectedCount = selectedIds.size;
        try {
            await Promise.all(
                Array.from(selectedIds).map(id =>
                    updatePosting({
                        id,
                        data: { status: "pending", payment_date: null }
                    })
                )
            );
            toast.success(`${selectedCount} lançamentos retornados para "A Pagar"!`);
            setSelectedIds(new Set());
        } catch (error) {
            toast.error("Erro ao reverter pagamentos em lote");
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

    const handleToggleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedIds(new Set(postings.map(p => p.id)));
        } else {
            setSelectedIds(new Set());
        }
    };

    const handleToggleSelectOne = (id: number) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    // Flatten and sort postings chronologically
    const sortedPostings = [...postings].sort((a, b) => new Date(a.due_date).getTime() - new Date(b.due_date).getTime());
    const allSelected = sortedPostings.length > 0 && selectedIds.size === sortedPostings.length;
    const someSelected = selectedIds.size > 0 && !allSelected;
    const selectedPostings = postings.filter(p => selectedIds.has(p.id));
    const canPay = selectedPostings.some(p => p.status !== "paid");
    const canRevert = selectedPostings.some(p => p.status === "paid");

    return (
        <div className="relative pb-16">
            <h1 className="sr-only">Lançamentos Financeiros</h1>
            
            {isLoading && (
                <div className="flex items-center justify-center py-16 text-muted-foreground gap-3">
                    <Clock className="w-5 h-5 animate-spin text-primary" />
                    <span className="text-xs font-semibold uppercase tracking-wider">Carregando dados financeiros...</span>
                </div>
            )}

            {!isLoading && sortedPostings.length === 0 ? (
                <div className="border border-border/80 bg-card rounded-xl p-12 text-center shadow-2xs max-w-lg mx-auto mt-4">
                    <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center text-muted-foreground">
                            <ReceiptText className="w-6 h-6" />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-foreground">Nenhum lançamento encontrado</h4>
                            <p className="text-xs text-muted-foreground mt-1">
                                Não há títulos correspondentes ao período e filtros selecionados.
                            </p>
                        </div>
                    </div>
                </div>
            ) : (
                !isLoading && (
                    <div className="border border-border rounded-xl bg-card overflow-hidden shadow-2xs">
                        <div className="overflow-x-auto">
                            <Table className="w-full text-left border-collapse text-xs">
                                <TableHeader className="bg-muted/40 text-muted-foreground border-b border-border font-bold uppercase tracking-wider text-[10px]">
                                    <TableRow className="hover:bg-transparent border-none">
                                        <TableHead className="w-[48px] px-4 text-center">
                                            <div className="flex items-center justify-center">
                                                <Checkbox
                                                    checked={allSelected || (someSelected ? "indeterminate" : false)}
                                                    onCheckedChange={(checked) => handleToggleSelectAll(!!checked)}
                                                    className="w-4 h-4 rounded-md border-border data-[state=checked]:bg-zinc-900 data-[state=checked]:text-white dark:data-[state=checked]:bg-white dark:data-[state=checked]:text-zinc-950"
                                                />
                                            </div>
                                        </TableHead>
                                        <TableHead className="px-4 py-3 font-semibold">Vencimento</TableHead>
                                        <TableHead className="px-4 py-3 font-semibold">Descrição</TableHead>
                                        <TableHead className="px-4 py-3 font-semibold">Favorecido / Fornecedor</TableHead>
                                        <TableHead className="px-4 py-3 font-semibold">Status</TableHead>
                                        <TableHead className="px-4 py-3 font-semibold text-right">Valor</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-border">
                                    {sortedPostings.map((posting) => (
                                        <PostingRow
                                            key={posting.id}
                                            posting={posting}
                                            isSelected={selectedIds.has(posting.id)}
                                            onToggleSelect={handleToggleSelectOne}
                                            onSelect={onSelectPosting}
                                            getStatus={getStatusSemantic}
                                        />
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </div>
                )
            )}

            <BulkActionBar
                selectedCount={selectedIds.size}
                onPay={handleBulkPay}
                onRevert={handleBulkRevert}
                onDelete={() => setConfirmBulkDelete(true)}
                onClear={() => setSelectedIds(new Set())}
                showPay={canPay}
                showRevert={canRevert}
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
