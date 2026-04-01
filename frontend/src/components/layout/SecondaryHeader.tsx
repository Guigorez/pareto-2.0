'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { 
    Plus, Edit2, Trash2, Tag, ChevronDown, Check, ArrowUpDown, 
    Filter, Layers, LayoutList, Calendar as CalendarIcon, 
    Settings2, Sparkles, User, Building2, Database, LayoutGrid, Users, Shield, Save, Loader2, Eye,
    Package
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useState, useEffect } from 'react'
import { CategoryManagementModal } from '@/components/modules/finance/CategoryManagementModal'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { useSidebar } from '@/providers/SidebarProvider'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { toast } from 'sonner'
import { RotateCw } from 'lucide-react'

// Icones SVG customizados mantidos da implementação original
const KanbanIcon = ({ className }: { className?: string }) => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <rect x="3" y="5" width="4" height="14" rx="1" fill="currentColor" fillOpacity="0.4" />
        <rect x="10" y="5" width="4" height="10" rx="1" fill="currentColor" fillOpacity="0.8" />
        <rect x="17" y="5" width="4" height="6" rx="1" fill="currentColor" />
    </svg>
)

const TimelineIcon = ({ className }: { className?: string }) => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
        <path d="M4 12H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="8" cy="12" r="3" fill="currentColor" />
        <circle cx="16" cy="12" r="3" fill="currentColor" />
    </svg>
)

