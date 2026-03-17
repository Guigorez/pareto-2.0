'use client'

import Link from "next/link"
import { useState, useRef, useEffect } from 'react'
import Cookies from 'js-cookie'
import api from '@/services/api'
import { usePathname } from "next/navigation"
import {
    LayoutGrid,
    Handshake,
    CheckSquare,
    Package,
    BarChart2,
    Database,
    Settings,
    Headphones,
    MoreHorizontal,
    Plus,
    ChevronRight,
    ChevronsUpDown,
    PanelLeft,
    Network,
    ArrowUp,
    Check,
    Trophy,
    RotateCcw,
    LogOut,
    Sparkles,
    Users,
    DollarSign,
    PieChart,
    ArrowDownRight,
    ArrowUpRight,
    Tags,
    Wallet,
    Calculator,
    TrendingUp,
    Megaphone,
    Store,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useUserContext } from "@/context/UserContext"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useSidebar } from "@/providers/SidebarProvider"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { useAppConfigs } from "@/hooks/use-app-config"

// Navigation Groups Configuration
const baseNavGroups = [
    {
        category: null, // Home - sem título
        items: [
            { label: "Home", href: "/home", icon: LayoutGrid },
            { label: "Tarefas", href: "/tasks", icon: CheckSquare },
        ]
    },
    {
        category: "Vendas",
        items: [
            { label: "Vendas", href: "/sales", icon: Handshake },
            { label: "Metas", href: "/sales/goals", icon: BarChart2 },
            { label: "Simulador DRE", href: "/sales/simulator", icon: Calculator },
            { label: "Estoque", href: "/sales/inventory", icon: Database },
            { label: "Competição", href: "/sales/competition", icon: Trophy },
            { label: "Devoluções", href: "/sales/refunds", icon: RotateCcw },
            { label: "ADS", href: "/sales/ads", icon: Megaphone },
            { label: "Previsão de Demanda", href: "/sales/forecast", icon: TrendingUp },
        ]
    },
    {
        category: "Compras",
        items: [
            { label: "Importação", href: "/purchases", icon: Package },
        ]
    },
    {
        category: "Financeiro",
        items: [
            { label: "Dashboard", href: "/finance", icon: PieChart },
            { label: "DRE (P&L)", href: "/finance/dre", icon: ArrowDownRight }, // Changed icon to distinguish
            { label: "Lançamentos", href: "/finance/postings", icon: Wallet },
            { label: "Marketplaces", href: "/finance/marketplace", icon: Store },
        ]
    },
]

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === 'true';
const BETA_ALLOWED_ROUTES = [
    "/home",
    "/sales",
    "/sales/simulator",
    "/finance",
    "/finance/dre",
    "/finance/postings",
    "/finance/marketplace"
];

const navGroups = IS_BETA 
    ? baseNavGroups.map(group => ({
        ...group,
        items: group.items.filter(item => BETA_ALLOWED_ROUTES.includes(item.href))
    })).filter(group => group.items.length > 0)
    : baseNavGroups;

