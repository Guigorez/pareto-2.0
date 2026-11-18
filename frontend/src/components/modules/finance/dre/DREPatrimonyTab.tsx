"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import {
    Scale,
    Store,
    Ship,
    Pencil,
    DollarSign,
    Eye,
    EyeOff,
    History,
    Landmark,
    ArrowUpRight,
    FileSpreadsheet,
} from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

import { useUserContext } from "@/context/UserContext";
import { usePostings } from "@/hooks/use-finance";
import { useInventory, useInventorySyncStatus } from "@/hooks/use-inventory";
import { getOperations } from "@/api/purchase";

import { Button, BareButton } from "@/components/ui/button";
import { TagBadge } from "@/components/ui/tag-badge";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { formatCurrency, cn } from "@/lib/utils";

import { ReconciliationStatus } from "@/components/modules/finance/ConsolidatedPositionCard";
import { ConsolidatedPositionDetailsDialog } from "@/components/modules/finance/ConsolidatedPositionDetailsDialog";
import { EditMetricsDialog } from "@/components/modules/finance/EditMetricsDialog";
import { EditAnimoshopPortfolioDialog } from "@/components/modules/finance/EditAnimoshopPortfolioDialog";
import { AdjustBalanceDialog } from "@/components/modules/finance/AdjustBalanceDialog";
import { ImportTransactionModal } from "@/components/modules/finance/ImportTransactionModal";

import {
    PATRIMONIO_UPDATED_EVENT,
    PATRIMONIO_SCOPE_LABELS,
    SPEC_ANIMOSHOP_PORTFOLIO,
    SPEC_OWN_DEFAULTS,
    loadPatrimonioStorage,
    savePatrimonioScope,
    saveMetricOverrides,
    saveAnimoshopPortfolio,
    savePatrimonioHistory,
    saveBankAccounts,
    computeAutoStockValue,
    computeAutoContainersValue,
    computeAutoFutureReceivables,
    buildOwnOperationInputs,
    computeOwnView,
    computeAnimoshopView,
    computeConsolidatedView,
    diffNumericRecords,
    type PatrimonioScope,
    type AnimoshopPortfolio,
    type PatrimonioHistoryEntry,
    type PatrimonioLine,
} from "@/lib/finance/patrimonio";
import { INITIAL_BANK_ACCOUNTS, type BankAccount, type MetricOverrides } from "@/types/finance";

const DOT_COLORS: Record<PatrimonioLine["color"], string> = {
    blue: "bg-blue-500",
    cyan: "bg-sky-400",
    amber: "bg-amber-400",
    emerald: "bg-emerald-500",
    purple: "bg-violet-500",
    rose: "bg-rose-500",
    neutral: "bg-zinc-400",
};

const BAR_COLORS: Record<PatrimonioLine["color"], string> = {
    blue: "bg-blue-500",
    cyan: "bg-sky-400",
    amber: "bg-amber-500",
    emerald: "bg-emerald-500",
    purple: "bg-violet-500",
    rose: "bg-rose-500",
    neutral: "bg-zinc-400",
};

function fmtSigned(value: number, showBalances: boolean) {
    if (!showBalances) return "R$ ••••••";
    const abs = formatCurrency(Math.abs(value));
    if (value < 0) return `-${abs}`;
    return abs;
}

