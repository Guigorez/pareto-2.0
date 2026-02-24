'use client'

import React from 'react'
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { CheckSquare, Bell, MessageSquare, ArrowRight, Clock } from "lucide-react"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { format, isPast, isToday, isTomorrow } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface MyDayData {
    pending_tasks: number;
    next_task: {
        title: string;
        due_date: string | null;
        priority: string;
    } | null;
    unread_notifications: number;
    recent_mentions: any[];
}

export function MyDay({ data }: { data?: MyDayData }) {
    if (!data) return null;

    const formatDueDate = (dateString: string | null) => {
        if (!dateString) return "Sem data"
        const date = new Date(dateString)
        if (isToday(date)) return "Hoje"
        if (isTomorrow(date)) return "Amanhã"
        if (isPast(date)) return "Atrasada"
        return format(date, "dd MMM", { locale: ptBR })
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* 1. Minhas Tarefas */}
            <Card className="bg-white dark:bg-slate-900 border-t-4 border-t-purple-500 shadow-sm relative overflow-hidden group">
                <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                        <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                            <span className="p-1.5 bg-purple-100 text-purple-600 rounded-md">
                                <CheckSquare className="w-4 h-4" />
                            </span>
                            Minhas Tarefas
                        </CardTitle>
                        {data.pending_tasks > 0 && (
                            <span className="text-xl font-bold text-slate-900 dark:text-white">
                                {data.pending_tasks}
                            </span>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    {data.next_task ? (
                        <div className="mt-2 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                            <p className="text-xs text-slate-500 uppercase font-medium mb-1">Próxima / Urgente</p>
                            <p className="text-sm font-medium text-slate-800 dark:text-slate-200 line-clamp-1" title={data.next_task.title}>
                                {data.next_task.title}
                            </p>
                            <div className="flex items-center gap-2 mt-2 text-xs">
                                <span className={`px-2 py-0.5 rounded flex items-center gap-1 font-medium ${data.next_task.priority === 'high' ? 'bg-rose-100 text-rose-700' :
                                        data.next_task.priority === 'medium' ? 'bg-amber-100 text-amber-700' :
                                            'bg-slate-200 text-slate-700'
                                    }`}>
                                    <Clock className="w-3 h-3" />
                                    {formatDueDate(data.next_task.due_date)}
                                </span>
                            </div>
                        </div>
                    ) : (
                        <div className="mt-2 flex flex-col items-center justify-center p-4 text-center">
                            <CheckSquare className="w-8 h-8 text-slate-200 mb-2" />
                            <p className="text-sm text-slate-500">Tudo limpo! Nenhuma tarefa pendente.</p>
                        </div>
                    )}

                    <Link href="/tasks">
                        <Button variant="ghost" size="sm" className="w-full mt-4 text-xs text-purple-600 hover:text-purple-700 hover:bg-purple-50">
                            Abrir Kanban <ArrowRight className="w-3 h-3 ml-1" />
                        </Button>
                    </Link>
                </CardContent>
            </Card>

            {/* 2. Menções Recentes */}
            <Card className="bg-white dark:bg-slate-900 border-t-4 border-t-indigo-500 shadow-sm relative overflow-hidden group">
                <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                        <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                            <span className="p-1.5 bg-indigo-100 text-indigo-600 rounded-md">
                                <MessageSquare className="w-4 h-4" />
                            </span>
                            Menções Recentes
                        </CardTitle>
                        {data.recent_mentions.length > 0 && (
                            <span className="text-xl font-bold text-slate-900 dark:text-white">
                                {data.recent_mentions.length}
                            </span>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    {data.recent_mentions.length > 0 ? (
                        <div className="space-y-3 mt-2">
                            {data.recent_mentions.slice(0, 2).map((mention: any, idx) => (
                                <Link key={idx} href={`/purchases/operations/${mention.operation_id}?tab=notas`}>
                                    <div className="p-2 -mx-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-lg cursor-pointer transition-colors">
                                        <div className="flex items-baseline gap-2 mb-1">
                                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{mention.author}</span>
                                            <span className="text-[10px] text-slate-400">
                                                {format(new Date(mention.created_at), 'dd/MM HH:mm')}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 line-clamp-2 italic">
                                            "{mention.content}"
                                        </p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    ) : (
                        <div className="mt-2 flex flex-col items-center justify-center p-4 text-center h-[90px]">
                            <MessageSquare className="w-8 h-8 text-slate-200 mb-2" />
                            <p className="text-sm text-slate-500">Ninguém mencionou você recentemente.</p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* 3. Notificações */}
            <Card className="bg-white dark:bg-slate-900 border-t-4 border-t-rose-500 shadow-sm relative overflow-hidden group">
                <CardHeader className="pb-2">
                    <div className="flex justify-between items-start">
                        <CardTitle className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                            <span className="p-1.5 bg-rose-100 text-rose-600 rounded-md">
                                <Bell className="w-4 h-4" />
                            </span>
                            Avisos do Sistema
                        </CardTitle>
                        {data.unread_notifications > 0 && (
                            <span className="text-xl font-bold text-rose-600 dark:text-rose-400">
                                {data.unread_notifications}
                            </span>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="mt-2 flex items-center justify-center p-4 h-[90px] bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                        {data.unread_notifications > 0 ? (
                            <div className="text-center">
                                <p className="text-sm text-slate-700 font-medium">Você tem novas notificações.</p>
                                <p className="text-xs text-slate-500 mt-1">Abra o painel no canto superior direito.</p>
                            </div>
                        ) : (
                            <div className="text-center flex flex-col items-center">
                                <Bell className="w-8 h-8 text-slate-200 mb-2" />
                                <p className="text-sm text-slate-500">Caixa de entrada vazia.</p>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

        </div>
    )
}
