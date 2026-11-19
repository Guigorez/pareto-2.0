"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import api from "@/services/api";
import { useUserContext } from "@/context/UserContext";
import {
    SPEC_ANIMOSHOP_PORTFOLIO,
    hasSubstantiveLocalPatrimonio,
    loadPatrimonioStorage,
    mirrorPatrimonioToStorage,
    sanitizeMetricOverrides,
    saveAnimoshopPortfolio as persistLocalPortfolio,
    saveBankAccounts as persistLocalAccounts,
    saveMetricOverrides as persistLocalOverrides,
    savePatrimonioHistory as persistLocalHistory,
    savePatrimonioScope as persistLocalScope,
    upgradeBankAccountsLogos,
    type AnimoshopPortfolio,
    type PatrimonioHistoryEntry,
    type PatrimonioScope,
    type StoredPatrimonioState,
} from "@/lib/finance/patrimonio";
import { INITIAL_BANK_ACCOUNTS, type BankAccount, type MetricOverrides } from "@/types/finance";

export interface PatrimonioStateResponse {
    initialized: boolean;
    scope: PatrimonioScope;
    metric_overrides: MetricOverrides;
    animoshop_portfolio: Partial<AnimoshopPortfolio> | null;
    bank_accounts: BankAccount[] | null;
    history: PatrimonioHistoryEntry[];
    updated_at?: string | null;
    updated_by_name?: string | null;
}

export interface PatrimonioStateUpdatePayload {
    scope?: PatrimonioScope;
    metric_overrides?: MetricOverrides;
    animoshop_portfolio?: AnimoshopPortfolio;
    bank_accounts?: BankAccount[];
    history?: PatrimonioHistoryEntry[];
}

export const patrimonioKeys = {
    all: ["finance", "patrimonio"] as const,
    byCompany: (companySlug?: string | null) =>
        [...patrimonioKeys.all, companySlug || "default"] as const,
};

const DEFAULT_LOCAL_STATE: StoredPatrimonioState = {
    scope: "propria",
    animoshopPortfolio: { ...SPEC_ANIMOSHOP_PORTFOLIO },
    history: [],
    metricOverrides: {},
    accounts: INITIAL_BANK_ACCOUNTS,
};

function getApiErrorMessage(err: unknown, fallback: string): string {
    const e = err as { response?: { data?: { detail?: string } }; message?: string } | null;
    return e?.response?.data?.detail || e?.message || fallback;
}

