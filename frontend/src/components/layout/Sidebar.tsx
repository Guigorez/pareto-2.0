'use client'

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
    ShoppingCart,
    RotateCcw,
    Target,
    Zap,
    Package,
    Search,
    ChevronsUpDown,
    Menu,
    ChevronLeft
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { useSidebar } from "@/providers/SidebarProvider"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"

const menuGroups = [
    {
        title: "COMERCIAL",
        items: [
            { label: "Vendas", href: "/sales", icon: ShoppingCart },
            { label: "Reembolsos", href: "/sales/refunds", icon: RotateCcw },
            { label: "Metas", href: "/sales/goals", icon: Target },
            { label: "Meta Rápida", href: "/sales/quick-goal", icon: Zap, badge: "NEW" },
            { label: "Estoque (WMS)", href: "/sales/inventory", icon: Package },
            { label: "Concorrência", href: "/sales/competition", icon: Search, badge: "WORK" },
        ]
    },
    {
        title: "LOGÍSTICA",
        items: [
            { label: "Importação", href: "/purchases", icon: Package, badge: "BETA" },
        ]
    }
]

export function Sidebar() {
    const pathname = usePathname()
    const { isCollapsed, toggleSidebar } = useSidebar()

    const isActive = (href: string) => {
        if (href === '/sales') {
            return pathname.startsWith('/sales') && !['/sales/refunds', '/sales/goals', '/sales/inventory', '/sales/competition'].some(p => pathname.includes(p))
        }
        return pathname.includes(href)
    }

    return (
        <aside className={cn(
            "fixed left-0 top-0 z-40 h-screen border-r border-border bg-sidebar hidden md:flex flex-col justify-between transition-all duration-300",
            isCollapsed ? "w-20" : "w-48"
        )}>
            {/* Header / Logo */}
            <div className={cn(
                "flex h-16 items-center border-b border-border bg-sidebar transition-all px-4",
                isCollapsed ? "justify-center" : "justify-between"
            )}>
                {!isCollapsed && <span className="text-xl font-bold tracking-tight text-foreground">ANIMO</span>}
                <Button variant="ghost" size="icon" onClick={toggleSidebar} className="h-8 w-8">
                    {isCollapsed ? <Menu className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                </Button>
            </div>

            {/* Scrollable Menu Area */}
            <div className="flex-1 overflow-y-auto py-6 px-3 space-y-6">
                {menuGroups.map((group, groupIndex) => (
                    <div key={groupIndex}>
                        {!isCollapsed && group.title && (
                            <h3 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                {group.title}
                            </h3>
                        )}
                        <div className="space-y-1">
                            {group.items.map((item) => {
                                const active = isActive(item.href)

                                return (
                                    <TooltipProvider key={item.href} delayDuration={0}>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Link
                                                    href={item.href}
                                                    className={cn(
                                                        "flex items-center rounded-md py-2 transition-colors",
                                                        isCollapsed ? "justify-center px-0" : "justify-between px-3",
                                                        active
                                                            ? "bg-primary text-primary-foreground shadow-sm"
                                                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                                    )}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <item.icon className={cn("h-4 w-4", active ? "text-primary-foreground" : "text-muted-foreground")} />
                                                        {!isCollapsed && <span>{item.label}</span>}
                                                    </div>
                                                    {!isCollapsed && item.badge && (
                                                        <Badge
                                                            variant="secondary"
                                                            className={cn(
                                                                "h-5 px-1.5 text-[10px] font-semibold tracking-wide",
                                                                item.badge === "NEW"
                                                                    ? "bg-blue-500/20 text-blue-400 hover:bg-blue-500/20"
                                                                    : "bg-red-500/20 text-red-400 hover:bg-red-500/20"
                                                            )}
                                                        >
                                                            {item.badge}
                                                        </Badge>
                                                    )}
                                                </Link>
                                            </TooltipTrigger>
                                            {isCollapsed && (
                                                <TooltipContent side="right">
                                                    {item.label}
                                                </TooltipContent>
                                            )}
                                        </Tooltip>
                                    </TooltipProvider>
                                )
                            })}
                        </div>
                    </div>
                ))}
            </div>

            {/* Footer / User Profile */}
            <div className="border-t border-border p-4 bg-sidebar">
                <div className={cn(
                    "flex items-center cursor-pointer hover:bg-muted p-2 rounded-md transition-colors group",
                    isCollapsed ? "justify-center" : "justify-between"
                )}>
                    <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9 border border-border">
                            <AvatarImage src="https://github.com/shadcn.png" alt="Animo Shop" />
                            <AvatarFallback>AN</AvatarFallback>
                        </Avatar>
                        {!isCollapsed && (
                            <div className="flex flex-col">
                                <span className="text-sm font-medium text-foreground leading-none">Animo Shop</span>
                                <span className="text-xs text-muted-foreground mt-1 group-hover:text-foreground">Trocar Empresa</span>
                            </div>
                        )}
                    </div>
                    {!isCollapsed && <ChevronsUpDown className="h-4 w-4 text-muted-foreground" />}
                </div>
            </div>
        </aside>
    )
}
