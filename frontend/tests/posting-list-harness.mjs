/**
 * PostingList Pure Logic & Mutation Harness
 * 
 * Implementação isolada e espelhada da lógica de PostingList.tsx, PostingRow.tsx e BulkActionBar.tsx.
 * Permite exercitar ordenação, paginação, filtros, formatação e despacho de ações em lote
 * sem dependência de jsdom, react-dom ou chamadas externas de rede/banco.
 */

import { isBefore, isToday, addDays, format } from "date-fns";
import { ptBR } from "date-fns/locale";

// -------------------------------------------------------------
// 1. LÓGICA DE STATUS SEMÂNTICO (PostingList.tsx:93-138)
// -------------------------------------------------------------
export function getStatusSemantic(posting, referenceDate = new Date(2026, 9, 24, 12, 0, 0)) {
    const dueDate = new Date(posting.due_date + "T00:00:00");
    const today = new Date(referenceDate);
    today.setHours(0, 0, 0, 0);

    if (posting.status === "paid") {
        return {
            label: "Pago",
            color: "text-emerald-700 dark:text-emerald-300",
            indicator: "bg-emerald-500",
            bg: "bg-emerald-500/10 border-emerald-500/20",
        };
    }

    const isOverdue = isBefore(dueDate, today);
    if (isOverdue) {
        return {
            label: "Vencido",
            color: "text-rose-700 dark:text-rose-300",
            indicator: "bg-rose-500 animate-pulse",
            bg: "bg-rose-500/10 border-rose-500/20",
        };
    }

    if (isToday(dueDate)) {
        return {
            label: "Pagar hoje",
            color: "text-amber-700 dark:text-amber-300",
            indicator: "bg-amber-500",
            bg: "bg-amber-500/10 border-amber-500/20",
        };
    }

    const twoDaysFromNow = addDays(today, 2);
    if (isBefore(dueDate, twoDaysFromNow) || dueDate.getTime() === twoDaysFromNow.getTime()) {
        return {
            label: "Próximo",
            color: "text-blue-700 dark:text-blue-300",
            indicator: "bg-blue-500",
            bg: "bg-blue-500/10 border-blue-500/20",
        };
    }

    return {
        label: "Pendente",
        color: "text-muted-foreground",
        indicator: "bg-muted-foreground/40",
        bg: "bg-muted/40 border-border",
    };
}

// -------------------------------------------------------------
// 2. FORMATAÇÃO VISUAL (PostingRow.tsx:58-78, 149, 178-185)
// -------------------------------------------------------------
export function formatRowCurrency(amount, isReceivable = false) {
    const formatted = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
    }).format(amount);

    const prefix = isReceivable ? "+" : "-";
    return `${prefix}${formatted}`;
}

export function formatRowDate(dueDateString) {
    let formattedDate = "—";
    let formattedDayOfWeek = "";

    if (dueDateString) {
        try {
            const parsed = new Date(dueDateString + "T00:00:00");
            if (!isNaN(parsed.getTime())) {
                formattedDate = format(parsed, "dd/MM/yyyy");
                formattedDayOfWeek = format(parsed, "EEEE", { locale: ptBR });
            }
        } catch {
            formattedDate = dueDateString;
        }
    }

    return { formattedDate, formattedDayOfWeek };
}

export function formatRowTitle(title) {
    if (!title) return "";
    return title.replace(/\s\(\d+\/\d+\)$/, "");
}

// -------------------------------------------------------------
// 3. FILTRAGEM (PostingList.tsx:141-168)
// -------------------------------------------------------------
export function filterPostings(postings, {
    activeTab = "all",
    searchTerm = "",
    statusFilter = "all",
    referenceDate = new Date(2026, 9, 24, 12, 0, 0),
} = {}) {
    return postings.filter(p => {
        // Filtro de aba de tipo
        if (activeTab === "payable" && p.type !== "payable") return false;
        if (activeTab === "receivable" && p.type !== "receivable") return false;

        // Filtro de busca textual
        if (searchTerm.trim()) {
            const term = searchTerm.toLowerCase();
            const matchesTitle = (p.title || "").toLowerCase().includes(term);
            const matchesBeneficiary = (p.beneficiary || "").toLowerCase().includes(term);
            const matchesCategory = (p.category_name || "").toLowerCase().includes(term);
            if (!matchesTitle && !matchesBeneficiary && !matchesCategory) return false;
        }

        // Filtro de status
        if (statusFilter === "paid" && p.status !== "paid") return false;
        if (statusFilter === "pending" && p.status === "paid") return false;
        if (statusFilter === "overdue") {
            if (p.status === "paid" || !p.due_date) return false;
            const dueDate = new Date(p.due_date + "T00:00:00");
            const today = new Date(referenceDate);
            today.setHours(0, 0, 0, 0);
            if (!isBefore(dueDate, today)) return false;
        }

        return true;
    });
}

