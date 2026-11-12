"use client";

import { BareButton } from "@/components/ui/button"
import { FinancialPosting } from "@/types/finance";
import { TableRow, TableCell } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
    ArrowUpRight, 
    ArrowDownRight, 
    Tag, 
    MoreHorizontal, 
    Eye, 
    Edit2, 
    Trash2, 
    CheckCircle2, 
    RotateCcw 
} from "lucide-react";
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuShortcut,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { TagBadge } from "@/components/ui/tag-badge";
import { Badge } from "@/components/ui/badge";

interface PostingRowProps {
    posting: FinancialPosting;
    isSelected: boolean;
    onToggleSelect: (id: number) => void;
    onSelect: (posting: FinancialPosting) => void;
    onEdit?: (posting: FinancialPosting) => void;
    onDelete?: (posting: FinancialPosting) => void;
    onToggleStatus?: (posting: FinancialPosting) => void;
    getStatus: (posting: FinancialPosting) => { label: string; color: string; indicator: string; bg?: string };
}

export function PostingRow({
    posting,
    isSelected,
    onToggleSelect,
    onSelect,
    onEdit,
    onDelete,
    onToggleStatus,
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
    const isPaid = posting.status === 'paid';

    let formattedDate = "—";
    let formattedDayOfWeek = "";
    if (posting.due_date) {
        try {
            const parsed = new Date(posting.due_date + "T00:00:00");
            if (!isNaN(parsed.getTime())) {
                formattedDate = format(parsed, "dd/MM/yyyy");
                formattedDayOfWeek = format(parsed, "EEEE", { locale: ptBR });
            }
        } catch {
            formattedDate = posting.due_date;
        }
    }

    const categoryDisplayName = posting.category_name || (posting as { category?: { name?: string } }).category?.name;
    const statusVariant = status.label === "Pago"
        ? "success"
        : status.label === "Vencido"
            ? "danger"
            : status.label === "Pagar hoje"
                ? "warning"
                : status.label === "Próximo"
                    ? "info"
                    : "secondary";

    return (
        <TableRow
            className={cn(
                "group border-b border-zinc-200/60 dark:border-zinc-800/60 transition-colors cursor-pointer text-xs",
                isSelected ? "bg-zinc-100/70 dark:bg-zinc-900/60" : "hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
            )}
            onClick={() => onSelect(posting)}
        >
            {/* Multi-select Checkbox */}
            <TableCell className="w-[48px] px-4 py-3.5 text-center">
                <div className="flex items-center justify-center">
                    <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => onToggleSelect(posting.id)}
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            </TableCell>
            
            {/* Vencimento */}
            <TableCell className="px-4 py-3.5 whitespace-nowrap">
                <div className="flex flex-col">
                    <span className="text-foreground font-mono font-semibold text-xs tabular-nums">
                        {formattedDate}
                    </span>
                    {formattedDayOfWeek && (
                        <span className="text-[10px] text-muted-foreground capitalize font-medium">
                            {formattedDayOfWeek}
                        </span>
                    )}
                </div>
            </TableCell>

            {/* Descrição & Categoria */}
            <TableCell className="px-4 py-3.5">
                <div className="flex items-center gap-2.5 max-w-[340px]">
                    <div className={cn(
                        "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border",
                        isReceivable
                            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                            : "bg-zinc-100 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground"
                    )}>
                        {isReceivable ? (
                            <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground" />
                        )}
                    </div>
                    <div className="min-w-0">
                        <span className="text-foreground font-semibold text-xs truncate block" title={posting.title}>
                            {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                        </span>
                        {categoryDisplayName && (
                            <TagBadge color="#64748b" className="mt-0.5 max-w-full font-medium">
                                <Tag className="size-2.5" />
                                <span className="truncate">{categoryDisplayName}</span>
                            </TagBadge>
                        )}
                    </div>
                </div>
            </TableCell>

            {/* Favorecido / Fornecedor */}
            <TableCell className="px-4 py-3.5">
                <span className="text-muted-foreground font-medium text-xs truncate block max-w-[200px]" title={posting.beneficiary}>
                    {posting.beneficiary || "—"}
                </span>
            </TableCell>

            {/* Status Badge */}
            <TableCell className="px-4 py-3.5 whitespace-nowrap">
                <Badge variant={statusVariant} size="sm" dot>
                    {status.label}
                </Badge>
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

            {/* Ações (··· Dropdown Menu) */}
            <TableCell className="px-4 py-3.5 text-center w-[48px]" onClick={(e) => e.stopPropagation()}>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <BareButton
                            type="button"
                            className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted data-[state=open]:text-foreground transition-colors cursor-pointer"
                            title="Ações do lançamento"
                        >
                            <MoreHorizontal className="w-4 h-4" />
                        </BareButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem 
                            onClick={() => onSelect(posting)} 
                            className="gap-2 cursor-pointer"
                        >
                            <Eye className="w-4 h-4 text-muted-foreground" />
                            <span className="flex-1">Ver Detalhes</span>
                            <DropdownMenuShortcut>↵</DropdownMenuShortcut>
                        </DropdownMenuItem>

                        {onEdit && (
                            <DropdownMenuItem 
                                onClick={() => onEdit(posting)} 
                                className="gap-2 cursor-pointer"
                            >
                                <Edit2 className="w-4 h-4 text-muted-foreground" />
                                <span className="flex-1">Editar</span>
                                <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
                            </DropdownMenuItem>
                        )}

                        {onToggleStatus && (
                            <DropdownMenuItem 
                                onClick={() => onToggleStatus(posting)} 
                                className="gap-2 cursor-pointer"
                            >
                                {isPaid ? (
                                    <>
                                        <RotateCcw className="w-4 h-4 text-amber-600" />
                                        <span className="flex-1">Marcar Pendente</span>
                                        <DropdownMenuShortcut>⌘P</DropdownMenuShortcut>
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                        <span className="flex-1">Marcar Pago</span>
                                        <DropdownMenuShortcut>⌘P</DropdownMenuShortcut>
                                    </>
                                )}
                            </DropdownMenuItem>
                        )}

                        {onDelete && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                    variant="destructive"
                                    onClick={() => onDelete(posting)} 
                                    className="gap-2 cursor-pointer"
                                >
                                    <Trash2 className="w-4 h-4" />
                                    <span className="flex-1">Excluir</span>
                                    <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
                                </DropdownMenuItem>
                            </>
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </TableCell>
        </TableRow>
    );
}
