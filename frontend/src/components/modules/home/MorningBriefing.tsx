'use client';

import React, { useEffect, useState } from 'react';
import { Bot, RefreshCw, AlertCircle } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import api from '@/services/api';

interface BriefingData {
    briefing: string;
    metrics: {
        sales_yesterday: number;
        stockout_count: number;
        active_imports: number;
    };
    generated_at: string;
    error?: string;
}

export function MorningBriefing() {
    const [data, setData] = useState<BriefingData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const fetchBriefing = async () => {
        setLoading(true);
        setError(false);
        try {
            const res = await api.get<BriefingData>('/assistant/briefing');
            setData(res.data);
            if (res.data.error) setError(true);
        } catch (err) {
            console.error("Failed to fetch morning briefing", err);
            setError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchBriefing();
    }, []);

    if (loading) {
        return (
            <Card className="border-indigo-100 bg-gradient-to-r from-indigo-50/50 to-purple-50/50 shadow-sm mt-4">
                <CardContent className="p-4 sm:p-6 flex gap-4 items-start">
                    <div className="w-10 h-10 rounded-full bg-white border border-indigo-100 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                        <img src="/images/logo-pareto.png" alt="Loading..." className="w-6 h-6 object-contain opacity-50 animate-pulse" />
                    </div>
                    <div className="space-y-3 w-full">
                        <Skeleton className="h-5 w-48 bg-indigo-100" />
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-full bg-indigo-50" />
                            <Skeleton className="h-4 w-[90%] bg-indigo-50" />
                            <Skeleton className="h-4 w-[60%] bg-indigo-50" />
                        </div>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (error || !data) {
        return (
            <Card className="border-rose-100 bg-rose-50/50 shadow-sm mt-4">
                <CardContent className="p-4 flex items-center justify-between text-sm text-rose-700">
                    <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" />
                        <span>Não foi possível gerar o Briefing Matinal.</span>
                    </div>
                    <Button variant="outline" size="sm" onClick={fetchBriefing} className="h-8">
                        <RefreshCw className="w-3 h-3 mr-2" />
                        Tentar novamente
                    </Button>
                </CardContent>
            </Card>
        );
    }

    // Use regex to format bold text coming from markdown
    const formattedBriefing = data.briefing.split('\n').map((line, i) => {
        if (!line.trim()) return <br key={i} />;

        // Handle bold markdown (**text**)
        const parts = line.split(/(\*\*.*?\*\*)/g);
        return (
            <p key={i} className="mb-1 text-sm text-slate-700 leading-relaxed">
                {parts.map((part, j) => {
                    if (part.startsWith('**') && part.endsWith('**')) {
                        return <strong key={j} className="font-semibold text-slate-900">{part.slice(2, -2)}</strong>;
                    }
                    if (part.startsWith('* ')) {
                        // basic list item rendering wrapper
                        return <span key={j} className="flex gap-2"><span className="text-indigo-500">•</span><span>{part.slice(2)}</span></span>
                    }
                    return part;
                })}
            </p>
        );
    });

    return (
        <Card className="border-slate-200 bg-white shadow-sm mt-4 relative overflow-hidden">
            {/* Top decorative accent */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#1e2952]" />

            <CardContent className="p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row gap-5">
                    {/* Icon section */}
                    <div className="flex flex-col items-center gap-2 shrink-0">
                        <div className="w-14 h-14 rounded-2xl bg-white border border-slate-100 flex items-center justify-center shadow-md shadow-indigo-50 overflow-hidden">
                            <img src="/images/logo-pareto.png" alt="Pareto Logo" className="w-full h-full object-cover scale-110" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Pareto AI</span>
                    </div>

                    {/* Content section */}
                    <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start mb-3">
                            <div>
                                <h3 className="text-lg font-semibold text-slate-900">Morning Briefing</h3>
                                <p className="text-xs text-slate-500">Resumo gerado com análise de dados do dia anterior</p>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={fetchBriefing}
                                className="text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 h-8 w-8 rounded-full"
                                title="Atualizar dados"
                            >
                                <RefreshCw className="w-4 h-4" />
                            </Button>
                        </div>

                        <div className="bg-white/60 rounded-xl p-4 border border-white/80 shadow-sm">
                            {formattedBriefing}
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
