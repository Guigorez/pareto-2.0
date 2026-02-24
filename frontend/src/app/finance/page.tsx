"use client";

import { usePostings } from "@/hooks/use-finance";
import { ExecutiveSummary } from "@/components/modules/home/HomeWidgets";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, TrendingUp, TrendingDown, Clock, AlertCircle } from "lucide-react";
import { startOfMonth, endOfMonth, isBefore, isAfter } from "date-fns";
import { useMemo } from "react";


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

        const overduePayable = payable.filter(p => p.status !== 'paid' && isBefore(new Date(p.due_date), now)).reduce((acc, p) => acc + p.amount, 0);

        return {
            totalPayable,
            totalReceivable,
            paidPayable,
            paidReceivable,
            pendingPayable: totalPayable - paidPayable,
            pendingReceivable: totalReceivable - paidReceivable,
            overduePayable,
            balance: totalReceivable - totalPayable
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
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">Total a Pagar</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900 dark:text-white">
                            {formatCurrency(stats?.totalPayable || 0)}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">
                            <span className="font-bold text-rose-500">{formatCurrency(stats?.overduePayable || 0)}</span> vencidos
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-3 opacity-10">
                        <TrendingUp size={48} className="text-emerald-500" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">Total a Receber</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900 dark:text-white">
                            {formatCurrency(stats?.totalReceivable || 0)}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">
                            Aguardando <span className="font-bold text-blue-500">{formatCurrency(stats?.pendingReceivable || 0)}</span>
                        </p>
                    </CardContent>
                </Card>

                <Card className="border-none shadow-sm bg-white dark:bg-slate-900 overflow-hidden relative">
                    <div className="absolute top-0 right-0 p-3 opacity-10">
                        <Clock size={48} className="text-amber-500" />
                    </div>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase tracking-widest">Fluxo Pendente</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900 dark:text-white">
                            {formatCurrency((stats?.pendingReceivable || 0) - (stats?.pendingPayable || 0))}
                        </div>
                        <p className="text-[10px] text-slate-500 mt-1">Próximos compromissos</p>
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
                <Card className="border-none shadow-sm h-[300px] flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="text-center p-6">
                        <AlertCircle className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                        <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-400">Gráfico de Fluxo de Caixa</h3>
                        <p className="text-xs text-slate-400 mt-1">Em breve, acompanhe a evolução diária.</p>
                    </div>
                </Card>

                <Card className="border-none shadow-sm h-[300px] flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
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
