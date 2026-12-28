"use client"

import Image from "next/image"
import { Store } from "lucide-react"
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Spinner } from "@/components/ui/spinner"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn, formatCurrencyWithCents, formatNumber, formatPercent } from "@/lib/utils"
import type { ChannelPipelineItem, LocationPipelineData } from "../types"
import { BRAZIL_STATE_PATHS } from "./brazil-states-paths"
import styles from "./SalesDistributionCard.module.css"

type DistributionView = "channels" | "states" | "cities"

interface SalesDistributionCardProps {
    channels: ChannelPipelineItem[]
    location: LocationPipelineData
    showChannels: boolean
    showLocation: boolean
    isUpdating?: boolean
    selectedChannels?: string[]
    onSelectChannel?: (channelName: string) => void
}

interface DistributionTab {
    value: DistributionView
    label: string
    disabled?: boolean
    tooltip?: string
}

interface ChannelBrand {
    logo?: string
    tone?: "meli" | "dark"
}

interface RankRow {
    key: string
    name: string
    /** Nome completo exibido no tooltip (cidades incluem a UF). */
    tooltip: string
    uf?: string
    revenue: number
    orders?: number
    items: number
    share: number
    strength: number
    revenueLabel: string
    shareLabel: string
    ordersLabel?: string
    itemsLabel: string
    brand?: ChannelBrand
    rawName?: string
}

const STATE_NAME_BY_UF = new Map(BRAZIL_STATE_PATHS.map((state) => [state.uf, state.name]))

const MIN_STRENGTH = 24
const STRENGTH_RANGE = 76
const STATES_IN_RANK = 5
const MAX_LIST_ROWS = 8
const VALUE_ANIMATION_MS = 520

function useReducedMotionPreference(): boolean {
    const [reduced, setReduced] = useState(false)

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
        const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
        const update = () => setReduced(mediaQuery.matches)
        update()
        if (typeof mediaQuery.addEventListener === "function") {
            mediaQuery.addEventListener("change", update)
            return () => mediaQuery.removeEventListener("change", update)
        }
        return undefined
    }, [])

    return reduced
}

/**
 * Interpola números em cubic ease-out (520 ms), no mesmo ritmo do GoalDial.
 * Mudanças no meio da animação partem do valor intermediário atual.
 */
function useAnimatedNumber(value: number, reduced: boolean, duration = VALUE_ANIMATION_MS): number {
    const safeTarget = Number.isFinite(value) ? value : 0
    const [display, setDisplay] = useState(safeTarget)
    const displayRef = useRef(safeTarget)
    const frameRef = useRef<number | null>(null)

    useEffect(() => {
        const target = Number.isFinite(value) ? value : 0
        if (frameRef.current !== null) {
            cancelAnimationFrame(frameRef.current)
            frameRef.current = null
        }

        const from = displayRef.current
        if (reduced || from === target) {
            displayRef.current = target
            return
        }

        const start = performance.now()
        const step = (now: number) => {
            const elapsed = Math.min(1, Math.max(0, (now - start) / duration))
            if (elapsed >= 1) {
                displayRef.current = target
                setDisplay(target)
                frameRef.current = null
                return
            }
            const eased = 1 - Math.pow(1 - elapsed, 3)
            const next = from + (target - from) * eased
            displayRef.current = next
            setDisplay(next)
            frameRef.current = requestAnimationFrame(step)
        }

        frameRef.current = requestAnimationFrame(step)

        return () => {
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current)
                frameRef.current = null
            }
        }
    }, [value, duration, reduced])

    return reduced ? safeTarget : display
}

/** Preposições que permanecem minúsculas no Title Case em português. */
const PT_LOWERCASE_WORDS = new Set(["de", "da", "do", "das", "dos", "e"])

/** Intensidade de cor de cada UF/item: 24% no menor valor, 100% no maior. */
function strengthFor(revenue: number, maxRevenue: number): number {
    if (!(revenue > 0) || !(maxRevenue > 0)) return 0
    return MIN_STRENGTH + Math.sqrt(revenue / maxRevenue) * STRENGTH_RANGE
}

function ordersLabel(orders: number): string {
    return `${formatNumber(orders)} ${orders === 1 ? "pedido" : "pedidos"}`
}

