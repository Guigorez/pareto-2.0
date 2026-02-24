'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { TrendingUp, AlertTriangle, CheckCircle, Loader2, Search, Zap, Activity, Package } from 'lucide-react';
import { forecastApi, SkuForecast, RiskItem } from '@/api/forecast';
import { ForecastChart } from '@/components/modules/forecasting/ForecastChart';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/* ---- Helpers ---- */
const RISK_STYLES = {
    critical: { bg: 'bg-red-50 border-red-200', text: 'text-red-700', icon: AlertTriangle, label: 'Crítico', dot: 'bg-red-500' },
    warning: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', icon: AlertTriangle, label: 'Atenção', dot: 'bg-amber-500' },
    safe: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', icon: CheckCircle, label: 'Seguro', dot: 'bg-emerald-500' },
};

function fmtNum(n: number | null | undefined) {
    if (n == null) return '—';
    return Math.round(n).toLocaleString('pt-BR');
}

/* ---- Risk Card ---- */
function RiskCard({ item, onSelect }: { item: RiskItem; onSelect: (sku: string) => void }) {
    const s = RISK_STYLES[item.risk_level] ?? RISK_STYLES.safe;
    const Icon = s.icon;
    return (
        <button
            onClick={() => onSelect(item.sku)}
            className={cn(
                'text-left w-full rounded-xl border p-3 transition-all hover:shadow-md active:scale-[0.98]',
                s.bg,
            )}
        >
            <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <div className={cn('w-2 h-2 rounded-full flex-shrink-0 mt-0.5', s.dot)} />
                    <span className="font-semibold text-sm text-slate-800 truncate">{item.sku}</span>
                </div>
                <span className={cn('text-xs font-medium flex-shrink-0', s.text)}>{s.label}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-600">
                <span>Estoque: <strong>{fmtNum(item.current_stock)}</strong> un</span>
                <span>Prev. 30d: <strong>{fmtNum(item.forecast_30d)}</strong> un</span>
                {item.days_until_stockout != null && (
                    <span className={cn('col-span-2 font-semibold', s.text)}>
                        ⚠ Stockout em {item.days_until_stockout} dias
                    </span>
                )}
            </div>
        </button>
    );
}

