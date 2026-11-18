"use client";

import React, { useMemo, useState, useEffect, useCallback } from "react";
import { useUserContext } from "@/context/UserContext";
import { usePostings } from "@/hooks/use-finance";
import { useInventory, useInventorySyncStatus } from "@/hooks/use-inventory";
import { useQuery } from "@tanstack/react-query";
import { getOperations } from "@/api/purchase";
import { Eye, EyeOff, Plus, ChevronRight } from "lucide-react";
import { format, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TagBadgeButton } from "@/components/ui/tag-badge";
import { GrowthBadge } from "@/components/ui/growth-badge";
import { formatCurrency } from "@/lib/utils";

import { TreasuryAccountCard } from "@/components/modules/finance/TreasuryAccountCard";
import { CashFlowChartCard, CashFlowPeriod } from "@/components/modules/finance/CashFlowChartCard";
import { ConsolidatedPositionCard } from "@/components/modules/finance/ConsolidatedPositionCard";
import { ConsolidatedPositionDetailsDialog } from "@/components/modules/finance/ConsolidatedPositionDetailsDialog";

import { AddAccountDialog } from "@/components/modules/finance/AddAccountDialog";
import { EditAccountDialog } from "@/components/modules/finance/EditAccountDialog";
import { DeleteAccountDialog } from "@/components/modules/finance/DeleteAccountDialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import {
    PATRIMONIO_UPDATED_EVENT,
    loadPatrimonioStorage,
    savePatrimonioScope,
    saveBankAccounts,
    buildOwnOperationInputs,
    computeAutoStockValue,
    computeAutoContainersValue,
    computeOwnView,
    computeAnimoshopView,
    computeConsolidatedView,
    resolveReceivables,
    SPEC_ANIMOSHOP_PORTFOLIO,
    type PatrimonioScope,
    type AnimoshopPortfolio,
    type PatrimonioHistoryEntry,
    type OwnOperationInputs,
} from "@/lib/finance/patrimonio";

import {
    BankAccount,
    MetricOverrides,
    INITIAL_BANK_ACCOUNTS,
} from "@/types/finance";

