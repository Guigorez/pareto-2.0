'use client'

import Link from "next/link"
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
    RotateCcw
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

// Navigation Groups Configuration
const navGroups = [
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
            { label: "Estoque", href: "/sales/inventory", icon: Database },
            { label: "Competição", href: "/sales/competition", icon: Trophy },
            { label: "Devoluções", href: "/sales/refunds", icon: RotateCcw },
        ]
    },
    {
        category: "Compras",
        items: [
            { label: "Importação", href: "/purchases", icon: Package },
        ]
    },
]

export function Sidebar() {
    const pathname = usePathname()
    const { isCollapsed, toggleSidebar } = useSidebar()
    const { users, currentUser, setCurrentUserId } = useUserContext()

    const isActive = (href: string) => {
        return pathname === href
    }

    return (
        <aside className={cn(
            "fixed left-0 inset-y-0 z-40 transition-all duration-300 flex flex-col border-r",
            isCollapsed ? "w-20" : "w-[280px]",
            "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
        )}>
            {/* Header Section 1: Logo (Matches Primary Header height: 64px) */}
            <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-3">
                    <Link href="/">
                        <div className="w-10 h-10 bg-[#1e2952] rounded-lg flex items-center justify-center text-white shrink-0 hover:scale-105 transition-transform cursor-pointer">
                            <svg fill="none" height="24" viewBox="0 0 24 24" width="24" xmlns="http://www.w3.org/2000/svg">
                                <path d="M12 2V22M2 12H22M4.929 4.929L19.071 19.071M4.929 19.071L19.071 4.929" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5"></path>
                            </svg>
                        </div>
                    </Link>
                    {!isCollapsed && (
                        <div className="flex flex-col">
                            <span className="text-sm font-bold text-slate-900 dark:text-white leading-tight">Pareto</span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium tracking-wide">ERP 2.0</span>
                        </div>
                    )}
                </div>
                <button onClick={toggleSidebar} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700">
                    <PanelLeft className={cn("h-5 w-5 transition-transform duration-300", isCollapsed ? "rotate-180" : "")} />
                </button>
            </div>

            {/* Header Section 2: Workspace (Matches Secondary Header height: 56px) */}
            <div className="h-14 flex items-center px-4 border-b border-slate-100 dark:border-slate-700">
                {!isCollapsed ? (
                    <button className="w-full bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 rounded-lg p-2 flex items-center justify-between group hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 bg-slate-100 dark:bg-slate-700 rounded flex items-center justify-center text-slate-600 dark:text-slate-300">
                                <Network className="h-3.5 w-3.5" />
                            </div>
                            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Mesh</span>
                        </div>
                        <ChevronsUpDown className="h-4 w-4 text-slate-400" />
                    </button>
                ) : (
                    <div className="w-full flex justify-center">
                        <div className="w-8 h-8 bg-slate-100 dark:bg-slate-700 rounded flex items-center justify-center text-slate-600 dark:text-slate-300">
                            <Network className="h-4 w-4" />
                        </div>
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
                {/* User Profile */}
                <div className={cn(
                    "flex items-center gap-3 group cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 p-2 rounded-xl transition-colors",
                    isCollapsed ? "justify-center p-0 hover:bg-transparent" : "-mx-2"
                )}>
                    <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden shrink-0 border border-slate-100 dark:border-slate-600">
                        <Avatar className="h-full w-full">
                            <AvatarImage src={currentUser.avatar} className="object-cover" />
                            <AvatarFallback>{currentUser.name.split(' ').map(n => n[0]).slice(0, 2).join('')}</AvatarFallback>
                        </Avatar>
                    </div>
                    {!isCollapsed && (
                        <>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1">
                                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{currentUser.name}</span>
                                    <Check className="h-3 w-3 text-blue-500" />
                                    <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                        {currentUser.role || 'user'}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{currentUser.id}@pareto.io</p>
                            </div>
                            <ChevronRight className="h-4 w-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                        </>
                    )}
                </div>

                {!isCollapsed && (
                    <div className="mt-3">
                        <Select value={currentUser.id} onValueChange={setCurrentUserId}>
                            <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Trocar usuario" />
                            </SelectTrigger>
                            <SelectContent>
                                {users.map((user) => (
                                    <SelectItem key={user.id} value={user.id}>
                                        {user.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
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
