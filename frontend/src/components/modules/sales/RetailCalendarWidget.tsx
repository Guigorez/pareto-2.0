import React from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, TrendingUp, AlertCircle } from "lucide-react";

export function RetailCalendarWidget() {
    return (
        <Card className="bg-white border-l-4 border-l-blue-600 border-y border-r border-slate-200 shadow-sm mb-2">
            <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5" />
                            Visão do Dia
                        </span>
                        <Badge variant="secondary" className="h-5 text-[10px] px-1.5 bg-blue-50 text-blue-700 border-blue-100">
                            Hoje
                        </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <h2 className="text-2xl font-bold text-slate-900 tracking-tight leading-none">
                            Terça-feira, 03 de Fev
                        </h2>
                        {/* Desktop Badge */}
                        <Badge variant="outline" className="hidden sm:inline-flex bg-emerald-50 text-emerald-700 border-emerald-200 h-6 px-2">
                            <TrendingUp className="w-3 h-3 mr-1.5" />
                            Início de Mês: Foco em Volume
                        </Badge>
                    </div>
                </div>

                {/* Mobile Context Badge - Full Width for Impact */}
                <div className="sm:hidden pt-2 border-t border-slate-100">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-500 text-xs">Estratégia do Dia:</span>
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                            <TrendingUp className="w-3 h-3 mr-1" />
                            Início de Mês
                        </Badge>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
