'use client'

import React from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, Bell, MessageSquare, Plus, ArrowRight } from 'lucide-react'
import { fetchHomeHub, HomeHubData } from '@/api/home'
import { useUserContext } from '@/context/UserContext'
import { WidgetShell } from '../WidgetShell'
import { WidgetSkeleton } from '../WidgetSkeleton'
import { WidgetErrorCard } from '../WidgetErrorCard'
import { WidgetSize } from '../types'

interface MyDayWidgetProps {
    size?: WidgetSize
    isDraggable?: boolean
    dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>
}

export function MyDayWidget({
    size = 'full',
    isDraggable = true,
    dragHandleProps,
}: MyDayWidgetProps) {
    const { currentUser } = useUserContext()

    const {
        data,
        isLoading,
        isError,
        error,
        refetch,
        isFetching,
    } = useQuery<HomeHubData>({
        queryKey: ['home_hub', currentUser?.id],
        queryFn: fetchHomeHub,
        staleTime: 30000,
    })

    const greeting = React.useMemo(() => {
        const hour = new Date().getHours()
        if (hour < 12) return 'Bom dia'
        if (hour < 18) return 'Boa tarde'
        return 'Boa noite'
    }, [])

    const userName = currentUser?.nickname || currentUser?.name?.split(' ')[0] || 'Gestor'

    return (
        <WidgetShell
            id="my_day"
            title="Meu Dia & Produtividade"
            subtitle={`Resumo de prioridades para ${userName}`}
            size={size}
            isDraggable={isDraggable}
            dragHandleProps={dragHandleProps}
        >
            {isLoading ? (
                <WidgetSkeleton type="my_day" />
            ) : isError ? (
                <WidgetErrorCard
                    error={error}
                    widgetTitle="Meu Dia"
                    onRetry={() => void refetch()}
                    isRetrying={isFetching}
                />
            ) : (
                <div className="space-y-4">
                    {/* Greeting & Headline */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
                        <div>
                            <h2 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
                                {greeting}, <span className="text-indigo-600 dark:text-indigo-400">{userName}</span>
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Você tem {data?.my_day?.pending_tasks ?? 0} {data?.my_day?.pending_tasks === 1 ? 'tarefa pendente' : 'tarefas pendentes'} e {data?.my_day?.unread_notifications ?? 0} {data?.my_day?.unread_notifications === 1 ? 'notificação' : 'notificações'}.
                            </p>
                        </div>

                        {/* Quick action buttons */}
                        <div className="flex items-center gap-2">
                            <Link
                                href="/configuracoes"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/50 rounded-lg transition-colors border border-indigo-200/60 dark:border-indigo-800/40"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                <span>Nova Tarefa</span>
                            </Link>
                        </div>
                    </div>

                    {/* Indicators Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {/* Box 1: Tarefas Pendentes */}
                        <div className="p-3.5 rounded-lg border border-border/80 bg-muted/20 hover:bg-muted/30 transition-colors flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                                    <CheckCircle2 className="h-4 w-4" />
                                </div>
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Tarefas Pendentes</span>
                                    <p className="text-xl font-bold font-mono text-foreground tabular-nums">
                                        {data?.my_day?.pending_tasks ?? 0}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Box 2: Notificações */}
                        <div className="p-3.5 rounded-lg border border-border/80 bg-muted/20 hover:bg-muted/30 transition-colors flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                                    <Bell className="h-4 w-4" />
                                </div>
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Não Lidas</span>
                                    <p className="text-xl font-bold font-mono text-foreground tabular-nums">
                                        {data?.my_day?.unread_notifications ?? 0}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Box 3: Vendas da Sessão */}
                        <div className="p-3.5 rounded-lg border border-border/80 bg-muted/20 hover:bg-muted/30 transition-colors flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                    <Clock className="h-4 w-4" />
                                </div>
                                <div>
                                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Vendas Hoje</span>
                                    <p className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                                        {data?.team?.sales_today ?? 0}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Next Task Highlight or Empty */}
                    {data?.my_day?.next_task ? (
                        <div className="flex items-center justify-between p-3 rounded-lg border border-indigo-200/60 dark:border-indigo-900/40 bg-indigo-50/30 dark:bg-indigo-950/20">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className="px-2 py-0.5 text-[10px] font-mono uppercase font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 rounded">
                                    {data.my_day.next_task.priority || 'Urgente'}
                                </span>
                                <p className="text-xs font-medium text-foreground truncate">
                                    {data.my_day.next_task.title}
                                </p>
                            </div>
                            {data.my_day.next_task.due_date && (
                                <span className="text-[11px] font-mono text-muted-foreground shrink-0 ml-2">
                                    Prazo: {new Date(data.my_day.next_task.due_date).toLocaleDateString('pt-BR')}
                                </span>
                            )}
                        </div>
                    ) : null}

                    {/* Recent Mentions */}
                    {data?.my_day?.recent_mentions && data.my_day.recent_mentions.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <MessageSquare className="h-3 w-3" />
                                Última menção em notas:
                            </span>
                            <div className="text-xs p-2.5 rounded bg-muted/40 border border-border/60 text-muted-foreground italic truncate">
                                &quot;{data.my_day.recent_mentions[0].content}&quot; — <span className="not-italic font-medium text-foreground">{data.my_day.recent_mentions[0].author}</span>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </WidgetShell>
    )
}
