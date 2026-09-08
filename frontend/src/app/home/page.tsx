'use client'

import React, { useEffect, useMemo, useState } from "react"
import { startOfMonth, endOfMonth } from "date-fns"
import { useSalesDashboard } from "@/hooks/use-sales"
import { useInventory } from "@/hooks/use-inventory"
import { useUserContext } from "@/context/UserContext"
import { fetchHomeHub, HomeHubData } from "@/api/home"
import { RefreshCw } from "lucide-react"
import { Spinner } from "@/components/ui/spinner"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert } from "@/components/ui/alert"
import { Area, AreaChart, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts"
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider"
import { formatCurrency } from "@/lib/utils"

function getHttpStatus(error: unknown): number | undefined {
    if (error && typeof error === 'object' && 'response' in error) {
        const res = (error as { response?: { status?: number } }).response
        return res?.status
    }
    return undefined
}

export default function Home() {
    const { currentUser, isLoading: isUserLoading, activeCompanySlug } = useUserContext()
    const { chartPalette } = useThemeCustomizer()
    const primaryChartColor = chartPalette?.[0] || "#059669"

    const today = useMemo(() => new Date(), [])
    const startDate = useMemo(() => startOfMonth(today), [today])
    const endDate = useMemo(() => endOfMonth(today), [today])

    // Data Fetching
    const {
        data: salesData,
        isLoading: isSalesLoading,
        isError: isSalesError,
        error: salesError,
        refetch: refetchSales,
        isFetching: isSalesFetching,
    } = useSalesDashboard({ startDate, endDate })

    const {
        data: inventoryData,
        isLoading: isInventoryLoading,
        isError: isInventoryError,
        error: inventoryError,
        refetch: refetchInventory,
        isFetching: isInventoryFetching,
    } = useInventory(1000)

    const [hubData, setHubData] = useState<HomeHubData | null>(null)
    const [isHubLoading, setIsHubLoading] = useState(true)
    const [isHubError, setIsHubError] = useState(false)

    // Interactive State for Focus Lens
    const [activeLens, setActiveLens] = useState<'none' | 'sales' | 'alerts'>('none')
    const toggleLens = (lens: 'sales' | 'alerts') => {
        if (activeLens === lens) setActiveLens('none')
        else setActiveLens(lens)
    }

    useEffect(() => {
        let active = true

        const loadHomeHub = async () => {
            if (!currentUser?.id) {
                if (active) setIsHubLoading(false)
                return
            }

            setIsHubLoading(true)
            setIsHubError(false)

            try {
                const data = await fetchHomeHub()
                if (active) {
                    setHubData(data)
                }
            } catch (error) {
                if (active) {
                    console.error("Failed to load Home hub", error)
                    setIsHubError(true)
                }
            } finally {
                if (active) {
                    setIsHubLoading(false)
                }
            }
        }

        void loadHomeHub()

        return () => {
            active = false
        }
    }, [currentUser?.id, activeCompanySlug])

    // Permissões
    const isSalesForbidden = getHttpStatus(salesError) === 403
    const isInventoryForbidden = getHttpStatus(inventoryError) === 403

    // Processed Data
    const stockAlerts = useMemo(() => {
        if (!inventoryData) return []
        return inventoryData.filter(i => i.quantity <= 0)
    }, [inventoryData])

    const chartData = salesData?.kpi_series?.total_revenue || []
    const hasChartData = chartData.length > 0

    // Header Status
    const hasAnyError = isSalesError || isInventoryError || isHubError
    const isAnyLoading = isSalesLoading || isInventoryLoading || isHubLoading

    const statusBadge = useMemo(() => {
        if (hasAnyError) {
            return (
                <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-500 font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Atenção: sincronização parcial
                </span>
            )
        }
        if (isAnyLoading) {
            return (
                <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                    <Spinner size="xs" color="muted" />
                    Atualizando painel
                </span>
            )
        }
        return (
            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-500 font-medium">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Consultas sincronizadas
            </span>
        )
    }, [hasAnyError, isAnyLoading])

    if (isUserLoading) {
        return (
            <div className="flex min-h-dvh w-full items-center justify-center px-4">
                <div className="flex flex-col items-center gap-4">
                    <Spinner size="lg" color="muted" />
                    <p className="text-sm font-medium text-muted-foreground">Carregando centro de inteligência...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-[85dvh] flex flex-col justify-center max-w-5xl mx-auto px-3 py-6 sm:px-4 sm:py-8 animate-page-enter">
            <div className="grid grid-cols-1 gap-12 items-center">
                <div className="space-y-7 max-w-3xl mx-auto w-full sm:space-y-10">
                    
                    {/* Header: Date & Status */}
                    <div className="flex flex-col items-center gap-2 border-b border-border pb-4 sm:pb-6">
                        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest flex-wrap justify-center">
                            <span>{new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(today)}</span>
                            <span>•</span>
                            {statusBadge}
                        </div>
                    </div>

                    <div className="relative z-10 space-y-6 text-xl leading-snug text-muted-foreground font-light text-center sm:space-y-8 sm:text-2xl md:text-3xl">
                        
                        {/* Bloco 1: Faturamento e Vendas */}
                        {isSalesLoading && !salesData ? (
                            <p>
                                Consultando dados de faturamento do período para atualizar suas{' '}
                                <button
                                    type="button"
                                    onClick={() => toggleLens('sales')}
                                    className="font-medium transition-colors border-b border-dashed pb-0.5 hover:opacity-80 cursor-pointer"
                                    style={{ color: primaryChartColor, borderColor: primaryChartColor }}
                                >
                                    métricas de receita
                                </button>...
                            </p>
                        ) : isSalesError && !salesData ? (
                            <p className="text-rose-600 dark:text-rose-400">
                                {isSalesForbidden
                                    ? 'Acesso não autorizado às informações de faturamento.'
                                    : 'Não foi possível consultar os dados de faturamento do período.'}{' '}
                                <button
                                    type="button"
                                    onClick={() => toggleLens('sales')}
                                    className="font-medium underline transition-colors hover:opacity-80 cursor-pointer"
                                >
                                    Ver detalhes
                                </button>.
                            </p>
                        ) : (
                            <p>
                                Acompanhe o faturamento do período através das suas{' '}
                                <button
                                    type="button"
                                    onClick={() => toggleLens('sales')}
                                    className="font-medium transition-colors border-b border-dashed pb-0.5 hover:opacity-80 cursor-pointer"
                                    style={{ color: primaryChartColor, borderColor: primaryChartColor }}
                                >
                                    métricas de receita
                                </button>.
                                {isSalesError && (
                                    <span className="ml-2 text-xs font-normal text-amber-600 dark:text-amber-400">
                                        (falha na atualização)
                                    </span>
                                )}
                            </p>
                        )}

                        {/* Expanding Lens: Sales */}
                        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'sales' ? 'max-h-[600px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                            {isSalesLoading && !salesData ? (
                                <div className="p-8 bg-card border border-border shadow-2xs rounded-xl flex flex-col items-center justify-center gap-3">
                                    <Spinner size="md" color="muted" />
                                    <p className="text-xs text-muted-foreground">Carregando métricas de receita...</p>
                                </div>
                            ) : isSalesError && !salesData ? (
                                <div className="p-6 bg-card border border-rose-200 dark:border-rose-900/40 shadow-2xs rounded-xl text-left">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                        <div className="space-y-1">
                                            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
                                                {isSalesForbidden ? 'Acesso não autorizado às métricas de receita' : 'Falha na consulta de faturamento'}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {isSalesForbidden ? 'Sua conta não possui permissão para consultar dados de vendas.' : 'Não foi possível carregar os dados de vendas no momento.'}
                                            </p>
                                        </div>
                                        {!isSalesForbidden && (
                                            <button
                                                type="button"
                                                onClick={() => void refetchSales()}
                                                disabled={isSalesFetching}
                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {isSalesFetching ? <Spinner size="xs" variant="current" /> : <RefreshCw className="h-3 w-3" />}
                                                Tentar novamente
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 bg-card border border-border shadow-2xs rounded-xl text-left sm:p-6">
                                    {/* Aviso de dados anteriores / stale */}
                                    {isSalesError && (
                                        <Alert variant="warning" size="compact" className="mb-4">
                                            <div className="flex items-center justify-between gap-2 w-full">
                                                <span>Falha ao atualizar dados mais recentes. Exibindo dados anteriores consultados.</span>
                                                <button
                                                    type="button"
                                                    onClick={() => void refetchSales()}
                                                    disabled={isSalesFetching}
                                                    className="inline-flex items-center gap-1 font-medium underline hover:no-underline cursor-pointer disabled:opacity-50 shrink-0"
                                                >
                                                    {isSalesFetching ? <Spinner size="xs" variant="current" /> : <RefreshCw className="h-3 w-3" />}
                                                    Recarregar
                                                </button>
                                            </div>
                                        </Alert>
                                    )}

                                    <div className="flex justify-between items-end mb-6">
                                        <div>
                                            <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Faturamento MTD</p>
                                            <p className="text-3xl font-medium font-mono mt-1 tabular-nums" style={{ color: primaryChartColor }}>
                                                {salesData?.kpis?.total_revenue !== undefined ? formatCurrency(salesData.kpis.total_revenue) : '—'}
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Vendas (Sessão)</p>
                                            {isHubLoading ? (
                                                <Skeleton className="inline-block h-6 w-10 mt-1" />
                                            ) : isHubError ? (
                                                <span className="text-xs font-mono text-muted-foreground mt-1 block" title="Não foi possível carregar dados da sessão">
                                                    Indisponível
                                                </span>
                                            ) : (
                                                <p className="text-xl font-medium font-mono text-foreground mt-1 tabular-nums">
                                                    {hubData?.team?.sales_today ?? 0}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {hasChartData ? (
                                        <div className="h-[150px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={chartData}>
                                                    <defs>
                                                        <linearGradient id="colorValueLight" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor={primaryChartColor} stopOpacity={0.25} />
                                                            <stop offset="95%" stopColor={primaryChartColor} stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <CartesianGrid vertical={false} stroke="rgba(0,0,0,0.05)" />
                                                    <XAxis dataKey="date" hide axisLine={false} tickLine={false} />
                                                    <YAxis hide domain={['dataMin - 1000', 'dataMax + 1000']} axisLine={false} tickLine={false} />
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: 'var(--card)', color: 'var(--card-foreground)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                                                        itemStyle={{ color: primaryChartColor, fontFamily: 'monospace' }}
                                                        labelStyle={{ display: 'none' }}
                                                    />
                                                    <Area type="monotone" dataKey="value" stroke={primaryChartColor} strokeWidth={2} fillOpacity={1} fill="url(#colorValueLight)" />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    ) : (
                                        <div className="h-[120px] w-full flex flex-col items-center justify-center border border-dashed border-border rounded-lg p-4 text-center">
                                            <p className="text-xs text-muted-foreground">Nenhum registro de faturamento no período selecionado.</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Bloco 2: Rupturas e Estoque */}
                        {isInventoryLoading && !inventoryData ? (
                            <p>
                                Consultando níveis de estoque na amostra de produtos...
                            </p>
                        ) : isInventoryError && !inventoryData ? (
                            <p className="text-rose-600 dark:text-rose-400">
                                {isInventoryForbidden
                                    ? 'Acesso não autorizado às informações de estoque.'
                                    : 'Não foi possível consultar os níveis de estoque.'}{' '}
                                <button
                                    type="button"
                                    onClick={() => toggleLens('alerts')}
                                    className="font-medium underline transition-colors hover:opacity-80 cursor-pointer"
                                >
                                    Ver status do estoque
                                </button>.
                            </p>
                        ) : stockAlerts.length > 0 ? (
                            <p>
                                Identificamos {stockAlerts.length} {stockAlerts.length === 1 ? 'produto com ruptura' : 'produtos com ruptura'} na amostra consultada (até 1.000 itens), gerando{' '}
                                <button
                                    type="button"
                                    onClick={() => toggleLens('alerts')}
                                    className={`font-medium transition-colors border-b border-dashed pb-0.5 cursor-pointer ${activeLens === 'alerts' ? 'text-rose-600 border-rose-600' : 'text-foreground border-slate-300 hover:text-rose-600 hover:border-rose-600'}`}
                                >
                                    alertas de estoque
                                </button>{' '}
                                que demandam atenção.
                                {isInventoryError && (
                                    <span className="ml-2 text-xs font-normal text-amber-600 dark:text-amber-400">
                                        (falha na atualização)
                                    </span>
                                )}
                            </p>
                        ) : (
                            <p>
                                Nenhuma ruptura identificada nos produtos consultados (amostra de até 1.000 itens) ao verificar os{' '}
                                <button 
                                    type="button"
                                    onClick={() => toggleLens('alerts')}
                                    className={`font-medium transition-colors border-b border-dashed pb-0.5 cursor-pointer ${activeLens === 'alerts' ? 'text-emerald-600 border-emerald-600' : 'text-foreground border-slate-300 hover:text-emerald-600 hover:border-emerald-600'}`}
                                >
                                    níveis de estoque
                                </button>.
                                {isInventoryError && (
                                    <span className="ml-2 text-xs font-normal text-amber-600 dark:text-amber-400">
                                        (falha na atualização)
                                    </span>
                                )}
                            </p>
                        )}

                        {/* Expanding Lens: Alerts */}
                        <div className={`overflow-hidden transition-all duration-500 ease-in-out ${activeLens === 'alerts' ? 'max-h-[500px] opacity-100 mt-8 mb-12' : 'max-h-0 opacity-0 m-0'}`}>
                            {isInventoryLoading && !inventoryData ? (
                                <div className="p-8 bg-card border border-border shadow-2xs rounded-xl flex flex-col items-center justify-center gap-3">
                                    <Spinner size="md" color="muted" />
                                    <p className="text-xs text-muted-foreground">Carregando níveis de estoque...</p>
                                </div>
                            ) : isInventoryError && !inventoryData ? (
                                <div className="p-6 bg-card border border-rose-200 dark:border-rose-900/40 shadow-2xs rounded-xl text-left">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                        <div className="space-y-1">
                                            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">
                                                {isInventoryForbidden ? 'Acesso não autorizado aos dados de estoque' : 'Falha na consulta de estoque'}
                                            </p>
                                            <p className="text-xs text-muted-foreground">
                                                {isInventoryForbidden ? 'Sua conta não possui permissão para consultar o inventário.' : 'Não foi possível consultar os níveis de estoque no momento.'}
                                            </p>
                                        </div>
                                        {!isInventoryForbidden && (
                                            <button
                                                type="button"
                                                onClick={() => void refetchInventory()}
                                                disabled={isInventoryFetching}
                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {isInventoryFetching ? <Spinner size="xs" variant="current" /> : <RefreshCw className="h-3 w-3" />}
                                                Tentar novamente
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className={`p-6 border shadow-2xs rounded-xl text-left ${stockAlerts.length > 0 ? 'bg-rose-50/50 border-rose-200 dark:bg-rose-950/20 dark:border-rose-900/40' : 'bg-card border-border'}`}>
                                    {/* Aviso de dados anteriores / stale */}
                                    {isInventoryError && (
                                        <Alert variant="warning" size="compact" className="mb-4">
                                            <div className="flex items-center justify-between gap-2 w-full">
                                                <span>Falha ao atualizar dados de estoque. Exibindo dados anteriores consultados.</span>
                                                <button
                                                    type="button"
                                                    onClick={() => void refetchInventory()}
                                                    disabled={isInventoryFetching}
                                                    className="inline-flex items-center gap-1 font-medium underline hover:no-underline cursor-pointer disabled:opacity-50 shrink-0"
                                                >
                                                    {isInventoryFetching ? <Spinner size="xs" variant="current" /> : <RefreshCw className="h-3 w-3" />}
                                                    Recarregar
                                                </button>
                                            </div>
                                        </Alert>
                                    )}

                                    <div className="space-y-3">
                                        {stockAlerts.length > 0 ? (
                                            <>
                                                <div className="flex items-center justify-between pb-2 border-b border-rose-200/60 dark:border-rose-900/40">
                                                    <span className="text-xs font-medium text-rose-900 dark:text-rose-300">
                                                        Rupturas identificadas (amostra de até 1.000 itens)
                                                    </span>
                                                    <span className="text-xs font-mono text-rose-700 dark:text-rose-400">
                                                        Total: {stockAlerts.length}
                                                    </span>
                                                </div>
                                                {stockAlerts.slice(0, 3).map((item, i) => (
                                                    <div key={item.material_id ?? i} className="flex justify-between items-center text-sm group">
                                                        <div className="flex flex-col">
                                                            <span className="font-medium text-foreground">{item.product_name}</span>
                                                            {item.sku && <span className="text-[11px] font-mono text-muted-foreground">SKU: {item.sku}</span>}
                                                        </div>
                                                        <span className="text-xs font-mono text-rose-600 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded">
                                                            Qtd: {item.quantity}
                                                        </span>
                                                    </div>
                                                ))}
                                                {stockAlerts.length > 3 && (
                                                    <p className="text-xs text-muted-foreground pt-1">
                                                        E mais {stockAlerts.length - 3} produtos com estoque zerado na amostra consultada.
                                                    </p>
                                                )}
                                            </>
                                        ) : (
                                            <p className="text-sm text-muted-foreground">
                                                Nenhuma ruptura identificada nos produtos consultados (amostra de até 1.000 itens).
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                    </div>
                </div>
            </div>
        </div>
    )
}
