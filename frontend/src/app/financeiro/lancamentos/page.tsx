"use client";

import { useState, useMemo, useEffect } from "react";
import { PostingList } from "@/components/modules/finance/PostingList";
import { PostingDetailModal } from "@/components/modules/finance/PostingDetailModal";
import { usePostings, usePosting } from "@/hooks/use-finance";
import { FinancialPosting } from "@/types/finance";
import { useSearchParams, useRouter } from "next/navigation";
import { CreatePostingSheet } from "@/components/modules/finance/CreatePostingSheet";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import { startOfMonth, endOfMonth, format, addMonths, subMonths } from "date-fns";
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
} from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
import { CategoryManagementModal } from "@/components/modules/finance/CategoryManagementModal";
import { cn } from "@/lib/utils";
import { useMyCapability } from "@/hooks/use-organization";
import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { TagBadge } from "@/components/ui/tag-badge";
import { Badge } from "@/components/ui/badge";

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
        let totalPayableAmount = 0;
        let pendingPayablesAmount = 0;
        let pendingPayablesCount = 0;
        let paidPayablesAmount = 0;

        let totalReceivableAmount = 0;
        let pendingReceivablesAmount = 0;
        let pendingReceivablesCount = 0;
        let paidReceivablesAmount = 0;
        let paidReceivablesCount = 0;

        monthPostings.forEach((p) => {
            const amount = typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0);

            if (p.type === "payable") {
                totalPayableAmount += amount;
                if (p.status === "paid") {
                    paidPayablesAmount += amount;
                } else {
                    pendingPayablesAmount += amount;
                    pendingPayablesCount++;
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

        return {
            totalPayableAmount,
            pendingPayablesAmount,
            pendingPayablesCount,
            paidPayablesAmount,
            totalReceivableAmount,
            pendingReceivablesAmount,
            pendingReceivablesCount,
            paidReceivablesAmount,
            paidReceivablesCount,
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
                <div className="flex items-center justify-between p-3.5 px-4 bg-indigo-500/10 border border-indigo-500/25 rounded-xl text-sm flex-wrap gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <AlertCircle className="h-4 w-4 text-indigo-500 shrink-0" />
                        <span className="text-foreground">
                            Conferindo lançamento vinculado à tarefa <strong>#{fromTaskId}</strong>.
                        </span>
                        {isCustomRangeActive && startDateParam && endDateParam && (
                            <Badge variant="info" size="sm">
                                Recorte ativo da tarefa: {startDateParam} até {endDateParam} ({dateBasisLabel})
                            </Badge>
                        )}
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/tarefas?task_id=${fromTaskId}`)}
                    >
                        ← Voltar à Tarefa #{fromTaskId}
                    </Button>
                </div>
            )}

            {/* ── 1. Top Header Executivo ── */}
            <PageHeader
                title="Gestão de Lançamentos"
                subtitle="Contas a pagar e receber do período selecionado."
                actions={
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {/* Month Navigator Controls */}
                        <div className="flex h-8 min-h-8 items-center bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-0.5">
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
                                className="gap-1.5"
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
                                    <div className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] p-1 shadow-lg animate-in fade-in-0 zoom-in-95 text-xs">
                                        <BareButton
                                            onClick={() => {
                                                setCategoryModalMode("create");
                                                setIsCategoryModalOpen(true);
                                                setIsCategoryDropdownOpen(false);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors text-left font-medium cursor-pointer"
                                        >
                                            <Plus className="w-3.5 h-3.5 text-indigo-500" />
                                            <span>Adicionar Categoria</span>
                                        </BareButton>
                                        <BareButton
                                            onClick={() => {
                                                setCategoryModalMode("list");
                                                setIsCategoryModalOpen(true);
                                                setIsCategoryDropdownOpen(false);
                                            }}
                                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors text-left font-medium cursor-pointer"
                                        >
                                            <Edit2 className="w-3.5 h-3.5 text-muted-foreground" />
                                            <span>Gerenciar Categorias</span>
                                        </BareButton>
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
                            className="gap-1.5"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Lançamento</span>
                        </Button>
                    </div>
                }
            />

            {/* ── 2. Executive Summary KPI Cards (Pareto Standard) ── */}
            <KpiGrid cols={2} className="mb-0">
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

        </PageShell>
    );
}
