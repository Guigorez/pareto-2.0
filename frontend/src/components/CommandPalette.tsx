"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
    Search,
    Settings,
    Container,
    LayoutDashboard,
    ListTodo,
    Loader2,
    Package,
    ShoppingCart,
    BarChart2,
    BarChart3,
    Megaphone,
    CalendarDays,
    MousePointerClick,
    Sparkles,
    Ship,
    Scale,
    Factory,
    PiggyBank,
    Receipt,
    FileSpreadsheet,
    PieChart,
    Store,
    FileText,
    Star,
    History,
    Zap
} from "lucide-react"

import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
    CommandShortcut,
} from "@/components/ui/command"

import axios from "axios"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"
import { useUserContext } from "@/context/UserContext"

type SearchResult = {
    id: string
    type: "operation" | "container" | "task" | "product" | "sale"
    title: string
    subtitle: string
    url: string
}

const STATIC_PAGES = [
    { id: 'nav_home', title: 'Dashboard (Home)', subtitle: 'Página inicial e visão geral', url: '/home', icon: LayoutDashboard, color: 'text-slate-500', synonyms: ['inicio', 'dashboard', 'painel'] },
    { id: 'nav_sales', title: 'Dashboard de Vendas', subtitle: 'Análise e acompanhamento de vendas', url: '/vendas', icon: BarChart3, color: 'text-purple-500', synonyms: ['vendas', 'sales', 'pedidos', 'receita', 'dashboard'] },
    { id: 'nav_inventory', title: 'Estoque Físico', subtitle: 'Inventário e Produtos', url: '/vendas/produtos', icon: Package, color: 'text-purple-500', synonyms: ['estoque', 'inventory', 'produtos', 'stock', 'itens', 'fisico'] },
    { id: 'nav_mkt_promo', title: 'Calendário Promocional', subtitle: 'Marketing e Campanhas Marketplace', url: '/marketing', icon: CalendarDays, color: 'text-rose-500', synonyms: ['marketing', 'campanhas', 'promoção', 'calendario'] },
    { id: 'nav_mkt_ads', title: 'Performance de Ads', subtitle: 'Métricas de Mídia e Conversão', url: '/marketing/ads', icon: MousePointerClick, color: 'text-rose-500', synonyms: ['ads', 'performance', 'mídia', 'acos', 'tacos', 'anúncios'] },
    { id: 'nav_mkt_guilhermina', title: 'Guilhermina AI', subtitle: 'Inteligência Artificial para Anúncios', url: '/marketing/guilhermina', icon: Sparkles, color: 'text-violet-500', synonyms: ['guilhermina', 'ai', 'ia', 'inteligencia artificial'] },
    { id: 'nav_purchases', title: 'Gestão de Contêineres', subtitle: 'Operações de embarque e contêineres de importação', url: '/compras', icon: Container, color: 'text-blue-500', synonyms: ['compras', 'purchases', 'importação', 'embarques', 'conteineres', 'containers'] },
    { id: 'nav_purchases_viability', title: 'Viabilidade de Importação', subtitle: 'Simulador de landed cost e impostos de importação', url: '/compras/pesquisa-importacao', icon: Scale, color: 'text-blue-500', synonyms: ['pesquisa', 'viabilidade', 'landed cost', 'impostos', 'simulador'] },
    { id: 'nav_purchases_factories', title: 'Catálogo de Fábricas', subtitle: 'Gestão de fábricas e fornecedores de sourcing', url: '/compras/fabricas', icon: Factory, color: 'text-blue-500', synonyms: ['fabricas', 'fornecedores', 'sourcing', 'manufatura'] },
    { id: 'nav_finance', title: 'Posição Consolidada', subtitle: 'Visão geral de caixa, tesouraria e capital imobilizado', url: '/financeiro', icon: PiggyBank, color: 'text-emerald-500', synonyms: ['financeiro', 'finance', 'caixa', 'tesouraria', 'consolidado'] },
    { id: 'nav_finance_postings', title: 'Lançamentos', subtitle: 'Movimentações de entrada e saída de caixa', url: '/financeiro/lancamentos', icon: Receipt, color: 'text-emerald-500', synonyms: ['lançamentos', 'movimentações', 'despesas', 'entradas', 'saídas'] },
    { id: 'nav_finance_dre_analytical', title: 'DRE Analítico', subtitle: 'Demonstrativo do Resultado do Exercício em tabela', url: '/financeiro/dre', icon: FileSpreadsheet, color: 'text-emerald-500', synonyms: ['dre', 'analitico', 'tabela', 'demonstrativo', 'resultado'] },
    { id: 'nav_finance_dre_graphical', title: 'DRE Gráfico', subtitle: 'Visualização gráfica do desempenho e resultado financeiro', url: '/reuniao', icon: PieChart, color: 'text-emerald-500', synonyms: ['dre', 'grafico', 'performance', 'resultado', 'graficos'] },
    { id: 'nav_finance_marketplaces', title: 'Conciliação de Marketplaces', subtitle: 'Extrator e conciliação de custos por marketplace', url: '/financeiro/marketplaces', icon: Store, color: 'text-emerald-500', synonyms: ['marketplaces', 'conciliação', 'extrator', 'custos', 'taxas'] },
    { id: 'nav_tasks', title: 'Tarefas', subtitle: 'Quadro de tarefas e projetos', url: '/tarefas', icon: ListTodo, color: 'text-amber-500', synonyms: ['tarefas', 'tasks', 'projetos', 'to do'] },
    { id: 'nav_settings', title: 'Configurações', subtitle: 'Preferências e contas do Pareto', url: '/configuracoes', icon: Settings, color: 'text-slate-500', synonyms: ['configurações', 'settings', 'ajustes'] },
    
    // Abas Compras
    { id: 'tab_purchases_ops', title: 'Operações (Aba)', subtitle: 'Exportação e Compras', url: '/compras', icon: Container, color: 'text-blue-400', synonyms: ['operações', 'ops'] },
    { id: 'tab_purchases_taxes', title: 'Impostos (Aba)', subtitle: 'Exportação e Compras', url: '/compras?tab=taxes', icon: FileText, color: 'text-blue-400', synonyms: ['impostos', 'taxes', 'tributos'] },
    { id: 'tab_purchases_catalog', title: 'Catálogo (Aba)', subtitle: 'Exportação e Compras', url: '/compras?tab=catalog', icon: Package, color: 'text-blue-400', synonyms: ['catálogo', 'catalog', 'fornecedores'] },
    
    // Abas Configurações
    { id: 'tab_settings_general', title: 'Informações Gerais (Aba)', subtitle: 'Configurações', url: '/configuracoes?tab=geral', icon: Settings, color: 'text-slate-400', synonyms: ['geral'] },
    { id: 'tab_settings_profile', title: 'Meu Perfil (Aba)', subtitle: 'Configurações', url: '/configuracoes?tab=perfil', icon: Settings, color: 'text-slate-400', synonyms: ['perfil', 'perfil', 'conta'] },
    { id: 'tab_settings_team', title: 'Equipe (Aba)', subtitle: 'Configurações', url: '/configuracoes?tab=usuarios-equipes', icon: Settings, color: 'text-slate-400', synonyms: ['equipe', 'team', 'usuários', 'membros'] },
]