export function DREPatrimonyTab() {
    const { activeCompanySlug } = useUserContext();
    const { data: postings } = usePostings({ limit: 1000 });
    const { data: inventoryItems } = useInventory(500);
    const { data: inventorySyncStatus } = useInventorySyncStatus();
    const { data: importOperations } = useQuery({
        queryKey: ["import-operations", activeCompanySlug],
        queryFn: () => getOperations(),
    });

    const [showBalances, setShowBalances] = useState(true);
    const [patrimonioScope, setPatrimonioScope] = useState<PatrimonioScope>("propria");
    const [animoshopPortfolio, setAnimoshopPortfolio] =
        useState<AnimoshopPortfolio>(SPEC_ANIMOSHOP_PORTFOLIO);
    const [patrimonioHistory, setPatrimonioHistory] = useState<PatrimonioHistoryEntry[]>([]);
    const [metricOverrides, setMetricOverrides] = useState<MetricOverrides>({});
    const [accounts, setAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);

    // Modals & dialogs
    const [isEditMetricsOpen, setIsEditMetricsOpen] = useState(false);
    const [isAnimoPortfolioOpen, setIsAnimoPortfolioOpen] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const [isAdjustBalanceOpen, setIsAdjustBalanceOpen] = useState(false);
    const [isDetailsOpen, setIsDetailsOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

    const syncFromStorage = useCallback(() => {
        const stored = loadPatrimonioStorage();
        setPatrimonioScope(stored.scope);
        setAnimoshopPortfolio(stored.animoshopPortfolio);
        setPatrimonioHistory(stored.history);
        setMetricOverrides(stored.metricOverrides);
        setAccounts(stored.accounts);
    }, []);

    useEffect(() => {
        const timerId = window.setTimeout(syncFromStorage, 0);
        window.addEventListener("storage", syncFromStorage);
        window.addEventListener(PATRIMONIO_UPDATED_EVENT, syncFromStorage);
        return () => {
            window.clearTimeout(timerId);
            window.removeEventListener("storage", syncFromStorage);
            window.removeEventListener(PATRIMONIO_UPDATED_EVENT, syncFromStorage);
        };
    }, [syncFromStorage]);

    // Auto bases matching /financeiro
    const totalStockValue = useMemo(
        () => computeAutoStockValue(inventorySyncStatus, inventoryItems),
        [inventorySyncStatus, inventoryItems],
    );
    const totalContainersValue = useMemo(
        () => computeAutoContainersValue(importOperations),
        [importOperations],
    );
    const totalFutureReceivables = useMemo(
        () => computeAutoFutureReceivables(postings),
        [postings],
    );
    const currentBankBalance = useMemo(
        () => accounts.reduce((acc, account) => acc + account.balance, 0),
        [accounts],
    );

    const ownInputs = useMemo(
        () =>
            buildOwnOperationInputs({
                metricOverrides,
                currentBankBalance,
                totalContainersValue,
                totalStockValue,
                totalFutureReceivables,
            }),
        [
            metricOverrides,
            currentBankBalance,
            totalContainersValue,
            totalStockValue,
            totalFutureReceivables,
        ],
    );

    const ownView = useMemo(() => computeOwnView(ownInputs), [ownInputs]);
    const animoView = useMemo(() => computeAnimoshopView(animoshopPortfolio), [animoshopPortfolio]);
    const consolidatedView = useMemo(
        () => computeConsolidatedView(ownView, animoView),
        [ownView, animoView],
    );

    const currentView = useMemo(() => {
        if (patrimonioScope === "animoshop") return animoView;
        if (patrimonioScope === "consolidado") return consolidatedView;
        return ownView;
    }, [patrimonioScope, ownView, animoView, consolidatedView]);

    const recordHistory = (
        source: PatrimonioHistoryEntry["source"],
        before: Record<string, unknown>,
        after: Record<string, unknown>,
    ) => {
        const changes = diffNumericRecords(before, after);
        if (changes.length === 0) return;
        const next = [{ at: new Date().toISOString(), source, changes }, ...patrimonioHistory].slice(0, 50);
        setPatrimonioHistory(next);
        savePatrimonioHistory(next);
    };

    const handleScopeChange = (val: PatrimonioScope) => {
        setPatrimonioScope(val);
        savePatrimonioScope(val);
    };

    const handleSaveMetrics = (overrides: MetricOverrides) => {
        recordHistory(
            "indicadores",
            metricOverrides as Record<string, unknown>,
            overrides as Record<string, unknown>,
        );
        setMetricOverrides(overrides);
        saveMetricOverrides(overrides);
    };

    const handleResetMetrics = () => {
        recordHistory("indicadores", metricOverrides as Record<string, unknown>, {});
        setMetricOverrides({});
        saveMetricOverrides({});
    };

    const handleSaveAnimoPortfolio = (next: AnimoshopPortfolio) => {
        recordHistory(
            "animoshop",
            animoshopPortfolio as unknown as Record<string, unknown>,
            next as unknown as Record<string, unknown>,
        );
        setAnimoshopPortfolio(next);
        saveAnimoshopPortfolio(next);
    };

    const handleSaveAccounts = (updated: BankAccount[]) => {
        setAccounts(updated);
        saveBankAccounts(updated);
    };

    const handleAdjustBalance = (newBalance: number) => {
        if (!selectedAccount) return;
        const updated = accounts.map((acc) =>
            acc.id === selectedAccount.id ? { ...acc, balance: newBalance } : acc,
        );
        handleSaveAccounts(updated);
    };

    const netEquity = currentView.totalAssets - currentView.totalLiabilities;
    const totalAssetsForBar = Math.max(currentView.totalAssets, 1);

    return (
        <div className="space-y-5">
            {/* Barra de Controle & Ações de Cálculo */}
            <div className="card-surface-elevated rounded-xl border border-[var(--surface-border)] bg-white dark:bg-[#131316] p-4 shadow-xs flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                        <Scale className="w-4 h-4 text-primary" />
                        <h2 className="text-sm font-semibold text-foreground">
                            Conciliação Patrimonial, Ajustes & Importações
                        </h2>
                        <TagBadge color="#10b981">
                            Sincronizado com Posição Consolidada
                        </TagBadge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Todos os ajustes de indicadores, carteira AnimoShop, saldos bancários e lançamentos SWIFT feitos aqui atualizam automaticamente o resumo em{" "}
                        <Link
                            href="/financeiro"
                            className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                        >
                            Financeiro <ArrowUpRight className="w-3 h-3" />
                        </Link>
                        .
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="w-[210px]">
                        <Select
                            value={patrimonioScope}
                            onValueChange={(val: PatrimonioScope) => handleScopeChange(val)}
                        >
                            <SelectTrigger size="sm" className="h-8 text-xs font-medium shadow-2xs">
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
                        size="sm"
                        onClick={() => setShowBalances(!showBalances)}
                    >
                        {showBalances ? (
                            <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                        ) : (
                            <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                        )}
                        <span className="hidden sm:inline">
                            {showBalances ? "Ocultar" : "Mostrar"}
                        </span>
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsAnimoPortfolioOpen(true)}
                    >
                        <Store className="w-3.5 h-3.5 text-violet-500" />
                        <span>Carteira AnimoShop</span>
                    </Button>

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsImportModalOpen(true)}
                    >
                        <Ship className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Lançar Importação (SWIFT)</span>
                    </Button>

                    <Button
                        size="sm"
                        onClick={() => setIsEditMetricsOpen(true)}
                    >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Indicadores</span>
                    </Button>
                </div>
            </div>

            {/* KPIs da Posição Patrimonial Selecionada */}
            <KpiGrid cols={4}>
                <KpiCard
                    title="Total de Ativos"
                    value={showBalances ? formatCurrency(currentView.totalAssets) : "R$ ••••••"}
                    subtitle={PATRIMONIO_SCOPE_LABELS[currentView.scope]}
                    icon={<Landmark className="w-4 h-4 text-emerald-500" />}
                />
                <KpiCard
                    title="Dívidas & Passivos"
                    value={showBalances ? formatCurrency(currentView.totalLiabilities) : "R$ ••••••"}
                    subtitle={
                        currentView.totalLiabilities === 0
                            ? "100% capital próprio"
                            : "Mútuo + FINIMP"
                    }
                    icon={<Scale className="w-4 h-4 text-rose-500" />}
                />
                <KpiCard
                    title="PL Esperado (Aporte + Res.)"
                    value={fmtSigned(currentView.expectedEquity, showBalances)}
                    subtitle="Patrimônio apurado esperado"
                    icon={<FileSpreadsheet className="w-4 h-4 text-primary" />}
                />
                <KpiCard
                    title="Diferença de Conciliação"
                    value={
                        showBalances
                            ? `${currentView.reconciliationDiff > 0 ? "+" : currentView.reconciliationDiff < 0 ? "-" : ""}${formatCurrency(Math.abs(currentView.reconciliationDiff))}`
                            : "R$ ••••••"
                    }
                    subtitle={
                        Math.abs(currentView.reconciliationDiff) < 1
                            ? "Conciliado"
                            : currentView.reconciliationDiff < 0
                            ? "Abaixo do PL esperado"
                            : "Acima do PL esperado"
                    }
                    badge={
                        <TagBadge
                            color={
                                Math.abs(currentView.reconciliationDiff) < 1
                                    ? "#10b981"
                                    : currentView.reconciliationDiff < 0
                                    ? "#ef4444"
                                    : "#6366f1"
                            }
                        >
                            {Math.abs(currentView.reconciliationDiff) < 1
                                ? "Zero"
                                : currentView.reconciliationDiff < 0
                                ? "Déficit"
                                : "Sobra"}
                        </TagBadge>
                    }
                />
            </KpiGrid>

            {/* Grid Principal: Conciliação Histórica + Contas Bancárias & Histórico */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Coluna Esquerda: Ativos, Passivos & Conciliação Histórica */}
                <div className="xl:col-span-7 card-surface-elevated rounded-xl border border-[var(--surface-border)] bg-white dark:bg-[#131316] p-5 sm:p-6 shadow-xs space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">
                                {PATRIMONIO_SCOPE_LABELS[currentView.scope]}
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Patrimônio líquido apurado: Ativos menos Passivos comparado ao capital aportado e resultado acumulado.
                            </p>
                        </div>
                        <div className="text-right">
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                Patrimônio líquido
                            </span>
                            <div className="text-xl font-bold font-mono tabular-nums text-foreground">
                                {showBalances ? formatCurrency(netEquity) : "R$ ••••••"}
                            </div>
                            <BareButton
                                onClick={() => setIsDetailsOpen(true)}
                                className="text-xs font-medium text-primary hover:underline mt-0.5"
                            >
                                Ver comparativo completo (3 escopos) ›
                            </BareButton>
                        </div>
                    </div>

                    {/* 1. Ativos Alocados */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                                1. Ativos Alocados
                            </span>
                            <span className="text-xs font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                                {showBalances ? formatCurrency(currentView.totalAssets) : "R$ ••••••"}
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            {currentView.assets.map((asset) => {
                                const pct = Math.max(
                                    0,
                                    Math.min(100, (asset.value / totalAssetsForBar) * 100),
                                );
                                return (
                                    <div key={asset.key} className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className={cn(
                                                        "w-2 h-2 rounded-full shrink-0",
                                                        DOT_COLORS[asset.color],
                                                    )}
                                                />
                                                <span className="text-foreground/90 truncate">
                                                    {asset.label}
                                                </span>
                                                {asset.hint && (
                                                    <TagBadge>
                                                        {asset.hint}
                                                    </TagBadge>
                                                )}
                                            </div>
                                            <span className="font-mono tabular-nums font-semibold text-foreground shrink-0">
                                                {showBalances
                                                    ? formatCurrency(asset.value)
                                                    : "R$ ••••••"}
                                            </span>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800/80 overflow-hidden">
                                            <div
                                                className={cn("h-full rounded-full", BAR_COLORS[asset.color])}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                        {asset.children && asset.children.length > 0 && (
                                            <div className="pl-4 border-l border-border/70 space-y-1 pt-0.5">
                                                {asset.children.map((ch) => (
                                                    <div
                                                        key={ch.label}
                                                        className="flex items-center justify-between text-[11px] text-muted-foreground"
                                                    >
                                                        <span>{ch.label}</span>
                                                        <span className="font-mono tabular-nums">
                                                            {fmtSigned(ch.value, showBalances)}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Passivos */}
                    {currentView.liabilities.length > 0 && (
                        <div className="border-t border-border/60 pt-4 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-muted-foreground uppercase tracking-wider">
                                    Dívidas & Passivos
                                </span>
                                <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                                    {showBalances
                                        ? `-${formatCurrency(currentView.totalLiabilities)}`
                                        : "R$ ••••••"}
                                </span>
                            </div>
                            {currentView.liabilities.map((l) => (
                                <div
                                    key={l.key}
                                    className="flex items-center justify-between text-xs text-muted-foreground"
                                >
                                    <span>{l.label}</span>
                                    <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                                        {showBalances ? `-${formatCurrency(l.value)}` : "R$ ••••••"}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* 2. Conciliação Histórica */}
                    <div className="border-t border-border/60 pt-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                                <Scale className="w-3.5 h-3.5" />
                                <span>2. Conciliação histórica</span>
                            </div>
                            <BareButton
                                onClick={() =>
                                    patrimonioScope === "animoshop"
                                        ? setIsAnimoPortfolioOpen(true)
                                        : setIsEditMetricsOpen(true)
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                            >
                                <Pencil className="w-3 h-3" />
                                <span>Ajustar cálculo</span>
                            </BareButton>
                        </div>

                        <div className="space-y-2 text-xs">
                            {currentView.equityLines.map((line) => (
                                <div key={line.key} className="space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-muted-foreground">{line.label}</span>
                                        <span
                                            className={cn(
                                                "font-mono tabular-nums font-semibold",
                                                line.value < 0
                                                    ? "text-rose-600 dark:text-rose-400"
                                                    : "text-foreground",
                                            )}
                                        >
                                            {fmtSigned(line.value, showBalances)}
                                        </span>
                                    </div>
                                    {line.children && line.children.length > 0 && (
                                        <div className="pl-4 border-l border-border/70 space-y-0.5">
                                            {line.children.map((ch) => (
                                                <div
                                                    key={ch.label}
                                                    className="flex items-center justify-between text-[11px] text-muted-foreground"
                                                >
                                                    <span>{ch.label}</span>
                                                    <span className="font-mono tabular-nums">
                                                        {fmtSigned(ch.value, showBalances)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}

                            <div className="flex items-center justify-between pt-2 border-t border-border/50 font-semibold text-foreground">
                                <span>(=) PL Esperado</span>
                                <span className="font-mono tabular-nums">
                                    {fmtSigned(currentView.expectedEquity, showBalances)}
                                </span>
                            </div>
                        </div>

                        <ReconciliationStatus
                            diff={currentView.reconciliationDiff}
                            showBalances={showBalances}
                        />
                    </div>
                </div>

                {/* Coluna Direita: Contas Bancárias (Ajuste de Saldo / SWIFT) & Histórico */}
                <div className="xl:col-span-5 space-y-5">
                    {/* Ajuste de Saldos Bancários & SWIFT */}
                    <div className="card-surface-elevated rounded-xl border border-[var(--surface-border)] bg-white dark:bg-[#131316] p-5 shadow-xs space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-semibold text-foreground">
                                    Contas Bancárias & Disponibilidade
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Ajuste manual de saldos e registro de câmbio / importação SWIFT.
                                </p>
                            </div>
                            <span className="text-xs font-bold font-mono tabular-nums text-foreground">
                                {showBalances ? formatCurrency(currentBankBalance) : "R$ ••••••"}
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            {accounts.map((acc) => (
                                <div
                                    key={acc.id}
                                    className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/20 px-3.5 py-2.5"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                                style={{ backgroundColor: acc.color }}
                                            />
                                            <span className="text-xs font-semibold text-foreground truncate">
                                                {acc.bankName}
                                            </span>
                                            {acc.description && (
                                                <span className="text-[11px] text-muted-foreground truncate">
                                                    · {acc.description}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs font-mono tabular-nums font-bold text-foreground mt-0.5 pl-4">
                                            {showBalances ? formatCurrency(acc.balance) : "R$ ••••••"}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-[11px] px-2.5"
                                            onClick={() => {
                                                setSelectedAccount(acc);
                                                setIsAdjustBalanceOpen(true);
                                            }}
                                        >
                                            <DollarSign className="w-3 h-3 text-emerald-500" />
                                            <span>Ajustar</span>
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-[11px] px-2.5"
                                            onClick={() => setIsImportModalOpen(true)}
                                        >
                                            <Ship className="w-3 h-3 text-indigo-500" />
                                            <span>Importação</span>
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Histórico de Alterações Manuais */}
                    <div className="card-surface-elevated rounded-xl border border-[var(--surface-border)] bg-white dark:bg-[#131316] p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <History className="w-4 h-4 text-muted-foreground" />
                                <h3 className="text-sm font-semibold text-foreground">
                                    Histórico de Alterações Manuais
                                </h3>
                            </div>
                            <TagBadge>
                                {patrimonioHistory.length} registro{patrimonioHistory.length === 1 ? "" : "s"}
                            </TagBadge>
                        </div>

                        {patrimonioHistory.length === 0 ? (
                            <p className="text-xs text-muted-foreground py-3">
                                Nenhuma alteração manual registrada ainda. Ao editar indicadores ou a carteira AnimoShop, os deltas ficam auditados aqui.
                            </p>
                        ) : (
                            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                                {patrimonioHistory.slice(0, 12).map((entry, idx) => (
                                    <div
                                        key={`${entry.at}-${idx}`}
                                        className="rounded-lg border border-border/60 bg-muted/20 p-2.5 space-y-1.5"
                                    >
                                        <div className="flex items-center justify-between text-[11px]">
                                            <TagBadge
                                                color={entry.source === "animoshop" ? "#6366f1" : undefined}
                                            >
                                                {entry.source === "animoshop"
                                                    ? "Carteira AnimoShop"
                                                    : "Indicadores Próprios"}
                                            </TagBadge>
                                            <span className="text-muted-foreground font-mono">
                                                {format(new Date(entry.at), "dd/MM HH:mm", { locale: ptBR })}
                                            </span>
                                        </div>
                                        <div className="space-y-0.5">
                                            {entry.changes.map((c) => (
                                                <div
                                                    key={c.field}
                                                    className="flex items-center justify-between gap-2 text-[11px]"
                                                >
                                                    <span className="text-muted-foreground truncate">
                                                        {c.field}
                                                    </span>
                                                    <span className="font-mono tabular-nums text-foreground shrink-0">
                                                        {c.from !== null ? formatCurrency(c.from) : "Auto"} →{" "}
                                                        {c.to !== null ? formatCurrency(c.to) : "Zerado"}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Modais de Edição, Ajuste, SWIFT e Comparativo */}
            <EditMetricsDialog
                isOpen={isEditMetricsOpen}
                onClose={() => setIsEditMetricsOpen(false)}
                metricOverrides={metricOverrides}
                currentBankBalance={currentBankBalance}
                totalMarketplaceReceivables={totalFutureReceivables}
                totalStockValue={totalStockValue}
                totalContainersValue={totalContainersValue}
                defaultDevedoresSocio={0}
                defaultLucroHistorico={SPEC_OWN_DEFAULTS.lucroHistorico}
                onSave={handleSaveMetrics}
                onReset={handleResetMetrics}
            />

            <EditAnimoshopPortfolioDialog
                isOpen={isAnimoPortfolioOpen}
                onClose={() => setIsAnimoPortfolioOpen(false)}
                portfolio={animoshopPortfolio}
                onSave={handleSaveAnimoPortfolio}
            />

            <AdjustBalanceDialog
                isOpen={isAdjustBalanceOpen}
                account={selectedAccount}
                onClose={() => setIsAdjustBalanceOpen(false)}
                onSave={handleAdjustBalance}
            />

            <ImportTransactionModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
                accounts={accounts}
                onUpdateAccounts={handleSaveAccounts}
            />

            <ConsolidatedPositionDetailsDialog
                isOpen={isDetailsOpen}
                onClose={() => setIsDetailsOpen(false)}
                own={ownView}
                animo={animoView}
                consolidated={consolidatedView}
                history={patrimonioHistory}
                showBalances={showBalances}
            />
        </div>
    );
}
