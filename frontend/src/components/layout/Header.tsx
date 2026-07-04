'use client'

import { Button } from "@/components/ui/button"
import { usePathname } from "next/navigation"
import { useSidebar } from "@/providers/SidebarProvider"
import { useUserContext } from "@/context/UserContext"
import { cn } from "@/lib/utils"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"
import { PanelLeftOpen } from "lucide-react"
import { NotificationMenu } from "./NotificationMenu"

const breadcrumbConfig = [
    { match: (pathname: string) => pathname === "/" || pathname === "/home", section: "Home", page: "Visao geral" },
    { match: (pathname: string) => pathname.startsWith("/sales"), section: "Vendas", page: "Performance" },
    { match: (pathname: string) => pathname.startsWith("/finance"), section: "Financeiro", page: "Operacao" },
    { match: (pathname: string) => pathname.startsWith("/tasks"), section: "Tarefas", page: "Workspace" },
    { match: (pathname: string) => pathname.startsWith("/settings"), section: "Configuracoes", page: "Gestao do sistema" },
    { match: (pathname: string) => pathname.startsWith("/purchases"), section: "Compras", page: "Importacao" },
    { match: (pathname: string) => pathname.startsWith("/marketing"), section: "Marketing", page: "Ads" },
]

const titleOverrides: Record<string, string> = {
    "/sales": "Painel comercial",
    "/sales/products": "PRODUTOS",
    "/marketing": "DASHBOARD",
    "/marketing/ads": "ADS",
    "/sales/competition": "Competicao",
    "/sales/forecast": "Previsao de demanda",
    "/sales/goals": "Metas",
    "/sales/inventory": "Estoque",
    "/sales/quick-goal": "Meta rapida",
    "/sales/refunds": "Devolucoes",
    "/sales/simulator": "Simulador DRE",
    "/sales/sop": "S&OP Mestre",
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
                "fixed top-0 right-0 z-30 flex h-14 items-center justify-between border-b border-slate-100 dark:border-white/[0.04] bg-white/80 dark:bg-[#000000]/80 backdrop-blur-md px-6 transition-all duration-300 left-4 md:hidden",
                isCollapsed ? "md:left-20" : "md:left-[228px]"
            )}
        >
            <div className="flex min-w-0 items-center gap-4">
                <button
                    className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-white/[0.04] text-slate-400 dark:text-white/40 hover:text-slate-600 dark:hover:text-white/60 transition-colors shrink-0 md:hidden"
                    onClick={() => setMobileOpen(true)}
                >
                    <PanelLeftOpen className="h-[13px] w-[13px]" />
                </button>



                <div className="min-w-0 flex items-center gap-3 text-sm">
                    <div className="hidden items-center gap-2 md:flex font-medium">
                        <span className="text-slate-400 dark:text-white/40 font-normal">{section}</span>
                        <span className="text-slate-200 dark:text-white/20 font-light">/</span>
                        <span className="text-[#171717] dark:text-[#ededed] font-semibold tracking-tight">{page}</span>
                    </div>

                    {/* Mobile version */}
                    <div className="flex flex-col md:hidden">
                        <span className="text-sm font-bold leading-tight text-slate-900 dark:text-[#ededed]">{page}</span>
                        <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 dark:text-white/40">{section}</span>
                    </div>
                </div>
            </div>
            <div className="flex items-center gap-2 md:hidden">
                <NotificationMenu />
            </div>
        </header>
    )
}
