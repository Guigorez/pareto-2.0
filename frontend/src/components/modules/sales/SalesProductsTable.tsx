'use client'
import { BareButton } from "@/components/ui/button"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { memo, Fragment, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import Link from 'next/link'
import { ChevronDown, ChevronUp, Clock3, X, SlidersHorizontal, Calculator, Target, ExternalLink } from 'lucide-react'

import { useSyncStatus } from '@/hooks/use-sales'
import { formatCurrencyWithCents, formatNumber, cn } from '@/lib/utils'
import type { ProductPerformance } from '@/types/dashboard'
import { SortArrow } from '@/components/ui/sort-arrow'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { EmptyState } from '@/components/ui/empty-state'
import { MarginBadge } from '@/components/ui/margin-badge'
import { DataTablePagination } from '@/components/ui/pagination'
import { ProductChannelBreakdown } from '@/components/modules/sales/ProductChannelBreakdown'
import { ProductThumbnail } from '@/components/ui/product-thumbnail'
import styles from '@/features/sales-dashboard/sales-dashboard.module.css'
import { calculateAveragePricePerItem } from '@/lib/sales-metrics'

type ProductSortKey = 'product_name' | 'total_revenue' | 'average_ticket' | 'items' | 'acos' | 'tacos' | 'margin_percent'

function getFirstImageUrl(imageUrl?: string | null) {
    const firstImageUrl = imageUrl?.split(',')[0]?.trim()
    return firstImageUrl || null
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

    return (
        <section id="products-table" className={`${styles.products} card-surface-elevated`} aria-label="Desempenho por produto" aria-busy={isUpdating}>
            <div className={styles.tableHeading}>
                <div>
                    <div className="flex items-center gap-2">
                        <h2 className={styles.panelTitle}>Produtos</h2>
                        {isUpdating && <Spinner size="xs" />}
                    </div>
                </div>
                <div className={styles.tableMeta}>
                    <span>{formatNumber(filteredAndSortedProducts.length)} {filteredAndSortedProducts.length === 1 ? 'produto' : 'produtos'}</span>
                    <LastSyncBadge dataUpdatedAt={dataUpdatedAt} />
                </div>
            </div>

            {!hideSearch && <div className="p-4 border-b border-border flex items-center justify-between gap-4">
                <div className="w-full max-w-xs sm:max-w-sm relative">
                    <Input
                        placeholder="Filtrar produtos..."
                        value={productSearch}
                        onChange={(event) => {
                            setProductSearch(event.target.value)
                            setCurrentPage(1)
                        }}
                        className="h-10 sm:h-8 pl-3 pr-8 text-xs bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg placeholder:text-muted-foreground text-foreground shadow-none"
                    />
                    {productSearch && (
                        <BareButton
                            type="button"
                            onClick={() => {
                                setProductSearch('')
                                setCurrentPage(1)
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors cursor-pointer"
                            title="Limpar filtro"
                        >
                            <X className="w-3.5 h-3.5" />
                        </BareButton>
                    )}
                </div>
            </div>}

            <div className="hidden md:block w-full overflow-x-auto">
                <Table className={styles.productsTable}>
                    <TableHeader>
                        <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-900/30">
                            {([
                                ['product_name', 'Produto', 'px-6'],
                                ['total_revenue', 'Faturamento', 'px-4'],
                                ['average_ticket', 'Preço médio/item', 'px-4'],
                                ['items', 'Itens', 'px-4'],
                                ['acos', 'Acos', 'px-4'],
                                ['tacos', 'Tacos', 'px-4'],
                                ['margin_percent', 'Margem', 'px-6'],
                            ] as const).map(([key, label, padding]) => (
                                <TableHead
                                    key={key}
                                    scope="col"
                                    aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
                                    className={padding}
                                >
                                    <BareButton type="button" onClick={() => handleSort(key)}>
                                        <span>{label}</span>
                                        <SortArrow
                                            active={sortConfig.key === key}
                                            direction={sortConfig.direction}
                                        />
                                    </BareButton>
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                        {filteredAndSortedProducts.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} className="p-6">
                                    <EmptyState size="sm" title="Nenhum produto encontrado" />
                                </TableCell>
                            </TableRow>
                        ) : (
                            paginatedProducts.map((product, index) => {
                                const isExpanded = expandedSku === product.product_sku
                                const margin = product.margin_percent || 0
                                const imageUrl = getFirstImageUrl(product.image_url)

                                return (
                                    <Fragment key={product.product_sku || index}>
                                        <TableRow
                                            onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                            className={cn(
                                                "hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 transition-colors cursor-pointer group",
                                                isExpanded && "bg-zinc-50/60 dark:bg-zinc-900/30"
                                            )}
                                        >
                                            <TableCell className="px-6 py-3.5 text-left">
                                                <div className="flex items-center gap-3">
                                                    <BareButton
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            setExpandedSku(isExpanded ? null : (product.product_sku || null))
                                                        }}
                                                        className={cn(
                                                            "w-6 h-6 rounded-md border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                                                            isExpanded
                                                                ? "bg-zinc-100 dark:bg-zinc-800 text-foreground"
                                                                : "bg-zinc-50/50 dark:bg-[#18181b] text-muted-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-foreground"
                                                        )}
                                                        aria-label={isExpanded ? "Recolher canais" : "Expandir canais"}
                                                        aria-expanded={isExpanded}
                                                    >
                                                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                    </BareButton>
                                                    <ProductThumbnail
                                                        src={imageUrl}
                                                        alt={product.product_name}
                                                        size="sm"
                                                    />
                                                    <div className="flex min-w-0 flex-1 items-baseline gap-2">
                                                        <p className="table-product-name min-w-0 truncate text-foreground" title={product.product_name}>{product.product_name}</p>
                                                        <Link
                                                            href={`/vendas/inventario/${encodeURIComponent(product.product_sku || '')}`}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="shrink-0 text-[11px] font-mono text-muted-foreground hover:text-primary hover:underline transition-colors"
                                                            title="Ver detalhes de inventário e estoque deste SKU"
                                                        >
                                                            {product.product_sku || 'SKU não informado'}
                                                        </Link>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="px-4 py-3.5 text-right font-normal text-xs text-foreground tabular-nums">
                                                {formatCurrencyWithCents(product.total_revenue)}
                                            </TableCell>
                                            <TableCell className="px-4 py-3.5 text-right font-normal text-xs text-foreground tabular-nums">
                                                {formatCurrencyWithCents(calculateAveragePricePerItem(product.total_revenue, product.items_sold ?? product.orders_count))}
                                            </TableCell>
                                            <TableCell className="px-4 py-3.5 text-left">
                                                <p className="text-xs font-normal text-foreground tabular-nums">{formatNumber(product.items_sold ?? product.orders_count)}</p>
                                                <p className="text-[11px] text-muted-foreground tabular-nums">{formatNumber(product.orders_count)} ped.</p>
                                            </TableCell>
                                            <TableCell className="px-4 py-3.5 text-left text-xs text-muted-foreground tabular-nums">
                                                {product.acos ? `${product.acos.toFixed(1)}%` : '0.0%'}
                                            </TableCell>
                                            <TableCell className="px-4 py-3.5 text-left text-xs text-muted-foreground tabular-nums">
                                                {product.tacos ? `${product.tacos.toFixed(1)}%` : '0.0%'}
                                            </TableCell>
                                            <TableCell className="px-6 py-3.5 text-left">
                                                <MarginBadge value={margin} />
                                            </TableCell>
                                        </TableRow>
                                        {isExpanded && (
                                            <ProductChannelBreakdown
                                                sku={product.product_sku || ''}
                                                productName={product.product_name}
                                                startDate={startDate}
                                                endDate={endDate}
                                                selectedChannels={selectedChannels}
                                            />
                                        )}
                                    </Fragment>
                                )
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Mobile summary cards keep the primary sales signals visible without
                forcing a six-column table into a narrow viewport. */}
            <div className="md:hidden divide-y divide-border">
                {filteredAndSortedProducts.length === 0 ? (
                    <div className="p-4">
                        <EmptyState size="sm" title="Nenhum produto encontrado" />
                    </div>
                ) : (
                    paginatedProducts.map((product, index) => {
                        const margin = product.margin_percent || 0
                        const imageUrl = getFirstImageUrl(product.image_url)
                        const isExpanded = expandedSku === product.product_sku

                        return (
                            <div key={product.product_sku || index} className="p-3.5 sm:px-4 sm:py-4">
                                <BareButton
                                    type="button"
                                    aria-expanded={isExpanded}
                                    aria-label={`${isExpanded ? 'Recolher' : 'Abrir'} detalhes de ${product.product_name}`}
                                    onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                    className="flex w-full items-start gap-3 text-left"
                                >
                                    <ProductThumbnail
                                        src={imageUrl}
                                        alt={product.product_name}
                                        size="md"
                                        className="mt-0.5 shrink-0"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-start justify-between gap-2.5">
                                            <div className="min-w-0">
                                                <p className="line-clamp-2 text-xs font-semibold leading-snug text-foreground">{product.product_name}</p>
                                                <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{product.product_sku || 'SKU não informado'}</p>
                                            </div>
                                            <MarginBadge value={margin} />
                                        </div>
                                    </div>
                                </BareButton>
                                <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg border border-border/60 bg-zinc-50/60 dark:bg-zinc-900/40 p-2.5 text-xs">
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">Faturamento</span>
                                        <span className="font-medium tabular-nums text-foreground">{formatCurrencyWithCents(product.total_revenue)}</span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">Preço médio/item</span>
                                        <span className="font-medium tabular-nums text-foreground">{formatCurrencyWithCents(calculateAveragePricePerItem(product.total_revenue, product.items_sold ?? product.orders_count))}</span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">Itens</span>
                                        <span className="font-medium tabular-nums text-foreground">{formatNumber(product.items_sold ?? product.orders_count)}</span>
                                        <span className="ml-1 text-[11px] text-muted-foreground">({formatNumber(product.orders_count)} ped.)</span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">ACOS</span>
                                        <span className="font-medium tabular-nums text-foreground">{product.acos ? `${product.acos.toFixed(1)}%` : '0.0%'}</span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">TACOS</span>
                                        <span className="font-medium tabular-nums text-foreground">{product.tacos ? `${product.tacos.toFixed(1)}%` : '0.0%'}</span>
                                    </div>
                                </div>

                                {/* Contextual Navigation Shortcuts & Channel Toggle */}
                                <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap text-xs">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <Link
                                            href={`/vendas/inventario/${encodeURIComponent(product.product_sku || '')}`}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/60 hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 text-[11px] font-medium text-foreground transition-colors"
                                            title="Ver estoque, lead time e pedidos em trânsito deste SKU"
                                        >
                                            <SlidersHorizontal className="size-3 text-muted-foreground" />
                                            <span>Estoque</span>
                                        </Link>
                                        <Link
                                            href={`/vendas/viabilidade-margem?sku=${encodeURIComponent(product.product_sku || '')}`}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/60 hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 text-[11px] font-medium text-foreground transition-colors"
                                            title="Simular preço, comissões e margem para este produto"
                                        >
                                            <Calculator className="size-3 text-muted-foreground" />
                                            <span>Simulador</span>
                                        </Link>
                                        <Link
                                            href={`/vendas/luneta`}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-zinc-100/80 dark:bg-zinc-800/60 hover:bg-zinc-200/80 dark:hover:bg-zinc-700/80 text-[11px] font-medium text-foreground transition-colors"
                                            title="Conferir ritmo de metas e preço mínimo tolerado na Luneta"
                                        >
                                            <Target className="size-3 text-muted-foreground" />
                                            <span>Metas (Luneta)</span>
                                        </Link>
                                    </div>
                                    <BareButton
                                        type="button"
                                        onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 cursor-pointer"
                                    >
                                        <span>{isExpanded ? 'Ocultar canais' : 'Ver canais'}</span>
                                        {isExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                                    </BareButton>
                                </div>
                                {isExpanded && (
                                    <div className="mt-3 space-y-2">
                                        <ProductChannelBreakdown
                                            sku={product.product_sku || ''}
                                            productName={product.product_name}
                                            startDate={startDate}
                                            endDate={endDate}
                                            renderMode="cards"
                                            selectedChannels={selectedChannels}
                                        />
                                    </div>
                                )}
                            </div>
                        )
                    })
                )}
            </div>

            <div className={styles.tablePagination}>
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
        </section>
    )
})
