import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { WidgetConfig } from "@/config/metric-catalog";
import { fetchMetricData } from "@/lib/meeting-data-fetcher";
import { getMetricDefinition } from "@/config/metric-catalog";
import { Loader2, Trash2, GripHorizontal } from "lucide-react";
import {
    BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie,
    XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend, Cell
} from "recharts";
import { Button } from "@/components/ui/button";

interface MeetingChartWidgetProps {
    config: WidgetConfig;
    onRemove?: (id: string) => void;
    isEditMode?: boolean;
}

const COLORS = ['#0f172a', '#3b82f6', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#6366f1'];

export function MeetingChartWidget({ config, onRemove, isEditMode = false }: MeetingChartWidgetProps) {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const definition = getMetricDefinition(config.metricKey);

    useEffect(() => {
        let mounted = true;
        const loadData = async () => {
            setLoading(true);
            setError(null);
            try {
                const result = await fetchMetricData(config.metricKey, config.period);
                if (mounted) setData(result);
            } catch (err: any) {
                if (mounted) setError(err.message || "Erro ao carregar dados");
            } finally {
                if (mounted) setLoading(false);
            }
        };

        loadData();
        return () => { mounted = false; };
    }, [config.metricKey, config.period]);

    const formatValue = (val: any, formatter?: string) => {
        if (typeof val !== 'number') return val;
        if (formatter === 'currency') return `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        if (formatter === 'percent') return `${val.toFixed(1)}%`;
        if (formatter === 'number') return val.toLocaleString('pt-BR');
        return val;
    };

    const renderChart = () => {
        if (!data || !data.data || data.type === 'kpi') return null;

        const chartData = data.data;
        const seriesKeys = data.seriesKeys || [];
        const customColors = data.colors || COLORS;

        const commonMargin = { top: 10, right: 10, left: -20, bottom: 0 };

        // Custom Tooltip for Recharts
        const CustomTooltip = ({ active, payload, label }: any) => {
            if (active && payload && payload.length) {
                return (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-lg shadow-lg text-sm">
                        <p className="font-bold mb-2 text-slate-900 dark:text-slate-100">{label}</p>
                        {payload.map((entry: any, index: number) => (
                            <div key={index} className="flex items-center gap-2 mb-1">
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
                                <span className="text-slate-500">{entry.name}:</span>
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                    {formatValue(entry.value, data.valueFormatter)}
                                </span>
                            </div>
                        ))}
                    </div>
                );
            }
            return null;
        };

        if (config.chartType === 'line') {
            return (
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={commonMargin}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(v) => formatValue(v, data.valueFormatter)} />
                        <RechartsTooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                        {seriesKeys.map((key: string, i: number) => (
                            <Line key={key} type="monotone" dataKey={key} stroke={customColors[i % customColors.length]} strokeWidth={3} dot={{ r: 4, strokeWidth: 2 }} activeDot={{ r: 6 }} />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            );
        }

        if (config.chartType === 'bar' || config.chartType === 'stacked-bar') {
            const isStacked = config.chartType === 'stacked-bar';
            return (
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={commonMargin}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(v) => formatValue(v, data.valueFormatter)} />
                        <RechartsTooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                        {seriesKeys.map((key: string, i: number) => (
                            <Bar key={key} dataKey={key} fill={customColors[i % customColors.length]} radius={isStacked ? [0, 0, 0, 0] : [4, 4, 0, 0]} stackId={isStacked ? "a" : undefined} maxBarSize={50} />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            );
        }

        if (config.chartType === 'area') {
            return (
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={commonMargin}>
                        <defs>
                            {seriesKeys.map((key: string, i: number) => (
                                <linearGradient key={`color-${key}`} id={`color-${key}`} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={customColors[i % customColors.length]} stopOpacity={0.3} />
                                    <stop offset="95%" stopColor={customColors[i % customColors.length]} stopOpacity={0} />
                                </linearGradient>
                            ))}
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(v) => formatValue(v, data.valueFormatter)} />
                        <RechartsTooltip content={<CustomTooltip />} />
                        <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                        {seriesKeys.map((key: string, i: number) => (
                            <Area key={key} type="monotone" dataKey={key} stroke={customColors[i % customColors.length]} fillOpacity={1} fill={`url(#color-${key})`} strokeWidth={2} />
                        ))}
                    </AreaChart>
                </ResponsiveContainer>
            );
        }

        if (config.chartType === 'pie') {
            return (
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={chartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey={seriesKeys[0]}
                        >
                            {chartData.map((entry: any, index: number) => (
                                <Cell key={`cell-${index}`} fill={customColors[index % customColors.length]} />
                            ))}
                        </Pie>
                        <RechartsTooltip content={<CustomTooltip />} />
                        <Legend layout="vertical" verticalAlign="middle" align="right" iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                    </PieChart>
                </ResponsiveContainer>
            );
        }

        if (config.chartType === 'table' || data.type === 'table') {
            return (
                <div className="w-full h-full overflow-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 dark:bg-slate-800/50 sticky top-0">
                            <tr>
                                <th className="px-4 py-3 font-medium">Nome</th>
                                {seriesKeys.map((k: string) => (
                                    <th key={k} className="px-4 py-3 font-medium text-right">{k}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {chartData.map((row: any, i: number) => (
                                <tr key={i} className="border-b border-slate-100 dark:border-slate-800 last:border-0 hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                                    {seriesKeys.map((k: string) => (
                                        <td key={k} className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                                            {formatValue(row[k], data.valueFormatter)}
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
        }

        return <div className="flex items-center justify-center h-full text-slate-400">Gráfico não suportado</div>;
    };

    const renderKPI = () => {
        if (!data || data.type !== 'kpi') return null;
        const kpi = data.data;

        let statusColor = "text-slate-900 dark:text-white";
        if (kpi.status === 'good') statusColor = "text-emerald-600 dark:text-emerald-400";
        if (kpi.status === 'bad') statusColor = "text-rose-600 dark:text-rose-400";

        return (
            <div className="flex flex-col items-center justify-center h-full text-center p-4">
                <div className="text-sm font-medium text-slate-500 mb-2">{kpi.label}</div>
                <div className={`text-4xl md:text-5xl font-bold tracking-tight ${statusColor}`}>
                    {kpi.prefix || ''}{formatValue(kpi.value, kpi.valueFormatter)}{kpi.suffix || ''}
                </div>
            </div>
        );
    };

    const getPeriodLabel = (p: string) => {
        const map: Record<string, string> = {
            this_month: "Este Mês",
            last_month: "Mês Passado",
            last_3_months: "Últimos 3 Meses",
            last_6_months: "Últimos 6 Meses",
            this_year: "Este Ano",
            last_12_months: "Últimos 12 Meses"
        };
        return map[p] || p;
    };

    // Calculate column span based on widget config
    const colSpan = config.w === 2 ? "col-span-1 lg:col-span-2" : "col-span-1";

    return (
        <Card className={`relative group border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col ${colSpan} min-h-[350px]`}>
            {isEditMode && (
                <div className="absolute top-2 right-2 z-10 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="p-2 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm rounded-md shadow-sm border border-slate-200 dark:border-slate-800 cursor-move">
                        <GripHorizontal className="h-4 w-4 text-slate-500" />
                    </div>
                    {onRemove && (
                        <Button variant="destructive" size="icon" className="h-8 w-8" onClick={() => onRemove(config.id)}>
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            )}

            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
                    {config.title || definition?.label || "Métrica Desconhecida"}
                </CardTitle>
                <CardDescription className="text-xs">
                    {definition?.category} • {getPeriodLabel(config.period)}
                </CardDescription>
            </CardHeader>
            <CardContent className="flex-1 relative pb-6">
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-slate-950/50 z-10">
                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    </div>
                )}
                {error && (
                    <div className="absolute inset-0 flex items-center justify-center text-rose-500 text-sm p-4 text-center z-10">
                        {error}
                    </div>
                )}
                {!loading && !error && data && (
                    data.type === 'kpi' ? renderKPI() : renderChart()
                )}
            </CardContent>
        </Card>
    );
}
