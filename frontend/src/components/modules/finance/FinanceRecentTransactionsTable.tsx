"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
    ReceiptText,
    Search,
    X,
    Filter,
    ArrowRight,
    ArrowDownRight,
    ArrowUpRight,
    CheckCircle2,
    AlertCircle,
    Clock,
} from "lucide-react";
import { DataTableShell } from "@/components/layout/page/DataTableShell";
import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell,
    TableEmpty,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { BareButton, Button } from "@/components/ui/button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { TagBadge } from "@/components/ui/tag-badge";
import { formatCurrency, cn } from "@/lib/utils";
import type { PostingStatus } from "@/types/finance";

export interface RecentTransactionItem {
    id: number;
    type: "payable" | "receivable";
    title: string;
    beneficiary: string;
    category: string;
    date: string;
    amount: number;
    status: PostingStatus;
    rawDate?: string | null;
}

interface FinanceRecentTransactionsTableProps {
    transactions: RecentTransactionItem[];
    showBalances: boolean;
    className?: string;
}

export function FinanceRecentTransactionsTable({
    transactions,
    showBalances,
    className,
}: FinanceRecentTransactionsTableProps) {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("all");

    const filtered = transactions.filter((tx) => {
        const matchesQuery =
            !search.trim() ||
            tx.title.toLowerCase().includes(search.toLowerCase()) ||
            tx.beneficiary.toLowerCase().includes(search.toLowerCase()) ||
            tx.category.toLowerCase().includes(search.toLowerCase());

        if (!matchesQuery) return false;

        if (statusFilter === "all") return true;
        if (statusFilter === "in") return tx.type === "receivable";
        if (statusFilter === "out") return tx.type === "payable";
        if (statusFilter === "paid") return tx.status === "paid";
        if (statusFilter === "pending") return tx.status === "pending";
        if (statusFilter === "overdue") return tx.status === "overdue";

        return true;
    });

    return (
        <DataTableShell
            className={className}
            title={
                <span className="flex items-center gap-2">
                    <ReceiptText className="size-4 text-indigo-500" />
                    Log Financeiro & Movimentações
                </span>
            }
            toolbar={
                <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted-foreground">
                        Últimas movimentações de entrada e saída registradas no sistema.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder="Filtrar extrato..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-44 sm:w-52 h-8 min-h-8 max-sm:h-10 max-sm:min-h-10 pl-8 pr-7 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs font-medium rounded-lg"
                            />
                            {search && (
                                <BareButton
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </BareButton>
                            )}
                        </div>

                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger size="sm" className="h-8 px-2.5 text-xs bg-zinc-50/70 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs rounded-lg font-medium gap-1.5">
                                <Filter className="w-3 h-3 text-muted-foreground" />
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 shadow-md rounded-lg text-xs">
                                <SelectItem value="all">Todos os Status</SelectItem>
                                <SelectItem value="in">Apenas Entradas</SelectItem>
                                <SelectItem value="out">Apenas Saídas</SelectItem>
                                <SelectItem value="paid">Pagos / Liquidados</SelectItem>
                                <SelectItem value="pending">Pendentes</SelectItem>
                                <SelectItem value="overdue">Atrasados</SelectItem>
                            </SelectContent>
                        </Select>

                        <Link href="/financeiro/lancamentos">
                            <Button
                                variant="outline"
                                size="action"
                                className="gap-1.5 shadow-2xs"
                            >
                                <span>Ver Todos</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                        </Link>
                    </div>
                </div>
            }
        >
            <Table className="min-w-[760px] w-full whitespace-nowrap text-left text-xs">
                <TableHeader className="bg-zinc-50/70 dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 font-medium text-[11px]">
                    <TableRow>
                        <TableHead className="px-5 py-3 font-medium">Tipo</TableHead>
                        <TableHead className="px-5 py-3 font-medium">Descrição & Favorecido</TableHead>
                        <TableHead className="px-5 py-3 font-medium">Vencimento</TableHead>
                        <TableHead className="px-5 py-3 font-medium">Categoria</TableHead>
                        <TableHead className="px-5 py-3 font-medium">Status</TableHead>
                        <TableHead className="px-5 py-3 font-medium text-right">Valor</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                    {filtered.slice(0, 10).map((tx) => {
                        const isReceivable = tx.type === "receivable";
                        const isPaid = tx.status === "paid";
                        const isOverdue = tx.status === "overdue";

                        return (
                            <TableRow key={tx.id} className="hover:bg-muted/30 transition-colors">
                                {/* Tipo */}
                                <TableCell className="px-5 py-3.5">
                                    {isReceivable ? (
                                        <TagBadge color="#059669" className="font-semibold">
                                            <ArrowDownRight className="size-3" />
                                            Entrada
                                        </TagBadge>
                                    ) : (
                                        <TagBadge color="#64748b" className="font-semibold">
                                            <ArrowUpRight className="size-3" />
                                            Saída
                                        </TagBadge>
                                    )}
                                </TableCell>

                                {/* Descrição & Favorecido */}
                                <TableCell className="px-5 py-3.5 max-w-[260px]">
                                    <div className="font-medium text-foreground truncate" title={tx.title}>
                                        {tx.title}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground truncate" title={tx.beneficiary}>
                                        {tx.beneficiary}
                                    </div>
                                </TableCell>

                                {/* Data de Vencimento */}
                                <TableCell className="px-5 py-3.5 text-muted-foreground font-mono">
                                    {tx.date}
                                </TableCell>

                                {/* Categoria */}
                                <TableCell className="px-5 py-3.5">
                                    <TagBadge color="#64748b">{tx.category}</TagBadge>
                                </TableCell>

                                {/* Status */}
                                <TableCell className="px-5 py-3.5">
                                    {isPaid ? (
                                        <TagBadge color="#059669" className="font-semibold">
                                            <CheckCircle2 className="size-3" />
                                            Pago
                                        </TagBadge>
                                    ) : isOverdue ? (
                                        <TagBadge color="#f43f5e" className="font-semibold">
                                            <AlertCircle className="size-3" />
                                            Atrasado
                                        </TagBadge>
                                    ) : (
                                        <TagBadge color="#d97706" className="font-semibold">
                                            <Clock className="size-3" />
                                            Pendente
                                        </TagBadge>
                                    )}
                                </TableCell>

                                {/* Valor */}
                                <TableCell
                                    className={cn(
                                        "px-5 py-3.5 text-right font-mono font-bold text-xs tabular-nums",
                                        isReceivable ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                                    )}
                                >
                                    {isReceivable ? "+" : "-"}
                                    {showBalances ? formatCurrency(tx.amount) : "••••"}
                                </TableCell>
                            </TableRow>
                        );
                    })}

                    {filtered.length === 0 && (
                        <TableEmpty
                            colSpan={6}
                            title="Nenhuma movimentação encontrada"
                            description="Não há registros para os filtros e termos pesquisados."
                        />
                    )}
                </TableBody>
            </Table>
        </DataTableShell>
    );
}
