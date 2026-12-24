"use client";

import { Suspense, useState, useMemo, useEffect, useDeferredValue, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
    startOfMonth,
    endOfMonth,
    format,
    addMonths,
    subMonths,
    isBefore,
    isToday,
    addDays,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
    AlertCircle,
    ArrowDownRight,
    ArrowUpRight,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    ChevronUp,
    Edit2,
    Eye,
    Landmark,
    MessageSquare,
    MoreHorizontal,
    Plus,
    ReceiptText,
    RotateCcw,
    Search,
    Tag,
    Trash2,
    X,
} from "lucide-react";

import { usePostings, usePosting, useUpdatePosting, useDeletePosting } from "@/hooks/use-finance";
import { FinancialPosting } from "@/types/finance";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMyCapability } from "@/hooks/use-organization";
import { BulkActionBar } from "@/components/modules/finance/BulkActionBar";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import styles from "./lancamentos-aurora.module.css";

const PostingDetailModal = dynamic(
    () => import("@/components/modules/finance/PostingDetailModal").then((mod) => mod.PostingDetailModal),
    { ssr: false }
);
const CreatePostingSheet = dynamic(
    () => import("@/components/modules/finance/CreatePostingSheet").then((mod) => mod.CreatePostingSheet),
    { ssr: false }
);
const CategoryManagementModal = dynamic(
    () => import("@/components/modules/finance/CategoryManagementModal").then((mod) => mod.CategoryManagementModal),
    { ssr: false }
);

type SortField = "due_date" | "title" | "beneficiary" | "status" | "amount";
type TypeTab = "all" | "payable" | "receivable";
type StatusFilter = "all" | "pending" | "overdue" | "paid";
type StatusTone = "paid" | "overdue" | "today" | "next" | "pending";

const TYPE_TABS: Array<{ id: TypeTab; label: string }> = [
    { id: "all", label: "Todos" },
    { id: "payable", label: "A Pagar" },
    { id: "receivable", label: "A Receber" },
];

const STATUS_TABS: Array<{ id: StatusFilter; label: string }> = [
    { id: "all", label: "Todos" },
    { id: "pending", label: "Pendentes" },
    { id: "overdue", label: "Vencidos" },
    { id: "paid", label: "Pagos" },
];

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const formatCurrency = (value: number | string | null | undefined) => {
    const num = typeof value === "number" ? value : parseFloat(String(value ?? 0));
    const safeNum = Number.isFinite(num) ? num : 0;
    return currencyFormatter.format(safeNum);
};

interface PostingDerived {
    searchHaystack: string;
    dueTs: number;
    formattedAmount: string;
    formattedDueDate: { date: string; weekday: string };
}

function getStatusSemantic(posting: FinancialPosting): { label: string; tone: StatusTone } {
    const dueDate = new Date(posting.due_date + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (posting.status === "paid") {
        return { label: "Pago", tone: "paid" };
    }

    if (isBefore(dueDate, today)) {
        return { label: "Vencido", tone: "overdue" };
    }

    if (isToday(dueDate)) {
        return { label: "Pagar hoje", tone: "today" };
    }

    const twoDaysFromNow = addDays(today, 2);
    if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
        return { label: "Próximo", tone: "next" };
    }

    return { label: "Pendente", tone: "pending" };
}

function formatDueDate(dueDate: string | null | undefined): { date: string; weekday: string } {
    if (!dueDate) return { date: "—", weekday: "" };
    try {
        const parsed = new Date(dueDate + "T00:00:00");
        if (isNaN(parsed.getTime())) return { date: dueDate, weekday: "" };
        return {
            date: format(parsed, "dd/MM/yyyy"),
            weekday: format(parsed, "EEEE", { locale: ptBR }),
        };
    } catch {
        return { date: dueDate, weekday: "" };
    }
}

function pendingSummary(count: number, amount: number) {
    return `${count} ${count === 1 ? "pendente" : "pendentes"} · ${formatCurrency(amount)}`;
}

function paidSummary(count: number) {
    return `${count} ${count === 1 ? "lançamento liquidado" : "lançamentos liquidados"}`;
}

function statusBadgeClass(tone: StatusTone) {
    switch (tone) {
        case "paid":
            return styles.badgePaid;
        case "overdue":
            return styles.badgeOverdue;
        case "today":
            return styles.badgeToday;
        case "next":
            return styles.badgeNext;
        default:
            return styles.badgePending;
    }
}

