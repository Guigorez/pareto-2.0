'use client';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { TrendingUp, AlertTriangle, CheckCircle, Loader2, Zap, PackageOpen } from 'lucide-react';
import { forecastApi, RiskItem } from '@/api/forecast';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// Import the Drawer
import { ProductStrategySheet } from "@/components/modules/sales/inventory/ProductStrategySheet";

/* ---- Helpers ---- */
const RISK_STYLES = {
    critical: { bg: 'bg-red-50 border-red-200 hover:border-red-300', text: 'text-red-700', icon: AlertTriangle, label: 'Crítico', dot: 'bg-red-500' },
    warning: { bg: 'bg-amber-50 border-amber-200 hover:border-amber-300', text: 'text-amber-700', icon: AlertTriangle, label: 'Atenção', dot: 'bg-amber-500' },
    safe: { bg: 'bg-emerald-50 border-emerald-200 hover:border-emerald-300', text: 'text-emerald-700', icon: CheckCircle, label: 'Seguro', dot: 'bg-emerald-500' },
};

function fmtNum(n: number | null | undefined) {
    if (n == null) return '—';
    return Math.round(n).toLocaleString('pt-BR');
}

/* ---- Risk Card ---- */
function RiskCard({ item, onSelect }: { item: RiskItem; onSelect: (item: RiskItem) => void }) {
    const s = RISK_STYLES[item.risk_level] ?? RISK_STYLES.safe;
    const Icon = s.icon;
    return (
        <button
            onClick={() => onSelect(item)}
            className={cn(
                'text-left w-full rounded-xl border p-4 transition-all hover:shadow-md active:scale-[0.98] group relative overflow-hidden',
                s.bg,
            )}
        >
            <div className="absolute top-0 right-0 p-3 opacity-10 transition-opacity group-hover:opacity-20 scale-150 -translate-y-4 translate-x-4">
                <Icon className="w-24 h-24" />
            </div>

            <div className="relative z-10">
                <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className={cn('w-2 h-2 rounded-full flex-shrink-0 mt-1.5', s.dot)} />
                        <div className="flex flex-col min-w-0">
                            <span className="font-bold text-base text-slate-800 tracking-tight">{item.sku}</span>
                            <span className="text-xs text-slate-500 truncate" title={item.product_name}>
                                {item.product_name || 'Produto sem nome'}
                            </span>
                        </div>
                    </div>
                    <span className={cn('text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/50 border', s.text)}>
                        {s.label}
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm mt-4">
                    <div className="bg-white/60 p-2 rounded-lg">
                        <span className="text-[10px] uppercase text-slate-500 font-semibold block mb-0.5">Estoque</span>
                        <span className="font-bold text-slate-800">{fmtNum(item.current_stock)} <span className="text-xs font-normal">un</span></span>
                    </div>
                    <div className="bg-white/60 p-2 rounded-lg">
                        <span className="text-[10px] uppercase text-slate-500 font-semibold block mb-0.5">Previsão (30d)</span>
                        <span className="font-bold text-slate-800">{fmtNum(item.forecast_30d)} <span className="text-xs font-normal">un</span></span>
                    </div>
                </div>

                {item.days_until_stockout != null && (
                    <div className={cn('mt-3 flex items-center gap-1.5 text-xs font-semibold bg-white/50 p-2 rounded-lg', s.text)}>
                        <Icon className="w-3.5 h-3.5" />
                        <span>Ruptura em {item.days_until_stockout} dias</span>
                    </div>
                )}
            </div>
        </button>
    );
}

/* ---- Main Page ---- */
function ForecastPageContent() {
    const searchParams = useSearchParams();

    const [risks, setRisks] = useState<RiskItem[]>([]);
    const [loadingRisk, setLoadingRisk] = useState(true);
    const [alertsLoading, setAlertsLoading] = useState(false);

    // Drawer State
    const [selectedProduct, setSelectedProduct] = useState<any | null>(null);
    const [isSheetOpen, setIsSheetOpen] = useState(false);

    // Initial Load
    useEffect(() => {
        forecastApi.getTopRisk(30) // Raised limit for grid view
            .then(d => setRisks(d.risks))
            .catch(() => { })
            .finally(() => setLoadingRisk(false));
    }, []);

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

    const handleSelectRisk = (item: RiskItem) => {
        // Build mock product for strategy sheet interface
        const mockProduct = {
            id: item.sku,
            sku: item.sku,
            name: item.product_name || 'Produto sem nome',
            stock: item.current_stock,
            cost: 0, // Ignored logic for now
            price: 0,
            dailySales: item.forecast_30d / 30, // Estimate daily from 30d forecast
            leadTime: 60,
            abc: 'B' as const, // Placeholder
            trend: []
        };
        setSelectedProduct(mockProduct);
        setIsSheetOpen(true);
    }

    return (
        <div className="min-h-screen bg-slate-50/50 p-4 md:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <TrendingUp className="w-6 h-6 text-indigo-600" />
                        Inbox de Risco (Stockout)
                    </h1>
                    <p className="text-sm text-slate-500 mt-1">
                        Painel de monitoramento proativo. Clique num card para tomar ações no Hub do SKU.
                    </p>
                </div>
                <button
                    onClick={generateAlerts}
                    disabled={alertsLoading}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-60"
                >
                    {alertsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4 text-yellow-400" />}
                    Sincronizar Notificações
                </button>
            </div>

            {/* Grid of Risks */}
            {loadingRisk ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4 text-slate-400">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                    <p>Mapeando riscos em todos os produtos do inventário...</p>
                </div>
            ) : risks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 gap-4 bg-white border border-slate-100 rounded-2xl shadow-sm">
                    <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mb-2">
                        <CheckCircle className="w-8 h-8 text-emerald-500" />
                    </div>
                    <h2 className="text-xl font-bold text-slate-800">Tudo sob controle!</h2>
                    <p className="text-slate-500 text-center max-w-md">
                        Nenhum produto encontra-se em risco crítico ou iminente de stockout no horizonte monitorado.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {risks.map(r => (
                        <RiskCard key={r.sku} item={r} onSelect={handleSelectRisk} />
                    ))}
                </div>
            )}

            {/* The Strategy Drawer Hub */}
            <ProductStrategySheet
                product={selectedProduct}
                isOpen={isSheetOpen}
                onOpenChange={setIsSheetOpen}
            />
        </div>
    );
}


import { Suspense } from 'react';
export default function ForecastPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <ForecastPageContent />
        </Suspense>
    );
}
