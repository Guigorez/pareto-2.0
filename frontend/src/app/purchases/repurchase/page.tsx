'use client';



import React, { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2, AlertCircle, ShoppingCart } from 'lucide-react';

import { RepurchaseSuggestion, fetchRepurchaseSuggestions } from '@/api/repurchase';
import { RepurchaseTable } from '@/components/modules/purchases/RepurchaseTable';
import { RepurchaseKPIs } from '@/components/modules/purchases/RepurchaseKPIs';
import { SecondaryHeader } from '@/components/layout/SecondaryHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

function RepurchasePageContent() {
    const searchParams = useSearchParams();
    const minUrgency = searchParams.get('urgency') || undefined;

    const [data, setData] = useState<RepurchaseSuggestion[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    useEffect(() => {
        async function loadData() {
            try {
                setIsLoading(true);
                const result = await fetchRepurchaseSuggestions(minUrgency);
                setData(result);
                setError(null);
            } catch (err: any) {
                setError(err);
            } finally {
                setIsLoading(false);
            }
        }
        loadData();
    }, [minUrgency]);

    const renderContent = () => {
        if (isLoading) {
            return (
                <div className="flex h-[50vh] items-center justify-center">
                    <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
                </div>
            );
        }

        if (error) {
            return (
                <div className="flex h-[50vh] items-center justify-center p-4">
                    <Alert variant="destructive" className="max-w-md">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Erro ao carregar recomendações</AlertTitle>
                        <AlertDescription>
                            {error.message || 'Falha ao conectar com o servidor. Verifique o backend.'}
                        </AlertDescription>
                    </Alert>
                </div>
            );
        }

        return (
            <div className="flex flex-col gap-6 animate-in fade-in-50 duration-500">
                <RepurchaseKPIs data={data} />
                <RepurchaseTable data={data} />
            </div>
        );
    };

    return (
            <div className="px-1 lg:px-8 py-4 max-w-7xl mx-auto space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                            <ShoppingCart className="w-6 h-6 text-blue-600" />
                            Planejamento de Recompra
                        </h1>
                        <p className="text-sm text-slate-500 mt-1">
                            Sugestões baseadas em demanda prevista (Forecast 30d) e estoque atual.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="bg-white border rounded-xl p-1 flex shadow-sm">
                            <button
                                onClick={() => window.location.search = ''}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${!minUrgency ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                            >
                                Todos
                            </button>
                            <button
                                onClick={() => window.location.search = '?urgency=Crítico'}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${minUrgency === 'Crítico' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                            >
                                Críticos
                            </button>
                            <button
                                onClick={() => window.location.search = '?urgency=Atenção'}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${minUrgency === 'Atenção' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                            >
                                Atenção
                            </button>
                        </div>
                    </div>
                </div>

                {renderContent()}
            </div>
    );
}



export default function RepurchasePage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <div className="min-h-screen bg-[#fcfcfd]">
                <SecondaryHeader />
                <RepurchasePageContent />
            </div>
        </Suspense>
    );
}
