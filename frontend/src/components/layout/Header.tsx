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
<<<<<<< HEAD
                "sticky top-0 z-30 flex h-[60px] items-center justify-between border-b border-slate-200 bg-background px-8 transition-all duration-300"
            )}
        >
            <div className="flex min-w-0 items-center gap-3">
=======
                "fixed top-3 right-4 z-30 flex h-[52px] items-center justify-between rounded-t-[18px] rounded-b-0 border border-[#ececf1] border-b-0 bg-white px-6 transition-all duration-300 left-4",
                isCollapsed ? "md:left-[108px]" : "md:left-[284px]"
            )}
        >
            {/* Linha inferior com gap de 24px (left-6) que não encosta na borda esquerda, encontrando o canto reto do header */}
            <div className="absolute bottom-0 left-6 right-0 h-px bg-[#ececf1]" />
            <div className="flex min-w-0 items-center gap-2.5">
>>>>>>> 225452f (feat: refatoração estética 'Data Brutalism' e remoção do SecondaryHeader nas abas Financeiro e Vendas)
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-full text-slate-500 hover:bg-slate-100 md:hidden"
                    onClick={() => setMobileOpen(true)}
                >
                    <PanelLeft className="h-4 w-4" />
                </Button>

                <div className="hidden items-center gap-1 md:flex text-slate-400">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>

                <div className="min-w-0 ml-2 flex items-center gap-3 text-sm">
                    {/* Opcional: mostrar icone se quiser, mas na ref ta limpo */}
                    {/* <Icon className="h-4 w-4 text-slate-400" strokeWidth={1.5} /> */}
                    <div className="hidden items-center gap-2 md:flex font-medium">
                        <span className="text-slate-400">{section}</span>
                        <span className="text-slate-300 font-light">/</span>
                        <span className="text-slate-800">{page}</span>
                    </div>

                    {/* Mobile version */}
                    <div className="flex flex-col md:hidden">
                        <span className="text-sm font-semibold leading-tight text-slate-800">{page}</span>
                        <span className="text-[10px] uppercase tracking-wider text-slate-500">{section}</span>
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-4">
                <button
                    type="button"
                    onClick={open}
                    className="hidden items-center gap-2 text-sm font-medium text-slate-400 transition-colors hover:text-slate-600 md:flex border border-slate-200 rounded-full px-3 py-1.5 hover:bg-slate-50"
                >
                    <Search className="h-4 w-4" />
                    <span>Pesquisar</span>
                    <span className="ml-2 text-xs font-semibold bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded-md border border-slate-200">⌘K</span>
                </button>

                <div className="flex items-center justify-center">
                    <NotificationBell />
                </div>

                <button
                    type="button"
                    className="flex items-center justify-center h-8 w-8 rounded-full bg-indigo-100 text-indigo-700 font-semibold text-xs border border-indigo-200 transition-transform hover:scale-105"
                >
                    {currentUser?.name?.slice(0, 2).toUpperCase() || "JD"}
                </button>
            </div>

        </header>
    )
}
