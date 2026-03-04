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
    DollarSign,
    PieChart,
    ArrowDownRight,
    ArrowUpRight,
    Tags,
    Calculator,
    Megaphone
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { useSidebar } from "@/providers/SidebarProvider"
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

const menuGroups = [
    {
        title: "COMERCIAL",
        items: [
            { label: "Vendas", href: "/sales", icon: ShoppingCart },
            { label: "Reembolsos", href: "/sales/refunds", icon: RotateCcw },
            { label: "Metas", href: "/sales/goals", icon: Target },
            { label: "Simulador DRE", href: "/sales/simulator", icon: Calculator },
            { label: "Meta Rápida", href: "/sales/quick-goal", icon: Zap, badge: "NEW" },
            { label: "Estoque (WMS)", href: "/sales/inventory", icon: Package },
            { label: "Concorrência", href: "/sales/competition", icon: Search, badge: "WORK" },
            { label: "ADS", href: "/sales/ads", icon: Megaphone },
        ]
    },
    {
        title: "LOGÍSTICA",
        items: [
            { label: "Importação", href: "/purchases", icon: Package, badge: "BETA" },
        ]
    },
    {
        title: "FINANCEIRO",
        items: [
            { label: "Dashboard", href: "/finance", icon: PieChart },
            { label: "Lançamentos", href: "/finance/postings", icon: DollarSign },
        ]
    }
]

export function MobileSidebar() {
    const pathname = usePathname()
    const { isMobileOpen, setMobileOpen } = useSidebar()

    const isActive = (href: string) => {
        if (href === '/sales') {
            return pathname.startsWith('/sales') && !['/sales/refunds', '/sales/goals', '/sales/inventory', '/sales/competition'].some(p => pathname.includes(p))
        }
        return pathname.includes(href)
    }

    return (
        <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="left" className="w-[85vw] sm:w-[350px] p-0 flex flex-col bg-sidebar border-r border-border">
                <SheetHeader className="h-16 flex items-center justify-center border-b border-border px-6">
                    <SheetTitle className="text-xl font-bold tracking-tight text-foreground">ANIMO</SheetTitle>
                </SheetHeader>

                <div className="flex-1 overflow-y-auto py-6 px-4 space-y-6">
                    {menuGroups.map((group, groupIndex) => (
                        <div key={groupIndex}>
                            {group.title && (
                                <h3 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    {group.title}
                                </h3>
                            )}
                            <div className="space-y-1">
                                {group.items.map((item) => {
                                    const active = isActive(item.href)

                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setMobileOpen(false)}
                                            className={cn(
                                                "flex items-center justify-between rounded-md py-3 px-3 transition-colors",
                                                active
                                                    ? "bg-primary text-primary-foreground shadow-sm"
                                                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                            )}
                                        >
                                            <div className="flex items-center gap-3">
                                                <item.icon className={cn("h-5 w-5", active ? "text-primary-foreground" : "text-muted-foreground")} />
                                                <span className="font-medium text-sm">{item.label}</span>
                                            </div>
                                            {item.badge && (
                                                <Badge
                                                    variant="secondary"
                                                    className={cn(
                                                        "h-5 px-1.5 text-[10px] font-semibold tracking-wide",
                                                        item.badge === "NEW"
                                                            ? "bg-blue-500/20 text-blue-400"
                                                            : "bg-red-500/20 text-red-400"
                                                    )}
                                                >
                                                    {item.badge}
                                                </Badge>
                                            )}
                                        </Link>
                                    )
                                })}
                            </div>
                        </div>
                    ))}
                </div>

                <div className="border-t border-border p-4 bg-sidebar">
                    <div className="flex items-center gap-3 p-2 rounded-md hover:bg-muted transition-colors">
                        <Avatar className="h-10 w-10 border border-border">
                            <AvatarImage src="https://github.com/shadcn.png" alt="Animo Shop" />
                            <AvatarFallback>AN</AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col">
                            <span className="text-sm font-medium text-foreground">Animo Shop</span>
                            <span className="text-xs text-muted-foreground">Trocar Empresa</span>
                        </div>
                    </div>
                </div>
            </SheetContent>
        </Sheet>
    )
}