function PostingStatusBadge({ status }: { status: { label: string; tone: StatusTone } }) {
    return (
        <span className={cn(styles.badge, statusBadgeClass(status.tone))}>
            <span className={styles.badgeDot} aria-hidden="true" />
            {status.label}
        </span>
    );
}

function SortHeader({
    field,
    label,
    activeField,
    direction,
    onSort,
    alignRight,
}: {
    field: SortField;
    label: string;
    activeField: SortField;
    direction: "asc" | "desc";
    onSort: (field: SortField) => void;
    alignRight?: boolean;
}) {
    const active = activeField === field;
    return (
        <div
            className={cn(styles.headCell, alignRight && styles.alignRight)}
            role="columnheader"
            aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
        >
            <button
                type="button"
                className={cn(styles.sortButton, active && styles.sortButtonActive)}
                onClick={() => onSort(field)}
            >
                <span>{label}</span>
                {active ? (
                    direction === "asc" ? (
                        <ChevronUp className={cn(styles.sortIcon, styles.sortIconActive)} aria-hidden="true" />
                    ) : (
                        <ChevronDown className={cn(styles.sortIcon, styles.sortIconActive)} aria-hidden="true" />
                    )
                ) : (
                    <ChevronsUpDown className={styles.sortIcon} aria-hidden="true" />
                )}
            </button>
        </div>
    );
}

