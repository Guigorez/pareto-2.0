'use client'

import {
    ChevronLeft,
    ChevronRight,
    LayoutGrid,
    PanelLeft,
    Search,
    Settings,
    ShoppingBag,
    SquareCheckBig,
    Wallet,
} from "lucide-react"
import { NotificationBell } from "@/components/NotificationBell"
import { Button } from "@/components/ui/button"
import { usePathname } from "next/navigation"
import { useSidebar } from "@/providers/SidebarProvider"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"

const breadcrumbConfig = [
    { match: (pathname: string) => pathname === "/" || pathname === "/home", section: "Home", page: "Visao geral", icon: LayoutGrid },
    { match: (pathname: string) => pathname.startsWith("/sales"), section: "Vendas", page: "Performance", icon: ShoppingBag },
    { match: (pathname: string) => pathname.startsWith("/finance"), section: "Financeiro", page: "Operacao", icon: Wallet },
    { match: (pathname: string) => pathname.startsWith("/tasks"), section: "Tarefas", page: "Workspace", icon: SquareCheckBig },
    { match: (pathname: string) => pathname.startsWith("/settings"), section: "Configuracoes", page: "Gestao do sistema", icon: Settings },
]

const titleOverrides: Record<string, string> = {
    "/sales": "Painel comercial",
    "/sales/ads": "ADS",
    "/sales/competition": "Competicao",
    "/sales/forecast": "Previsao de demanda",
    "/sales/goals": "Metas",
    "/sales/inventory": "Estoque",
    "/sales/quick-goal": "Meta rapida",
    "/sales/refunds": "Devolucoes",
    "/sales/simulator": "Simulador DRE",
    "/finance": "Dashboard financeiro",
    "/finance/dre": "DRE",
    "/finance/marketplace": "Marketplaces",
    "/finance/postings": "Lancamentos",
    "/purchases": "Importacao",
    "/reuniao": "Reuniao mensal",
    "/settings": "Configuracoes",
    "/tasks": "Central de tarefas",
}

function getHeaderInfo(pathname: string) {
    const fallback = breadcrumbConfig[0]
    const current = breadcrumbConfig.find((item) => item.match(pathname)) ?? fallback

    const exactMatch = Object.entries(titleOverrides).find(([route]) => pathname === route)
    const partialMatch = Object.entries(titleOverrides).find(([route]) => route !== "/" && pathname.startsWith(`${route}/`))

    return {
        section: current.section,
        page: exactMatch?.[1] ?? partialMatch?.[1] ?? current.page,
        icon: current.icon,
    }
}

export function Header() {
    const { open } = useCommandPalette()
    const pathname = usePathname()
    const { isCollapsed, setMobileOpen } = useSidebar()
    const { currentUser } = useUserContext()
    const { section, page, icon: Icon } = getHeaderInfo(pathname)

    return (
        <header
            className={cn(
                "fixed top-3 right-4 z-30 flex h-[52px] items-center justify-between rounded-[18px] border border-[#ececf1] bg-white px-6 shadow-[0_8px_24px_rgba(15,23,42,0.03)] transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
            )}
        >
            <div className="flex min-w-0 items-center gap-2.5">
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-full text-slate-500 hover:bg-[#f5f5f7] md:hidden"
                    onClick={() => setMobileOpen(true)}
                >
                    <PanelLeft className="h-3.5 w-3.5" />
                </Button>

                <div className="hidden items-center gap-0 md:flex">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full text-slate-300 hover:bg-[#f5f5f7] hover:text-slate-500"
                    >
                        <ChevronLeft className="h-3 w-3" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 rounded-full text-slate-300 hover:bg-[#f5f5f7] hover:text-slate-500"
                    >
                        <ChevronRight className="h-3 w-3" />
                    </Button>
                </div>

                <div className="min-w-0">
                    <div className="hidden items-center gap-2 text-[12.5px] md:flex">
                        <Icon className="h-3.5 w-3.5 text-slate-300" strokeWidth={1.7} />
                        <span className="font-medium text-slate-300">{section}</span>
                        <span className="text-slate-300">/</span>
                        <span className="font-medium text-slate-700">{page}</span>
                    </div>
                    <div className="flex flex-col md:hidden">
                        <span className="text-sm font-semibold leading-tight text-slate-800">{page}</span>
                        <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400">{section}</span>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-2.5">
                <button
                    type="button"
                    onClick={open}
                    className="hidden items-center gap-1.5 text-[12.5px] font-medium text-slate-400 transition-colors hover:text-slate-600 md:flex"
                >
                    <Search className="h-3.5 w-3.5" />
                    <span>Pesquisar</span>
                    <span className="text-slate-300">Ctrl+K</span>
                </button>

                <div className="flex h-7 items-center rounded-full px-0.5">
                    <NotificationBell />
                </div>

                <button
                    type="button"
                    className="flex h-8 items-center gap-2 rounded-full pl-1 pr-0 transition-colors"
                >
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#f2f2f4] text-[10px] font-semibold text-slate-700">
                        {currentUser?.name?.slice(0, 1) || "P"}
                    </div>
                    <div className="hidden text-left md:block">
                        <div className="max-w-[140px] truncate text-[12px] font-medium leading-none text-slate-700">
                            {currentUser?.name || "Visitante"}
                        </div>
                        <div className="pt-1 text-[10px] uppercase tracking-[0.16em] text-slate-300">
                            {currentUser?.role || "user"}
                        </div>
                    </div>
                </button>
            </div>
        </header>
    )
}
