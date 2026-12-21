import {
    useQuery,
    useMutation,
    useQueryClient,
} from "@tanstack/react-query";
import api from "@/services/api";
import {
    FinancialPosting,
    PostingCreate,
    PostingUpdate,
    PostingFilters,
    FinancialCategory,
    CategoryCreate,
    CategoryUpdate,
    DRESubcategoryDefinition,
    PostingComment,
} from "@/types/finance";

/**
 * Campos planos de recorrência usados historicamente pelo formulário.
 * Ficam fora do `PostingCreate` porque o backend (Python e, de forma estrita,
 * o Rust com `deny_unknown_fields`) só entende `recurrence: { count, period }`.
 */
export interface PostingCreateFormInput extends Omit<PostingCreate, "recurrence"> {
    is_recurrent?: boolean;
    recurrence_period?: string | null;
    recurrence_count?: number | string | null;
    recurrence?: PostingCreate["recurrence"];
}

const RECURRENCE_MIN_COUNT = 1;
const RECURRENCE_MAX_COUNT = 60;

/**
 * FIN-124/125 — normaliza o payload para o contrato real da API.
 *
 * Antes o formulário enviava `is_recurrent` / `recurrence_period` /
 * `recurrence_count` planos: o Python os ignorava (criava 1 lançamento em vez
 * de N) e o Rust respondia 422 por causa de campos desconhecidos. Aqui a
 * recorrência é sempre serializada como objeto aninhado e os campos legados são
 * descartados.
 */
export function buildPostingCreatePayload(input: PostingCreateFormInput): PostingCreate {
    const {
        is_recurrent,
        recurrence_period,
        recurrence_count,
        recurrence,
        ...base
    } = input;

    const payload: PostingCreate = { ...base };

    const nestedCount = Number(recurrence?.count);
    const flatCount = Number(recurrence_count);
    const rawCount = Number.isFinite(nestedCount) && nestedCount > 0 ? nestedCount : flatCount;
    const wantsRecurrence = recurrence != null || is_recurrent === true;

    if (wantsRecurrence && Number.isFinite(rawCount) && rawCount > 1) {
        const count = Math.min(
            RECURRENCE_MAX_COUNT,
            Math.max(RECURRENCE_MIN_COUNT, Math.trunc(rawCount)),
        );
        payload.recurrence = {
            count,
            period: recurrence?.period || recurrence_period || "monthly",
        };
    }

    return payload;
}

// --- Keys ---
export const postingKeys = {
    all: ["postings"] as const,
    lists: () => [...postingKeys.all, "list"] as const,
    list: (filters: PostingFilters) => [...postingKeys.lists(), { filters }] as const,
    details: () => [...postingKeys.all, "detail"] as const,
    detail: (id: number) => [...postingKeys.details(), id] as const,
    comments: (id: number) => [...postingKeys.detail(id), "comments"] as const,
    audit: (id: number) => [...postingKeys.detail(id), "audit"] as const,
};

export const categoryKeys = {
    all: ["categories"] as const,
    lists: () => [...categoryKeys.all, "list"] as const,
};

export const dreSubcategoryKeys = {
    all: ["dre-subcategories"] as const,
    lists: () => [...dreSubcategoryKeys.all, "list"] as const,
};

// --- Normalization helper ---
export const normalizePosting = (p: FinancialPosting): FinancialPosting => {
    if (!p) return p;
    const raw = p as unknown as Record<string, unknown>;
    return {
        ...p,
        amount: typeof raw.amount === "number" ? raw.amount : (parseFloat(String(raw.amount)) || 0),
        fines: raw.fines != null ? (typeof raw.fines === "number" ? (raw.fines as number) : (parseFloat(String(raw.fines)) || 0)) : 0,
        interest: raw.interest != null ? (typeof raw.interest === "number" ? (raw.interest as number) : (parseFloat(String(raw.interest)) || 0)) : 0,
    };
};

// --- API Functions ---
const fetchPostings = async (filters: PostingFilters) => {
    const params = new URLSearchParams();
    if (filters.status) params.append("status", filters.status);
    if (filters.type) params.append("type", filters.type);
    if (filters.start_date) params.append("start_date", filters.start_date);
    if (filters.end_date) params.append("end_date", filters.end_date);
    if (filters.date_basis) params.append("date_basis", filters.date_basis);
    if (filters.offset) params.append("offset", filters.offset.toString());
    if (filters.limit) params.append("limit", filters.limit.toString());

    const { data } = await api.get<FinancialPosting[]>("/finance/postings", { params });
    return (data || []).map(normalizePosting);
};

