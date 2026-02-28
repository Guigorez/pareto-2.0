'use client'

import { Search, PanelLeft, Users } from "lucide-react"
import { NotificationBell } from "@/components/NotificationBell"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { usePathname } from "next/navigation"
import { useSidebar } from "@/providers/SidebarProvider"
import { useUserContext } from "@/context/UserContext"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"

export function Header() {
    const { open } = useCommandPalette()
    const pathname = usePathname()
    const { isCollapsed, toggleSidebar, setMobileOpen } = useSidebar()
    const { currentUser } = useUserContext()

    // Get page title and subtitle based on pathname
    const getHeaderInfo = () => {
        if (pathname === '/' || pathname === '/home') return { title: 'Home' }
        if (pathname === '/sales') return { title: 'Vendas' }
        if (pathname.includes('/sales/refunds')) return { title: 'Reembolsos' }
        if (pathname.includes('/sales/goals')) return { title: 'Metas' }
        if (pathname.includes('/sales/inventory')) return { title: 'Estoque' }
        if (pathname.includes('/sales/competition')) return { title: 'Concorrência' }
        if (pathname.includes('/purchases')) return { title: 'Importação' }
        if (pathname.includes('/notes')) return { title: 'Notas' }
        if (pathname.includes('/emails')) return { title: 'E-mails' }
        if (pathname.includes('/workflows')) return { title: 'Fluxos de Trabalho' }
        if (pathname.includes('/settings')) return { title: 'Configurações' }
        if (pathname.includes('/tasks')) return { title: 'Tarefas' }
        if (pathname.includes('/finance/postings')) return {
            title: 'Lançamentos',
            subtitle: 'Gerencie suas contas a pagar e receber.'
        }
        return { title: 'Home' }
    }

    const { title, subtitle } = getHeaderInfo()

    return (
        <header className={cn(
            "fixed top-0 right-0 z-30 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-2 transition-all duration-300 left-0",
            isCollapsed ? "md:left-20" : "md:left-[280px]"
        )}>
            {/* Left Box: Title */}
            <div className="flex items-center gap-4">
                {/* Mobile Menu Trigger */}
                <Button variant="ghost" size="icon" className="md:hidden text-slate-500" onClick={() => setMobileOpen(true)}>
                    <PanelLeft className="h-5 w-5" />
                </Button>

                <div className="flex flex-col">
                    <span className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                        {title}
                    </span>
                    {subtitle && (
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                            {subtitle}
                        </span>
                    )}
                </div>
            </div>

            {/* Right Box: Actions & Search */}
            <div className="flex items-center gap-3">
                {/* Notification Bell */}
                <NotificationBell />

                {/* Search Bar */}
                <div className="relative hidden md:block w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        placeholder="Pesquisar... (Ctrl+K)"
                        readOnly
                        onClick={open}
                        onFocus={open}
                        className="w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 pl-9 h-9 rounded-lg text-sm placeholder:text-slate-400 focus-visible:ring-1 focus-visible:ring-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    />
                </div>

                {/* Simple User Display instead of Switcher */}
                <div className="flex items-center gap-2 px-3 h-9 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50/50 dark:bg-slate-800/50">
                    <Users className="h-4 w-4 text-slate-400" />
                    <div className="flex flex-col">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 leading-none">
                            {currentUser?.name || 'Visitante'}
                        </span>
                        <span className="text-[9px] text-slate-500 uppercase font-medium">
                            {currentUser?.role || 'user'}
                        </span>
                    </div>
                </div>
            </div>
        </header>
    )
}
