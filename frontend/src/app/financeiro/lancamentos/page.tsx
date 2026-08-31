"use client";

import { useState, useMemo } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting } from "@/types/finance";
import { useSearchParams, useRouter } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import { startOfMonth, endOfMonth, format, addMonths, subMonths, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
    Tag, 
    ChevronDown, 
    ChevronLeft, 
    ChevronRight, 
    Plus, 
    Edit2, 
    ArrowUpRight, 
    ArrowDownRight, 
    AlertCircle, 
    Calendar, 
    TrendingUp, 
    TrendingDown 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryManagementModal } from "@/components/modules/finance/CategoryManagementModal";
import { cn } from "@/lib/utils";
import { useMyCapability } from "@/hooks/use-organization";

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
};

export default function FinancePostingsPage() {
    const { allowed: canManageFinance } = useMyCapability("finance.manage");
    const { allowed: canManageCategories } = useMyCapability("finance.categories_manage");
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);
    
    // Category modal state
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [categoryModalMode, setCategoryModalMode] = useState<"create" | "list">("list");
    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);

    // Selected Month & Type Filter
    const [selectedMonth, setSelectedMonth] = useState<Date>(() => startOfMonth(new Date()));
    const [activeTab, setActiveTab] = useState<"payable" | "receivable" | "all">("payable");

    const searchParams = useSearchParams();
    const router = useRouter();

    const dateRange = useMemo(() => {
        const start = format(startOfMonth(selectedMonth), "yyyy-MM-dd");
        const end = format(endOfMonth(selectedMonth), "yyyy-MM-dd");
        return { start_date: start, end_date: end };
    }, [selectedMonth]);

    const { data: monthPostings = [], isLoading, error } = usePostings({
        ...dateRange,
        limit: 2000,
    });

    // Executive Summary Metrics (KPIs)
    const stats = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let totalPayableAmount = 0;
        let pendingPayablesAmount = 0;
        let pendingPayablesCount = 0;
        let overduePayablesAmount = 0;
        let overduePayablesCount = 0;
        let paidPayablesAmount = 0;

        let totalReceivableAmount = 0;
        let pendingReceivablesAmount = 0;
        let pendingReceivablesCount = 0;
        let paidReceivablesAmount = 0;
        let paidReceivablesCount = 0;

        monthPostings.forEach((p) => {
            const dueDate = p.due_date ? new Date(p.due_date + "T00:00:00") : null;
            const isOverdue = dueDate && !isNaN(dueDate.getTime()) && isBefore(dueDate, today) && p.status !== "paid";

            if (p.type === "payable") {
                totalPayableAmount += p.amount;
                if (p.status === "paid") {
                    paidPayablesAmount += p.amount;
                } else {
                    pendingPayablesAmount += p.amount;
                    pendingPayablesCount++;
                    if (isOverdue) {
                        overduePayablesAmount += p.amount;
                        overduePayablesCount++;
                    }
                }
            } else if (p.type === "receivable") {
                totalReceivableAmount += p.amount;
                if (p.status === "paid") {
                    paidReceivablesAmount += p.amount;
                    paidReceivablesCount++;
                } else {
                    pendingReceivablesAmount += p.amount;
                    pendingReceivablesCount++;
                }
            }
        });

        const netOperatingResult = totalReceivableAmount - totalPayableAmount;

        return {
            totalPayableAmount,
            pendingPayablesAmount,
            pendingPayablesCount,
            overduePayablesAmount,
            overduePayablesCount,
            paidPayablesAmount,
            totalReceivableAmount,
            pendingReceivablesAmount,
            pendingReceivablesCount,
            paidReceivablesAmount,
            paidReceivablesCount,
            netOperatingResult,
        };
    }, [monthPostings]);

    const isCreateOpenFromUrl = searchParams.get("create") === "true";

    const handleSelectPosting = (posting: FinancialPosting) => {
        setSelectedPosting(posting);
        setIsDetailOpen(true);
    };

    const handleEditPosting = (posting: FinancialPosting) => {
        setEditPosting(posting);
        setIsEditOpen(true);
    };

    const handleCloseCreate = (open: boolean) => {
        setIsCreateOpen(open);
        if (!open) {
            const params = new URLSearchParams(searchParams.toString());
            params.delete("create");
            window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
        }
    };

    const handlePrevMonth = () => {
        setSelectedMonth(prev => subMonths(prev, 1));
    };

    const handleNextMonth = () => {
        setSelectedMonth(prev => addMonths(prev, 1));
    };

    return (
        <div className="min-h-dvh bg-white text-foreground p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
            
            {/* ── 1. Top Header Executivo ── */}
            <div className="bg-card border border-border rounded-lg p-5 shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                                Gestão de Lançamentos & Contas
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-border flex items-center gap-1.5 shadow-2xs">
                                <Calendar className="w-3 h-3 text-muted-foreground" />
                                <span className="capitalize">{format(selectedMonth, "MMMM 'de' yyyy", { locale: ptBR })}</span>
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                            Contas a pagar, contas a receber, conciliação e programação de pagamentos.
                        </p>
                    </div>

                    {/* Top Action Controls: Month Navigator, Categories & New Button */}
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {/* Month Navigator Controls */}
                        <div className="flex items-center bg-background border border-border rounded-lg p-0.5 shadow-2xs">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handlePrevMonth}
                                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md cursor-pointer"
                                title="Mês anterior"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </Button>
                            
                            <SmartMonthPicker
                                value={selectedMonth}
                                onChange={(d) => setSelectedMonth(d)}
                            />

                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handleNextMonth}
                                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md cursor-pointer"
                                title="Próximo mês"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>

                        {/* Category Dropdown */}
                        <div className="relative">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                                className="h-8 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                            >
                                <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>Categorias</span>
                                <ChevronDown className={cn("w-3 h-3 text-muted-foreground transition-transform duration-200", isCategoryDropdownOpen && "rotate-180")} />
                            </Button>
                            
                            {isCategoryDropdownOpen && (
                                <>
                                    <div 
                                        className="fixed inset-0 z-20" 
                                        onClick={() => setIsCategoryDropdownOpen(false)} 
                                    />
                                    <div className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-border bg-card p-1 shadow-lg animate-in fade-in-0 zoom-in-95 text-xs">
                                        <button
                                            onClick={() => {
                                                setCategoryModalMode("create");
                                                setIsCategoryModalOpen(true);
                                                setIsCategoryDropdownOpen(false);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground hover:bg-muted transition-colors text-left font-medium cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5 text-primary" />
                                            <span>Adicionar Categoria</span>
                                        </button>
                                        <button
                                            onClick={() => {
                                                setCategoryModalMode("list");
                                                setIsCategoryModalOpen(true);
                                                setIsCategoryDropdownOpen(false);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground hover:bg-muted transition-colors text-left font-medium cursor-pointer"
                                        >
                                            <Edit2 className="w-3.5 h-3.5 text-muted-foreground" />
                                            <span>Gerenciar Categorias</span>
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Primary New Posting Button */}
                        <Button
                            size="sm"
                            onClick={() => {
                                setIsCreateOpen(true);
                                const params = new URLSearchParams(searchParams.toString());
                                params.set("create", "true");
                                router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
                            }}
                            className="h-8 px-3.5 bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 gap-1.5 font-semibold text-xs rounded-lg shadow-2xs transition-all cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Lançamento</span>
                        </Button>
                    </div>
                </div>
            </div>

            {/* ── 2. 4 Executive Summary KPI Cards (Pareto Standard) ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
                {/* 1. Total A Pagar */}
                <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                        <span className="text-xs font-medium text-muted-foreground">Total a Pagar (Mês)</span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded-md border border-rose-200/60 dark:border-rose-800/40">
                            <ArrowUpRight className="w-3 h-3" />
                            {stats.pendingPayablesCount} pendentes
                        </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                        <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                            {formatCurrency(stats.totalPayableAmount)}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            Pendente: {formatCurrency(stats.pendingPayablesAmount)}
                        </p>
                    </div>
                </div>

                {/* 2. Total A Receber */}
                <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                        <span className="text-xs font-medium text-muted-foreground">Total a Receber (Mês)</span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/40">
                            <ArrowDownRight className="w-3 h-3" />
                            {stats.paidReceivablesCount} recebidos
                        </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                        <div className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 font-display tabular-nums">
                            {formatCurrency(stats.totalReceivableAmount)}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            Liquidado: {formatCurrency(stats.paidReceivablesAmount)}
                        </p>
                    </div>
                </div>

                {/* 3. Resultado Operacional */}
                <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                        <span className="text-xs font-medium text-muted-foreground">Resultado Operacional</span>
                        <span className={cn(
                            "inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md border",
                            stats.netOperatingResult >= 0
                                ? "text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/60 dark:border-emerald-800/40"
                                : "text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200/60 dark:border-rose-800/40"
                        )}>
                            {stats.netOperatingResult >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                            {stats.netOperatingResult >= 0 ? 'Superávit' : 'Déficit'}
                        </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                        <div className={cn(
                            "text-2xl font-bold tracking-tight font-display tabular-nums",
                            stats.netOperatingResult >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        )}>
                            {stats.netOperatingResult >= 0 ? '+' : ''}{formatCurrency(stats.netOperatingResult)}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            Entradas vs. Saídas do período
                        </p>
                    </div>
                </div>

                {/* 4. Atenção / Vencidos */}
                <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                        <span className="text-xs font-medium text-muted-foreground">Atenção / Vencidos</span>
                        <span className={cn(
                            "inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md border",
                            stats.overduePayablesCount > 0
                                ? "text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border-rose-200/60 dark:border-rose-800/40"
                                : "text-muted-foreground bg-muted/40 border-border"
                        )}>
                            <AlertCircle className="w-3 h-3" />
                            {stats.overduePayablesCount} títulos
                        </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                        <div className={cn(
                            "text-2xl font-bold tracking-tight font-display tabular-nums",
                            stats.overduePayablesCount > 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground"
                        )}>
                            {stats.overduePayablesCount} títulos
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                            {formatCurrency(stats.overduePayablesAmount)} a regularizar
                        </p>
                    </div>
                </div>
            </div>

            {/* ── 3. Main Postings Data Table (Pareto Standard Table) ── */}
            {error ? (
                <div className="py-12 text-center text-rose-600 bg-rose-500/10 border border-rose-500/20 rounded-lg text-xs font-medium">
                    Erro ao carregar os lançamentos financeiros.
                </div>
            ) : (
                <PostingList
                    postings={monthPostings}
                    onSelectPosting={handleSelectPosting}
                    onEditPosting={canManageFinance ? handleEditPosting : undefined}
                    isLoading={isLoading}
                    activeTab={activeTab}
                    onTabChange={setActiveTab}
                    onOpenCreate={canManageFinance ? (() => {
                        setIsCreateOpen(true);
                        const params = new URLSearchParams(searchParams.toString());
                        params.set("create", "true");
                        router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
                    }) : undefined}
                    onOpenCategories={canManageCategories ? (() => {
                        setCategoryModalMode("list");
                        setIsCategoryModalOpen(true);
                    }) : undefined}
                />
            )}

            {/* ── MODALS ── */}
            <PostingDetailModal
                posting={selectedPosting}
                open={isDetailOpen}
                onOpenChange={setIsDetailOpen}
            />

            <CreatePostingSheet
                open={canManageFinance && (isCreateOpen || isCreateOpenFromUrl)}
                onOpenChange={handleCloseCreate}
            />

            <CreatePostingSheet
                open={canManageFinance && isEditOpen}
                onOpenChange={(open) => {
                    setIsEditOpen(open);
                    if (!open) setEditPosting(null);
                }}
                editPosting={editPosting}
            />

            <CategoryManagementModal
                isOpen={canManageCategories && isCategoryModalOpen}
                onOpenChange={setIsCategoryModalOpen}
                initialMode={categoryModalMode}
            />
        </div>
    );
}
