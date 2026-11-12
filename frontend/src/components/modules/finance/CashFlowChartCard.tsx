"use client";

import React from "react";
import { TrendingUp, Calendar, CalendarDays, CalendarRange } from "lucide-react";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip as RechartsTooltip,
} from "recharts";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatCurrency } from "@/lib/utils";

export interface CashFlowPoint {
    month: string;
    receitas: number;
    despesas: number;
}

interface ChartPayloadItem {
    dataKey?: string | number;
    value?: number | string;
}

interface CustomChartTooltipProps {
    active?: boolean;
    payload?: ChartPayloadItem[];
    label?: string;
    incomeColor: string;
    expenseColor: string;
}

function CustomChartTooltip({ active, payload, label, incomeColor, expenseColor }: CustomChartTooltipProps) {
    if (active && payload && payload.length) {
        const inc = Number(payload.find((p) => p.dataKey === "receitas")?.value || 0);
        const exp = Number(payload.find((p) => p.dataKey === "despesas")?.value || 0);
        return (
            <div className="bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 text-foreground p-3 rounded-xl shadow-lg text-xs space-y-2 min-w-[175px]">
                <p className="font-medium text-zinc-500 dark:text-zinc-400 border-b border-zinc-200/80 dark:border-zinc-800/80 pb-1.5 text-[11px]">
                    {label}
                </p>
                <div className="flex justify-between items-center gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: incomeColor }} /> Receitas
                    </span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatCurrency(inc)}
                    </span>
                </div>
                <div className="flex justify-between items-center gap-4">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: expenseColor }} /> Despesas
                    </span>
                    <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        {formatCurrency(exp)}
                    </span>
                </div>
            </div>
        );
    }
    return null;
}

export type CashFlowPeriod = "6m" | "12m" | "this_year";

interface CashFlowChartCardProps {
    data: CashFlowPoint[];
    selectedPeriod: CashFlowPeriod;
    onPeriodChange: (period: CashFlowPeriod) => void;
    showBalances: boolean;
    totalInflow: number;
    className?: string;
}

export function CashFlowChartCard({
    data,
    selectedPeriod,
    onPeriodChange,
    showBalances,
    totalInflow,
    className,
}: CashFlowChartCardProps) {
    const incomeColor = "var(--chart-1)";
    const expenseColor = "var(--chart-2)";
    const periodLabel =
        selectedPeriod === "6m"
            ? "Últimos 6 meses"
            : selectedPeriod === "12m"
            ? "Últimos 12 meses"
            : "Ano Atual";

    return (
        <div className={`rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-5 shadow-xs space-y-4 ${className || ""} card-surface-elevated`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            <span>Fluxo de Caixa Operacional</span>
                        </h2>
                        <span className="text-xs text-muted-foreground">({periodLabel})</span>
                    </div>
                    <div className="text-2xl font-bold font-mono tracking-tight text-foreground mt-1 tabular-nums">
                        {showBalances ? formatCurrency(totalInflow) : "R$ ••••••••"}
                        <span className="text-xs font-sans font-normal text-muted-foreground ml-2">
                            total de entradas no período
                        </span>
                    </div>
                </div>

                {/* Controles do Gráfico e Legenda */}
                <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-3 text-xs">
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: incomeColor }} />
                            <span className="text-muted-foreground font-medium">Receitas</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: expenseColor }} />
                            <span className="text-muted-foreground font-medium">Despesas</span>
                        </div>
                    </div>

                    <SegmentedControl
                        size="sm"
                        value={selectedPeriod}
                        onChange={onPeriodChange}
                        items={[
                            { id: "6m", label: "6 Meses", icon: Calendar },
                            { id: "12m", label: "12 Meses", icon: CalendarDays },
                            { id: "this_year", label: "Este Ano", icon: CalendarRange },
                        ]}
                    />
                </div>
            </div>

            {/* Gráfico de Barras Recharts */}
            <div className="h-[220px] w-full pt-2 sm:h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data} margin={{ top: 10, right: 10, left: -15, bottom: 0 }} barGap={6}>
                        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" opacity={0.6} />
                        <XAxis
                            dataKey="month"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                            dy={8}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: "var(--muted-foreground)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                            tickFormatter={(val) => `${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                        />
                        <RechartsTooltip content={<CustomChartTooltip incomeColor={incomeColor} expenseColor={expenseColor} />} cursor={{ fill: "var(--muted)", opacity: 0.3 }} />
                        <Bar
                            dataKey="receitas"
                            name="Receitas"
                            fill={incomeColor}
                            radius={[5, 5, 0, 0]}
                            maxBarSize={32}
                        />
                        <Bar
                            dataKey="despesas"
                            name="Despesas"
                            fill={expenseColor}
                            radius={[5, 5, 0, 0]}
                            maxBarSize={32}
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