const fetchPosting = async (id: number) => {
    const { data } = await api.get<FinancialPosting>(`/finance/postings/${id}`);
    return data ? normalizePosting(data) : data;
};

const createPosting = async (posting: PostingCreateFormInput) => {
    const { data } = await api.post<FinancialPosting>(
        "/finance/postings",
        buildPostingCreatePayload(posting)
    );
    return data ? normalizePosting(data) : data;
};

const updatePosting = async ({ id, data }: { id: number; data: PostingUpdate }) => {
    const { data: updated } = await api.put<FinancialPosting>(
        `/finance/postings/${id}`,
        data
    );
    return updated ? normalizePosting(updated) : updated;
};

const deletePosting = async (id: number) => {
    await api.delete(`/finance/postings/${id}`);
};

// --- Category API Functions ---
const fetchCategories = async () => {
    const { data } = await api.get<FinancialCategory[]>("/finance/categories");
    return data;
};

const fetchDRESubcategories = async () => {
    const { data } = await api.get<DRESubcategoryDefinition[]>("/finance/dre/subcategories");
    return data;
};

const createCategory = async (category: CategoryCreate) => {
    const { data } = await api.post<FinancialCategory>("/finance/categories", category);
    return data;
};

const updateCategory = async ({ id, data }: { id: number; data: CategoryUpdate }) => {
    const response = await api.put<FinancialCategory>(`/finance/categories/${id}`, data);
    return response.data;
};

const deleteCategory = async (id: number) => {
    await api.delete(`/finance/categories/${id}`);
};

// --- Hooks ---
export function useCategories() {
    return useQuery({
        queryKey: categoryKeys.lists(),
        queryFn: fetchCategories,
    });
}

export function useDRESubcategories() {
    return useQuery({
        queryKey: dreSubcategoryKeys.lists(),
        queryFn: fetchDRESubcategories,
    });
}

export function useCreateCategory() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: createCategory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: categoryKeys.lists() });
        },
    });
}

export function useUpdateCategory() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: updateCategory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: categoryKeys.lists() });
        },
    });
}

export function useDeleteCategory() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: deleteCategory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: categoryKeys.lists() });
        },
    });
}

export function usePostings(filters: PostingFilters = {}) {
    return useQuery({
        queryKey: postingKeys.list(filters),
        queryFn: () => fetchPostings(filters),
    });
}

export function usePosting(id: number, enabled = true) {
    return useQuery({
        queryKey: postingKeys.detail(id),
        queryFn: () => fetchPosting(id),
        enabled,
    });
}

export function useCreatePosting() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: createPosting,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: postingKeys.lists() });
        },
    });
}

export function useUpdatePosting() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: updatePosting,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: postingKeys.lists() });
            queryClient.invalidateQueries({ queryKey: postingKeys.detail(data.id) });
        },
    });
}

export function useDeletePosting() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: deletePosting,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: postingKeys.lists() });
        },
    });
}

// --- Posting Comments & Audit API ---
const fetchPostingComments = async (postingId: number): Promise<PostingComment[]> => {
    const { data } = await api.get<PostingComment[]>(`/finance/postings/${postingId}/comments`);
    return data || [];
};

const createPostingComment = async ({ postingId, content }: { postingId: number; content: string }): Promise<PostingComment> => {
    const { data } = await api.post<PostingComment>(`/finance/postings/${postingId}/comments`, { content });
    return data;
};

const deletePostingComment = async ({ postingId, commentId }: { postingId: number; commentId: number }): Promise<void> => {
    await api.delete(`/finance/postings/${postingId}/comments/${commentId}`);
};

export function usePostingComments(postingId?: number | null, enabled = true) {
    return useQuery({
        queryKey: postingId ? postingKeys.comments(postingId) : ["postings", "none", "comments"],
        queryFn: () => (postingId ? fetchPostingComments(postingId) : Promise.resolve([])),
        enabled: Boolean(postingId && enabled),
    });
}

export function useCreatePostingComment() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: createPostingComment,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: postingKeys.comments(data.posting_id) });
            queryClient.invalidateQueries({ queryKey: postingKeys.audit(data.posting_id) });
        },
    });
}

export function useDeletePostingComment() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: deletePostingComment,
        onSuccess: (_, variables) => {
            queryClient.invalidateQueries({ queryKey: postingKeys.comments(variables.postingId) });
        },
    });
}

