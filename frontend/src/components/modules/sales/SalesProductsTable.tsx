'use client'
import { BareButton } from "@/components/ui/button"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { memo, Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'framer-motion'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Clock3, Package, X, Search, SlidersHorizontal, Calculator, Target } from 'lucide-react'

import { useSyncStatus } from '@/hooks/use-sales'
import { formatCurrencyWithCents, formatNumber, cn } from '@/lib/utils'
import { getInventoryDetailHref } from '@/lib/routes'
import type { ProductPerformance } from '@/types/dashboard'
import { Spinner } from '@/components/ui/spinner'
import { EmptyState } from '@/components/ui/empty-state'
import { DataTablePagination } from '@/components/ui/pagination'
import { ProductChannelBreakdown } from '@/components/modules/sales/ProductChannelBreakdown'
import { ProductThumbnail } from '@/components/ui/product-thumbnail'
import styles from '@/features/sales-dashboard/sales-dashboard.module.css'
import { calculateAveragePricePerItem } from '@/lib/sales-metrics'

type ProductSortKey = 'product_name' | 'total_revenue' | 'average_ticket' | 'items' | 'acos' | 'tacos' | 'margin_percent'

const EXPAND_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const EXPAND_TRANSITION: Transition = { duration: 0.32, ease: EXPAND_EASE }
const REDUCED_TRANSITION: Transition = { duration: 0 }
const EXPANDED_ROW_ACCENT = 'inset 2px 0 0 color-mix(in srgb, var(--sales-accent) 55%, transparent)'
/** Mesmas larguras das colunas do cabeçalho editorial, para alinhar a tabela aninhada do detalhe. */
const PRODUCT_TABLE_COLUMN_WIDTHS = ['34%', '15%', '14%', '8%', '8%', '8%', '9.5%', '32px'] as const

function getFirstImageUrl(imageUrl?: string | null) {
    const firstImageUrl = imageUrl?.split(',')[0]?.trim()
    return firstImageUrl || null
}

/** Percentuais da tabela sempre no padrão brasileiro: "0,0%", "22,5%". */
function formatPercentPtBr(value: number) {
    return value.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
}

const MARGIN_BADGE_BASE = 'inline-flex items-center justify-center rounded-[6px] px-[7px] py-[3px] text-[12px] font-medium leading-none tabular-nums whitespace-nowrap'

function marginBadgeTone(margin: number) {
    if (margin >= 15) return 'bg-[#e6f6ef] text-[#118366] dark:bg-[#21443e] dark:text-[#72d8b2]'
    if (margin > 0) return 'bg-[#f0ebff] text-[#6842c2] dark:bg-[#40355a] dark:text-[#c3aafa]'
    return 'bg-[#fdecef] text-[#b43a55] dark:bg-[#44232f] dark:text-[#ff9da9]'
}

/** Flat editorial margin chip — no oval pill, no heavy border. */
function MarginTag({ value }: { value: number }) {
    return (
        <span className={cn(MARGIN_BADGE_BASE, marginBadgeTone(value))}>
            {formatPercentPtBr(value)}
        </span>
    )
}

interface SalesProductsTableProps {
    dataUpdatedAt: number
    endDate: Date
    products: ProductPerformance[]
    startDate: Date
    isUpdating?: boolean
    productSearch?: string
    onProductSearchChange?: (value: string) => void
    hideSearch?: boolean
    selectedChannels?: string[]
    /** Ação de exportação exibida ao lado da busca, no cabeçalho da tabela. */
    exportAction?: ReactNode
}

function getProductSortValue(product: ProductPerformance, key: ProductSortKey): string | number {
    if (key === 'items') return product.items_sold ?? product.orders_count ?? 0
    if (key === 'average_ticket') return calculateAveragePricePerItem(product.total_revenue, product.items_sold ?? product.orders_count)
    return product[key] ?? 0
}