export default function FinanceDashboardPage() {
    const { activeCompanySlug } = useUserContext();
    const { data: postings, isLoading, isError, error } = usePostings({ limit: 1000 });
    const { data: inventoryItems } = useInventory(500);
    const { data: inventorySyncStatus } = useInventorySyncStatus();
    const { data: importOperations } = useQuery({
        queryKey: ["import-operations", activeCompanySlug],
        queryFn: () => getOperations(),
    });

    const [showBalances, setShowBalances] = useState(true);
    const [selectedPeriod, setSelectedPeriod] = useState<CashFlowPeriod>("6m");
    const [activeAccountIdx, setActiveAccountIdx] = useState(0);

    // Multi-operação e Carteira AnimoShop
    const [patrimonioScope, setPatrimonioScope] = useState<PatrimonioScope>("propria");
    const [animoshopPortfolio, setAnimoshopPortfolio] = useState<AnimoshopPortfolio>(SPEC_ANIMOSHOP_PORTFOLIO);
    const [patrimonioHistory, setPatrimonioHistory] = useState<PatrimonioHistoryEntry[]>([]);

    // Dialog states
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isPatrimonioDetailsOpen, setIsPatrimonioDetailsOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

    // Accounts & Overrides
    const [accounts, setAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);
    const [metricOverrides, setMetricOverrides] = useState<MetricOverrides>({});

    const syncFromStorage = useCallback(() => {
        const stored = loadPatrimonioStorage();
        setPatrimonioScope(stored.scope);
        setAnimoshopPortfolio(stored.animoshopPortfolio);
        setPatrimonioHistory(stored.history);
        setMetricOverrides(stored.metricOverrides);
        setAccounts(stored.accounts);
    }, []);

    useEffect(() => {
        syncFromStorage();
        window.addEventListener("storage", syncFromStorage);
        window.addEventListener(PATRIMONIO_UPDATED_EVENT, syncFromStorage);
        window.addEventListener("focus", syncFromStorage);
        return () => {
            window.removeEventListener("storage", syncFromStorage);
            window.removeEventListener(PATRIMONIO_UPDATED_EVENT, syncFromStorage);
            window.removeEventListener("focus", syncFromStorage);
        };
    }, [syncFromStorage]);

    const updateScopeAndPersist = (newScope: PatrimonioScope) => {
        setPatrimonioScope(newScope);
        savePatrimonioScope(newScope);
    };

    const updateAccountsAndPersist = (newAccounts: BankAccount[]) => {
        setAccounts(newAccounts);
        saveBankAccounts(newAccounts);
    };

    // Calculate Stock (Calculado automaticamente e diariamente via Ambar x Custo Real)
    const totalStockValue = useMemo(
        () => computeAutoStockValue(inventorySyncStatus, inventoryItems),
        [inventorySyncStatus, inventoryItems],
    );

    const totalContainersValue = useMemo(
        () => computeAutoContainersValue(importOperations),
        [importOperations],
    );

    const currentBankBalance = useMemo(() => {
        return accounts.reduce((acc, account) => acc + account.balance, 0);
    }, [accounts]);

    const stats = useMemo(() => {
        if (!postings) return null;

        const now = new Date();
        const currentMonthKey = format(now, "yyyy-MM");
        const prevMonth = subMonths(now, 1);
        const prevMonthKey = format(prevMonth, "yyyy-MM");
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        let currentMonthIncome = 0;
        let prevMonthIncome = 0;
        let currentMonthExpense = 0;
        let prevMonthExpense = 0;

        const receivable = postings.filter((p) => p.type === "receivable");

        postings.forEach((p) => {
            const dateStr = p.due_date || p.payment_date || p.created_at;
            if (!dateStr) return;
            const itemMonth = dateStr.substring(0, 7);
            const amount = typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0);

            if (p.type === "receivable") {
                if (itemMonth === currentMonthKey) currentMonthIncome += amount;
                if (itemMonth === prevMonthKey) prevMonthIncome += amount;
            } else if (p.type === "payable") {
                if (itemMonth === currentMonthKey) currentMonthExpense += amount;
                if (itemMonth === prevMonthKey) prevMonthExpense += amount;
            }
        });

        const pendingReceivables = receivable.filter((p) => p.status === "pending");
        const futureReceivable = pendingReceivables.filter((p) => {
            if (!p.due_date) return true;
            const dueDate = new Date(p.due_date + "T00:00:00");
            return !isNaN(dueDate.getTime()) && dueDate.getTime() >= today.getTime();
        });
        const overdueReceivable = pendingReceivables.filter((p) => {
            if (!p.due_date) return false;
            const dueDate = new Date(p.due_date + "T00:00:00");
            return !isNaN(dueDate.getTime()) && dueDate.getTime() < today.getTime();
        });

        const totalFutureReceivables = futureReceivable.reduce((acc, p) => acc + (typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0)), 0);
        const totalOverdueReceivables = overdueReceivable.reduce((acc, p) => acc + (typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0)), 0);

        const incomeDeltaPct =
            prevMonthIncome > 0
                ? ((currentMonthIncome - prevMonthIncome) / prevMonthIncome) * 100
                : currentMonthIncome > 0
                ? 100
                : 0;

        const expenseDeltaPct =
            prevMonthExpense > 0
                ? ((currentMonthExpense - prevMonthExpense) / prevMonthExpense) * 100
                : currentMonthExpense > 0
                ? 100
                : 0;

        let monthsCount = 6;
        if (selectedPeriod === "12m") monthsCount = 12;
        if (selectedPeriod === "this_year") monthsCount = today.getMonth() + 1;

        const cashFlowMap = new Map<string, { month: string; rawMonth: string; receitas: number; despesas: number }>();
        for (let i = monthsCount - 1; i >= 0; i--) {
            const date = subMonths(today, i);
            const key = format(date, "yyyy-MM");
            const label = format(date, "MMM", { locale: ptBR });
            cashFlowMap.set(key, {
                month: label.charAt(0).toUpperCase() + label.slice(1),
                rawMonth: key,
                receitas: 0,
                despesas: 0,
            });
        }

        postings.forEach((p) => {
            const dateStr = p.due_date || p.created_at;
            if (!dateStr) return;
            const key = dateStr.substring(0, 7);
            const amount = typeof p.amount === "number" ? p.amount : (parseFloat(String(p.amount)) || 0);
            if (cashFlowMap.has(key)) {
                const item = cashFlowMap.get(key)!;
                if (p.type === "receivable") {
                    item.receitas += amount;
                } else {
                    item.despesas += amount;
                }
            }
        });

        const cashFlowData = Array.from(cashFlowMap.values());

        return {
            currentMonthIncome,
            prevMonthIncome,
            currentMonthExpense,
            prevMonthExpense,
            incomeDeltaPct,
            expenseDeltaPct,
            totalFutureReceivables,
            totalOverdueReceivables,
            cashFlowData,
        };
    }, [postings, selectedPeriod]);

    const currentStats = stats || {
        currentMonthIncome: 0,
        prevMonthIncome: 0,
        currentMonthExpense: 0,
        prevMonthExpense: 0,
        incomeDeltaPct: 0,
        expenseDeltaPct: 0,
        totalFutureReceivables: 0,
        cashFlowData: [],
    };

    const {
        currentMonthIncome,
        prevMonthIncome,
        currentMonthExpense,
        prevMonthExpense,
        incomeDeltaPct,
        expenseDeltaPct,
        totalFutureReceivables,
        cashFlowData,
    } = currentStats;

    // Resolução dos dados da Operação Própria (Novoon CNPJ)
    const ownInputs: OwnOperationInputs = useMemo(
        () =>
            buildOwnOperationInputs({
                metricOverrides,
                currentBankBalance,
                totalContainersValue,
                totalStockValue,
                totalFutureReceivables,
            }),
        [metricOverrides, currentBankBalance, totalContainersValue, totalStockValue, totalFutureReceivables],
    );

    const ownView = useMemo(() => computeOwnView(ownInputs), [ownInputs]);
    const animoView = useMemo(() => computeAnimoshopView(animoshopPortfolio), [animoshopPortfolio]);
    const consolidatedView = useMemo(() => computeConsolidatedView(ownView, animoView), [ownView, animoView]);

    const currentPatrimonioView = useMemo(() => {
        if (patrimonioScope === "animoshop") return animoView;
        if (patrimonioScope === "consolidado") return consolidatedView;
        return ownView;
    }, [patrimonioScope, ownView, animoView, consolidatedView]);

    // Liquidez Imediata = Saldo Bancário + Disponível para Saque nos Marketplaces
    const receivablesInfo = useMemo(() => resolveReceivables(ownInputs), [ownInputs]);
    const capitalLiquido = useMemo(() => {
        return ownInputs.bankBalance + (receivablesInfo.hasSplit ? receivablesInfo.available : 0);
    }, [ownInputs.bankBalance, receivablesInfo]);

    const totalCashFlowInflow = cashFlowData.reduce((acc: number, c: { receitas: number }) => acc + c.receitas, 0);

    const handleAddAccount = (newAccount: BankAccount) => {
        const updated = [...accounts, newAccount];
        updateAccountsAndPersist(updated);
        setActiveAccountIdx(updated.length - 1);
    };

    const handleEditAccount = (updatedAccount: BankAccount) => {
        const updated = accounts.map((acc) => (acc.id === updatedAccount.id ? updatedAccount : acc));
        updateAccountsAndPersist(updated);
    };

    const handleDeleteAccount = () => {
        if (!selectedAccount) return;
        const updated = accounts.filter((acc) => acc.id !== selectedAccount.id);
        updateAccountsAndPersist(updated);
        setActiveAccountIdx(0);
    };

    const openEdit = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setIsEditOpen(true);
    };

    const openDelete = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setIsDeleteOpen(true);
    };

    if (isLoading) {
        return (
            <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6">
                <div className="flex flex-col items-center gap-3">
                    <Spinner size="lg" variant="primary" />
                    <p className="text-xs font-medium text-muted-foreground">
                        Carregando painel financeiro e tesouraria...
                    </p>
                </div>
            </div>
        );
    }

    if (isError && !stats) {
        const apiError = error as { response?: { data?: { detail?: string } }; message?: string } | null;
        return (
            <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6">
                <div className="flex flex-col items-center gap-3 max-w-md text-center">
                    <p className="text-sm font-semibold text-destructive">
                        Não foi possível carregar os lançamentos financeiros.
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {apiError?.response?.data?.detail || apiError?.message || "Erro de conexão com o servidor."}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
                        Tentar novamente
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <PageShell className="space-y-6">
            {/* 1. Header Executivo Consolidado */}
            <PageHeader
                title="Gestão Financeira"
                subtitle="Fluxo de caixa, tesouraria e patrimônio financeiro da operação."
                actions={
                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end shrink-0">
                        {/* Linha 1 (mobile): Escopo + Exibir/Ocultar + Nova Conta */}
                        <div className="flex w-full items-center gap-2 sm:contents">
                            <div className="flex-1 min-w-0 sm:flex-none sm:w-[210px] sm:order-1">
                                <Select
                                    value={patrimonioScope}
                                    onValueChange={(val: PatrimonioScope) => updateScopeAndPersist(val)}
                                >
                                    <SelectTrigger size="sm" className="h-9 sm:h-8 w-full text-xs font-medium shadow-2xs">
                                        <SelectValue placeholder="Selecione a operação" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="propria">Novoon Própria</SelectItem>
                                        <SelectItem value="animoshop">Novoon na AnimoShop</SelectItem>
                                        <SelectItem value="consolidado">Consolidado Global</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <Button
                                variant="outline"
                                size="action"
                                onClick={() => setShowBalances(!showBalances)}
                                className="shrink-0 shadow-2xs sm:order-2"
                                title={showBalances ? "Ocultar Valores" : "Exibir Valores"}
                            >
                                {showBalances ? (
                                    <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                                ) : (
                                    <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                                )}
                                <span className="sm:hidden">{showBalances ? "Ocultar" : "Exibir"}</span>
                                <span className="hidden sm:inline">{showBalances ? "Ocultar Valores" : "Exibir Valores"}</span>
                            </Button>

                            <Button
                                size="action"
                                onClick={() => setIsAddOpen(true)}
                                className="shrink-0 shadow-2xs sm:order-3"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span className="sm:hidden">Conta</span>
                                <span className="hidden sm:inline">Adicionar Conta</span>
                            </Button>
                        </div>
                    </div>
                }
            />

            {/* 2. Grid Principal (70% Esquerda / 30% Direita) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 items-start animate-page-enter">
                {/* Coluna Principal (~70% largura) */}
                <div className="lg:col-span-8 space-y-6">
                    {/* A. KPI Cards do Topo */}
                    <KpiGrid cols={3} className="mb-0">
                        <KpiCard
                            title="Receitas do mês"
                            value={showBalances ? formatCurrency(currentMonthIncome) : "R$ ••••••••"}
                            numericValue={showBalances ? currentMonthIncome : undefined}
                            prefix="R$ "
                            decimals={2}
                            subtitle={`Mês anterior: ${showBalances ? formatCurrency(prevMonthIncome) : "••••"}`}
                            badge={<GrowthBadge deltaPct={incomeDeltaPct} />}
                        />
                        <KpiCard
                            title="Despesas do mês"
                            value={showBalances ? formatCurrency(currentMonthExpense) : "R$ ••••••••"}
                            numericValue={showBalances ? currentMonthExpense : undefined}
                            prefix="R$ "
                            decimals={2}
                            subtitle={`Mês anterior: ${showBalances ? formatCurrency(prevMonthExpense) : "••••"}`}
                            badge={<GrowthBadge deltaPct={expenseDeltaPct} inverse />}
                        />
                        <KpiCard
                            title="Disponibilidade líquida"
                            value={showBalances ? formatCurrency(capitalLiquido) : "R$ ••••••••"}
                            numericValue={showBalances ? capitalLiquido : undefined}
                            prefix="R$ "
                            decimals={2}
                            subtitle={
                                receivablesInfo.hasSplit
                                    ? `Bancos: ${formatCurrency(ownInputs.bankBalance)} · Saque: ${formatCurrency(receivablesInfo.available)}`
                                    : `Patrimônio líquido: ${showBalances ? formatCurrency(currentPatrimonioView.totalAssets - currentPatrimonioView.totalLiabilities) : "••••"}`
                            }
                            badge={
                                <TagBadgeButton
                                    color="#64748b"
                                    onClick={() => setIsPatrimonioDetailsOpen(true)}
                                    title="Ver detalhes do balanço patrimonial por operação"
                                >
                                    Balanço <ChevronRight className="size-3" />
                                </TagBadgeButton>
                            }
                        />
                    </KpiGrid>

                    {/* B. Card do Gráfico de Fluxo de Caixa Operacional */}
                    <CashFlowChartCard
                        data={cashFlowData}
                        selectedPeriod={selectedPeriod}
                        onPeriodChange={setSelectedPeriod}
                        showBalances={showBalances}
                        totalInflow={totalCashFlowInflow}
                    />

                </div>

                {/* Coluna Lateral (~30% largura) */}
                <div className="lg:col-span-4 space-y-6">
                    {/* 1. Tesouraria & Contas Bancárias */}
                    <TreasuryAccountCard
                        accounts={accounts}
                        activeAccountIdx={activeAccountIdx}
                        onSelectAccount={setActiveAccountIdx}
                        showBalances={showBalances}
                        totalBankBalance={currentBankBalance}
                        onAddAccount={() => setIsAddOpen(true)}
                        onEditAccount={openEdit}
                        formatCurrency={formatCurrency}
                    />

                    {/* 2. Posição Patrimonial por Operação (Própria · AnimoShop · Consolidado) */}
                    <ConsolidatedPositionCard
                        view={currentPatrimonioView}
                        showBalances={showBalances}
                        onOpenDetails={() => setIsPatrimonioDetailsOpen(true)}
                    />
                </div>
            </div>

            {/* Diálogos & Modais */}
            <AddAccountDialog
                isOpen={isAddOpen}
                onClose={() => setIsAddOpen(false)}
                onAdd={handleAddAccount}
            />

            <EditAccountDialog
                isOpen={isEditOpen}
                account={selectedAccount}
                onClose={() => setIsEditOpen(false)}
                onSave={handleEditAccount}
                onDelete={openDelete}
            />

            <DeleteAccountDialog
                isOpen={isDeleteOpen}
                account={selectedAccount}
                onClose={() => setIsDeleteOpen(false)}
                onConfirm={handleDeleteAccount}
            />

            <ConsolidatedPositionDetailsDialog
                isOpen={isPatrimonioDetailsOpen}
                onClose={() => setIsPatrimonioDetailsOpen(false)}
                own={ownView}
                animo={animoView}
                consolidated={consolidatedView}
                history={patrimonioHistory}
                showBalances={showBalances}
            />
        </PageShell>
    );
}
