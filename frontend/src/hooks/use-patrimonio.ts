"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import api from "@/services/api";
import { useUserContext } from "@/context/UserContext";
import {
    SPEC_ANIMOSHOP_PORTFOLIO,
    createEmptyAnimoshopPortfolio,
    createEmptyPatrimonioState,
    sanitizeMetricOverrides,
    upgradeBankAccountsLogos,
    type AnimoshopPortfolio,
    type PatrimonioHistoryEntry,
    type PatrimonioScope,
    type StoredPatrimonioState,
} from "@/lib/finance/patrimonio";
import { isNovoonCompany, normalizeCompanySlug } from "@/lib/finance/company";
import { type BankAccount, type MetricOverrides } from "@/types/finance";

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
        [...patrimonioKeys.all, normalizeCompanySlug(companySlug) ?? "__no_company__"] as const,
};

function getApiErrorMessage(err: unknown, fallback: string): string {
    const e = err as { response?: { data?: { detail?: string } }; message?: string } | null;
    return e?.response?.data?.detail || e?.message || fallback;
}

/**
 * Estado patrimonial da empresa ativa.
 *
 * Princípios desta versão (P0 Financeiro):
 * - a empresa é obrigatória: sem slug resolvido não há consulta nem escrita;
 * - o servidor é a fonte da verdade: não há fallback local com contas de
 *   exemplo nem gravação otimista antes da confirmação;
 * - falha de leitura é exibida como falha, com `isError`/`errorMessage`;
 * - a carteira AnimoShop só usa a especificação Novoon quando a empresa é
 *   Novoon; nas demais empresas o campo não preenchido é zero.
 */
export function usePatrimonioState() {
    const { activeCompanySlug } = useUserContext();
    const queryClient = useQueryClient();
    const companySlug = normalizeCompanySlug(activeCompanySlug);
    const companyMissing = !companySlug;
    const queryKey = patrimonioKeys.byCompany(companySlug);

    const {
        data: serverData,
        isLoading,
        isFetching,
        isError,
        error,
        refetch,
    } = useQuery({
        queryKey,
        queryFn: async () => {
            const { data } = await api.get<PatrimonioStateResponse>("/finance/patrimonio");
            return data;
        },
        enabled: Boolean(companySlug),
        staleTime: 30_000,
    });

    const saveMutation = useMutation({
        mutationFn: async ({
            payload,
        }: {
            companySlug: string;
            payload: PatrimonioStateUpdatePayload;
        }) => {
            const { data } = await api.put<PatrimonioStateResponse>("/finance/patrimonio", payload);
            return data;
        },
        onSuccess: (updated, variables) => {
            queryClient.setQueryData(
                patrimonioKeys.byCompany(variables.companySlug),
                updated,
            );
        },
        onError: (err, variables) => {
            // Sem gravação otimista: em falha, relê o servidor para garantir
            // que a tela não fique com um estado que não foi confirmado.
            queryClient.invalidateQueries({
                queryKey: patrimonioKeys.byCompany(variables.companySlug),
            });
            toast.error(getApiErrorMessage(err, "Falha ao salvar posição patrimonial no servidor."));
        },
    });

    const resolved = useMemo<StoredPatrimonioState>(() => {
        const empty = createEmptyPatrimonioState();
        if (!companySlug) return empty;

        const isNovoon = isNovoonCompany(companySlug);
        // Em falha de leitura, nem a especificação aprovada é exibida: ela
        // poderia ser confundida com a posição atual do servidor.
        const portfolioBaseline = isNovoon && !isError
            ? { ...SPEC_ANIMOSHOP_PORTFOLIO }
            : createEmptyAnimoshopPortfolio();

        if (!serverData?.initialized) {
            // Sem registro no servidor: posição vazia. Nenhuma conta, saldo ou
            // carteira de exemplo é exibida como se fosse da empresa.
            return { ...empty, animoshopPortfolio: portfolioBaseline };
        }

        return {
            scope: serverData.scope || "propria",
            metricOverrides: sanitizeMetricOverrides(serverData.metric_overrides),
            animoshopPortfolio: {
                ...portfolioBaseline,
                ...(serverData.animoshop_portfolio || {}),
            },
            accounts: upgradeBankAccountsLogos(serverData.bank_accounts ?? []),
            history: Array.isArray(serverData.history) ? serverData.history : [],
        };
    }, [serverData, companySlug, isError]);

    const runSave = (payload: PatrimonioStateUpdatePayload) => {
        if (!companySlug) {
            toast.error("Empresa ativa não resolvida. Nada foi salvo.");
            return;
        }
        saveMutation.mutate({ companySlug, payload });
    };

    const updateScope = (nextScope: PatrimonioScope) => {
        runSave({ scope: nextScope });
    };

    const saveMetrics = (overrides: MetricOverrides, nextHistory: PatrimonioHistoryEntry[]) => {
        runSave({ metric_overrides: overrides, history: nextHistory });
    };

    const saveAnimoshopPortfolio = (
        portfolio: AnimoshopPortfolio,
        nextHistory: PatrimonioHistoryEntry[],
    ) => {
        runSave({ animoshop_portfolio: portfolio, history: nextHistory });
    };

    const saveAccounts = (nextAccounts: BankAccount[]) => {
        runSave({ bank_accounts: upgradeBankAccountsLogos(nextAccounts) });
    };

    return {
        scope: resolved.scope,
        metricOverrides: resolved.metricOverrides,
        animoshopPortfolio: resolved.animoshopPortfolio,
        accounts: resolved.accounts,
        history: resolved.history,
        initialized: Boolean(serverData?.initialized),
        companySlug,
        companyMissing,
        isLoading,
        isFetching,
        isSaving: saveMutation.isPending,
        isError,
        errorMessage: isError
            ? getApiErrorMessage(error, "Não foi possível carregar a posição patrimonial do servidor.")
            : null,
        updatedAt: serverData?.updated_at ?? null,
        updatedByName: serverData?.updated_by_name ?? null,
        refetch,
        updateScope,
        saveMetrics,
        saveAnimoshopPortfolio,
        saveAccounts,
    };
}
