"use client";

import { FinancialPosting } from "@/types/finance";
import { format, isBefore, isToday, addDays } from "date-fns";
import { 
    Clock, 
    ReceiptText, 
    ChevronsUpDown, 
    Columns3, 
    Check, 
    ChevronLeft, 
    ChevronRight, 
    Search, 
    X, 
    FolderTree, 
    Plus 
} from "lucide-react";
import {
    useUpdatePosting,
    useDeletePosting
} from "@/hooks/use-finance";
import { toast } from "sonner";
import { useState, useMemo } from "react";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { BulkActionBar } from "./BulkActionBar";
import { Table, TableHeader, TableBody, TableRow, TableHead } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PostingRow } from "./PostingRow";
import { cn } from "@/lib/utils";
import { useMyCapability } from "@/hooks/use-organization";
import { DataTableShell } from "@/components/layout/page/DataTableShell";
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
    activeTab = 'payable',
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

    // Columns Selector State
    const [isColumnsDropdownOpen, setIsColumnsDropdownOpen] = useState(false);
    const [visibleColumns, setVisibleColumns] = useState<{ [key: string]: boolean }>({
        date: true,
        description: true,
        beneficiary: true,
        status: true,
        amount: true,
    });

    const toggleColumn = (key: string) => {
        setVisibleColumns(prev => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    // Sorting & Pagination State
    const [sortField, setSortField] = useState<SortField>('due_date');
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [isPageSizeDropdownOpen, setIsPageSizeDropdownOpen] = useState(false);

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
                indicator: "bg-rose-500 animate-pulse",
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
        >
            <h1 className="sr-only">Lançamentos Financeiros</h1>

            {/* ── 1. Top Integrated Toolbar (Pareto Standard) ── */}
            <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3.5">
                
                {/* Left: Search & Segmented Filters */}
                <div className="flex flex-wrap items-center gap-3">
                    {/* Search Input */}
                    <div className="relative w-64 sm:w-72">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-muted-foreground" />
                        <Input
                            placeholder="Filtrar lançamentos..."
                            value={searchTerm}
                            onChange={(e) => {
                                setSearchTerm(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="h-11 sm:h-9 pl-8 pr-7 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none w-full font-medium"
                        />
                        {searchTerm && (
                            <button
                                onClick={() => setSearchTerm("")}
                                className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Segmented Type Toggle [A Pagar / A Receber / Todos] */}
                    {onTabChange && (
                        <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border">
                            <Button
                                type="button"
                                variant="ghost"
                                size="segmented"
                                onClick={() => { onTabChange('payable'); setCurrentPage(1); }}
                                className={cn(
                                    "font-semibold transition-all cursor-pointer",
                                    activeTab === 'payable'
                                        ? "bg-card text-foreground shadow-2xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                A Pagar
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="segmented"
                                onClick={() => { onTabChange('receivable'); setCurrentPage(1); }}
                                className={cn(
                                    "font-semibold transition-all cursor-pointer",
                                    activeTab === 'receivable'
                                        ? "bg-card text-foreground shadow-2xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                A Receber
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="segmented"
                                onClick={() => { onTabChange('all'); setCurrentPage(1); }}
                                className={cn(
                                    "font-semibold transition-all cursor-pointer",
                                    activeTab === 'all'
                                        ? "bg-card text-foreground shadow-2xs"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                Todos
                            </Button>
                        </div>
                    )}

                    {/* Quick Status Filter Pills */}
                    <div className="flex items-center gap-1">
                        <Button
                            type="button"
                            variant="ghost"
                            size="filter"
                            onClick={() => { setStatusFilter('all'); setCurrentPage(1); }}
                            className={cn(
                                "font-medium transition-colors cursor-pointer border",
                                statusFilter === 'all'
                                    ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                    : "bg-card border-border text-muted-foreground hover:text-foreground"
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
                                "font-medium transition-colors cursor-pointer border",
                                statusFilter === 'pending'
                                    ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                                    : "bg-card border-border text-muted-foreground hover:text-foreground"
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
                                "font-medium transition-colors cursor-pointer border",
                                statusFilter === 'overdue'
                                    ? "bg-rose-600 text-white border-transparent shadow-2xs"
                                    : "bg-card border-border text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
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
                                "font-medium transition-colors cursor-pointer border",
                                statusFilter === 'paid'
                                    ? "bg-emerald-600 text-white border-transparent shadow-2xs"
                                    : "bg-card border-border text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                            )}
                        >
                            Pagos
                        </Button>
                    </div>
                </div>

                {/* Right: Columns Selector & Action Buttons */}
                <div className="flex items-center gap-2.5">
                    {onOpenCategories && canManageCategories && (
                        <Button 
                            size="action"
                            variant="outline"
                            onClick={onOpenCategories}
                            className="gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer"
                        >
                            <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Categorias</span>
                        </Button>
                    )}

                    {/* COLUNAS SELECTOR DROPDOWN */}
                    <div className="relative">
                        <Button 
                            size="action"
                            variant="outline"
                            onClick={() => setIsColumnsDropdownOpen(!isColumnsDropdownOpen)}
                            className={cn(
                                "gap-1.5 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg cursor-pointer",
                                isColumnsDropdownOpen && "bg-muted/60"
                            )}
                        >
                            <Columns3 className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Colunas</span>
                        </Button>

                        {isColumnsDropdownOpen && (
                            <>
                                <div 
                                    className="fixed inset-0 z-20" 
                                    onClick={() => setIsColumnsDropdownOpen(false)} 
                                />
                                <div className="absolute right-0 mt-1.5 w-44 bg-popover border border-border rounded-lg shadow-xl p-1.5 z-30 animate-in fade-in zoom-in-95 duration-150 text-popover-foreground">
                                    {[
                                        { key: 'date', label: 'Vencimento' },
                                        { key: 'description', label: 'Descrição' },
                                        { key: 'beneficiary', label: 'Favorecido' },
                                        { key: 'status', label: 'Status' },
                                        { key: 'amount', label: 'Valor' },
                                    ].map(col => (
                                        <button
                                            key={col.key}
                                            onClick={() => toggleColumn(col.key)}
                                            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-popover-foreground hover:bg-muted rounded-md transition-colors select-none cursor-pointer"
                                        >
                                            <span>{col.label}</span>
                                            {visibleColumns[col.key] && (
                                                <Check className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    {onOpenCreate && canManageFinance && (
                        <Button
                            size="action"
                            onClick={onOpenCreate}
                            className="px-3.5 gap-1.5 text-xs font-semibold shadow-2xs"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Lançamento</span>
                        </Button>
                    )}
                </div>
            </div>

            {/* ── 2. Data Table ── */}
            {isLoading ? (
                <div className="flex items-center justify-center py-16 text-muted-foreground gap-3">
                    <Clock className="w-5 h-5 animate-spin text-primary" />
                    <span className="text-xs font-semibold uppercase tracking-wider">Carregando dados financeiros...</span>
                </div>
            ) : sortedPostings.length === 0 ? (
                <div className="p-12 text-center text-muted-foreground space-y-2">
                    <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center text-muted-foreground mx-auto">
                        <ReceiptText className="w-6 h-6" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-foreground">Nenhum lançamento encontrado</h4>
                        <p className="text-xs text-muted-foreground mt-1">
                            Não há títulos correspondentes ao período e filtros selecionados.
                        </p>
                    </div>
                </div>
            ) : (
                <div className="w-full overflow-x-auto">
                    <Table className="w-full text-left border-collapse text-xs">
                        <TableHeader className="bg-muted/20 text-muted-foreground border-b border-border font-semibold text-xs">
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

                                {visibleColumns.date && (
                                    <TableHead 
                                        className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium"
                                        onClick={() => handleSort('due_date')}
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Vencimento</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground" />
                                        </div>
                                    </TableHead>
                                )}

                                {visibleColumns.description && (
                                    <TableHead 
                                        className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium"
                                        onClick={() => handleSort('title')}
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Descrição & Categoria</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground" />
                                        </div>
                                    </TableHead>
                                )}

                                {visibleColumns.beneficiary && (
                                    <TableHead 
                                        className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium"
                                        onClick={() => handleSort('beneficiary')}
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Favorecido / Fornecedor</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground" />
                                        </div>
                                    </TableHead>
                                )}

                                {visibleColumns.status && (
                                    <TableHead 
                                        className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground font-medium"
                                        onClick={() => handleSort('status')}
                                    >
                                        <div className="flex items-center gap-1">
                                            <span>Status</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground" />
                                        </div>
                                    </TableHead>
                                )}

                                {visibleColumns.amount && (
                                    <TableHead 
                                        className="px-4 py-3.5 cursor-pointer select-none hover:text-foreground text-right font-medium"
                                        onClick={() => handleSort('amount')}
                                    >
                                        <div className="flex items-center justify-end gap-1">
                                            <span>Valor</span>
                                            <ChevronsUpDown className="w-3 h-3 text-muted-foreground" />
                                        </div>
                                    </TableHead>
                                )}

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
                                    visibleColumns={visibleColumns}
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
            )}

            {/* ── 3. Table Footer / Pagination (Pixel-perfect Pareto Standard) ── */}
            <div className="px-5 py-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground bg-card">
                
                {/* Rows per page selector */}
                <div className="flex items-center gap-2">
                    <span>Rows per page</span>
                    <div className="relative">
                        <button 
                            type="button"
                            onClick={() => setIsPageSizeDropdownOpen(!isPageSizeDropdownOpen)}
                            className={cn(
                                "border px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer",
                                isPageSizeDropdownOpen 
                                    ? "border-primary/40 bg-muted text-foreground" 
                                    : "border-border bg-card text-foreground hover:bg-muted/50"
                            )}
                        >
                            <span>{pageSize}</span>
                        </button>

                        {isPageSizeDropdownOpen && (
                            <>
                                <div 
                                    className="fixed inset-0 z-20" 
                                    onClick={() => setIsPageSizeDropdownOpen(false)} 
                                />
                                <div className="absolute left-0 bottom-full mb-1.5 w-24 bg-popover border border-border rounded-lg shadow-xl p-1 z-30 animate-in fade-in zoom-in-95 duration-150 text-popover-foreground">
                                    {[5, 10, 25, 50, 100].map((size) => (
                                        <button
                                            key={size}
                                            type="button"
                                            onClick={() => {
                                                setPageSize(size);
                                                setCurrentPage(1);
                                                setIsPageSizeDropdownOpen(false);
                                            }}
                                            className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-popover-foreground hover:bg-muted rounded-md transition-colors select-none cursor-pointer"
                                        >
                                            <span>{size}</span>
                                            {pageSize === size && (
                                                <Check className="w-3.5 h-3.5 text-foreground stroke-[2.5]" />
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* Pagination Info and Controls */}
                <div className="flex items-center gap-3">
                    <span>
                        {sortedPostings.length > 0 ? (
                            `${startIndex + 1} - ${Math.min(startIndex + pageSize, sortedPostings.length)} of ${sortedPostings.length}`
                        ) : (
                            "0 of 0"
                        )}
                    </span>

                    <div className="flex items-center gap-1">
                        {/* Prev Button */}
                        <button
                            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                            disabled={pageForDisplay === 1}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            aria-label="Página anterior"
                        >
                            <ChevronLeft className="w-3.5 h-3.5" />
                        </button>

                        {/* Page Numbers */}
                        {Array.from({ length: totalPages }, (_, i) => i + 1)
                            .filter(page => {
                                if (totalPages <= 5) return true;
                                if (page === 1 || page === totalPages) return true;
                                return Math.abs(page - pageForDisplay) <= 1;
                            })
                            .map((page, idx, array) => {
                                const showEllipsisBefore = idx > 0 && page - array[idx - 1] > 1;
                                return (
                                    <div key={page} className="flex items-center">
                                        {showEllipsisBefore && (
                                            <span className="px-1 text-muted-foreground">..</span>
                                        )}
                                        <button
                                            onClick={() => setCurrentPage(page)}
                                            className={cn(
                                                "w-7 h-7 flex items-center justify-center rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                                                pageForDisplay === page
                                                    ? "bg-primary text-primary-foreground shadow-2xs"
                                                    : "border border-border hover:bg-muted text-foreground"
                                            )}
                                        >
                                            {page}
                                        </button>
                                    </div>
                                );
                            })}

                        {/* Next Button */}
                        <button
                            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                            disabled={pageForDisplay === totalPages}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-border hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                            aria-label="Próxima página"
                        >
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            </div>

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
