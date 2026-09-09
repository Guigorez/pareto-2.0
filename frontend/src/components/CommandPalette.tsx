"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import {
    Search,
    Settings,
    Container,
    LayoutDashboard,
    Loader2,
    Package,
    ShoppingCart,
    FileText,
    Star,
    History,
    Zap,
} from "lucide-react"

import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog"

import axios from "axios"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"
import { useUserContext } from "@/context/UserContext"
import { useRBAC } from "@/hooks/useRBAC"
import { flattenNavigationItems, NAVIGATION_GROUPS } from "@/config/navigation"
import type { PermissionResource } from "@/config/permissions"
import { cn } from "@/lib/utils"

type SearchResult = {
    id: string
    type: "operation" | "container" | "task" | "product" | "sale"
    title: string
    subtitle: string
    url: string
}

type StaticPage = {
    id: string
    title: string
    subtitle: string
    url: string
    icon: React.ComponentType<{ className?: string }>
    color: string
    synonyms?: string[]
    permission?: PermissionResource
}

const CANONICAL_NAVIGATION_PAGES: StaticPage[] = flattenNavigationItems(NAVIGATION_GROUPS).map((item) => ({
    id: item.id ?? `nav_${item.href?.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}`,
    title: item.label,
    subtitle: item.description ?? 'Abrir módulo',
    url: item.href!,
    icon: item.icon ?? LayoutDashboard,
    color: item.color ?? 'text-slate-500',
    synonyms: item.synonyms,
    permission: item.permission,
}))

const ADDITIONAL_STATIC_PAGES: StaticPage[] = [
    // Abas Compras
    { id: 'tab_purchases_ops', title: 'Operações (Aba)', subtitle: 'Importações', url: '/compras', icon: Container, color: 'text-blue-400', synonyms: ['operações', 'ops'], permission: 'Compras / Importação' },
    { id: 'tab_purchases_taxes', title: 'Impostos (Aba)', subtitle: 'Importações', url: '/compras?tab=taxes', icon: FileText, color: 'text-blue-400', synonyms: ['impostos', 'taxes', 'tributos'], permission: 'Compras / Importação' },
    { id: 'tab_purchases_catalog', title: 'Catálogo (Aba)', subtitle: 'Importações', url: '/compras?tab=catalog', icon: Package, color: 'text-blue-400', synonyms: ['catálogo', 'catalog', 'fornecedores'], permission: 'Compras / Importação' },
    
    // Abas Configurações
    { id: 'tab_settings_profile', title: 'Meu Perfil (Aba)', subtitle: 'Administração', url: '/configuracoes?tab=perfil', icon: Settings, color: 'text-slate-400', synonyms: ['perfil', 'conta'], permission: 'Sistema / Configuração' },
]

const STATIC_PAGES: StaticPage[] = [...CANONICAL_NAVIGATION_PAGES, ...ADDITIONAL_STATIC_PAGES]

const QUICK_ACTIONS = [
    { id: 'action_new_sale', title: 'Criar nova venda', subtitle: 'Ação Rápida', icon: Zap, color: 'text-amber-500', action: () => alert('Criar venda em breve!') },
    { id: 'action_toggle_theme', title: 'Alternar Tema', subtitle: 'Ação Rápida', icon: Settings, color: 'text-slate-500', action: () => { document.documentElement.classList.toggle('dark') } },
]

function CommandPaletteItem({
    id,
    value,
    onSelect,
    onHover,
    isActive,
    children,
    className,
}: {
    id: string
    value: string
    onSelect: () => void
    onHover: () => void
    isActive: boolean
    children: React.ReactNode
    className?: string
}) {
    return (
        <CommandItem
            key={id}
            value={value}
            onSelect={onSelect}
            onMouseEnter={onHover}
            className={cn(
                "relative group flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer select-none transition-colors z-10",
                isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                className
            )}
        >
            {isActive && (
                <motion.div
                    layoutId="command-palette-active-pill"
                    className="absolute inset-0 rounded-xl bg-primary/10 dark:bg-primary/20 border border-primary/20 -z-10 pointer-events-none"
                    transition={{ type: "spring", stiffness: 500, damping: 36 }}
                />
            )}
            {children}
        </CommandItem>
    )
}