const QUICK_ACTIONS = [
    { id: 'action_new_sale', title: 'Criar nova venda', subtitle: 'Ação Rápida', icon: Zap, color: 'text-amber-500', action: () => alert('Criar venda em breve!') },
    { id: 'action_toggle_theme', title: 'Alternar Tema', subtitle: 'Ação Rápida', icon: Settings, color: 'text-slate-500', action: () => { document.documentElement.classList.toggle('dark') } },
]

export function CommandPalette() {
    const { isOpen, setOpen, toggle } = useCommandPalette()
    const { currentUser, updateProfile } = useUserContext()
    
    const [mounted, setMounted] = React.useState(false)
    const [query, setQuery] = React.useState("")
    const [results, setResults] = React.useState<SearchResult[]>([])
    const [loading, setLoading] = React.useState(false)
    const [recentPages, setRecentPages] = React.useState<string[]>([])
    const paletteRef = React.useRef<HTMLDivElement>(null)

    const router = useRouter()

    React.useEffect(() => {
        setMounted(true)
        const savedRecent = localStorage.getItem('pareto_recent_pages')
        if (savedRecent) {
            try {
                setRecentPages(JSON.parse(savedRecent))
            } catch(e) {}
        }
    }, [])

    // Clear query when closing
    React.useEffect(() => {
        if (!isOpen) {
            setQuery("")
            setResults([])
        }
    }, [isOpen])

    // ESC to close
    React.useEffect(() => {
        if (!isOpen) return
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault()
                setOpen(false)
            }
        }
        document.addEventListener("keydown", handleEsc)
        return () => document.removeEventListener("keydown", handleEsc)
    }, [isOpen, setOpen])

    // Click outside to close
    React.useEffect(() => {
        if (!isOpen) return
        const handleClickOutside = (e: MouseEvent) => {
            if (paletteRef.current && !paletteRef.current.contains(e.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [isOpen, setOpen])

    React.useEffect(() => {
        if (!query || query.length < 2) {
            setResults([])
            return
        }

        const timer = setTimeout(async () => {
            setLoading(true)
            try {
                const res = await axios.get<{ results: SearchResult[] }>(`http://localhost:8000/api/v1/search?q=${encodeURIComponent(query)}`)
                setResults(res.data.results)
            } catch (err) {
                console.error("Search failed:", err)
            } finally {
                setLoading(false)
            }
        }, 300)

        return () => clearTimeout(timer)
    }, [query])

    const trackRecentPage = (id: string) => {
        let updated = [id, ...recentPages.filter(r => r !== id)].slice(0, 5)
        setRecentPages(updated)
        localStorage.setItem('pareto_recent_pages', JSON.stringify(updated))
    }

    const runCommand = React.useCallback((command: () => unknown, pageId?: string) => {
        if (pageId) trackRecentPage(pageId)
        setOpen(false)
        command()
    }, [setOpen, recentPages])

    const toggleFavorite = async (id: string) => {
        if (!currentUser || !updateProfile) return;
        const favs = currentUser.favoritePages || []
        const newFavs = favs.includes(id) ? favs.filter(f => f !== id) : [...favs, id]
        await updateProfile(currentUser.id, { favoritePages: newFavs })
    }

    const operations = results.filter(r => r.type === "operation")
    const containers = results.filter(r => r.type === "container")
    const tasks = results.filter(r => r.type === "task")
    const products = results.filter(r => r.type === "product")
    const sales = results.filter(r => r.type === "sale")

    // Filter static pages
    const filteredPages = query 
        ? STATIC_PAGES.filter(p => {
            const searchLower = query.toLowerCase()
            return p.title.toLowerCase().includes(searchLower) || 
                   p.subtitle.toLowerCase().includes(searchLower) ||
                   p.synonyms?.some(syn => syn.includes(searchLower))
        })
        : []

    // Zero State logic
    const favoritePagesList = STATIC_PAGES.filter(p => currentUser?.favoritePages?.includes(p.id))
    const recentPagesList = STATIC_PAGES.filter(p => recentPages.includes(p.id) && !currentUser?.favoritePages?.includes(p.id))

    if (!mounted) {
        return null
    }

    return (
        <div ref={paletteRef} className="flex flex-col h-full overflow-hidden">
                <Command
                    shouldFilter={false}
                    className="[&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.1em] [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:mb-2"
                >
                    <div className="relative border-b border-slate-100 dark:border-white/[0.04]">
                        <CommandInput
                            placeholder="Pesquisar..."
                            value={query}
                            onValueChange={setQuery}
                            autoFocus
                            className="h-12 text-sm placeholder:text-slate-400 font-medium text-slate-800 dark:text-slate-100 border-none pr-12"
                        />
                        <button
                            onClick={() => setOpen(false)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 flex h-5 items-center justify-center rounded border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.04] px-1.5 text-[9px] font-mono font-bold text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
                        >
                            ESC
                        </button>
                    </div>

                    <CommandList className="flex-1 overflow-y-auto p-2">
                        {query.length > 0 && results.length === 0 && filteredPages.length === 0 && (
                            <CommandEmpty className="py-10 text-center">
                                {loading ? (
                                    <div className="flex flex-col items-center gap-3">
                                        <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
                                        <p className="text-sm text-slate-400">Consultando base de dados...</p>
                                    </div>
                                ) : (
                                    <div className="flex flex-col items-center gap-3">
                                        <div className="h-12 w-12 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center">
                                            <Search className="h-5 w-5 text-slate-300" />
                                        </div>
                                        <p className="text-sm font-medium text-slate-500">Nenhum resultado para "{query}"</p>
                                    </div>
                                )}
                            </CommandEmpty>
                        )}

                        {/* ZERO STATE (Query Empty) */}
                        {!query && (
                            <>
                                {favoritePagesList.length > 0 && (
                                    <CommandGroup heading="Páginas Favoritas" className="mb-4">
                                        {favoritePagesList.map(page => {
                                            const Icon = page.icon
                                            return (
                                                <CommandItem
                                                    key={`fav_${page.id}`}
                                                    value={page.id}
                                                    onSelect={() => runCommand(() => router.push(page.url), page.id)}
                                                    className="group flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors relative pr-10"
                                                >
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                        <Icon className={`h-4 w-4 ${page.color}`} />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{page.title}</span>
                                                        <span className="text-[11px] text-slate-400">{page.subtitle}</span>
                                                    </div>
                                                    <div 
                                                        className="absolute right-3 p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 z-10 text-amber-400 cursor-pointer"
                                                        onClick={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                            toggleFavorite(page.id)
                                                        }}
                                                        onPointerDown={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                        }}
                                                        onPointerUp={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                        }}
                                                    >
                                                        <Star className="h-4 w-4 fill-current" />
                                                    </div>
                                                </CommandItem>
                                            )
                                        })}
                                    </CommandGroup>
                                )}

                                {recentPagesList.length > 0 && (
                                    <CommandGroup heading="Histórico Recente" className="mb-4">
                                        {recentPagesList.map(page => {
                                            const Icon = page.icon
                                            const isFav = currentUser?.favoritePages?.includes(page.id)
                                            return (
                                                <CommandItem
                                                    key={`rec_${page.id}`}
                                                    value={page.id}
                                                    onSelect={() => runCommand(() => router.push(page.url), page.id)}
                                                    className="group flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors relative pr-10"
                                                >
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-50 dark:bg-slate-800 text-slate-500">
                                                        <History className="h-4 w-4" />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{page.title}</span>
                                                        <span className="text-[11px] text-slate-400">{page.url}</span>
                                                    </div>
                                                    <div 
                                                        className={`absolute right-3 p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 z-10 cursor-pointer opacity-0 group-hover:opacity-100 transition-opacity ${isFav ? 'text-amber-400' : 'text-slate-300'}`}
                                                        onClick={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                            toggleFavorite(page.id)
                                                        }}
                                                        onPointerDown={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                        }}
                                                        onPointerUp={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                        }}
                                                    >
                                                        <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                                                    </div>
                                                </CommandItem>
                                            )
                                        })}
                                    </CommandGroup>
                                )}

                                <CommandGroup heading="Ações Rápidas" className="mb-4">
                                    {QUICK_ACTIONS.map(action => {
                                        const Icon = action.icon
                                        return (
                                            <CommandItem
                                                key={action.id}
                                                value={action.id}
                                                onSelect={() => runCommand(action.action)}
                                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                            >
                                                <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                    <Icon className={`h-4 w-4 ${action.color}`} />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{action.title}</span>
                                                    <span className="text-[11px] text-slate-400">{action.subtitle}</span>
                                                </div>
                                            </CommandItem>
                                        )
                                    })}
                                </CommandGroup>
                            </>
                        )}

                        {/* SEARCH STATE */}
                        {query && (
                            <>
                                {filteredPages.length > 0 && (
                                    <CommandGroup heading="Páginas Encontradas" className="mb-4">
                                        {filteredPages.map(page => {
                                            const Icon = page.icon
                                            const isFav = currentUser?.favoritePages?.includes(page.id)
                                            return (
                                                <CommandItem
                                                    key={`search_${page.id}`}
                                                    value={page.id}
                                                    onSelect={() => runCommand(() => router.push(page.url), page.id)}
                                                    className="group flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors relative pr-10"
                                                >
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
                                                        <Icon className={`h-4 w-4 ${page.color}`} />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{page.title}</span>
                                                        <span className="text-[11px] text-slate-400">{page.subtitle}</span>
                                                    </div>
                                                    <div 
                                                        className={`absolute right-3 p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 z-10 cursor-pointer ${isFav ? 'text-amber-400 opacity-100' : 'text-slate-300 opacity-0 group-hover:opacity-100'} transition-opacity`}
                                                        onClick={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                            toggleFavorite(page.id)
                                                        }}
                                                        onPointerDown={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                        }}
                                                        onPointerUp={(e) => {
                                                            e.preventDefault()
                                                            e.stopPropagation()
                                                        }}
                                                    >
                                                        <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                                                    </div>
                                                </CommandItem>
                                            )
                                        })}
                                    </CommandGroup>
                                )}

                                {operations.length > 0 && (
                                    <CommandGroup heading="Operações Ativas" className="mb-4">
                                        {operations.map(op => (
                                            <CommandItem
                                                key={op.id}
                                                value={op.id}
                                                onSelect={() => runCommand(() => router.push(op.url))}
                                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                            >
                                                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50/50 dark:bg-blue-900/20 text-blue-600">
                                                    <Search className="h-4 w-4" />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{op.title}</span>
                                                    <span className="text-[11px] text-blue-500/80 font-medium lowercase italic">{op.subtitle}</span>
                                                </div>
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                )}

                                {containers.length > 0 && (
                                    <CommandGroup heading="Logística e Contêineres" className="mb-4">
                                        {containers.map(ct => (
                                            <CommandItem
                                                key={ct.id}
                                                value={ct.id}
                                                onSelect={() => runCommand(() => router.push(ct.url))}
                                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                            >
                                                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50/50 dark:bg-emerald-900/20 text-emerald-600">
                                                    <Container className="h-4 w-4" />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{ct.title}</span>
                                                    <span className="text-[11px] text-emerald-600/80 font-medium">Equipamento de Carga</span>
                                                </div>
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                )}

                                {tasks.length > 0 && (
                                    <CommandGroup heading="Minhas Tarefas" className="mb-4">
                                        {tasks.map(tk => (
                                            <CommandItem
                                                key={tk.id}
                                                value={tk.id}
                                                onSelect={() => runCommand(() => router.push(tk.url))}
                                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                            >
                                                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50/50 dark:bg-amber-900/20 text-amber-600">
                                                    <ListTodo className="h-4 w-4" />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{tk.title}</span>
                                                    <span className="text-[11px] text-amber-600/80 font-medium">Status: {tk.subtitle}</span>
                                                </div>
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                )}
                                {products.length > 0 && (
                                    <CommandGroup heading="Produtos (Estoque)" className="mb-4">
                                        {products.map(p => (
                                            <CommandItem
                                                key={p.id}
                                                value={p.id}
                                                onSelect={() => runCommand(() => router.push(p.url))}
                                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                            >
                                                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-purple-50/50 dark:bg-purple-900/20 text-purple-600">
                                                    <Package className="h-4 w-4" />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{p.title}</span>
                                                    <span className="text-[11px] text-purple-600/80 font-medium">{p.subtitle}</span>
                                                </div>
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                )}

                                {sales.length > 0 && (
                                    <CommandGroup heading="Vendas / Pedidos" className="mb-4">
                                        {sales.map(s => (
                                            <CommandItem
                                                key={s.id}
                                                value={s.id}
                                                onSelect={() => runCommand(() => router.push(s.url))}
                                                className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-slate-50 aria-selected:bg-slate-50 dark:hover:bg-slate-800/50 dark:aria-selected:bg-slate-800/50 cursor-pointer transition-colors"
                                            >
                                                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-50/50 dark:bg-indigo-900/20 text-indigo-600">
                                                    <ShoppingCart className="h-4 w-4" />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{s.title}</span>
                                                    <span className="text-[11px] text-indigo-600/80 font-medium">{s.subtitle}</span>
                                                </div>
                                            </CommandItem>
                                        ))}
                                    </CommandGroup>
                                )}
                            </>
                        )}
                    </CommandList>

                    <div className="flex items-center justify-between px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1">
                                <kbd className="px-1 py-0.5 text-[9px] font-mono font-bold bg-white dark:bg-slate-800 border rounded shadow-sm text-slate-500">↵</kbd>
                                <kbd className="px-1 py-0.5 text-[9px] font-mono font-bold bg-white dark:bg-slate-800 border rounded shadow-sm text-slate-500">↑↓</kbd>
                                <kbd className="px-1 py-0.5 text-[9px] font-mono font-bold bg-white dark:bg-slate-800 border rounded shadow-sm text-slate-500">ESC</kbd>
                            </div>
                        </div>
                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Pareto</span>
                    </div>
                </Command>
        </div>
    )
}
