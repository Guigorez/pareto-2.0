import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";
import { DREComparativeResponse, DREResponse } from "@/types/finance";

// ─── Query Key Factories ──────────────────────────────────────────────────────

export const dreKeys = {
    all: ["dre"] as const,
    single: (year: number, month: number, taxesMode: string) =>
        [...dreKeys.all, "single", year, month, taxesMode] as const,
    comparative: (year: number, monthStart: number, monthEnd: number, taxesMode: string) =>
        [...dreKeys.all, "comparative", year, monthStart, monthEnd, taxesMode] as const,
};

// ─── API Functions ────────────────────────────────────────────────────────────

async function fetchDRE(year: number, month: number, taxesMode: string): Promise<DREResponse> {
    const res = await api.get<DREResponse>("/finance/dre", {
        params: { year, month, taxes_mode: taxesMode },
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
 * Single-month DRE. Fetches income statement for a given year/month.
 * taxesMode: "auto" (default) | "estimated" | "actual"
 */
export function useDRE(year: number, month: number, enabled = true, taxesMode = "auto") {
    return useQuery({
        queryKey: dreKeys.single(year, month, taxesMode),
        queryFn: () => fetchDRE(year, month, taxesMode),
        enabled: enabled && !!year && !!month,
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
