'use client';

import React from 'react';
import {
    ComposedChart,
    Line,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    ReferenceLine,
} from 'recharts';
import { HistoricalPoint, ForecastPoint } from '@/api/forecast';

interface Props {
    historical: HistoricalPoint[];
    forecast: ForecastPoint[];
    horizon: 30 | 60 | 90;
    stockoutDate?: string | null;
}

const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="bg-white border border-slate-100 shadow-lg rounded-xl px-3 py-2 text-xs">
            <p className="font-semibold text-slate-700 mb-1">{label}</p>
            {payload.map((p: any) => (
                <div key={p.name} className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                    <span className="text-slate-500">{p.name}:</span>
                    <span className="font-medium text-slate-800">{p.value?.toFixed(1)} un</span>
                </div>
            ))}
        </div>
    );
};

export function ForecastChart({ historical, forecast, horizon, stockoutDate }: Props) {
    // Build unified dataset: historical + forecast (sliced to horizon)
    const histData = historical.map(h => ({
        date: h.date.slice(5),   // MM-DD
        fullDate: h.date,
        real: h.qty,
        type: 'hist',
    }));

    const forecastSlice = forecast.slice(0, horizon);
    const forecData = forecastSlice.map(f => ({
        date: f.date.slice(5),
        fullDate: f.date,
        predicted: f.predicted,
        lower: f.lower,
        upper: f.upper,
        type: 'forecast',
    }));

    // Combine: show last 60 days of history + forecast
    const recentHist = histData.slice(-60);
    const data = [...recentHist, ...forecData];

    // X axis: show every 7th label to avoid clutter
    const tickFormatter = (val: string, idx: number) =>
        idx % 7 === 0 ? val : '';

    return (
        <ResponsiveContainer width="100%" height={320}>
            <ComposedChart data={data} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    tickLine={false}
                    tickFormatter={tickFormatter}
                />
                <YAxis
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    tickLine={false}
                    axisLine={false}
                    width={36}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 11, color: '#64748b' }}
                />

                {/* Confidence band (area) */}
                <Area
                    dataKey="upper"
                    stroke="none"
                    fill="#e0e7ff"
                    fillOpacity={0.6}
                    name="Limite Superior (80%)"
                    legendType="none"
                />
                <Area
                    dataKey="lower"
                    stroke="none"
                    fill="#ffffff"
                    fillOpacity={1}
                    name="Limite Inferior (80%)"
                    legendType="none"
                />

                {/* Historical line */}
                <Line
                    dataKey="real"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={false}
                    name="Vendas Reais"
                    connectNulls
                />

                {/* Forecast line (dashed) */}
                <Line
                    dataKey="predicted"
                    stroke="#10b981"
                    strokeWidth={2}
                    strokeDasharray="6 3"
                    dot={false}
                    name="Previsão"
                    connectNulls
                />

                {/* Stockout reference line */}
                {stockoutDate && (
                    <ReferenceLine
                        x={stockoutDate.slice(5)}
                        stroke="#ef4444"
                        strokeDasharray="4 2"
                        label={{ value: '⚠ Stockout', fontSize: 10, fill: '#ef4444' }}
                    />
                )}
            </ComposedChart>
        </ResponsiveContainer>
    );
}
