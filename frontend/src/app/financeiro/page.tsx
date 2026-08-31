"use client";

import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePostings } from "@/hooks/use-finance";
import { useInventory } from "@/hooks/use-inventory";
import { useQuery } from "@tanstack/react-query";
import { getOperations, ImportOperation } from "@/api/purchase";
import { 
    Eye, 
    EyeOff, 
    ArrowDownRight, 
    ArrowUpRight, 
    Plus, 
    Edit2, 
    DollarSign, 
    Trash2, 
    Pencil, 
    RotateCcw,
    Landmark,
    TrendingUp,
    CreditCard,
    ReceiptText,
    Search,
    X,
    ArrowRight,
    Filter,
    ChevronRight,
    ChevronLeft,
    CheckCircle2,
    Clock,
    AlertCircle,
    Layers
} from "lucide-react";
import { 
    BarChart, 
    Bar, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    ResponsiveContainer, 
    Tooltip as RechartsTooltip 
} from "recharts";
import { format, parseISO, subMonths, isBefore, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
};

interface BankAccount {
  id: number;
  bankId?: string;
  bankName: string;
  accountNumber: string;
  balance: number;
  color: string;
  logo: string;
  logoUrl?: string;
  brand: string;
  description?: string;
}

interface MetricOverrides {
  bankBalance?: number | null;
  futureReceivables?: number | null;
  overdueReceivables?: number | null;
  stock?: number | null;
  containers?: number | null;
}

const AVAILABLE_BANKS = [
    { id: 'santander', name: 'Santander', color: '#c00000', logo: 'S', logoUrl: '/logos/santander.svg' },
    { id: 'caixa', name: 'Caixa Econômica', color: '#004f93', logo: 'CEF', logoUrl: '/logos/caixa.svg' },
    { id: 'nubank', name: 'Nubank', color: '#7706a5', logo: 'NU', logoUrl: '/logos/nubank.svg' },
    { id: 'itau', name: 'Itaú', color: '#e05900', logo: 'I', logoUrl: '' },
    { id: 'bradesco', name: 'Bradesco', color: '#b30829', logo: 'B', logoUrl: '' },
    { id: 'inter', name: 'Banco Inter', color: '#ea6400', logo: 'IN', logoUrl: '' },
    { id: 'c6', name: 'C6 Bank', color: '#1f1f1f', logo: 'C6', logoUrl: '' },
    { id: 'bb', name: 'Banco do Brasil', color: '#002f73', logo: 'BB', logoUrl: '' },
    { id: 'btg', name: 'BTG Pactual', color: '#0f2033', logo: 'BTG', logoUrl: '' },
    { id: 'sicoob', name: 'Sicoob', color: '#003641', logo: 'SCB', logoUrl: '' },
    { id: 'sicredi', name: 'Sicredi', color: '#006837', logo: 'SIC', logoUrl: '' },
];

const INITIAL_BANK_ACCOUNTS: BankAccount[] = [
  { id: 1, bankId: 'santander', bankName: 'Santander', accountNumber: '•••• •••• •••• 7788', balance: 180000, color: '#c00000', logo: '', logoUrl: '/logos/santander.svg', brand: 'Mastercard', description: 'Conta Matriz' },
  { id: 2, bankId: 'caixa', bankName: 'Caixa Econômica', accountNumber: '•••• •••• •••• 9876', balance: 15000, color: '#004f93', logo: '', logoUrl: '/logos/caixa.svg', brand: 'Elo', description: 'Reserva Operacional' },
];

const CONTAINER_ACTIVE_STATUSES = ['fabricacao', 'estufagem', 'embarcado', 'transporte', 'aduana'];

interface ChartPayloadItem {
    dataKey?: string | number;
    value?: number | string;
}

interface CustomChartTooltipProps {
    active?: boolean;
    payload?: ChartPayloadItem[];
    label?: string;
}

function CustomChartTooltip({ active, payload, label }: CustomChartTooltipProps) {
    if (active && payload && payload.length) {
        const inc = Number(payload.find(p => p.dataKey === "receitas")?.value || 0);
        const exp = Number(payload.find(p => p.dataKey === "despesas")?.value || 0);
        return (
            <div className="bg-card border border-border text-foreground p-3 rounded-lg shadow-md text-xs space-y-2 min-w-[170px]">
                <p className="font-bold text-muted-foreground border-b border-border pb-1 text-[10px] uppercase tracking-wider">{label}</p>
                <div className="flex justify-between items-center gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white inline-block" /> Receitas:
                    </span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(inc)}</span>
                </div>
                <div className="flex justify-between items-center gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                        <span className="w-2 h-2 rounded-full bg-zinc-300 dark:bg-zinc-600 inline-block" /> Despesas:
                    </span>
                    <span className="font-mono font-bold text-rose-600 dark:text-rose-400">{formatCurrency(exp)}</span>
                </div>
            </div>
        );
    }
    return null;
}

