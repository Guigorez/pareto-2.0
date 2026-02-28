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
    PostingFilters
} from "@/types/finance";

// --- Keys ---
export const postingKeys = {
    all: ["postings"] as const,
    lists: () => [...postingKeys.all, "list"] as const,
    list: (filters: PostingFilters) => [...postingKeys.lists(), { filters }] as const,
    details: () => [...postingKeys.all, "detail"] as const,
    detail: (id: number) => [...postingKeys.details(), id] as const,
};

// --- API Functions ---
const fetchPostings = async (filters: PostingFilters) => {
    const params = new URLSearchParams();
    if (filters.status) params.append("status", filters.status);
    if (filters.type) params.append("type", filters.type);
    if (filters.start_date) params.append("start_date", filters.start_date);
    if (filters.end_date) params.append("end_date", filters.end_date);
    if (filters.offset) params.append("offset", filters.offset.toString());
    if (filters.limit) params.append("limit", filters.limit.toString());

    const { data } = await api.get<FinancialPosting[]>("/finance/postings", { params });
    return data;
};

const fetchPosting = async (id: number) => {
    const { data } = await api.get<FinancialPosting>(`/finance/postings/${id}`);
    return data;
};

const createPosting = async (posting: PostingCreate) => {
    const { data } = await api.post<FinancialPosting>("/finance/postings", posting);
    return data;
};

const updatePosting = async ({ id, data }: { id: number; data: PostingUpdate }) => {
    const { data: updated } = await api.put<FinancialPosting>(
        `/finance/postings/${id}`,
        data
    );
    return updated;
};

const deletePosting = async (id: number) => {
    await api.delete(`/finance/postings/${id}`);
};

// --- Hooks ---
export function usePostings(filters: PostingFilters = {}) {
    return useQuery({
        staleTime: 2 * 60 * 1000,
        queryKey: postingKeys.list(filters),
        queryFn: () => fetchPostings(filters),
    });
}

export function usePosting(id: number, enabled = true) {
    return useQuery({
        staleTime: 5 * 60 * 1000,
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
