'use client'

import {
    Sparkles,
    Filter,
    ArrowUpDown,
    Layers,
    LayoutList,
    Kanban as KanbanIcon,
    Calendar as TimelineIcon,
    Plus,
    ChevronDown,
    Settings2,
    Check,
    Users,
    RotateCw
} from "lucide-react"
import { useState } from "react"
import api from "@/services/api"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { DateRangeFilter } from "@/components/common/DateRangeFilter"
import { FilterPopover } from "@/components/modules/tasks/FilterPopover"
import { LabelManager } from "@/components/modules/tasks/LabelManager"
import { useSidebar } from "@/providers/SidebarProvider"


export function SecondaryHeader() {
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const { isCollapsed } = useSidebar()
    const [isSyncing, setIsSyncing] = useState(false)

    const isInventory = pathname === '/sales/inventory'
    const isSales = pathname === '/sales'
    const isTasks = pathname.startsWith('/tasks')
    const isDashboard = pathname === '/'
    const isHome = pathname === '/' || pathname === '/home'
    const isGoals = pathname.startsWith('/sales/goals')
    const isRefunds = pathname === '/sales/refunds'

    const activeTab = searchParams.get('tab') || 'operacao'
    const taskTab = searchParams.get('tab') || 'tarefa'
    const taskScope = searchParams.get('scope') || 'general'

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`${pathname}?${params.toString()}`)
    }

    const handleScopeChange = (scope: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('scope', scope)
        router.push(`${pathname}?${params.toString()}`)
    }

    const handleSync = async () => {
        try {
            setIsSyncing(true)
            await api.post('/sync/trigger', { sync_type: 'delta' })
            // Simulate min loading time for UX
            await new Promise(resolve => setTimeout(resolve, 2000))
        } catch (error) {
            console.error("Sync failed", error)
        } finally {
            setIsSyncing(false)
        }
    }

    if (isHome || isGoals || isRefunds) {
        return (
            <div className={cn(
                "fixed top-16 right-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between px-2 transition-all duration-300 left-0",
                isCollapsed ? "md:left-20" : "md:left-[280px]"
            )}>
            </div>
        )
    }

    // Clean header for Sales & Inventory
    if (isSales || isInventory) {
        const defaultTab = isSales ? 'operacao' : 'catalog'
        const currentActiveTab = searchParams.get('tab') || defaultTab

        return (
            <div className={cn(
                "fixed top-16 right-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between px-2 transition-all duration-300 left-0",
                isCollapsed ? "md:left-20" : "md:left-[280px]"
            )}>
                <div className="flex items-center gap-8 h-full">
                    <div className="h-full flex items-center gap-8">
                        {isSales ? (
                            <>
                                <button
                                    onClick={() => handleTabChange('operacao')}
                                    className={cn(
                                        "h-full px-1 text-sm font-medium transition-all duration-300 relative",
                                        currentActiveTab === 'operacao'
                                            ? "text-primary border-b-2 border-primary"
                                            : "text-slate-400 hover:text-slate-600"
                                    )}
                                >
                                    Operacional
                                </button>
                                <button
                                    onClick={() => handleTabChange('estrategia')}
                                    className={cn(
                                        "h-full px-1 text-sm font-medium transition-all duration-300 relative",
                                        currentActiveTab === 'estrategia'
                                            ? "text-primary border-b-2 border-primary"
                                            : "text-slate-400 hover:text-slate-600"
                                    )}
                                >
                                    Estratégico
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    onClick={() => handleTabChange('catalog')}
                                    className={cn(
                                        "h-full px-1 text-sm font-medium transition-all duration-300 relative",
                                        currentActiveTab === 'catalog'
                                            ? "text-primary border-b-2 border-primary"
                                            : "text-slate-400 hover:text-slate-600"
                                    )}
                                >
                                    Catálogo
                                </button>
                                <button
                                    onClick={() => handleTabChange('analytics')}
                                    className={cn(
                                        "h-full px-1 text-sm font-medium transition-all duration-300 relative",
                                        currentActiveTab === 'analytics'
                                            ? "text-primary border-b-2 border-primary"
                                            : "text-slate-400 hover:text-slate-600"
                                    )}
                                >
                                    Analytics
                                </button>
                            </>
                        )}
                    </div>

                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 mx-1" />
                    <DateRangeFilter />
                </div>

                <div className="flex items-center gap-4">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSync}
                        disabled={isSyncing}
                        className="h-8 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2"
                    >
                        <RotateCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} />
                        {isSyncing ? "Sincronizando..." : "Sincronizar"}
                    </Button>
                </div>
            </div>
        )
    }

    // Clean header for Tasks
    if (isTasks) {
        const taskTab = searchParams.get('tab') || 'tarefa'
        const taskScope = searchParams.get('scope') || 'general'
        return (
            <div className={cn(
                "fixed top-16 right-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between px-2 transition-all duration-300 left-0",
                isCollapsed ? "md:left-20" : "md:left-[280px]"
            )}>
                <div className="flex items-center gap-8 h-full">
                    <div className="h-full flex items-center gap-8">
                        <button
                            onClick={() => handleTabChange('schedule')}
                            className={cn(
                                "h-full px-1 text-sm font-medium transition-all duration-300 relative flex items-center gap-2",
                                taskTab === 'schedule'
                                    ? "text-primary border-b-2 border-primary"
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            <Users className="h-4 w-4" />
                            Agenda
                        </button>
                        <button
                            onClick={() => handleTabChange('checklist')}
                            className={cn(
                                "h-full px-1 text-sm font-medium transition-all duration-300 relative flex items-center gap-2",
                                taskTab === 'checklist'
                                    ? "text-primary border-b-2 border-primary"
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            <span className="h-4 w-4 rounded-full border-2 border-current opacity-50" />
                            Checklist
                        </button>
                        <button
                            onClick={() => handleTabChange('kanban')}
                            className={cn(
                                "h-full px-1 text-sm font-medium transition-all duration-300 relative flex items-center gap-2",
                                taskTab === 'kanban'
                                    ? "text-primary border-b-2 border-primary"
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            <KanbanIcon className="h-4 w-4" />
                            Kanban
                        </button>
                        <button
                            onClick={() => handleTabChange('timeline')}
                            className={cn(
                                "h-full px-1 text-sm font-medium transition-all duration-300 relative flex items-center gap-2",
                                taskTab === 'timeline'
                                    ? "text-primary border-b-2 border-primary"
                                    : "text-slate-400 hover:text-slate-600"
                            )}
                        >
                            <TimelineIcon className="h-4 w-4" />
                            Cronograma
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {taskTab === 'kanban' && (
                        <>
                            <FilterPopover />
                            <LabelManager />
                            <Button variant="outline" className="h-8 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium shadow-sm px-3">
                                <ArrowUpDown className="h-4 w-4" />
                                Ordenar
                            </Button>
                        </>
                    )}
                    <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800 shadow-sm h-9">
                        {[
                            { id: 'general', label: 'Geral' },
                            { id: 'team', label: 'Equipe' },
                            { id: 'personal', label: 'Individual' }
                        ].map(scope => (
                            <button
                                key={scope.id}
                                onClick={() => handleScopeChange(scope.id)}
                                className={cn(
                                    "px-3 h-full text-xs font-semibold border-r border-slate-200 last:border-r-0 transition-colors",
                                    taskScope === scope.id
                                        ? "bg-slate-50 text-slate-900"
                                        : "text-slate-500 hover:text-slate-900"
                                )}
                            >
                                {scope.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        )
    }


    return (
        <div className={cn(
            "fixed top-16 right-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between px-2 transition-all duration-300 left-0",
            isCollapsed ? "md:left-20" : "md:left-[280px]"
        )}>
            {/* Left Actions */}
            <div className="flex items-center gap-3">
                <Button className="h-9 bg-[#276ba1] hover:bg-blue-700 text-white rounded-lg gap-2 text-sm font-medium shadow-sm border-0">
                    <Sparkles className="h-4 w-4" />
                    Perguntar à IA
                </Button>

                {isDashboard ? (
                    <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium shadow-sm">
                        <Settings2 className="h-4 w-4" />
                        Personalizar Widget
                    </Button>
                ) : (
                    <>
                        <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium shadow-sm px-3">
                            <Filter className="h-4 w-4" />
                            Filtrar
                        </Button>
                        <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium shadow-sm px-3">
                            <ArrowUpDown className="h-4 w-4" />
                            Ordenar
                        </Button>
                        <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium shadow-sm px-3">
                            <Layers className="h-4 w-4" />
                            Agrupar
                            <ChevronDown className="h-3 w-3 opacity-50" />
                        </Button>
                    </>
                )}
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-4">
                {isDashboard && (
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSync}
                        disabled={isSyncing}
                        className="h-9 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2"
                    >
                        <RotateCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
                        {isSyncing ? "Sincronizando..." : "Sincronizar"}
                    </Button>
                )}
                {isDashboard ? (
                    <>
                        <div className="flex items-center gap-1.5 text-sm font-medium text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-2.5 py-1 rounded">
                            <Check className="h-4 w-4" />
                            Atualizado agora
                        </div>
                        <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800 shadow-sm h-9">
                            <button className="flex items-center gap-2 px-3 h-full text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 border-r border-slate-200 dark:border-slate-700">
                                Importações
                            </button>
                            <button className="px-2 h-full hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-500">
                                <ChevronDown className="h-4 w-4" />
                            </button>
                        </div>
                        <div className="flex items-center border border-slate-900 dark:border-slate-600 rounded-lg overflow-hidden bg-slate-900 dark:bg-slate-700 text-white shadow-sm h-9">
                            <button className="flex items-center gap-2 px-3 h-full text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-600 border-r border-slate-700">
                                Exportações
                            </button>
                            <button className="px-2 h-full hover:bg-slate-800 dark:hover:bg-slate-600">
                                <ChevronDown className="h-4 w-4" />
                            </button>
                        </div>
                    </>
                ) : (
                    <>
                        <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-800 shadow-sm h-9">
                            <button className="flex items-center gap-2 px-3 h-full text-xs font-semibold text-slate-500 hover:text-slate-900 border-r border-slate-200 transition-colors">
                                <LayoutList className="h-4 w-4" />
                                Lista
                            </button>
                            <button className="flex items-center gap-2 px-3 h-full text-xs font-semibold bg-slate-50 text-blue-800 border-r border-slate-200 shadow-inner">
                                <KanbanIcon className="h-4 w-4" />
                                Kanban
                            </button>
                            <button className="flex items-center gap-2 px-3 h-full text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors">
                                <TimelineIcon className="h-4 w-4" />
                                Cronograma
                            </button>
                        </div>

                        <div className="flex items-center border border-slate-900 dark:border-slate-600 rounded-lg overflow-hidden bg-slate-900 dark:bg-slate-700 text-white shadow-sm h-9">
                            <button className="flex items-center gap-2 px-3 h-full text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-600 border-r border-slate-700">
                                <Plus className="h-4 w-4" />
                                Adicionar
                            </button>
                            <button className="px-2 h-full hover:bg-slate-800 dark:hover:bg-slate-600">
                                <ChevronDown className="h-4 w-4" />
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    )
}