export function Sidebar() {
    const pathname = usePathname()
    const { isCollapsed, toggleSidebar } = useSidebar()
    const { currentUser, logout, isLoading } = useUserContext()
    const { data: appConfigs } = useAppConfigs()

    const companyLogo = appConfigs?.find(c => c.key === 'company_logo_base64')?.value || null
    const companyName = appConfigs?.find(c => c.key === 'company_trading_name')?.value || 'Pareto'

    // --- Company Switcher State ---
    const [companies, setCompanies] = useState<any[]>([])
    const [activeCompanySlug, setActiveCompanySlug] = useState<string>('')

    useEffect(() => {
        if (!currentUser) return;

        const fetchCompanies = async () => {
            try {
                const res = await api.get('/auth/me/companies');
                const fetchedCompanies = res.data;
                setCompanies(fetchedCompanies);

                let currentSlug = Cookies.get('pareto_company_slug');
                if (!currentSlug && fetchedCompanies.length > 0) {
                    const defaultCompany = fetchedCompanies.find((c: any) => c.is_default) || fetchedCompanies[0];
                    currentSlug = defaultCompany.slug;
                    if (currentSlug) {
                        Cookies.set('pareto_company_slug', currentSlug);
                        window.location.reload();
                    }
                }
                if (currentSlug) {
                    setActiveCompanySlug(currentSlug);
                }
            } catch (err: any) {
                if (err?.message !== 'Network Error') {
                    console.error("Failed to fetch companies", err);
                }
            }
        };
        fetchCompanies();
    }, [currentUser]);

    const handleCompanySwitch = (slug: string) => {
        Cookies.set('pareto_company_slug', slug);
        setActiveCompanySlug(slug);
        window.location.reload();
    };

    const activeCompany = companies.find(c => c.slug === activeCompanySlug);

    const isActive = (href: string) => {
        if (href === "/home") return pathname === "/home" || pathname === "/"
        return pathname === href
    }

    // Don't render full sidebar if loading or no user (middleware should handle this, but defensive)
    if (isLoading || !currentUser) {
        return <div className="w-20 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 h-screen" />
    }

    return (
        <aside className={cn(
            "fixed left-0 inset-y-0 z-40 transition-all duration-300 flex flex-col border-r",
            isCollapsed ? "w-20" : "w-[280px]",
            "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
        )}>
            {/* Header Section 1: Logo */}
            <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-3">
                    <Link href="/">
                        <div className="w-10 h-10 bg-[#1e2952] rounded-lg flex items-center justify-center text-white shrink-0 hover:scale-105 transition-transform cursor-pointer overflow-hidden shadow-md">
                            {companyLogo ? (
                                <img src={companyLogo} alt="Logo" className="h-7 w-7 object-contain" />
                            ) : (
                                <svg fill="none" height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M12 2V22M2 12H22M4.929 4.929L19.071 19.071M4.929 19.071L19.071 4.929" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5"></path>
                                </svg>
                            )}
                        </div>
                    </Link>
                    {!isCollapsed && (
                        <div className="flex flex-col">
                            <span className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Pareto</span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium tracking-wide">ERP 2.0</span>
                        </div>
                    )}
                </div>
                <button onClick={toggleSidebar} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0">
                    <PanelLeft className={cn("h-5 w-5 transition-transform duration-300", isCollapsed ? "rotate-180" : "")} />
                </button>
            </div>

            {/* Header Section 2: Workspace Switcher */}
            <div className="flex items-center p-3 border-b border-slate-100 dark:border-slate-700">
                {!isCollapsed ? (
                    <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
                        <SelectTrigger className="w-full bg-white dark:bg-slate-900 border-2 border-blue-400 dark:border-blue-600 rounded-full px-3 h-10 flex items-center justify-between group hover:border-blue-500 dark:hover:border-blue-500 transition-colors focus:ring-0 focus:ring-offset-0 focus:border-blue-600 shadow-sm cursor-pointer">
                            <div className="flex items-center gap-2">
                                <div className="w-6 h-6 bg-slate-100 dark:bg-slate-800 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-400 shrink-0">
                                    <Network className="h-3.5 w-3.5" />
                                </div>
                                <span className="text-sm font-semibold text-blue-700 dark:text-blue-400 truncate">
                                    {activeCompany ? activeCompany.trading_name || activeCompany.name : "Carregando..."}
                                </span>
                            </div>
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4} className="w-[15rem] rounded-xl border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-[200]">
                            {companies.map((company) => (
                                <SelectItem key={company.id} value={company.slug} className="py-2.5 rounded-lg focus:bg-slate-50 dark:focus:bg-slate-800 cursor-pointer">
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                                            <Network className="h-4 w-4" />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-slate-900 dark:text-white leading-none mb-1">
                                                {company.trading_name || company.name}
                                            </span>
                                            <span className="text-[10px] text-slate-500 font-medium leading-none">
                                                {company.slug}
                                            </span>
                                        </div>
                                    </div>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                ) : (
                    <div className="w-full flex justify-center py-1">
                        <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
                            <SelectTrigger className="w-11 h-11 bg-white dark:bg-slate-900 border-2 border-blue-400 dark:border-blue-600 rounded-full flex items-center justify-center hover:border-blue-500 transition-colors shadow-sm focus:ring-0 p-0 [&>span]:hidden [&>svg]:hidden">
                                <div className="flex items-center justify-center w-full h-full text-blue-600 dark:text-blue-400">
                                    <Network className="h-5 w-5" />
                                </div>
                            </SelectTrigger>
                            <SelectContent side="right" position="popper" sideOffset={8} className="ml-2 rounded-xl border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden w-[15rem] z-[200]">
                                {companies.map((company) => (
                                    <SelectItem key={company.id} value={company.slug} className="py-2.5 rounded-lg focus:bg-slate-50 dark:focus:bg-slate-800 cursor-pointer">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-md bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                                                <Network className="h-4 w-4" />
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-semibold text-slate-900 dark:text-white leading-none mb-1">
                                                    {company.trading_name || company.name}
                                                </span>
                                                <span className="text-[10px] text-slate-500 font-medium leading-none">
                                                    {company.slug}
                                                </span>
                                            </div>
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
            </div>

{/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-2 pt-4 space-y-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">

                {/* Main Navigation with Categories */}
                <nav className="space-y-4">
                    {navGroups.map((group, groupIndex) => (
                        <div key={groupIndex} className="space-y-1">
                            {/* Category Header (only if category exists and not collapsed) */}
                            {group.category && !isCollapsed && (
                                <div className="px-3 py-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        {group.category}
                                    </span>
                                </div>
                            )}
                            {/* Group Items */}
                            <div className="space-y-0.5">
                                {group.items.map((item) => (
                                    <NavItem
                                        key={item.href}
                                        item={item}
                                        isActive={isActive(item.href)}
                                        isCollapsed={isCollapsed}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Divider */}
                {!isCollapsed && <div className="h-px bg-slate-100 dark:bg-slate-700 mx-2 mt-4 mb-4"></div>}

                {/* Settings & Help */}
                <nav className="space-y-0.5 mb-4">
                    <NavItem
                        item={{ label: "Configurações", href: "/settings", icon: Settings }}
                        isActive={isActive("/settings")}
                        isCollapsed={isCollapsed}
                    />
                    <NavItem
                        item={{ label: "Central de Ajuda", href: "/help", icon: Headphones }}
                        isActive={isActive("/help")}
                        isCollapsed={isCollapsed}
                    />
                </nav>

            </div>

            {/* Footer Section */}
            <div className="p-4 pt-2">
                <Popover>
                    <PopoverTrigger asChild>
                        <div className={cn(
                            "flex items-center gap-3 group cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 p-2 rounded-xl transition-all duration-200",
                            isCollapsed ? "justify-center p-0" : "-mx-2"
                        )}>
                            <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden shrink-0 border border-slate-100 dark:border-slate-600 shadow-sm relative">
                                <Avatar className="h-full w-full">
                                    <AvatarImage src={currentUser.avatar} className="object-cover" />
                                    <AvatarFallback>{currentUser.name.split(' ').map(n => n[0]).slice(0, 2).join('')}</AvatarFallback>
                                </Avatar>
                                <div className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full" />
                            </div>
                            {!isCollapsed && (
                                <>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1">
                                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{currentUser.name}</span>
                                            <Check className="h-3 w-3 text-blue-500" />
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">@{currentUser.nickname}</p>
                                    </div>
                                    <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                </>
                            )}
                        </div>
                    </PopoverTrigger>
                    <PopoverContent side="top" align="start" sideOffset={10} className="w-80 p-0 overflow-hidden border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl ml-2 mb-2">
                        <div className="p-4 bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Minha Atividade</h3>
                            <div className="grid grid-cols-2 gap-2">
                                <Link
                                    href="/tasks?tab=schedule"
                                    className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700 hover:border-primary/30 transition-all hover:shadow-sm group"
                                >
                                    <p className="text-xs text-slate-500 mb-1">Para Hoje</p>
                                    <p className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-primary transition-colors">5</p>
                                </Link>
                                <Link
                                    href="/tasks?tab=schedule"
                                    className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700 hover:border-red-200 transition-all hover:shadow-sm"
                                >
                                    <p className="text-xs text-slate-500 mb-1">Atrasadas</p>
                                    <p className="text-lg font-bold text-red-500 text-slate-900 dark:text-white">2</p>
                                </Link>
                            </div>
                            <Button variant="ghost" className="w-full mt-2 h-8 text-[11px] font-semibold text-primary hover:text-primary hover:bg-primary/5 gap-1.5" size="sm">
                                <Plus className="h-3.5 w-3.5" />
                                Nova Tarefa
                            </Button>
                        </div>

                        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Últimas Menções</h3>
                            <div className="space-y-3">
                                <div className="flex gap-3 opacity-60">
                                    <div className="w-2 h-2 mt-1.5 rounded-full bg-blue-500 shrink-0" />
                                    <div>
                                        <p className="text-[11px] leading-tight text-slate-700 dark:text-slate-300">
                                            <span className="font-bold">@rafael</span> citou você na <span className="text-primary hover:underline cursor-pointer">Tarefa #412</span>
                                        </p>
                                        <p className="text-[9px] text-slate-400 mt-0.5">há 10 min</p>
                                    </div>
                                </div>
                                <Button variant="ghost" className="w-full h-8 text-[11px] text-slate-500" size="sm">Ver todas as menções</Button>
                            </div>
                        </div>

                        <div className="p-2 space-y-1">
                            <Link
                                href="/settings?tab=profile"
                                className="flex items-center gap-3 px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                            >
                                <Settings className="h-4 w-4 text-slate-400" />
                                Editar Perfil
                            </Link>
                            <div className="flex items-center justify-between px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
                                <div className="flex items-center gap-3">
                                    <Sparkles className="h-4 w-4 text-slate-400" />
                                    Modo Escuro
                                </div>
                                <Switch className="scale-75 origin-right" />
                            </div>
                        </div>

                        <div className="p-2 pt-0">
                            <Button
                                variant="ghost"
                                className="w-full justify-start gap-3 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 font-medium"
                                onClick={logout}
                            >
                                <LogOut className="h-4 w-4" />
                                Sair da Conta
                            </Button>
                        </div>
                    </PopoverContent>
                </Popover>
            </div>
        </aside>
    )
}

function NavItem({ item, isActive, isCollapsed }: { item: any, isActive: boolean, isCollapsed: boolean }) {
    return (
        <TooltipProvider delayDuration={0}>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Link
                        href={item.href}
                        className={cn(
                            "flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors group",
                            isCollapsed ? "justify-center px-2" : "",
                            isActive
                                ? "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white"
                                : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        )}
                    >
                        <item.icon className={cn(
                            "h-5 w-5 shrink-0 transition-colors",
                            isActive ? "text-slate-900 dark:text-white" : "text-slate-500 dark:text-slate-400"
                        )} />

                        {!isCollapsed && (
                            <span className="truncate">{item.label}</span>
                        )}

                        {!isCollapsed && item.href === "/settings" || item.href === "/help" ? (
                            <ChevronRight className="ml-auto h-4 w-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                        ) : null}
                    </Link>
                </TooltipTrigger>
                {isCollapsed && (
                    <TooltipContent side="right" className="bg-slate-900 text-white border-0 font-medium">
                        {item.label}
                    </TooltipContent>
                )}
            </Tooltip>
        </TooltipProvider>
    )
}
