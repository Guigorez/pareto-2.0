import { FinancialPosting } from "@/types/finance";
import { format, isBefore, isToday, addDays } from "date-fns";
import { Clock, AlertCircle } from "lucide-react";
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
            return { label: "Pago", color: "text-emerald-600", indicator: "bg-emerald-500" };
        }
        
        const isOverdue = isBefore(dueDate, today);
        if (isOverdue) {
            return { label: "Vencido", color: "text-rose-600", indicator: "bg-rose-500" };
        }
        
        if (isToday(dueDate)) {
            return { label: "Pagar hoje", color: "text-amber-600", indicator: "bg-amber-500" };
        }

        const twoDaysFromNow = addDays(today, 2);
        if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
            return { label: "Próximo", color: "text-blue-600", indicator: "bg-blue-500" };
        }
        
        return { label: "Pendente", color: "text-gray-500", indicator: "bg-gray-300" };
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
        <div className="relative pb-20">
            <h1 className="sr-only">Finance Postings</h1>
            
            {isLoading && (
                <div className="flex items-center justify-center py-12">
                    <Clock className="w-5 h-5 animate-spin text-gray-400" />
                    <span className="ml-3 text-gray-500 text-[14px]">Carregando dados financeiros...</span>
                </div>
            )}

            {!isLoading && sortedPostings.length === 0 ? (
                <div className="border border-gray-200 bg-white rounded-2xl p-16 text-center shadow-sm max-w-prose mx-auto mt-8">
                    <div className="flex flex-col items-center gap-3">
                        <AlertCircle size={32} className="text-gray-400" />
                        <p className="text-gray-600 text-[14px]">Nenhum lançamento encontrado para os filtros atuais.</p>
                    </div>
                </div>
            ) : (
                !isLoading && (
                    <div className="border border-gray-200 rounded-2xl bg-white overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                            <Table className="w-full text-left border-collapse">
                                <TableHeader className="bg-gray-50 border-b border-gray-200">
                                    <TableRow className="hover:bg-transparent border-none">
                                        <TableHead className="w-[60px] px-8 text-center">
                                            <div className="flex items-center justify-center h-11 w-11">
                                                <Checkbox
                                                    checked={allSelected || (someSelected ? "indeterminate" : false)}
                                                    onCheckedChange={(checked) => handleToggleSelectAll(!!checked)}
                                                    className="w-[18px] h-[18px] rounded-[4px] border-gray-300 data-[state=checked]:bg-gray-900 data-[state=checked]:text-white"
                                                />
                                            </div>
                                        </TableHead>
                                        <TableHead className="px-8 py-3 text-gray-500 text-[12px] font-medium">Vencimento</TableHead>
                                        <TableHead className="px-8 py-3 text-gray-500 text-[12px] font-medium">Descrição</TableHead>
                                        <TableHead className="px-8 py-3 text-gray-500 text-[12px] font-medium">Favorecido</TableHead>
                                        <TableHead className="px-8 py-3 text-gray-500 text-[12px] font-medium">Status</TableHead>
                                        <TableHead className="px-8 py-3 text-gray-500 text-[12px] font-medium text-right">Valor</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody className="divide-y divide-gray-100">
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