// -------------------------------------------------------------
// 4. ORDENAÇÃO (PostingList.tsx:170-192)
// -------------------------------------------------------------
export function sortPostings(postings, {
    sortField = "due_date",
    sortDirection = "asc",
} = {}) {
    return [...postings].sort((a, b) => {
        if (sortField === "due_date") {
            const dateA = new Date(a.due_date || a.created_at).getTime();
            const dateB = new Date(b.due_date || b.created_at).getTime();
            return sortDirection === "asc" ? dateA - dateB : dateB - dateA;
        }
        if (sortField === "amount") {
            return sortDirection === "asc" ? a.amount - b.amount : b.amount - a.amount;
        }
        if (sortField === "title") {
            return sortDirection === "asc"
                ? (a.title || "").localeCompare(b.title || "")
                : (b.title || "").localeCompare(a.title || "");
        }
        if (sortField === "beneficiary") {
            return sortDirection === "asc"
                ? (a.beneficiary || "").localeCompare(b.beneficiary || "")
                : (b.beneficiary || "").localeCompare(a.beneficiary || "");
        }
        if (sortField === "status") {
            return sortDirection === "asc"
                ? (a.status || "").localeCompare(b.status || "")
                : (b.status || "").localeCompare(a.status || "");
        }
        return 0;
    });
}

// -------------------------------------------------------------
// 5. PAGINAÇÃO (PostingList.tsx:194-198)
// -------------------------------------------------------------
export function paginatePostings(sortedPostings, {
    currentPage = 1,
    pageSize = 10,
} = {}) {
    const totalPages = Math.ceil(sortedPostings.length / pageSize) || 1;
    const pageForDisplay = Math.min(currentPage, totalPages);
    const startIndex = (pageForDisplay - 1) * pageSize;
    const paginatedPostings = sortedPostings.slice(startIndex, startIndex + pageSize);

    return {
        totalPages,
        pageForDisplay,
        startIndex,
        pageSize,
        paginatedPostings,
    };
}

// -------------------------------------------------------------
// 6. ESTADO DE SELEÇÃO E BARRA EM LOTE (PostingList.tsx:216-243)
// -------------------------------------------------------------
export function computeSelectionStates(paginatedPostings, selectedIds) {
    const allPageSelected = paginatedPostings.length > 0 && paginatedPostings.every(p => selectedIds.has(p.id));
    const somePageSelected = paginatedPostings.some(p => selectedIds.has(p.id)) && !allPageSelected;

    return {
        allPageSelected,
        somePageSelected,
        indeterminate: somePageSelected,
    };
}

export function computeBulkActionVisibility(postings, selectedIds, canManageFinance = true) {
    const selectedPostings = postings.filter(p => selectedIds.has(p.id));
    const canPay = selectedPostings.some(p => p.status !== "paid");
    const canRevert = selectedPostings.some(p => p.status === "paid");

    return {
        selectedCount: selectedIds.size,
        canPay,
        canRevert,
        showPay: canManageFinance && canPay,
        showRevert: canManageFinance && canRevert,
    };
}

// -------------------------------------------------------------
// 7. SPIES / MOCKS DE MUTAÇÃO (useUpdatePosting, useDeletePosting)
// -------------------------------------------------------------
export function createPostingMutationSpies() {
    const updateCalls = [];
    const deleteCalls = [];

    const updatePosting = async ({ id, data }) => {
        updateCalls.push({ id, data, timestamp: new Date().toISOString() });
        return { success: true, id, data };
    };

    const deletePosting = async (id) => {
        deleteCalls.push({ id, timestamp: new Date().toISOString() });
        return { success: true, id };
    };

    return {
        updatePosting,
        deletePosting,
        getUpdateCalls: () => [...updateCalls],
        getDeleteCalls: () => [...deleteCalls],
        clear: () => {
            updateCalls.length = 0;
            deleteCalls.length = 0;
        },
    };
}

// Despacho de ações em lote espelhando PostingList.tsx:209-233
export async function executeBulkPay({
    selectedIds,
    canManageFinance = true,
    updatePosting,
    todayDate = "2026-10-24",
}) {
    if (!canManageFinance) return { executed: false, count: 0 };
    const ids = Array.from(selectedIds);
    await Promise.all(
        ids.map(id =>
            updatePosting({
                id,
                data: { status: "paid", payment_date: todayDate },
            })
        )
    );
    return { executed: true, count: ids.length };
}

export async function executeBulkRevert({
    selectedIds,
    canManageFinance = true,
    updatePosting,
}) {
    if (!canManageFinance) return { executed: false, count: 0 };
    const ids = Array.from(selectedIds);
    await Promise.all(
        ids.map(id =>
            updatePosting({
                id,
                data: { status: "pending", payment_date: null },
            })
        )
    );
    return { executed: true, count: ids.length };
}

export async function executeBulkDelete({
    selectedIds,
    canManageFinance = true,
    deletePosting,
}) {
    if (!canManageFinance) return { executed: false, count: 0 };
    const ids = Array.from(selectedIds);
    await Promise.all(ids.map(id => deletePosting(id)));
    return { executed: true, count: ids.length };
}

export async function executeToggleSingleStatus({
    posting,
    canManageFinance = true,
    updatePosting,
    todayDate = "2026-10-24",
}) {
    if (!canManageFinance) return { executed: false };
    const isPaid = posting.status === "paid";
    await updatePosting({
        id: posting.id,
        data: {
            status: isPaid ? "pending" : "paid",
            payment_date: isPaid ? null : todayDate,
        },
    });
    return { executed: true, targetStatus: isPaid ? "pending" : "paid" };
}