function PostingActionsMenu({
    posting,
    onSelect,
    onEdit,
    onToggleStatus,
    onDelete,
}: {
    posting: FinancialPosting;
    onSelect: (posting: FinancialPosting) => void;
    onEdit?: (posting: FinancialPosting) => void;
    onToggleStatus?: (posting: FinancialPosting) => void;
    onDelete?: (posting: FinancialPosting) => void;
}) {
    const isPaid = posting.status === "paid";
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className={styles.iconButton}
                    title="Ações do lançamento"
                    aria-label="Mais ações"
                >
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => onSelect(posting)} className="gap-2 cursor-pointer">
                    <Eye className="w-4 h-4 text-muted-foreground" />
                    <span>Ver Detalhes</span>
                </DropdownMenuItem>

                {onEdit && (
                    <DropdownMenuItem onClick={() => onEdit(posting)} className="gap-2 cursor-pointer">
                        <Edit2 className="w-4 h-4 text-muted-foreground" />
                        <span>Editar</span>
                    </DropdownMenuItem>
                )}

                {onToggleStatus && (
                    <DropdownMenuItem onClick={() => onToggleStatus(posting)} className="gap-2 cursor-pointer">
                        {isPaid ? (
                            <>
                                <RotateCcw className="w-4 h-4 text-amber-600" />
                                <span>Marcar Pendente</span>
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                <span>Marcar Pago</span>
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
                            <span>Excluir</span>
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function FinancePostingsContent() {
    const { allowed: canManageFinance } = useMyCapability("finance.manage");
    const { allowed: canManageCategories } = useMyCapability("finance.categories_manage");
    const { mutateAsync: updatePosting } = useUpdatePosting();
    const { mutateAsync: deletePosting } = useDeletePosting();

    const [selectedPosting, setSelectedPosting] = useState<FinancialPosting | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [editPosting, setEditPosting] = useState<FinancialPosting | null>(null);

    // Category modal state
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [categoryModalMode, setCategoryModalMode] = useState<"create" | "list">("list");

    const searchParams = useSearchParams();
    const router = useRouter();

    const fromTaskId = searchParams.get("from_task_id");
    const postingIdParam = searchParams.get("posting_id");
    const startDateParam = searchParams.get("start_date");
    const endDateParam = searchParams.get("end_date");
    const dateBasisParam = searchParams.get("date_basis") as "due_date" | "competence_date" | "payment_date" | null;
    const typeParam = searchParams.get("type") as TypeTab | null;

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
    const [activeTab, setActiveTab] = useState<TypeTab>(() => typeParam || "all");

    // Search, Status, Sorting & Pagination State
    const [searchTerm, setSearchTerm] = useState("");
    const deferredSearchTerm = useDeferredValue(searchTerm);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [sortField, setSortField] = useState<SortField>("due_date");
    const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Multi-select & Delete Dialog State
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [confirmDeletePosting, setConfirmDeletePosting] = useState<FinancialPosting | null>(null);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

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
        let paidPayablesCount = 0;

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
                    paidPayablesCount++;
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
            paidPayablesCount,
            totalReceivableAmount,
            pendingReceivablesAmount,
            pendingReceivablesCount,
            paidReceivablesAmount,
            paidReceivablesCount,
            paidTotalAmount: paidPayablesAmount + paidReceivablesAmount,
            paidTotalCount: paidPayablesCount + paidReceivablesCount,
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

    const derivedById = useMemo(() => {
        const map = new Map<number, PostingDerived>();
        for (const p of monthPostings) {
            map.set(p.id, {
                searchHaystack: `${p.title} ${p.beneficiary || ""} ${p.category_name || ""}`.toLowerCase(),
                dueTs: p.due_date ? new Date(p.due_date + "T00:00:00").getTime() : new Date(p.created_at).getTime(),
                formattedAmount: formatCurrency(p.amount),
                formattedDueDate: formatDueDate(p.due_date),
            });
        }
        return map;
    }, [monthPostings]);

    // Filter Logic
    const filteredPostings = useMemo(() => {
        const term = deferredSearchTerm.trim().toLowerCase();
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayTs = today.getTime();
        return monthPostings.filter((p) => {
            if (activeTab === "payable" && p.type !== "payable") return false;
            if (activeTab === "receivable" && p.type !== "receivable") return false;

            if (term && !(derivedById.get(p.id)?.searchHaystack.includes(term))) return false;

            if (statusFilter === "paid" && p.status !== "paid") return false;
            if (statusFilter === "pending" && p.status === "paid") return false;
            if (statusFilter === "overdue") {
                if (p.status === "paid" || !p.due_date) return false;
                const dueTs = derivedById.get(p.id)?.dueTs ?? Number.NaN;
                if (!Number.isFinite(dueTs) || dueTs >= todayTs) return false;
            }

            return true;
        });
    }, [monthPostings, activeTab, deferredSearchTerm, statusFilter, derivedById]);

    // Sorting Logic
    const sortedPostings = useMemo(() => {
        return [...filteredPostings].sort((a, b) => {
            if (sortField === "due_date") {
                const dateA = derivedById.get(a.id)?.dueTs ?? new Date(a.due_date || a.created_at).getTime();
                const dateB = derivedById.get(b.id)?.dueTs ?? new Date(b.due_date || b.created_at).getTime();
                return sortDirection === "asc" ? dateA - dateB : dateB - dateA;
            }
            if (sortField === "amount") {
                return sortDirection === "asc" ? a.amount - b.amount : b.amount - a.amount;
            }
            if (sortField === "title") {
                return sortDirection === "asc" ? a.title.localeCompare(b.title) : b.title.localeCompare(a.title);
            }
            if (sortField === "beneficiary") {
                return sortDirection === "asc"
                    ? (a.beneficiary || "").localeCompare(b.beneficiary || "")
                    : (b.beneficiary || "").localeCompare(a.beneficiary || "");
            }
            if (sortField === "status") {
                return sortDirection === "asc" ? a.status.localeCompare(b.status) : b.status.localeCompare(a.status);
            }
            return 0;
        });
    }, [filteredPostings, sortField, sortDirection, derivedById]);

    // Pagination Logic
    const totalPages = Math.ceil(sortedPostings.length / pageSize) || 1;
    const pageForDisplay = Math.min(currentPage, totalPages);
    const startIndex = (pageForDisplay - 1) * pageSize;
    const paginatedPostings = sortedPostings.slice(startIndex, startIndex + pageSize);

    const allPageSelected = paginatedPostings.length > 0 && paginatedPostings.every(p => selectedIds.has(p.id));
    const somePageSelected = paginatedPostings.some(p => selectedIds.has(p.id)) && !allPageSelected;

    const selectedPostings = useMemo(
        () => monthPostings.filter(p => selectedIds.has(p.id)),
        [monthPostings, selectedIds]
    );
    const canPay = selectedPostings.some(p => p.status !== "paid");
    const canRevert = selectedPostings.some(p => p.status === "paid");

    const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== "all" || activeTab !== "all";

    const handleSelectPosting = (posting: FinancialPosting) => {
        setSelectedPosting(posting);
        setIsDetailOpen(true);
    };

    const handleEditPosting = (posting: FinancialPosting) => {
        setEditPosting(posting);
        setIsEditOpen(true);
    };

    const handleOpenCreate = () => {
        setIsCreateOpen(true);
        const params = new URLSearchParams(searchParams.toString());
        params.set("create", "true");
        router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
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

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDirection(prev => (prev === "asc" ? "desc" : "asc"));
        } else {
            setSortField(field);
            setSortDirection("asc");
        }
    };

    const clearFilters = () => {
        setSearchTerm("");
        setStatusFilter("all");
        setActiveTab("all");
        setCurrentPage(1);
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
                        data: { status: "paid", payment_date: format(new Date(), "yyyy-MM-dd") },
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
                        data: { status: "pending", payment_date: null },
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
        const isPaid = posting.status === "paid";
        try {
            await updatePosting({
                id: posting.id,
                data: {
                    status: isPaid ? "pending" : "paid",
                    payment_date: isPaid ? null : format(new Date(), "yyyy-MM-dd"),
                },
            });
            toast.success(isPaid ? "Marcado como pendente" : "Marcado como pago!");
        } catch {
            toast.error("Erro ao atualizar status do lançamento");
        }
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
        <div className={styles.page} data-aurora-full-bleed="true">
            {/* ── Banner editorial Pareto Aurora ── */}
            <header className={cn(styles.coast, styles.financeCoast)}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div style={{ backgroundImage: "url(/aurora/paisagens/financeiro-claro.svg)" }} />
                    <div style={{ backgroundImage: "url(/aurora/paisagens/financeiro-escuro.svg)" }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div className={styles.coastTitle}>
                        <h1>Lançamentos</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=financeiro"
                            className={styles.teamButton}
                            title="Conversar em #financeiro"
                        >
                            <MessageSquare className="size-3.5 shrink-0" aria-hidden="true" />
                            <span>#financeiro</span>
                        </Link>
                    </div>

                    <div className={styles.coastTools}>
                        <div className={styles.monthNav} role="group" aria-label="Navegação de mês">
                            <button
                                type="button"
                                className={styles.monthNavBtn}
                                onClick={handlePrevMonth}
                                title="Mês anterior"
                                aria-label="Mês anterior"
                            >
                                <ChevronLeft className="size-3.5" aria-hidden="true" />
                            </button>

                            <SmartMonthPicker
                                value={selectedMonth}
                                onChange={(d) => {
                                    setIsCustomRangeActive(false);
                                    setSelectedMonth(d);
                                }}
                                appearance="segmented"
                                className={styles.monthPickerBtn}
                            />

                            <button
                                type="button"
                                className={styles.monthNavBtn}
                                onClick={handleNextMonth}
                                title="Próximo mês"
                                aria-label="Próximo mês"
                            >
                                <ChevronRight className="size-3.5" aria-hidden="true" />
                            </button>
                        </div>

                        <Link href="/financeiro" className={styles.coastButton}>
                            <Landmark className="size-[15px]" aria-hidden="true" />
                            <span>Posição de caixa</span>
                        </Link>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button type="button" className={styles.coastButton} aria-label="Categorias">
                                    <Tag className="size-[15px]" aria-hidden="true" />
                                    <span>Categorias</span>
                                    <ChevronDown
                                        className={cn("size-3.5", styles.coastButtonChevron)}
                                        aria-hidden="true"
                                    />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" sideOffset={6} collisionPadding={12} className="w-48">
                                <DropdownMenuItem
                                    onSelect={() => {
                                        setCategoryModalMode("create");
                                        setIsCategoryModalOpen(true);
                                    }}
                                >
                                    <Plus className="w-3.5 h-3.5 text-[#7753d9] dark:text-[#b095ff]" />
                                    Adicionar Categoria
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onSelect={() => {
                                        setCategoryModalMode("list");
                                        setIsCategoryModalOpen(true);
                                    }}
                                >
                                    <Edit2 className="w-3.5 h-3.5" />
                                    Gerenciar Categorias
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        <button
                            type="button"
                            onClick={handleOpenCreate}
                            className={cn(styles.coastButton, styles.coastButtonPrimary)}
                        >
                            <Plus className="size-[15px]" aria-hidden="true" />
                            <span>Novo lançamento</span>
                        </button>
                    </div>
                </div>
            </header>

            <div className={styles.body}>
                {/* Contextual navigation banner when returning from a task */}
                {fromTaskId && (
                    <div className={styles.contextBanner}>
                        <div className={styles.contextText}>
                            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                            <span>
                                Conferindo lançamento vinculado à tarefa <strong>#{fromTaskId}</strong>.
                            </span>
                            {isCustomRangeActive && startDateParam && endDateParam && (
                                <span className={styles.contextBadge}>
                                    Recorte ativo da tarefa: {startDateParam} até {endDateParam} ({dateBasisLabel})
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            className={styles.contextAction}
                            onClick={() => router.push(`/tarefas?task_id=${fromTaskId}`)}
                        >
                            ← Voltar à Tarefa #{fromTaskId}
                        </button>
                    </div>
                )}

                {/* ── Faixa de KPIs editoriais ── */}
                <div className={styles.kpiStrip} aria-label="Resumo do período">
                    <div className={styles.kpiItem}>
                        <span className={styles.kpiLabel}>Lançamentos</span>
                        <strong title={String(monthPostings.length)}>{monthPostings.length}</strong>
                        <small>registros no período</small>
                    </div>

                    <div className={styles.kpiItem}>
                        <span className={styles.kpiLabel}>A pagar</span>
                        <strong title={formatCurrency(stats.totalPayableAmount)}>
                            {formatCurrency(stats.totalPayableAmount)}
                        </strong>
                        <small title={pendingSummary(stats.pendingPayablesCount, stats.pendingPayablesAmount)}>
                            {pendingSummary(stats.pendingPayablesCount, stats.pendingPayablesAmount)}
                        </small>
                    </div>

                    <div className={styles.kpiItem}>
                        <span className={styles.kpiLabel}>Pagos / Liquidados</span>
                        <strong title={formatCurrency(stats.paidTotalAmount)}>
                            {formatCurrency(stats.paidTotalAmount)}
                        </strong>
                        <small>{paidSummary(stats.paidTotalCount)}</small>
                    </div>

                    <div className={styles.kpiItem}>
                        <span className={styles.kpiLabel}>A receber</span>
                        <strong title={formatCurrency(stats.totalReceivableAmount)}>
                            {formatCurrency(stats.totalReceivableAmount)}
                        </strong>
                        <small title={pendingSummary(stats.pendingReceivablesCount, stats.pendingReceivablesAmount)}>
                            {pendingSummary(stats.pendingReceivablesCount, stats.pendingReceivablesAmount)}
                        </small>
                    </div>
                </div>

                {/* ── Seção principal editorial ── */}
                <section className={styles.ledger} aria-label="Lançamentos do período">
                    <div className={styles.sectionHead}>
                        <h2 className={styles.sectionTitle}>
                            Pagamentos
                            <span className={styles.count}>{sortedPostings.length}</span>
                        </h2>
                        <span className={styles.push} aria-hidden="true" />
                        <div className={styles.searchWrap}>
                            <span className={styles.searchIcon} aria-hidden="true">
                                <Search className="size-[15px]" />
                            </span>
                            <input
                                type="search"
                                placeholder="Buscar lançamento..."
                                aria-label="Buscar lançamento"
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value);
                                    setCurrentPage(1);
                                }}
                                className={styles.searchInput}
                            />
                            {searchTerm && (
                                <button
                                    type="button"
                                    className={styles.searchClear}
                                    onClick={() => {
                                        setSearchTerm("");
                                        setCurrentPage(1);
                                    }}
                                    aria-label="Limpar busca"
                                    title="Limpar busca"
                                >
                                    <X className="size-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className={styles.ledgerBar}>
                        <div className={styles.planTabs} role="tablist" aria-label="Tipo de lançamento">
                            {TYPE_TABS.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        className={cn(styles.planTab, isActive && styles.planTabActive)}
                                        onClick={() => {
                                            setActiveTab(tab.id);
                                            setCurrentPage(1);
                                        }}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className={styles.choice} role="group" aria-label="Filtrar por status">
                            {STATUS_TABS.map((status) => {
                                const isChosen = statusFilter === status.id;
                                return (
                                    <button
                                        key={status.id}
                                        type="button"
                                        aria-pressed={isChosen}
                                        className={cn(styles.choiceButton, isChosen && styles.chosen)}
                                        onClick={() => {
                                            setStatusFilter(status.id);
                                            setCurrentPage(1);
                                        }}
                                    >
                                        {status.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {error ? (
                        <div className={styles.errorBox} role="alert">
                            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                            <span>Erro ao carregar os lançamentos financeiros.</span>
                        </div>
                    ) : isLoading ? (
                        <div className={styles.loading} role="status" aria-live="polite">
                            <Spinner size="md" variant="primary" />
                            <span>Carregando dados financeiros...</span>
                        </div>
                    ) : sortedPostings.length === 0 ? (
                        <div className={styles.emptyState}>
                            <span className={styles.emptyIcon} aria-hidden="true">
                                <ReceiptText className="size-5" />
                            </span>
                            <p className={styles.emptyTitle}>Nenhum lançamento encontrado</p>
                            <p className={styles.emptyText}>
                                Não há títulos correspondentes ao período e filtros selecionados.
                            </p>
                            {hasActiveFilters && (
                                <button type="button" className={styles.emptyClear} onClick={clearFilters}>
                                    Limpar filtros
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* Tabela editorial (desktop) */}
                            <div className={styles.tableWrap} role="table" aria-label="Lançamentos financeiros">
                                <div className={styles.listHead} role="row">
                                    <div className={cn(styles.headCell, styles.checkCell)} role="columnheader">
                                        <Checkbox
                                            checked={allPageSelected || (somePageSelected ? "indeterminate" : false)}
                                            onCheckedChange={(checked) => handleToggleSelectAll(!!checked)}
                                            className={styles.checkbox}
                                            aria-label="Selecionar todos os lançamentos da página"
                                        />
                                    </div>

                                    <SortHeader
                                        field="due_date"
                                        label="Vencimento"
                                        activeField={sortField}
                                        direction={sortDirection}
                                        onSort={handleSort}
                                    />
                                    <SortHeader
                                        field="title"
                                        label="Descrição & Categoria"
                                        activeField={sortField}
                                        direction={sortDirection}
                                        onSort={handleSort}
                                    />
                                    <SortHeader
                                        field="beneficiary"
                                        label="Favorecido / Fornecedor"
                                        activeField={sortField}
                                        direction={sortDirection}
                                        onSort={handleSort}
                                    />
                                    <SortHeader
                                        field="status"
                                        label="Status"
                                        activeField={sortField}
                                        direction={sortDirection}
                                        onSort={handleSort}
                                    />
                                    <SortHeader
                                        field="amount"
                                        label="Valor"
                                        activeField={sortField}
                                        direction={sortDirection}
                                        onSort={handleSort}
                                        alignRight
                                    />
                                    <div
                                        className={cn(styles.headCell, styles.alignRight)}
                                        role="columnheader"
                                    >
                                        Ações
                                    </div>
                                </div>

                                <div role="rowgroup">
                                    {paginatedPostings.map((posting, rowIndex) => {
                                        const status = getStatusSemantic(posting);
                                        const derived = derivedById.get(posting.id);
                                        const due = derived?.formattedDueDate ?? formatDueDate(posting.due_date);
                                        const amountLabel = derived?.formattedAmount ?? formatCurrency(posting.amount);
                                        const categoryDisplayName =
                                            posting.category_name ||
                                            (posting as { category?: { name?: string } }).category?.name;
                                        const isReceivable = posting.type === "receivable";
                                        const isSelected = selectedIds.has(posting.id);

                                        return (
                                            <div
                                                key={posting.id}
                                                role="row"
                                                tabIndex={0}
                                                aria-selected={isSelected}
                                                className={cn(styles.row, isSelected && styles.rowSelected)}
                                                style={{ "--row-index": Math.min(rowIndex, 10) } as CSSProperties}
                                                onClick={() => handleSelectPosting(posting)}
                                                onKeyDown={(e) => {
                                                    if (e.target !== e.currentTarget) return;
                                                    if (e.key === "Enter" || e.key === " ") {
                                                        e.preventDefault();
                                                        handleSelectPosting(posting);
                                                    }
                                                }}
                                            >
                                                <div className={cn(styles.checkCell)} role="cell">
                                                    <Checkbox
                                                        checked={isSelected}
                                                        onCheckedChange={() => handleToggleSelectOne(posting.id)}
                                                        onClick={(e) => e.stopPropagation()}
                                                        className={styles.checkbox}
                                                        aria-label={`Selecionar ${posting.title}`}
                                                    />
                                                </div>

                                                <div className={styles.dateCell} role="cell">
                                                    <span className={styles.dateValue}>{due.date}</span>
                                                    {due.weekday && (
                                                        <span className={styles.dateWeekday}>{due.weekday}</span>
                                                    )}
                                                </div>

                                                <div className={styles.descCell} role="cell">
                                                    <span
                                                        className={cn(
                                                            styles.typeIcon,
                                                            isReceivable && styles.typeIconReceivable
                                                        )}
                                                        aria-hidden="true"
                                                    >
                                                        {isReceivable ? (
                                                            <ArrowDownRight className="size-3.5" />
                                                        ) : (
                                                            <ArrowUpRight className="size-3.5" />
                                                        )}
                                                    </span>
                                                    <div className={styles.titleCell}>
                                                        <span
                                                            className={styles.titleText}
                                                            title={posting.title}
                                                        >
                                                            {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                                                        </span>
                                                        {categoryDisplayName && (
                                                            <span
                                                                className={styles.categoryTag}
                                                                title={categoryDisplayName}
                                                            >
                                                                <Tag className="size-2.5 shrink-0" aria-hidden="true" />
                                                                <span>{categoryDisplayName}</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div
                                                    className={styles.beneficiaryCell}
                                                    role="cell"
                                                    title={posting.beneficiary}
                                                >
                                                    {posting.beneficiary || "—"}
                                                </div>

                                                <div className={styles.statusCell} role="cell">
                                                    <PostingStatusBadge status={status} />
                                                </div>

                                                <div className={styles.amountCell} role="cell">
                                                    <span
                                                        className={cn(
                                                            styles.amountValue,
                                                            isReceivable
                                                                ? styles.amountIncome
                                                                : styles.amountExpense
                                                        )}
                                                    >
                                                        {isReceivable ? "+" : "-"}
                                                        {amountLabel}
                                                    </span>
                                                </div>

                                                <div
                                                    className={styles.actionsCell}
                                                    role="cell"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <PostingActionsMenu
                                                        posting={posting}
                                                        onSelect={handleSelectPosting}
                                                        onEdit={canManageFinance ? handleEditPosting : undefined}
                                                        onToggleStatus={
                                                            canManageFinance ? handleToggleSingleStatus : undefined
                                                        }
                                                        onDelete={
                                                            canManageFinance
                                                                ? (p) => setConfirmDeletePosting(p)
                                                                : undefined
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Cartões móveis */}
                            <div className={styles.cardList}>
                                {paginatedPostings.map((posting, rowIndex) => {
                                    const status = getStatusSemantic(posting);
                                    const derived = derivedById.get(posting.id);
                                    const due = derived?.formattedDueDate ?? formatDueDate(posting.due_date);
                                    const amountLabel = derived?.formattedAmount ?? formatCurrency(posting.amount);
                                    const categoryDisplayName =
                                        posting.category_name ||
                                        (posting as { category?: { name?: string } }).category?.name;
                                    const isReceivable = posting.type === "receivable";
                                    const isPaid = posting.status === "paid";
                                    const isSelected = selectedIds.has(posting.id);

                                    return (
                                        <div
                                            key={`mob-posting-${posting.id}`}
                                            tabIndex={0}
                                            className={cn(styles.card, isSelected && styles.cardSelected)}
                                            style={{ "--row-index": Math.min(rowIndex, 10) } as CSSProperties}
                                            onClick={() => handleSelectPosting(posting)}
                                            onKeyDown={(e) => {
                                                if (e.target !== e.currentTarget) return;
                                                if (e.key === "Enter" || e.key === " ") {
                                                    e.preventDefault();
                                                    handleSelectPosting(posting);
                                                }
                                            }}
                                        >
                                            <div className={styles.cardTop}>
                                                <div className={styles.cardMain}>
                                                    <div
                                                        className={styles.cardCheck}
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <Checkbox
                                                            checked={isSelected}
                                                            onCheckedChange={() => handleToggleSelectOne(posting.id)}
                                                            className={styles.checkbox}
                                                            aria-label={`Selecionar ${posting.title}`}
                                                        />
                                                    </div>
                                                    <span
                                                        className={cn(
                                                            styles.typeIcon,
                                                            isReceivable && styles.typeIconReceivable
                                                        )}
                                                        aria-hidden="true"
                                                    >
                                                        {isReceivable ? (
                                                            <ArrowDownRight className="size-3.5" />
                                                        ) : (
                                                            <ArrowUpRight className="size-3.5" />
                                                        )}
                                                    </span>
                                                    <div className={styles.cardInfo}>
                                                        <span className={styles.titleText}>
                                                            {posting.title.replace(/\s\(\d+\/\d+\)$/, "")}
                                                        </span>
                                                        <div className={styles.cardMeta}>
                                                            {categoryDisplayName && (
                                                                <span className={styles.categoryTag}>
                                                                    <Tag className="size-2.5 shrink-0" aria-hidden="true" />
                                                                    <span>{categoryDisplayName}</span>
                                                                </span>
                                                            )}
                                                            <span>{posting.beneficiary || "Sem favorecido"}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <PostingStatusBadge status={status} />
                                            </div>

                                            <div className={styles.cardBottom}>
                                                <div className={styles.cardDate}>
                                                    <strong>{due.date}</strong>
                                                    {due.weekday && <span>· {due.weekday}</span>}
                                                </div>

                                                <div
                                                    className={styles.cardActions}
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <span
                                                        className={cn(
                                                            styles.cardAmount,
                                                            isReceivable
                                                                ? styles.amountIncome
                                                                : styles.amountExpense
                                                        )}
                                                    >
                                                        {isReceivable ? "+" : "-"}
                                                        {amountLabel}
                                                    </span>

                                                    {canManageFinance && (
                                                        <button
                                                            type="button"
                                                            className={cn(
                                                                styles.cardQuickButton,
                                                                isPaid && styles.cardQuickButtonPaid
                                                            )}
                                                            onClick={() => void handleToggleSingleStatus(posting)}
                                                            title={isPaid ? "Marcar Pendente" : "Marcar Pago"}
                                                            aria-label={isPaid ? "Marcar Pendente" : "Marcar Pago"}
                                                        >
                                                            {isPaid ? (
                                                                <RotateCcw className="size-3.5" aria-hidden="true" />
                                                            ) : (
                                                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                                            )}
                                                        </button>
                                                    )}

                                                    <PostingActionsMenu
                                                        posting={posting}
                                                        onSelect={handleSelectPosting}
                                                        onEdit={canManageFinance ? handleEditPosting : undefined}
                                                        onToggleStatus={
                                                            canManageFinance ? handleToggleSingleStatus : undefined
                                                        }
                                                        onDelete={
                                                            canManageFinance
                                                                ? (p) => setConfirmDeletePosting(p)
                                                                : undefined
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Paginação */}
                            <div className={styles.pagination}>
                                <span className={styles.pageInfo}>
                                    Mostrando {startIndex + 1}–
                                    {Math.min(startIndex + pageSize, sortedPostings.length)} de{" "}
                                    {sortedPostings.length} lançamentos
                                </span>

                                <div className={styles.pageControls}>
                                    <label className={styles.pageSizeLabel}>
                                        <span>Itens por página</span>
                                        <select
                                            className={styles.pageSizeSelect}
                                            value={pageSize}
                                            onChange={(e) => {
                                                setPageSize(Number(e.target.value));
                                                setCurrentPage(1);
                                            }}
                                            aria-label="Itens por página"
                                        >
                                            {PAGE_SIZE_OPTIONS.map((size) => (
                                                <option key={size} value={size}>
                                                    {size}
                                                </option>
                                            ))}
                                        </select>
                                    </label>

                                    <div className={styles.pageNav}>
                                        <button
                                            type="button"
                                            className={styles.pageButton}
                                            onClick={() =>
                                                setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))
                                            }
                                            disabled={pageForDisplay <= 1}
                                            aria-label="Página anterior"
                                            title="Página anterior"
                                        >
                                            <ChevronLeft className="size-3.5" aria-hidden="true" />
                                        </button>
                                        <span className={styles.pageIndicator} aria-live="polite">
                                            {pageForDisplay} / {totalPages}
                                        </span>
                                        <button
                                            type="button"
                                            className={styles.pageButton}
                                            onClick={() =>
                                                setCurrentPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))
                                            }
                                            disabled={pageForDisplay >= totalPages}
                                            aria-label="Próxima página"
                                            title="Próxima página"
                                        >
                                            <ChevronRight className="size-3.5" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </section>
            </div>

            {/* ── Bulk actions ── */}
            <BulkActionBar
                selectedCount={selectedIds.size}
                onPay={handleBulkPay}
                onRevert={handleBulkRevert}
                onDelete={() => setConfirmBulkDelete(true)}
                onClear={() => setSelectedIds(new Set())}
                showPay={canManageFinance && canPay}
                showRevert={canManageFinance && canRevert}
            />

            {/* ── MODALS ── */}
            {isDetailOpen && selectedPosting && (
                <PostingDetailModal
                    posting={selectedPosting}
                    open={isDetailOpen}
                    onOpenChange={handleCloseDetail}
                />
            )}

            {canManageFinance && (isCreateOpen || isCreateOpenFromUrl || isEditOpen) && (
                <CreatePostingSheet
                    open
                    onOpenChange={(open) => {
                        if (open) return;
                        if (isEditOpen) {
                            setIsEditOpen(false);
                            setEditPosting(null);
                        } else {
                            handleCloseCreate(false);
                        }
                    }}
                    editPosting={isEditOpen ? editPosting : null}
                />
            )}

            {canManageCategories && isCategoryModalOpen && (
                <CategoryManagementModal
                    isOpen
                    onOpenChange={(open) => {
                        if (!open) setIsCategoryModalOpen(false);
                    }}
                    initialMode={categoryModalMode}
                />
            )}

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
        </div>
    );
}

export default function FinancePostingsPage() {
    return (
        <Suspense
            fallback={
                <div className={styles.page} data-aurora-full-bleed="true">
                    <div className={styles.fallback}>Carregando lançamentos...</div>
                </div>
            }
        >
            <FinancePostingsContent />
        </Suspense>
    );
}
