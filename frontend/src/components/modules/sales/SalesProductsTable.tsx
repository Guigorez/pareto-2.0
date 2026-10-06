'use client'

import { memo, Fragment, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronDown, ChevronUp, Loader2, X } from 'lucide-react'

import { useSyncStatus } from '@/hooks/use-sales'
import { formatCurrencyWithCents, formatNumber, cn } from '@/lib/utils'
import type { ProductPerformance } from '@/types/dashboard'
import { SortArrow } from '@/components/ui/sort-arrow'
import { Input } from '@/components/ui/input'
import { MarginBadge } from '@/components/ui/margin-badge'
import { DataTablePagination } from '@/components/ui/pagination'
import { ProductChannelBreakdown } from '@/components/modules/sales/ProductChannelBreakdown'
import { ProductThumbnail } from '@/components/ui/product-thumbnail'
import { StatusDot } from '@/components/ui/status-dot'

type ProductSortKey = 'product_name' | 'total_revenue' | 'items' | 'acos' | 'tacos' | 'margin_percent'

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
}

function getProductSortValue(product: ProductPerformance, key: ProductSortKey): string | number {
    if (key === 'items') return product.items_sold || product.orders_count || 0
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
        if (syncData?.last_sync) {
            let value = syncData.last_sync.trim()
            if (value.includes('T') && !value.endsWith('Z') && !/[+-]\d{2}(:\d{2})?$/.test(value)) value += 'Z'
            const parsedDate = new Date(value)
            if (!Number.isNaN(parsedDate.getTime())) syncDate = parsedDate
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
            text: `Atualizado ${elapsedText} (${format(syncDate, 'HH:mm', { locale: ptBR })})`,
            tooltip: `Última sincronização com SQL Server: ${format(syncDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
        }
    }, [syncData, dataUpdatedAt, nowTick])

    return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium cursor-help select-none" title={syncInfo.tooltip}>
            <StatusDot variant={syncData?.status === 'offline' ? 'warning' : 'online'} ping={syncData?.status !== 'offline'} size="sm" />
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
        <div id="products-table" className={cn("relative border border-border rounded-lg bg-card overflow-hidden min-w-0 w-full transition-colors duration-200", isUpdating && "border-primary/30 shadow-xs")}>
            {isUpdating && (
                <div className="absolute top-0 inset-x-0 h-0.5 bg-primary/10 overflow-hidden pointer-events-none z-10">
                    <div className="w-full h-full bg-gradient-to-r from-transparent via-primary to-transparent animate-shimmer" />
                </div>
            )}
            <div className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-3 border-b border-border bg-muted/20">
                <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground tracking-tight">Produtos Vendidos</h3>
                    {isUpdating && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary shrink-0 opacity-80" />
                    )}
                </div>
                <LastSyncBadge dataUpdatedAt={dataUpdatedAt} />
            </div>

            <div className="p-4 border-b border-border bg-card flex items-center justify-between gap-4">
                <div className="w-full max-w-xs sm:max-w-sm relative">
                    <Input
                        placeholder="Filtrar produtos..."
                        value={productSearch}
                        onChange={(event) => {
                            setProductSearch(event.target.value)
                            setCurrentPage(1)
                        }}
                        className="h-10 sm:h-8 pl-3 pr-8 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none"
                    />
                    {productSearch && (
                        <button
                            type="button"
                            onClick={() => {
                                setProductSearch('')
                                setCurrentPage(1)
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors"
                            title="Limpar filtro"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            <div className={cn("hidden md:block w-full overflow-x-auto transition-opacity duration-200", isUpdating && "opacity-60")}>
                <table className="w-full text-left border-collapse font-sans">
                    <thead>
                        <tr className="border-b border-border text-xs font-medium text-muted-foreground bg-card">
                            {([
                                ['product_name', 'Produto', 'px-6'],
                                ['total_revenue', 'Faturamento', 'px-4'],
                                ['items', 'Itens', 'px-4'],
                                ['acos', 'ACOS', 'px-4'],
                                ['tacos', 'TACOS', 'px-4'],
                                ['margin_percent', 'Margem', 'px-6'],
                            ] as const).map(([key, label, padding]) => (
                                <th
                                    key={key}
                                    className={`${padding} py-3 font-medium text-xs text-muted-foreground hover:text-foreground transition-colors text-left cursor-pointer select-none group`}
                                    onClick={() => handleSort(key)}
                                >
                                    <div className="flex items-center gap-1">
                                        <span>{label}</span>
                                        <SortArrow
                                            active={sortConfig.key === key}
                                            direction={sortConfig.direction}
                                        />
                                    </div>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="[&_tr:last-child]:border-b-0">
                        {filteredAndSortedProducts.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-10 text-center text-xs text-muted-foreground">
                                    Nenhum produto encontrado.
                                </td>
                            </tr>
                        ) : (
                            paginatedProducts.map((product, index) => {
                                const isExpanded = expandedSku === product.product_sku
                                const margin = product.margin_percent || 0
                                const imageUrl = getFirstImageUrl(product.image_url)

                                return (
                                    <Fragment key={product.product_sku || index}>
                                        <tr
                                            onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                            className={cn(
                                                "border-b border-border hover:bg-muted/40 transition-colors cursor-pointer group",
                                                isExpanded && "bg-muted/20"
                                            )}
                                        >
                                            <td className="px-6 py-3.5 text-left">
                                                <div className="flex items-center gap-3">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            setExpandedSku(isExpanded ? null : (product.product_sku || null))
                                                        }}
                                                        className={cn(
                                                            "w-6 h-6 rounded-md border border-border flex items-center justify-center shrink-0 transition-colors cursor-pointer",
                                                            isExpanded
                                                                ? "bg-muted text-foreground"
                                                                : "bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                                                        )}
                                                        aria-label={isExpanded ? "Recolher canais" : "Expandir canais"}
                                                    >
                                                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                    </button>
                                                    <ProductThumbnail
                                                        src={imageUrl}
                                                        alt={product.product_name}
                                                        size="sm"
                                                    />
                                                    <div className="min-w-0 max-w-[280px]">
                                                        <p className="text-xs font-semibold text-foreground truncate">{product.product_name}</p>
                                                        <p className="text-[11px] font-mono text-muted-foreground">{product.product_sku || `SKU-${startIndex + index + 1}`}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 text-left font-bold text-xs text-foreground tabular-nums">
                                                {formatCurrencyWithCents(product.total_revenue)}
                                            </td>
                                            <td className="px-4 py-3.5 text-left">
                                                <p className="text-xs font-medium text-foreground tabular-nums">{formatNumber(product.items_sold || product.orders_count)}</p>
                                                <p className="text-[10px] text-muted-foreground tabular-nums">{formatNumber(product.orders_count)} ped.</p>
                                            </td>
                                            <td className="px-4 py-3.5 text-left text-xs text-muted-foreground tabular-nums">
                                                {product.acos ? `${product.acos.toFixed(1)}%` : '0.0%'}
                                            </td>
                                            <td className="px-4 py-3.5 text-left text-xs text-muted-foreground tabular-nums">
                                                {product.tacos ? `${product.tacos.toFixed(1)}%` : '0.0%'}
                                            </td>
                                            <td className="px-6 py-3.5 text-left">
                                                <MarginBadge value={margin} />
                                            </td>
                                        </tr>
                                        {isExpanded && (
                                            <ProductChannelBreakdown
                                                sku={product.product_sku || ''}
                                                productName={product.product_name}
                                                imageUrl={imageUrl}
                                                startDate={startDate}
                                                endDate={endDate}
                                            />
                                        )}
                                    </Fragment>
                                )
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* Mobile summary cards keep the primary sales signals visible without
                forcing a six-column table into a narrow viewport. */}
            <div className={cn("md:hidden divide-y divide-border transition-opacity duration-200", isUpdating && "opacity-60")}>
                {filteredAndSortedProducts.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                        Nenhum produto encontrado.
                    </div>
                ) : (
                    paginatedProducts.map((product, index) => {
                        const margin = product.margin_percent || 0
                        const imageUrl = getFirstImageUrl(product.image_url)
                        const isExpanded = expandedSku === product.product_sku

                        return (
                            <div key={product.product_sku || index} className="px-4 py-4">
                                <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    aria-label={`${isExpanded ? 'Recolher' : 'Abrir'} detalhes de ${product.product_name}`}
                                    onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                    className="flex w-full items-start gap-3 text-left"
                                >
                                    <ProductThumbnail
                                        src={imageUrl}
                                        alt={product.product_name}
                                        size="lg"
                                        className="mt-0.5"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-foreground">{product.product_name}</p>
                                                <p className="mt-0.5 truncate text-xs font-mono text-muted-foreground">{product.product_sku || `SKU-${startIndex + index + 1}`}</p>
                                            </div>
                                            <MarginBadge value={margin} />
                                        </div>
                                    </div>
                                </button>
                                <div className="ml-14 mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                                    <div>
                                        <span className="block text-muted-foreground">Faturamento</span>
                                        <span className="font-semibold tabular-nums text-foreground">{formatCurrencyWithCents(product.total_revenue)}</span>
                                    </div>
                                    <div>
                                        <span className="block text-muted-foreground">Itens</span>
                                        <span className="font-semibold tabular-nums text-foreground">{formatNumber(product.items_sold || product.orders_count)}</span>
                                        <span className="ml-1 text-muted-foreground">({formatNumber(product.orders_count)} ped.)</span>
                                    </div>
                                    <div>
                                        <span className="block text-muted-foreground">ACOS</span>
                                        <span className="font-medium tabular-nums text-foreground">{product.acos ? `${product.acos.toFixed(1)}%` : '0.0%'}</span>
                                    </div>
                                    <div>
                                        <span className="block text-muted-foreground">TACOS</span>
                                        <span className="font-medium tabular-nums text-foreground">{product.tacos ? `${product.tacos.toFixed(1)}%` : '0.0%'}</span>
                                    </div>
                                </div>
                                {isExpanded && (
                                    <div className="ml-14 mt-3 space-y-2">
                                        <ProductChannelBreakdown
                                            sku={product.product_sku || ''}
                                            productName={product.product_name}
                                            imageUrl={imageUrl}
                                            startDate={startDate}
                                            endDate={endDate}
                                            renderMode="cards"
                                        />
                                    </div>
                                )}
                            </div>
                        )
                    })
                )}
            </div>

            <div className="border-t border-border px-4 py-3 sm:px-6 bg-card">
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
        </div>
    )
})
