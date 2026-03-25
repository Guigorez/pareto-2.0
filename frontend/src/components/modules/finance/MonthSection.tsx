import { FinancialPosting } from "@/types/finance";
import { Table, TableHeader, TableBody, TableRow, TableHead } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { PostingRow } from "./PostingRow";

interface MonthSectionProps {
    sortKey: string;
    label: string;
    postings: FinancialPosting[];
    isExpanded: boolean;
    onToggleExpand: (sortKey: string) => void;
    selectedIds: Set<number>;
    onToggleSelectOne: (id: number) => void;
    onToggleSelectAll: (ids: number[], checked: boolean) => void;
    onMarkAsPaid: (posting: FinancialPosting) => void;
    onDelete: (posting: FinancialPosting | any) => void;
    onEdit: (posting: FinancialPosting) => void;
    onSelect: (posting: FinancialPosting) => void;
    onCopyWhatsApp: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; isOverdue: boolean };
}

export function MonthSection({
    sortKey,
    label,
    postings,
    isExpanded,
    onToggleExpand,
    selectedIds,
    onToggleSelectOne,
    onToggleSelectAll,
    onMarkAsPaid,
    onDelete,
    onEdit,
    onSelect,
    onCopyWhatsApp,
    getStatus
}: MonthSectionProps) {
    const monthIds = postings.map(p => p.id);
    const allSelected = monthIds.every(id => selectedIds.has(id));
    const someSelected = monthIds.some(id => selectedIds.has(id)) && !allSelected;

    return (
        <div className="space-y-4">
            <div
                className="flex items-center gap-4 px-2 cursor-pointer group/header"
                onClick={() => onToggleExpand(sortKey)}
            >
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 transition-transform duration-200"
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleExpand(sortKey);
                    }}
                >
                    <MoreHorizontal 
                        size={18} 
                        className={cn(
                            "transition-all duration-200",
                            isExpanded ? "rotate-0 text-blue-500" : "-rotate-90 text-gray-500"
                        )} 
                    />
                </Button>
                <h2 className={cn(
                    "text-xs font-bold uppercase tracking-widest min-w-fit transition-colors",
                    isExpanded ? "text-blue-700 dark:text-blue-200" : "text-[#475569] dark:text-[#94a3b8]"
                )}>
                    {label}
                </h2>
                <span className="text-[10px] font-medium text-[#1e293b] dark:text-[#f1f5f9] bg-[#e2e8f0] dark:bg-slate-800 px-1.5 py-0.5 rounded">
                    {postings.length}
                </span>
                <div className="h-px flex-1 bg-[#e2e8f0] dark:bg-slate-800 group-hover/header:bg-blue-100 dark:group-hover/header:bg-blue-900/30 text-slate-600" />
            </div>

            {isExpanded && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#FFFFFF] dark:bg-[#102216] overflow-hidden shadow-sm animate-in fade-in slide-in-from-top-1 duration-200">
                    <Table>
                        <TableHeader className="bg-slate-300/50 dark:bg-[#0f172a]/50">
                            <TableRow className="hover:bg-transparent border-gray-100 dark:border-gray-800">
                                <TableHead className="w-[40px] px-2 text-center">
                                    <div className="flex items-center justify-center h-11 w-11">
                                        <Checkbox
                                            id={`select-${sortKey}-header`}
                                            checked={allSelected || (someSelected ? "indeterminate" : false)}
                                            onCheckedChange={(checked) => onToggleSelectAll(monthIds, !!checked)}
                                            className="w-5 h-[20px] border-gray-400 dark:border-gray-500"
                                        />
                                    </div>
                                </TableHead>
                                <TableHead className="w-[140px] py-4 font-bold text-[10px] uppercase tracking-widest text-slate-600 dark:text-slate-400">Vencimento</TableHead>
                                <TableHead className="py-4 font-bold text-[10px] uppercase tracking-widest text-slate-600 dark:text-slate-400">Descrição</TableHead>
                                <TableHead className="w-[160px] py-4 font-bold text-[10px] uppercase tracking-widest text-slate-600 dark:text-slate-400">Categoria</TableHead>
                                <TableHead className="w-[140px] py-4 font-bold text-[10px] uppercase tracking-widest text-slate-600 dark:text-slate-400 text-right">Valor</TableHead>
                                <TableHead className="w-[100px] py-4 font-bold text-[10px] uppercase tracking-widest text-slate-600 dark:text-slate-400">Status</TableHead>
                                <TableHead className="w-[120px] py-4 font-bold text-[10px] uppercase tracking-widest text-slate-600 dark:text-slate-400 text-center">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {postings.map((posting) => (
                                <PostingRow
                                    key={posting.id}
                                    posting={posting}
                                    isSelected={selectedIds.has(posting.id)}
                                    onToggleSelect={onToggleSelectOne}
                                    onMarkAsPaid={onMarkAsPaid}
                                    onDelete={onDelete}
                                    onEdit={onEdit}
                                    onSelect={onSelect}
                                    onCopyWhatsApp={onCopyWhatsApp}
                                    getStatus={getStatus}
                                />
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
}
