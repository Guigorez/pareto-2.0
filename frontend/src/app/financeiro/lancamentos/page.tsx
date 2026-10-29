"use client";

import { useState, useMemo, useEffect } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings, usePosting } from "@/hooks/use-finance";
import { FinancialPosting } from "@/types/finance";
import { useSearchParams, useRouter } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import { startOfMonth, endOfMonth, format, addMonths, subMonths, isBefore } from "date-fns";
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
    TrendingUp, 
    TrendingDown 
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryManagementModal } from "@/components/modules/finance/CategoryManagementModal";
import { cn } from "@/lib/utils";
import { useMyCapability } from "@/hooks/use-organization";
import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { TagBadge } from "@/components/ui/tag-badge";
import { Ship } from "lucide-react";
import { ImportTransactionModal } from "@/components/modules/finance/ImportTransactionModal";
import { BankAccount, INITIAL_BANK_ACCOUNTS } from "@/types/finance";

const formatCurrency = (value: number | string | null | undefined) => {
    const num = typeof value === "number" ? value : parseFloat(String(value ?? 0));
    const safeNum = Number.isFinite(num) ? num : 0;
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(safeNum);
};

export default function FinancePostingsPage() {
    const { allowed: canManageFinance } = useMyCapability("finance.manage");
    const { allowed: canManageCategories } = useMyCapability("finance.categories_manage");
    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [accounts, setAccounts] = useState<BankAccount[]>(() => {
        try {
            const saved = localStorage.getItem("financeiro_bank_accounts");
            if (saved) return JSON.parse(saved);
        } catch {}
        return INITIAL_BANK_ACCOUNTS;
    });

    const handleUpdateAccounts = (newAccounts: BankAccount[]) => {
        setAccounts(newAccounts);
        try {
            localStorage.setItem("financeiro_bank_accounts", JSON.stringify(newAccounts));
        } catch {}
    };
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);
    
    // Category modal state
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [categoryModalMode, setCategoryModalMode] = useState<"create" | "list">("list");
    const [isCategoryDropdownOpen, setIsCategoryDropdownOpen] = useState(false);

    const searchParams = useSearchParams();
    const router = useRouter();

    const fromTaskId = searchParams.get("from_task_id");
    const postingIdParam = searchParams.get("posting_id");
    const startDateParam = searchParams.get("start_date");
    const endDateParam = searchParams.get("end_date");
    const dateBasisParam = searchParams.get("date_basis") as "due_date" | "competence_date" | "payment_date" | null;
    const typeParam = searchParams.get("type") as "payable" | "receivable" | "all" | null;

    const [isCustomRangeActive, setIsCustomRangeActive] = useState<boolean>(Boolean(startDateParam && endDateParam));

    // Selected Month & Type Filter
    const [selectedMonth, setSelectedMonth] = useState<Date>(() => {
        if (startDateParam) {
            const parsed = new Date(startDateParam + "T00:00:00");
            if (!isNaN(parsed.getTime())) {
                return startOfMonth(parsed);
            }
        }
        return startOfMonth(new Date());
    });
    const [activeTab, setActiveTab] = useState<"payable" | "receivable" | "all">(() => typeParam || "all");

    const dateBasisLabel = dateBasisParam === "competence_date"
        ? "Competência"
        : dateBasisParam === "payment_date"
            ? "Liquidação"
            : "Vencimento";

    const dateRange = useMemo(() => {
        if (isCustomRangeActive && startDateParam && endDateParam) {
            return { start_date: startDateParam, end_date: endDateParam };
        }
        const start = format(startOfMonth(selectedMonth), "yyyy-MM-dd");
        const end = format(endOfMonth(selectedMonth), "yyyy-MM-dd");
        return { start_date: start, end_date: end };
    }, [isCustomRangeActive, selectedMonth, startDateParam, endDateParam]);

    const { data: monthPostings = [], isLoading, error } = usePostings({
        ...dateRange,
        date_basis: dateBasisParam || "due_date",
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
            const amount = typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0);

            if (p.type === "payable") {
                totalPayableAmount += amount;
                if (p.status === "paid") {
                    paidPayablesAmount += amount;
                } else {
                    pendingPayablesAmount += amount;
                    pendingPayablesCount++;
                    if (isOverdue) {
                        overduePayablesAmount += amount;
                        overduePayablesCount++;
                    }
                }
            } else if (p.type === "receivable") {
                totalReceivableAmount += amount;
                if (p.status === "paid") {
                    paidReceivablesAmount += amount;
                    paidReceivablesCount++;
                } else {
                    pendingReceivablesAmount += amount;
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

    const parsedPostingId = useMemo(() => {
        if (!postingIdParam) return null;
        const val = parseInt(postingIdParam, 10);
        return isNaN(val) ? null : val;
    }, [postingIdParam]);

    const isPostingInMonth = useMemo(() => {
        if (!parsedPostingId) return false;
        return monthPostings.some(p => p.id === parsedPostingId);
    }, [parsedPostingId, monthPostings]);

    const { data: individualPosting } = usePosting(
        parsedPostingId || 0,
        Boolean(parsedPostingId && !isPostingInMonth && !isLoading)
    );

    const isCreateOpenFromUrl = searchParams.get("create") === "true";

    const handleSelectPosting = (posting: FinancialPosting) => {
        setSelectedPosting(posting);
        setIsDetailOpen(true);
    };

    const handleEditPosting = (posting: FinancialPosting) => {
        setEditPosting(posting);
        setIsEditOpen(true);
    };

    const handleCloseDetail = (open: boolean) => {
        setIsDetailOpen(open);
        if (!open) {
            setSelectedPosting(null);
            if (postingIdParam) {
                const params = new URLSearchParams(searchParams.toString());
                params.delete("posting_id");
                const newQuery = params.toString();
                const newUrl = newQuery ? `${window.location.pathname}?${newQuery}` : window.location.pathname;
                window.history.replaceState(null, "", newUrl);
            }
        }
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
        setIsCustomRangeActive(false);
        setSelectedMonth(prev => subMonths(prev, 1));
    };

    const handleNextMonth = () => {
        setIsCustomRangeActive(false);
        setSelectedMonth(prev => addMonths(prev, 1));
    };

    // Auto-align month if start_date changes in URL
    useEffect(() => {
        if (startDateParam) {
            const parsed = new Date(startDateParam + "T00:00:00");
            if (!isNaN(parsed.getTime())) {
                setSelectedMonth(startOfMonth(parsed));
            }
        }
    }, [startDateParam]);

    // Auto-open posting detail if posting_id parameter is passed
    useEffect(() => {
        if (parsedPostingId && !selectedPosting && !isDetailOpen && !isEditOpen) {
            const found = monthPostings.find(p => p.id === parsedPostingId);
            if (found) {
                setSelectedPosting(found);
                setIsDetailOpen(true);
            } else if (individualPosting) {
                setSelectedPosting(individualPosting);
                setIsDetailOpen(true);
            }
        }
    }, [parsedPostingId, monthPostings, individualPosting, selectedPosting, isDetailOpen, isEditOpen]);

    return (
        <PageShell className="space-y-8">
            
            {/* Contextual navigation banner when returning from a task */}
            {fromTaskId && (
                <div className="flex items-center justify-between p-3.5 px-4 bg-primary/10 border border-primary/25 rounded-xl text-sm flex-wrap gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <AlertCircle className="h-4 w-4 text-primary shrink-0" />
                        <span className="text-foreground">
                            Conferindo lançamento vinculado à tarefa <strong>#{fromTaskId}</strong>.
                        </span>
                        {isCustomRangeActive && startDateParam && endDateParam && (
                            <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-primary/20 text-primary border border-primary/30">
                                Recorte ativo da tarefa: {startDateParam} até {endDateParam} ({dateBasisLabel})
                            </span>
                        )}
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs bg-background hover:bg-muted font-medium cursor-pointer"
                        onClick={() => router.push(`/tarefas?task_id=${fromTaskId}`)}
                    >
                        ← Voltar à Tarefa #{fromTaskId}
                    </Button>
                </div>
            )}

            {/* ── 1. Top Header Executivo ── */}
            <PageHeader
                title="Gestão de Lançamentos"
                subtitle="Contas a pagar, receber e resultado operacional do período selecionado."
                actions={
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {/* Month Navigator Controls */}
                        <div className="flex h-8 min-h-8 items-center bg-muted/40 border border-border rounded-lg p-0.5">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handlePrevMonth}
                                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md cursor-pointer"
                                title="Mês anterior"
                            >
                                <ChevronLeft className="size-3.5" />
                            </Button>
                            
                            <SmartMonthPicker
                                value={selectedMonth}
                                onChange={(d) => {
                                    setIsCustomRangeActive(false);
                                    setSelectedMonth(d);
                                }}
                                appearance="segmented"
                            />

                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={handleNextMonth}
                                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-md cursor-pointer"
                                title="Próximo mês"
                            >
                                <ChevronRight className="size-3.5" />
                            </Button>
                        </div>

                        {/* Category Dropdown */}
                        <div className="relative">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setIsCategoryDropdownOpen(!isCategoryDropdownOpen)}
                                className="h-8 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg gap-1.5 cursor-pointer"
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

                        {canManageFinance && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setIsImportModalOpen(true)}
                                className="h-8 px-3 gap-1.5 text-xs font-semibold border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 cursor-pointer"
                            >
                                <Ship className="w-3.5 h-3.5" />
                                <span>Lançar Importação (SWIFT)</span>
                            </Button>
                        )}

                        {/* Primary New Posting Button */}
                        <Button
                            size="sm"
                            onClick={() => {
                                setIsCreateOpen(true);
                                const params = new URLSearchParams(searchParams.toString());
                                params.set("create", "true");
                                router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
                            }}
                            className="h-8 px-3.5 gap-1.5 text-xs font-semibold"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Lançamento</span>
                        </Button>
                    </div>
                }
            />

            {/* ── 2. 4 Executive Summary KPI Cards (Pareto Standard) ── */}
            <KpiGrid cols={4} className="mb-0">
                <KpiCard
                    title="Total a pagar (mês)"
                    value={formatCurrency(stats.totalPayableAmount)}
                    numericValue={stats.totalPayableAmount}
                    prefix="R$ "
                    decimals={2}
                    subtitle={`Pendente: ${formatCurrency(stats.pendingPayablesAmount)}`}
                    badge={<TagBadge color="#f43f5e" className="font-semibold"><ArrowUpRight className="size-3" />{stats.pendingPayablesCount} pendentes</TagBadge>}
                />
                <KpiCard
                    title="Total a receber (mês)"
                    value={formatCurrency(stats.totalReceivableAmount)}
                    numericValue={stats.totalReceivableAmount}
                    prefix="R$ "
                    decimals={2}
                    subtitle={`Liquidado: ${formatCurrency(stats.paidReceivablesAmount)}`}
                    badge={<TagBadge color="#059669" className="font-semibold"><ArrowDownRight className="size-3" />{stats.paidReceivablesCount} recebidos</TagBadge>}
                />
                <KpiCard
                    title="Resultado operacional"
                    value={`${stats.netOperatingResult > 0 ? '+' : stats.netOperatingResult < 0 ? '-' : ''}${formatCurrency(Math.abs(stats.netOperatingResult))}`}
                    numericValue={Math.abs(stats.netOperatingResult)}
                    prefix={stats.netOperatingResult > 0 ? "+R$ " : stats.netOperatingResult < 0 ? "-R$ " : "R$ "}
                    decimals={2}
                    subtitle="Entradas vs. saídas do período"
                    badge={<TagBadge color={stats.netOperatingResult >= 0 ? "#059669" : "#f43f5e"} className="font-semibold">{stats.netOperatingResult >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}{stats.netOperatingResult >= 0 ? 'Superávit' : 'Déficit'}</TagBadge>}
                />
                <KpiCard
                    title="Atenção / vencidos"
                    value={`${stats.overduePayablesCount} títulos`}
                    numericValue={stats.overduePayablesCount}
                    suffix=" títulos"
                    subtitle={`${formatCurrency(stats.overduePayablesAmount)} a regularizar`}
                    badge={<TagBadge color={stats.overduePayablesCount > 0 ? "#f43f5e" : "#64748b"} className="font-semibold"><AlertCircle className="size-3" />{stats.overduePayablesCount} títulos</TagBadge>}
                />
            </KpiGrid>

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
                onOpenChange={handleCloseDetail}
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

            <ImportTransactionModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                accounts={accounts}
                onUpdateAccounts={handleUpdateAccounts}
            />
        </PageShell>
    );
}
