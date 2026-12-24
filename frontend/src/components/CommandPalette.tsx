"use client"
import { BareButton } from "@/components/ui/button"

import * as React from "react"
import axios from "axios"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import {
    ArrowDown,
    ArrowUp,
    Container,
    CornerDownLeft,
    DollarSign,
    History,
    Layers,
    LayoutDashboard,
    Package,
    Search,
    Settings,
    Ship,
    ShoppingCart,
    Star,
    SunMoon,
    User,
    X,
} from "lucide-react"

import api from "@/services/api"
import { cn } from "@/lib/utils"
import { useRBAC } from "@/hooks/useRBAC"
import { useMediaQuery } from "@/hooks/use-media-query"
import { mobileWorkspaceLinks } from "@/config/mobile-navigation"
import { useUserContext } from "@/context/UserContext"
import { useCommandPalette } from "@/providers/CommandPaletteProvider"
import { PERMISSIONS, type PermissionResource } from "@/config/permissions"
import {
    NAVIGATION_GROUPS,
    filterBetaNavigation,
    flattenNavigationItems,
    type NavigationItem,
} from "@/config/navigation"
import {
    type CommandFilterScope,
    getCommandScopeLabel,
    matchesSearchQuery,
    nextCommandScope,
    normalizeSearchResultUrl,
    splitHighlightSegments,
} from "@/lib/command-palette-utils"
import { Spinner } from "@/components/ui/spinner"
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
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true"
const RECENT_PAGES_STORAGE_KEY = "pareto_recent_pages"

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
    synonyms?: string[]
    permission?: PermissionResource
}

type QuickAction = {
    id: string
    title: string
    subtitle: string
    synonyms?: string[]
    icon: React.ComponentType<{ className?: string }>
    action: () => void
}

type SearchSnapshot = {
    query: string
    results: SearchResult[]
    error: boolean
}

const CANONICAL_NAVIGATION_GROUPS = IS_BETA
    ? filterBetaNavigation(NAVIGATION_GROUPS)
    : NAVIGATION_GROUPS

const navigationPage = (item: NavigationItem): StaticPage => ({
    id:
        item.id ??
        `nav_${item.href?.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "")}`,
    title: item.label,
    subtitle: item.description ?? "Abrir módulo",
    url: item.href!,
    icon: item.icon ?? LayoutDashboard,
    synonyms: item.synonyms,
    permission: item.permission,
})

const CANONICAL_NAVIGATION_PAGES = flattenNavigationItems(CANONICAL_NAVIGATION_GROUPS).map(navigationPage)
const MOBILE_WORKSPACES = mobileWorkspaceLinks(CANONICAL_NAVIGATION_GROUPS).map(navigationPage)

const ADDITIONAL_STATIC_PAGES: StaticPage[] = [
    {
        id: "tab_settings_profile",
        title: "Meu Perfil",
        subtitle: "Conta pessoal",
        url: "/configuracoes?tab=perfil",
        icon: User,
        synonyms: ["perfil", "conta", "minha conta", "avatar"],
    },
    {
        id: "tab_settings_finance",
        title: "Taxas & Marketplaces",
        subtitle: "Configurações",
        url: "/configuracoes?tab=financeiro",
        icon: DollarSign,
        synonyms: ["taxas", "comissões", "marketplaces", "tarifas"],
        permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
    },
    {
        id: "tab_settings_import",
        title: "Importação & CBM",
        subtitle: "Configurações",
        url: "/configuracoes?tab=importacao",
        icon: Ship,
        synonyms: ["cbm", "contêiner", "cubagem", "parâmetros de importação"],
        permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
    },
    {
        id: "tab_settings_modules",
        title: "Módulos do ERP",
        subtitle: "Configurações",
        url: "/configuracoes?tab=modulos",
        icon: Layers,
        synonyms: ["módulos", "recursos", "features", "habilitar"],
        permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
    },
]

const STATIC_PAGES: StaticPage[] = [
    ...CANONICAL_NAVIGATION_PAGES,
    ...ADDITIONAL_STATIC_PAGES,
]

/**
 * Routes that require a permission, longest prefix first. Every palette entry
 * (navigation page, favorite, recent or backend record) is resolved through
 * this list so nothing the effective RBAC denies can be offered or opened.
 */
