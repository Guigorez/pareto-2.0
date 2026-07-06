"use client";

import React, { useMemo, useState } from "react";
import { usePostings } from "@/hooks/use-finance";
import { useInventory } from "@/hooks/use-inventory";
import { useQuery } from "@tanstack/react-query";
import { getOperations, ImportOperation } from "@/api/purchase";
import { Eye, EyeOff, ArrowDownRight, ArrowUpRight, MoreHorizontal, Plus, Edit2, DollarSign, Trash2 } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, PieChart, Pie, Cell } from "recharts";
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

// Mock Initial Values
const MOCK_INVENTORY = 1000000;
const MOCK_CONTAINERS = 500000;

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

const AVAILABLE_BANKS = [
    { id: 'santander', name: 'Santander', color: '#ec0000', logo: 'S', logoUrl: '/logos/santander.png' },
    { id: 'caixa', name: 'Caixa Econômica', color: '#005ca9', logo: 'CEF', logoUrl: '/logos/caixa.png' },
    { id: 'nubank', name: 'Nubank', color: '#8A05BE', logo: 'N', logoUrl: '' },
    { id: 'itau', name: 'Itaú', color: '#ec7000', logo: 'I', logoUrl: '' },
    { id: 'bradesco', name: 'Bradesco', color: '#cc092f', logo: 'B', logoUrl: '' },
    { id: 'inter', name: 'Banco Inter', color: '#ff7a00', logo: 'IN', logoUrl: '' },
    { id: 'c6', name: 'C6 Bank', color: '#242424', logo: 'C6', logoUrl: '' },
];

const INITIAL_BANK_ACCOUNTS: BankAccount[] = [
  { id: 1, bankId: 'santander', bankName: 'Santander', accountNumber: '•••• 7788', balance: 180000, color: '#ec0000', logo: '', logoUrl: '/logos/santander.png', brand: 'Mastercard', description: 'Conta Matriz' },
  { id: 2, bankId: 'caixa', bankName: 'Caixa Econômica', accountNumber: '•••• 9876', balance: 15000, color: '#005ca9', logo: '', logoUrl: '/logos/caixa.png', brand: 'Elo', description: 'Reserva Operacional' },
];

// Fases da timeline onde o capital está "investido em trânsito"
const CONTAINER_ACTIVE_STATUSES = ['fabricacao', 'estufagem', 'embarcado', 'transporte', 'aduana'];

