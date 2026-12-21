'use client'

import { useMemo, useState } from 'react'
import { ChevronRight, Package, Pencil, Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { ProductThumbnail } from '@/components/ui/product-thumbnail'
import { BareButton } from '@/components/ui/button'
import { type LunetaPeriod, type LunetaProduct } from './LunetaTable'
import { distributeVolume } from './goal-utils'
import styles from './LunetaTrackingTable.module.css'

type TrackingViewMode = 'volume' | 'revenue'

interface TrackingPerformanceData {
    products?: Array<{
        product_code?: string | null
        periods?: Array<{
            period: number
            real_vol?: number | null
            real_price?: number | null
        }>
    }>
}

interface LunetaTrackingTableProps {
    products: LunetaProduct[]
    periods: LunetaPeriod[]
    performanceData?: TrackingPerformanceData | null
    viewMode: TrackingViewMode
    selectedPeriod: number | null
    onEditGoals: () => void
    onSelectProduct: (sku: string) => void
}

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

const integerFormatter = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
})

const fmtMoney = (value: number) => `R$ ${currencyFormatter.format(value)}`
const fmtNumber = (value: number) => integerFormatter.format(value)
const fmtPercent = (value: number) =>
    `${value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`

function foldText(value: string): string {
    return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

interface ProductTrackingStats {
    target: number
    actual: number
    percent: number | null
    averageMargin: number | null
}

function calculateProductStats(
    product: LunetaProduct,
    periods: LunetaPeriod[],
    performanceData: TrackingPerformanceData | null | undefined,
    selectedPeriod: number | null,
    viewMode: TrackingViewMode,
    hasPerformance: boolean,
): ProductTrackingStats {
    const pVolumes = product.weeklyTargetVolumes && product.weeklyTargetVolumes.length > 0
        ? product.weeklyTargetVolumes
        : distributeVolume(product.targetVolume || 0, periods.length)

    const perfProduct = performanceData?.products?.find(
        (item) => item.product_code?.trim() === product.sku?.trim()
    )

    const consideredIndexes = periods
        .map((period, index) => ({ period, index }))
        .filter(({ period }) => selectedPeriod === null || period.number === selectedPeriod)

    let planVol = 0
    let planRev = 0
    let realVol = 0
    let realRev = 0
    let weightedMargin = 0
    let marginRevenue = 0
    let marginSum = 0
    let marginCount = 0

    consideredIndexes.forEach(({ period, index }) => {
        const vol = pVolumes[index] ?? 0
        const price = product.weeklyTargetPrices?.[index] || (product.cost ? product.cost * 1.5 : 0)
        const plannedRevenue = vol * price

        planVol += vol
        planRev += plannedRevenue

        const pPerf = perfProduct?.periods?.find((per) => per.period === period.number)
        const soldVol = pPerf?.real_vol || 0
        const soldPrice = pPerf?.real_price || price

        realVol += soldVol
        realRev += soldVol * soldPrice

        const margin = product.weeklyTargetMargins?.[index]
        if (margin !== undefined && margin !== null && Number.isFinite(margin)) {
            weightedMargin += margin * plannedRevenue
            marginRevenue += plannedRevenue
            marginSum += margin
            marginCount += 1
        }
    })

    const target = viewMode === 'volume' ? planVol : planRev
    const actual = viewMode === 'volume' ? realVol : realRev
    const percent = hasPerformance && target > 0 ? (actual / target) * 100 : null
    const averageMargin = marginCount === 0
        ? null
        : marginRevenue > 0
            ? weightedMargin / marginRevenue
            : marginSum / marginCount

    return { target, actual, percent, averageMargin }
}

export function LunetaTrackingTable({
    products,
    periods,
    performanceData,
    viewMode,
    selectedPeriod,
    onEditGoals,
    onSelectProduct,
}: LunetaTrackingTableProps) {
    const [search, setSearch] = useState('')
    const hasPerformance = Boolean(performanceData?.products)

    const filteredRows = useMemo(() => {
        const query = foldText(search.trim())
        if (!query) return products
        return products.filter((product) =>
            foldText(`${product.name} ${product.sku}`).includes(query)
        )
    }, [products, search])

    const rows = useMemo(
        () => filteredRows.map((product) => ({
            product,
            stats: calculateProductStats(
                product,
                periods,
                performanceData,
                selectedPeriod,
                viewMode,
                hasPerformance,
            ),
        })),
        [filteredRows, periods, performanceData, selectedPeriod, viewMode, hasPerformance]
    )

    const formatValue = (value: number) =>
        viewMode === 'volume' ? `${fmtNumber(value)} un.` : fmtMoney(value)

    return (
        <section className={styles.root} aria-label="Metas por produto">
            <div className={styles.sectionHead}>
                <h3 className={styles.sectionTitle}>
                    Metas por produto
                    <span className={styles.count}>{filteredRows.length}</span>
                </h3>

                <div className={styles.toolbar}>
                    <div className={styles.searchWrap}>
                        <Search className={styles.searchIcon} aria-hidden="true" />
                        <Input
                            type="text"
                            placeholder="Buscar produto ou SKU"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            aria-label="Buscar produto ou SKU"
                            className={styles.searchInput}
                        />
                        {search && (
                            <BareButton
                                type="button"
                                onClick={() => setSearch('')}
                                className={styles.clearSearch}
                                aria-label="Limpar busca"
                            >
                                <X className="size-3.5" aria-hidden="true" />
                            </BareButton>
                        )}
                    </div>

                    <BareButton
                        type="button"
                        onClick={onEditGoals}
                        className={styles.plainButton}
                    >
                        <Pencil size={14} aria-hidden="true" />
                        Editar metas
                    </BareButton>
                </div>
            </div>

            <div className={`${styles.tableHead}`}>
                <span>Produto</span>
                <span>Realizado</span>
                <span>Meta</span>
                <span>Atingimento</span>
                <span className={styles.optColumn}>Margem alvo</span>
            </div>

            {rows.length === 0 ? (
                <div className={styles.empty}>
                    Nenhum produto encontrado.{' '}
                    <button
                        type="button"
                        className={styles.emptyAction}
                        onClick={() => setSearch('')}
                    >
                        Limpar busca
                    </button>
                </div>
            ) : (
                rows.map(({ product, stats }) => {
                    const isFull = stats.percent !== null && stats.percent >= 100
                    const barWidth = Math.min(100, Math.max(0, stats.percent ?? 0))
                    const imageUrl = product.imageUrl ?? null

                    return (
                        <button
                            key={product.materialId || product.sku}
                            type="button"
                            className={styles.row}
                            onClick={() => onSelectProduct(product.sku)}
                        >
                            <span className={styles.productCell}>
                                <ProductThumbnail
                                    size="sm"
                                    src={imageUrl}
                                    alt={product.name}
                                    className="size-9 rounded-[8px] border-0 bg-[#f3f1f7] dark:bg-white/[0.06]"
                                    fallbackIcon={<Package className="size-4 text-[#9a94ab] stroke-[1.5]" />}
                                />
                                <span className={styles.productMeta}>
                                    <b title={product.name}>{product.name}</b>
                                    <small>{product.sku}</small>
                                </span>
                            </span>

                            <span>{hasPerformance ? formatValue(stats.actual) : '—'}</span>

                            <strong>{formatValue(stats.target)}</strong>

                            <span className={`${styles.completion} ${isFull ? styles.full : ''}`}>
                                <span className={styles.barTrack} aria-hidden="true">
                                    <span
                                        className={styles.barFill}
                                        style={{ width: `${barWidth}%` }}
                                    />
                                </span>
                                <span>
                                    {stats.percent === null ? '—' : fmtPercent(stats.percent)}
                                </span>
                            </span>

                            <span className={styles.optColumn}>
                                {stats.averageMargin === null ? '—' : fmtPercent(stats.averageMargin)}
                            </span>

                            <ChevronRight size={15} className={styles.chevron} aria-hidden="true" />
                        </button>
                    )
                })
            )}
        </section>
    )
}
