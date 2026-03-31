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
    User,
    Building2,
    Database,
    LayoutGrid,
    Shield,
    RotateCw,
    Tag,
    Eye,
    Edit2,
    TrendingUp,
    Package,
    Trash2,
    Save,
    Loader2
} from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useState, useEffect } from "react"
import api from "@/services/api"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useUserContext } from "@/context/UserContext"
import { useRoles } from "@/hooks/use-roles"
import { DateRangeFilter } from "@/components/common/DateRangeFilter"
import { FilterPopover } from "@/components/modules/tasks/FilterPopover"
import { LabelManager } from "@/components/modules/tasks/LabelManager"
import { useSidebar } from "@/providers/SidebarProvider"
import { Dialog, DialogTrigger } from "@/components/ui/dialog"
import { CategoryManagementModal } from "@/components/modules/finance/CategoryManagementModal"
import { toast } from "sonner"
import { CreateOperationDialog } from "@/components/modules/purchases/CreateOperationDialog"


export function SecondaryHeader() {
    const pathname = usePathname()
    const router = useRouter()
    const searchParams = useSearchParams()
    const { isCollapsed } = useSidebar()
    const [isSyncing, setIsSyncing] = useState(false)
    const [isCreateOpOpen, setIsCreateOpOpen] = useState(false)
    const { currentUser } = useUserContext()
    const { data: roles } = useRoles()
    const [isSaving, setIsSaving] = useState(false)
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
    const [categoryModalMode, setCategoryModalMode] = useState<"list" | "create">("list")

    // Listen for saving status from components
    useEffect(() => {
        const handleSavingStatus = (e: any) => {
            setIsSaving(e.detail);
        };
        window.addEventListener('operation-saving-status', handleSavingStatus);
        return () => {
            window.removeEventListener('operation-saving-status', handleSavingStatus);
        };
    }, []);

    // Determine my teams and other teams
    // Match by role name (case insensitive)
    const myTeams = roles?.filter(r =>
        r.name.toLowerCase() === currentUser?.role?.toLowerCase()
    ) || []
    const otherTeams = roles?.filter(r =>
        r.name.toLowerCase() !== currentUser?.role?.toLowerCase()
    ) || []

    const isAds = pathname === '/sales/ads'
    const isInventory = pathname === '/sales/inventory'
    const isSales = pathname === '/sales'
    const isTasks = pathname.startsWith('/tasks')
    const isDashboard = pathname === '/'
    const isHome = pathname === '/' || pathname === '/home'
    const isGoals = pathname.startsWith('/sales/goals')
    const isRefunds = pathname === '/sales/refunds'
    const isFinance = pathname.startsWith('/finance')
    const isSettings = pathname.startsWith('/settings')
    const isPurchases = pathname.startsWith('/purchases')

    const isSimulator = pathname === '/sales/simulator'
    const isQuickGoal = pathname === '/sales/quick-goal'
    if (isAds || isSimulator || isQuickGoal) return null;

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

    // Operation detail view — tabs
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

        const handleOperationTabChange = (tab: string) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set('tab', tab);
            router.push(`${pathname}?${params.toString()}`);
        };

        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
            )}>
                <div className="flex items-center gap-2 h-full overflow-x-auto no-scrollbar w-full">
                    {OPERATION_TABS.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => handleOperationTabChange(tab.id)}
                            className={cn(
                                "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                planningTab === tab.id
                                    ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                    : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                            )}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-3">
                    {(planningTab === 'premissas' || planningTab === 'preco-definitivo' || planningTab === 'financeiro') && (
                        <Button
                            onClick={() => window.dispatchEvent(new CustomEvent('operation-trigger-save'))}
                            disabled={isSaving}
                            size="sm"
                            className="h-8 bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-2"
                        >
                            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Salvar Alterações
                        </Button>
                    )}
                    <Button variant="outline" size="sm" className="h-8 border-slate-200 text-slate-600 hidden sm:flex">
                        Exportar
                    </Button>
                </div>
            </div>
        )
    }

    // Purchases list view — tabs + actions
    if (isPurchases) {
        const PURCHASES_TABS = [
            { id: 'operacoes', label: 'Operações', href: '/purchases' },
            { id: 'repurchase', label: 'Recompra', href: '/purchases/repurchase' },
            { id: 'taxes', label: 'Impostos', href: '/purchases/taxes' },
        ];

        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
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
                                        ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                        : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                )}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                <div className="flex items-center gap-3">
                    <Button variant="outline" size="sm" className="h-8 border-slate-200 text-slate-600 hidden sm:flex">
                        Exportar
                    </Button>
                    <Button
                        size="sm"
                        className="h-8 bg-blue-600 hover:bg-blue-700 text-white shadow-sm"
                        onClick={() => setIsCreateOpOpen(true)}
                    >
                        <Plus className="w-4 h-4 mr-2" />
                        Nova Operação
                    </Button>
                    <CreateOperationDialog
                        open={isCreateOpOpen}
                        onOpenChange={setIsCreateOpOpen}
                    />
                </div>
            </div>
        )
    }

    if (isHome || isGoals || isRefunds || isSettings) {
        const currentTab = searchParams.get('tab') || (isSettings ? 'profile' : '')

        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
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
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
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

    // Clean header for Sales & Inventory
    if (isSales || isInventory) {
        const defaultTab = isSales ? 'operacao' : 'catalog'
        const currentActiveTab = searchParams.get('tab') || defaultTab

        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
            )}>
                <div className="flex items-center gap-8 h-full">
                    <div className="h-full flex items-center gap-2">
                        {isSales ? (
                            <>
                                <button
                                    onClick={() => handleTabChange('operacao')}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                        currentActiveTab === 'operacao'
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    Operacional
                                </button>
                                <button
                                    onClick={() => handleTabChange('estrategia')}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                        currentActiveTab === 'estrategia'
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    Estratégico
                                </button>
                                <button
                                    onClick={() => handleTabChange('buyer')}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                        currentActiveTab === 'buyer'
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    Perfil do Comprador
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    onClick={() => handleTabChange('catalog')}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                        currentActiveTab === 'catalog'
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    Catálogo
                                </button>
                                <button
                                    onClick={() => handleTabChange('analytics')}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                        currentActiveTab === 'analytics'
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    Analytics
                                </button>
                                <button
                                    onClick={() => handleTabChange('abc-xyz')}
                                    className={cn(
                                        "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap",
                                        currentActiveTab === 'abc-xyz'
                                            ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                            : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                                    )}
                                >
                                    ABC/XYZ
                                </button>
                            </>
                        )}
                    </div>

                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 mx-1" />
                    <DateRangeFilter />
                </div>

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleSync}
                        disabled={isSyncing}
                        className="h-8 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2"
                    >
                        <RotateCw className={cn("h-4 w-4", isSyncing && "animate-spin")} />
                        {isSyncing ? 'Sincronizando...' : 'Sincronizar'}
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
                "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
            )}>
                <div className="flex items-center gap-8 h-full">
                    <div className="h-full flex items-center gap-2">
                        <button
                            onClick={() => handleTabChange('schedule')}
                            className={cn(
                                "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap flex items-center gap-2",
                                taskTab === 'schedule'
                                    ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                    : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                            )}
                        >
                            <Users className="h-4 w-4" />
                            Agenda
                        </button>
                        <button
                            onClick={() => handleTabChange('checklist')}
                            className={cn(
                                "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap flex items-center gap-2",
                                taskTab === 'checklist'
                                    ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                    : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                            )}
                        >
                            <span className="h-4 w-4 rounded-full border-2 border-current opacity-50" />
                            Checklist
                        </button>
                        <button
                            onClick={() => handleTabChange('kanban')}
                            className={cn(
                                "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap flex items-center gap-2",
                                taskTab === 'kanban'
                                    ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                    : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
                            )}
                        >
                            <KanbanIcon className="h-4 w-4" />
                            Kanban
                        </button>
                        <button
                            onClick={() => handleTabChange('timeline')}
                            className={cn(
                                "px-4 py-1.5 text-[13px] transition-all duration-200 rounded-full whitespace-nowrap flex items-center gap-2",
                                taskTab === 'timeline'
                                    ? "font-semibold border-[1.5px] border-indigo-950 text-slate-900 bg-white shadow-sm"
                                    : "font-medium border border-slate-200 text-slate-600 bg-transparent hover:bg-slate-50"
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
                        {/* GERAL */}
                        <button
                            onClick={() => handleScopeChange('general')}
                            className={cn(
                                "px-3 h-full text-xs font-semibold border-r border-slate-200 transition-colors flex items-center gap-2",
                                taskScope === 'general'
                                    ? "bg-slate-50 text-slate-900"
                                    : "text-slate-500 hover:text-slate-900"
                            )}
                        >
                            Geral
                        </button>

                        {/* EQUIPES (DROPDOWN) */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    className={cn(
                                        "px-3 h-full text-xs font-semibold border-r border-slate-200 transition-colors flex items-center gap-2",
                                        taskScope === 'team'
                                            ? "bg-slate-50 text-slate-900"
                                            : "text-slate-500 hover:text-slate-900"
                                    )}
                                >
                                    Equipes
                                    <ChevronDown className="h-3 w-3 opacity-50" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-56">
                                <DropdownMenuLabel className="text-xs text-slate-500">Minhas Equipes</DropdownMenuLabel>
                                {myTeams.length > 0 ? (
                                    myTeams.map(role => (
                                        <DropdownMenuItem
                                            key={role.id}
                                            onClick={() => {
                                                const params = new URLSearchParams(searchParams.toString())
                                                params.set('scope', 'team')
                                                params.set('team_id', String(role.id))
                                                router.push(`${pathname}?${params.toString()}`)
                                            }}
                                            className="gap-2 cursor-pointer"
                                        >
                                            <Edit2 className="h-3 w-3 text-emerald-500" />
                                            <span className="capitalize">{role.name}</span>
                                            {searchParams.get('team_id') === String(role.id) && <Check className="h-3 w-3 ml-auto opacity-50" />}
                                        </DropdownMenuItem>
                                    ))
                                ) : (
                                    <div className="px-2 py-1.5 text-[10px] text-slate-400 italic">Nenhuma equipe atribuída</div>
                                )}

                                <DropdownMenuSeparator />

                                <DropdownMenuLabel className="text-xs text-slate-500">Outras Equipes</DropdownMenuLabel>
                                {otherTeams.length > 0 ? (
                                    otherTeams.map(role => (
                                        <DropdownMenuItem
                                            key={role.id}
                                            onClick={() => {
                                                const params = new URLSearchParams(searchParams.toString())
                                                params.set('scope', 'team')
                                                params.set('team_id', String(role.id))
                                                router.push(`${pathname}?${params.toString()}`)
                                            }}
                                            className="gap-2 cursor-pointer"
                                        >
                                            <Eye className="h-3 w-3 text-slate-400" />
                                            <span className="capitalize">{role.name}</span>
                                            {searchParams.get('team_id') === String(role.id) && <Check className="h-3 w-3 ml-auto opacity-50" />}
                                        </DropdownMenuItem>
                                    ))
                                ) : (
                                    <div className="px-2 py-1.5 text-[10px] text-slate-400 italic">Nenhuma outra equipe</div>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* INDIVIDUAL */}
                        <button
                            onClick={() => handleScopeChange('personal')}
                            className={cn(
                                "px-3 h-full text-xs font-semibold transition-colors flex items-center gap-2",
                                taskScope === 'personal'
                                    ? "bg-slate-50 text-slate-900"
                                    : "text-slate-500 hover:text-slate-900"
                            )}
                        >
                            Individual
                        </button>
                    </div>
                </div>
            </div>
        )
    }


    // Clean header for Finance
    if (isFinance) {

        return (
            <div className={cn(
                "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
            )}>
                <div className="flex items-center gap-8 h-full pl-4 overflow-x-auto no-scrollbar">
                    <span className="text-sm font-bold text-[#1e2952] dark:text-blue-400 tracking-widest opacity-80 uppercase">
                        Financeiro
                    </span>
                    {!pathname.startsWith('/finance/postings') && (
                        <>
                            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 shrink-0" />
                            <DateRangeFilter />
                        </>
                    )}
                </div>

                <div className="flex items-center gap-4 pr-4">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-8 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2"
                            >
                                <Tag className="h-4 w-4" />
                                Categorias
                                <ChevronDown className="h-3 w-3 opacity-50" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                                onClick={() => {
                                    setCategoryModalMode("create");
                                    setIsCategoryModalOpen(true);
                                }}
                                className="gap-2 cursor-pointer"
                            >
                                <Plus className="h-4 w-4 text-blue-500" />
                                Adicionar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => {
                                    setCategoryModalMode("list");
                                    setIsCategoryModalOpen(true);
                                }}
                                className="gap-2 cursor-pointer"
                            >
                                <Edit2 className="h-4 w-4 text-amber-500" />
                                Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onClick={() => {
                                    setCategoryModalMode("list");
                                    setIsCategoryModalOpen(true);
                                }}
                                className="gap-2 cursor-pointer"
                            >
                                <Trash2 className="h-4 w-4 text-red-500" />
                                Excluir
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <CategoryManagementModal
                        isOpen={isCategoryModalOpen}
                        onOpenChange={setIsCategoryModalOpen}
                        initialMode={categoryModalMode}
                    />
                    <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />

                    <Button
                        variant="default"
                        size="sm"
                        onClick={() => {
                            if (pathname.startsWith('/finance/postings')) {
                                const params = new URLSearchParams(searchParams.toString())
                                params.set('create', 'true')
                                router.push(`${pathname}?${params.toString()}`)
                            } else {
                                router.push('/finance/postings?create=true')
                            }
                        }}
                        className="h-8 bg-[#1e2952] hover:bg-blue-700 text-white gap-2 shadow-sm"
                    >
                        <Plus className="h-4 w-4" />
                        <span className="hidden sm:inline">Novo Lançamento</span>
                        <span className="sm:hidden">Novo</span>
                    </Button>
                </div>
            </div>
        )
    }

    return (
        <div className={cn(
            "fixed top-[4.75rem] right-4 z-20 h-12 rounded-[22px] border border-[#e4e4e8] bg-[#f9f9f9] px-6 shadow-[0_10px_26px_rgba(15,23,42,0.03)] backdrop-blur-xl transition-all duration-300 left-4",
            isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
        )}>
            {/* Left Actions */}
            <div className="flex items-center gap-3">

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