export function SecondaryHeader() {
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const { isCollapsed } = useSidebar()
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
    const [categoryModalMode, setCategoryModalMode] = useState<'create' | 'list'>('create')
    const [mounted, setMounted] = useState(false)
    const [isSyncing, setIsSyncing] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [isCreateOpOpen, setIsCreateOpOpen] = useState(false)

    useEffect(() => {
        setMounted(true)
    }, [])

    if (!mounted) return null

    const isFinance = pathname.startsWith('/finance')
    const isDashboard = pathname === '/home' || pathname === '/'
    const isDre = pathname === '/finance/dre'
    const isSettings = pathname.startsWith('/settings')
    const isPurchases = pathname.startsWith('/purchases')
    const isSales = pathname === '/sales'
    const isAds = pathname === '/sales/ads'
    const isSimulator = pathname === '/sales/simulator'
    const isQuickGoal = pathname === '/sales/quick-goal'
    const isReuniao = pathname === '/reuniao'
    const isMarketplace = pathname === '/finance/marketplace'
    const isPostings = pathname === '/finance/postings'
    const isLisaLog = pathname === '/finance/lisalog'
    const isInventory = pathname.startsWith('/inventory')
    const isTasks = pathname.startsWith('/tasks')
    const isHome = pathname === '/home'
    const isGoals = pathname.startsWith('/sales/goals')
    const isRefunds = pathname.startsWith('/sales/refunds')

    // If these routes, they have their OWN embedded header, so return null
    if (isAds || isSimulator || isQuickGoal || isReuniao || isDre || isLisaLog || isMarketplace || isPostings || isSales) return null;

    const handleTabChange = (tab: string) => {
        const params = new URLSearchParams(searchParams.toString())
        params.set('tab', tab)
        router.push(`${pathname}?${params.toString()}`)
    }

    const handleSync = async () => {
        try {
            setIsSyncing(true)
            toast.info('Sincronização iniciada', {
                description: 'Buscando dados atualizados do ERP...'
            })

            await api.post('/sync/trigger', { sync_type: 'delta' })

            toast.success('Sincronização concluída', {
                description: 'Os dados foram atualizados com sucesso.'
            })
        } catch (error) {
            console.error("Sync failed", error)
            toast.error('Falha na sincronização', {
                description: 'Não foi possível sincronizar os dados. Tente novamente.'
            })
        } finally {
            setIsSyncing(false)
        }
    }

    const SETTINGS_TABS = [
        { id: 'profile', label: 'Perfil', icon: User },
        { id: 'general', label: 'Geral', icon: Building2 },
        { id: 'financial', label: 'Financeiro', icon: Settings2 },
        { id: 'importacao', label: 'Importação', icon: Package },
        { id: 'data-models', label: 'Dados', icon: Database },
        { id: 'modules', label: 'Módulos', icon: LayoutGrid },
        { id: 'members', label: 'Membros', icon: Users },
        { id: 'roles', label: 'Funções', icon: Shield },
    ]

    const isPurchasesPlanning = pathname.startsWith('/purchases/planning');

    // Planning detail view — tabs
    if (isPurchasesPlanning) {
        const planningTab = searchParams.get('tab') || 'overview';
        const OPERATION_TABS = [
            { id: 'overview', label: 'Visão Geral' },
            { id: 'premissas', label: 'Premissas' },
            { id: 'financeiro', label: 'Financeiro' },
            { id: 'arquivos', label: 'Arquivos' },
            { id: 'preco-definitivo', label: 'Preço Definitivo' },
            { id: 'notas', label: 'Notas' },
        ];
        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-14 rounded-xl border-t border-x border-[#ececf1] bg-[#f9f9f9] px-6 transition-all duration-300 left-4",
                isCollapsed ? "md:left-[86px]" : "md:left-[270px]"
            )}>
                <div className="flex items-center gap-2 h-full overflow-x-auto no-scrollbar w-full">
                    {OPERATION_TABS.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => handleTabChange(tab.id)}
                            className={cn(
                                "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                planningTab === tab.id
                                    ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white"
                                    : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </div>
        )
    }

    // Purchases list view
    if (isPurchases) {
        const PURCHASES_TABS = [
            { id: 'operacoes', label: 'Operações', href: '/purchases' },
            { id: 'repurchase', label: 'Recompra', href: '/purchases/repurchase' },
            { id: 'taxes', label: 'Impostos', href: '/purchases/taxes' },
        ];
        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-14 rounded-xl border-t border-x border-[#ececf1] bg-[#f9f9f9] px-6 transition-all duration-300 left-4",
                isCollapsed ? "md:left-[86px]" : "md:left-[270px]"
            )}>
                <div className="flex items-center gap-2 h-full">
                    {PURCHASES_TABS.map((tab) => {
                        const isActive = tab.href === pathname;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => router.push(tab.href)}
                                className={cn(
                                    "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                    isActive
                                        ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white"
                                        : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                )}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>
        )
    }

    if (isHome || isSettings) {
        const currentTab = searchParams.get('tab') || (isSettings ? 'profile' : '')
        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-14 rounded-xl border-t border-x border-[#ececf1] bg-[#f9f9f9] px-6 transition-all duration-300 left-4",
                isCollapsed ? "md:left-[86px]" : "md:left-[270px]"
            )}>
                {isSettings && (
                    <div className="flex items-center h-full overflow-x-auto no-scrollbar">
                        <div className="flex items-center gap-2 h-full">
                            {SETTINGS_TABS.map((tab) => (
                                <button
                                    key={tab.id}
                                    onClick={() => handleTabChange(tab.id)}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap flex items-center gap-2",
                                        currentTab === tab.id
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    <tab.icon className={cn("h-4 w-4", currentTab === tab.id ? "text-indigo-900" : "text-slate-400")} />
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        )
    }

    // Default return
    return (
        <div className={cn(
            "fixed top-[4.75rem] right-4 z-20 h-14 rounded-xl border-t border-x border-[#ececf1] bg-[#f9f9f9] px-6 transition-all duration-300 left-4",
            isCollapsed ? "md:left-[86px]" : "md:left-[270px]"
        )}>
             {/* Left Actions */}
             <div className="flex items-center gap-2">
                {isDashboard ? (
                    <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium">
                        <Settings2 className="h-4 w-4" />
                        Personalizar Widget
                    </Button>
                ) : (
                    <>
                        <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium px-3">
                            <Filter className="h-4 w-4" />
                            Filtrar
                        </Button>
                        <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium px-3">
                            <ArrowUpDown className="h-4 w-4" />
                            Ordenar
                        </Button>
                        <Button variant="outline" className="h-9 border-slate-200 dark:border-slate-700 rounded-lg gap-2 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 text-sm font-medium px-3">
                            <Layers className="h-4 w-4" />
                            Agrupar
                            <ChevronDown className="h-3 w-3 opacity-50" />
                        </Button>
                    </>
                )}
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-3">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSync}
                    disabled={isSyncing}
                    className="h-9 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2 rounded-xl bg-white dark:bg-slate-900 shadow-sm"
                >
                    <RotateCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
                    {isSyncing ? 'Sincronizando...' : 'Sincronizar'}
                </Button>
            </div>

            {/* Inset Divider (Partial Bottom Border) */}
            <div className="absolute bottom-0 right-8 left-8 h-px bg-[#ececf1] md:left-8 md:right-8" aria-hidden="true" />
        </div>
    )
}
