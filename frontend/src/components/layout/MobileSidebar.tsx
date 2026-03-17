'use client'

import Link from "next/link"
import { useState, useEffect } from "react"
import { usePathname } from "next/navigation"
import Cookies from 'js-cookie'
import api from '@/services/api'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useUserContext } from "@/context/UserContext"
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
    Megaphone,
    Network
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
    const { currentUser } = useUserContext()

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
        if (href === '/sales') {
            return pathname.startsWith('/sales') && !['/sales/refunds', '/sales/goals', '/sales/inventory', '/sales/competition'].some(p => pathname.includes(p))
        }
        return pathname.includes(href)
    }

    return (
        <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent side="left" className="w-[85vw] sm:w-[350px] p-0 flex flex-col bg-sidebar border-r border-border">
                                <SheetHeader className="h-16 flex items-center justify-between border-b border-slate-100 dark:border-slate-700 px-6">
                    <SheetTitle className="text-xl font-bold tracking-tight text-foreground shadow-sm">ANIMO</SheetTitle>
                </SheetHeader>

                {/* Company Switcher for Mobile - Rounded-Full style */}
                <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-700">
                    <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
                        <SelectTrigger className="w-full bg-white dark:bg-slate-900 border-2 border-blue-400 dark:border-blue-600 rounded-full px-3 h-10 flex items-center justify-between group hover:border-blue-500 dark:hover:border-blue-500 transition-colors focus:ring-0 focus:ring-offset-0 focus:border-blue-600 shadow-sm">
                            <div className="flex items-center gap-2">
                                <div className="w-6 h-6 bg-slate-100 dark:bg-slate-800 rounded-md flex items-center justify-center text-slate-600 dark:text-slate-400 shrink-0">
                                    <Network className="h-3.5 w-3.5" />
                                </div>
                                <span className="text-sm font-semibold text-blue-700 dark:text-blue-400 truncate">
                                    {activeCompany ? activeCompany.trading_name || activeCompany.name : "Carregando..."}
                                </span>
                            </div>
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4} className="w-[80vw] rounded-xl border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden z-[200]">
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
                    <Select value={activeCompanySlug} onValueChange={handleCompanySwitch}>
                        <SelectTrigger className="w-full bg-sidebar border border-border hover:bg-muted transition-colors rounded-md p-2 h-auto focus:ring-0 focus:ring-offset-0">
                            <div className="flex items-center gap-3">
                                <Avatar className="h-10 w-10 border border-border">
                                    <AvatarImage src="" alt="Empresa" />
                                    <AvatarFallback className="bg-primary/10 text-primary">AN</AvatarFallback>
                                </Avatar>
                                <div className="flex flex-col items-start">
                                    <span className="text-sm font-medium text-foreground">
                                        {activeCompany ? activeCompany.trading_name || activeCompany.name : "Carregando..."}
                                    </span>
                                    <span className="text-xs text-muted-foreground">Trocar Empresa</span>
                                </div>
                            </div>
                        </SelectTrigger>
                        <SelectContent side="top">
                            {companies.map((company) => (
                                <SelectItem key={company.id} value={company.slug}>
                                    {company.trading_name || company.name}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </SheetContent>
        </Sheet>
    )
}
