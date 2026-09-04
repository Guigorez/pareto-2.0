import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import {
    DREClosingStatus,
    DREPeriodClosing,
    DREResponse,
    DREYearSummaryItem,
} from "@/types/finance";

// --- Query Keys ---
export const dreClosingKeys = {
    all: ["dre-closing"] as const,
    periods: (year: number) => [...dreClosingKeys.all, "periods", year] as const,
    period: (year: number, month: number) => [...dreClosingKeys.all, "period", year, month] as const,
    statement: (year: number, month: number, mode: string, exclude: boolean) =>
        [...dreClosingKeys.all, "statement", year, month, mode, exclude] as const,
};

// --- API Functions ---
const fetchDREPeriods = async (year: number): Promise<DREYearSummaryItem[]> => {
    const { data } = await api.get<DREYearSummaryItem[]>("/finance/dre/periods", {
        params: { year },
    });
    return data;
};

const fetchDREPeriodClosing = async (year: number, month: number): Promise<DREPeriodClosing> => {
    const { data } = await api.get<DREPeriodClosing>(`/finance/dre/periods/${year}/${month}`);
    return data;
};

const fetchDREStatement = async (
    year: number,
    month: number,
    taxesMode = "auto",
    excludeAirFryer = false
): Promise<DREResponse> => {
    const { data } = await api.get<DREResponse>("/finance/dre", {
        params: {
            year,
            month,
            taxes_mode: taxesMode,
            exclude_air_fryer: excludeAirFryer,
        },
    });
    return data;
};

// --- Custom Hooks ---

export function useDREPeriods(year: number) {
    return useQuery({
        queryKey: dreClosingKeys.periods(year),
        queryFn: () => fetchDREPeriods(year),
        staleTime: 60 * 1000,
    });
}

export function useDREPeriodClosing(year: number, month: number) {
    return useQuery({
        queryKey: dreClosingKeys.period(year, month),
        queryFn: () => fetchDREPeriodClosing(year, month),
        staleTime: 30 * 1000,
        enabled: Boolean(year && month >= 1 && month <= 12),
    });
}

export function useDREStatement(
    year: number,
    month: number,
    taxesMode = "auto",
    excludeAirFryer = false
) {
    return useQuery({
        queryKey: dreClosingKeys.statement(year, month, taxesMode, excludeAirFryer),
        queryFn: () => fetchDREStatement(year, month, taxesMode, excludeAirFryer),
        staleTime: 60 * 1000,
        enabled: Boolean(year && month >= 1 && month <= 12),
    });
}

export function useSubmitDREForReview() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({
            year,
            month,
            notes,
            excludeAirFryer = false,
        }: {
            year: number;
            month: number;
            notes?: string;
            excludeAirFryer?: boolean;
        }) => {
            const { data } = await api.post<DREPeriodClosing>(
                `/finance/dre/periods/${year}/${month}/submit-review`,
                { notes },
                { params: { exclude_air_fryer: excludeAirFryer } }
            );
            return data;
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: dreClosingKeys.periods(variables.year) });
            queryClient.invalidateQueries({
                queryKey: dreClosingKeys.period(variables.year, variables.month),
            });
        },
    });
}

export function useDecideDREReview() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({
            year,
            month,
            decision,
            notes,
        }: {
            year: number;
            month: number;
            decision: "approve" | "changes_requested" | "reopen";
            notes?: string;
        }) => {
            const { data } = await api.post<DREPeriodClosing>(
                `/finance/dre/periods/${year}/${month}/decide`,
                { decision, notes }
            );
            return data;
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: dreClosingKeys.periods(variables.year) });
            queryClient.invalidateQueries({
                queryKey: dreClosingKeys.period(variables.year, variables.month),
            });
        },
    });
}

export function usePresentDRE() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({
            year,
            month,
            notes,
        }: {
            year: number;
            month: number;
            notes?: string;
        }) => {
            const { data } = await api.post<DREPeriodClosing>(
                `/finance/dre/periods/${year}/${month}/present`,
                { notes }
            );
            return data;
        },
        onSuccess: (_data, variables) => {
            queryClient.invalidateQueries({ queryKey: dreClosingKeys.periods(variables.year) });
            queryClient.invalidateQueries({
                queryKey: dreClosingKeys.period(variables.year, variables.month),
            });
        },
    });
}