export function CommandPalette() {
    const { isOpen, setOpen } = useCommandPalette()
    const { currentUser, updateProfile } = useUserContext()
    const { hasPermission } = useRBAC()
    
    const [mounted, setMounted] = React.useState(false)
    const [query, setQuery] = React.useState("")
    const [results, setResults] = React.useState<SearchResult[]>([])
    const [loading, setLoading] = React.useState(false)
    const [recentPages, setRecentPages] = React.useState<string[]>([])
    const [activeItemId, setActiveItemId] = React.useState<string | null>(null)
    const paletteRef = React.useRef<HTMLDivElement>(null)

    const router = useRouter()

    React.useEffect(() => {
        setMounted(true)
        const savedRecent = localStorage.getItem('pareto_recent_pages')
        if (savedRecent) {
            try {
                setRecentPages(JSON.parse(savedRecent))
            } catch (e) {
                console.error("Failed to parse recent pages:", e)
            }
        }
    }, [])

    // Clear query when closing
    React.useEffect(() => {
        if (!isOpen) {
            setQuery("")
            setResults([])
            setActiveItemId(null)
        }
    }, [isOpen])

    React.useEffect(() => {
        if (!query || query.length < 2) {
            setResults([])
            return
        }

        const timer = setTimeout(async () => {
            setLoading(true)
            try {
                const res = await axios.get<{ results: SearchResult[] }>(`http://localhost:8000/api/v1/search?q=${encodeURIComponent(query)}`)
                setResults(res.data.results.filter((result) => result.type !== "task"))
            } catch (err) {
                console.error("Search failed:", err)
            } finally {
                setLoading(false)
            }
        }, 300)

        return () => clearTimeout(timer)
    }, [query])

    const trackRecentPage = React.useCallback((id: string) => {
        setRecentPages((current) => {
            const updated = [id, ...current.filter((recentId) => recentId !== id)].slice(0, 5)
            localStorage.setItem('pareto_recent_pages', JSON.stringify(updated))
            return updated
        })
    }, [])

    const runCommand = React.useCallback((command: () => unknown, pageId?: string) => {
        if (pageId) trackRecentPage(pageId)
        setOpen(false)
        command()
    }, [setOpen, trackRecentPage])

    const toggleFavorite = async (id: string) => {
        if (!currentUser || !updateProfile) return;
        const favs = currentUser.favoritePages || []
        const newFavs = favs.includes(id) ? favs.filter(f => f !== id) : [...favs, id]
        await updateProfile(currentUser.id, { favoritePages: newFavs })
    }

    const operations = results.filter(r => r.type === "operation")
    const containers = results.filter(r => r.type === "container")
    const products = results.filter(r => r.type === "product")
    const sales = results.filter(r => r.type === "sale")

    // Keep search, favorites and recent pages aligned with the same access
    // decisions used by the desktop and mobile navigation shells.
    const permittedPages = React.useMemo(
        () => STATIC_PAGES.filter((page) => !page.permission || hasPermission(page.permission)),
        [hasPermission],
    )

    // Filter static pages
    const filteredPages = query 
        ? permittedPages.filter(p => {
            const searchLower = query.toLowerCase()
            return p.title.toLowerCase().includes(searchLower) || 
                   p.subtitle.toLowerCase().includes(searchLower) ||
                   p.synonyms?.some(syn => syn.includes(searchLower))
        })
        : []

    // Zero State logic
    const favoritePagesList = permittedPages.filter(p => currentUser?.favoritePages?.includes(p.id))
    const recentPagesList = permittedPages.filter(p => recentPages.includes(p.id) && !currentUser?.favoritePages?.includes(p.id))

    if (!mounted) {
        return null
    }

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent className="overflow-hidden p-0 max-w-2xl border border-border shadow-2xl rounded-2xl bg-card">
                <DialogHeader className="sr-only">
                    <DialogTitle>Paleta de Comandos</DialogTitle>
                    <DialogDescription>Navegue rapidamente pelos módulos e ações do Pareto</DialogDescription>
                </DialogHeader>

                <div ref={paletteRef} className="flex flex-col h-[480px] max-h-[85vh] overflow-hidden">
                    <Command
                        shouldFilter={false}
                        className="h-full flex flex-col [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.1em] [&_[cmdk-group-heading]]:text-slate-400 [&_[cmdk-group-heading]]:mb-2"
                    >
                        <div className="relative border-b border-border/80">
                            <CommandInput
                                placeholder="Pesquisar módulo, ação ou SKU..."
                                value={query}
                                onValueChange={setQuery}
                                autoFocus
                                className="h-12 text-sm placeholder:text-muted-foreground font-medium text-foreground border-none pr-12"
                            />
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 flex h-5 items-center justify-center rounded border border-border bg-muted/50 px-1.5 text-[9px] font-mono font-bold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                            >
                                ESC
                            </button>
                        </div>

                        <CommandList className="flex-1 overflow-y-auto p-2">
                            {query.length > 0 && results.length === 0 && filteredPages.length === 0 && (
                                <CommandEmpty className="py-10 text-center">
                                    {loading ? (
                                        <div className="flex flex-col items-center gap-3">
                                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                                            <p className="text-sm text-muted-foreground">Consultando base de dados...</p>
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center gap-3">
                                            <div className="h-12 w-12 bg-muted rounded-full flex items-center justify-center">
                                                <Search className="h-5 w-5 text-muted-foreground" />
                                            </div>
                                            <p className="text-sm font-medium text-muted-foreground">Nenhum resultado para "{query}"</p>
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
                                                const itemId = `fav_${page.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={page.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(page.url), page.id)}
                                                        className="pr-10"
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background shadow-2xs">
                                                            <Icon className={`h-4 w-4 ${page.color}`} />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{page.title}</span>
                                                            <span className="text-[11px] text-muted-foreground">{page.subtitle}</span>
                                                        </div>
                                                        <div 
                                                            className="absolute right-3 p-1 rounded hover:bg-muted z-10 text-amber-400 cursor-pointer"
                                                            onClick={(e) => {
                                                                e.preventDefault()
                                                                e.stopPropagation()
                                                                toggleFavorite(page.id)
                                                            }}
                                                            onPointerDown={(e) => {
                                                                e.preventDefault()
                                                                e.stopPropagation()
                                                            }}
                                                        >
                                                            <Star className="h-4 w-4 fill-current" />
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}

                                    {recentPagesList.length > 0 && (
                                        <CommandGroup heading="Histórico Recente" className="mb-4">
                                            {recentPagesList.map(page => {
                                                const isFav = currentUser?.favoritePages?.includes(page.id)
                                                const itemId = `rec_${page.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={page.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(page.url), page.id)}
                                                        className="pr-10"
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                                            <History className="h-4 w-4" />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{page.title}</span>
                                                            <span className="text-[11px] text-muted-foreground">{page.url}</span>
                                                        </div>
                                                        <div 
                                                            className={`absolute right-3 p-1 rounded hover:bg-muted z-10 cursor-pointer ${isFav ? 'text-amber-400' : 'text-muted-foreground/40'} opacity-0 group-hover:opacity-100 transition-opacity`}
                                                            onClick={(e) => {
                                                                e.preventDefault()
                                                                e.stopPropagation()
                                                                toggleFavorite(page.id)
                                                            }}
                                                            onPointerDown={(e) => {
                                                                e.preventDefault()
                                                                e.stopPropagation()
                                                            }}
                                                        >
                                                            <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}

                                    <CommandGroup heading="Ações Rápidas" className="mb-4">
                                        {QUICK_ACTIONS.map(action => {
                                            const Icon = action.icon
                                            const itemId = `act_${action.id}`
                                            return (
                                                <CommandPaletteItem
                                                    key={itemId}
                                                    id={itemId}
                                                    value={action.id}
                                                    isActive={activeItemId === itemId}
                                                    onHover={() => setActiveItemId(itemId)}
                                                    onSelect={() => runCommand(action.action)}
                                                >
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background shadow-2xs">
                                                        <Icon className={`h-4 w-4 ${action.color}`} />
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="text-sm font-semibold text-foreground">{action.title}</span>
                                                        <span className="text-[11px] text-muted-foreground">{action.subtitle}</span>
                                                    </div>
                                                </CommandPaletteItem>
                                            )
                                        })}
                                    </CommandGroup>
                                </>
                            )}

                            {/* QUERY RESULTS */}
                            {query && (
                                <>
                                    {filteredPages.length > 0 && (
                                        <CommandGroup heading="Módulos e Telas" className="mb-4">
                                            {filteredPages.map(page => {
                                                const Icon = page.icon
                                                const isFav = currentUser?.favoritePages?.includes(page.id)
                                                const itemId = `page_${page.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={page.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(page.url), page.id)}
                                                        className="pr-10"
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background shadow-2xs">
                                                            <Icon className={`h-4 w-4 ${page.color}`} />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{page.title}</span>
                                                            <span className="text-[11px] text-muted-foreground">{page.subtitle}</span>
                                                        </div>
                                                        <div 
                                                            className={`absolute right-3 p-1 rounded hover:bg-muted z-10 cursor-pointer ${isFav ? 'text-amber-400 opacity-100' : 'text-muted-foreground/40 opacity-0 group-hover:opacity-100'} transition-opacity`}
                                                            onClick={(e) => {
                                                                e.preventDefault()
                                                                e.stopPropagation()
                                                                toggleFavorite(page.id)
                                                            }}
                                                            onPointerDown={(e) => {
                                                                e.preventDefault()
                                                                e.stopPropagation()
                                                            }}
                                                        >
                                                            <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}

                                    {operations.length > 0 && (
                                        <CommandGroup heading="Operações Ativas" className="mb-4">
                                            {operations.map(op => {
                                                const itemId = `op_${op.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={op.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(op.url))}
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50/50 dark:bg-blue-900/20 text-blue-600">
                                                            <Search className="h-4 w-4" />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{op.title}</span>
                                                            <span className="text-[11px] text-blue-500/80 font-medium lowercase italic">{op.subtitle}</span>
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}

                                    {containers.length > 0 && (
                                        <CommandGroup heading="Logística e Contêineres" className="mb-4">
                                            {containers.map(ct => {
                                                const itemId = `ct_${ct.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={ct.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(ct.url))}
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50/50 dark:bg-emerald-900/20 text-emerald-600">
                                                            <Container className="h-4 w-4" />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{ct.title}</span>
                                                            <span className="text-[11px] text-emerald-600/80 font-medium">Equipamento de Carga</span>
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}

                                    {products.length > 0 && (
                                        <CommandGroup heading="Produtos (Estoque)" className="mb-4">
                                            {products.map(p => {
                                                const itemId = `p_${p.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={p.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(p.url))}
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-purple-50/50 dark:bg-purple-900/20 text-purple-600">
                                                            <Package className="h-4 w-4" />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{p.title}</span>
                                                            <span className="text-[11px] text-purple-600/80 font-medium">{p.subtitle}</span>
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}

                                    {sales.length > 0 && (
                                        <CommandGroup heading="Vendas / Pedidos" className="mb-4">
                                            {sales.map(s => {
                                                const itemId = `s_${s.id}`
                                                return (
                                                    <CommandPaletteItem
                                                        key={itemId}
                                                        id={itemId}
                                                        value={s.id}
                                                        isActive={activeItemId === itemId}
                                                        onHover={() => setActiveItemId(itemId)}
                                                        onSelect={() => runCommand(() => router.push(s.url))}
                                                    >
                                                        <div className="flex h-8 w-8 items-center justify-center rounded-md bg-indigo-50/50 dark:bg-indigo-900/20 text-indigo-600">
                                                            <ShoppingCart className="h-4 w-4" />
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="text-sm font-semibold text-foreground">{s.title}</span>
                                                            <span className="text-[11px] text-indigo-600/80 font-medium">{s.subtitle}</span>
                                                        </div>
                                                    </CommandPaletteItem>
                                                )
                                            })}
                                        </CommandGroup>
                                    )}
                                </>
                            )}
                        </CommandList>

                        <div className="flex items-center justify-between px-3 py-2 border-t border-border/80 bg-muted/20">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-1">
                                    <kbd className="px-1 py-0.5 text-[9px] font-mono font-bold bg-background border border-border rounded shadow-2xs text-muted-foreground">↵</kbd>
                                    <kbd className="px-1 py-0.5 text-[9px] font-mono font-bold bg-background border border-border rounded shadow-2xs text-muted-foreground">↑↓</kbd>
                                    <kbd className="px-1 py-0.5 text-[9px] font-mono font-bold bg-background border border-border rounded shadow-2xs text-muted-foreground">ESC</kbd>
                                </div>
                            </div>
                            <span className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest">Pareto</span>
                        </div>
                    </Command>
                </div>
            </DialogContent>
        </Dialog>
    )
}
