'use client'

import { NotificationBell } from "@/components/NotificationBell"
import { Button } from "@/components/ui/button"
import { usePathname } from "next/navigation"
import { useSidebar } from "@/providers/SidebarProvider"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"

const breadcrumbConfig = [
    { match: (pathname: string) => pathname === "/" || pathname === "/home", section: "Home", page: "Visao geral" },
    { match: (pathname: string) => pathname.startsWith("/sales"), section: "Vendas", page: "Performance" },
    { match: (pathname: string) => pathname.startsWith("/finance"), section: "Financeiro", page: "Operacao" },
    { match: (pathname: string) => pathname.startsWith("/tasks"), section: "Tarefas", page: "Workspace" },
    { match: (pathname: string) => pathname.startsWith("/settings"), section: "Configuracoes", page: "Gestao do sistema" },
    { match: (pathname: string) => pathname.startsWith("/purchases"), section: "Compras", page: "Importacao" },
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
    }
}

export function Header() {
    const { open } = useCommandPalette()
    const pathname = usePathname()
    const { isCollapsed, setMobileOpen } = useSidebar()
    const { currentUser } = useUserContext()
    const { section, page } = getHeaderInfo(pathname)

    return (
        <header
            className={cn(
                "fixed top-0 right-0 z-30 flex h-14 items-center justify-between bg-white/80 backdrop-blur-md px-6 transition-all duration-300 left-4",
                isCollapsed ? "md:left-20" : "md:left-[264px]"
            )}
        >
            <div className="flex min-w-0 items-center gap-4">
                <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 rounded-md text-slate-500 hover:bg-slate-50 md:hidden font-bold text-[10px] uppercase tracking-wider"
                    onClick={() => setMobileOpen(true)}
                >
                    Menu
                </Button>



                <div className="min-w-0 flex items-center gap-3 text-sm">
                    <div className="hidden items-center gap-2 md:flex font-medium">
                        <span className="text-slate-400 font-normal">{section}</span>
                        <span className="text-slate-200 font-light">/</span>
                        <span className="text-[#171717] font-semibold tracking-tight">{page}</span>
                    </div>

                    {/* Mobile version */}
                    <div className="flex flex-col md:hidden">
                        <span className="text-sm font-bold leading-tight text-slate-900">{page}</span>
                        <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">{section}</span>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-4">
                <div className="flex items-center justify-center">
                    <NotificationBell />
                </div>

                <button
                  type="button"
                  className="flex items-center justify-center h-8 w-8 rounded-full bg-slate-900 text-white font-bold text-[10px] border border-slate-800 transition-transform active:scale-95 shadow-sm"
                >
                    {currentUser?.name?.slice(0, 2).toUpperCase() || "JD"}
                </button>
            </div>

        </header>
    )
}
