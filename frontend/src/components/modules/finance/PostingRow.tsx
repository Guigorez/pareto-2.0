import { FinancialPosting } from "@/types/finance";
import { TableRow, TableCell } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CheckCircle, Edit3, Trash2 } from "lucide-react";
import { format, isBefore } from "date-fns";
import { cn } from "@/lib/utils";

interface PostingRowProps {
    posting: FinancialPosting;
    isSelected: boolean;
    onToggleSelect: (id: number) => void;
    onMarkAsPaid: (posting: FinancialPosting) => void;
    onDelete: (posting: FinancialPosting) => void;
    onEdit: (posting: FinancialPosting) => void;
    onSelect: (posting: FinancialPosting) => void;
    onCopyWhatsApp: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; isOverdue: boolean };
}

export function PostingRow({
    posting,
    isSelected,
    onToggleSelect,
    onMarkAsPaid,
    onDelete,
    onEdit,
    onSelect,
    onCopyWhatsApp,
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
            <TableCell className="py-4">
                <div className="flex items-center justify-center gap-1">
                    <TooltipProvider delayDuration={0}>
                        {posting.status !== "paid" && (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-11 w-11 rounded-full text-green-700 hover:text-green-800 hover:bg-green-100 dark:hover:bg-green-500/10"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onMarkAsPaid(posting);
                                        }}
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
                                    className="h-11 w-11 rounded-full text-blue-700 hover:text-blue-800 hover:bg-blue-100 dark:hover:bg-blue-500/10"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onCopyWhatsApp(posting);
                                    }}
                                >
                                    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-[16px]">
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
                                    className="h-11 w-11 rounded-full text-slate-600 hover:text-slate-800 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onEdit(posting);
                                    }}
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
                                    className="h-11 w-11 rounded-full text-red-600 hover:text-red-800 hover:bg-red-100 dark:hover:bg-red-500/10"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDelete(posting);
                                    }}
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
}
