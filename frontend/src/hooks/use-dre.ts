import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";
import { DREComparativeResponse, DREResponse } from "@/types/finance";

// ─── Query Key Factories ──────────────────────────────────────────────────────

export const dreKeys = {
    all: ["dre"] as const,
    single: (year?: number, month?: number, startDate?: string, endDate?: string, taxesMode?: string) =>
        [...dreKeys.all, "single", year, month, startDate, endDate, taxesMode] as const,
    comparative: (year: number, monthStart: number, monthEnd: number, taxesMode: string) =>
        [...dreKeys.all, "comparative", year, monthStart, monthEnd, taxesMode] as const,
};

// ─── API Functions ────────────────────────────────────────────────────────────

async function fetchDRE(
    year?: number,
    month?: number,
    startDate?: string,
    endDate?: string,
    taxesMode: string = "auto"
): Promise<DREResponse> {
    const res = await api.get<DREResponse>("/finance/dre", {
        params: { year, month, start_date: startDate, end_date: endDate, taxes_mode: taxesMode },
    });
    return res.data;
}

async function fetchDREComparative(
    year: number,
    monthStart: number,
    monthEnd: number,
    taxesMode: string
): Promise<DREComparativeResponse> {
    const res = await api.get<DREComparativeResponse>("/finance/dre/comparative", {
        params: { year, month_start: monthStart, month_end: monthEnd, taxes_mode: taxesMode },
    });
    return res.data;
}

// ─── Query Hooks ──────────────────────────────────────────────────────────────

/**
 * DRE (Income Statement). Supports both year/month and custom date ranges.
 * taxesMode: "auto" (default) | "estimated" | "actual"
 */
export function useDRE(
    { year, month, startDate, endDate }: { year?: number; month?: number; startDate?: string; endDate?: string },
    enabled = true,
    taxesMode = "auto"
) {
    return useQuery({
        queryKey: dreKeys.single(year, month, startDate, endDate, taxesMode),
        queryFn: () => fetchDRE(year, month, startDate, endDate, taxesMode),
        enabled: enabled && (!!(year && month) || !!(startDate && endDate)),
        staleTime: 1000 * 60 * 5, // 5 minutes
    });
}

/**
 * Multi-month comparative DRE. Fetches income statement for a range of months in a given year.
 * taxesMode: "auto" (default) | "estimated" | "actual"
 */
export function useDREComparative(
    year: number,
    monthStart: number,
    monthEnd: number,
    enabled = true,
    taxesMode = "auto"
) {
    return useQuery({
        queryKey: dreKeys.comparative(year, monthStart, monthEnd, taxesMode),
        queryFn: () => fetchDREComparative(year, monthStart, monthEnd, taxesMode),
        enabled: enabled && !!year && monthStart <= monthEnd,
        staleTime: 1000 * 60 * 5,
    });
}