export function usePatrimonioState() {
    const { activeCompanySlug } = useUserContext();
    const queryClient = useQueryClient();
    const queryKey = patrimonioKeys.byCompany(activeCompanySlug);
    const migratedCompaniesRef = useRef<Set<string>>(new Set());
    const [localFallback, setLocalFallback] = useState<StoredPatrimonioState>(DEFAULT_LOCAL_STATE);

    useEffect(() => {
        const timerId = window.setTimeout(() => {
            setLocalFallback(loadPatrimonioStorage());
        }, 0);
        return () => window.clearTimeout(timerId);
    }, [activeCompanySlug]);

    const { data: serverData, isLoading, isFetching } = useQuery({
        queryKey,
        queryFn: async () => {
            const { data } = await api.get<PatrimonioStateResponse>("/finance/patrimonio");
            return data;
        },
        staleTime: 30_000,
    });

    const saveMutation = useMutation({
        mutationFn: async (payload: PatrimonioStateUpdatePayload) => {
            const { data } = await api.put<PatrimonioStateResponse>("/finance/patrimonio", payload);
            return data;
        },
        onSuccess: (updated) => {
            queryClient.setQueryData(queryKey, updated);
            const mirrored: StoredPatrimonioState = {
                scope: updated.scope,
                metricOverrides: sanitizeMetricOverrides(updated.metric_overrides),
                animoshopPortfolio: {
                    ...SPEC_ANIMOSHOP_PORTFOLIO,
                    ...(updated.animoshop_portfolio || {}),
                },
                accounts: upgradeBankAccountsLogos(updated.bank_accounts ?? INITIAL_BANK_ACCOUNTS),
                history: Array.isArray(updated.history) ? updated.history : [],
            };
            setLocalFallback(mirrored);
            mirrorPatrimonioToStorage(mirrored);
        },
        onError: (err) => {
            toast.error(getApiErrorMessage(err, "Falha ao salvar posição patrimonial no servidor."));
        },
    });

    const { mutate: mutatePatrimonio } = saveMutation;

    // Auto-migrate substantive local overrides/portfolio/history to PostgreSQL once when DB is uninitialized
    useEffect(() => {
        if (!serverData || serverData.initialized) return;
        const companyKey = activeCompanySlug || "default";
        if (migratedCompaniesRef.current.has(companyKey)) return;

        const local = loadPatrimonioStorage();
        if (!hasSubstantiveLocalPatrimonio(local)) return;

        migratedCompaniesRef.current.add(companyKey);
        mutatePatrimonio(
            {
                scope: local.scope,
                metric_overrides: local.metricOverrides,
                animoshop_portfolio: local.animoshopPortfolio,
                bank_accounts: local.accounts,
                history: local.history,
            },
            {
                onSuccess: () => {
                    toast.success("Indicadores e contas sincronizados com o servidor para toda a equipe.");
                },
                onError: () => {
                    migratedCompaniesRef.current.delete(companyKey);
                },
            },
        );
    }, [serverData, activeCompanySlug, mutatePatrimonio]);

    // Keep local storage mirrored when server state is authoritative
    useEffect(() => {
        if (!serverData?.initialized) return;
        mirrorPatrimonioToStorage({
            scope: serverData.scope,
            metricOverrides: sanitizeMetricOverrides(serverData.metric_overrides),
            animoshopPortfolio: {
                ...SPEC_ANIMOSHOP_PORTFOLIO,
                ...(serverData.animoshop_portfolio || {}),
            },
            accounts: upgradeBankAccountsLogos(serverData.bank_accounts ?? INITIAL_BANK_ACCOUNTS),
            history: Array.isArray(serverData.history) ? serverData.history : [],
        });
    }, [serverData]);

    const resolved = useMemo<StoredPatrimonioState>(() => {
        if (serverData?.initialized) {
            return {
                scope: serverData.scope || "propria",
                metricOverrides: sanitizeMetricOverrides(serverData.metric_overrides),
                animoshopPortfolio: {
                    ...SPEC_ANIMOSHOP_PORTFOLIO,
                    ...(serverData.animoshop_portfolio || {}),
                },
                accounts: upgradeBankAccountsLogos(serverData.bank_accounts ?? INITIAL_BANK_ACCOUNTS),
                history: Array.isArray(serverData.history) ? serverData.history : [],
            };
        }
        return localFallback;
    }, [serverData, localFallback]);

    const updateScope = (nextScope: PatrimonioScope) => {
        persistLocalScope(nextScope);
        setLocalFallback((prev) => ({ ...prev, scope: nextScope }));
        saveMutation.mutate({ scope: nextScope });
    };

    const saveMetrics = (overrides: MetricOverrides, nextHistory: PatrimonioHistoryEntry[]) => {
        persistLocalOverrides(overrides);
        persistLocalHistory(nextHistory);
        setLocalFallback((prev) => ({ ...prev, metricOverrides: overrides, history: nextHistory }));
        saveMutation.mutate({ metric_overrides: overrides, history: nextHistory });
    };

    const saveAnimoshopPortfolio = (
        portfolio: AnimoshopPortfolio,
        nextHistory: PatrimonioHistoryEntry[],
    ) => {
        persistLocalPortfolio(portfolio);
        persistLocalHistory(nextHistory);
        setLocalFallback((prev) => ({
            ...prev,
            animoshopPortfolio: portfolio,
            history: nextHistory,
        }));
        saveMutation.mutate({ animoshop_portfolio: portfolio, history: nextHistory });
    };

    const saveAccounts = (nextAccounts: BankAccount[]) => {
        const upgraded = upgradeBankAccountsLogos(nextAccounts);
        persistLocalAccounts(upgraded);
        setLocalFallback((prev) => ({ ...prev, accounts: upgraded }));
        saveMutation.mutate({ bank_accounts: upgraded });
    };

    return {
        scope: resolved.scope,
        metricOverrides: resolved.metricOverrides,
        animoshopPortfolio: resolved.animoshopPortfolio,
        accounts: resolved.accounts,
        history: resolved.history,
        initialized: Boolean(serverData?.initialized),
        updatedAt: serverData?.updated_at ?? null,
        updatedByName: serverData?.updated_by_name ?? null,
        isLoading,
        isFetching,
        isSaving: saveMutation.isPending,
        updateScope,
        saveMetrics,
        saveAnimoshopPortfolio,
        saveAccounts,
    };
}
