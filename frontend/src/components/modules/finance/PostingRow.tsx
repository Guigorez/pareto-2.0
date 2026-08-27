import { FinancialPosting } from "@/types/finance";
import { TableRow, TableCell } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { ArrowUpRight, ArrowDownRight, Tag } from "lucide-react";
import { cn } from "@/lib/utils";

interface PostingRowProps {
    posting: FinancialPosting;
    isSelected: boolean;
    onToggleSelect: (id: number) => void;
    onSelect: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; indicator: string; bg?: string };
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

    const isReceivable = posting.type === 'receivable';

    return (
        <TableRow
            className={cn(
                "group border-b border-border/70 transition-colors cursor-pointer text-xs",
                isSelected ? "bg-muted/60" : "hover:bg-muted/30"
            )}
            onClick={() => onSelect(posting)}
        >
            <TableCell className="w-[48px] px-4 py-3.5 text-center">
                <div className="flex items-center justify-center">
                    <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(posting.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-4 h-4 rounded-md border-border data-[state=checked]:bg-zinc-900 data-[state=checked]:text-white dark:data-[state=checked]:bg-white dark:data-[state=checked]:text-zinc-950"
                    />
                </div>
            </TableCell>
            
            {/* Vencimento */}
            <TableCell className="px-4 py-3.5 whitespace-nowrap">
                <div className="flex flex-col">
                    <span className="text-foreground font-mono font-medium text-xs tabular-nums">
                        {format(new Date(posting.due_date + "T00:00:00"), "dd/MM/yyyy")}
                    </span>
                    <span className="text-[10px] text-muted-foreground capitalize">
                        {format(new Date(posting.due_date + "T00:00:00"), "EEEE", { locale: ptBR })}
                    </span>
                </div>
            </TableCell>

            {/* Descrição & Categoria */}
            <TableCell className="px-4 py-3.5">
                <div className="flex items-center gap-2.5 max-w-[340px]">
                    <div className={cn(
                        "w-6 h-6 rounded-md flex items-center justify-center shrink-0 shadow-2xs border",
                        isReceivable 
                            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400" 
                            : "bg-zinc-100 dark:bg-zinc-800 border-border text-muted-foreground"
                    )}>
                        {isReceivable ? (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                        ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                    </div>
                    <div className="min-w-0">
                        <span className="text-foreground font-semibold text-xs truncate block" title={posting.title}>
                            {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                        </span>
                        {(posting.category_name || (posting as any).category?.name) && (
                            <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                                <Tag className="w-2.5 h-2.5" />
                                <span className="truncate">{posting.category_name || (posting as any).category?.name}</span>
                            </div>
                        )}
                    </div>
                </div>
            </TableCell>

            {/* Favorecido */}
            <TableCell className="px-4 py-3.5">
                <span className="text-muted-foreground font-medium text-xs truncate block max-w-[200px]" title={posting.beneficiary}>
                    {posting.beneficiary || "—"}
                </span>
            </TableCell>

            {/* Status */}
            <TableCell className="px-4 py-3.5 whitespace-nowrap">
                <div className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shadow-2xs",
                    status.bg || "bg-muted/50 border-border"
                )}>
                    <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", status.indicator)} />
                    <span className={cn(status.color)}>
                        {status.label}
                    </span>
                </div>
            </TableCell>

            {/* Valor */}
            <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                <span className={cn(
                    "font-mono tabular-nums text-xs font-bold",
                    isReceivable ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                )}>
                    {isReceivable ? '+' : '-'}{formatCurrency(posting.amount)}
                </span>
            </TableCell>
        </TableRow>
    );
}
