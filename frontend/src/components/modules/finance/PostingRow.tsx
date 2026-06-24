import { FinancialPosting } from "@/types/finance";
import { TableRow, TableCell } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface PostingRowProps {
    posting: FinancialPosting;
    isSelected: boolean;
    onToggleSelect: (id: number) => void;
    onSelect: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; indicator: string };
}

export function PostingRow({
    posting,
    isSelected,
    onToggleSelect,
    onSelect,
    getStatus
}: PostingRowProps) {
    const status = getStatus(posting);

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    return (
        <TableRow
            className={cn(
                "group border-gray-100 transition-colors cursor-pointer",
                isSelected ? "bg-gray-100" : "hover:bg-gray-50"
            )}
            onClick={() => onSelect(posting)}
        >
            <TableCell className="px-8 text-center">
                <div className="flex items-center justify-center h-11 w-11">
                    <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(posting.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-[18px] h-[18px] rounded-[4px] border-gray-300 data-[state=checked]:bg-gray-900 data-[state=checked]:text-white"
                    />
                </div>
            </TableCell>
            <TableCell className="px-8 py-4 whitespace-nowrap">
                <span className="text-gray-900 font-mono tabular-nums text-[13px]">
                    {format(new Date(posting.due_date + "T00:00:00"), "dd/MM/yyyy")}
                </span>
            </TableCell>
            <TableCell className="px-8 py-4">
                <div className="flex items-center gap-2">
                    {posting.type === 'receivable' ? (
                        <ArrowDownRight size={16} className="text-green-500 shrink-0" />
                    ) : (
                        <ArrowUpRight size={16} className="text-slate-400 shrink-0" />
                    )}
                    <span className="text-gray-900 font-medium text-[14px]">
                        {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                    </span>
                </div>
            </TableCell>
            <TableCell className="px-8 py-4">
                <span className="text-gray-600 text-[13px]">
                    {posting.beneficiary}
                </span>
            </TableCell>
            <TableCell className="px-8 py-4">
                <div className="flex items-center gap-2">
                    <div className={cn("w-1.5 h-1.5 rounded-full", status.indicator)} />
                    <span className={cn("text-[13px]", status.color)}>
                        {status.label}
                    </span>
                </div>
            </TableCell>
            <TableCell className="px-8 py-4 text-right">
                <span className={cn(
                    "font-mono tabular-nums text-[14px] font-semibold",
                    posting.type === 'receivable' ? "text-green-600" : "text-gray-900"
                )}>
                    {posting.type === 'receivable' ? '+' : '-'}{formatCurrency(posting.amount)}
                </span>
            </TableCell>
        </TableRow>
    );
}
