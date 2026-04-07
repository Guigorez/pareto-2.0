import { FinancialPosting } from "@/types/finance";
import { TableRow, TableCell } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

interface PostingRowProps {
    posting: FinancialPosting;
    isSelected: boolean;
    onToggleSelect: (id: number) => void;
    onSelect: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; isOverdue: boolean };
}

export function PostingRow({
    posting,
    isSelected,
    onToggleSelect,
    onSelect,
    getStatus
}: PostingRowProps) {
    const status = getStatus(posting);

    return (
        <TableRow
            className={cn(
                "group border-slate-100 dark:border-slate-800 transition-colors cursor-pointer",
                isSelected ? "bg-blue-100/30 dark:bg-blue-900/10" : "hover:bg-slate-100/30 dark:hover:bg-slate-800/30"
            )}
            onClick={() => onSelect(posting)}
        >
            <TableCell className="px-2 text-center">
                <div className="flex items-center justify-center h-11 w-11">
                    <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(posting.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-5 h-[20px] border-gray-400 dark:border-gray-500 data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600"
                    />
                </div>
            </TableCell>
            <TableCell className="py-4">
                <div className="flex flex-col justify-center">
                    <span className={cn(
                        "font-semibold text-[13px] tracking-tight",
                        status.isOverdue ? "text-rose-600 dark:text-rose-400" : "text-gray-700 dark:text-gray-200"
                    )}>
                        {format(new Date(posting.due_date + "T00:00:00"), "dd/MM/yyyy")}
                    </span>
                    {posting.payment_date && (
                        <span className="text-[10px] text-green-600 dark:text-green-500 font-medium">
                            Pago em {format(new Date(posting.payment_date + "T00:00:00"), "dd/MM")}
                        </span>
                    )}
                </div>
            </TableCell>
            <TableCell className="py-4">
                <div className="flex flex-col justify-center">
                    <span className={cn(
                        "font-bold text-sm tracking-tight",
                        status.isOverdue ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-[#f8fafc]"
                    )}>
                        {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                    </span>
                    <span className="text-[11px] text-gray-600 dark:text-gray-400 font-medium">
                        {posting.beneficiary}
                    </span>
                </div>
            </TableCell>
            <TableCell className="py-4">
                <span className="text-[12px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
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
                        <span className="text-[10px] text-gray-600 dark:text-gray-400 font-medium mt-0.5">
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
        </TableRow>
    );
}
