'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { memo, Fragment, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Package } from 'lucide-react'

import { useSyncStatus } from '@/hooks/use-sales'
import { formatCurrencyWithCents, formatNumber, cn } from '@/lib/utils'
import type { ProductPerformance } from '@/types/dashboard'
import { Input } from '@/components/ui/input'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

const ProductChannelBreakdown = dynamic(
    () => import('@/components/modules/sales/ProductChannelBreakdown').then((module) => module.ProductChannelBreakdown),
    {
        ssr: false,
        loading: () => (
            <div className="p-4 text-xs text-muted-foreground">
                Carregando detalhamento por canal...
            </div>
        ),
    },
)

type ProductSortKey = 'product_name' | 'total_revenue' | 'items' | 'acos' | 'tacos' | 'margin_percent'

interface SalesProductsTableProps {
    dataUpdatedAt: number
    endDate: Date
    products: ProductPerformance[]
    startDate: Date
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
            <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', syncData?.status === 'offline' ? 'bg-amber-500' : 'bg-emerald-500')} />
            <span>{syncInfo.text}</span>
        </div>
    )
}

export const SalesProductsTable = memo(function SalesProductsTable({
    dataUpdatedAt,
    endDate,
    products,
    startDate,
}: SalesProductsTableProps) {
    const [productSearch, setProductSearch] = useState('')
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
            const query = productSearch.toLowerCase().trim()
            list = list.filter((product) =>
                product.product_name?.toLowerCase().includes(query) ||
                product.product_sku?.toLowerCase().includes(query),
            )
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

    const getSortIcon = (key: ProductSortKey) => {
        if (sortConfig.key !== key) {
            return <ArrowUpDown className="ml-1 h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        }
        return sortConfig.direction === 'asc'
            ? <ArrowUp className="ml-1 h-3 w-3 text-foreground dark:text-[#ededed]" />
            : <ArrowDown className="ml-1 h-3 w-3 text-foreground dark:text-[#ededed]" />
    }

    return (
        <div id="products-table" className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0 w-full">
            <div className="px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-3 border-b border-border bg-muted/20">
                <h3 className="text-sm font-semibold text-foreground tracking-tight">Produtos Vendidos</h3>
                <LastSyncBadge dataUpdatedAt={dataUpdatedAt} />
            </div>

            <div className="p-4 border-b border-border bg-card flex items-center justify-between gap-4">
                <div className="w-full max-w-xs sm:max-w-sm">
                    <Input
                        placeholder="Filtrar produtos..."
                        value={productSearch}
                        onChange={(event) => {
                            setProductSearch(event.target.value)
                            setCurrentPage(1)
                        }}
                        className="h-11 sm:h-8 px-3 text-sm sm:text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none"
                    />
                </div>
            </div>

            <div className="hidden md:block w-full overflow-x-auto">
                <table className="w-full text-left border-collapse font-sans">
                    <thead>
                        <tr className="border-b border-border text-xs font-semibold text-foreground bg-card">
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
                                    className={`${padding} py-3 font-semibold text-xs text-foreground text-left cursor-pointer select-none group`}
                                    onClick={() => handleSort(key)}
                                >
                                    <div className="flex items-center gap-1">
                                        {label} {getSortIcon(key)}
                                    </div>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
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
                                const imageUrl = product.image_url || null

                                return (
                                    <Fragment key={product.product_sku || index}>
                                        <tr
                                            onClick={() => setExpandedSku(isExpanded ? null : (product.product_sku || null))}
                                            className={cn(
                                                "border-b border-border/60 hover:bg-muted/40 transition-colors cursor-pointer group",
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
                                                                ? "bg-muted text-foreground shadow-2xs"
                                                                : "bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                                                        )}
                                                        aria-label={isExpanded ? "Recolher canais" : "Expandir canais"}
                                                    >
                                                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                    </button>
                                                    <div className="w-8 h-8 rounded-full bg-muted/60 border border-border flex items-center justify-center text-muted-foreground shrink-0 overflow-hidden">
                                                        {imageUrl ? (
                                                            <Image src={imageUrl} alt={product.product_name} width={32} height={32} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <Package className="w-4 h-4 text-muted-foreground/70" />
                                                        )}
                                                    </div>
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
                                                <span className={cn(
                                                    'inline-flex items-center justify-center w-[64px] py-0.5 rounded-full text-[11px] font-semibold font-mono tabular-nums border text-center shadow-2xs',
                                                    margin >= 15
                                                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                                                        : margin > 0
                                                            ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
                                                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
                                                )}>
                                                    {margin.toFixed(1)}%
                                                </span>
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
            <div className="md:hidden divide-y divide-border">
                {filteredAndSortedProducts.length === 0 ? (
                    <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                        Nenhum produto encontrado.
                    </div>
                ) : (
                    paginatedProducts.map((product, index) => {
                        const margin = product.margin_percent || 0
                        const imageUrl = product.image_url || null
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
                                    <div className="mt-0.5 flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted/60 text-muted-foreground">
                                        {imageUrl ? (
                                            <Image src={imageUrl} alt="" width={44} height={44} className="h-full w-full object-cover" />
                                        ) : (
                                            <Package className="size-5" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-foreground">{product.product_name}</p>
                                                <p className="mt-0.5 truncate text-xs font-mono text-muted-foreground">{product.product_sku || `SKU-${startIndex + index + 1}`}</p>
                                            </div>
                                            <span className={cn(
                                                'shrink-0 inline-flex items-center justify-center min-w-[58px] rounded-full border px-2 py-0.5 text-xs font-semibold font-mono tabular-nums shadow-2xs',
                                                margin >= 15
                                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                                                    : margin > 0
                                                        ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
                                                        : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20',
                                            )}>
                                                {margin.toFixed(1)}%
                                            </span>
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

            <div className="border-t border-border px-4 py-3 sm:px-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between flex-wrap gap-3 sm:gap-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Rows per page</span>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                className="min-h-11 sm:h-[26px] px-2 bg-transparent border border-border rounded-md text-xs text-foreground flex items-center gap-1.5 hover:bg-muted/40 transition-colors cursor-pointer"
                            >
                                <span>{pageSize}</span>
                                <ChevronDown className="w-3 h-3 text-muted-foreground" />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="min-w-[65px] p-1 bg-popover border border-border rounded-md shadow-md">
                            {[10, 20, 50, 100].map((size) => (
                                <DropdownMenuItem
                                    key={size}
                                    onClick={() => {
                                        setPageSize(size)
                                        setCurrentPage(1)
                                    }}
                                    className={cn(
                                        'text-xs px-2.5 py-1 rounded cursor-pointer justify-center',
                                        pageSize === size ? 'bg-muted text-foreground font-semibold' : 'text-muted-foreground',
                                    )}
                                >
                                    {size}
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                <div className="flex items-center justify-between gap-3 sm:gap-4">
                    <span className="text-xs text-muted-foreground tabular-nums">
                        {filteredAndSortedProducts.length === 0 ? '0 of 0' : `${startIndex + 1} - ${endIndex} of ${filteredAndSortedProducts.length}`}
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            aria-label="Página anterior"
                            disabled={safeCurrentPage <= 1}
                            onClick={() => setCurrentPage((page) => Math.max(page - 1, 1))}
                            className="size-11 sm:size-[26px] rounded-md border border-border bg-transparent hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
                        >
                            <ChevronLeft className="w-3 h-3" />
                        </button>

                        {Array.from({ length: totalPages }, (_, index) => index + 1)
                            .filter((page) => page === 1 || page === totalPages || Math.abs(page - safeCurrentPage) <= 1)
                            .map((page, index, pages) => {
                                const previousPage = pages[index - 1]
                                const showEllipsis = previousPage && page - previousPage > 1

                                return (
                                    <Fragment key={page}>
                                        {showEllipsis && <span className="px-1 text-xs text-muted-foreground">...</span>}
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(page)}
                                            className={cn(
                                                'size-11 sm:size-[26px] text-xs rounded-md flex items-center justify-center transition-colors cursor-pointer',
                                                safeCurrentPage === page
                                                    ? 'border border-border bg-transparent text-foreground font-bold'
                                                    : 'text-muted-foreground hover:text-foreground font-normal',
                                            )}
                                        >
                                            {page}
                                        </button>
                                    </Fragment>
                                )
                            })}

                        <button
                            type="button"
                            aria-label="Próxima página"
                            disabled={safeCurrentPage >= totalPages}
                            onClick={() => setCurrentPage((page) => Math.min(page + 1, totalPages))}
                            className="size-11 sm:size-[26px] rounded-md border border-border bg-transparent hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
                        >
                            <ChevronRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
})
