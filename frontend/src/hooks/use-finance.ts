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
} from "@/types/finance";

// --- Keys ---
export const postingKeys = {
    all: ["postings"] as const,
    lists: () => [...postingKeys.all, "list"] as const,
    list: (filters: PostingFilters) => [...postingKeys.lists(), { filters }] as const,
    details: () => [...postingKeys.all, "detail"] as const,
    detail: (id: number) => [...postingKeys.details(), id] as const,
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
export const normalizePosting = (p: any): FinancialPosting => {
    if (!p) return p;
    return {
        ...p,
        amount: typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0),
        fines: p.fines != null ? (typeof p.fines === "number" ? p.fines : (parseFloat(String(p.fines)) || 0)) : 0,
        interest: p.interest != null ? (typeof p.interest === "number" ? p.interest : (parseFloat(String(p.interest)) || 0)) : 0,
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

const createPosting = async (posting: PostingCreate) => {
    const { data } = await api.post<FinancialPosting>("/finance/postings", posting);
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