function LastSyncBadge({ dataUpdatedAt }: { dataUpdatedAt: number }) {
    const { data: syncData } = useSyncStatus()
    const [nowTick, setNowTick] = useState(() => Date.now())

    useEffect(() => {
        const interval = setInterval(() => setNowTick(Date.now()), 30_000)
        return () => clearInterval(interval)
    }, [])

    const syncInfo = useMemo(() => {
        let syncDate: Date | null = null
        let isSourceSync = false
        if (syncData?.last_sync) {
            let value = syncData.last_sync.trim()
            if (value.includes('T') && !value.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(value)) value += 'Z'
            const parsedDate = new Date(value)
            if (!Number.isNaN(parsedDate.getTime())) {
                syncDate = parsedDate
                isSourceSync = true
            }
        }
        if (!syncDate && dataUpdatedAt) syncDate = new Date(dataUpdatedAt)
        if (!syncDate) return { text: 'Sincronizando...', tooltip: 'Obtendo dados de vendas do servidor...' }

        const elapsedMinutes = Math.floor(Math.max(0, nowTick - syncDate.getTime()) / 60_000)
        const elapsedHours = Math.floor(elapsedMinutes / 60)
        const elapsedDays = Math.floor(elapsedHours / 24)
        let elapsedText: string
        if (elapsedMinutes < 1) elapsedText = 'há menos de 1 min'
        else if (elapsedMinutes < 60) elapsedText = `há ${elapsedMinutes} min`
        else if (elapsedHours < 24) {
            const remainingMinutes = elapsedMinutes % 60
            elapsedText = elapsedHours < 4 && remainingMinutes > 0
                ? `há ${elapsedHours}h ${remainingMinutes}min`
                : `há ${elapsedHours} ${elapsedHours === 1 ? 'hora' : 'horas'}`
        } else elapsedText = `há ${elapsedDays} ${elapsedDays === 1 ? 'dia' : 'dias'}`

        return {
            text: `${isSourceSync ? 'Sincronizado' : 'Consultado'} ${elapsedText}`,
            tooltip: `${isSourceSync ? 'Última sincronização da fonte' : 'Última consulta desta página; sincronização da fonte não informada'}: ${format(syncDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
        }
    }, [syncData, dataUpdatedAt, nowTick])

    return (
        <div className="flex items-center gap-1.5 cursor-help select-none" title={syncInfo.tooltip}>
            <Clock3 className="size-3" aria-hidden="true" />
            <span>{syncInfo.text}</span>
        </div>
    )
}

export const SalesProductsTable = memo(function SalesProductsTable({
    dataUpdatedAt,
    endDate,
    products,
    startDate,
    isUpdating = false,
    productSearch: controlledSearch,
    onProductSearchChange,
    hideSearch = false,
    selectedChannels,
    exportAction,
}: SalesProductsTableProps) {
    const [internalSearch, setInternalSearch] = useState('')
    const isControlled = controlledSearch !== undefined
    const productSearch = isControlled ? controlledSearch : internalSearch

    const setProductSearch = (value: string) => {
        if (!isControlled) {
            setInternalSearch(value)
        }
        onProductSearchChange?.(value)
    }

    const [expandedSku, setExpandedSku] = useState<string | null>(null)
    const shouldReduceMotion = useReducedMotion() ?? false
    const [sortConfig, setSortConfig] = useState<{ key: ProductSortKey; direction: 'asc' | 'desc' }>({
        key: 'total_revenue',
        direction: 'desc',
    })
    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)

    const filteredAndSortedProducts = useMemo(() => {
        let list = [...products]
        if (productSearch.trim()) {
            const tokens = productSearch
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .trim()
                .split(/\s+/)
                .filter(Boolean)

            list = list.filter((product) => {
                const target = `${product.product_name || ''} ${product.product_sku || ''}`
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .toLowerCase()

                return tokens.every((token) => target.includes(token))
            })
        }

        return list.sort((a, b) => {
            const aValue = getProductSortValue(a, sortConfig.key)
            const bValue = getProductSortValue(b, sortConfig.key)

            if (typeof aValue === 'string' || typeof bValue === 'string') {
                const aText = String(aValue)
                const bText = String(bValue)
                return sortConfig.direction === 'asc'
                    ? aText.localeCompare(bText)
                    : bText.localeCompare(aText)
            }

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1
            return 0
        })
    }, [products, productSearch, sortConfig])

    const totalPages = Math.max(1, Math.ceil(filteredAndSortedProducts.length / pageSize))
    const safeCurrentPage = Math.min(currentPage, totalPages)
    const startIndex = (safeCurrentPage - 1) * pageSize
    const endIndex = Math.min(startIndex + pageSize, filteredAndSortedProducts.length)
    const paginatedProducts = useMemo(
        () => filteredAndSortedProducts.slice(startIndex, endIndex),
        [filteredAndSortedProducts, startIndex, endIndex],
    )

    const handleSort = (key: ProductSortKey) => {
        setSortConfig((current) => ({
            key,
            direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
        }))
        setCurrentPage(1)
    }

    // Re-triggers the staggered entrance only when the visible slice changes
    // (sort/page/size), not on every keystroke of the search filter.
    const rowAnimationEpoch = `${sortConfig.key}:${sortConfig.direction}:${safeCurrentPage}:${pageSize}`
    const staggerRowStyle = (index: number) => ({
        animationDelay: `${Math.min(index, 9) * 26}ms`,
        animationDuration: '320ms',
    })

    const columns = [
        ['product_name', 'Produto', 'left'],
        ['total_revenue', 'Faturamento', 'right'],
        ['average_ticket', 'Preço médio', 'right'],
        ['items', 'Itens', 'right'],
        ['acos', 'ACOS', 'right'],
        ['tacos', 'TACOS', 'right'],
        ['margin_percent', 'Margem', 'right'],
    ] as const

    return (
        <section id="products-table" className={styles.productsEditorial} aria-label="Desempenho por produto" aria-busy={isUpdating}>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-6 pb-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className={styles.productsTitle}>Produtos</h2>
                    <span className="min-w-[22px] rounded-[6px] bg-[var(--aurora-neutral,#f3f2f6)] px-1.5 py-0.5 text-center text-xs font-medium tabular-nums text-[var(--aurora-muted)] dark:bg-white/10">
                        {formatNumber(filteredAndSortedProducts.length)}
                    </span>
                    <span className={styles.syncHint}>
                        <LastSyncBadge dataUpdatedAt={dataUpdatedAt} />
                    </span>
                    {isUpdating && <Spinner size="xs" />}
                </div>

                <div className="flex w-full items-center gap-2 md:w-auto">
                    {!hideSearch && (
                        <div className="flex h-11 w-full min-w-0 items-center gap-2 rounded-[11px] border border-[var(--sales-border)] bg-[var(--sales-surface)] px-3 text-[var(--sales-muted)] transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-[var(--sales-accent)] md:h-[34px] md:w-[224px] md:gap-1.5 md:rounded-[8px] md:px-2.5">
                            <Search className="size-3.5 shrink-0" aria-hidden="true" />
                            <input
                                type="search"
                                aria-label="Buscar produto ou SKU"
                                placeholder="Buscar produto ou SKU"
                                value={productSearch}
                                onChange={(event) => {
                                    setProductSearch(event.target.value)
                                    setCurrentPage(1)
                                }}
                                className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-[13px] text-[var(--sales-ink)] shadow-none outline-none placeholder:text-[var(--sales-muted)] md:text-xs [&::-webkit-search-cancel-button]:appearance-none"
                            />
                            {productSearch && (
                                <BareButton
                                    type="button"
                                    onClick={() => {
                                        setProductSearch('')
                                        setCurrentPage(1)
                                    }}
                                    className="grid size-8 shrink-0 place-items-center rounded-[6px] text-[var(--sales-muted)] transition-[background-color,color,transform] duration-150 ease-out hover:bg-[var(--sales-subtle)] hover:text-[var(--sales-ink)] active:scale-90 motion-reduce:active:scale-100 md:size-5 md:rounded-[4px]"
                                    title="Limpar busca"
                                    aria-label="Limpar busca"
                                >
                                    <X className="size-3.5" />
                                </BareButton>
                            )}
                        </div>
                    )}
                    {exportAction}
                </div>
            </div>

            <div className="hidden w-full overflow-x-auto md:block">
                <Table className={styles.productsEditorialTable}>
                    <TableHeader>
                        <TableRow>
                            {columns.map(([key, label, align]) => (
                                <TableHead
                                    key={key}
                                    scope="col"
                                    aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                                >
                                    <BareButton
                                        type="button"
                                        onClick={() => handleSort(key)}
                                        className={cn(
                                            'inline-flex items-center gap-1 rounded-[5px] transition-[color,background-color,transform] duration-150 ease-out hover:text-[var(--sales-ink)] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sales-accent)] motion-reduce:active:scale-100',
                                            align === 'right' && 'w-full justify-end',
                                        )}
                                    >
                                        <span>{label}</span>
                                        {sortConfig.key === key && (
                                            <span
                                                key={sortConfig.direction}
                                                className="inline-flex animate-pop-in motion-reduce:animate-none"
                                            >
                                                {sortConfig.direction === 'asc'
                                                    ? <ArrowUp className="size-3.5 text-[var(--sales-accent-deep)]" aria-hidden="true" />
                                                    : <ArrowDown className="size-3.5 text-[var(--sales-accent-deep)]" aria-hidden="true" />}
                                            </span>
                                        )}
                                    </BareButton>
                                </TableHead>
                            ))}
                            <TableHead aria-label="Expandir detalhes" />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredAndSortedProducts.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className="p-6">
                                    <EmptyState size="sm" title="Nenhum produto encontrado" />
                                </TableCell>
                            </TableRow>
                        ) : (
                            paginatedProducts.map((product, index) => {
                                const isExpanded = expandedSku === product.product_sku
                                const margin = product.margin_percent || 0
                                const imageUrl = getFirstImageUrl(product.image_url)
                                const ordersCount = product.orders_count ?? 0
                                const itemsCount = product.items_sold ?? ordersCount

                                return (
                                    <Fragment key={`${rowAnimationEpoch}:${product.product_sku || index}`}>
                                        <TableRow
                                            onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                            aria-expanded={isExpanded}
                                            className="group animate-slide-up active:bg-[var(--sales-subtle)] motion-reduce:animate-none"
                                            style={staggerRowStyle(index)}
                                        >
                                            <TableCell
                                                className="transition-shadow duration-300 ease-out motion-reduce:transition-none"
                                                style={isExpanded ? { boxShadow: EXPANDED_ROW_ACCENT } : undefined}
                                            >
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <ProductThumbnail
                                                        src={imageUrl}
                                                        alt={product.product_name}
                                                        size="sm"
                                                        className="size-9 rounded-[8px] border-0 bg-[#f3f1f7] transition-transform duration-200 ease-out group-hover:scale-[1.04] dark:bg-white/[0.06]"
                                                        fallbackIcon={<Package className="size-4 text-[#9a94ab] stroke-[1.5]" />}
                                                    />
                                                    <div className="flex min-w-0 flex-col">
                                                        <span className="truncate text-[13.5px] font-medium text-[var(--sales-ink)]" title={product.product_name}>{product.product_name}</span>
                                                        <Link
                                                            href={getInventoryDetailHref(product.product_sku || '', 'vendas')}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className={cn(styles.skuCode, 'truncate')}
                                                            title="Ver detalhes de inventário e estoque deste SKU"
                                                        >
                                                            {product.product_sku || 'SKU não informado'}
                                                        </Link>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <span className="text-[13px] font-semibold tabular-nums text-[var(--sales-ink)]">{formatCurrencyWithCents(product.total_revenue)}</span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="tabular-nums">{formatCurrencyWithCents(calculateAveragePricePerItem(product.total_revenue, product.items_sold ?? product.orders_count))}</span>
                                            </TableCell>
                                            <TableCell>
                                                <span
                                                    className="tabular-nums"
                                                    title={ordersCount !== itemsCount ? `${formatNumber(ordersCount)} pedidos` : undefined}
                                                >
                                                    {formatNumber(itemsCount)}
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="tabular-nums">{formatPercentPtBr(product.acos ?? 0)}</span>
                                            </TableCell>
                                            <TableCell>
                                                <span className="tabular-nums">{formatPercentPtBr(product.tacos ?? 0)}</span>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center justify-end">
                                                    <MarginTag value={margin} />
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center justify-end">
                                                    <ChevronRight
                                                        className={cn(
                                                            'size-[15px] text-[var(--sales-muted)] transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-[var(--sales-ink)] motion-reduce:transition-none',
                                                            isExpanded && 'rotate-90',
                                                        )}
                                                        aria-hidden="true"
                                                    />
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                        <TableRow className="hover:bg-transparent">
                                            <TableCell colSpan={8} className="p-0">
                                                <AnimatePresence initial={false}>
                                                    {isExpanded && (
                                                        <motion.div
                                                            key={`product-breakdown-${product.product_sku || index}`}
                                                            initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
                                                            animate={{ height: 'auto', opacity: 1, y: 0 }}
                                                            exit={shouldReduceMotion ? { height: 0, opacity: 0, y: 0 } : { height: 0, opacity: 0, y: -6 }}
                                                            transition={shouldReduceMotion ? REDUCED_TRANSITION : EXPAND_TRANSITION}
                                                            className="overflow-hidden will-change-[height,opacity,transform]"
                                                        >
                                                            <div className="p-0">
                                                                <table className={styles.productsEditorialTable} style={{ minWidth: 0 }}>
                                                                    <colgroup>
                                                                        {PRODUCT_TABLE_COLUMN_WIDTHS.map((width, columnIndex) => (
                                                                            <col key={`${width}-${columnIndex}`} style={{ width }} />
                                                                        ))}
                                                                    </colgroup>
                                                                    <TableBody>
                                                                        <ProductChannelBreakdown
                                                                            sku={product.product_sku || ''}
                                                                            productName={product.product_name}
                                                                            startDate={startDate}
                                                                            endDate={endDate}
                                                                            selectedChannels={selectedChannels}
                                                                            colSpan={8}
                                                                        />
                                                                    </TableBody>
                                                                </table>
                                                            </div>
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </TableCell>
                                        </TableRow>
                                    </Fragment>
                                )
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Mobile: lista editorial (sem cartões aninhados), alvos de toque
                confortáveis e detalhe por canal expansível. */}
            <div className="md:hidden">
                {filteredAndSortedProducts.length === 0 ? (
                    <div className="py-4">
                        <EmptyState size="sm" title="Nenhum produto encontrado" />
                    </div>
                ) : (
                    paginatedProducts.map((product, index) => {
                        const margin = product.margin_percent || 0
                        const imageUrl = getFirstImageUrl(product.image_url)
                        const isExpanded = expandedSku === product.product_sku
                        const ordersCount = product.orders_count ?? 0
                        const itemsCount = product.items_sold ?? ordersCount

                        return (
                            <article
                                key={`${rowAnimationEpoch}:${product.product_sku || index}`}
                                className={cn(
                                    styles.mobileProductRow,
                                    'animate-slide-up transition-shadow duration-300 ease-out motion-reduce:animate-none motion-reduce:transition-none',
                                )}
                                style={{
                                    ...staggerRowStyle(index),
                                    ...(isExpanded ? { boxShadow: EXPANDED_ROW_ACCENT } : undefined),
                                }}
                            >
                                <BareButton
                                    type="button"
                                    aria-expanded={isExpanded}
                                    aria-label={`${isExpanded ? 'Recolher' : 'Abrir'} detalhes de ${product.product_name}`}
                                    onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                    className={cn(styles.mobileProductMain, 'transition-transform duration-150 ease-out active:scale-[0.99] motion-reduce:active:scale-100')}
                                >
                                    <ProductThumbnail
                                        src={imageUrl}
                                        alt={product.product_name}
                                        size="md"
                                        className={styles.mobileProductThumb}
                                        fallbackIcon={<Package className="size-4 text-[var(--sales-muted)] stroke-[1.5]" />}
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex items-start justify-between gap-3">
                                            <span className="min-w-0">
                                                <span className={styles.mobileProductName}>{product.product_name}</span>
                                                <span className={styles.mobileProductSku}>{product.product_sku || 'SKU não informado'}</span>
                                            </span>
                                            <MarginTag value={margin} />
                                        </span>
                                    </span>
                                </BareButton>

                                <div className={styles.mobileProductMetrics}>
                                    <div>
                                        <span className={styles.mobileMetricLabel}>Faturamento</span>
                                        <strong className={styles.mobileMetricValue}>{formatCurrencyWithCents(product.total_revenue)}</strong>
                                    </div>
                                    <div>
                                        <span className={styles.mobileMetricLabel}>Preço médio</span>
                                        <strong className={styles.mobileMetricValue}>{formatCurrencyWithCents(calculateAveragePricePerItem(product.total_revenue, product.items_sold ?? product.orders_count))}</strong>
                                    </div>
                                    <div>
                                        <span className={styles.mobileMetricLabel}>Itens</span>
                                        <strong className={styles.mobileMetricValue}>
                                            {formatNumber(itemsCount)}
                                            <em className={styles.mobileMetricNote}> ({formatNumber(ordersCount)} ped.)</em>
                                        </strong>
                                    </div>
                                    <div>
                                        <span className={styles.mobileMetricLabel}>ACOS / TACOS</span>
                                        <strong className={styles.mobileMetricValue}>
                                            {formatPercentPtBr(product.acos ?? 0)}
                                            <em className={styles.mobileMetricNote}> · {formatPercentPtBr(product.tacos ?? 0)}</em>
                                        </strong>
                                    </div>
                                </div>

                                <div className={styles.mobileProductActions}>
                                    <Link
                                        href={getInventoryDetailHref(product.product_sku || '', 'vendas')}
                                        className={cn(styles.mobileProductLink, 'transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100')}
                                        title="Ver estoque, lead time e pedidos em trânsito deste SKU"
                                    >
                                        <SlidersHorizontal className="size-3" aria-hidden="true" />
                                        <span>Estoque</span>
                                    </Link>
                                    <Link
                                        href={`/vendas/viabilidade-margem?sku=${encodeURIComponent(product.product_sku || '')}`}
                                        className={cn(styles.mobileProductLink, 'transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100')}
                                        title="Simular preço, comissões e margem para este produto"
                                    >
                                        <Calculator className="size-3" aria-hidden="true" />
                                        <span>Simulador</span>
                                    </Link>
                                    <Link
                                        href="/vendas/luneta"
                                        className={cn(styles.mobileProductLink, 'transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100')}
                                        title="Conferir ritmo de metas e preço mínimo tolerado na Luneta"
                                    >
                                        <Target className="size-3" aria-hidden="true" />
                                        <span>Metas (Luneta)</span>
                                    </Link>
                                    <BareButton
                                        type="button"
                                        aria-expanded={isExpanded}
                                        onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                        className={cn(styles.mobileProductToggle, 'transition-transform duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100')}
                                    >
                                        <span>{isExpanded ? 'Ocultar canais' : 'Ver canais'}</span>
                                        <ChevronDown
                                            className={cn(
                                                'size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none',
                                                isExpanded && 'rotate-180',
                                            )}
                                            aria-hidden="true"
                                        />
                                    </BareButton>
                                </div>

                                <AnimatePresence initial={false}>
                                    {isExpanded && (
                                        <motion.div
                                            key={`mobile-breakdown-${product.product_sku || index}`}
                                            initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -6 }}
                                            animate={{ height: 'auto', opacity: 1, y: 0 }}
                                            exit={shouldReduceMotion ? { height: 0, opacity: 0, y: 0 } : { height: 0, opacity: 0, y: -6 }}
                                            transition={shouldReduceMotion ? REDUCED_TRANSITION : EXPAND_TRANSITION}
                                            className="overflow-hidden will-change-[height,opacity,transform]"
                                        >
                                            <div className={styles.mobileProductBreakdown} style={{ marginTop: 0, paddingTop: 10 }}>
                                                <ProductChannelBreakdown
                                                    sku={product.product_sku || ''}
                                                    productName={product.product_name}
                                                    startDate={startDate}
                                                    endDate={endDate}
                                                    renderMode="cards"
                                                    selectedChannels={selectedChannels}
                                                />
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </article>
                        )
                    })
                )}
            </div>

            {filteredAndSortedProducts.length > pageSize && (
                <div className={styles.productsPagination}>
                    <DataTablePagination
                        currentPage={safeCurrentPage}
                        totalPages={totalPages}
                        onPageChange={setCurrentPage}
                        totalItems={filteredAndSortedProducts.length}
                        pageSize={pageSize}
                        pageSizeOptions={[10, 20, 50]}
                        onPageSizeChange={(size) => {
                            setPageSize(size)
                            setCurrentPage(1)
                        }}
                        itemLabel="produtos"
                    />
                </div>
            )}
        </section>
    )
})
