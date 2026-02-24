'use client'

import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Users, Ship, TrendingUp, CheckCircle, BarChart2 } from "lucide-react"

interface TeamPulseData {
    active_imports: number;
    team_tasks_pending: number;
    sales_today: number;
    role_context: string;
}

export function TeamPulse({ data }: { data?: TeamPulseData }) {
    if (!data) return null;

    return (
        <Card className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
            <CardHeader className="pb-4">
                <div className="flex justify-between items-center">
                    <CardTitle className="text-base font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                        <span className="p-1.5 bg-blue-100 text-blue-600 rounded-md">
                            <Users className="w-5 h-5" />
                        </span>
                        Pulso da Equipe
                        <span className="ml-2 text-xs font-normal text-slate-500 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700">
                            {data.role_context === 'admin' ? 'Visão Global' : `Visão ${data.role_context}`}
                        </span>
                    </CardTitle>
                </div>
            </CardHeader>
            <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

                    {/* Exibe Vendas se for Admin, Gerente ou Vendas (para simplificar assumimos q admin ve tudo) */}
                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col items-center text-center">
                        <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center mb-2">
                            <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <p className="text-xl font-bold text-slate-900 dark:text-white mb-1">{data.sales_today}</p>
                        <p className="text-xs text-slate-500 uppercase font-medium">Vendas Hoje</p>
                    </div>

                    {/* Importações - Geral ou Compras */}
                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col items-center text-center">
                        <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center mb-2">
                            <Ship className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <p className="text-xl font-bold text-slate-900 dark:text-white mb-1">{data.active_imports}</p>
                        <p className="text-xs text-slate-500 uppercase font-medium">Importações Ativas</p>
                    </div>

                    {/* Tarefas da Equipe */}
                    <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-700 flex flex-col items-center text-center">
                        <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center mb-2">
                            <CheckCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                        </div>
                        <p className="text-xl font-bold text-slate-900 dark:text-white mb-1">{data.team_tasks_pending}</p>
                        <p className="text-xs text-slate-500 uppercase font-medium">Tarefas Incompletas</p>
                    </div>

                    {/* Placeholder para futuras integrações logistica/financeiro */}
                    <div className="bg-slate-100/50 dark:bg-slate-800/20 p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-center opacity-70">
                        <BarChart2 className="w-6 h-6 text-slate-400 mb-2" />
                        <p className="text-xs text-slate-500 uppercase font-medium">Métricas de Suporte</p>
                        <p className="text-[10px] text-slate-400 mt-1">Em breve</p>
                    </div>

                </div>
            </CardContent>
        </Card>
    )
}