export default function FinanceDashboardPage() {
    const { data: postings, isLoading } = usePostings({ limit: 1000 });
    const { data: inventoryItems } = useInventory(500);
    const { data: importOperations } = useQuery({
        queryKey: ['import-operations'],
        queryFn: () => getOperations(),
    });
    const [showBalances, setShowBalances] = useState(true);

    const totalStockValue = useMemo(() => {
        if (!inventoryItems) return MOCK_INVENTORY;
        return inventoryItems.reduce((acc, item) => acc + (item.quantity * item.cost_price), 0);
    }, [inventoryItems]);

    const totalContainersValue = useMemo(() => {
        if (!importOperations) return MOCK_CONTAINERS;
        return importOperations
            .filter((op: ImportOperation) => CONTAINER_ACTIVE_STATUSES.includes(op.status))
            .reduce((acc: number, op: ImportOperation) => {
                const opTotal = op.containers?.reduce((s, c) => s + (c.final_total_cost || 0), 0) || 0;
                return acc + opTotal;
            }, 0);
    }, [importOperations]);

    // --- Bank Accounts State ---
    const [accounts, setAccounts] = useState<BankAccount[]>(INITIAL_BANK_ACCOUNTS);
    const [openMenuId, setOpenMenuId] = useState<number | null>(null);
    
    // Dialog States
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isAdjustOpen, setIsAdjustOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

    // Form States
    const [formData, setFormData] = useState<Partial<BankAccount>>({});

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
        setAccounts([...accounts, newAccount]);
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
        };

        setAccounts(accounts.map(acc => acc.id === selectedAccount.id ? { ...acc, ...updatedData } : acc));
        setIsEditOpen(false);
    };

    const handleAdjustBalance = () => {
        if (!selectedAccount) return;
        setAccounts(accounts.map(acc => acc.id === selectedAccount.id ? { ...acc, balance: Number(formData.balance) || 0 } : acc));
        setIsAdjustOpen(false);
    };

    const handleDeleteAccount = () => {
        if (!selectedAccount) return;
        setAccounts(accounts.filter(acc => acc.id !== selectedAccount.id));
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
            <div className="min-h-screen bg-transparent flex items-center justify-center">
                <div className="animate-pulse flex flex-col items-center">
                    <div className="w-12 h-12 rounded-full bg-black/10 mb-4" />
                    <p className="text-slate-400">Carregando painel financeiro...</p>
                </div>
            </div>
        );
    }

    const { totalFutureReceivables, totalOverdueReceivables, cashFlowData, recentTransactions } = stats;
    const liquidCash = currentBankBalance + totalFutureReceivables + totalOverdueReceivables;

    const pieData = [
        { name: 'Saldo Bancário', value: currentBankBalance, color: '#000000' },
        { name: 'A Receber', value: totalFutureReceivables, color: '#22c55e' },
        { name: 'A Receber Vencido', value: totalOverdueReceivables, color: '#f43f5e' },
        { name: 'Estoque', value: totalStockValue, color: '#f5a623' },
        { name: 'Containers', value: totalContainersValue, color: '#0070f3' },
    ];

    const activePieData = pieData.filter(item => item.value > 0);
    const hasPieData = activePieData.length > 0;

    return (
        <div className="bg-transparent min-h-screen w-full font-sans text-slate-900 animate-in fade-in duration-700">
            <div className="max-w-[1600px] mx-auto p-8 space-y-12">
                
                {/* HEADER */}
                <div className="relative">
                    <div className="absolute -top-10 right-0 z-20">
                        <button onClick={() => setShowBalances(!showBalances)} className="text-slate-400 hover:text-slate-700 text-sm flex items-center gap-2 transition-colors font-medium">
                            {showBalances ? <EyeOff size={16} /> : <Eye size={16} />}
                            {showBalances ? 'Ocultar Valores' : 'Exibir Valores'}
                        </button>
                    </div>

                    <div className="border border-slate-200 rounded-2xl bg-white p-10 relative overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-2 gap-12 mt-4">
                        <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-black/[0.02] rounded-full blur-[120px] pointer-events-none -translate-y-1/2" />
                        
                        <div className="relative z-10 flex flex-col justify-center">
                            <h2 className="text-slate-500 text-sm font-medium uppercase tracking-widest mb-3">Capital Líquido</h2>
                            <div className="flex flex-col mb-8">
                                <div className="flex items-baseline gap-4">
                                    <p className="text-5xl md:text-7xl font-semibold tracking-tighter text-black">
                                        {showBalances ? formatCurrency(liquidCash) : 'R$ ••••••'}
                                    </p>
                                </div>
                                <span className="text-slate-400 text-xs md:text-sm font-medium mt-1">
                                    Caixa Total: {showBalances ? formatCurrency(currentBankBalance) : 'R$ ••••••'}
                                </span>
                            </div>

                            <div className="flex flex-wrap gap-x-5 gap-y-4 border-t border-slate-100 pt-6 justify-between">
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1">
                                        <div className="w-2.5 h-2.5 rounded-sm bg-black shrink-0" />
                                        <span className="text-slate-500 text-[9px] font-semibold uppercase tracking-wider truncate">Saldo Bancário</span>
                                    </div>
                                    <p className="text-sm font-semibold text-black leading-none tabular-nums">{showBalances ? formatCurrency(currentBankBalance) : '••••'}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1">
                                        <div className="w-2.5 h-2.5 rounded-sm bg-green-500 shrink-0" />
                                        <span className="text-slate-500 text-[9px] font-semibold uppercase tracking-wider truncate">A Receber</span>
                                    </div>
                                    <p className="text-sm font-semibold text-green-600 leading-none tabular-nums">{showBalances ? formatCurrency(totalFutureReceivables) : '••••'}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1">
                                        <div className="w-2.5 h-2.5 rounded-sm bg-rose-500 shrink-0" />
                                        <span className="text-slate-500 text-[9px] font-semibold uppercase tracking-wider truncate">A Receber Vencido</span>
                                    </div>
                                    <p className="text-sm font-semibold text-rose-600 leading-none tabular-nums">{showBalances ? formatCurrency(totalOverdueReceivables) : '••••'}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1">
                                        <div className="w-2.5 h-2.5 rounded-sm bg-[#f5a623] shrink-0" />
                                        <span className="text-slate-500 text-[9px] font-semibold uppercase tracking-wider truncate">Estoque</span>
                                    </div>
                                    <p className="text-sm font-semibold text-black leading-none tabular-nums">{showBalances ? formatCurrency(totalStockValue) : '••••'}</p>
                                </div>
                                <div>
                                    <div className="flex items-center gap-1.5 mb-1">
                                        <div className="w-2.5 h-2.5 rounded-sm bg-[#0070f3] shrink-0" />
                                        <span className="text-slate-500 text-[9px] font-semibold uppercase tracking-wider truncate">Containers</span>
                                    </div>
                                    <p className="text-sm font-semibold text-black leading-none tabular-nums">{showBalances ? formatCurrency(totalContainersValue) : '••••'}</p>
                                </div>
                            </div>
                        </div>

                        <div className="relative z-10 flex items-center justify-end">
                            <div className="w-full max-w-[300px] h-[250px] relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie 
                                            data={hasPieData ? activePieData : [{ name: 'Sem Dados', value: 1, color: '#e2e8f0' }]} 
                                            cx="50%" 
                                            cy="50%" 
                                            innerRadius={70} 
                                            outerRadius={100} 
                                            paddingAngle={hasPieData && activePieData.length > 1 ? 5 : 0} 
                                            dataKey="value" 
                                            stroke="none"
                                        >
                                            {hasPieData ? (
                                                activePieData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                                ))
                                            ) : (
                                                <Cell fill="#e2e8f0" />
                                            )}
                                        </Pie>
                                        {hasPieData && (
                                            <RechartsTooltip contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', color: '#0f172a', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} formatter={(val: any) => formatCurrency(Number(val))} />
                                        )}
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <span className="text-slate-400 text-xs uppercase tracking-widest font-medium">Global</span>
                                </div>
                            </div>
                            
                            <div className="flex flex-col gap-4 ml-8">
                                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-black" /> <span className="text-slate-500 text-xs font-medium">Saldo Bancário</span></div>
                                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-green-500" /> <span className="text-slate-500 text-xs font-medium">A Receber</span></div>
                                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-rose-500" /> <span className="text-slate-500 text-xs font-medium">A Receber Vencido</span></div>
                                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-[#f5a623]" /> <span className="text-slate-500 text-xs font-medium">Estoque</span></div>
                                <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-[#0070f3]" /> <span className="text-slate-500 text-xs font-medium">Containers</span></div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* BANK CARDS */}
                <div>
                    <div className="flex justify-between items-end mb-6">
                        <h2 className="text-xl font-semibold text-black">Contas Vinculadas (Ativo Líquido)</h2>
                        <button 
                            onClick={() => { setFormData({}); setIsAddOpen(true); }}
                            className="text-sm text-slate-600 hover:text-black transition-colors border border-slate-200 px-4 py-2 rounded-lg bg-white hover:bg-slate-50 shadow-sm flex items-center gap-2"
                        >
                            <Plus size={16} /> Adicionar Conta
                        </button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-[920px]">
                        {accounts.map((account) => {
                            const softColor = softenColor(account.color, 10);
                            const isDark = getContrastColor(softColor) === 'dark';
                            const cardBg = `linear-gradient(135deg, ${softColor} 0%, ${adjustColorBrightness(softColor, -25)} 100%)`;
                            const isSantander = account.bankId === 'santander';
                            
                            return (
                                <div 
                                    key={account.id} 
                                    className={`p-5 border rounded-2xl transition-all group relative overflow-hidden flex flex-col h-[170px] w-full ${
                                        isDark 
                                            ? 'border-white/10 hover:border-white/20 hover:shadow-lg hover:shadow-black/10' 
                                            : 'border-slate-200 hover:border-slate-300 hover:shadow-md'
                                    }`}
                                    style={{ background: cardBg }}
                                >
                                    {/* Glassmorphism/Glow effect */}
                                    <div 
                                        className={`absolute top-0 right-0 w-32 h-32 rounded-full blur-[40px] pointer-events-none transition-opacity ${
                                            isDark 
                                                ? 'bg-white opacity-[0.12] group-hover:opacity-[0.22]' 
                                                : 'opacity-[0.08] group-hover:opacity-[0.15]'
                                        }`} 
                                        style={!isDark ? { backgroundColor: softColor } : undefined}
                                    />
                                    
                                    <div className="flex items-center justify-between mb-auto z-10 relative w-full">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm overflow-hidden bg-white shrink-0" style={{ color: softColor }}>
                                                {account.logoUrl ? (
                                                    <img 
                                                        src={account.logoUrl} 
                                                        alt={account.bankName} 
                                                        className={`w-full h-full object-contain transition-transform ${isSantander ? 'p-0 scale-[1.8]' : 'p-1'}`} 
                                                    />
                                                ) : (
                                                    account.logo
                                                )}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className={`font-semibold text-sm leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>{account.bankName}</span>
                                                {account.description && (
                                                    <span className={`text-[10px] font-medium truncate max-w-[120px] ${isDark ? 'text-white/60' : 'text-slate-500'}`}>
                                                        {account.description}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        
                                        <div className="relative">
                                            <button 
                                                onClick={() => setOpenMenuId(openMenuId === account.id ? null : account.id)}
                                                className={`flex items-center justify-center w-6 h-6 rounded-full transition-colors outline-none focus:ring-0 ${isDark ? 'text-white/60 hover:text-white hover:bg-white/10' : 'text-slate-400 hover:text-slate-600 hover:bg-slate-100'}`}
                                            >
                                                <MoreHorizontal size={16} />
                                            </button>
                                            
                                            {openMenuId === account.id && (
                                                <>
                                                    <div className="fixed inset-0 z-40" onClick={() => setOpenMenuId(null)} />
                                                    <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 shadow-lg rounded-xl p-1 z-50 animate-in fade-in slide-in-from-top-1 duration-100 origin-top-right">
                                                        <button 
                                                            onClick={() => { openEdit(account); setOpenMenuId(null); }} 
                                                            className="w-full flex items-center px-3 py-2 text-sm text-slate-600 hover:text-black hover:bg-slate-50 rounded-lg transition-colors text-left"
                                                        >
                                                            <Edit2 className="mr-2 h-4 w-4 text-slate-400" /> <span className="font-normal text-slate-600">Editar Conta</span>
                                                        </button>
                                                        <button 
                                                            onClick={() => { openAdjust(account); setOpenMenuId(null); }} 
                                                            className="w-full flex items-center px-3 py-2 text-sm text-slate-600 hover:text-black hover:bg-slate-50 rounded-lg transition-colors text-left"
                                                        >
                                                            <DollarSign className="mr-2 h-4 w-4 text-slate-400" /> <span className="font-normal text-slate-600">Ajustar Valor</span>
                                                        </button>
                                                        <div className="h-px bg-slate-100 my-1" />
                                                        <button 
                                                            onClick={() => { openDelete(account); setOpenMenuId(null); }} 
                                                            className="w-full flex items-center px-3 py-2 text-sm text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors text-left"
                                                        >
                                                            <Trash2 className="mr-2 h-4 w-4 text-red-400" /> <span className="font-normal text-red-500">Excluir Conta</span>
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    <div className="z-10 mt-4">
                                        <div className={`font-mono text-[11px] tracking-[0.2em] mb-2 ${isDark ? 'text-white/50' : 'text-slate-400'}`}>
                                            {account.accountNumber}
                                        </div>
                                        <div>
                                            <p className={`text-[8px] uppercase tracking-wider mb-0.5 font-medium ${isDark ? 'text-white/40' : 'text-slate-400'}`}>Atual</p>
                                            <p className={`font-semibold text-lg ${isDark ? 'text-white' : 'text-black'}`}>{showBalances ? formatCurrency(account.balance) : '••••'}</p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* FULL WIDTH BAR CHART */}
                <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-sm">
                    <div className="px-8 py-6 border-b border-slate-100 bg-white">
                        <h3 className="text-slate-800 font-medium text-sm">Receitas vs Despesas (Últimos 6 meses)</h3>
                    </div>
                    <div className="p-8 h-[350px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={cashFlowData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                                <CartesianGrid vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} dy={10} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} tickFormatter={(val) => `${val/1000}k`} />
                                <RechartsTooltip cursor={{fill: '#f8fafc'}} contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', color: '#0f172a', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} formatter={(val: any) => formatCurrency(Number(val))} />
                                <Bar dataKey="receitas" name="Receitas" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={40} />
                                <Bar dataKey="despesas" name="Despesas" fill="#e2e8f0" radius={[4, 4, 0, 0]} maxBarSize={40} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* FULL WIDTH TABLE */}
                <div className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-sm mb-12">
                    <div className="px-8 py-6 border-b border-slate-100 bg-white flex justify-between items-center">
                        <h3 className="text-slate-800 font-medium text-sm">Log Bancário (Histórico Recente)</h3>
                        <button className="text-xs text-slate-500 hover:text-black transition-colors flex items-center gap-1 font-medium">Ver todos &rarr;</button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="text-slate-500 border-b border-slate-100 bg-slate-50/50">
                                <tr>
                                    <th className="px-8 py-4 font-medium">Status</th>
                                    <th className="px-8 py-4 font-medium">Descrição</th>
                                    <th className="px-8 py-4 font-medium">Conta/Ref</th>
                                    <th className="px-8 py-4 font-medium">Data</th>
                                    <th className="px-8 py-4 font-medium text-right">Valor</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {recentTransactions.map(tx => (
                                    <tr key={tx.id} className="hover:bg-slate-50 transition-colors group">
                                        <td className="px-8 py-5">
                                            {tx.type === 'in' 
                                                ? <div className="flex items-center gap-2"><ArrowDownRight size={16} className="text-green-500"/><span className="text-green-600 font-medium">Entrada</span></div>
                                                : <div className="flex items-center gap-2"><ArrowUpRight size={16} className="text-slate-400"/><span className="text-slate-500 font-medium">Saída</span></div>
                                            }
                                        </td>
                                        <td className="px-8 py-5 font-medium text-slate-900">{tx.description}</td>
                                        <td className="px-8 py-5 text-slate-500">{tx.account}</td>
                                        <td className="px-8 py-5 text-slate-500">{tx.date}</td>
                                        <td className={`px-8 py-5 text-right tabular-nums text-base font-semibold ${tx.type === 'in' ? 'text-green-600' : 'text-slate-700'}`}>
                                            {tx.type === 'in' ? '+' : '-'}{showBalances ? formatCurrency(tx.amount) : '••••'}
                                        </td>
                                    </tr>
                                ))}
                                {recentTransactions.length === 0 && (
                                    <tr>
                                        <td colSpan={5} className="px-8 py-12 text-center text-slate-400">Nenhum lançamento encontrado.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

            </div>

            {/* --- MODALS --- */}
            
            {/* Modal Adicionar Conta */}
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogContent className="bg-white border-slate-200 rounded-2xl shadow-lg sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-slate-900 text-xl font-semibold">Adicionar Conta</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="bankSelect" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Instituição Bancária</Label>
                            <Select value={formData.bankId} onValueChange={(val) => setFormData({...formData, bankId: val})}>
                                <SelectTrigger id="bankSelect" className="border-slate-200 rounded-lg shadow-sm w-full">
                                    <SelectValue placeholder="Selecione um banco..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-white border-slate-200 rounded-lg shadow-md">
                                    {AVAILABLE_BANKS.map(bank => (
                                        <SelectItem key={bank.id} value={bank.id} className="cursor-pointer hover:bg-slate-50 focus:bg-slate-50">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px]" style={{ backgroundColor: bank.color, color: '#fff' }}>
                                                    {bank.logoUrl ? <img src={bank.logoUrl} className="w-full h-full object-contain p-[1px] bg-white rounded-full" /> : bank.logo}
                                                </div>
                                                {bank.name}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="accountNumber" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Número (4 últimos)</Label>
                            <Input id="accountNumber" placeholder="•••• 1234" className="border-slate-200 rounded-lg shadow-sm font-mono" value={formData.accountNumber || ''} onChange={(e) => setFormData({...formData, accountNumber: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="description" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Descrição (Opcional)</Label>
                            <Input id="description" placeholder="Ex: Matriz, Filial RJ..." className="border-slate-200 rounded-lg shadow-sm" value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="balance" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Saldo Atual (R$)</Label>
                            <Input id="balance" type="number" placeholder="0.00" className="border-slate-200 rounded-lg shadow-sm" value={formData.balance || ''} onChange={(e) => setFormData({...formData, balance: e.target.value as any})} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" className="border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
                        <Button className="bg-black hover:bg-slate-800 text-white rounded-lg" onClick={handleAddAccount} disabled={!formData.bankId}>Adicionar Conta</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Editar Conta */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent className="bg-white border-slate-200 rounded-2xl shadow-lg sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-slate-900 text-xl font-semibold">Editar {selectedAccount?.bankName}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="editBankSelect" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Instituição Bancária</Label>
                            <Select value={formData.bankId} onValueChange={(val) => setFormData({...formData, bankId: val})}>
                                <SelectTrigger id="editBankSelect" className="border-slate-200 rounded-lg shadow-sm w-full">
                                    <SelectValue placeholder="Selecione um banco..." />
                                </SelectTrigger>
                                <SelectContent usePortal={false} className="bg-white border-slate-200 rounded-lg shadow-md">
                                    {AVAILABLE_BANKS.map(bank => (
                                        <SelectItem key={bank.id} value={bank.id} className="cursor-pointer hover:bg-slate-50 focus:bg-slate-50">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-full flex items-center justify-center font-bold text-[8px]" style={{ backgroundColor: bank.color, color: '#fff' }}>
                                                    {bank.logoUrl ? <img src={bank.logoUrl} className="w-full h-full object-contain p-[1px] bg-white rounded-full" /> : bank.logo}
                                                </div>
                                                {bank.name}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="edit-accountNumber" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Número (4 últimos)</Label>
                            <Input id="edit-accountNumber" placeholder="•••• 1234" className="border-slate-200 rounded-lg shadow-sm font-mono" value={formData.accountNumber || ''} onChange={(e) => setFormData({...formData, accountNumber: e.target.value})} />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="edit-description" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Descrição (Opcional)</Label>
                            <Input id="edit-description" placeholder="Ex: Matriz, Filial RJ..." className="border-slate-200 rounded-lg shadow-sm" value={formData.description || ''} onChange={(e) => setFormData({...formData, description: e.target.value})} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" className="border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg" onClick={() => setIsEditOpen(false)}>Cancelar</Button>
                        <Button className="bg-black hover:bg-slate-800 text-white rounded-lg" onClick={handleEditAccount} disabled={!formData.bankId}>Salvar Alterações</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Ajustar Valor */}
            <Dialog open={isAdjustOpen} onOpenChange={setIsAdjustOpen}>
                <DialogContent className="bg-white border-slate-200 rounded-2xl shadow-lg sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-slate-900 text-xl font-semibold">Ajustar Saldo</DialogTitle>
                        <p className="text-sm text-slate-500">Atualize o saldo atual da conta <span className="font-semibold text-slate-900">{selectedAccount?.bankName}</span>.</p>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="adjust-balance" className="text-slate-600 text-xs uppercase tracking-wider font-medium">Novo Saldo (R$)</Label>
                            <Input id="adjust-balance" type="number" placeholder="0.00" className="border-slate-200 rounded-lg shadow-sm text-2xl font-semibold py-6" value={formData.balance || ''} onChange={(e) => setFormData({...formData, balance: e.target.value as any})} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" className="border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg" onClick={() => setIsAdjustOpen(false)}>Cancelar</Button>
                        <Button className="bg-green-600 hover:bg-green-700 text-white rounded-lg" onClick={handleAdjustBalance}>Atualizar Saldo</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal Excluir Conta */}
            <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <DialogContent className="bg-white border-red-100 rounded-2xl shadow-lg sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-red-600 text-xl font-semibold">Excluir Conta?</DialogTitle>
                        <p className="text-sm text-slate-600 mt-2">Tem certeza que deseja remover a conta <span className="font-bold text-slate-900">{selectedAccount?.bankName}</span>? Esta ação removerá o saldo desta conta do seu capital líquido global.</p>
                    </DialogHeader>
                    <DialogFooter className="mt-4">
                        <Button variant="outline" className="border-slate-200 hover:bg-slate-50 text-slate-600 rounded-lg" onClick={() => setIsDeleteOpen(false)}>Cancelar</Button>
                        <Button className="bg-red-500 hover:bg-red-600 text-white rounded-lg" onClick={handleDeleteAccount}>Sim, excluir conta</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div>
    );
}