const RESTRICTED_ROUTES: { base: string; permission: PermissionResource }[] =
    CANONICAL_NAVIGATION_PAGES.flatMap((page) =>
        page.permission
            ? [{ base: page.url.split(/[?#]/)[0], permission: page.permission }]
            : [],
    ).sort((a, b) => b.base.length - a.base.length)

const emptySubscribe = () => () => {}
function useIsMounted(): boolean {
    return React.useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false,
    )
}

function readRecentPagesFromStorage(): string[] {
    if (typeof window === "undefined") return []
    try {
        const raw = window.localStorage.getItem(RECENT_PAGES_STORAGE_KEY)
        if (!raw) return []
        const parsed: unknown = JSON.parse(raw)
        return Array.isArray(parsed)
            ? parsed.filter((entry): entry is string => typeof entry === "string")
            : []
    } catch {
        return []
    }
}

function Kbd({
    children,
    square = false,
    className,
}: {
    children: React.ReactNode
    square?: boolean
    className?: string
}) {
    return (
        <kbd
            className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-[#eae8ee] dark:border-[#3c384c] bg-[#f6f5fa] dark:bg-white/[0.06] font-sans text-[10.5px] font-medium text-[#736f7e] dark:text-[#b1abc0] shadow-[0_1px_0_rgba(0,0,0,0.04)] select-none",
                square ? "w-5 px-0" : "px-1.5",
                className,
            )}
        >
            {children}
        </kbd>
    )
}

function HighlightText({
    text,
    query,
    mono = false,
}: {
    text: string
    query: string
    mono?: boolean
}) {
    const trimmed = query.trim()

    if (!trimmed) {
        return (
            <span
                className={cn(
                    "text-[13px] font-medium text-[#24212e] dark:text-[#f1edf9] truncate",
                    mono && "font-mono text-[12.5px]",
                )}
            >
                {text}
            </span>
        )
    }

    const segments = splitHighlightSegments(text, trimmed)
    return (
        <span
            className={cn(
                "text-[13px] text-[#4b4757] dark:text-[#cfc9dd] truncate",
                mono && "font-mono text-[12.5px]",
            )}
        >
            {segments.map((segment, index) => (
                <span
                    key={index}
                    className={
                        segment.matched
                            ? "font-semibold text-[#24212e] dark:text-[#f1edf9]"
                            : "font-normal"
                    }
                >
                    {segment.text}
                </span>
            ))}
        </span>
    )
}

function CommandPaletteItem({
    value,
    onSelect,
    children,
    rightSlot,
}: {
    value: string
    onSelect: () => void
    children: React.ReactNode
    rightSlot?: React.ReactNode
}) {
    return (
        <CommandItem
            value={value}
            onSelect={onSelect}
            className="group flex items-center justify-between gap-3 px-2.5 py-2 rounded-[9px] cursor-pointer animate-in fade-in-0 slide-in-from-bottom-1 [animation-duration:200ms] [animation-timing-function:var(--ease-pareto-out)] motion-reduce:animate-none transition-[background-color,color,box-shadow,transform] duration-150 ease-[var(--ease-pareto-out)] motion-reduce:transition-none data-[selected=true]:bg-[#f4f0ff] dark:data-[selected=true]:bg-[#332c4a] data-[selected=true]:text-[#24212e] dark:data-[selected=true]:text-[#f1edf9] data-[selected=true]:shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_2px_rgba(104,66,194,0.12)] dark:data-[selected=true]:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_2px_8px_rgba(0,0,0,0.24)]"
        >
            <div className="flex items-center gap-2.5 min-w-0 flex-1 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.6] [&_svg]:text-[#8a8696] dark:[&_svg]:text-[#a099b4] group-data-[selected=true]:[&_svg]:text-[#6842c2] dark:group-data-[selected=true]:[&_svg]:text-[#c3aafa] [&_svg]:transition-colors [&_svg]:duration-150">
                {children}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
                {rightSlot}
                <span className="hidden group-data-[selected=true]:inline-flex items-center gap-1.5 text-[11.5px] font-normal text-[#8a8696] dark:text-[#a099b4]">
                    <span>Abrir</span>
                    <Kbd square className="bg-white dark:bg-white/[0.08]">
                        <CornerDownLeft className="size-2.5 stroke-[1.75] text-current" />
                    </Kbd>
                </span>
            </div>
        </CommandItem>
    )
}

function FavoriteToggleButton({
    isFavorite,
    onToggle,
}: {
    isFavorite: boolean
    onToggle: () => void
}) {
    return (
        <BareButton
            type="button"
            aria-label={isFavorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            title={isFavorite ? "Remover dos fixados" : "Fixar na barra lateral"}
            className={cn(
                "inline-flex size-6 items-center justify-center rounded-md transition-opacity cursor-pointer hover:bg-black/[0.05] dark:hover:bg-white/[0.08]",
                isFavorite
                    ? "text-amber-500 dark:text-amber-400 opacity-100"
                    : "text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 opacity-0 max-sm:opacity-100 [@media(hover:none)]:opacity-100 group-hover:opacity-100 group-data-[selected=true]:opacity-100 focus-visible:opacity-100",
            )}
            onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onToggle()
            }}
            onPointerDown={(e) => {
                e.preventDefault()
                e.stopPropagation()
            }}
        >
            <Star className={cn("size-3.5 text-current", isFavorite && "fill-current")} />
        </BareButton>
    )
}

function CommandPalettePanel({
    inputRef,
    recentPages,
    onTrackRecentPage,
    onClose,
}: {
    inputRef: React.RefObject<HTMLInputElement | null>
    recentPages: string[]
    onTrackRecentPage: (id: string) => void
    onClose: () => void
}) {
    const router = useRouter()
    const { resolvedTheme, setTheme } = useTheme()
    const { currentUser, updateProfile } = useUserContext()
    const { hasPermission } = useRBAC()
    const mobile = useMediaQuery("(max-width: 767px)")

    const [query, setQuery] = React.useState("")
    const [filterScope, setFilterScope] = React.useState<CommandFilterScope>("all")
    const [searchSnapshot, setSearchSnapshot] = React.useState<SearchSnapshot>({
        query: "",
        results: [],
        error: false,
    })

    const trimmedQuery = query.trim()
    const shouldFetchRecords =
        trimmedQuery.length >= 2 &&
        (filterScope === "all" || filterScope === "records")

    React.useEffect(() => {
        if (!shouldFetchRecords) {
            return
        }

        const controller = new AbortController()
        const timer = window.setTimeout(async () => {
            try {
                const res = await api.get<{ results: SearchResult[] }>("/search", {
                    params: { q: trimmedQuery },
                    signal: controller.signal,
                })
                if (controller.signal.aborted) return

                const normalized = (res.data?.results ?? [])
                    .filter((result) => result.type !== "task")
                    .map((result) => ({
                        ...result,
                        url: normalizeSearchResultUrl(result.url),
                    }))

                setSearchSnapshot({
                    query: trimmedQuery,
                    results: normalized,
                    error: false,
                })
            } catch (err) {
                if (axios.isCancel(err) || controller.signal.aborted) return
                setSearchSnapshot({
                    query: trimmedQuery,
                    results: [],
                    error: true,
                })
            }
        }, 220)

        return () => {
            window.clearTimeout(timer)
            controller.abort()
        }
    }, [shouldFetchRecords, trimmedQuery])

    const isSearchingRecords =
        shouldFetchRecords && searchSnapshot.query !== trimmedQuery
    const activeResults = React.useMemo(
        () => (shouldFetchRecords ? searchSnapshot.results : []),
        [shouldFetchRecords, searchSnapshot.results],
    )

    /**
     * RBAC guard for anything that opens a route: the canonical navigation tree
     * decides which permission each path needs.
     */
    const permittedRoute = React.useCallback(
        (rawUrl: string) => {
            const [pathname] = normalizeSearchResultUrl(rawUrl).split(/[?#]/)
            const match = RESTRICTED_ROUTES.find(
                (route) =>
                    pathname === route.base ||
                    pathname.startsWith(`${route.base}/`),
            )
            return match ? hasPermission(match.permission) : true
        },
        [hasPermission],
    )

    const permittedResults = React.useMemo(
        () => activeResults.filter((result) => permittedRoute(result.url)),
        [activeResults, permittedRoute],
    )
    const hasSearchError =
        shouldFetchRecords &&
        searchSnapshot.query === trimmedQuery &&
        searchSnapshot.error

    const runCommand = React.useCallback(
        (command: () => unknown, pageId?: string) => {
            if (pageId) onTrackRecentPage(pageId)
            onClose()
            command()
        },
        [onClose, onTrackRecentPage],
    )

    const toggleFavorite = React.useCallback(
        async (id: string) => {
            if (!currentUser || !updateProfile) return
            const favs = currentUser.favoritePages || []
            const newFavs = favs.includes(id)
                ? favs.filter((f) => f !== id)
                : [...favs, id]
            await updateProfile(currentUser.id, { favoritePages: newFavs })
        },
        [currentUser, updateProfile],
    )

    const operations = React.useMemo(
        () => permittedResults.filter((r) => r.type === "operation"),
        [permittedResults],
    )
    const containers = React.useMemo(
        () => permittedResults.filter((r) => r.type === "container"),
        [permittedResults],
    )
    const products = React.useMemo(
        () => permittedResults.filter((r) => r.type === "product"),
        [permittedResults],
    )
    const sales = React.useMemo(
        () => permittedResults.filter((r) => r.type === "sale"),
        [permittedResults],
    )

    const permittedPages = React.useMemo(
        () =>
            (mobile ? [...MOBILE_WORKSPACES, ...STATIC_PAGES] : STATIC_PAGES).filter(
                (page) => !page.permission || hasPermission(page.permission),
            ),
        [hasPermission, mobile],
    )

    const favoriteIds = React.useMemo(
        () => currentUser?.favoritePages ?? [],
        [currentUser?.favoritePages],
    )

    const favoritePagesList = React.useMemo(
        () => permittedPages.filter((p) => favoriteIds.includes(p.id)),
        [permittedPages, favoriteIds],
    )

    const recentPagesList = React.useMemo(
        () =>
            recentPages
                .map((id) => permittedPages.find((p) => p.id === id))
                .filter(
                    (p): p is StaticPage =>
                        Boolean(p && !favoriteIds.includes(p.id)),
                ),
        [recentPages, permittedPages, favoriteIds],
    )

    const fallbackQuickPages = React.useMemo(() => {
        if (favoritePagesList.length > 0 || recentPagesList.length > 0) return []
        return permittedPages
            .filter((p) => CANONICAL_NAVIGATION_PAGES.some((c) => c.id === p.id))
            .slice(0, 5)
    }, [favoritePagesList.length, recentPagesList.length, permittedPages])

    const filteredPages = React.useMemo(() => {
        if (!trimmedQuery) return []
        return permittedPages.filter((p) =>
            matchesSearchQuery(
                trimmedQuery,
                p.title,
                p.subtitle,
                p.synonyms?.join(" "),
            ),
        )
    }, [trimmedQuery, permittedPages])

    const quickActions = React.useMemo<QuickAction[]>(
        () => [
            {
                id: "action_toggle_theme",
                title:
                    resolvedTheme === "dark"
                        ? "Alternar para tema claro"
                        : "Alternar para tema escuro",
                subtitle: "Aparência",
                synonyms: ["tema", "escuro", "claro", "dark", "light", "aparencia"],
                icon: SunMoon,
                action: () =>
                    setTheme(resolvedTheme === "dark" ? "light" : "dark"),
            },
            ...(hasPermission(PERMISSIONS.PAGE_SYSTEM_SETTINGS)
                ? [
                      {
                          id: "action_open_settings",
                          title: "Abrir configurações da organização",
                          subtitle: "Administração",
                          synonyms: [
                              "configurações",
                              "empresa",
                              "parâmetros",
                              "administração",
                          ],
                          icon: Settings,
                          action: () => router.push("/configuracoes?tab=geral"),
                      },
                  ]
                : []),
        ],
        [resolvedTheme, setTheme, hasPermission, router],
    )

    const filteredActions = React.useMemo(() => {
        if (!trimmedQuery) return quickActions
        return quickActions.filter((action) =>
            matchesSearchQuery(
                trimmedQuery,
                action.title,
                action.subtitle,
                action.synonyms?.join(" "),
            ),
        )
    }, [trimmedQuery, quickActions])

    const showPages = filterScope === "all" || filterScope === "pages"
    const showRecords = filterScope === "all" || filterScope === "records"
    const showActions = filterScope === "all" || filterScope === "actions"

    const hasZeroStateItems =
        !trimmedQuery &&
        ((showPages &&
            (favoritePagesList.length > 0 ||
                recentPagesList.length > 0 ||
                fallbackQuickPages.length > 0 ||
                (filterScope === "pages" && permittedPages.length > 0))) ||
            (showActions && quickActions.length > 0))

    const hasQueryItems =
        Boolean(trimmedQuery) &&
        ((showPages && filteredPages.length > 0) ||
            (showRecords && permittedResults.length > 0) ||
            (showActions && filteredActions.length > 0))

    const hasVisibleItems = hasZeroStateItems || hasQueryItems

    const scopedPlaceholder =
        filterScope === "pages"
            ? "Filtrar módulos, telas ou abas..."
            : filterScope === "records"
              ? "Buscar operação, contêiner, SKU ou pedido..."
              : filterScope === "actions"
                ? "Buscar ação rápida..."
                : "Buscar módulo, operação, SKU ou pedido..."

    const handleCommandKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "Tab") {
            e.preventDefault()
            setFilterScope((prev) => nextCommandScope(prev, e.shiftKey))
        }
    }

    return (
        <Command
            loop
            shouldFilter={false}
            onKeyDown={handleCommandKeyDown}
            className="flex flex-col bg-transparent [&_[cmdk-group-heading]]:text-[#8a8696] dark:[&_[cmdk-group-heading]]:text-[#a099b4] [&_[cmdk-group-heading]]:tracking-[0.01em]"
        >
            <CommandInput
                ref={inputRef}
                placeholder={mobile ? (filterScope === "all" ? "Buscar no Pareto" : "Buscar…") : scopedPlaceholder}
                value={query}
                onValueChange={setQuery}
                autoFocus
                className="text-[#24212e] dark:text-[#f1edf9] caret-[#7753d9] dark:caret-[#b095ff] placeholder:text-[#8a8696] dark:placeholder:text-[#a099b4]"
                wrapperClassName="border-[#eae8ee] dark:border-[#3c384c] [&>svg]:text-[#8a8696] dark:[&>svg]:text-[#a099b4]"
                rightSlot={
                    <>
                        {filterScope !== "all" && (
                            <BareButton
                                type="button"
                                onClick={() => {
                                    setFilterScope("all")
                                    inputRef.current?.focus()
                                }}
                                title="Limpar filtro (Tab alterna)"
                                aria-label={`Filtro ativo: ${getCommandScopeLabel(filterScope)}. Clique para limpar`}
                                className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-[#6842c2]/25 dark:border-[#b095ff]/30 bg-[#f0ebff] dark:bg-[#40355a] px-2 text-[11px] font-medium text-[#6842c2] dark:text-[#c3aafa] hover:bg-[#e7e0ff] dark:hover:bg-[#4a3e69] transition-colors duration-150 cursor-pointer"
                            >
                                <span>{getCommandScopeLabel(filterScope)}</span>
                                <X className="size-3 opacity-75" />
                            </BareButton>
                        )}
                        <BareButton
                            type="button"
                            onClick={onClose}
                            aria-label="Fechar busca"
                            className="inline-flex size-9 sm:h-6 sm:w-auto items-center justify-center rounded-[6px] border border-[#eae8ee] dark:border-[#3c384c] bg-[#f6f5fa] dark:bg-white/[0.06] px-1.5 text-[11px] font-medium text-[#736f7e] dark:text-[#b1abc0] shadow-[0_1px_0_rgba(0,0,0,0.04)] hover:bg-[#efedf5] dark:hover:bg-white/[0.10] hover:text-[#24212e] dark:hover:text-[#f1edf9] transition-colors duration-150 cursor-pointer"
                        >
                            <X className="size-4 sm:hidden" /><span className="hidden sm:inline">Esc</span>
                        </BareButton>
                    </>
                }
            />

            <div className="flex gap-1 overflow-x-auto no-scrollbar px-3 py-2 sm:hidden" aria-label="Filtrar busca">
                {([ ["all", "Tudo"], ["pages", "Módulos"], ["records", "Registros"], ["actions", "Ações"] ] as const).map(([id, label]) => (
                    <BareButton key={id} type="button" aria-pressed={filterScope === id} onClick={() => setFilterScope(id)} className={cn("min-h-9 shrink-0 rounded-md px-3 text-xs", filterScope === id ? "bg-muted font-semibold text-foreground" : "text-muted-foreground")}>{label}</BareButton>
                ))}
            </div>
            <CommandList className="min-h-0 max-h-[min(456px,calc(100dvh-9rem))] md:min-h-[260px] md:max-h-[min(456px,68vh)] px-2 py-1.5 overflow-y-auto custom-scrollbar">
                {!hasVisibleItems && (
                    <CommandEmpty className="py-14 text-center">
                        {isSearchingRecords ? (
                            <div className="flex flex-col items-center gap-3">
                                <Spinner size="md" variant="muted" />
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                    Consultando registros…
                                </p>
                            </div>
                        ) : filterScope === "records" && trimmedQuery.length < 2 ? (
                            <div className="flex flex-col items-center gap-2 px-4">
                                <div className="flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                                    <Search className="size-4 text-zinc-400 dark:text-zinc-500" />
                                </div>
                                <p className="text-[13px] font-medium text-zinc-700 dark:text-zinc-200">
                                    Digite ao menos 2 caracteres
                                </p>
                                <p className="text-xs text-zinc-400 dark:text-zinc-500 max-w-xs">
                                    Busque operações de importação, contêineres, produtos/SKU ou pedidos.
                                </p>
                            </div>
                        ) : hasSearchError ? (
                            <div className="flex flex-col items-center gap-2 px-4">
                                <div className="flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                                    <Search className="size-4 text-zinc-400 dark:text-zinc-500" />
                                </div>
                                <p className="text-[13px] font-medium text-zinc-700 dark:text-zinc-200">
                                    Não foi possível consultar os registros
                                </p>
                                <p className="text-xs text-zinc-400 dark:text-zinc-500">
                                    Tente novamente em instantes ou alterne o filtro com Tab.
                                </p>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center gap-2 px-4">
                                <div className="flex size-9 items-center justify-center rounded-full bg-zinc-100 dark:bg-white/[0.06]">
                                    <Search className="size-4 text-zinc-400 dark:text-zinc-500" />
                                </div>
                                <p className="text-[13px] font-medium text-zinc-700 dark:text-zinc-200">
                                    Nenhum resultado para &ldquo;{trimmedQuery}&rdquo;
                                </p>
                                {filterScope !== "all" && (
                                    <p className="text-xs text-zinc-400 dark:text-zinc-500">
                                        Pressione Tab para ampliar a busca em Tudo.
                                    </p>
                                )}
                            </div>
                        )}
                    </CommandEmpty>
                )}

                {/* ZERO STATE */}
                {!trimmedQuery && (
                    <>
                        {showPages && favoritePagesList.length > 0 && (
                            <CommandGroup heading="Fixados" className="mb-1.5">
                                {favoritePagesList.map((page) => {
                                    const Icon = page.icon
                                    return (
                                        <CommandPaletteItem
                                            key={`fav_${page.id}`}
                                            value={`fav:${page.id}`}
                                            onSelect={() =>
                                                runCommand(
                                                    () => router.push(page.url),
                                                    page.id,
                                                )
                                            }
                                            rightSlot={
                                                <FavoriteToggleButton
                                                    isFavorite
                                                    onToggle={() =>
                                                        void toggleFavorite(page.id)
                                                    }
                                                />
                                            }
                                        >
                                            <Icon />
                                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                <HighlightText
                                                    text={page.title}
                                                    query=""
                                                />
                                                <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                    {page.subtitle}
                                                </span>
                                            </div>
                                        </CommandPaletteItem>
                                    )
                                })}
                            </CommandGroup>
                        )}

                        {showPages &&
                            filterScope === "all" &&
                            recentPagesList.length > 0 && (
                                <CommandGroup heading="Recentes" className="mb-1.5">
                                    {recentPagesList.map((page) => {
                                        return (
                                            <CommandPaletteItem
                                                key={`rec_${page.id}`}
                                                value={`rec:${page.id}`}
                                                onSelect={() =>
                                                    runCommand(
                                                        () => router.push(page.url),
                                                        page.id,
                                                    )
                                                }
                                                rightSlot={
                                                    <FavoriteToggleButton
                                                        isFavorite={false}
                                                        onToggle={() =>
                                                            void toggleFavorite(page.id)
                                                        }
                                                    />
                                                }
                                            >
                                                <History />
                                                <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                    <HighlightText
                                                        text={page.title}
                                                        query=""
                                                    />
                                                    <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                        {page.subtitle}
                                                    </span>
                                                </div>
                                            </CommandPaletteItem>
                                        )
                                    })}
                                </CommandGroup>
                            )}

                        {showPages &&
                            filterScope === "all" &&
                            fallbackQuickPages.length > 0 && (
                                <CommandGroup heading="Módulos" className="mb-1.5">
                                    {fallbackQuickPages.map((page) => {
                                        const Icon = page.icon
                                        return (
                                            <CommandPaletteItem
                                                key={`quick_nav_${page.id}`}
                                                value={`quick_nav:${page.id}`}
                                                onSelect={() =>
                                                    runCommand(
                                                        () => router.push(page.url),
                                                        page.id,
                                                    )
                                                }
                                                rightSlot={
                                                    <FavoriteToggleButton
                                                        isFavorite={false}
                                                        onToggle={() =>
                                                            void toggleFavorite(page.id)
                                                        }
                                                    />
                                                }
                                            >
                                                <Icon />
                                                <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                    <HighlightText
                                                        text={page.title}
                                                        query=""
                                                    />
                                                    <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                        {page.subtitle}
                                                    </span>
                                                </div>
                                            </CommandPaletteItem>
                                        )
                                    })}
                                </CommandGroup>
                            )}

                        {filterScope === "pages" && permittedPages.length > 0 && (
                            <CommandGroup heading="Todos os módulos" className="mb-1.5">
                                {permittedPages
                                    .filter((page) => !favoriteIds.includes(page.id))
                                    .map((page) => {
                                        const Icon = page.icon
                                        return (
                                            <CommandPaletteItem
                                                key={`all_page_${page.id}`}
                                                value={`all_page:${page.id}`}
                                                onSelect={() =>
                                                    runCommand(
                                                        () => router.push(page.url),
                                                        page.id,
                                                    )
                                                }
                                                rightSlot={
                                                    <FavoriteToggleButton
                                                        isFavorite={false}
                                                        onToggle={() =>
                                                            void toggleFavorite(page.id)
                                                        }
                                                    />
                                                }
                                            >
                                                <Icon />
                                                <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                    <HighlightText
                                                        text={page.title}
                                                        query=""
                                                    />
                                                    <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                        {page.subtitle}
                                                    </span>
                                                </div>
                                            </CommandPaletteItem>
                                        )
                                    })}
                            </CommandGroup>
                        )}

                        {showActions && quickActions.length > 0 && (
                            <CommandGroup heading="Ações rápidas" className="mb-1">
                                {quickActions.map((action) => {
                                    const Icon = action.icon
                                    return (
                                        <CommandPaletteItem
                                            key={`act_${action.id}`}
                                            value={action.id}
                                            onSelect={() => runCommand(action.action)}
                                        >
                                            <Icon />
                                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                <HighlightText
                                                    text={action.title}
                                                    query=""
                                                />
                                                <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                    {action.subtitle}
                                                </span>
                                            </div>
                                        </CommandPaletteItem>
                                    )
                                })}
                            </CommandGroup>
                        )}
                    </>
                )}

                {/* QUERY RESULTS */}
                {trimmedQuery && (
                    <>
                        {showPages && filteredPages.length > 0 && (
                            <CommandGroup heading="Módulos e telas" className="mb-1.5">
                                {filteredPages.map((page) => {
                                    const Icon = page.icon
                                    const isFav = favoriteIds.includes(page.id)
                                    return (
                                        <CommandPaletteItem
                                            key={`page_${page.id}`}
                                            value={`page:${page.id}`}
                                            onSelect={() =>
                                                runCommand(
                                                    () => router.push(page.url),
                                                    page.id,
                                                )
                                            }
                                            rightSlot={
                                                <FavoriteToggleButton
                                                    isFavorite={isFav}
                                                    onToggle={() =>
                                                        void toggleFavorite(page.id)
                                                    }
                                                />
                                            }
                                        >
                                            <Icon />
                                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                <HighlightText
                                                    text={page.title}
                                                    query={trimmedQuery}
                                                />
                                                <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                    {page.subtitle}
                                                </span>
                                            </div>
                                        </CommandPaletteItem>
                                    )
                                })}
                            </CommandGroup>
                        )}

                        {showRecords && operations.length > 0 && (
                            <CommandGroup heading="Operações de importação" className="mb-1.5">
                                {operations.map((op) => (
                                    <CommandPaletteItem
                                        key={`op_${op.id}`}
                                        value={`op:${op.id}`}
                                        onSelect={() =>
                                            runCommand(() => router.push(op.url))
                                        }
                                    >
                                        <Ship />
                                        <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                            <HighlightText
                                                text={op.title}
                                                query={trimmedQuery}
                                            />
                                            <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate">
                                                {op.subtitle}
                                            </span>
                                        </div>
                                    </CommandPaletteItem>
                                ))}
                            </CommandGroup>
                        )}

                        {showRecords && containers.length > 0 && (
                            <CommandGroup heading="Logística e contêineres" className="mb-1.5">
                                {containers.map((ct) => (
                                    <CommandPaletteItem
                                        key={`ct_${ct.id}`}
                                        value={`ct:${ct.id}`}
                                        onSelect={() =>
                                            runCommand(() => router.push(ct.url))
                                        }
                                    >
                                        <Container />
                                        <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                            <HighlightText
                                                text={ct.title}
                                                query={trimmedQuery}
                                                mono
                                            />
                                            <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate">
                                                {ct.subtitle}
                                            </span>
                                        </div>
                                    </CommandPaletteItem>
                                ))}
                            </CommandGroup>
                        )}

                        {showRecords && products.length > 0 && (
                            <CommandGroup heading="Produtos em estoque" className="mb-1.5">
                                {products.map((p) => (
                                    <CommandPaletteItem
                                        key={`p_${p.id}`}
                                        value={`prod:${p.id}`}
                                        onSelect={() =>
                                            runCommand(() => router.push(p.url))
                                        }
                                    >
                                        <Package />
                                        <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                            <HighlightText
                                                text={p.title}
                                                query={trimmedQuery}
                                            />
                                            <span className="text-[12px] font-mono font-normal text-zinc-400 dark:text-zinc-500 truncate">
                                                {p.subtitle}
                                            </span>
                                        </div>
                                    </CommandPaletteItem>
                                ))}
                            </CommandGroup>
                        )}

                        {showRecords && sales.length > 0 && (
                            <CommandGroup heading="Vendas e pedidos" className="mb-1.5">
                                {sales.map((s) => (
                                    <CommandPaletteItem
                                        key={`s_${s.id}`}
                                        value={`sale:${s.id}`}
                                        onSelect={() =>
                                            runCommand(() => router.push(s.url))
                                        }
                                    >
                                        <ShoppingCart />
                                        <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                            <HighlightText
                                                text={s.title}
                                                query={trimmedQuery}
                                            />
                                            <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate">
                                                {s.subtitle}
                                            </span>
                                        </div>
                                    </CommandPaletteItem>
                                ))}
                            </CommandGroup>
                        )}

                        {showActions && filteredActions.length > 0 && (
                            <CommandGroup heading="Ações" className="mb-1">
                                {filteredActions.map((action) => {
                                    const Icon = action.icon
                                    return (
                                        <CommandPaletteItem
                                            key={`q_act_${action.id}`}
                                            value={`q_act:${action.id}`}
                                            onSelect={() => runCommand(action.action)}
                                        >
                                            <Icon />
                                            <div className="flex items-baseline gap-2 min-w-0 flex-1">
                                                <HighlightText
                                                    text={action.title}
                                                    query={trimmedQuery}
                                                />
                                                <span className="text-[12.5px] font-normal text-zinc-400 dark:text-zinc-500 truncate hidden sm:inline">
                                                    {action.subtitle}
                                                </span>
                                            </div>
                                        </CommandPaletteItem>
                                    )
                                })}
                            </CommandGroup>
                        )}
                    </>
                )}
            </CommandList>

            <div className="hidden sm:flex items-center justify-between px-3.5 py-2.5 border-t border-[#eae8ee] dark:border-[#3c384c] bg-[#fcfbfd] dark:bg-white/[0.02] text-[11.5px] text-[#736f7e] dark:text-[#b1abc0]">
                <div className="flex items-center gap-3.5 sm:gap-4">
                    <span className="inline-flex items-center gap-1">
                        <Kbd square>
                            <ArrowUp className="size-2.5 stroke-[1.75]" />
                        </Kbd>
                        <Kbd square>
                            <ArrowDown className="size-2.5 stroke-[1.75]" />
                        </Kbd>
                        <span className="ml-0.5">Navegar</span>
                    </span>

                    <span className="inline-flex items-center gap-1">
                        <Kbd square>
                            <CornerDownLeft className="size-2.5 stroke-[1.75]" />
                        </Kbd>
                        <span className="ml-0.5">Abrir</span>
                    </span>

                    <BareButton
                        type="button"
                        onClick={() => {
                            setFilterScope((prev) => nextCommandScope(prev))
                            inputRef.current?.focus()
                        }}
                        className="inline-flex items-center gap-1.5 rounded hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                    >
                        <Kbd>Tab</Kbd>
                        <span>Filtrar</span>
                    </BareButton>
                </div>

                <div className="hidden sm:flex items-center gap-1.5">
                    {isSearchingRecords ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                            <Spinner size="xs" variant="muted" />
                            <span>Consultando registros…</span>
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 text-zinc-400 dark:text-zinc-500">
                            <span className="font-medium text-zinc-500 dark:text-zinc-400">
                                Pareto
                            </span>
                            <span className="inline-flex items-center gap-0.5">
                                <Kbd square>⌘</Kbd>
                                <Kbd square>K</Kbd>
                            </span>
                        </span>
                    )}
                </div>
            </div>
        </Command>
    )
}

export function CommandPalette() {
    const { isOpen, setOpen } = useCommandPalette()
    const isMounted = useIsMounted()
    const inputRef = React.useRef<HTMLInputElement>(null)
    const [recentPages, setRecentPages] = React.useState<string[]>(
        readRecentPagesFromStorage,
    )

    const trackRecentPage = React.useCallback((id: string) => {
        setRecentPages((current) => {
            const updated = [
                id,
                ...current.filter((recentId) => recentId !== id),
            ].slice(0, 5)
            try {
                window.localStorage.setItem(
                    RECENT_PAGES_STORAGE_KEY,
                    JSON.stringify(updated),
                )
            } catch {
                // Ignore storage quota or private mode restrictions
            }
            return updated
        })
    }, [])

    if (!isMounted) {
        return null
    }

    return (
        <Dialog open={isOpen} onOpenChange={setOpen}>
            <DialogContent
                showCloseButton={false}
                onOpenAutoFocus={(e) => {
                    e.preventDefault()
                    inputRef.current?.focus()
                }}
                overlayClassName="bg-black/25 dark:bg-black/60 backdrop-blur-[1.5px]"
                className="top-[max(0.75rem,env(safe-area-inset-top))] translate-y-0 md:top-[50%] md:translate-y-[-50%] max-h-[calc(100dvh-1.5rem)] overflow-hidden p-0 sm:p-0 max-w-[calc(100%-1.5rem)] sm:max-w-[600px] border border-[#eae8ee] dark:border-[#3c384c] shadow-[0_24px_64px_-16px_rgba(35,25,53,0.20)] dark:shadow-[0_28px_72px_-12px_rgba(0,0,0,0.70)] rounded-2xl bg-white dark:bg-[#242132] gap-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-[0.955] data-[state=open]:slide-in-from-top-1.5 data-[state=open]:duration-[260ms] data-[state=open]:ease-[var(--ease-pareto-spring)] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-[0.97] data-[state=closed]:slide-out-to-top-1 data-[state=closed]:duration-[150ms] data-[state=closed]:ease-[var(--ease-pareto-in)] motion-reduce:animate-none motion-reduce:duration-0"
            >
                <DialogHeader className="sr-only">
                    <DialogTitle>Paleta de Comandos</DialogTitle>
                    <DialogDescription>
                        Navegue rapidamente pelos módulos e registros do Pareto
                    </DialogDescription>
                </DialogHeader>

                <CommandPalettePanel
                    inputRef={inputRef}
                    recentPages={recentPages}
                    onTrackRecentPage={trackRecentPage}
                    onClose={() => setOpen(false)}
                />
            </DialogContent>
        </Dialog>
    )
}
