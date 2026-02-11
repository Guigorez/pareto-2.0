'use client'

import { Bell, Search, PanelLeft, Share2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { usePathname } from "next/navigation"
import { useSidebar } from "@/providers/SidebarProvider"
import { cn } from "@/lib/utils"

export function Header() {
    const pathname = usePathname()
    const { isCollapsed, toggleSidebar, setMobileOpen } = useSidebar()

    // Get page title based on pathname
    const getPageTitle = () => {
        if (pathname === '/' || pathname === '/home') return 'Home'
        if (pathname === '/sales') return 'Vendas'
        if (pathname.includes('/sales/refunds')) return 'Reembolsos'
        if (pathname.includes('/sales/goals')) return 'Metas'
        if (pathname.includes('/sales/inventory')) return 'Estoque'
        if (pathname.includes('/sales/competition')) return 'Concorrência'
        if (pathname.includes('/purchases')) return 'Importação'
        if (pathname.includes('/notes')) return 'Notas'
        if (pathname.includes('/emails')) return 'E-mails'
        if (pathname.includes('/workflows')) return 'Fluxos de Trabalho'
        if (pathname.includes('/settings')) return 'Configurações'
        if (pathname.includes('/tasks')) return 'Tarefas'
        return 'Home'
    }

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

                {/* Vertical Divider for Desktop when collapsed? Or just spacing */}
                <div className="flex items-center gap-4">
                    {/* We can add a sidebar toggle here if desired, but user image shows just title next to sidebar area */}
                    <span className="text-lg font-semibold text-slate-900 dark:text-white">{getPageTitle()}</span>
                </div>
            </div>

            {/* Right Box: Actions & Search */}
            <div className="flex items-center gap-3">
                {/* Notification Bell */}
                <button className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                    <Bell className="h-4 w-4" />
                </button>

                {/* Search Bar */}
                <div className="relative hidden md:block w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        placeholder="Pesquisar..."
                        className="w-full bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 pl-9 h-9 rounded-lg text-sm placeholder:text-slate-400 focus-visible:ring-1 focus-visible:ring-slate-300"
                    />
                </div>

                {/* Share Button */}
                <Button variant="outline" className="h-9 px-4 text-sm font-medium border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 gap-2 hover:bg-slate-50 dark:hover:bg-slate-800">
                    <Share2 className="h-4 w-4" />
                    Compartilhar
                </Button>
            </div>
        </header>
    )
}
