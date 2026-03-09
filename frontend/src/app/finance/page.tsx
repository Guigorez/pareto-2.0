"use client";

import { usePostings } from "@/hooks/use-finance";
import { ExecutiveSummary } from "@/components/modules/home/HomeWidgets";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DollarSign, TrendingUp, TrendingDown, Clock, AlertCircle } from "lucide-react";
import { startOfMonth, endOfMonth, isBefore, isAfter, isSameMonth, subMonths, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from "recharts";


export default function FinanceDashboardPage() {
    const today = new Date();
    const startDate = startOfMonth(today);
    const endDate = endOfMonth(today);

    const { data: postings, isLoading } = usePostings({
        limit: 1000,
    });

    const stats = useMemo(() => {
        if (!postings) return null;

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        const payable = postings.filter(p => p.type === 'payable');
        const receivable = postings.filter(p => p.type === 'receivable');

        const totalPayable = payable.reduce((acc, p) => acc + p.amount, 0);
        const totalReceivable = receivable.reduce((acc, p) => acc + p.amount, 0);

        const paidPayable = payable.filter(p => p.status === 'paid').reduce((acc, p) => acc + p.amount, 0);
        const paidReceivable = receivable.filter(p => p.status === 'paid').reduce((acc, p) => acc + p.amount, 0);

        const payableThisMonth = payable
            .filter(p => p.status === 'pending' && isSameMonth(parseISO(p.due_date), now))
            .reduce((acc, p) => acc + p.amount, 0);

        const receivableThisMonth = receivable
            .filter(p => p.status === 'pending' && isSameMonth(parseISO(p.due_date), now))
            .reduce((acc, p) => acc + p.amount, 0);

        const overdueTotal = postings
            .filter(p => p.status === 'overdue')
            .reduce((acc, p) => acc + p.amount, 0);

        // Chart Data (Last 6 months)
        const last6MonthsData = [];
        for (let i = 5; i >= 0; i--) {
            const monthDate = subMonths(now, i);
            const monthLabel = format(monthDate, 'MMM/yy', { locale: ptBR });

            const monthReceitas = receivable
                .filter(p => isSameMonth(parseISO(p.due_date), monthDate))
                .reduce((acc, p) => acc + p.amount, 0);

            const monthDespesas = payable
                .filter(p => isSameMonth(parseISO(p.due_date), monthDate))
                .reduce((acc, p) => acc + p.amount, 0);

            last6MonthsData.push({
                name: monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1),
                Receitas: monthReceitas,
                Despesas: monthDespesas,
            });
        }

        return {
            totalPayable,
            totalReceivable,
            paidPayable,
            paidReceivable,
            pendingPayable: totalPayable - paidPayable,
            pendingReceivable: totalReceivable - paidReceivable,
            payableThisMonth,
            receivableThisMonth,
            overdueTotal,
            balance: totalReceivable - totalPayable,
            chartData: last6MonthsData
        };
    }, [postings]);

    if (isLoading) {
        return (
            <div className="p-8 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map(i => <div key={i} className="h-32 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />)}
                </div>
                <div className="h-[400px] rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
        );
    }

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
        }).format(value);
    };

    return (
        <div className="p-8 space-y-8 max-w-[1600px] mx-auto">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold tracking-tight">Visão Geral Financeira</h1>
                <p className="text-muted-foreground text-sm">Acompanhe a saúde financeira da sua operação.</p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-3 opacity-10">
                        <TrendingDown size={48} className="text-red-500" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">Total a Pagar (Este Mês)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900 dark:text-white">
                            {formatCurrency(stats?.payableThisMonth || 0)}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">
                            Pendente no mês atual
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-3 opacity-10">
                        <TrendingUp size={48} className="text-emerald-500" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">Total a Receber (Este Mês)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900 dark:text-white">
                            {formatCurrency(stats?.receivableThisMonth || 0)}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">
                            Aguardando no mês atual
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-3 opacity-10">
                        <AlertCircle size={48} className="text-red-500" />
                    </div>
                    <CardHeader className="pb-2 flex flex-row items-center justify-between">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">Vencidos</CardTitle>
                        <Badge variant="destructive" className="ml-2">Vencidos</Badge>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900 dark:text-white">
                            {formatCurrency(stats?.overdueTotal || 0)}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">Títulos em atraso</p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden relative bg-slate-900 dark:bg-white">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Saldo Projetado</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-white dark:text-slate-900">
                            {formatCurrency(stats?.balance || 0)}
                        </div>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Acumulado do período</p>
                    </CardContent>
                </Card>
            </div>

            {/* Quick Actions / Info Placeholder */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="border-none shadow-sm h-[350px] bg-white dark:bg-slate-900 overflow-hidden relative">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-bold text-slate-600 dark:text-slate-400">Evolução Mensal (Últimos 6 meses)</CardTitle>
                    </CardHeader>
                    <CardContent className="h-[280px]">
                        {stats?.chartData && stats.chartData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={stats.chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" className="dark:stroke-slate-800" />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(value) => `R$ ${value >= 1000 ? (value / 1000).toFixed(0) + 'k' : value}`} />
                                    <RechartsTooltip
                                        formatter={(value) => formatCurrency(value as number)}
                                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                                        labelStyle={{ fontWeight: 'bold', color: '#0f172a' }}
                                    />
                                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                                    <Bar dataKey="Receitas" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                                    <Bar dataKey="Despesas" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={40} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                                Sem dados para exibir
                            </div>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm h-[350px] flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="text-center p-6">
                        <AlertCircle className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                        <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400">Distribuição por Categoria</h3>
                        <p className="text-xs text-slate-400 mt-1">Em breve, identifique onde você gasta mais.</p>
                    </div>
                </Card>
            </div>
        </div>
    );
}