function GrowthBadge({ deltaPct, inverse = false }: { deltaPct: number; inverse?: boolean }) {
    const isZero = Math.abs(deltaPct) < 0.01;
    const isPositive = deltaPct > 0;
    const isGood = inverse ? !isPositive : isPositive;

    if (isZero) {
        return (
            <span className="inline-flex items-center text-[10px] font-bold text-muted-foreground bg-muted/40 px-1.5 py-0.5 rounded-md border border-border" title="Comparado ao mês anterior">
                0.0%
            </span>
        );
    }

    if (isGood) {
        return (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/40" title={`${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}% vs. mês anterior`}>
                <ArrowUpRight className="w-3 h-3" />
                {deltaPct >= 0 ? '+' : ''}{deltaPct.toFixed(1)}%
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded-md border border-rose-200/60 dark:border-rose-800/40" title={`${deltaPct >= 0 ? '+' : ''}${deltaPct.toFixed(1)}% vs. mês anterior`}>
            <ArrowDownRight className="w-3 h-3" />
            {deltaPct >= 0 ? '+' : ''}{deltaPct.toFixed(1)}%
        </span>
    );
}

/* ── Realistic Card Subcomponents ── */

function RealisticEmvChip() {
    return (
        <div className="relative w-10 h-7.5 rounded-[5px] bg-gradient-to-br from-[#f8e79b] via-[#e5b342] to-[#ab7c1c] p-[1.5px] shadow-[0_2px_4px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.7)] border border-[#a47619] shrink-0">
            <div className="w-full h-full rounded-[3px] border border-[#835c0d]/50 relative overflow-hidden flex flex-col justify-between bg-gradient-to-tr from-[#d49e29]/40 to-[#ffefa8]/40">
                {/* Horizontal dividing line */}
                <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-[#75530b]/60 shadow-[0_0.5px_0_rgba(255,255,255,0.3)]" />
                {/* Vertical left and right lines */}
                <div className="absolute left-[30%] top-0 bottom-0 w-[1px] bg-[#75530b]/60 shadow-[0.5px_0_0_rgba(255,255,255,0.3)]" />
                <div className="absolute right-[30%] top-0 bottom-0 w-[1px] bg-[#75530b]/60 shadow-[0.5px_0_0_rgba(255,255,255,0.3)]" />
                {/* Center contact pad */}
                <div className="absolute left-[30%] right-[30%] top-[25%] bottom-[25%] rounded-[2px] border border-[#75530b]/60 bg-gradient-to-br from-[#ffe594]/60 to-[#bf8a20]/60" />
            </div>
        </div>
    );
}

function ContactlessWaveIcon({ className = "w-4 h-4 text-white/80" }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={className}>
            <path d="M8.5 16.5a6 6 0 0 1 0-9" />
            <path d="M12 19a10 10 0 0 0 0-14" />
            <path d="M15.5 21.5a14 14 0 0 0 0-19" />
        </svg>
    );
}

function CardBrandBadge({ brand }: { brand?: string }) {
    const b = (brand || "mastercard").toLowerCase();

    if (b.includes("visa")) {
        return (
            <div className="flex items-center">
                <Image 
                    src="/logos/visa.svg" 
                    alt="Visa" 
                    width={48} 
                    height={20} 
                    unoptimized 
                    className="h-4.5 w-auto object-contain brightness-0 invert drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" 
                />
            </div>
        );
    }

    if (b.includes("elo")) {
        return (
            <div className="flex items-center">
                <Image 
                    src="/logos/elo.svg" 
                    alt="Elo" 
                    width={36} 
                    height={36} 
                    unoptimized 
                    className="h-6 w-auto object-contain rounded-[4px] drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]" 
                />
            </div>
        );
    }

    // Default: Official Mastercard SVG Logo from /logos/mastercard.svg
    return (
        <div className="flex items-center">
            <Image 
                src="/logos/mastercard.svg" 
                alt="Mastercard" 
                width={48} 
                height={34} 
                unoptimized 
                className="h-7 w-auto object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.6)]" 
            />
        </div>
    );
}

export default function FinanceDashboardPage() {
    const { data: postings, isLoading } = usePostings({ limit: 1000 });
    const { data: inventoryItems } = useInventory(500);
    const { data: importOperations } = useQuery({
        queryKey: ['import-operations'],
        queryFn: () => getOperations(),
    });

    const [showBalances, setShowBalances] = useState(true);
    const [transactionSearch, setTransactionSearch] = useState("");
    const [transactionStatusFilter, setTransactionStatusFilter] = useState<string>("all");
    const [selectedPeriod, setSelectedPeriod] = useState<"6m" | "12m" | "this_year">("6m");
    const [activeAccountIdx, setActiveAccountIdx] = useState(0);

    // Dialog states
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isAdjustOpen, setIsAdjustOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isEditMetricsOpen, setIsEditMetricsOpen] = useState(false);
    const [isPatrimonioDetailsOpen, setIsPatrimonioDetailsOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

    // Form states
    const [formData, setFormData] = useState<Partial<BankAccount>>({});
    const [metricsForm, setMetricsForm] = useState({
        bankBalance: '',
        futureReceivables: '',
        overdueReceivables: '',
        stock: '',
        containers: '',
    });

    // Accounts & Overrides
    const [accounts, setAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);
    const [metricOverrides, setMetricOverrides] = useState<MetricOverrides>({});

    useEffect(() => {
        try {
            const savedOverrides = localStorage.getItem("financeiro_metric_overrides");
            if (savedOverrides) {
                setMetricOverrides(JSON.parse(savedOverrides));
            }
            const savedAccounts = localStorage.getItem("financeiro_bank_accounts");
            if (savedAccounts) {
                const parsedAccounts: BankAccount[] = JSON.parse(savedAccounts);
                // Upgrade any legacy .png logoUrl to new crisp .svg from /logos/
                const upgradedAccounts = parsedAccounts.map(acc => {
                    const match = AVAILABLE_BANKS.find(b => b.id === acc.bankId);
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

    // Calculate Stock & Containers values
    const totalStockValue = useMemo(() => {
        return (inventoryItems ?? []).reduce((acc, item) => acc + (item.quantity * item.cost_price), 0);
    }, [inventoryItems]);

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

        const receivable = postings.filter(p => p.type === 'receivable');

        postings.forEach(p => {
            const dateStr = p.due_date || p.created_at;
            if (!dateStr) return;
            const itemMonth = dateStr.substring(0, 7);

            if (p.type === 'receivable') {
                if (itemMonth === currentMonthKey) currentMonthIncome += p.amount;
                if (itemMonth === prevMonthKey) prevMonthIncome += p.amount;
            } else if (p.type === 'payable') {
                if (itemMonth === currentMonthKey) currentMonthExpense += p.amount;
                if (itemMonth === prevMonthKey) prevMonthExpense += p.amount;
            }
        });

        const pendingReceivables = receivable.filter(p => p.status === 'pending');
        const futureReceivable = pendingReceivables.filter(p => {
            if (!p.due_date) return true;
            const dueDate = new Date(p.due_date + "T00:00:00");
            return !isNaN(dueDate.getTime()) && dueDate.getTime() >= today.getTime();
        });
        const overdueReceivable = pendingReceivables.filter(p => {
            if (!p.due_date) return false;
            const dueDate = new Date(p.due_date + "T00:00:00");
            return !isNaN(dueDate.getTime()) && dueDate.getTime() < today.getTime();
        });

        const totalFutureReceivables = futureReceivable.reduce((acc, p) => acc + p.amount, 0);
        const totalOverdueReceivables = overdueReceivable.reduce((acc, p) => acc + p.amount, 0);

        const incomeDeltaPct = prevMonthIncome > 0 
            ? ((currentMonthIncome - prevMonthIncome) / prevMonthIncome) * 100 
            : currentMonthIncome > 0 ? 100 : 0;

        const expenseDeltaPct = prevMonthExpense > 0 
            ? ((currentMonthExpense - prevMonthExpense) / prevMonthExpense) * 100 
            : currentMonthExpense > 0 ? 100 : 0;

        let monthsCount = 6;
        if (selectedPeriod === "12m") monthsCount = 12;
        if (selectedPeriod === "this_year") monthsCount = today.getMonth() + 1;

        const cashFlowMap = new Map<string, { month: string, rawMonth: string, receitas: number, despesas: number }>();
        for (let i = monthsCount - 1; i >= 0; i--) {
            const date = subMonths(today, i);
            const key = format(date, 'yyyy-MM');
            const label = format(date, 'MMM', { locale: ptBR });
            cashFlowMap.set(key, { 
                month: label.charAt(0).toUpperCase() + label.slice(1), 
                rawMonth: key, 
                receitas: 0, 
                despesas: 0 
            });
        }

        postings.forEach(p => {
            const dateStr = p.due_date || p.created_at;
            if (!dateStr) return;
            const key = dateStr.substring(0, 7);
            if (cashFlowMap.has(key)) {
                const item = cashFlowMap.get(key)!;
                if (p.type === 'receivable') {
                    item.receitas += p.amount;
                } else {
                    item.despesas += p.amount;
                }
            }
        });

        const cashFlowData = Array.from(cashFlowMap.values());

        const sortedPostings = [...postings].sort((a, b) => {
            const dateA = new Date(a.due_date || a.created_at).getTime();
            const dateB = new Date(b.due_date || b.created_at).getTime();
            return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
        });

        const recentTransactions = sortedPostings.slice(0, 50).map(p => {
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
                rawDate: dateStr
            };
        });

        const urgentPostings = postings.filter(p => {
            if (p.status === "paid" || !p.due_date) return false;
            const d = new Date(p.due_date + "T00:00:00");
            return !isNaN(d.getTime()) && (isBefore(d, today) || isToday(d));
        }).slice(0, 4);

        const latestPaidPostings = postings
            .filter(p => p.status === "paid")
            .sort((a, b) => {
                const dateA = new Date(a.payment_date || a.updated_at || a.created_at).getTime();
                const dateB = new Date(b.payment_date || b.updated_at || b.created_at).getTime();
                return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
            })
            .slice(0, 4);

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
            urgentPostings,
            latestPaidPostings
        };
    }, [postings, selectedPeriod]);

    if (isLoading || !stats) {
        return (
            <div className="min-h-dvh bg-white flex items-center justify-center p-4 sm:p-6">
                <div className="animate-pulse flex flex-col items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-zinc-900 flex items-center justify-center text-white font-bold text-sm shadow-2xs">
                        <Landmark className="w-5 h-5 animate-spin" />
                    </div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                        Carregando painel financeiro & tesouraria...
                    </p>
                </div>
            </div>
        );
    }

    const {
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
        urgentPostings,
        latestPaidPostings
    } = stats;

    const finalBankBalance = metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null 
        ? metricOverrides.bankBalance 
        : currentBankBalance;

    const finalFutureReceivables = metricOverrides.futureReceivables !== undefined && metricOverrides.futureReceivables !== null 
        ? metricOverrides.futureReceivables 
        : totalFutureReceivables;

    const finalOverdueReceivables = metricOverrides.overdueReceivables !== undefined && metricOverrides.overdueReceivables !== null 
        ? metricOverrides.overdueReceivables 
        : totalOverdueReceivables;

    const finalStockValue = metricOverrides.stock !== undefined && metricOverrides.stock !== null 
        ? metricOverrides.stock 
        : totalStockValue;

    const finalContainersValue = metricOverrides.containers !== undefined && metricOverrides.containers !== null 
        ? metricOverrides.containers 
        : totalContainersValue;

    const capitalLiquido = finalBankBalance;
    const patrimonioTotal = finalBankBalance + finalFutureReceivables + finalOverdueReceivables + finalStockValue + finalContainersValue;

    const totalCashFlowInflow = cashFlowData.reduce((acc, c) => acc + c.receitas, 0);

    const currentAccount = accounts[activeAccountIdx] || accounts[0] || INITIAL_BANK_ACCOUNTS[0];

    const filteredTransactions = recentTransactions.filter(tx => {
        const matchesQuery = !transactionSearch.trim() || 
            tx.title.toLowerCase().includes(transactionSearch.toLowerCase()) ||
            tx.beneficiary.toLowerCase().includes(transactionSearch.toLowerCase()) ||
            tx.category.toLowerCase().includes(transactionSearch.toLowerCase());

        if (!matchesQuery) return false;

        if (transactionStatusFilter === "all") return true;
        if (transactionStatusFilter === "in") return tx.type === "receivable";
        if (transactionStatusFilter === "out") return tx.type === "payable";
        if (transactionStatusFilter === "paid") return tx.status === "paid";
        if (transactionStatusFilter === "pending") return tx.status === "pending";
        if (transactionStatusFilter === "overdue") return tx.status === "overdue";

        return true;
    });

    const handleAddAccount = () => {
        const selectedBank = AVAILABLE_BANKS.find(b => b.id === formData.bankId);
        if (!selectedBank) return;

        const newAccount: BankAccount = {
            id: Date.now(),
            bankId: selectedBank.id,
            bankName: selectedBank.name,
            accountNumber: formData.accountNumber || '•••• •••• •••• 0000',
            balance: Number(formData.balance) || 0,
            color: selectedBank.color,
            logo: selectedBank.logo,
            logoUrl: selectedBank.logoUrl,
            brand: formData.brand || 'Mastercard',
            description: formData.description,
        };
        const updated = [...accounts, newAccount];
        updateAccountsAndPersist(updated);
        setActiveAccountIdx(updated.length - 1);
        setIsAddOpen(false);
        setFormData({});
    };

    const handleEditAccount = () => {
        if (!selectedAccount) return;
        const selectedBank = AVAILABLE_BANKS.find(b => b.id === formData.bankId);
        
        const updatedData = {
            ...(selectedBank ? {
                bankId: selectedBank.id,
                bankName: selectedBank.name,
                color: selectedBank.color,
                logo: selectedBank.logo,
                logoUrl: selectedBank.logoUrl,
            } : {}),
            accountNumber: formData.accountNumber || selectedAccount.accountNumber || '•••• •••• •••• 0000',
            brand: formData.brand || selectedAccount.brand || 'Mastercard',
            description: formData.description,
            ...(formData.balance !== undefined && !isNaN(Number(formData.balance)) ? { balance: Number(formData.balance) } : {}),
        };

        const updated = accounts.map(acc => acc.id === selectedAccount.id ? { ...acc, ...updatedData } : acc);
        updateAccountsAndPersist(updated);
        setIsEditOpen(false);
    };

    const handleAdjustBalance = () => {
        if (!selectedAccount) return;
        const newBal = formData.balance !== undefined && !isNaN(Number(formData.balance)) ? Number(formData.balance) : 0;
        const updated = accounts.map(acc => acc.id === selectedAccount.id ? { ...acc, balance: newBal } : acc);
        updateAccountsAndPersist(updated);
        setIsAdjustOpen(false);
    };

    const handleDeleteAccount = () => {
        if (!selectedAccount) return;
        const updated = accounts.filter(acc => acc.id !== selectedAccount.id);
        updateAccountsAndPersist(updated);
        setActiveAccountIdx(0);
        setIsDeleteOpen(false);
    };

    const openEdit = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setFormData({ ...acc, bankId: acc.bankId || '' });
        setIsEditOpen(true);
    };

    const openAdjust = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setFormData({ balance: acc.balance });
        setIsAdjustOpen(true);
    };

    const openDelete = (acc: BankAccount) => {
        setSelectedAccount(acc);
        setIsDeleteOpen(true);
    };

    const openEditMetrics = () => {
        setMetricsForm({
            bankBalance: metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null 
                ? String(metricOverrides.bankBalance) 
                : String(currentBankBalance),
            futureReceivables: metricOverrides.futureReceivables !== undefined && metricOverrides.futureReceivables !== null 
                ? String(metricOverrides.futureReceivables) 
                : String(totalFutureReceivables),
            overdueReceivables: metricOverrides.overdueReceivables !== undefined && metricOverrides.overdueReceivables !== null 
                ? String(metricOverrides.overdueReceivables) 
                : String(totalOverdueReceivables),
            stock: metricOverrides.stock !== undefined && metricOverrides.stock !== null 
                ? String(metricOverrides.stock) 
                : String(totalStockValue),
            containers: metricOverrides.containers !== undefined && metricOverrides.containers !== null 
                ? String(metricOverrides.containers) 
                : String(totalContainersValue),
        });
        setIsEditMetricsOpen(true);
    };

    const handleSaveMetrics = () => {
        const newOverrides: MetricOverrides = {
            bankBalance: metricsForm.bankBalance !== '' ? Number(metricsForm.bankBalance) : null,
            futureReceivables: metricsForm.futureReceivables !== '' ? Number(metricsForm.futureReceivables) : null,
            overdueReceivables: metricsForm.overdueReceivables !== '' ? Number(metricsForm.overdueReceivables) : null,
            stock: metricsForm.stock !== '' ? Number(metricsForm.stock) : null,
            containers: metricsForm.containers !== '' ? Number(metricsForm.containers) : null,
        };
        updateOverridesAndPersist(newOverrides);
        setIsEditMetricsOpen(false);
    };

    const handleResetMetrics = () => {
        updateOverridesAndPersist({});
        setIsEditMetricsOpen(false);
    };

    return (
        <div className="min-h-dvh bg-white text-foreground p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
            
            {/* ── 1. Top Header Executivo ── */}
            <div className="bg-card border border-border rounded-lg p-4 shadow-2xs sm:p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-lg font-bold tracking-tight text-foreground font-display sm:text-xl">
                                Gestão Financeira & Tesouraria
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center gap-1.5 shadow-2xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                CONSOLIDADO AO VIVO
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                            Controle patrimonial global, liquidez imediata, contas bancárias, fluxo de caixa e conciliações.
                        </p>
                    </div>

                    {/* Top Action Controls */}
                    <div className="flex w-full items-center justify-end gap-2 flex-wrap sm:w-auto shrink-0">
                        <Button 
                            variant="outline"
                            size="touch"
                            onClick={openEditMetrics}
                            className="h-11 flex-1 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1.5 cursor-pointer sm:h-8 sm:flex-none"
                        >
                            <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Indicadores</span>
                        </Button>

                        <Button 
                            variant="outline"
                            size="touch"
                            onClick={() => setShowBalances(!showBalances)}
                            className="h-11 flex-1 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1.5 cursor-pointer sm:h-8 sm:flex-none"
                        >
                            {showBalances ? <EyeOff className="w-3.5 h-3.5 text-muted-foreground" /> : <Eye className="w-3.5 h-3.5 text-muted-foreground" />}
                            <span>{showBalances ? 'Ocultar Valores' : 'Exibir Valores'}</span>
                        </Button>

                        <Button 
                            onClick={() => { setFormData({}); setIsAddOpen(true); }}
                            className="h-11 flex-1 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1.5 cursor-pointer sm:h-8 sm:flex-none"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Conta</span>
                        </Button>
                    </div>
                </div>
            </div>

            {/* ── 2. Main 2-Column Grid Layout (70% Left / 30% Right) ── */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 items-start">
                
                {/* ═════════════════════════════════════════════════════════════════════
                   LEFT MAIN COLUMN (~70% width: Span 8 on LG/XL)
                   ═════════════════════════════════════════════════════════════════════ */}
                <div className="lg:col-span-8 space-y-6">
                    
                    {/* ── A. Top 3 Executive KPI Cards Banner (Pareto Standard Style) ── */}
                    <div className="grid grid-cols-2 gap-3 w-full items-stretch sm:grid-cols-3 sm:gap-3.5">
                        
                        {/* Card 1: Receitas do Mês */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                                <span className="text-xs font-medium text-muted-foreground">Receitas do Mês</span>
                                <GrowthBadge deltaPct={incomeDeltaPct} />
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between">
                                <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                    {showBalances ? formatCurrency(currentMonthIncome) : 'R$ ••••••••'}
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    Mês anterior: {showBalances ? formatCurrency(prevMonthIncome) : '••••'}
                                </p>
                            </div>
                        </div>

                        {/* Card 2: Despesas do Mês */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                                <span className="text-xs font-medium text-muted-foreground">Despesas do Mês</span>
                                <GrowthBadge deltaPct={expenseDeltaPct} inverse />
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between">
                                <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                    {showBalances ? formatCurrency(currentMonthExpense) : 'R$ ••••••••'}
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    Mês anterior: {showBalances ? formatCurrency(prevMonthExpense) : '••••'}
                                </p>
                            </div>
                        </div>

                        {/* Card 3: Disponibilidade Líquida */}
                        <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                            <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                                <span className="text-xs font-medium text-muted-foreground">Disponibilidade Líquida</span>
                                <button 
                                    onClick={() => setIsPatrimonioDetailsOpen(true)}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground bg-muted/40 hover:text-foreground px-1.5 py-0.5 rounded-md border border-border transition-colors cursor-pointer"
                                    title="Ver detalhes dos 5 Pilares de Patrimônio"
                                >
                                    <span>5 Pilares</span>
                                    <ChevronRight className="w-3 h-3" />
                                </button>
                            </div>
                            <div className="p-4 flex-1 flex flex-col justify-between">
                                <div className="break-words text-xl font-bold tracking-tight text-foreground font-display tabular-nums sm:text-2xl">
                                    {showBalances ? formatCurrency(capitalLiquido) : 'R$ ••••••••'}
                                </div>
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    Patrimônio Global: {showBalances ? formatCurrency(patrimonioTotal) : '••••'}
                                </p>
                            </div>
                        </div>

                    </div>

                    {/* ── B. Earning & Cash Flow Chart Card ── */}
                    <div className="bg-card border border-border rounded-lg p-5 shadow-2xs space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="text-sm font-bold text-foreground font-display flex items-center gap-2">
                                        <TrendingUp className="w-4 h-4 text-emerald-600" />
                                        <span>Fluxo de Caixa Operacional</span>
                                    </h2>
                                    <span className="text-xs text-muted-foreground">
                                        ({selectedPeriod === "6m" ? "Últimos 6 meses" : selectedPeriod === "12m" ? "Últimos 12 meses" : "Ano Atual"})
                                    </span>
                                </div>
                                <div className="text-2xl font-bold font-display tracking-tight text-foreground mt-1 tabular-nums">
                                    {showBalances ? formatCurrency(totalCashFlowInflow) : 'R$ ••••••••'}
                                    <span className="text-xs font-normal text-muted-foreground ml-2">total de entradas no período</span>
                                </div>
                            </div>

                            {/* Chart Controls & Legend */}
                            <div className="flex items-center gap-3 flex-wrap">
                                <div className="flex items-center gap-3 text-xs">
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-sm bg-zinc-900 dark:bg-white inline-block" />
                                        <span className="text-muted-foreground font-medium">Receitas</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-sm bg-zinc-300 dark:bg-zinc-700 inline-block" />
                                        <span className="text-muted-foreground font-medium">Despesas</span>
                                    </div>
                                </div>

                                <Select value={selectedPeriod} onValueChange={(val: "6m" | "12m" | "this_year") => setSelectedPeriod(val)}>
                                    <SelectTrigger className="h-8 text-xs bg-background border-border shadow-2xs w-[130px] rounded-lg font-medium">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-card border-border shadow-md rounded-lg text-xs">
                                        <SelectItem value="6m">6 Meses</SelectItem>
                                        <SelectItem value="12m">12 Meses</SelectItem>
                                        <SelectItem value="this_year">Este Ano</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Recharts Bar Chart */}
                        <div className="h-[220px] w-full pt-2 sm:h-[260px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={cashFlowData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }} barGap={6}>
                                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" opacity={0.6} />
                                    <XAxis 
                                        dataKey="month" 
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} 
                                        dy={8} 
                                    />
                                    <YAxis 
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} 
                                        tickFormatter={(val) => `${val >= 1000 ? `${(val/1000).toFixed(0)}k` : val}`} 
                                    />
                                    <RechartsTooltip content={<CustomChartTooltip />} cursor={{ fill: 'var(--muted)', opacity: 0.3 }} />
                                    <Bar dataKey="receitas" name="Receitas" fill="#18181b" className="dark:fill-white" radius={[4, 4, 0, 0]} maxBarSize={32} />
                                    <Bar dataKey="despesas" name="Despesas" fill="#d4d4d8" className="dark:fill-zinc-700" radius={[4, 4, 0, 0]} maxBarSize={32} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* ── C. Transaction History (Extrato & Log de Lançamentos) ── */}
                    <div className="bg-card border border-border rounded-lg shadow-2xs overflow-hidden">
                        <div className="p-3 sm:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-2">
                                    <ReceiptText className="w-4 h-4 text-primary" />
                                    <span>Log Financeiro & Movimentações</span>
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Últimas movimentações de entrada e saída registradas no sistema.
                                </p>
                            </div>

                            {/* Search and Filters */}
                            <div className="flex items-center gap-2 flex-wrap">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                                    <Input 
                                        placeholder="Filtrar extrato..." 
                                        value={transactionSearch}
                                        onChange={(e) => setTransactionSearch(e.target.value)}
                                        className="w-44 sm:w-52 h-8 pl-8 pr-7 text-xs bg-background border-border shadow-2xs font-medium rounded-lg"
                                    />
                                    {transactionSearch && (
                                        <button 
                                            onClick={() => setTransactionSearch("")} 
                                            className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>

                                <Select value={transactionStatusFilter} onValueChange={setTransactionStatusFilter}>
                                    <SelectTrigger className="h-8 px-2.5 text-xs bg-background border-border shadow-2xs rounded-lg font-medium gap-1.5">
                                        <Filter className="w-3 h-3 text-muted-foreground" />
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-card border-border shadow-md rounded-lg text-xs">
                                        <SelectItem value="all">Todos os Status</SelectItem>
                                        <SelectItem value="in">Apenas Entradas</SelectItem>
                                        <SelectItem value="out">Apenas Saídas</SelectItem>
                                        <SelectItem value="paid">Pagos / Liquidados</SelectItem>
                                        <SelectItem value="pending">Pendentes</SelectItem>
                                        <SelectItem value="overdue">Atrasados</SelectItem>
                                    </SelectContent>
                                </Select>

                                <Link href="/financeiro/lancamentos">
                                    <Button 
                                        variant="outline" 
                                        size="sm" 
                                        className="h-8 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg gap-1.5 cursor-pointer shadow-2xs"
                                    >
                                        <span>Ver Todos</span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </Button>
                                </Link>
                            </div>
                        </div>

                        {/* Transaction Table */}
                        <div className="overflow-x-auto">
                            <table className="min-w-[760px] w-full text-left text-xs whitespace-nowrap">
                                <thead className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border">
                                    <tr>
                                        <th className="px-5 py-3 font-semibold">Tipo</th>
                                        <th className="px-5 py-3 font-semibold">Descrição & Favorecido</th>
                                        <th className="px-5 py-3 font-semibold">Vencimento</th>
                                        <th className="px-5 py-3 font-semibold">Categoria</th>
                                        <th className="px-5 py-3 font-semibold">Status</th>
                                        <th className="px-5 py-3 font-semibold text-right">Valor</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {filteredTransactions.slice(0, 10).map((tx) => {
                                        const isReceivable = tx.type === "receivable";
                                        const isPaid = tx.status === "paid";
                                        const isOverdue = tx.status === "overdue";

                                        return (
                                            <tr key={tx.id} className="hover:bg-muted/30 transition-colors">
                                                {/* Type Badge */}
                                                <td className="px-5 py-3.5">
                                                    {isReceivable ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                                            <ArrowDownRight className="w-3 h-3 text-emerald-600" />
                                                            Entrada
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-border">
                                                            <ArrowUpRight className="w-3 h-3 text-muted-foreground" />
                                                            Saída
                                                        </span>
                                                    )}
                                                </td>

                                                {/* Title & Beneficiary */}
                                                <td className="px-5 py-3.5 max-w-[260px]">
                                                    <div className="font-medium text-foreground truncate" title={tx.title}>
                                                        {tx.title}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground truncate" title={tx.beneficiary}>
                                                        {tx.beneficiary}
                                                    </div>
                                                </td>

                                                {/* Date */}
                                                <td className="px-5 py-3.5 text-muted-foreground font-mono">
                                                    {tx.date}
                                                </td>

                                                {/* Category */}
                                                <td className="px-5 py-3.5">
                                                    <span className="px-2 py-0.5 rounded-md bg-muted text-[10px] text-muted-foreground font-medium border border-border/60">
                                                        {tx.category}
                                                    </span>
                                                </td>

                                                {/* Status Badge */}
                                                <td className="px-5 py-3.5">
                                                    {isPaid ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                            Pago
                                                        </span>
                                                    ) : isOverdue ? (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                                                            <AlertCircle className="w-3 h-3 text-rose-500" />
                                                            Atrasado
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                                            <Clock className="w-3 h-3 text-amber-500" />
                                                            Pendente
                                                        </span>
                                                    )}
                                                </td>

                                                {/* Amount */}
                                                <td className={cn(
                                                    "px-5 py-3.5 text-right font-mono font-bold text-xs tabular-nums",
                                                    isReceivable ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                                                )}>
                                                    {isReceivable ? '+' : '-'}{showBalances ? formatCurrency(tx.amount) : '••••'}
                                                </td>
                                            </tr>
                                        );
                                    })}

                                    {filteredTransactions.length === 0 && (
                                        <tr>
                                            <td colSpan={6} className="px-5 py-12 text-center text-muted-foreground">
                                                Nenhuma movimentação encontrada para os filtros selecionados.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                </div>

                {/* ═════════════════════════════════════════════════════════════════════
                   RIGHT SIDEBAR PANEL (~30% width: Span 4 on LG/XL)
                   ═════════════════════════════════════════════════════════════════════ */}
                <div className="lg:col-span-4 space-y-6">
                    
                    {/* ── 1. My Card / Conta Bancária Ativa (Fiel a Cartão Real com SVGs) ── */}
                    <div className="bg-card border border-border rounded-lg p-5 shadow-2xs space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-1.5">
                                    <CreditCard className="w-4 h-4 text-primary" />
                                    <span>Tesouraria & Contas</span>
                                </h3>
                                <p className="text-[11px] text-muted-foreground">Cartão e conta em foco</p>
                            </div>

                            <Button 
                                variant="outline"
                                size="sm"
                                onClick={() => { setFormData({}); setIsAddOpen(true); }}
                                className="h-7 px-2.5 text-[11px] font-semibold bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1 cursor-pointer"
                            >
                                <Plus className="w-3 h-3" />
                                <span>Nova Conta</span>
                            </Button>
                        </div>

                        {/* Authentic Bank Card UI */}
                        {currentAccount && (
                            <div className="relative group select-none">
                                <div 
                                    className="w-full aspect-[1.586/1] rounded-2xl p-5 text-white flex flex-col justify-between shadow-lg relative overflow-hidden transition-all duration-300 border border-white/15"
                                    style={{
                                        background: `linear-gradient(135deg, ${currentAccount.color || '#18181b'} 0%, #1e1e24 45%, #111115 100%)`,
                                    }}
                                >
                                    {/* Holographic light reflections & textures */}
                                    <div className="absolute inset-0 bg-gradient-to-tr from-white/[0.08] via-transparent to-black/30 pointer-events-none" />
                                    <div className="absolute -right-16 -top-16 w-56 h-56 bg-white/[0.07] rounded-full blur-2xl pointer-events-none" />
                                    <div className="absolute -left-16 -bottom-16 w-48 h-48 bg-black/40 rounded-full blur-xl pointer-events-none" />
                                    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(255,255,255,0.12),transparent_60%)] pointer-events-none" />

                                    {/* ── Top Row: Bank Info + Contactless NFC ── */}
                                    <div className="flex items-start justify-between relative z-10">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center p-1.5 shadow-sm border border-white/20 shrink-0">
                                                {currentAccount.logoUrl ? (
                                                    <Image 
                                                        src={currentAccount.logoUrl} 
                                                        alt={currentAccount.bankName} 
                                                        width={32} 
                                                        height={32} 
                                                        unoptimized 
                                                        className="w-full h-full object-contain" 
                                                    />
                                                ) : (
                                                    <span className="font-bold text-xs text-zinc-900">{currentAccount.logo || 'B'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="font-bold text-sm tracking-tight block text-white drop-shadow-xs">
                                                    {currentAccount.bankName}
                                                </span>
                                                <span className="text-[10px] text-white/70 font-medium tracking-wider uppercase font-mono">
                                                    {currentAccount.description || 'Conta Corrente'}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <ContactlessWaveIcon className="w-4.5 h-4.5 text-white/80 rotate-90 drop-shadow-xs" />
                                            <span className="text-[9px] font-mono font-bold tracking-widest text-white/80 uppercase px-1.5 py-0.5 rounded bg-white/10 border border-white/15 backdrop-blur-xs">
                                                DEBIT
                                            </span>
                                        </div>
                                    </div>

                                    {/* ── Middle Row: EMV Chip & Formatted Card Number ── */}
                                    <div className="relative z-10 flex items-center gap-3.5 my-auto">
                                        <RealisticEmvChip />
                                        <div className="font-mono text-base sm:text-lg tracking-[0.22em] font-semibold text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] tabular-nums">
                                            {currentAccount.accountNumber || '•••• •••• •••• 7788'}
                                        </div>
                                    </div>

                                    {/* ── Bottom Row: Holder Name, Valid Thru & Brand Logo ── */}
                                    <div className="flex items-end justify-between relative z-10 pt-1">
                                        <div className="space-y-0.5">
                                            <div className="text-[7.5px] text-white/60 uppercase tracking-widest font-bold font-mono">
                                                TITULAR
                                            </div>
                                            <div className="text-xs font-bold uppercase tracking-wider text-white font-mono drop-shadow-xs">
                                                PARETO GLOBAL
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-3.5">
                                            <div className="text-right font-mono">
                                                <div className="text-[7px] text-white/60 uppercase tracking-widest leading-none">VALID THRU</div>
                                                <div className="text-[11px] font-bold text-white/90 leading-tight drop-shadow-xs">12/29</div>
                                            </div>

                                            <CardBrandBadge brand={currentAccount.brand} />
                                        </div>
                                    </div>
                                </div>

                                {/* Account Switcher */}
                                {accounts.length > 1 && (
                                    <div className="flex items-center justify-between mt-3 px-1">
                                        <button 
                                            onClick={() => setActiveAccountIdx(prev => (prev > 0 ? prev - 1 : accounts.length - 1))}
                                            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer font-medium transition-colors"
                                        >
                                            <ChevronLeft className="w-3.5 h-3.5" />
                                            <span>Anterior</span>
                                        </button>

                                        <div className="flex items-center gap-1.5">
                                            {accounts.map((acc, idx) => (
                                                <button 
                                                    key={acc.id} 
                                                    onClick={() => setActiveAccountIdx(idx)}
                                                    className={cn(
                                                        "h-1.5 rounded-full transition-all cursor-pointer",
                                                        activeAccountIdx === idx ? "bg-zinc-900 dark:bg-white w-5" : "bg-muted-foreground/30 hover:bg-muted-foreground/60 w-1.5"
                                                    )}
                                                />
                                            ))}
                                        </div>

                                        <button 
                                            onClick={() => setActiveAccountIdx(prev => (prev < accounts.length - 1 ? prev + 1 : 0))}
                                            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer font-medium transition-colors"
                                        >
                                            <span>Próximo</span>
                                            <ChevronRight className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Balance */}
                        <div className="text-center pt-3 pb-1 border-t border-border space-y-0.5">
                            <span className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">
                                Saldo da Conta Ativa
                            </span>
                            <div className="text-2xl font-bold font-display text-foreground tabular-nums">
                                {showBalances ? formatCurrency(currentAccount?.balance || 0) : 'R$ ••••••••'}
                            </div>
                        </div>

                        {/* Quick Actions */}
                        <div className="grid grid-cols-3 gap-2 pt-1">
                            <Button 
                                variant="outline"
                                size="sm"
                                onClick={() => openAdjust(currentAccount)}
                                className="h-8 text-xs font-semibold bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1 cursor-pointer"
                            >
                                <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Ajustar</span>
                            </Button>

                            <Button 
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(currentAccount)}
                                className="h-8 text-xs font-semibold bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1 cursor-pointer"
                            >
                                <Edit2 className="w-3.5 h-3.5 text-muted-foreground" />
                                <span>Editar</span>
                            </Button>

                            <Link href="/financeiro/lancamentos?create=true" className="w-full">
                                <Button 
                                    size="sm"
                                    className="w-full h-8 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Lançar</span>
                                </Button>
                            </Link>
                        </div>
                    </div>

                    {/* ── 2. Mini Asset Breakdown (5 Pilares de Patrimônio - Diretamente Abaixo do Cartão) ── */}
                    <div className="bg-card border border-border rounded-lg p-5 shadow-2xs space-y-3.5">
                        <div className="flex items-center justify-between pb-3 border-b border-border">
                            <div>
                                <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-1.5">
                                    <Layers className="w-4 h-4 text-primary" />
                                    <span>Pilares de Patrimônio</span>
                                </h3>
                                <p className="text-[11px] text-muted-foreground">Composição de ativos</p>
                            </div>
                            <span className="text-xs font-bold text-foreground tabular-nums">
                                {showBalances ? formatCurrency(patrimonioTotal) : '••••'}
                            </span>
                        </div>

                        <div className="space-y-2.5 text-xs">
                            {/* Saldo Bancário */}
                            <div>
                                <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white" />
                                        Saldo em Bancos
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {showBalances ? formatCurrency(finalBankBalance) : '••••'}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-zinc-900 dark:bg-white rounded-full transition-all" 
                                        style={{ width: `${patrimonioTotal > 0 ? (finalBankBalance / patrimonioTotal) * 100 : 0}%` }} 
                                    />
                                </div>
                            </div>

                            {/* A Receber */}
                            <div>
                                <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                        Recebíveis Futuros
                                    </span>
                                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                        {showBalances ? formatCurrency(finalFutureReceivables) : '••••'}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-emerald-500 rounded-full transition-all" 
                                        style={{ width: `${patrimonioTotal > 0 ? (finalFutureReceivables / patrimonioTotal) * 100 : 0}%` }} 
                                    />
                                </div>
                            </div>

                            {/* Aporte de Sócios */}
                            <div>
                                <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                                        Aporte de Sócios
                                    </span>
                                    <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                                        {showBalances ? formatCurrency(finalOverdueReceivables) : '••••'}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-rose-500 rounded-full transition-all" 
                                        style={{ width: `${patrimonioTotal > 0 ? (finalOverdueReceivables / patrimonioTotal) * 100 : 0}%` }} 
                                    />
                                </div>
                            </div>

                            {/* Estoque Ativo */}
                            <div>
                                <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                                        Estoque Ativo
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {showBalances ? formatCurrency(finalStockValue) : '••••'}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-amber-500 rounded-full transition-all" 
                                        style={{ width: `${patrimonioTotal > 0 ? (finalStockValue / patrimonioTotal) * 100 : 0}%` }} 
                                    />
                                </div>
                            </div>

                            {/* Containers */}
                            <div>
                                <div className="flex justify-between text-[11px] mb-1 text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                                        Contêineres em Trânsito
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {showBalances ? formatCurrency(finalContainersValue) : '••••'}
                                    </span>
                                </div>
                                <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                                    <div 
                                        className="h-full bg-blue-500 rounded-full transition-all" 
                                        style={{ width: `${patrimonioTotal > 0 ? (finalContainersValue / patrimonioTotal) * 100 : 0}%` }} 
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ── 3. Recent Activity & Urgent Alerts ── */}
                    <div className="bg-card border border-border rounded-lg p-5 shadow-2xs space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-border">
                            <div>
                                <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-1.5">
                                    <Clock className="w-4 h-4 text-primary" />
                                    <span>Atividades & Alertas</span>
                                </h3>
                                <p className="text-[11px] text-muted-foreground">Vencimentos e liquidações</p>
                            </div>

                            <Link href="/financeiro/lancamentos" className="text-xs text-muted-foreground hover:text-foreground font-medium flex items-center gap-0.5">
                                <span>Ver tudo</span>
                                <ChevronRight className="w-3 h-3" />
                            </Link>
                        </div>

                        <div className="space-y-2.5">
                            {/* Urgent Due Today / Overdue */}
                            {urgentPostings.map((posting) => (
                                <div key={posting.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-rose-500/5 border border-rose-500/15">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-7 h-7 rounded-md bg-rose-500/15 text-rose-600 flex items-center justify-center shrink-0 font-bold text-xs">
                                            <AlertCircle className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-semibold text-xs text-foreground truncate">{posting.title}</div>
                                            <div className="text-[10px] text-rose-600 font-medium">
                                                {posting.due_date ? `Vence em ${format(parseISO(posting.due_date), "dd/MM")}` : 'Vencimento urgente'}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="text-right shrink-0 font-mono font-bold text-xs text-foreground tabular-nums">
                                        {showBalances ? formatCurrency(posting.amount) : '••••'}
                                    </div>
                                </div>
                            ))}

                            {/* Latest Paid Settlements */}
                            {latestPaidPostings.map((posting) => (
                                <div key={posting.id} className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-muted/30 border border-border">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-7 h-7 rounded-md bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0 font-bold text-xs">
                                            <CheckCircle2 className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-semibold text-xs text-foreground truncate">{posting.title}</div>
                                            <div className="text-[10px] text-muted-foreground truncate">{posting.beneficiary || 'Liquidado com sucesso'}</div>
                                        </div>
                                    </div>
                                    <div className="text-right shrink-0 font-mono font-semibold text-xs text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        {showBalances ? formatCurrency(posting.amount) : '••••'}
                                    </div>
                                </div>
                            ))}

                            {urgentPostings.length === 0 && latestPaidPostings.length === 0 && (
                                <div className="text-center py-6 text-xs text-muted-foreground">
                                    Sem notificações pendentes no momento.
                                </div>
                            )}
                        </div>
                    </div>

                </div>

            </div>

            {/* ═════════════════════════════════════════════════════════════════════
               MODALS & DIALOGS
               ═════════════════════════════════════════════════════════════════════ */}
            
            {/* Modal Adicionar Conta */}
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-primary" />
                            <span>Adicionar Nova Conta Bancária</span>
                        </DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3.5 py-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="bankSelect" className="text-[11px] font-medium text-foreground">Instituição Bancária</Label>
                            <Select value={formData.bankId} onValueChange={(val) => {
                                const selected = AVAILABLE_BANKS.find(b => b.id === val);
                                setFormData({
                                    ...formData, 
                                    bankId: val,
                                    color: selected?.color || formData.color,
                                });
                            }}>
                                <SelectTrigger id="bankSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full rounded-lg">
                                    <SelectValue placeholder="Selecione um banco..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-card border-border shadow-md rounded-lg">
                                    {AVAILABLE_BANKS.map(bank => (
                                        <SelectItem key={bank.id} value={bank.id} className="cursor-pointer text-xs">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px] bg-white p-[1px] shadow-xs">
                                                    {bank.logoUrl ? (
                                                        <Image src={bank.logoUrl} alt={bank.name} width={16} height={16} unoptimized className="w-full h-full object-contain" />
                                                    ) : bank.logo}
                                                </div>
                                                {bank.name}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="brandSelect" className="text-[11px] font-medium text-foreground">Bandeira do Cartão</Label>
                            <Select value={formData.brand || 'Mastercard'} onValueChange={(val) => setFormData({...formData, brand: val})}>
                                <SelectTrigger id="brandSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full rounded-lg">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-card border-border shadow-md rounded-lg">
                                    <SelectItem value="Mastercard" className="text-xs">Mastercard</SelectItem>
                                    <SelectItem value="Visa" className="text-xs">Visa</SelectItem>
                                    <SelectItem value="Elo" className="text-xs">Elo</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="accountNumber" className="text-[11px] font-medium text-foreground">Identificador / 4 últimos dígitos</Label>
                            <Input id="accountNumber" placeholder="•••• •••• •••• 1234" className="h-8 text-xs bg-background border-border shadow-2xs font-mono rounded-lg" value={formData.accountNumber || ''} onChange={(e) => setFormData({...formData, accountNumber: e.target.value})} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="description" className="text-[11px] font-medium text-foreground">Descrição / Finalidade</Label>
                            <Input id="description" placeholder="Ex: Matriz, Reserva Operacional..." className="h-8 text-xs bg-background border-border shadow-2xs rounded-lg" value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="balance" className="text-[11px] font-medium text-foreground">Saldo Inicial (R$)</Label>
                            <Input id="balance" type="number" placeholder="0.00" className="h-8 text-xs bg-background border-border shadow-2xs font-semibold rounded-lg" value={formData.balance ?? ''} onChange={(e) => setFormData({...formData, balance: e.target.value === '' ? undefined : Number(e.target.value)})} />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground rounded-lg" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs rounded-lg" onClick={handleAddAccount} disabled={!formData.bankId}>Adicionar Conta</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Editar Conta */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <Edit2 className="w-4 h-4 text-primary" />
                            <span>Editar {selectedAccount?.bankName}</span>
                        </DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-3.5 py-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="editBankSelect" className="text-[11px] font-medium text-foreground">Instituição Bancária</Label>
                            <Select value={formData.bankId} onValueChange={(val) => setFormData({...formData, bankId: val})}>
                                <SelectTrigger id="editBankSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full rounded-lg">
                                    <SelectValue placeholder="Selecione um banco..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-card border-border shadow-md rounded-lg">
                                    {AVAILABLE_BANKS.map(bank => (
                                        <SelectItem key={bank.id} value={bank.id} className="cursor-pointer text-xs">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px] bg-white p-[1px] shadow-xs">
                                                    {bank.logoUrl ? (
                                                        <Image src={bank.logoUrl} alt={bank.name} width={16} height={16} unoptimized className="w-full h-full object-contain" />
                                                    ) : bank.logo}
                                                </div>
                                                {bank.name}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="editBrandSelect" className="text-[11px] font-medium text-foreground">Bandeira do Cartão</Label>
                            <Select value={formData.brand || selectedAccount?.brand || 'Mastercard'} onValueChange={(val) => setFormData({...formData, brand: val})}>
                                <SelectTrigger id="editBrandSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full rounded-lg">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-card border-border shadow-md rounded-lg">
                                    <SelectItem value="Mastercard" className="text-xs">Mastercard</SelectItem>
                                    <SelectItem value="Visa" className="text-xs">Visa</SelectItem>
                                    <SelectItem value="Elo" className="text-xs">Elo</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="edit-accountNumber" className="text-[11px] font-medium text-foreground">Número do Cartão / Conta</Label>
                            <Input id="edit-accountNumber" placeholder="•••• •••• •••• 1234" className="h-8 text-xs bg-background border-border shadow-2xs font-mono rounded-lg" value={formData.accountNumber || ''} onChange={(e) => setFormData({...formData, accountNumber: e.target.value})} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-description" className="text-[11px] font-medium text-foreground">Descrição</Label>
                            <Input id="edit-description" placeholder="Ex: Matriz, Filial RJ..." className="h-8 text-xs bg-background border-border shadow-2xs rounded-lg" value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                        </div>
                    </div>
                    <DialogFooter className="gap-2 justify-between">
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-8 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                            onClick={() => {
                                setIsEditOpen(false);
                                if (selectedAccount) openDelete(selectedAccount);
                            }}
                        >
                            Excluir Conta
                        </Button>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground rounded-lg" onClick={() => setIsEditOpen(false)}>Cancelar</Button>
                            <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs rounded-lg" onClick={handleEditAccount} disabled={!formData.bankId}>Salvar</Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Ajustar Saldo */}
            <Dialog open={isAdjustOpen} onOpenChange={setIsAdjustOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <DollarSign className="w-4 h-4 text-emerald-600" />
                            <span>Ajustar Saldo em Conta</span>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Atualize o saldo bancário da conta <strong className="text-foreground">{selectedAccount?.bankName}</strong>.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3.5 py-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust-balance" className="text-[11px] font-medium text-foreground">Novo Saldo Atual (R$)</Label>
                            <Input 
                                id="adjust-balance" 
                                type="number" 
                                step="0.01"
                                placeholder="0.00" 
                                className="h-10 text-lg font-bold font-display bg-background border-border shadow-2xs rounded-lg" 
                                value={formData.balance ?? ''} 
                                onChange={(e) => setFormData({...formData, balance: e.target.value === '' ? undefined : Number(e.target.value)})} 
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground rounded-lg" onClick={() => setIsAdjustOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs rounded-lg" onClick={handleAdjustBalance}>Atualizar Saldo</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Excluir Conta */}
            <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <DialogContent className="bg-card border-rose-500/30 rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-rose-600 flex items-center gap-2">
                            <Trash2 className="w-4 h-4 text-rose-600" />
                            <span>Excluir Conta Bancária?</span>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground mt-2">
                            Tem certeza que deseja remover a conta <strong className="text-foreground">{selectedAccount?.bankName}</strong>? O saldo desta conta deixará de compor o seu capital líquido.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 mt-4">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground rounded-lg" onClick={() => setIsDeleteOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs rounded-lg" onClick={handleDeleteAccount}>Sim, excluir conta</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Editar Indicadores */}
            <Dialog open={isEditMetricsOpen} onOpenChange={setIsEditMetricsOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[500px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <Pencil className="w-4 h-4 text-primary" />
                            <span>Editar Indicadores Consolidados</span>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Ajuste manualmente ou restaure os valores calculados automaticamente pelo sistema.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-3 py-4 max-h-[60vh] overflow-y-auto pr-1">
                        {/* Saldo Bancário */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-bankBalance" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white shrink-0" />
                                    Saldo Bancário (R$)
                                </Label>
                                <button
                                    type="button"
                                    onClick={() => setMetricsForm(prev => ({ ...prev, bankBalance: String(currentBankBalance) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                                    title="Restaurar valor calculado das contas bancárias"
                                >
                                    <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(currentBankBalance)})
                                </button>
                            </div>
                            <Input
                                id="metric-bankBalance"
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                                value={metricsForm.bankBalance}
                                onChange={(e) => setMetricsForm({ ...metricsForm, bankBalance: e.target.value })}
                            />
                        </div>

                        {/* A Receber */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-futureReceivables" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                    A Receber (R$)
                                </Label>
                                <button
                                    type="button"
                                    onClick={() => setMetricsForm(prev => ({ ...prev, futureReceivables: String(totalFutureReceivables) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                                    title="Restaurar valor calculado dos lançamentos"
                                >
                                    <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalFutureReceivables)})
                                </button>
                            </div>
                            <Input
                                id="metric-futureReceivables"
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                                value={metricsForm.futureReceivables}
                                onChange={(e) => setMetricsForm({ ...metricsForm, futureReceivables: e.target.value })}
                            />
                        </div>

                        {/* Aporte de Sócios */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-overdueReceivables" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                    Aporte do Sócio (R$)
                                </Label>
                                <button
                                    type="button"
                                    onClick={() => setMetricsForm(prev => ({ ...prev, overdueReceivables: String(totalOverdueReceivables) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                                    title="Restaurar valor do sistema"
                                >
                                    <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalOverdueReceivables)})
                                </button>
                            </div>
                            <Input
                                id="metric-overdueReceivables"
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                                value={metricsForm.overdueReceivables}
                                onChange={(e) => setMetricsForm({ ...metricsForm, overdueReceivables: e.target.value })}
                            />
                        </div>

                        {/* Estoque */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-stock" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                    Estoque Ativo (R$)
                                </Label>
                                <button
                                    type="button"
                                    onClick={() => setMetricsForm(prev => ({ ...prev, stock: String(totalStockValue) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                                    title="Restaurar valor calculado do inventário"
                                >
                                    <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalStockValue)})
                                </button>
                            </div>
                            <Input
                                id="metric-stock"
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                                value={metricsForm.stock}
                                onChange={(e) => setMetricsForm({ ...metricsForm, stock: e.target.value })}
                            />
                        </div>

                        {/* Containers */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-containers" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                                    Containers em Trânsito (R$)
                                </Label>
                                <button
                                    type="button"
                                    onClick={() => setMetricsForm(prev => ({ ...prev, containers: String(totalContainersValue) }))}
                                    className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors font-medium cursor-pointer"
                                    title="Restaurar valor calculado das importações"
                                >
                                    <RotateCcw className="w-2.5 h-2.5" /> Auto ({formatCurrency(totalContainersValue)})
                                </button>
                            </div>
                            <Input
                                id="metric-containers"
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground rounded-lg"
                                value={metricsForm.containers}
                                onChange={(e) => setMetricsForm({ ...metricsForm, containers: e.target.value })}
                            />
                        </div>
                    </div>

                    <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-2 pt-3 border-t border-border">
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className="text-muted-foreground hover:text-foreground text-xs w-full sm:w-auto cursor-pointer rounded-lg"
                            onClick={handleResetMetrics}
                        >
                            Restaurar Automáticos
                        </Button>
                        <div className="flex gap-2 w-full sm:w-auto justify-end">
                            <Button 
                                variant="outline" 
                                size="sm"
                                className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground rounded-lg" 
                                onClick={() => setIsEditMetricsOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button 
                                size="sm"
                                className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs rounded-lg" 
                                onClick={handleSaveMetrics}
                            >
                                Salvar Valores
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Detalhes dos Pilares de Patrimônio */}
            <Dialog open={isPatrimonioDetailsOpen} onOpenChange={setIsPatrimonioDetailsOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[480px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <Layers className="w-4 h-4 text-primary" />
                            <span>Composição Patrimonial Global</span>
                        </DialogTitle>
                        <DialogDescription className="text-xs text-muted-foreground">
                            Detalhamento dos 5 pilares de capital e ativos da empresa.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-4 space-y-3">
                        <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-zinc-900 dark:bg-white" />
                                    Saldo Bancário Líquido
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">{accounts.length} contas bancárias ativas</div>
                            </div>
                            <span className="font-mono font-bold text-sm text-foreground">
                                {showBalances ? formatCurrency(finalBankBalance) : '••••'}
                            </span>
                        </div>

                        <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                    Recebíveis Futuros (A Receber)
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">Títulos a vencer</div>
                            </div>
                            <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                                {showBalances ? formatCurrency(finalFutureReceivables) : '••••'}
                            </span>
                        </div>

                        <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                                    Futuro Aporte de Sócios
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">Aportes previstos / atrasados</div>
                            </div>
                            <span className="font-mono font-bold text-sm text-rose-600 dark:text-rose-400">
                                {showBalances ? formatCurrency(finalOverdueReceivables) : '••••'}
                            </span>
                        </div>

                        <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                    Estoque Ativo
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">Custo de mercadoria armazenada</div>
                            </div>
                            <span className="font-mono font-bold text-sm text-foreground">
                                {showBalances ? formatCurrency(finalStockValue) : '••••'}
                            </span>
                        </div>

                        <div className="p-3.5 rounded-lg bg-muted/30 border border-border flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-foreground flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                                    Contêineres em Trânsito
                                </div>
                                <div className="text-[11px] text-muted-foreground mt-0.5">Importações em andamento</div>
                            </div>
                            <span className="font-mono font-bold text-sm text-foreground">
                                {showBalances ? formatCurrency(finalContainersValue) : '••••'}
                            </span>
                        </div>

                        <div className="p-4 rounded-lg bg-zinc-900 text-white flex items-center justify-between mt-2">
                            <div>
                                <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">Patrimônio Consolidado Total</div>
                                <div className="text-[11px] text-zinc-400">Soma de todos os ativos</div>
                            </div>
                            <span className="font-mono font-bold text-base text-white">
                                {showBalances ? formatCurrency(patrimonioTotal) : '••••'}
                            </span>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg" onClick={() => setIsPatrimonioDetailsOpen(false)}>Fechar</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}
