"use client"

import { useState, type CSSProperties } from "react"
import { EmptyState } from "@/components/ui/empty-state"
import { Spinner } from "@/components/ui/spinner"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { formatCurrencyWithCents, formatNumber } from "@/lib/utils"
import type { ChannelPipelineItem, LocationPipelineData } from "../types"
import styles from "../sales-dashboard.module.css"

type DistributionView = "channels" | "states" | "cities"

const rankColor = (index: number) => `color-mix(in srgb, var(--sales-accent) ${Math.max(35, 100 - index * 16)}%, var(--sales-surface))`

interface SalesDistributionCardProps {
    channels: ChannelPipelineItem[]
    location: LocationPipelineData
    showChannels: boolean
    showLocation: boolean
    isUpdating?: boolean
}

export function SalesDistributionCard({ channels, location, showChannels, showLocation, isUpdating = false }: SalesDistributionCardProps) {
    const hasStates = location.hasStateData !== false && location.stateSegments.length > 0
    const [view, setView] = useState<DistributionView>("channels")
    const tabs: { value: DistributionView; label: string; disabled?: boolean; tooltip?: string }[] = [
        ...(showChannels ? [{ value: "channels" as const, label: "Canais" }] : []),
        ...(showLocation ? [
            {
                value: "states" as const,
                label: "Estados",
                disabled: !hasStates,
                tooltip: !hasStates ? (location.stateUnavailableMessage || "Ranking por estado indisponível sem dados consolidados da federação.") : undefined,
            },
            { value: "cities" as const, label: "Cidades" }
        ] : []),
    ]

    const effectiveView = tabs.some((tab) => tab.value === view && !tab.disabled)
        ? view
        : (tabs.find((tab) => !tab.disabled)?.value || tabs[0]?.value)

    const items = effectiveView === "channels"
        ? channels.map((channel) => ({ ...channel, key: channel.name }))
        : effectiveView === "states"
            ? (hasStates ? location.stateSegments.slice(0, 5).map((state) => ({ ...state, key: state.uf })) : [])
            : location.cityItems.map((city) => ({ ...city, key: city.rawName }))
    const ranking = [...items].sort((a, b) => b.revenue - a.revenue)
    const remainingShare = Math.max(0, 100 - ranking.reduce((sum, item) => sum + Math.max(0, item.share), 0))

    if (!effectiveView) return null

    return (
        <section className={`${styles.panel} ${styles.distribution} card-surface-elevated`} aria-label="Distribuição das vendas" aria-busy={isUpdating}>
            <div className={`${styles.panelHeading} ${styles.analysisHeading}`}>
                <h2 className={styles.panelTitle}>Distribuição</h2>
                {isUpdating && <Spinner size="xs" />}
            </div>
            <div className={styles.distributionControls}>
                <SegmentedControl<DistributionView>
                    size="xs"
                    aria-label="Distribuir vendas por"
                    value={effectiveView}
                    onChange={setView}
                    items={tabs.map((tab) => ({
                        id: tab.value,
                        label: tab.label,
                        disabled: tab.disabled,
                        title: tab.tooltip,
                    }))}
                />
            </div>
            {ranking.length > 0 && (
                <div className={styles.distributionOverview} aria-hidden="true">
                    {ranking.map((item, index) => (
                        <span key={item.key} style={{ flexGrow: Math.max(0, item.share), background: rankColor(index) }} />
                    ))}
                    {remainingShare > 0 && <span style={{ flexGrow: remainingShare, background: "var(--sales-subtle)" }} />}
                </div>
            )}
            <ol className={styles.rankings} aria-label={`${tabs.find((tab) => tab.value === effectiveView)?.label} por faturamento`}>
                {effectiveView === "states" && !hasStates ? (
                    <li>
                        <EmptyState
                            size="compact"
                            title="Ranking estadual indisponível"
                            description={location.stateUnavailableMessage || "Dados consolidados por estado ausentes na consulta."}
                        />
                    </li>
                ) : ranking.length === 0 ? (
                    <li><EmptyState size="compact" title="Sem dados neste recorte" description="Nenhuma venda disponível para esta distribuição." /></li>
                ) : ranking.map((item, index) => {
                    const content = <>
                        <div className={styles.rankTop}>
                            <span className={styles.rankName}><span className={styles.rankDot} aria-hidden="true" />{item.name}</span>
                            <span className={styles.rankShare}>
                                {item.share.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%
                            </span>
                        </div>
                        <p className={styles.rankDetail}>{formatCurrencyWithCents(item.revenue)} · {formatNumber(item.orders)} {item.orders === 1 ? "pedido" : "pedidos"}</p>
                        <div className={styles.barTrack} aria-hidden="true"><div className={styles.bar} style={{ width: `${Math.max(0, Math.min(100, item.share))}%` }} /></div>
                    </>
                    return (
                        <li key={item.key} className={styles.ranking} style={{ "--rank-color": rankColor(index) } as CSSProperties}>
                            {content}
                        </li>
                    )
                })}
            </ol>
            <div className={styles.distributionFoot}>
                {effectiveView === "channels"
                    ? "Participação no faturamento por canal"
                    : effectiveView === "states"
                        ? (hasStates ? "Top 5 Estados no faturamento total" : "Consolidação por UF indisponível")
                        : "Participação no faturamento total das vendas"}
            </div>
        </section>
    )
}