function formatItemsLabel(items: number): string {
    return `${formatNumber(items)} ${items === 1 ? "item" : "itens"}`
}

function rowTooltip(row: RankRow): string {
    const parts = [row.tooltip, row.revenueLabel, row.itemsLabel]
    if (row.ordersLabel) parts.push(row.ordersLabel)
    return parts.join(" · ")
}

function byRevenueDesc<T extends { revenue: number }>(a: T, b: T) {
    return b.revenue - a.revenue
}

function slugifyLabel(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
}

/** Title Case em português, preservando preposições em minúscula. */
function toTitleCase(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map((word, index) => {
            if (index > 0 && PT_LOWERCASE_WORDS.has(word)) return word
            return word.replace(/(^|[-'’])(\p{L})/gu, (_, prefix: string, letter: string) => prefix + letter.toUpperCase())
        })
        .join(" ")
}

/** Rótulo de canal legível: marketplaces com nome próprio, demais em Title Case. */
function channelLabel(rawName: string): string {
    const value = (rawName || "").trim()
    if (!value) return "Canal"
    const key = slugifyLabel(value)
    if (key === "ml" || key === "meli" || key === "mercadolivre" || key.includes("mercado livre")) return "Mercado Livre"
    if (key.includes("tiktok") || key.includes("tik tok")) return "TikTok"
    if (key.includes("shopee")) return "Shopee"
    if (key.includes("amazon")) return "Amazon"
    if (key.includes("magalu") || key.includes("magazine")) return "Magalu"
    if (key === "site" || key.includes("loja propria") || key.includes("loja prop")) return "Loja própria"
    return /\p{L}/u.test(value) && value === value.toUpperCase() ? toTitleCase(value) : value
}

/** Marca visual do canal: logo do marketplace ou a caixa "loja própria". */
function channelBrand(rawName: string): ChannelBrand {
    const key = slugifyLabel(rawName || "")
    if (key === "ml" || key === "meli" || key === "mercadolivre" || key.includes("mercado livre")) {
        return { logo: "/logos/mercado-livre.svg", tone: "meli" }
    }
    if (key.includes("tiktok") || key.includes("tik tok")) return { logo: "/logos/tiktok.svg", tone: "dark" }
    if (key.includes("shopee")) return { logo: "/logos/shopee.svg" }
    if (key.includes("amazon")) return { logo: "/logos/amazon.svg" }
    if (key.includes("magalu") || key.includes("magazine")) return { logo: "/logos/magalu.svg" }
    return {}
}

/** Nome da cidade sem o sufixo ", UF", com capitalização correta em português. */
function cityLabel(name: string, uf?: string): string {
    const raw = (name || "").trim()
    if (!raw) return "Outros"
    const ufCode = uf && uf.toUpperCase() !== "N/D" ? uf.trim().toUpperCase() : ""
    const suffix = ufCode ? new RegExp(`\\s*[,-]\\s*${ufCode}\\s*$`, "i") : /\s*[,-]\s*[A-Z]{2}\s*$/
    const base = raw.replace(suffix, "").trim() || raw
    return toTitleCase(base)
}

interface DistributionRankItemProps {
    row: RankRow
    strength: number
    reduced: boolean
    index?: number
    active?: boolean
    hovered?: boolean
    isChannel?: boolean
    showBar?: boolean
    barPct?: number
    disabled?: boolean
    title: string
    onSelect: () => void
    onPointerEnter?: () => void
    onPointerLeave?: () => void
}

/** Linha do ranking com números, largura da barra e intensidade interpolados em 520 ms. */
function DistributionRankItem({
    row,
    strength,
    reduced,
    index = 0,
    active = false,
    hovered = false,
    isChannel = false,
    showBar = false,
    barPct = 0,
    disabled = false,
    title,
    onSelect,
    onPointerEnter,
    onPointerLeave,
}: DistributionRankItemProps) {
    const animatedRevenue = useAnimatedNumber(row.revenue, reduced)
    const animatedItems = useAnimatedNumber(row.items, reduced)
    const animatedShare = useAnimatedNumber(row.share, reduced)
    const animatedStrength = useAnimatedNumber(strength, reduced)
    const animatedBarPct = useAnimatedNumber(showBar ? barPct : 0, reduced)
    const safeBarPct = Math.max(0, Math.min(100, animatedBarPct))
    const revenueText = formatCurrencyWithCents(animatedRevenue)
    const itemsText = formatItemsLabel(Math.round(animatedItems))
    const shareText = formatPercent(animatedShare)

    return (
        <li className={styles.rankRow} style={{ "--row-index": index } as CSSProperties}>
            <button
                type="button"
                className={cn(
                    styles.rankItem,
                    !showBar && styles.rankItemStacked,
                    active && styles.rankItemActive,
                    hovered && styles.rankItemHovered,
                )}
                title={title}
                aria-pressed={isChannel ? active : undefined}
                onClick={onSelect}
                disabled={disabled || undefined}
                onPointerEnter={onPointerEnter}
                onPointerLeave={onPointerLeave}
            >
                {isChannel ? (
                    <ChannelMark brand={row.brand} />
                ) : (
                    <span
                        className={styles.rankDot}
                        style={{ "--strength": `${animatedStrength}%` } as CSSProperties}
                        aria-hidden="true"
                    />
                )}
                <span className={cn(styles.rankName, showBar && styles.rankNameFixed)}>{row.name}</span>
                {showBar ? (
                    <span className={styles.rankBar} aria-hidden="true">
                        <span className={styles.rankBarFill} style={{ width: `${safeBarPct}%` }} />
                    </span>
                ) : null}
                <span
                    className={cn(
                        styles.rankMetrics,
                        showBar ? styles.rankMetricsStacked : styles.rankMetricsInline,
                    )}
                >
                    <span className={styles.rankValue}>{revenueText}</span>
                    <span className={styles.rankItems}>{itemsText}</span>
                </span>
                <b className={styles.rankShare}>{shareText}</b>
            </button>
        </li>
    )
}

interface StatesPanelProps {
    stateByUf: Map<string, RankRow>
    stateMaxRevenue: number
    rankedStates: RankRow[]
    selectedUf: string | null
    reducedMotion: boolean
    onSelectState: (uf: string) => void
}

const StatesPanel = memo(function StatesPanel({
    stateByUf,
    stateMaxRevenue,
    rankedStates,
    selectedUf,
    reducedMotion,
    onSelectState,
}: StatesPanelProps) {
    const [hoveredUf, setHoveredUf] = useState<string | null>(null)

    const mapStates = useMemo(
        () =>
            BRAZIL_STATE_PATHS.map((state) => {
                const item = stateByUf.get(state.uf)
                return {
                    uf: state.uf,
                    d: state.d,
                    name: state.name,
                    item,
                    strength: item ? strengthFor(item.revenue, stateMaxRevenue) : 0,
                    ariaLabel: item
                        ? `${state.name}: ${item.revenueLabel} · ${item.itemsLabel} (${item.shareLabel})`
                        : `${state.name}: sem vendas no período`,
                    title: item
                        ? `${state.name} · ${item.revenueLabel} · ${item.itemsLabel} (${item.shareLabel})`
                        : "Sem vendas no período",
                }
            }),
        [stateByUf, stateMaxRevenue],
    )

    return (
        <div className={cn(styles.regionBody, styles.withMap)}>
            <svg
                className={styles.map}
                viewBox="-3 -3 246 246"
                role="group"
                aria-label="Mapa do Brasil com o faturamento por estado"
            >
                {mapStates.map((state, index) => {
                    const item = state.item
                    const isHovered = hoveredUf === state.uf
                    const isSelected = selectedUf === state.uf
                    return (
                        <path
                            key={state.uf}
                            d={state.d}
                            data-uf={state.uf}
                            className={cn(
                                styles.mapState,
                                isHovered && styles.hovered,
                                isSelected && styles.mapStateSelected,
                            )}
                            style={{ "--strength": `${state.strength}%`, "--state-index": index } as CSSProperties}
                            tabIndex={item ? 0 : undefined}
                            role={item ? "button" : undefined}
                            aria-label={state.ariaLabel}
                            onClick={item ? () => onSelectState(state.uf) : undefined}
                            onKeyDown={
                                item
                                    ? (event) => {
                                        if (event.key === "Enter" || event.key === " ") {
                                            event.preventDefault()
                                            onSelectState(state.uf)
                                        }
                                    }
                                    : undefined
                            }
                            onPointerEnter={() => setHoveredUf(state.uf)}
                            onPointerLeave={() => setHoveredUf(null)}
                            onFocus={() => setHoveredUf(state.uf)}
                            onBlur={() => setHoveredUf(null)}
                        >
                            <title>{state.title}</title>
                        </path>
                    )
                })}
            </svg>
            {rankedStates.length === 0 ? (
                <p className={styles.empty}>Dados consolidados por estado indisponíveis neste recorte.</p>
            ) : (
                <ul className={styles.ranking} aria-label="Top 5 estados por faturamento">
                    {rankedStates.map((row, index) => (
                        <DistributionRankItem
                            key={row.key}
                            row={row}
                            strength={row.strength}
                            reduced={reducedMotion}
                            index={index}
                            hovered={row.uf ? hoveredUf === row.uf : false}
                            active={row.uf ? selectedUf === row.uf : false}
                            title={rowTooltip(row)}
                            onSelect={() => {
                                if (row.uf) onSelectState(row.uf)
                            }}
                            onPointerEnter={() => {
                                if (row.uf) setHoveredUf(row.uf)
                            }}
                            onPointerLeave={() => setHoveredUf(null)}
                        />
                    ))}
                </ul>
            )}
        </div>
    )
})

function ChannelMark({ brand }: { brand?: ChannelBrand }) {
    if (brand?.logo) {
        return (
            <span
                className={cn(
                    styles.channelMark,
                    brand.tone === "meli" && styles.channelMarkMeli,
                    brand.tone === "dark" && styles.channelMarkDark,
                )}
                aria-hidden="true"
            >
                <Image src={brand.logo} alt="" width={23} height={23} unoptimized draggable={false} />
            </span>
        )
    }
    return (
        <span className={cn(styles.channelMark, styles.channelMarkStore)} aria-hidden="true">
            <Store size={14} strokeWidth={1.9} />
        </span>
    )
}

export function SalesDistributionCard({
    channels,
    location,
    showChannels,
    showLocation,
    isUpdating = false,
    selectedChannels = [],
    onSelectChannel,
}: SalesDistributionCardProps) {
    const hasStates = location.hasStateData !== false && location.stateSegments.length > 0
    const reducedMotion = useReducedMotionPreference()
    const [selectedView, setSelectedView] = useState<DistributionView | null>(null)
    const [selectedStateUf, setSelectedStateUf] = useState<string | null>(null)

    const tabs: DistributionTab[] = [
        ...(showChannels ? [{ value: "channels" as const, label: "Canais" }] : []),
        ...(showLocation
            ? [
                {
                    value: "states" as const,
                    label: "Estados",
                    disabled: !hasStates,
                    tooltip: !hasStates
                        ? (location.stateUnavailableMessage || "Ranking por estado indisponível sem dados consolidados da federação.")
                        : undefined,
                },
                { value: "cities" as const, label: "Cidades" },
            ]
            : []),
    ]

    // A tela abre em "Canais" por padrão; "Estados" só é escolhido quando os canais não estão visíveis.
    const preferredView: DistributionView = showChannels ? "channels" : showLocation && hasStates ? "states" : "cities"
    const enabledTabs = tabs.filter((tab) => !tab.disabled)
    const effectiveView: DistributionView | undefined = selectedView && enabledTabs.some((tab) => tab.value === selectedView)
        ? selectedView
        : (enabledTabs.find((tab) => tab.value === preferredView)?.value ?? enabledTabs[0]?.value)

    const stateRows = useMemo<RankRow[]>(
        () => [...location.stateSegments].sort(byRevenueDesc).map((state) => ({
            key: state.uf,
            name: state.name,
            tooltip: state.name,
            uf: state.uf,
            revenue: state.revenue,
            orders: state.orders,
            items: state.items,
            share: state.share,
            strength: 0,
            revenueLabel: formatCurrencyWithCents(state.revenue),
            shareLabel: formatPercent(state.share),
            ordersLabel: ordersLabel(state.orders),
            itemsLabel: formatItemsLabel(state.items),
        })),
        [location.stateSegments],
    )

    const channelRows = useMemo<RankRow[]>(
        () => [...channels].sort(byRevenueDesc).slice(0, MAX_LIST_ROWS).map((channel) => {
            const name = channelLabel(channel.name)
            return {
                key: channel.name,
                name,
                tooltip: name,
                revenue: channel.revenue,
                items: channel.items,
                share: channel.share,
                strength: 0,
                revenueLabel: formatCurrencyWithCents(channel.revenue),
                shareLabel: formatPercent(channel.share),
                itemsLabel: formatItemsLabel(channel.items),
                brand: channelBrand(channel.name),
                rawName: channel.name,
            }
        }),
        [channels],
    )

    const cityRows = useMemo<RankRow[]>(
        () => [...location.cityItems].sort(byRevenueDesc).slice(0, MAX_LIST_ROWS).map((city) => {
            const name = cityLabel(city.name, city.uf)
            const uf = city.uf && city.uf.toUpperCase() !== "N/D" ? city.uf.toUpperCase() : undefined
            return {
                key: city.rawName,
                name,
                tooltip: uf ? `${name}, ${uf}` : name,
                uf,
                revenue: city.revenue,
                orders: city.orders,
                items: city.items,
                share: city.share,
                strength: 0,
                revenueLabel: formatCurrencyWithCents(city.revenue),
                shareLabel: formatPercent(city.share),
                ordersLabel: ordersLabel(city.orders),
                itemsLabel: formatItemsLabel(city.items),
            }
        }),
        [location.cityItems],
    )

    const stateMaxRevenue = stateRows[0]?.revenue ?? 0
    const stateByUf = useMemo(() => {
        const map = new Map<string, RankRow>()
        for (const row of stateRows) {
            if (row.uf) map.set(row.uf.toUpperCase(), row)
        }
        return map
    }, [stateRows])

    const rankedStates = useMemo(
        () =>
            stateRows.slice(0, STATES_IN_RANK).map((row) => ({
                ...row,
                strength: strengthFor(row.revenue, stateMaxRevenue),
            })),
        [stateRows, stateMaxRevenue],
    )

    const selectedState = selectedStateUf ? stateByUf.get(selectedStateUf) : undefined
    const selectedStateName = selectedStateUf
        ? (selectedState?.name ?? STATE_NAME_BY_UF.get(selectedStateUf) ?? selectedStateUf)
        : ""
    const selectedStateCities = useMemo(() => {
        if (!selectedStateUf) return []
        return location.cityItems
            .filter((city) => city.uf && city.uf.toUpperCase() === selectedStateUf)
            .sort(byRevenueDesc)
            .map((city) => {
                const cityUf = city.uf.trim().toUpperCase()
                return {
                    key: city.rawName,
                    name: `${cityLabel(city.name, cityUf)}, ${cityUf}`,
                    ordersLabel: `${formatNumber(city.orders)} ${city.orders === 1 ? "pedido" : "pedidos"}`,
                    revenueLabel: formatCurrencyWithCents(city.revenue),
                }
            })
    }, [location.cityItems, selectedStateUf])

    const normalizedSelectedChannels = useMemo(
        () => new Set(selectedChannels.map((channel) => channel.trim().toUpperCase())),
        [selectedChannels],
    )
    const activeRows = effectiveView === "channels" ? channelRows : cityRows
    const activeRowEntries = useMemo(() => {
        const maxRevenue = activeRows[0]?.revenue ?? 0
        return activeRows.map((row) => {
            const share = maxRevenue > 0 ? (row.revenue / maxRevenue) * 100 : 0
            const channelRawName = row.rawName ?? row.name
            return {
                row,
                sharePct: Math.max(0, Math.min(100, share)),
                strength: strengthFor(row.revenue, maxRevenue),
                channelRawName,
                isChannelActive: normalizedSelectedChannels.has(channelRawName.trim().toUpperCase()),
            }
        })
    }, [activeRows, normalizedSelectedChannels])

    if (!effectiveView) return null

    const statesAvailable = effectiveView === "states" && hasStates

    return (
        <section className={styles.distribution} aria-label="Distribuição das vendas" aria-busy={isUpdating}>
            <header className={styles.head}>
                <div className={styles.headTitle}>
                    <h2 className={styles.title}>Distribuição</h2>
                    {isUpdating && <Spinner size="xs" label="Atualizando distribuição" />}
                </div>
                <div className={styles.choice} role="group" aria-label="Distribuir vendas por">
                    {tabs.map((tab) => (
                        <button
                            key={tab.value}
                            type="button"
                            className={cn(styles.choiceButton, effectiveView === tab.value && styles.chosen)}
                            aria-pressed={effectiveView === tab.value}
                            disabled={tab.disabled}
                            title={tab.tooltip}
                            onClick={() => setSelectedView(tab.value)}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
            </header>

            {statesAvailable ? (
                <StatesPanel
                    stateByUf={stateByUf}
                    stateMaxRevenue={stateMaxRevenue}
                    rankedStates={rankedStates}
                    selectedUf={selectedStateUf}
                    reducedMotion={reducedMotion}
                    onSelectState={setSelectedStateUf}
                />
            ) : (
                <div className={cn(styles.regionBody, styles.regionBodyTop)}>
                    {activeRowEntries.length === 0 ? (
                        <p className={styles.empty}>Sem dados neste recorte.</p>
                    ) : (
                        <ul className={cn(styles.ranking, styles.rankingScroll)} aria-label={`${effectiveView === "channels" ? "Canais" : "Cidades"} por faturamento`}>
                            {activeRowEntries.map(({ row, sharePct, strength, channelRawName, isChannelActive }, index) => {
                                const isChannel = effectiveView === "channels"
                                const handleClick = isChannel
                                    ? () => onSelectChannel?.(channelRawName)
                                    : () => {
                                        if (row.uf) setSelectedStateUf(row.uf)
                                    }
                                const isCitiesView = effectiveView === "cities"
                                return (
                                    <DistributionRankItem
                                        key={`${effectiveView}-${row.key}`}
                                        row={row}
                                        strength={strength}
                                        reduced={reducedMotion}
                                        index={index}
                                        active={isChannel && isChannelActive}
                                        isChannel={isChannel}
                                        showBar
                                        barPct={sharePct}
                                        disabled={isCitiesView && !row.uf}
                                        title={rowTooltip(row)}
                                        onSelect={handleClick}
                                    />
                                )
                            })}
                        </ul>
                    )}
                </div>
            )}

            <Dialog
                open={selectedStateUf !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedStateUf(null)
                }}
            >
                <DialogContent
                    className="max-w-[460px] gap-0 rounded-[18px] border-0 bg-[var(--aurora-canvas,#fff)] p-6 text-[var(--aurora-ink,#24212e)] shadow-xl dark:bg-[#242132] dark:text-[#f3f2f8] max-md:max-h-[85dvh] max-md:overflow-y-auto max-md:p-5"
                    overlayClassName="bg-black/25 backdrop-blur-[3px]"
                >
                    <DialogTitle className="text-[18px] font-semibold tracking-tight">
                        {selectedStateName}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                        Detalhamento por cidade das vendas registradas em {selectedStateName}.
                    </DialogDescription>
                    <div className={styles.cityList}>
                        {selectedStateCities.length > 0 ? (
                            selectedStateCities.map((city, index) => (
                                <div
                                    key={city.key}
                                    className={styles.cityRow}
                                    style={{ "--city-index": index } as CSSProperties}
                                >
                                    <b className={styles.cityName}>{city.name}</b>
                                    <span className={styles.cityOrders}>{city.ordersLabel}</span>
                                    <strong className={styles.cityRevenue}>{city.revenueLabel}</strong>
                                </div>
                            ))
                        ) : selectedState ? (
                            <>
                                <div className={styles.cityRow}>
                                    <b className={styles.cityName}>{selectedState.name}</b>
                                    <span className={styles.cityOrders}>{selectedState.ordersLabel}</span>
                                    <strong className={styles.cityRevenue}>{selectedState.revenueLabel}</strong>
                                </div>
                                <p className={styles.cityNote}>
                                    Detalhamento por cidade indisponível para este estado no recorte.
                                </p>
                            </>
                        ) : null}
                    </div>
                    <p className={styles.cityFooter}>
                        Valores das cidades registradas no período selecionado.
                    </p>
                </DialogContent>
            </Dialog>
        </section>
    )
}
