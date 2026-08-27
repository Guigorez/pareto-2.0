"use client";

import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import { usePostings } from "@/hooks/use-finance";
import { useInventory } from "@/hooks/use-inventory";
import { useQuery } from "@tanstack/react-query";
import { getOperations, ImportOperation } from "@/api/purchase";
import { 
    Eye, 
    EyeOff, 
    ArrowDownRight, 
    ArrowUpRight, 
    MoreHorizontal, 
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
    FileSpreadsheet,
    Store,
    FolderTree,
    Search,
    X,
    ArrowRight
} from "lucide-react";
import { 
    BarChart, 
    Bar, 
    XAxis, 
    YAxis, 
    CartesianGrid, 
    ResponsiveContainer, 
    Tooltip as RechartsTooltip, 
    PieChart, 
    Pie, 
    Cell 
} from "recharts";
import { format, parseISO, startOfMonth, subMonths, isBefore } from "date-fns";
import { ptBR } from "date-fns/locale";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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

function adjustColorBrightness(hex: string, percent: number) {
    let color = hex.replace(/^\s*#|\s*$/g, '');
    if (color.length === 3) {
        color = color.replace(/(.)/g, '$1$1');
    }
    let r = parseInt(color.substr(0, 2), 16);
    let g = parseInt(color.substr(2, 2), 16);
    let b = parseInt(color.substr(4, 2), 16);

    r = Math.min(255, Math.max(0, r + (r * percent) / 100));
    g = Math.min(255, Math.max(0, g + (g * percent) / 100));
    b = Math.min(255, Math.max(0, b + (b * percent) / 100));

    const rHex = Math.round(r).toString(16).padStart(2, '0');
    const gHex = Math.round(g).toString(16).padStart(2, '0');
    const bHex = Math.round(b).toString(16).padStart(2, '0');

    return `#${rHex}${gHex}${bHex}`;
}

function getContrastColor(hex: string) {
    let color = hex.replace(/^\s*#|\s*$/g, '');
    if (color.length === 3) {
        color = color.replace(/(.)/g, '$1$1');
    }
    const r = parseInt(color.substr(0, 2), 16);
    const g = parseInt(color.substr(2, 2), 16);
    const b = parseInt(color.substr(4, 2), 16);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 128 ? 'light' : 'dark';
}

function softenColor(hex: string, percent: number = 10) {
    let color = hex.replace(/^\s*#|\s*$/g, '');
    if (color.length === 3) {
        color = color.replace(/(.)/g, '$1$1');
    }
    let r = parseInt(color.substr(0, 2), 16);
    let g = parseInt(color.substr(2, 2), 16);
    let b = parseInt(color.substr(4, 2), 16);

    const gray = 0.299 * r + 0.587 * g + 0.114 * b;

    const factor = percent / 100;
    r = r + (gray - r) * factor;
    g = g + (gray - g) * factor;
    b = b + (gray - b) * factor;

    r = Math.max(0, Math.min(255, r * (1 - factor)));
    g = Math.max(0, Math.min(255, g * (1 - factor)));
    b = Math.max(0, Math.min(255, b * (1 - factor)));

    const rHex = Math.round(r).toString(16).padStart(2, '0');
    const gHex = Math.round(g).toString(16).padStart(2, '0');
    const bHex = Math.round(b).toString(16).padStart(2, '0');

    return `#${rHex}${gHex}${bHex}`;
}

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
    { id: 'santander', name: 'Santander', color: '#ec0000', logo: 'S', logoUrl: '/logos/santander.png' },
    { id: 'caixa', name: 'Caixa Econômica', color: '#005ca9', logo: 'CEF', logoUrl: '/logos/caixa.png' },
    { id: 'nubank', name: 'Nubank', color: '#8A05BE', logo: 'N', logoUrl: '' },
    { id: 'itau', name: 'Itaú', color: '#ec7000', logo: 'I', logoUrl: '' },
    { id: 'bradesco', name: 'Bradesco', color: '#cc092f', logo: 'B', logoUrl: '' },
    { id: 'inter', name: 'Banco Inter', color: '#ff7a00', logo: 'IN', logoUrl: '' },
    { id: 'c6', name: 'C6 Bank', color: '#242424', logo: 'C6', logoUrl: '' },
    { id: 'bb', name: 'Banco do Brasil', color: '#003882', logo: 'BB', logoUrl: '' },
    { id: 'btg', name: 'BTG Pactual', color: '#11263c', logo: 'BTG', logoUrl: '' },
    { id: 'sicoob', name: 'Sicoob', color: '#003641', logo: 'SCB', logoUrl: '' },
    { id: 'sicredi', name: 'Sicredi', color: '#006837', logo: 'SIC', logoUrl: '' },
];

const INITIAL_BANK_ACCOUNTS: BankAccount[] = [
  { id: 1, bankId: 'santander', bankName: 'Santander', accountNumber: '•••• 7788', balance: 180000, color: '#ec0000', logo: '', logoUrl: '/logos/santander.png', brand: 'Mastercard', description: 'Conta Matriz' },
  { id: 2, bankId: 'caixa', bankName: 'Caixa Econômica', accountNumber: '•••• 9876', balance: 15000, color: '#005ca9', logo: '', logoUrl: '/logos/caixa.png', brand: 'Elo', description: 'Reserva Operacional' },
];

const CONTAINER_ACTIVE_STATUSES = ['fabricacao', 'estufagem', 'embarcado', 'transporte', 'aduana'];

export default function FinanceDashboardPage() {
    const { data: postings, isLoading } = usePostings({ limit: 1000 });
    const { data: inventoryItems } = useInventory(500);
    const { data: importOperations } = useQuery({
        queryKey: ['import-operations'],
        queryFn: () => getOperations(),
    });
    const [showBalances, setShowBalances] = useState(true);
    const [transactionSearch, setTransactionSearch] = useState("");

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

    // --- Bank Accounts & Metric Overrides State ---
    const [accounts, setAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);
    const [metricOverrides, setMetricOverrides] = useState<MetricOverrides>({});
    
    // Dialog States
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isAdjustOpen, setIsAdjustOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isEditMetricsOpen, setIsEditMetricsOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

    // Form States
    const [formData, setFormData] = useState<Partial<BankAccount>>({});
    const [metricsForm, setMetricsForm] = useState({
        bankBalance: '',
        futureReceivables: '',
        overdueReceivables: '',
        stock: '',
        containers: '',
    });

    // Load persisted data
    useEffect(() => {
        try {
            const savedOverrides = localStorage.getItem("financeiro_metric_overrides");
            if (savedOverrides) {
                setMetricOverrides(JSON.parse(savedOverrides));
            }
            const savedAccounts = localStorage.getItem("financeiro_bank_accounts");
            if (savedAccounts) {
                setAccounts(JSON.parse(savedAccounts));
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

    const handleAddAccount = () => {
        const selectedBank = AVAILABLE_BANKS.find(b => b.id === formData.bankId);
        if (!selectedBank) return;

        const newAccount: BankAccount = {
            id: Date.now(),
            bankId: selectedBank.id,
            bankName: selectedBank.name,
            accountNumber: formData.accountNumber || '•••• 0000',
            balance: Number(formData.balance) || 0,
            color: selectedBank.color,
            logo: selectedBank.logo,
            logoUrl: selectedBank.logoUrl,
            brand: 'Outro',
            description: formData.description,
        };
        const updated = [...accounts, newAccount];
        updateAccountsAndPersist(updated);
        if (metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null) {
            updateOverridesAndPersist({ ...metricOverrides, bankBalance: null });
        }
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
            accountNumber: formData.accountNumber || selectedAccount.accountNumber || '•••• 0000',
            description: formData.description,
            ...(formData.balance !== undefined && !isNaN(Number(formData.balance)) ? { balance: Number(formData.balance) } : {}),
        };

        const updated = accounts.map(acc => acc.id === selectedAccount.id ? { ...acc, ...updatedData } : acc);
        updateAccountsAndPersist(updated);
        if (metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null) {
            updateOverridesAndPersist({ ...metricOverrides, bankBalance: null });
        }
        setIsEditOpen(false);
    };

    const handleAdjustBalance = () => {
        if (!selectedAccount) return;
        const newBal = formData.balance !== undefined && !isNaN(Number(formData.balance)) ? Number(formData.balance) : 0;
        const updated = accounts.map(acc => acc.id === selectedAccount.id ? { ...acc, balance: newBal } : acc);
        updateAccountsAndPersist(updated);
        if (metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null) {
            updateOverridesAndPersist({ ...metricOverrides, bankBalance: null });
        }
        setIsAdjustOpen(false);
    };

    const handleDeleteAccount = () => {
        if (!selectedAccount) return;
        const updated = accounts.filter(acc => acc.id !== selectedAccount.id);
        updateAccountsAndPersist(updated);
        if (metricOverrides.bankBalance !== undefined && metricOverrides.bankBalance !== null) {
            updateOverridesAndPersist({ ...metricOverrides, bankBalance: null });
        }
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

    // Derived Statistics
    const currentBankBalance = useMemo(() => {
        return accounts.reduce((acc, account) => acc + account.balance, 0);
    }, [accounts]);

    const stats = useMemo(() => {
        if (!postings) return null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const receivable = postings.filter(p => p.type === 'receivable' && p.status === 'pending');
        
        const futureReceivable = receivable.filter(p => {
            if (!p.due_date) return true;
            const dueDate = new Date(p.due_date + "T00:00:00");
            return dueDate.getTime() >= today.getTime();
        });
        const overdueReceivable = receivable.filter(p => {
            if (!p.due_date) return false;
            const dueDate = new Date(p.due_date + "T00:00:00");
            return dueDate.getTime() < today.getTime();
        });

        const totalFutureReceivables = futureReceivable.reduce((acc, p) => acc + p.amount, 0);
        const totalOverdueReceivables = overdueReceivable.reduce((acc, p) => acc + p.amount, 0);

        const cashFlowMap = new Map<string, { month: string, receitas: number, despesas: number }>();
        
        for (let i = 5; i >= 0; i--) {
            const date = subMonths(new Date(), i);
            const key = format(date, 'MMM', { locale: ptBR });
            cashFlowMap.set(key, { month: key.charAt(0).toUpperCase() + key.slice(1), receitas: 0, despesas: 0 });
        }
        
        const sixMonthsAgo = startOfMonth(subMonths(new Date(), 5));

        postings.forEach(p => {
            if (!p.due_date && !p.created_at) return;
            const dateStr = p.due_date || p.created_at;
            const date = parseISO(dateStr);
            
            if (isBefore(date, sixMonthsAgo)) return;

            const key = format(date, 'MMM', { locale: ptBR });
            if (cashFlowMap.has(key)) {
                const current = cashFlowMap.get(key)!;
                if (p.type === 'receivable') {
                    current.receitas += p.amount;
                } else if (p.type === 'payable') {
                    current.despesas += p.amount;
                }
            }
        });

        const cashFlowData = Array.from(cashFlowMap.values());

        const recentTransactions = [...postings]
            .sort((a, b) => new Date(b.due_date || b.created_at).getTime() - new Date(a.due_date || a.created_at).getTime())
            .slice(0, 50)
            .map(p => {
                let dateStr = p.due_date || p.created_at;
                return {
                    id: p.id,
                    type: p.type === 'receivable' ? 'in' : 'out',
                    description: p.title,
                    account: (p as any).account_id || 'Principal',
                    date: dateStr ? format(parseISO(dateStr), 'dd MMM') : 'N/A',
                    amount: p.amount,
                    status: p.status
                };
            });

        return { totalFutureReceivables, totalOverdueReceivables, cashFlowData, recentTransactions };
    }, [postings]);

    if (isLoading || !stats) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center p-6">
                <div className="animate-pulse flex flex-col items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-zinc-900 flex items-center justify-center text-white font-bold text-sm">
                        <Landmark className="w-5 h-5 animate-spin" />
                    </div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                        Carregando painel financeiro & tesouraria...
                    </p>
                </div>
            </div>
        );
    }

    const { totalFutureReceivables, totalOverdueReceivables, cashFlowData, recentTransactions } = stats;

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
    const capitalFuturo = finalBankBalance + finalFutureReceivables + finalOverdueReceivables;
    const patrimonioTotal = finalBankBalance + finalFutureReceivables + finalOverdueReceivables + finalStockValue + finalContainersValue;

    const pieData = [
        { name: 'Saldo Bancário', value: finalBankBalance, color: '#18181b' },
        { name: 'A Receber', value: finalFutureReceivables, color: '#10b981' },
        { name: 'Aporte do Sócio', value: finalOverdueReceivables, color: '#f43f5e' },
        { name: 'Estoque Ativo', value: finalStockValue, color: '#f59e0b' },
        { name: 'Containers em Trânsito', value: finalContainersValue, color: '#2563eb' },
    ];

    const activePieData = pieData.filter(item => item.value > 0);
    const hasPieData = activePieData.length > 0;

    // Filter recent transactions by search
    const filteredTransactions = recentTransactions.filter(tx => {
        if (!transactionSearch.trim()) return true;
        const q = transactionSearch.toLowerCase();
        return tx.description.toLowerCase().includes(q) || tx.account.toString().toLowerCase().includes(q);
    });

    const totalCashFlowInflow = cashFlowData.reduce((acc, c) => acc + c.receitas, 0);
    const totalCashFlowOutflow = cashFlowData.reduce((acc, c) => acc + c.despesas, 0);
    const netCashFlowResult = totalCashFlowInflow - totalCashFlowOutflow;

    return (
        <div className="min-h-screen bg-white text-foreground p-4 sm:p-6 lg:p-8 space-y-6">
            
            {/* ── 1. Top Header Executivo & Submodule Navigation ── */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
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
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <Button 
                            variant="outline"
                            size="sm"
                            onClick={openEditMetrics}
                            className="h-8 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                        >
                            <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                            <span>Editar Indicadores</span>
                        </Button>

                        <Button 
                            variant="outline"
                            size="sm"
                            onClick={() => setShowBalances(!showBalances)}
                            className="h-8 px-3 text-xs font-medium bg-background border-border hover:bg-muted text-foreground rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                        >
                            {showBalances ? <EyeOff className="w-3.5 h-3.5 text-muted-foreground" /> : <Eye className="w-3.5 h-3.5 text-muted-foreground" />}
                            <span>{showBalances ? 'Ocultar Valores' : 'Exibir Valores'}</span>
                        </Button>
                    </div>
                </div>

                {/* Submodule Navigation Links (ERP Bar) */}
                <div className="flex items-center gap-1.5 mt-5 pt-4 border-t border-border overflow-x-auto pb-1 text-xs">
                    <Link 
                        href="/financeiro" 
                        className="px-3 py-1.5 font-semibold rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 flex items-center gap-1.5 shrink-0 shadow-2xs"
                    >
                        <Landmark className="w-3.5 h-3.5" />
                        <span>Visão Geral & Bancos</span>
                    </Link>

                    <Link 
                        href="/financeiro/lancamentos" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <ReceiptText className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Lançamentos & Contas</span>
                    </Link>

                    <Link 
                        href="/financeiro/dre" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>DRE Gerencial</span>
                    </Link>

                    <Link 
                        href="/financeiro/marketplaces" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <Store className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Marketplaces & Repasses</span>
                    </Link>

                    <Link 
                        href="/financeiro/categories" 
                        className="px-3 py-1.5 font-medium rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/70 flex items-center gap-1.5 shrink-0 transition-colors"
                    >
                        <FolderTree className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Plano de Contas</span>
                    </Link>
                </div>
            </div>

            {/* ── 2. Hero Consolidated Capital & Asset Distribution ── */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-2xs relative overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                    
                    {/* Left Column: Liquid Capital & Projected Net Worth */}
                    <div className="lg:col-span-7 space-y-6">
                        <div>
                            <div className="flex items-center gap-2 mb-1.5">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    Capital Líquido Imediato
                                </span>
                                <span className="text-[9px] font-semibold bg-muted px-2 py-0.5 rounded-full text-muted-foreground border border-border">
                                    Disponibilidade em Contas
                                </span>
                            </div>

                            <div className="text-4xl sm:text-6xl font-bold font-display tracking-tight text-foreground tabular-nums">
                                {showBalances ? formatCurrency(capitalLiquido) : 'R$ ••••••••'}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs">
                                <div className="flex items-center gap-1.5 text-muted-foreground">
                                    <span>Capital Projetado:</span>
                                    <strong className="font-semibold text-foreground tabular-nums">
                                        {showBalances ? formatCurrency(capitalFuturo) : 'R$ ••••••••'}
                                    </strong>
                                </div>
                                <span className="text-border">•</span>
                                <div className="flex items-center gap-1.5 text-muted-foreground">
                                    <span>Patrimônio Total da Empresa:</span>
                                    <strong className="font-bold text-foreground tabular-nums">
                                        {showBalances ? formatCurrency(patrimonioTotal) : 'R$ ••••••••'}
                                    </strong>
                                </div>
                            </div>
                        </div>

                        {/* 5 Asset Breakdown Cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-4 border-t border-border">
                            {/* Saldo Bancário */}
                            <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <div className="w-2 h-2 rounded-full bg-zinc-900 dark:bg-white shrink-0" />
                                    <span className="truncate">Saldo Bancos</span>
                                </div>
                                <div className="text-xs font-bold text-foreground tabular-nums truncate">
                                    {showBalances ? formatCurrency(finalBankBalance) : '••••'}
                                </div>
                                <div className="text-[9px] text-muted-foreground font-mono">
                                    {accounts.length} contas
                                </div>
                            </div>

                            {/* A Receber */}
                            <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <div className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                    <span className="truncate">A Receber</span>
                                </div>
                                <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
                                    {showBalances ? formatCurrency(finalFutureReceivables) : '••••'}
                                </div>
                                <div className="text-[9px] text-muted-foreground font-mono">
                                    Recebíveis futuros
                                </div>
                            </div>

                            {/* Aporte de Sócios */}
                            <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <div className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                    <span className="truncate">Aporte Sócio</span>
                                </div>
                                <div className="text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums truncate">
                                    {showBalances ? formatCurrency(finalOverdueReceivables) : '••••'}
                                </div>
                                <div className="text-[9px] text-muted-foreground font-mono">
                                    Aportes pendentes
                                </div>
                            </div>

                            {/* Estoque */}
                            <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 space-y-1">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <div className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                    <span className="truncate">Estoque Ativo</span>
                                </div>
                                <div className="text-xs font-bold text-foreground tabular-nums truncate">
                                    {showBalances ? formatCurrency(finalStockValue) : '••••'}
                                </div>
                                <div className="text-[9px] text-muted-foreground font-mono">
                                    Custo de mercadorias
                                </div>
                            </div>

                            {/* Containers */}
                            <div className="bg-muted/30 border border-border/70 rounded-lg p-2.5 space-y-1 col-span-2 sm:col-span-1">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                                    <span className="truncate">Em Trânsito</span>
                                </div>
                                <div className="text-xs font-bold text-foreground tabular-nums truncate">
                                    {showBalances ? formatCurrency(finalContainersValue) : '••••'}
                                </div>
                                <div className="text-[9px] text-muted-foreground font-mono">
                                    Contêineres
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Donut Asset Distribution Chart */}
                    <div className="lg:col-span-5 flex flex-col sm:flex-row items-center justify-center gap-6 bg-muted/20 p-5 rounded-xl border border-border">
                        <div className="w-[180px] h-[180px] relative shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie 
                                        data={hasPieData ? activePieData : [{ name: 'Sem Dados', value: 1, color: '#e4e4e7' }]} 
                                        cx="50%" 
                                        cy="50%" 
                                        innerRadius={55} 
                                        outerRadius={80} 
                                        paddingAngle={hasPieData && activePieData.length > 1 ? 4 : 0} 
                                        dataKey="value" 
                                        stroke="none"
                                    >
                                        {hasPieData ? (
                                            activePieData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))
                                        ) : (
                                            <Cell fill="#e4e4e7" />
                                        )}
                                    </Pie>
                                    {hasPieData && (
                                        <RechartsTooltip 
                                            contentStyle={{ 
                                                background: 'var(--card)', 
                                                border: '1px solid var(--border)', 
                                                borderRadius: '8px', 
                                                fontSize: '11px',
                                                boxShadow: '0 4px 12px rgba(0,0,0,0.08)' 
                                            }} 
                                            formatter={(val: any) => formatCurrency(Number(val))} 
                                        />
                                    )}
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center p-2">
                                <span className="text-muted-foreground text-[8px] uppercase tracking-widest font-bold">Patrimônio</span>
                                <span className="text-foreground text-[11px] font-bold mt-0.5 tabular-nums">
                                    {showBalances ? formatCurrency(patrimonioTotal) : '••••'}
                                </span>
                            </div>
                        </div>

                        {/* Chart Legend */}
                        <div className="space-y-2 text-xs w-full sm:w-auto">
                            {pieData.map((item, i) => {
                                const percent = patrimonioTotal > 0 ? ((item.value / patrimonioTotal) * 100).toFixed(1) : '0';
                                return (
                                    <div key={i} className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                                            <span className="text-muted-foreground text-[11px] truncate">{item.name}</span>
                                        </div>
                                        <span className="font-mono text-[10px] font-bold text-foreground">{percent}%</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                </div>
            </div>

            {/* ── 3. Bank Accounts & Connected Cards ── */}
            <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-sm font-bold text-foreground font-display flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-primary" />
                            <span>Contas Bancárias & Tesouraria Ativa</span>
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            Saldos em conta corrente e reservas operacionais sincronizadas.
                        </p>
                    </div>

                    <Button 
                        onClick={() => { setFormData({}); setIsAddOpen(true); }}
                        className="h-8 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Conta</span>
                    </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {accounts.map((account) => {
                        const softColor = softenColor(account.color, 10);
                        const isSantander = account.bankId === 'santander';

                        return (
                            <div 
                                key={account.id} 
                                className="bg-card border border-border rounded-xl p-4 shadow-2xs hover:border-border/80 transition-all flex flex-col justify-between group relative overflow-hidden"
                            >
                                {/* Top Brand & Menu Header */}
                                <div>
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div 
                                                className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shadow-2xs shrink-0 overflow-hidden"
                                                style={{ backgroundColor: account.color, color: '#fff' }}
                                            >
                                                {account.logoUrl ? (
                                                    <img 
                                                        src={account.logoUrl} 
                                                        alt={account.bankName} 
                                                        className={`w-full h-full object-contain ${isSantander ? 'p-0 scale-125' : 'p-1'}`} 
                                                    />
                                                ) : (
                                                    account.logo || (account.bankName || 'B').charAt(0)
                                                )}
                                            </div>

                                            <div className="min-w-0">
                                                <h3 className="font-bold text-sm text-foreground truncate font-display" title={account.bankName}>
                                                    {account.bankName}
                                                </h3>
                                                <p className="text-[11px] text-muted-foreground truncate" title={account.description || 'Conta Corrente'}>
                                                    {account.description || 'Conta Corrente'}
                                                </p>
                                            </div>
                                        </div>

                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button 
                                                    type="button"
                                                    className="w-7 h-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none shrink-0"
                                                >
                                                    <MoreHorizontal className="w-4 h-4" />
                                                </button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-44 bg-card border-border shadow-md rounded-lg p-1 text-xs">
                                                <DropdownMenuItem 
                                                    className="cursor-pointer flex items-center px-2.5 py-1.5 text-xs text-foreground hover:bg-muted rounded-md"
                                                    onSelect={() => openAdjust(account)}
                                                >
                                                    <DollarSign className="mr-2 w-3.5 h-3.5 text-primary" />
                                                    <span>Ajustar Saldo</span>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem 
                                                    className="cursor-pointer flex items-center px-2.5 py-1.5 text-xs text-foreground hover:bg-muted rounded-md"
                                                    onSelect={() => openEdit(account)}
                                                >
                                                    <Edit2 className="mr-2 w-3.5 h-3.5 text-muted-foreground" />
                                                    <span>Editar Dados</span>
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator className="bg-border my-1" />
                                                <DropdownMenuItem 
                                                    className="cursor-pointer flex items-center px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md"
                                                    onSelect={() => openDelete(account)}
                                                >
                                                    <Trash2 className="mr-2 w-3.5 h-3.5 text-rose-500" />
                                                    <span>Excluir Conta</span>
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    {/* Masked Card Number */}
                                    <div className="font-mono text-[11px] text-muted-foreground tracking-wider mb-2">
                                        {account.accountNumber}
                                    </div>
                                </div>

                                {/* Bottom Balance */}
                                <div 
                                    onClick={() => openAdjust(account)}
                                    className="pt-3 border-t border-border flex items-baseline justify-between cursor-pointer group/balance"
                                    title="Clique para ajustar o saldo desta conta"
                                >
                                    <div>
                                        <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground">Saldo Atual</span>
                                        <div className="text-base font-bold text-foreground font-display tabular-nums">
                                            {showBalances ? formatCurrency(account.balance) : 'R$ ••••••'}
                                        </div>
                                    </div>
                                    <span className="text-[10px] text-muted-foreground/60 group-hover/balance:text-primary transition-colors flex items-center gap-1 font-medium">
                                        <Pencil className="w-3 h-3" />
                                        <span>Ajustar</span>
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ── 4. Full Width Cashflow Analytics (6 Months) ── */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border">
                    <div>
                        <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-2">
                            <TrendingUp className="w-4 h-4 text-emerald-600" />
                            <span>Fluxo de Caixa Operacional (Últimos 6 Meses)</span>
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            Comparativo mensal consolidado de receitas liquidadas versus despesas pagas.
                        </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs">
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-zinc-900 dark:bg-white" />
                            <span className="text-muted-foreground">Receitas:</span>
                            <strong className="text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                                {showBalances ? formatCurrency(totalCashFlowInflow) : '••••'}
                            </strong>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-zinc-300 dark:bg-zinc-700" />
                            <span className="text-muted-foreground">Despesas:</span>
                            <strong className="text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
                                {showBalances ? formatCurrency(totalCashFlowOutflow) : '••••'}
                            </strong>
                        </div>
                        <div className="flex items-center gap-1.5 font-bold">
                            <span className="text-muted-foreground">Líquido:</span>
                            <span className={cn(
                                "tabular-nums font-mono px-2 py-0.5 rounded-md",
                                netCashFlowResult >= 0 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                            )}>
                                {showBalances ? formatCurrency(netCashFlowResult) : '••••'}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="h-[280px] w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={cashFlowData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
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
                            <RechartsTooltip 
                                cursor={{ fill: 'var(--muted)', opacity: 0.5 }} 
                                contentStyle={{ 
                                    background: 'var(--card)', 
                                    border: '1px solid var(--border)', 
                                    borderRadius: '8px', 
                                    fontSize: '11px',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.08)' 
                                }} 
                                formatter={(val: any) => formatCurrency(Number(val))} 
                            />
                            <Bar dataKey="receitas" name="Receitas" fill="#18181b" radius={[4, 4, 0, 0]} maxBarSize={36} />
                            <Bar dataKey="despesas" name="Despesas" fill="#d4d4d8" radius={[4, 4, 0, 0]} maxBarSize={36} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* ── 5. Recent Transactions / Banking Audit Log ── */}
            <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h3 className="font-bold text-sm text-foreground font-display flex items-center gap-2">
                            <ReceiptText className="w-4 h-4 text-primary" />
                            <span>Log Financeiro & Lançamentos Recentes</span>
                        </h3>
                        <p className="text-xs text-muted-foreground">
                            Últimas movimentações de entrada e saída registradas no sistema.
                        </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                            <Input 
                                placeholder="Filtrar lançamentos..." 
                                value={transactionSearch}
                                onChange={(e) => setTransactionSearch(e.target.value)}
                                className="w-48 sm:w-56 h-8 pl-8 pr-7 text-xs bg-background border-border shadow-2xs font-medium"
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

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs whitespace-nowrap">
                        <thead className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border">
                            <tr>
                                <th className="px-5 py-3 font-semibold">Tipo</th>
                                <th className="px-5 py-3 font-semibold">Descrição</th>
                                <th className="px-5 py-3 font-semibold">Conta / Origem</th>
                                <th className="px-5 py-3 font-semibold">Data Vencimento</th>
                                <th className="px-5 py-3 font-semibold text-right">Valor Líquido</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {filteredTransactions.slice(0, 15).map(tx => (
                                <tr key={tx.id} className="hover:bg-muted/30 transition-colors">
                                    <td className="px-5 py-3.5">
                                        {tx.type === 'in' ? (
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
                                    <td className="px-5 py-3.5 font-medium text-foreground max-w-[280px] truncate" title={tx.description}>
                                        {tx.description}
                                    </td>
                                    <td className="px-5 py-3.5 text-muted-foreground font-mono">
                                        {tx.account}
                                    </td>
                                    <td className="px-5 py-3.5 text-muted-foreground">
                                        {tx.date}
                                    </td>
                                    <td className={cn(
                                        "px-5 py-3.5 text-right font-mono font-bold text-xs tabular-nums",
                                        tx.type === 'in' ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"
                                    )}>
                                        {tx.type === 'in' ? '+' : '-'}{showBalances ? formatCurrency(tx.amount) : '••••'}
                                    </td>
                                </tr>
                            ))}
                            {filteredTransactions.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-5 py-12 text-center text-muted-foreground">
                                        Nenhum lançamento encontrado para a busca.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ── MODALS ── */}
            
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
                            <Select value={formData.bankId} onValueChange={(val) => setFormData({...formData, bankId: val})}>
                                <SelectTrigger id="bankSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full">
                                    <SelectValue placeholder="Selecione um banco..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-card border-border shadow-md">
                                    {AVAILABLE_BANKS.map(bank => (
                                        <SelectItem key={bank.id} value={bank.id} className="cursor-pointer text-xs">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px]" style={{ backgroundColor: bank.color, color: '#fff' }}>
                                                    {bank.logoUrl ? <img src={bank.logoUrl} alt={bank.name} className="w-full h-full object-contain p-[1px] bg-white rounded-full" /> : bank.logo}
                                                </div>
                                                {bank.name}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="accountNumber" className="text-[11px] font-medium text-foreground">Identificador / 4 últimos dígitos</Label>
                            <Input id="accountNumber" placeholder="•••• 1234" className="h-8 text-xs bg-background border-border shadow-2xs font-mono" value={formData.accountNumber || ''} onChange={(e) => setFormData({...formData, accountNumber: e.target.value})} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="description" className="text-[11px] font-medium text-foreground">Descrição / Finalidade (Opcional)</Label>
                            <Input id="description" placeholder="Ex: Matriz, Reserva Operacional..." className="h-8 text-xs bg-background border-border shadow-2xs" value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="balance" className="text-[11px] font-medium text-foreground">Saldo Inicial (R$)</Label>
                            <Input id="balance" type="number" placeholder="0.00" className="h-8 text-xs bg-background border-border shadow-2xs font-semibold" value={formData.balance || ''} onChange={(e) => setFormData({...formData, balance: e.target.value as any})} />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs" onClick={handleAddAccount} disabled={!formData.bankId}>Adicionar Conta</Button>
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
                                <SelectTrigger id="editBankSelect" className="h-8 text-xs bg-background border-border shadow-2xs w-full">
                                    <SelectValue placeholder="Selecione um banco..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-card border-border shadow-md">
                                    {AVAILABLE_BANKS.map(bank => (
                                        <SelectItem key={bank.id} value={bank.id} className="cursor-pointer text-xs">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px]" style={{ backgroundColor: bank.color, color: '#fff' }}>
                                                    {bank.logoUrl ? <img src={bank.logoUrl} alt={bank.name} className="w-full h-full object-contain p-[1px] bg-white rounded-full" /> : bank.logo}
                                                </div>
                                                {bank.name}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-accountNumber" className="text-[11px] font-medium text-foreground">Número da Conta</Label>
                            <Input id="edit-accountNumber" placeholder="•••• 1234" className="h-8 text-xs bg-background border-border shadow-2xs font-mono" value={formData.accountNumber || ''} onChange={(e) => setFormData({...formData, accountNumber: e.target.value})} />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-description" className="text-[11px] font-medium text-foreground">Descrição</Label>
                            <Input id="edit-description" placeholder="Ex: Matriz, Filial RJ..." className="h-8 text-xs bg-background border-border shadow-2xs" value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground" onClick={() => setIsEditOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs" onClick={handleEditAccount} disabled={!formData.bankId}>Salvar Alterações</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Ajustar Valor */}
            <Dialog open={isAdjustOpen} onOpenChange={setIsAdjustOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[425px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <DollarSign className="w-4 h-4 text-emerald-600" />
                            <span>Ajustar Saldo em Conta</span>
                        </DialogTitle>
                        <p className="text-xs text-muted-foreground">
                            Atualize o saldo bancário da conta <strong className="text-foreground">{selectedAccount?.bankName}</strong>.
                        </p>
                    </DialogHeader>
                    <div className="grid gap-3.5 py-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="adjust-balance" className="text-[11px] font-medium text-foreground">Novo Saldo Atual (R$)</Label>
                            <Input 
                                id="adjust-balance" 
                                type="number" 
                                step="0.01"
                                placeholder="0.00" 
                                className="h-10 text-lg font-bold font-display bg-background border-border shadow-2xs" 
                                value={formData.balance ?? ''} 
                                onChange={(e) => setFormData({...formData, balance: e.target.value as any})} 
                            />
                        </div>
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground" onClick={() => setIsAdjustOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs" onClick={handleAdjustBalance}>Atualizar Saldo</Button>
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
                        <p className="text-xs text-muted-foreground mt-2">
                            Tem certeza que deseja remover a conta <strong className="text-foreground">{selectedAccount?.bankName}</strong>? Esta ação removerá o saldo desta conta do seu capital líquido global.
                        </p>
                    </DialogHeader>
                    <DialogFooter className="gap-2 mt-4">
                        <Button variant="outline" size="sm" className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground" onClick={() => setIsDeleteOpen(false)}>Cancelar</Button>
                        <Button size="sm" className="h-8 px-4 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs" onClick={handleDeleteAccount}>Sim, excluir conta</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Editar Valores dos Indicadores */}
            <Dialog open={isEditMetricsOpen} onOpenChange={setIsEditMetricsOpen}>
                <DialogContent className="bg-card border-border rounded-xl shadow-xl sm:max-w-[500px] text-foreground">
                    <DialogHeader>
                        <DialogTitle className="text-base font-bold font-display text-foreground flex items-center gap-2">
                            <Pencil className="w-4 h-4 text-primary" />
                            <span>Editar Indicadores Financeiros Consolidados</span>
                        </DialogTitle>
                        <p className="text-xs text-muted-foreground">
                            Ajuste manualmente ou restaure os valores dos indicadores exibidos no card de Capital Líquido.
                        </p>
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
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground"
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
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground"
                                value={metricsForm.futureReceivables}
                                onChange={(e) => setMetricsForm({ ...metricsForm, futureReceivables: e.target.value })}
                            />
                        </div>

                        {/* Futuro Aporte do Sócio */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-overdueReceivables" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                                    Futuro Aporte do Sócio (R$)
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
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground"
                                value={metricsForm.overdueReceivables}
                                onChange={(e) => setMetricsForm({ ...metricsForm, overdueReceivables: e.target.value })}
                            />
                        </div>

                        {/* Estoque */}
                        <div className="space-y-1.5 p-3 rounded-lg bg-muted/30 border border-border">
                            <div className="flex justify-between items-center">
                                <Label htmlFor="metric-stock" className="text-[11px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                                    Estoque (R$)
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
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground"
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
                                className="h-8 text-xs bg-background border-border shadow-2xs font-semibold text-foreground"
                                value={metricsForm.containers}
                                onChange={(e) => setMetricsForm({ ...metricsForm, containers: e.target.value })}
                            />
                        </div>
                    </div>

                    <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between items-center gap-2 pt-3 border-t border-border">
                        <Button 
                            variant="ghost" 
                            size="sm" 
                            className="text-muted-foreground hover:text-foreground text-xs w-full sm:w-auto cursor-pointer"
                            onClick={handleResetMetrics}
                        >
                            Restaurar Automáticos
                        </Button>
                        <div className="flex gap-2 w-full sm:w-auto justify-end">
                            <Button 
                                variant="outline" 
                                size="sm"
                                className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground" 
                                onClick={() => setIsEditMetricsOpen(false)}
                            >
                                Cancelar
                            </Button>
                            <Button 
                                size="sm"
                                className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs" 
                                onClick={handleSaveMetrics}
                            >
                                Salvar Valores
                            </Button>
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}