/* ---- KPI Card ---- */
function KpiCard({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
    return (
        <div className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm">
            <p className="text-xs text-slate-500 font-medium uppercase tracking-wide">{label}</p>
            <p className={cn('text-2xl font-bold mt-1', color ?? 'text-slate-800')}>{value}</p>
            {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
        </div>
    );
}

/* ---- Main Page ---- */
export default function ForecastPage() {
    const searchParams = useSearchParams();
    const paramSku = searchParams.get('sku') ?? '';

    const [sku, setSku] = useState(paramSku);
    const [input, setInput] = useState(paramSku);
    const [forecast, setForecast] = useState<SkuForecast | null>(null);
    const [risks, setRisks] = useState<RiskItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadingRisk, setLoadingRisk] = useState(true);
    const [horizon, setHorizon] = useState<30 | 60 | 90>(30);
    const [alertsLoading, setAlertsLoading] = useState(false);

    // Load risk panel on mount
    useEffect(() => {
        forecastApi.getTopRisk(10)
            .then(d => setRisks(d.risks))
            .catch(() => { })
            .finally(() => setLoadingRisk(false));
    }, []);

    // Load forecast when SKU changes
    const loadForecast = useCallback(async (skuToLoad: string) => {
        if (!skuToLoad.trim()) return;
        setLoading(true);
        setForecast(null);
        try {
            const data = await forecastApi.getSku(skuToLoad.trim());
            setForecast(data);
        } catch (err: any) {
            const msg = err?.response?.data?.detail ?? 'SKU não encontrado ou sem dados suficientes.';
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (sku) loadForecast(sku);
    }, [sku, loadForecast]);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        setSku(input);
    };

    const generateAlerts = async () => {
        setAlertsLoading(true);
        try {
            const res = await forecastApi.generateAlerts();
            toast.success(`${res.alerts_created} alerta(s) de stockout criado(s) no sino de notificações.`);
        } catch {
            toast.error('Erro ao gerar alertas.');
        } finally {
            setAlertsLoading(false);
        }
    };

    const modelLabel: Record<string, string> = {
        holt_winters_seasonal: 'Holt-Winters Sazonal',
        double_exponential: 'Dupla Exponencial',
        simple_exponential: 'Exponencial Simples',
        naive_mean: 'Média Simples',
        naive_fallback: 'Fallback (dados insuficientes)',
    };

    return (
        <div className="min-h-screen bg-slate-50/50 p-4 md:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-indigo-600" />
                        Previsão de Demanda
                    </h1>
                    <p className="text-sm text-slate-500 mt-0.5">
                        Forecast por SKU via Holt-Winters + IA
                    </p>
                </div>
                <button
                    onClick={generateAlerts}
                    disabled={alertsLoading}
                    className="flex items-center gap-2 px-3 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-60"
                >
                    {alertsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                    Gerar Alertas de Stockout
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left: Risk Panel */}
                <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                        Top Risco de Stockout
                    </h2>
                    {loadingRisk ? (
                        <div className="flex justify-center py-8">
                            <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
                        </div>
                    ) : risks.length === 0 ? (
                        <div className="text-sm text-slate-400 py-6 text-center">
                            Nenhum SKU com risco calculado.
                            <br />Reinicie o backend e tente novamente.
                        </div>
                    ) : (
                        risks.map(r => (
                            <RiskCard key={r.sku} item={r} onSelect={s => { setSku(s); setInput(s); }} />
                        ))
                    )}
                </div>

                {/* Right: Forecast Detail */}
                <div className="lg:col-span-2 space-y-4">
                    {/* Search */}
                    <form onSubmit={handleSearch} className="flex gap-2">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input
                                value={input}
                                onChange={e => setInput(e.target.value)}
                                placeholder="Digite o SKU do produto..."
                                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300"
                            />
                        </div>
                        <button
                            type="submit"
                            className="px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
                        >
                            Prever
                        </button>
                    </form>

                    {loading && (
                        <div className="flex flex-col items-center justify-center bg-white border border-slate-100 rounded-xl h-64 gap-3">
                            <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
                            <p className="text-sm text-slate-500">Calculando previsão...</p>
                        </div>
                    )}

                    {!loading && forecast && (
                        <>
                            {/* KPI Cards */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <KpiCard
                                    label="Estoque Atual"
                                    value={fmtNum(forecast.current_stock)}
                                    sub="unidades"
                                    color={
                                        forecast.stockout.risk_level === 'critical' ? 'text-red-600'
                                            : forecast.stockout.risk_level === 'warning' ? 'text-amber-600'
                                                : 'text-emerald-600'
                                    }
                                />
                                <KpiCard label="Prev. 30 dias" value={fmtNum(forecast.totals.forecast_30d)} sub="un previstas" />
                                <KpiCard label="Prev. 60 dias" value={fmtNum(forecast.totals.forecast_60d)} sub="un previstas" />
                                <KpiCard
                                    label={forecast.mape ? `MAPE ${forecast.mape.toFixed(1)}%` : 'Precisão'}
                                    value={forecast.mape ? (forecast.mape < 15 ? '🟢 Alta' : forecast.mape < 25 ? '🟡 Média' : '🔴 Baixa') : '—'}
                                    sub={modelLabel[forecast.model_type] ?? forecast.model_type}
                                />
                            </div>

                            {/* Stockout alert */}
                            {forecast.stockout.days_until_stockout != null && (
                                <div className={cn(
                                    'flex items-start gap-3 p-3 rounded-xl border text-sm',
                                    forecast.stockout.risk_level === 'critical'
                                        ? 'bg-red-50 border-red-200 text-red-800'
                                        : 'bg-amber-50 border-amber-200 text-amber-800'
                                )}>
                                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                                    <div>
                                        <strong>Stockout previsto em {forecast.stockout.days_until_stockout} dias</strong>
                                        {forecast.stockout.stockout_date && (
                                            <span className="ml-1 opacity-75">
                                                ({new Date(forecast.stockout.stockout_date).toLocaleDateString('pt-BR')})
                                            </span>
                                        )}
                                        <p className="mt-0.5 opacity-80">
                                            Recomenda-se iniciar processo de recompra considerando lead time de importação (~45 dias).
                                        </p>
                                    </div>
                                </div>
                            )}

                            {/* Chart */}
                            <div className="bg-white border border-slate-100 rounded-xl p-4 shadow-sm">
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                                        <Activity className="w-4 h-4 text-indigo-500" />
                                        {forecast.sku} — Histórico + Previsão
                                    </h3>
                                    <div className="flex gap-1">
                                        {([30, 60, 90] as const).map(h => (
                                            <button
                                                key={h}
                                                onClick={() => setHorizon(h)}
                                                className={cn(
                                                    'px-2 py-1 text-xs rounded-lg font-medium transition-colors',
                                                    horizon === h
                                                        ? 'bg-indigo-600 text-white'
                                                        : 'text-slate-500 hover:bg-slate-100'
                                                )}
                                            >
                                                {h}d
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <ForecastChart
                                    historical={forecast.historical}
                                    forecast={forecast.forecast}
                                    horizon={horizon}
                                    stockoutDate={forecast.stockout.stockout_date}
                                />
                                <p className="text-xs text-slate-400 mt-2 text-center">
                                    Área azul = intervalo de confiança 80% · Linha verde = previsão · {forecast.data_points} dias de histórico
                                </p>
                            </div>

                            {/* AI Interpretation */}
                            {forecast.interpretation && (
                                <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 rounded-xl p-4">
                                    <div className="flex items-center gap-2 mb-2">
                                        <div className="w-5 h-5 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                                            <span className="text-white text-[9px] font-bold">AI</span>
                                        </div>
                                        <span className="text-xs font-semibold text-indigo-700">Interpretação do Assistente</span>
                                    </div>
                                    <p className="text-sm text-slate-700 leading-relaxed">{forecast.interpretation}</p>
                                </div>
                            )}
                        </>
                    )}

                    {!loading && !forecast && !sku && (
                        <div className="flex flex-col items-center justify-center bg-white border border-slate-100 rounded-xl h-64 gap-3 text-center">
                            <Package className="w-10 h-10 text-slate-200" />
                            <div>
                                <p className="font-medium text-slate-500">Selecione um produto</p>
                                <p className="text-xs text-slate-400 mt-1">
                                    Clique em um item da lista de risco ou pesquise pelo SKU
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
