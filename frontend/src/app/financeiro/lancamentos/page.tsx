"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings } from "@/hooks/use-finance";
import { FinancialPosting } from "@/types/finance";
import { useSearchParams, useRouter } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import { startOfMonth, endOfMonth, format, addMonths, subMonths, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
    Tag, 
    ChevronDown, 
    ChevronLeft,
    ChevronRight,
    Plus, 
    Edit2, 
    Trash2,
    Landmark,
    ReceiptText,
    FileSpreadsheet,
    Store,
    FolderTree,
    Search,
    X,
    Filter,
    ArrowUpRight,
    ArrowDownRight,
    AlertCircle,
    Calendar,
    CheckCircle2,
    TrendingUp,
    TrendingDown,
    DollarSign
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CategoryManagementModal } from "@/components/modules/finance/CategoryManagementModal";
import { cn } from "@/lib/utils";

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
};

export default function FinancePostingsPage() {
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<"payable" | "receivable">("payable");
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [categoryModalMode, setCategoryModalMode] = useState<"list" | "create">("list");
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "overdue" | "paid">("all");
    const router = useRouter();

    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);
    const categoryDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isCategoryDropdownOpen) return;
        const handleClickOutside = (event: MouseEvent) => {
            if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target as Node)) {
                setIsCategoryDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isCategoryDropdownOpen]);

    const searchParams = useSearchParams();
    const [selectedMonth, setSelectedMonth] = useState(startOfMonth(new Date()));

    const monthStart = format(startOfMonth(selectedMonth), "yyyy-MM-dd");
    const monthEnd = format(endOfMonth(selectedMonth), "yyyy-MM-dd");

    const monthFilters = {
        limit: 1000,
        start_date: monthStart,
        end_date: monthEnd,
    };

    const { data: monthData, isLoading, error } = usePostings(monthFilters);

    // Group postings by payable and receivable
    const monthlyPayables = useMemo(() => monthData?.filter(p => p.type === "payable") || [], [monthData]);
    const monthlyReceivables = useMemo(() => monthData?.filter(p => p.type === "receivable") || [], [monthData]);

    // Financial calculations for the selected month
    const stats = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Payables stats
        const totalPayableAmount = monthlyPayables.reduce((acc, p) => acc + p.amount, 0);
        const paidPayables = monthlyPayables.filter(p => p.status === "paid");
        const paidPayablesAmount = paidPayables.reduce((acc, p) => acc + p.amount, 0);
        const pendingPayables = monthlyPayables.filter(p => p.status !== "paid");
        const pendingPayablesAmount = pendingPayables.reduce((acc, p) => acc + p.amount, 0);
        
        // Receivables stats
        const totalReceivableAmount = monthlyReceivables.reduce((acc, p) => acc + p.amount, 0);
        const paidReceivables = monthlyReceivables.filter(p => p.status === "paid");
        const paidReceivablesAmount = paidReceivables.reduce((acc, p) => acc + p.amount, 0);
        const pendingReceivables = monthlyReceivables.filter(p => p.status !== "paid");
        const pendingReceivablesAmount = pendingReceivables.reduce((acc, p) => acc + p.amount, 0);

        // Net Operating Balance for the month
        const netOperatingResult = totalReceivableAmount - totalPayableAmount;

        // Overdue & Due Today Payables
        const overduePayables = pendingPayables.filter(p => {
            const d = new Date(p.due_date + "T00:00:00");
            return isBefore(d, today) || isToday(d);
        });
        const overduePayablesAmount = overduePayables.reduce((acc, p) => acc + p.amount, 0);

        return {
            totalPayableAmount,
            paidPayablesCount: paidPayables.length,
            paidPayablesAmount,
            pendingPayablesCount: pendingPayables.length,
            pendingPayablesAmount,
            totalReceivableAmount,
            paidReceivablesCount: paidReceivables.length,
            paidReceivablesAmount,
            pendingReceivablesCount: pendingReceivables.length,
            pendingReceivablesAmount,
            netOperatingResult,
            overduePayablesCount: overduePayables.length,
            overduePayablesAmount,
        };
    }, [monthlyPayables, monthlyReceivables]);

    // Active postings based on tab
    const currentTabPostings = activeTab === "payable" ? monthlyPayables : monthlyReceivables;

    // Filter active postings by search query and status filter
    const filteredPostings = useMemo(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return currentTabPostings.filter(p => {
            // Text Search
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const titleMatch = p.title.toLowerCase().includes(q);
                const beneficiaryMatch = (p.beneficiary || "").toLowerCase().includes(q);
                const categoryMatch = (p.category_name || (p as any).category?.name || "").toLowerCase().includes(q);
                if (!titleMatch && !beneficiaryMatch && !categoryMatch) return false;
            }

            // Status Filter
            if (statusFilter === "all") return true;
            if (statusFilter === "paid") return p.status === "paid";
            if (statusFilter === "pending") return p.status !== "paid";
            if (statusFilter === "overdue") {
                if (p.status === "paid") return false;
                const d = new Date(p.due_date + "T00:00:00");
                return isBefore(d, today) || isToday(d);
            }
            return true;
        });
    }, [currentTabPostings, searchQuery, statusFilter]);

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

    const handleCurrentMonth = () => {
        setSelectedMonth(startOfMonth(new Date()));
    };

    return (
        <div className="min-h-screen bg-white text-foreground p-4 sm:p-6 lg:p-8 space-y-6">
            
            {/* ── 1. Top Header Executivo & Submodule Navigation ── */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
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
                        <div ref={categoryDropdownRef} className="relative">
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
                                <div className="absolute right-0 top-full z-50 mt-1.5 w-48 rounded-xl border border-border bg-card p-1 shadow-lg animate-in fade-in-0 zoom-in-95 text-xs">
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

                {/* Submodule Navigation Links (ERP Bar) */}
                <div className="flex items-center gap-1.5 mt-5 pt-4 border-t border-border overflow-x-auto pb-1 text-xs">
                    <Link 
                        href="/financeiro" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <Landmark className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Visão Geral & Bancos</span>
                    </Link>

                    <Link 
                        href="/financeiro/lancamentos" 
                        className="px-3 py-1.5 font-semibold rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 flex items-center gap-1.5 shrink-0 shadow-2xs"
                    >
                        <ReceiptText className="w-3.5 h-3.5" />
                        <span>Lançamentos & Contas</span>
                    </Link>

                    <Link 
                        href="/financeiro/dre" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>DRE Gerencial</span>
                    </Link>

                    <Link 
                        href="/financeiro/marketplaces" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <Store className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Marketplaces & Repasses</span>
                    </Link>

                    <Link 
                        href="/financeiro/categories" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Plano de Contas</span>
                    </Link>
                </div>
            </div>

            {/* ── 2. 4 Executive Summary KPI Cards (Selected Month) ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Total A Pagar */}
                <div className="bg-card border border-border rounded-xl p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            A Pagar (Mês)
                        </span>
                        <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-border flex items-center justify-center">
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-xl font-bold font-display text-foreground tabular-nums">
                            {formatCurrency(stats.totalPayableAmount)}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                {stats.pendingPayablesCount} pendentes ({formatCurrency(stats.pendingPayablesAmount)})
                            </span>
                        </div>
                    </div>
                </div>

                {/* 2. Total A Receber */}
                <div className="bg-card border border-border rounded-xl p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            A Receber (Mês)
                        </span>
                        <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                            <ArrowDownRight className="w-3.5 h-3.5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {formatCurrency(stats.totalReceivableAmount)}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 text-[11px]">
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium">
                                {stats.paidReceivablesCount} recebidos ({formatCurrency(stats.paidReceivablesAmount)})
                            </span>
                        </div>
                    </div>
                </div>

                {/* 3. Saldo Operacional Projetado */}
                <div className="bg-card border border-border rounded-xl p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Resultado Operacional
                        </span>
                        <div className={cn(
                            "w-7 h-7 rounded-lg border flex items-center justify-center",
                            stats.netOperatingResult >= 0 
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" 
                                : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                        )}>
                            {stats.netOperatingResult >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                        </div>
                    </div>
                    <div>
                        <div className={cn(
                            "text-xl font-bold font-display tabular-nums",
                            stats.netOperatingResult >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        )}>
                            {stats.netOperatingResult >= 0 ? '+' : ''}{formatCurrency(stats.netOperatingResult)}
                        </div>
                        <div className="mt-1.5 text-[11px] text-muted-foreground">
                            Entradas vs Saídas do mês
                        </div>
                    </div>
                </div>

                {/* 4. Vencidos / Atenção */}
                <div className="bg-card border border-border rounded-xl p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Atenção / Vencidos
                        </span>
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center">
                            <AlertCircle className="w-3.5 h-3.5" />
                        </div>
                    </div>
                    <div>
                        <div className="text-xl font-bold font-display text-foreground tabular-nums">
                            {stats.overduePayablesCount} títulos
                        </div>
                        <div className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                            {formatCurrency(stats.overduePayablesAmount)} a regularizar
                        </div>
                    </div>
                </div>
            </div>

            {/* ── 3. Segmented Tabs & Filters Toolbar ── */}
            <div className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-card border border-border rounded-xl p-3 shadow-2xs">
                    
                    {/* Segmented Control Tabs */}
                    <div className="flex items-center gap-1.5 bg-muted/50 p-1 rounded-lg border border-border/80 w-fit">
                        <button
                            type="button"
                            onClick={() => setActiveTab("payable")}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer",
                                activeTab === "payable"
                                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <span>A Pagar</span>
                            {stats.pendingPayablesCount > 0 && (
                                <span className={cn(
                                    "px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold",
                                    activeTab === "payable" ? "bg-white/20 text-white dark:bg-black/10 dark:text-black" : "bg-muted text-muted-foreground"
                                )}>
                                    {stats.pendingPayablesCount}
                                </span>
                            )}
                        </button>

                        <button
                            type="button"
                            onClick={() => setActiveTab("receivable")}
                            className={cn(
                                "flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer",
                                activeTab === "receivable"
                                    ? "bg-emerald-600 text-white shadow-2xs"
                                    : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            <span>A Receber</span>
                            {stats.pendingReceivablesCount > 0 && (
                                <span className={cn(
                                    "px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold",
                                    activeTab === "receivable" ? "bg-white/20 text-white" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                )}>
                                    {stats.pendingReceivablesCount}
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Search & Status Filter Controls */}
                    <div className="flex items-center gap-2.5 flex-wrap">
                        {/* Search Input */}
                        <div className="relative flex-1 sm:flex-initial">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                            <Input
                                placeholder="Buscar por descrição, favorecido..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full sm:w-60 h-8 pl-8 pr-7 text-xs bg-background border-border shadow-2xs font-medium"
                            />
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery("")}
                                    className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Status Filter Buttons */}
                        <div className="flex items-center gap-1 text-xs">
                            <button
                                type="button"
                                onClick={() => setStatusFilter("all")}
                                className={cn(
                                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border",
                                    statusFilter === "all"
                                        ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 border-transparent shadow-2xs"
                                        : "bg-background border-border text-muted-foreground hover:text-foreground"
                                )}
                            >
                                Todos
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter("pending")}
                                className={cn(
                                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border",
                                    statusFilter === "pending"
                                        ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 border-transparent shadow-2xs"
                                        : "bg-background border-border text-muted-foreground hover:text-foreground"
                                )}
                            >
                                Pendentes
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter("overdue")}
                                className={cn(
                                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border",
                                    statusFilter === "overdue"
                                        ? "bg-rose-600 text-white border-transparent shadow-2xs"
                                        : "bg-background border-border text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                                )}
                            >
                                Vencidos
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter("paid")}
                                className={cn(
                                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer border",
                                    statusFilter === "paid"
                                        ? "bg-emerald-600 text-white border-transparent shadow-2xs"
                                        : "bg-background border-border text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                )}
                            >
                                Pagos
                            </button>
                        </div>
                    </div>
                </div>

                {/* ── 4. Main Postings Table ── */}
                {isLoading ? (
                    <div className="py-16 text-center text-muted-foreground flex flex-col items-center gap-2 bg-card border border-border rounded-xl">
                        <ReceiptText className="w-6 h-6 animate-spin text-primary" />
                        <span className="text-xs font-semibold uppercase tracking-wider">Carregando lançamentos...</span>
                    </div>
                ) : error ? (
                    <div className="py-12 text-center text-rose-600 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs font-medium">
                        Erro ao carregar os lançamentos financeiros.
                    </div>
                ) : (
                    <PostingList
                        postings={filteredPostings}
                        onSelectPosting={handleSelectPosting}
                        onEditPosting={handleEditPosting}
                        isLoading={isLoading}
                    />
                )}
            </div>

            {/* ── MODALS ── */}
            <PostingDetailModal
                posting={selectedPosting}
                open={isDetailOpen}
                onOpenChange={setIsDetailOpen}
            />

            <CreatePostingSheet
                open={isCreateOpen || isCreateOpenFromUrl}
                onOpenChange={handleCloseCreate}
            />

            <CreatePostingSheet
                open={isEditOpen}
                onOpenChange={(open) => {
                    setIsEditOpen(open);
                    if (!open) setEditPosting(null);
                }}
                editPosting={editPosting}
            />

            <CategoryManagementModal
                isOpen={isCategoryModalOpen}
                onOpenChange={setIsCategoryModalOpen}
                initialMode={categoryModalMode}
            />
        </div>
    );
}
