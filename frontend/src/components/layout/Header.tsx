'use client'

import { Bell, Search, Menu } from "lucide-react"
import { ModeToggle } from "@/components/mode-toggle"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { usePathname } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { useSidebar } from "@/providers/SidebarProvider"
import { cn } from "@/lib/utils"

export function Header() {
    const pathname = usePathname()
    const { isCollapsed, setMobileOpen } = useSidebar()

    // Breadcrumb logic
    const getBreadcrumb = () => {
        if (pathname.includes('/sales')) {
            const sub = pathname.split('/').pop()
            let pageName = 'Vendas'
            if (sub === 'refunds') pageName = 'Reembolsos'
            if (sub === 'goals') pageName = 'Metas'
            if (sub === 'weekly') pageName = 'Metas Semanal'
            if (sub === 'inventory') pageName = 'Estoque'
            if (sub === 'competition') pageName = 'Concorrência'

            return (
                <Breadcrumb>
                    <BreadcrumbList>
                        <BreadcrumbItem>
                            <BreadcrumbLink>Comercial</BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                            <BreadcrumbPage>{pageName}</BreadcrumbPage>
                        </BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>
            )
        }
        return <span className="text-sm font-bold text-foreground tracking-wide">DASHBOARD</span>
    }

    return (
        <header className={cn(
            "fixed top-0 right-0 z-30 h-16 border-b border-border bg-card flex items-center justify-between px-6 transition-all duration-300 left-0",
            isCollapsed ? "md:left-20" : "md:left-64"
        )}>
            {/* Left: Breadcrumb */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileOpen(true)}>
                    <Menu className="h-5 w-5" />
                </Button>
                {getBreadcrumb()}
            </div>

            {/* Center: Search */}
            <div className="hidden md:flex flex-1 max-w-xl mx-8">
                <div className="relative w-full">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Buscar no sistema..."
                        className="w-full bg-background border-border pl-9 focus-visible:ring-primary"
                    />
                </div>
            </div>

            {/* Right: Actions & Profile */}
            <div className="flex items-center gap-4">
                <div className="hidden md:flex items-center gap-3">
                    <div className="bg-emerald-500/20 flex items-center justify-center gap-2 px-3 py-1 rounded-full border border-emerald-500/30 shadow-sm">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-semibold text-emerald-500 tracking-wide uppercase">Sincronizado</span>
                    </div>

                    <div className="h-6 w-px bg-border" />

                    {/* Theme Toggle */}
                    <ModeToggle />

                    <button className="relative p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-full transition-colors duration-200">
                        <Bell size={20} />
                        <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-card" />
                    </button>
                </div>

                <div className="flex items-center gap-3 pl-2">
                    <div className="hidden md:flex flex-col items-end">
                        <span className="text-sm font-medium text-foreground">Animo Shop</span>
                        <span className="text-xs text-muted-foreground">Admin</span>
                    </div>
                    <Avatar className="h-8 w-8 border border-border">
                        <AvatarImage src="https://github.com/shadcn.png" />
                        <AvatarFallback>GU</AvatarFallback>
                    </Avatar>
                </div>
            </div>
        </header>
    )
}
