"use client";

import React, { useMemo, useState, useEffect } from "react";
import { useUserContext } from "@/context/UserContext";
import { usePostings } from "@/hooks/use-finance";
import { useInventory, useInventorySyncStatus } from "@/hooks/use-inventory";
import { useQuery } from "@tanstack/react-query";
import { getOperations, ImportOperation } from "@/api/purchase";
import { Eye, EyeOff, Plus, Pencil, ChevronRight, Ship } from "lucide-react";
import { format, parseISO, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";

import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { TagBadgeButton } from "@/components/ui/tag-badge";
import { GrowthBadge } from "@/components/ui/growth-badge";
import { formatCurrency, parsePtBrNumber } from "@/lib/utils";

import { TreasuryAccountCard } from "@/components/modules/finance/TreasuryAccountCard";
import { CashFlowChartCard, CashFlowPeriod } from "@/components/modules/finance/CashFlowChartCard";
import {
    FinanceRecentTransactionsTable,
    RecentTransactionItem,
} from "@/components/modules/finance/FinanceRecentTransactionsTable";
import { PatrimonioBreakdownCard } from "@/components/modules/finance/PatrimonioBreakdownCard";

import { AddAccountDialog } from "@/components/modules/finance/AddAccountDialog";
import { EditAccountDialog } from "@/components/modules/finance/EditAccountDialog";
import { AdjustBalanceDialog } from "@/components/modules/finance/AdjustBalanceDialog";
import { DeleteAccountDialog } from "@/components/modules/finance/DeleteAccountDialog";
import { EditMetricsDialog } from "@/components/modules/finance/EditMetricsDialog";
import { PatrimonioDetailsDialog } from "@/components/modules/finance/PatrimonioDetailsDialog";
import { ImportTransactionModal } from "@/components/modules/finance/ImportTransactionModal";

import {
    BankAccount,
    MetricOverrides,
    AVAILABLE_BANKS,
    INITIAL_BANK_ACCOUNTS,
    CONTAINER_ACTIVE_STATUSES,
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

    // Dialog states
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isAdjustOpen, setIsAdjustOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isEditMetricsOpen, setIsEditMetricsOpen] = useState(false);
    const [isPatrimonioDetailsOpen, setIsPatrimonioDetailsOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

    // Accounts & Overrides
    const [accounts, setAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);
    const [metricOverrides, setMetricOverrides] = useState<MetricOverrides>({});

    useEffect(() => {
        try {
            const savedOverrides = localStorage.getItem("financeiro_metric_overrides");
            if (savedOverrides) {
                try {
                    const parsed = JSON.parse(savedOverrides);
                    const sanitized: MetricOverrides = {};
                    for (const key of Object.keys(parsed) as (keyof MetricOverrides)[]) {
                        const v = parsed[key];
                        if (v !== undefined && v !== null && v !== "") {
                            const n = parsePtBrNumber(v);
                            sanitized[key] = isNaN(n) ? null : n;
                        }
                    }
                    setMetricOverrides(sanitized);
                } catch {
                    setMetricOverrides({});
                }
            }
            const savedAccounts = localStorage.getItem("financeiro_bank_accounts");
            if (savedAccounts) {
                const parsedAccounts: BankAccount[] = JSON.parse(savedAccounts);
                const upgradedAccounts = parsedAccounts.map((acc) => {
                    const match = AVAILABLE_BANKS.find((b) => b.id === acc.bankId);
                    if (match && match.logoUrl) {
                        return { ...acc, logoUrl: match.logoUrl };
                    }
                    return acc;
                });
                setAccounts(upgradedAccounts);
            }
        } catch (e) {
            console.error("Failed to load saved finance data:", e);
        }
    }, []);

    const updateAccountsAndPersist = (newAccounts: BankAccount[]) => {
        setAccounts(newAccounts);
        try {
            localStorage.setItem("financeiro_bank_accounts", JSON.stringify(newAccounts));
        } catch {}
    };

    const updateOverridesAndPersist = (newOverrides: MetricOverrides) => {
        setMetricOverrides(newOverrides);
        try {
            localStorage.setItem("financeiro_metric_overrides", JSON.stringify(newOverrides));
        } catch {}
    };

    // Calculate Stock (Calculado automaticamente e diariamente via Ambar x Custo Real)
    const totalStockValue = useMemo(() => {
        if (inventorySyncStatus?.total_value !== undefined && inventorySyncStatus.total_value > 0) {
            return inventorySyncStatus.total_value;
        }
        return (inventoryItems ?? []).reduce((acc, item) => acc + item.quantity * item.cost_price, 0);
    }, [inventorySyncStatus, inventoryItems]);

    const totalContainersValue = useMemo(() => {
        return (importOperations ?? [])
            .filter((op: ImportOperation) => CONTAINER_ACTIVE_STATUSES.includes(op.status))
            .reduce((acc: number, op: ImportOperation) => {
                const opTotal = op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0;
                return acc + opTotal;
            }, 0);
    }, [importOperations]);

    const currentBankBalance = useMemo(() => {
        return accounts.reduce((acc, account) => acc + account.balance, 0);
    }, [accounts]);

    // Derived Statistics and Cash Flow
    const stats = useMemo(() => {
        if (!postings) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const currentMonthKey = format(today, "yyyy-MM");
        const prevMonthKey = format(subMonths(today, 1), "yyyy-MM");

        let currentMonthIncome = 0;
        let prevMonthIncome = 0;
        let currentMonthExpense = 0;
        let prevMonthExpense = 0;

        const receivable = postings.filter((p) => p.type === "receivable");

        postings.forEach((p) => {
            const dateStr = p.due_date || p.created_at;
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

        const sortedPostings = [...postings].sort((a, b) => {
            const dateA = new Date(a.due_date || a.created_at).getTime();
            const dateB = new Date(b.due_date || b.created_at).getTime();
            return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
        });

        const recentTransactions: RecentTransactionItem[] = sortedPostings.slice(0, 50).map((p) => {
            const dateStr = p.due_date || p.created_at;
            let formattedDate = "—";
            if (dateStr) {
                try {
                    const parsed = parseISO(dateStr);
                    if (!isNaN(parsed.getTime())) {
                        formattedDate = format(parsed, "dd/MM/yyyy");
                    }
                } catch {
                    formattedDate = dateStr;
                }
            }
            return {
                id: p.id,
                type: p.type as "payable" | "receivable",
                title: p.title,
                beneficiary: p.beneficiary || "—",
                category: p.category_name || "Geral",
                date: formattedDate,
                amount: p.amount,
                status: p.status,
                rawDate: dateStr,
            };
        });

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
            recentTransactions,
        };
    }, [postings, selectedPeriod]);

    if (isLoading) {
        return (
            <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6">
                <div className="flex flex-col items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-sm shadow-2xs">
                        <Spinner size="md" variant="inverted" />
                    </div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                        Carregando painel financeiro & tesouraria...
                    </p>
                </div>
            </div>
        );
    }

    if (isError && !stats) {
        return (
            <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6">
                <div className="flex flex-col items-center gap-3 max-w-md text-center">
                    <p className="text-sm font-semibold text-destructive">
                        Não foi possível carregar os lançamentos financeiros.
                    </p>
                    <p className="text-xs text-muted-foreground">
                        {(error as any)?.response?.data?.detail || (error as Error)?.message || "Erro de conexão com o servidor."}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
                        Tentar novamente
                    </Button>
                </div>
            </div>
        );
    }

    const currentStats = stats || {
        currentMonthIncome: 0,
        prevMonthIncome: 0,
        currentMonthExpense: 0,
        prevMonthExpense: 0,
        incomeDeltaPct: 0,
        expenseDeltaPct: 0,
        totalFutureReceivables: 0,
        cashFlowData: [],
        recentTransactions: [],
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
        recentTransactions,
    } = currentStats;

    const finalBankBalance =
        metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null && Number.isFinite(Number(metricOverrides.bankBalance))
            ? Number(metricOverrides.bankBalance)
            : currentBankBalance;

    const finalContainersValue =
        metricOverrides.containers !== undefined && metricOverrides.containers !== null && Number.isFinite(Number(metricOverrides.containers))
            ? Number(metricOverrides.containers)
            : totalContainersValue;

    const finalStockValue =
        metricOverrides.stock !== undefined && metricOverrides.stock !== null && Number.isFinite(Number(metricOverrides.stock))
            ? Number(metricOverrides.stock)
            : totalStockValue;

    const finalMarketplaceReceivables =
        metricOverrides.marketplaceReceivables !== undefined && metricOverrides.marketplaceReceivables !== null && Number.isFinite(Number(metricOverrides.marketplaceReceivables))
            ? Number(metricOverrides.marketplaceReceivables)
            : metricOverrides.futureReceivables !== undefined && metricOverrides.futureReceivables !== null && Number.isFinite(Number(metricOverrides.futureReceivables))
            ? Number(metricOverrides.futureReceivables)
            : totalFutureReceivables;

    const finalDevedoresAnimoshop =
        metricOverrides.devedoresAnimoshop !== undefined && metricOverrides.devedoresAnimoshop !== null && Number.isFinite(Number(metricOverrides.devedoresAnimoshop))
            ? Number(metricOverrides.devedoresAnimoshop)
            : 0;

    const finalDevedoresSocio =
        metricOverrides.devedoresSocio !== undefined && metricOverrides.devedoresSocio !== null && Number.isFinite(Number(metricOverrides.devedoresSocio))
            ? Number(metricOverrides.devedoresSocio)
            : 0;

    const finalDevedoresTotal = finalDevedoresAnimoshop + finalDevedoresSocio;

    const totalAtivos =
        finalBankBalance + finalContainersValue + finalStockValue + finalMarketplaceReceivables + finalDevedoresTotal;

    const finalDebtSocioAngelo =
        metricOverrides.debtSocioAngelo !== undefined && metricOverrides.debtSocioAngelo !== null
            ? metricOverrides.debtSocioAngelo
            : 0;

    const finalDebtFinimp =
        metricOverrides.debtFinimp !== undefined && metricOverrides.debtFinimp !== null
            ? metricOverrides.debtFinimp
            : 0;

    const totalDividas = finalDebtSocioAngelo + finalDebtFinimp;
    const patrimonioLiquido = totalAtivos - totalDividas;

    // Conciliação Histórica de Capital ("Dinheiro Sumido")
    const finalAporteHistorico =
        metricOverrides.totalAporteHistorico !== undefined && metricOverrides.totalAporteHistorico !== null
            ? metricOverrides.totalAporteHistorico
            : 0;

    const finalLucroHistorico =
        metricOverrides.lucroHistorico !== undefined && metricOverrides.lucroHistorico !== null
            ? metricOverrides.lucroHistorico
            : 0;

    const totalCapitalHistorico = finalAporteHistorico + finalLucroHistorico;
    // Subtrai o total de ativos pelo capital entrado e gerado (quanto mais perto de zero, mais sabemos onde está alocado)
    const capitalAllocationDiff = totalAtivos - totalCapitalHistorico;

    const capitalLiquido = finalBankBalance;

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

    const handleAdjustBalance = (newBal: number) => {
        if (!selectedAccount) return;
        const updated = accounts.map((acc) => (acc.id === selectedAccount.id ? { ...acc, balance: newBal } : acc));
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

    const openAdjust = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setIsAdjustOpen(true);
    };

    const openDelete = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setIsDeleteOpen(true);
    };

    const handleSaveMetrics = (newOverrides: MetricOverrides) => {
        updateOverridesAndPersist(newOverrides);
    };

    const handleResetMetrics = () => {
        updateOverridesAndPersist({});
    };

    return (
        <PageShell className="space-y-6">
            {/* 1. Header Executivo Consolidado */}
            <PageHeader
                title="Gestão Financeira"
                subtitle="Fluxo de caixa, tesouraria e patrimônio financeiro da operação."
                actions={
                    <div className="flex w-full items-center justify-end gap-2 flex-wrap sm:w-auto shrink-0">
                        <Button
                            variant="outline"
                            size="action"
                            onClick={() => setIsImportModalOpen(true)}
                            className="w-full sm:w-auto shadow-2xs border-cyan-500/30 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 gap-1.5"
                        >
                            <Ship className="w-3.5 h-3.5" />
                            <span>Lançar Importação (SWIFT)</span>
                        </Button>

                        <Button
                            variant="outline"
                            size="action"
                            onClick={() => setIsEditMetricsOpen(true)}
                            className="w-full sm:w-auto shadow-2xs"
                        >
                            <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Indicadores</span>
                        </Button>

                        <Button
                            variant="outline"
                            size="action"
                            onClick={() => setShowBalances(!showBalances)}
                            className="w-full sm:w-auto shadow-2xs"
                        >
                            {showBalances ? (
                                <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                            ) : (
                                <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                            )}
                            <span>{showBalances ? "Ocultar Valores" : "Exibir Valores"}</span>
                        </Button>

                        <Button
                            size="action"
                            onClick={() => setIsAddOpen(true)}
                            className="w-full sm:w-auto shadow-2xs"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Conta</span>
                        </Button>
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
                            subtitle={`Patrimônio líquido: ${showBalances ? formatCurrency(patrimonioLiquido) : "••••"}`}
                            badge={
                                <TagBadgeButton
                                    color="#64748b"
                                    onClick={() => setIsPatrimonioDetailsOpen(true)}
                                    title="Ver detalhes do balanço patrimonial"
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

                    {/* C. Tabela de Movimentações (Extrato Financeiro) */}
                    <FinanceRecentTransactionsTable
                        transactions={recentTransactions}
                        showBalances={showBalances}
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
                        onAdjustBalance={openAdjust}
                        onLaunchImport={() => setIsImportModalOpen(true)}
                        formatCurrency={formatCurrency}
                    />

                    {/* 2. Pilares de Patrimônio & Conciliação de Capital ("Dinheiro Sumido") */}
                    <PatrimonioBreakdownCard
                        patrimonioLiquido={patrimonioLiquido}
                        totalAtivos={totalAtivos}
                        totalDividas={totalDividas}
                        finalBankBalance={finalBankBalance}
                        finalContainersValue={finalContainersValue}
                        finalStockValue={finalStockValue}
                        finalMarketplaceReceivables={finalMarketplaceReceivables}
                        finalDevedoresTotal={finalDevedoresTotal}
                        finalDevedoresAnimoshop={finalDevedoresAnimoshop}
                        finalDevedoresSocio={finalDevedoresSocio}
                        finalDebtSocioAngelo={finalDebtSocioAngelo}
                        finalDebtFinimp={finalDebtFinimp}
                        finalAporteHistorico={finalAporteHistorico}
                        finalLucroHistorico={finalLucroHistorico}
                        totalCapitalHistorico={totalCapitalHistorico}
                        capitalAllocationDiff={capitalAllocationDiff}
                        lastStockSync={inventorySyncStatus?.last_sync}
                        showBalances={showBalances}
                        onOpenDetails={() => setIsPatrimonioDetailsOpen(true)}
                        onOpenEditMetrics={() => setIsEditMetricsOpen(true)}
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

            <AdjustBalanceDialog
                isOpen={isAdjustOpen}
                account={selectedAccount}
                onClose={() => setIsAdjustOpen(false)}
                onSave={handleAdjustBalance}
            />

            <DeleteAccountDialog
                isOpen={isDeleteOpen}
                account={selectedAccount}
                onClose={() => setIsDeleteOpen(false)}
                onConfirm={handleDeleteAccount}
            />

            <EditMetricsDialog
                isOpen={isEditMetricsOpen}
                onClose={() => setIsEditMetricsOpen(false)}
                metricOverrides={metricOverrides}
                currentBankBalance={currentBankBalance}
                totalMarketplaceReceivables={totalFutureReceivables}
                totalStockValue={totalStockValue}
                totalContainersValue={totalContainersValue}
                defaultDevedoresAnimoshop={finalDevedoresAnimoshop}
                defaultDevedoresSocio={finalDevedoresSocio}
                defaultLucroHistorico={finalLucroHistorico}
                onSave={handleSaveMetrics}
                onReset={handleResetMetrics}
            />

            <PatrimonioDetailsDialog
                isOpen={isPatrimonioDetailsOpen}
                onClose={() => setIsPatrimonioDetailsOpen(false)}
                accountsCount={accounts.length}
                finalBankBalance={finalBankBalance}
                finalContainersValue={finalContainersValue}
                finalStockValue={finalStockValue}
                finalMarketplaceReceivables={finalMarketplaceReceivables}
                finalDevedoresTotal={finalDevedoresTotal}
                finalDevedoresAnimoshop={finalDevedoresAnimoshop}
                finalDevedoresSocio={finalDevedoresSocio}
                finalDebtSocioAngelo={finalDebtSocioAngelo}
                finalDebtFinimp={finalDebtFinimp}
                totalAtivos={totalAtivos}
                totalDividas={totalDividas}
                patrimonioLiquido={patrimonioLiquido}
                finalAporteHistorico={finalAporteHistorico}
                finalLucroHistorico={finalLucroHistorico}
                totalCapitalHistorico={totalCapitalHistorico}
                capitalAllocationDiff={capitalAllocationDiff}
                showBalances={showBalances}
            />

            {/* Modal de Lançamento de Transação de Importação (Conectado ao Caixa & SWIFT Obrigatório) */}
            <ImportTransactionModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                accounts={accounts}
                onUpdateAccounts={updateAccountsAndPersist}
            />
        </PageShell>
    );
}
