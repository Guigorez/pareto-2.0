"use client";

import React, { useMemo, useState, useEffect } from "react";
import { useUserContext } from "@/context/UserContext";
import { usePostings } from "@/hooks/use-finance";
import { useInventory, useInventorySyncStatus } from "@/hooks/use-inventory";
import { useQuery } from "@tanstack/react-query";
import { getOperations, ImportOperation } from "@/api/purchase";
import { Eye, EyeOff, Plus, Pencil, ChevronRight, Ship, Store } from "lucide-react";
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
import { ConsolidatedPositionCard } from "@/components/modules/finance/ConsolidatedPositionCard";
import { ConsolidatedPositionDetailsDialog } from "@/components/modules/finance/ConsolidatedPositionDetailsDialog";
import { EditAnimoshopPortfolioDialog } from "@/components/modules/finance/EditAnimoshopPortfolioDialog";

import { AddAccountDialog } from "@/components/modules/finance/AddAccountDialog";
import { EditAccountDialog } from "@/components/modules/finance/EditAccountDialog";
import { AdjustBalanceDialog } from "@/components/modules/finance/AdjustBalanceDialog";
import { DeleteAccountDialog } from "@/components/modules/finance/DeleteAccountDialog";
import { EditMetricsDialog } from "@/components/modules/finance/EditMetricsDialog";
import { ImportTransactionModal } from "@/components/modules/finance/ImportTransactionModal";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import {
    computeOwnView,
    computeAnimoshopView,
    computeConsolidatedView,
    resolveReceivables,
    diffNumericRecords,
    SPEC_ANIMOSHOP_PORTFOLIO,
    SPEC_OWN_DEFAULTS,
    type PatrimonioScope,
    type AnimoshopPortfolio,
    type PatrimonioHistoryEntry,
    type OwnOperationInputs,
} from "@/lib/finance/patrimonio";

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

    // Multi-operação e Carteira AnimoShop
    const [patrimonioScope, setPatrimonioScope] = useState<PatrimonioScope>("propria");
    const [animoshopPortfolio, setAnimoshopPortfolio] = useState<AnimoshopPortfolio>(SPEC_ANIMOSHOP_PORTFOLIO);
    const [patrimonioHistory, setPatrimonioHistory] = useState<PatrimonioHistoryEntry[]>([]);
    const [isAnimoshopModalOpen, setIsAnimoshopModalOpen] = useState(false);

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
            const savedScope = localStorage.getItem("financeiro_patrimonio_scope");
            if (savedScope === "propria" || savedScope === "animoshop" || savedScope === "consolidado") {
                setPatrimonioScope(savedScope);
            }
            const savedAnimo = localStorage.getItem("financeiro_animoshop_portfolio");
            if (savedAnimo) {
                try {
                    setAnimoshopPortfolio({ ...SPEC_ANIMOSHOP_PORTFOLIO, ...JSON.parse(savedAnimo) });
                } catch {}
            }
            const savedHistory = localStorage.getItem("financeiro_patrimonio_history");
            if (savedHistory) {
                try {
                    setPatrimonioHistory(JSON.parse(savedHistory));
                } catch {}
            }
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

    const updateScopeAndPersist = (newScope: PatrimonioScope) => {
        setPatrimonioScope(newScope);
        try {
            localStorage.setItem("financeiro_patrimonio_scope", newScope);
        } catch {}
    };

    const appendHistory = (entry: PatrimonioHistoryEntry) => {
        setPatrimonioHistory((prev) => {
            const updated = [entry, ...prev].slice(0, 50);
            try {
                localStorage.setItem("financeiro_patrimonio_history", JSON.stringify(updated));
            } catch {}
            return updated;
        });
    };

    const updateAnimoshopAndPersist = (newPortfolio: AnimoshopPortfolio) => {
        const changes = diffNumericRecords(
            animoshopPortfolio as unknown as Record<string, unknown>,
            newPortfolio as unknown as Record<string, unknown>,
        );
        if (changes.length > 0) {
            appendHistory({ at: new Date().toISOString(), source: "animoshop", changes });
        }
        setAnimoshopPortfolio(newPortfolio);
        try {
            localStorage.setItem("financeiro_animoshop_portfolio", JSON.stringify(newPortfolio));
        } catch {}
    };

    const updateAccountsAndPersist = (newAccounts: BankAccount[]) => {
        setAccounts(newAccounts);
        try {
            localStorage.setItem("financeiro_bank_accounts", JSON.stringify(newAccounts));
        } catch {}
    };

    const updateOverridesAndPersist = (newOverrides: MetricOverrides) => {
        const changes = diffNumericRecords(
            metricOverrides as unknown as Record<string, unknown>,
            newOverrides as unknown as Record<string, unknown>,
        );
        if (changes.length > 0) {
            appendHistory({ at: new Date().toISOString(), source: "indicadores", changes });
        }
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

        const payable = postings.filter((p) => p.type === "payable");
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

    // Resolução dos dados da Operação Própria (Novoon CNPJ)
    const ownInputs: OwnOperationInputs = useMemo(() => {
        const initialNum = (val: number | null | undefined, fallback: number) => {
            if (val === undefined) return fallback;
            if (val === null) return 0;
            return Number.isFinite(Number(val)) ? Number(val) : 0;
        };

        return {
            bankBalance: initialNum(metricOverrides.bankBalance, currentBankBalance),
            containers: initialNum(metricOverrides.containers, totalContainersValue),
            stock: initialNum(metricOverrides.stock, totalStockValue),
            receivablesPending:
                metricOverrides.marketplaceReceivablesPending !== undefined
                    ? metricOverrides.marketplaceReceivablesPending
                    : SPEC_OWN_DEFAULTS.marketplaceReceivablesPending,
            receivablesAvailable:
                metricOverrides.marketplaceReceivablesAvailable !== undefined
                    ? metricOverrides.marketplaceReceivablesAvailable
                    : SPEC_OWN_DEFAULTS.marketplaceReceivablesAvailable,
            receivablesTotal: initialNum(
                metricOverrides.marketplaceReceivables ?? metricOverrides.futureReceivables,
                totalFutureReceivables,
            ),
            inmetros: initialNum(metricOverrides.inmetrosEmAndamento, SPEC_OWN_DEFAULTS.inmetrosEmAndamento),
            equipamentos: initialNum(
                metricOverrides.equipamentosEscritorio,
                SPEC_OWN_DEFAULTS.equipamentosEscritorio,
            ),
            devedoresSocio: initialNum(metricOverrides.devedoresSocio, 0),
            debtSocioAngelo: initialNum(metricOverrides.debtSocioAngelo, 0),
            debtFinimp: initialNum(metricOverrides.debtFinimp, 0),
            aporteHistorico: initialNum(
                metricOverrides.totalAporteHistorico,
                SPEC_OWN_DEFAULTS.totalAporteHistorico,
            ),
            lucroHistorico: initialNum(metricOverrides.lucroHistorico, SPEC_OWN_DEFAULTS.lucroHistorico),
        };
    }, [metricOverrides, currentBankBalance, totalContainersValue, totalStockValue, totalFutureReceivables]);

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

    return (
        <PageShell className="space-y-6">
            {/* 1. Header Executivo Consolidado */}
            <PageHeader
                title="Gestão Financeira"
                subtitle="Fluxo de caixa, tesouraria e patrimônio financeiro da operação."
                actions={
                    <div className="flex w-full items-center justify-end gap-2 flex-wrap sm:w-auto shrink-0">
                        {/* Seletor de Escopo Patrimonial */}
                        <div className="w-full sm:w-[220px]">
                            <Select
                                value={patrimonioScope}
                                onValueChange={(val: PatrimonioScope) => updateScopeAndPersist(val)}
                            >
                                <SelectTrigger size="sm" className="h-8 text-xs font-semibold shadow-2xs">
                                    <SelectValue placeholder="Selecione a operação" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="propria">🏢 Novoon Própria</SelectItem>
                                    <SelectItem value="animoshop">🔄 Novoon na AnimoShop</SelectItem>
                                    <SelectItem value="consolidado">🌐 Consolidado Global</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <Button
                            variant="outline"
                            size="action"
                            onClick={() => setIsAnimoshopModalOpen(true)}
                            className="w-full sm:w-auto shadow-2xs border-purple-500/30 text-purple-600 dark:text-purple-400 hover:bg-purple-500/10 gap-1.5"
                            title="Ajustar dados da carteira alocada na AnimoShop"
                        >
                            <Store className="w-3.5 h-3.5" />
                            <span>Carteira AnimoShop</span>
                        </Button>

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

                    {/* 2. Posição Patrimonial por Operação (Própria · AnimoShop · Consolidado) */}
                    <ConsolidatedPositionCard
                        view={currentPatrimonioView}
                        showBalances={showBalances}
                        onOpenDetails={() => setIsPatrimonioDetailsOpen(true)}
                        onEdit={() => {
                            if (patrimonioScope === "animoshop") {
                                setIsAnimoshopModalOpen(true);
                            } else {
                                setIsEditMetricsOpen(true);
                            }
                        }}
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
                defaultDevedoresSocio={ownInputs.devedoresSocio}
                defaultLucroHistorico={ownInputs.lucroHistorico}
                onSave={handleSaveMetrics}
                onReset={handleResetMetrics}
            />

            <EditAnimoshopPortfolioDialog
                isOpen={isAnimoshopModalOpen}
                onClose={() => setIsAnimoshopModalOpen(false)}
                portfolio={animoshopPortfolio}
                onSave={updateAnimoshopAndPersist}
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
