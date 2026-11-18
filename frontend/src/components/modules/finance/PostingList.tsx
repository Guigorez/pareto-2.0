"use client";

import { FinancialPosting } from "@/types/finance";
import { format, isBefore, isToday, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { 
    ArrowDownRight,
    ArrowUpRight,
    CheckCircle2,
    Edit2,
    Eye,
    FolderTree, 
    MoreHorizontal,
    Plus,
    ReceiptText, 
    RotateCcw,
    Tag,
    Trash2,
} from "lucide-react";
import { Spinner } from "@/components/ui/spinner";
import { EmptyState } from "@/components/ui/empty-state";
import {
    useUpdatePosting,
    useDeletePosting
} from "@/hooks/use-finance";
import { toast } from "sonner";
import { useState, useMemo } from "react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { BulkActionBar } from "./BulkActionBar";
import { Table, TableHeader, TableBody, TableRow, TableHead } from "@/components/ui/table";
import { SortArrow } from "@/components/ui/sort-arrow";
import { Checkbox } from "@/components/ui/checkbox";
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { PostingRow } from "./PostingRow";
import { cn } from "@/lib/utils";
import { useMyCapability } from "@/hooks/use-organization";
import { DataTableShell } from "@/components/layout/page/DataTableShell";
import { DataTablePagination } from "@/components/ui/pagination";
import { TagBadge } from "@/components/ui/tag-badge";

interface PostingListProps {
    postings: FinancialPosting[];
    onSelectPosting: (posting: FinancialPosting) => void;
    onEditPosting?: (posting: FinancialPosting) => void;
    isLoading?: boolean;
    activeTab?: 'all' | 'payable' | 'receivable';
    onTabChange?: (tab: 'all' | 'payable' | 'receivable') => void;
    onOpenCreate?: () => void;
    onOpenCategories?: () => void;
}

type SortField = 'due_date' | 'title' | 'beneficiary' | 'status' | 'amount';

export function PostingList({ 
    postings, 
    onSelectPosting, 
    onEditPosting, 
    isLoading,
    activeTab = 'all',
    onTabChange,
    onOpenCreate,
    onOpenCategories
}: PostingListProps) {
    const { mutateAsync: updatePosting } = useUpdatePosting();
    const { mutateAsync: deletePosting } = useDeletePosting();
    const { allowed: canManageFinance } = useMyCapability("finance.manage");
    const { allowed: canManageCategories } = useMyCapability("finance.categories_manage");

    // Search & Filter State
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("all");

    // Sorting & Pagination State
    const [sortField, setSortField] = useState<SortField>('due_date');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Multi-select & Dialog State
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [confirmDeletePosting, setConfirmDeletePosting] = useState<FinancialPosting | null>(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

    const getStatusSemantic = (posting: FinancialPosting) => {
        const dueDate = new Date(posting.due_date + "T00:00:00");
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        if (posting.status === "paid") {
            return { 
                label: "Pago", 
                color: "text-emerald-700 dark:text-emerald-300", 
                indicator: "bg-emerald-500",
                bg: "bg-emerald-500/10 border-emerald-500/20"
            };
        }
        
        const isOverdue = isBefore(dueDate, today);
        if (isOverdue) {
            return { 
                label: "Vencido", 
                color: "text-rose-700 dark:text-rose-300", 
                indicator: "bg-rose-500",
                bg: "bg-rose-500/10 border-rose-500/20"
            };
        }
        
        if (isToday(dueDate)) {
            return { 
                label: "Pagar hoje", 
                color: "text-amber-700 dark:text-amber-300", 
                indicator: "bg-amber-500",
                bg: "bg-amber-500/10 border-amber-500/20"
            };
        }

        const twoDaysFromNow = addDays(today, 2);
        if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
            return { 
                label: "Próximo", 
                color: "text-blue-700 dark:text-blue-300", 
                indicator: "bg-blue-500",
                bg: "bg-blue-500/10 border-blue-500/20"
            };
        }
        
        return { 
            label: "Pendente", 
            color: "text-muted-foreground", 
            indicator: "bg-muted-foreground/40",
            bg: "bg-muted/40 border-border"
        };
    };

    // Filter Logic
    const filteredPostings = useMemo(() => {
        return postings.filter(p => {
            // Type tab filter
            if (activeTab === 'payable' && p.type !== 'payable') return false;
            if (activeTab === 'receivable' && p.type !== 'receivable') return false;

            // Search filter
            if (searchTerm.trim()) {
                const term = searchTerm.toLowerCase();
                const matchesTitle = p.title.toLowerCase().includes(term);
                const matchesBeneficiary = (p.beneficiary || '').toLowerCase().includes(term);
                const matchesCategory = (p.category_name || '').toLowerCase().includes(term);
                if (!matchesTitle && !matchesBeneficiary && !matchesCategory) return false;
            }

            // Status filter
            if (statusFilter === "paid" && p.status !== "paid") return false;
            if (statusFilter === "pending" && p.status === "paid") return false;
            if (statusFilter === "overdue") {
                if (p.status === "paid" || !p.due_date) return false;
                const dueDate = new Date(p.due_date + "T00:00:00");
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                if (!isBefore(dueDate, today)) return false;
            }

            return true;
        });
    }, [postings, activeTab, searchTerm, statusFilter]);

    // Sorting Logic
    const sortedPostings = useMemo(() => {
        return [...filteredPostings].sort((a, b) => {
            if (sortField === 'due_date') {
                const dateA = new Date(a.due_date || a.created_at).getTime();
                const dateB = new Date(b.due_date || b.created_at).getTime();
                return sortDirection === 'asc' ? dateA - dateB : dateB - dateA;
            }
            if (sortField === 'amount') {
                return sortDirection === 'asc' ? a.amount - b.amount : b.amount - a.amount;
            }
            if (sortField === 'title') {
                return sortDirection === 'asc' ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title);
            }
            if (sortField === 'beneficiary') {
                return sortDirection === 'asc' ? (a.beneficiary || '').localeCompare(b.beneficiary || '') : (b.beneficiary || '').localeCompare(a.beneficiary || '');
            }
            if (sortField === 'status') {
                return sortDirection === 'asc' ? a.status.localeCompare(b.status) : b.status.localeCompare(a.status);
            }
            return 0;
        });
    }, [filteredPostings, sortField, sortDirection]);

    // Pagination Logic
    const totalPages = Math.ceil(sortedPostings.length / pageSize) || 1;
    const pageForDisplay = Math.min(currentPage, totalPages);
    const startIndex = (pageForDisplay - 1) * pageSize;
    const paginatedPostings = sortedPostings.slice(startIndex, startIndex + pageSize);

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDirection('asc');
        }
    };

    // Bulk action handlers
    const handleBulkPay = async () => {
        if (!canManageFinance) return;
        const selectedCount = selectedIds.size;
        try {
            await Promise.all(
                Array.from(selectedIds).map(id =>
                    updatePosting({
                        id,
                        data: { status: "paid", payment_date: format(new Date(), "yyyy-MM-dd") }
                    })
                )
            );
            toast.success(`${selectedCount} lançamentos marcados como pagos!`);
            setSelectedIds(new Set());
        } catch {
            toast.error("Erro ao processar pagamentos em lote");
        }
    };

    const handleBulkRevert = async () => {
        if (!canManageFinance) return;
        const selectedCount = selectedIds.size;
        try {
            await Promise.all(
                Array.from(selectedIds).map(id =>
                    updatePosting({
                        id,
                        data: { status: "pending", payment_date: null }
                    })
                )
            );
            toast.success(`${selectedCount} lançamentos retornados para pendente!`);
            setSelectedIds(new Set());
        } catch {
            toast.error("Erro ao reverter pagamentos em lote");
        }
    };

    const executeBulkDelete = async () => {
        if (!canManageFinance) return;
        const selectedCount = selectedIds.size;
        try {
            await Promise.all(Array.from(selectedIds).map(id => deletePosting(id)));
            toast.success(`${selectedCount} lançamentos excluídos com sucesso!`);
            setSelectedIds(new Set());
        } catch {
            toast.error("Erro ao excluir lançamentos em lote");
        }
    };

    const handleToggleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedIds(new Set(paginatedPostings.map(p => p.id)));
        } else {
            setSelectedIds(new Set());
        }
    };

    const handleToggleSelectOne = (id: number) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleToggleSingleStatus = async (posting: FinancialPosting) => {
        const isPaid = posting.status === 'paid';
        try {
            await updatePosting({
                id: posting.id,
                data: { 
                    status: isPaid ? "pending" : "paid", 
                    payment_date: isPaid ? null : format(new Date(), "yyyy-MM-dd") 
                }
            });
            toast.success(isPaid ? "Marcado como pendente" : "Marcado como pago!");
        } catch {
            toast.error("Erro ao atualizar status do lançamento");
        }
    };

    const allPageSelected = paginatedPostings.length > 0 && paginatedPostings.every(p => selectedIds.has(p.id));
    const somePageSelected = paginatedPostings.some(p => selectedIds.has(p.id)) && !allPageSelected;

    const selectedPostings = postings.filter(p => selectedIds.has(p.id));
    const canPay = selectedPostings.some(p => p.status !== "paid");
    const canRevert = selectedPostings.some(p => p.status === "paid");

    return (
        <DataTableShell
            title={
                <span className="flex items-center gap-2">
                    <ReceiptText className="size-4 text-primary" />
                    Lançamentos do período
                </span>
            }
            count={<TagBadge color="#64748b" className="font-mono">{filteredPostings.length} registros</TagBadge>}
            footer={
                <DataTablePagination
                    currentPage={pageForDisplay}
                    totalPages={totalPages}
                    onPageChange={setCurrentPage}
                    totalItems={sortedPostings.length}
                    pageSize={pageSize}
                    pageSizeOptions={[5, 10, 25, 50]}
                    onPageSizeChange={(size) => {
                        setPageSize(size);
                        setCurrentPage(1);
                    }}
                    itemLabel="lançamentos"
                />
            }
        >
            <h1 className="sr-only">Lançamentos Financeiros</h1>

            {/* ── 1. Top Integrated Toolbar (Pareto Standard) ── */}
            <div data-slot="table-toolbar" className="p-3.5 sm:px-5 sm:py-4 border-b border-border flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-3">
                
                {/* Left: Search & Segmented Filters */}
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 min-w-0">
                    {/* Search Input */}
                    <SearchInput
                        size="sm"
                        placeholder="Filtrar lançamentos..."
                        value={searchTerm}
                        onChange={(e) => {
                            setSearchTerm(e.target.value);
                            setCurrentPage(1);
                        }}
                        onClear={() => setSearchTerm("")}
                        wrapperClassName="w-full sm:w-72"
                    />

                    {/* Segmented Type Toggle [Todos / A Pagar / A Receber] */}
                    {onTabChange && (
                        <SegmentedControl<"all" | "payable" | "receivable">
                            size="sm"
                            value={activeTab || "all"}
                            onChange={(tab) => {
                                onTabChange(tab);
                                setCurrentPage(1);
                            }}
                            className="w-full sm:w-auto [&>div]:flex-1 sm:[&>div]:flex-none"
                            itemClassName="w-full sm:w-auto"
                            items={[
                                { id: "all", label: "Todos" },
                                { id: "payable", label: "A Pagar" },
                                { id: "receivable", label: "A Receber" },
                            ]}
                        />
                    )}

                    {/* Quick Status Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar w-full sm:w-auto pb-0.5 sm:pb-0">
                        <Button
                            type="button"
                            variant="ghost"
                            size="filter"
                            onClick={() => { setStatusFilter('all'); setCurrentPage(1); }}
                            className={cn(
                                "shrink-0 font-medium transition-colors cursor-pointer border",
                                statusFilter === 'all'
                                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 border-transparent"
                                    : "bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground hover:text-foreground"
                            )}
                        >
                            Todos
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="filter"
                            onClick={() => { setStatusFilter('pending'); setCurrentPage(1); }}
                            className={cn(
                                "shrink-0 font-medium transition-colors cursor-pointer border",
                                statusFilter === 'pending'
                                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 border-transparent"
                                    : "bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground hover:text-foreground"
                            )}
                        >
                            Pendentes
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="filter"
                            onClick={() => { setStatusFilter('overdue'); setCurrentPage(1); }}
                            className={cn(
                                "shrink-0 font-medium transition-colors cursor-pointer border",
                                statusFilter === 'overdue'
                                    ? "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30"
                                    : "bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                            )}
                        >
                            Vencidos
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="filter"
                            onClick={() => { setStatusFilter('paid'); setCurrentPage(1); }}
                            className={cn(
                                "shrink-0 font-medium transition-colors cursor-pointer border",
                                statusFilter === 'paid'
                                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                    : "bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                            )}
                        >
                            Pagos
                        </Button>
                    </div>
                </div>

                {/* Right: Action Buttons */}
                <div className="flex items-center justify-end gap-2 flex-wrap w-full sm:w-auto">
                    {onOpenCategories && canManageCategories && (
                        <Button 
                            size="sm"
                            variant="outline"
                            onClick={onOpenCategories}
                            className="gap-1.5 px-3 text-xs cursor-pointer"
                        >
                            <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Categorias</span>
                        </Button>
                    )}

                    {onOpenCreate && canManageFinance && (
                        <Button
                            size="sm"
                            onClick={onOpenCreate}
                            className="px-3.5 gap-1.5 text-xs"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Lançamento</span>
                        </Button>
                    )}
                </div>
            </div>

            {/* ── 2. Data Table / Mobile Cards ── */}
            {isLoading ? (
                <div className="flex items-center justify-center py-16 text-muted-foreground gap-3">
                    <Spinner size="md" variant="primary" />
                    <span className="text-xs font-medium">Carregando dados financeiros...</span>
                </div>
            ) : sortedPostings.length === 0 ? (
                <div className="py-6">
                    <EmptyState
                        icon={<ReceiptText className="h-5 w-5" />}
                        title="Nenhum lançamento encontrado"
                        description="Não há títulos correspondentes ao período e filtros selecionados."
                    />
                </div>
            ) : (
                <>
                <div className="hidden md:block w-full overflow-x-auto">
                    <Table className="w-full text-left border-collapse text-xs">
                        <TableHeader className="bg-zinc-50/70 dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/80 dark:border-zinc-800/80 font-medium text-[11px]">
                            <TableRow className="hover:bg-transparent border-none">
                                <TableHead className="w-[48px] px-4 text-center">
                                    <div className="flex items-center justify-center">
                                        <Checkbox
                                            checked={allPageSelected || (somePageSelected ? "indeterminate" : false)}
                                            onCheckedChange={(checked) => handleToggleSelectAll(!!checked)}
                                            className="size-4 rounded-md border-border data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
                                        />
                                    </div>
                                </TableHead>

                                <TableHead
                                    className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium group"
                                    onClick={() => handleSort('due_date')}
                                >
                                    <div className="flex items-center gap-1.5">
                                        <span className={cn(sortField === 'due_date' && "text-foreground font-semibold")}>Vencimento</span>
                                        <SortArrow active={sortField === 'due_date'} direction={sortDirection} />
                                    </div>
                                </TableHead>

                                <TableHead
                                    className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium group"
                                    onClick={() => handleSort('title')}
                                >
                                    <div className="flex items-center gap-1.5">
                                        <span className={cn(sortField === 'title' && "text-foreground font-semibold")}>Descrição & Categoria</span>
                                        <SortArrow active={sortField === 'title'} direction={sortDirection} />
                                    </div>
                                </TableHead>

                                <TableHead
                                    className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium group"
                                    onClick={() => handleSort('beneficiary')}
                                >
                                    <div className="flex items-center gap-1.5">
                                        <span className={cn(sortField === 'beneficiary' && "text-foreground font-semibold")}>Favorecido / Fornecedor</span>
                                        <SortArrow active={sortField === 'beneficiary'} direction={sortDirection} />
                                    </div>
                                </TableHead>

                                <TableHead
                                    className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium group"
                                    onClick={() => handleSort('status')}
                                >
                                    <div className="flex items-center gap-1.5">
                                        <span className={cn(sortField === 'status' && "text-foreground font-semibold")}>Status</span>
                                        <SortArrow active={sortField === 'status'} direction={sortDirection} />
                                    </div>
                                </TableHead>

                                <TableHead
                                    className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground text-right font-medium group"
                                    onClick={() => handleSort('amount')}
                                >
                                    <div className="flex items-center justify-end gap-1.5">
                                        <span className={cn(sortField === 'amount' && "text-foreground font-semibold")}>Valor</span>
                                        <SortArrow active={sortField === 'amount'} direction={sortDirection} />
                                    </div>
                                </TableHead>

                                <TableHead className="w-[48px] px-4 py-3.5 text-center font-medium">
                                    <span>Ações</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-border">
                            {paginatedPostings.map((posting) => (
                                <PostingRow
                                    key={posting.id}
                                    posting={posting}
                                    isSelected={selectedIds.has(posting.id)}
                                    onToggleSelect={handleToggleSelectOne}
                                    onSelect={onSelectPosting}
                                    onEdit={canManageFinance ? onEditPosting : undefined}
                                    onDelete={canManageFinance ? (p) => setConfirmDeletePosting(p) : undefined}
                                    onToggleStatus={canManageFinance ? handleToggleSingleStatus : undefined}
                                    getStatus={getStatusSemantic}
                                />
                            ))}
                        </TableBody>
                    </Table>
                </div>

                {/* Mobile Postings Cards */}
                <div className="md:hidden divide-y divide-border">
                    {paginatedPostings.map((posting) => {
                        const status = getStatusSemantic(posting);
                        const isSelected = selectedIds.has(posting.id);
                        const isReceivable = posting.type === "receivable";
                        const isPaid = posting.status === "paid";
                        const statusVariant =
                            status.label === "Pago"
                                ? "success"
                                : status.label === "Vencido"
                                    ? "danger"
                                    : status.label === "Pagar hoje"
                                        ? "warning"
                                        : status.label === "Próximo"
                                            ? "info"
                                            : "secondary";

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

                        const categoryDisplayName =
                            posting.category_name ||
                            (posting as { category?: { name?: string } }).category?.name;
                        const formattedAmount = new Intl.NumberFormat("pt-BR", {
                            style: "currency",
                            currency: "BRL",
                        }).format(posting.amount);

                        return (
                            <div
                                key={`mob-posting-${posting.id}`}
                                onClick={() => onSelectPosting(posting)}
                                className={cn(
                                    "p-3.5 sm:p-4 transition-colors cursor-pointer space-y-2.5",
                                    isSelected
                                        ? "bg-zinc-100/70 dark:bg-zinc-900/60"
                                        : "hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40"
                                )}
                            >
                                {/* Top Row: Checkbox + Icon + Title + Status */}
                                <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                        <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                                            <Checkbox
                                                checked={isSelected}
                                                onCheckedChange={() => handleToggleSelectOne(posting.id)}
                                                aria-label={`Selecionar ${posting.title}`}
                                            />
                                        </div>
                                        <div
                                            className={cn(
                                                "w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border mt-0.5",
                                                isReceivable
                                                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                                    : "bg-zinc-100 dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800/80 text-muted-foreground"
                                            )}
                                        >
                                            {isReceivable ? (
                                                <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600" />
                                            ) : (
                                                <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-xs text-foreground line-clamp-1">
                                                {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                                            </p>
                                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                                {categoryDisplayName && (
                                                    <TagBadge color="#64748b" className="font-medium max-w-full">
                                                        <Tag className="size-2.5" />
                                                        <span className="truncate">{categoryDisplayName}</span>
                                                    </TagBadge>
                                                )}
                                                <span className="truncate">
                                                    {posting.beneficiary || "Sem favorecido"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <Badge variant={statusVariant} size="sm" dot className="shrink-0">
                                        {status.label}
                                    </Badge>
                                </div>

                                {/* Bottom Row: Due date + Amount + Quick Actions */}
                                <div className="mt-2.5 pt-2 border-t border-border/50 flex items-center justify-between gap-2">
                                    <div className="flex items-baseline gap-1.5 min-w-0">
                                        <span className="font-mono text-xs font-medium tabular-nums text-foreground">
                                            {formattedDate}
                                        </span>
                                        {formattedDayOfWeek && (
                                            <span className="text-[10px] text-muted-foreground capitalize truncate">
                                                · {formattedDayOfWeek}
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                                        <span
                                            className={cn(
                                                "font-mono text-sm font-bold tabular-nums mr-1",
                                                isReceivable
                                                    ? "text-emerald-600 dark:text-emerald-400"
                                                    : "text-foreground"
                                            )}
                                        >
                                            {isReceivable ? "+" : "-"}
                                            {formattedAmount}
                                        </span>

                                        {canManageFinance && (
                                            <BareButton
                                                type="button"
                                                onClick={() => void handleToggleSingleStatus(posting)}
                                                className={cn(
                                                    "size-8 flex items-center justify-center rounded-lg border border-border/70 transition-colors cursor-pointer",
                                                    isPaid
                                                        ? "text-amber-600 hover:bg-amber-500/10"
                                                        : "text-emerald-600 hover:bg-emerald-500/10"
                                                )}
                                                title={isPaid ? "Marcar Pendente" : "Marcar Pago"}
                                                aria-label={isPaid ? "Marcar Pendente" : "Marcar Pago"}
                                            >
                                                {isPaid ? (
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                ) : (
                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                )}
                                            </BareButton>
                                        )}

                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <BareButton
                                                    type="button"
                                                    className="size-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                                                    title="Ações do lançamento"
                                                    aria-label="Mais ações"
                                                >
                                                    <MoreHorizontal className="w-4 h-4" />
                                                </BareButton>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-48">
                                                <DropdownMenuItem
                                                    onClick={() => onSelectPosting(posting)}
                                                    className="gap-2 cursor-pointer"
                                                >
                                                    <Eye className="w-4 h-4 text-muted-foreground" />
                                                    <span>Ver Detalhes</span>
                                                </DropdownMenuItem>

                                                {canManageFinance && onEditPosting && (
                                                    <DropdownMenuItem
                                                        onClick={() => onEditPosting(posting)}
                                                        className="gap-2 cursor-pointer"
                                                    >
                                                        <Edit2 className="w-4 h-4 text-muted-foreground" />
                                                        <span>Editar</span>
                                                    </DropdownMenuItem>
                                                )}

                                                {canManageFinance && (
                                                    <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            variant="destructive"
                                                            onClick={() => setConfirmDeletePosting(posting)}
                                                            className="gap-2 cursor-pointer"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                            <span>Excluir</span>
                                                        </DropdownMenuItem>
                                                    </>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
                </>
            )}



            {/* ── 4. Floating Bulk Action Bar ── */}
            <BulkActionBar
                selectedCount={selectedIds.size}
                onPay={handleBulkPay}
                onRevert={handleBulkRevert}
                onDelete={() => setConfirmBulkDelete(true)}
                onClear={() => setSelectedIds(new Set())}
                showPay={canManageFinance && canPay}
                showRevert={canManageFinance && canRevert}
            />

            {/* ── 5. Confirm Dialogs ── */}
            <ConfirmDialog
                isOpen={!!confirmDeletePosting}
                onClose={() => setConfirmDeletePosting(null)}
                onConfirm={async () => {
                    if (confirmDeletePosting) {
                        await deletePosting(confirmDeletePosting.id);
                        toast.success("Lançamento excluído com sucesso!");
                        setConfirmDeletePosting(null);
                    }
                }}
                title="Excluir Lançamento"
                description={`Tem certeza que deseja remover "${confirmDeletePosting?.title}"?`}
            />

            <ConfirmDialog
                isOpen={confirmBulkDelete}
                onClose={() => setConfirmBulkDelete(false)}
                onConfirm={executeBulkDelete}
                title="Excluir Lançamentos"
                description={`Tem certeza que deseja remover ${selectedIds.size} lançamentos?`}
            />
        </DataTableShell>
    );
}
