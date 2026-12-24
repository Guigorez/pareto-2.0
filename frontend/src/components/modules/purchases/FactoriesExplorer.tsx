"use client"

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { 
    getFactories, 
    deleteFactory, 
    SupplierFactory, 
    getMoldFactories, 
    deleteMoldFactory, 
    MoldFactory 
} from "@/api/factory"
import { getOperations } from "@/api/purchase"
import { FactoryFormDialog } from "@/components/modules/purchases/factories/FactoryFormDialog"
import { MoldFormDialog } from "@/components/modules/purchases/factories/MoldFormDialog"
import { useUserContext } from "@/context/UserContext"
import { BareButton, Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { 
    Building2, 
    Factory, 
    Wrench, 
    Ship, 
    Landmark, 
    Plus, 
    Search, 
    X, 
    Edit2, 
    Trash2, 
    Copy, 
    Check, 
    Phone, 
    MapPin, 
    UserCheck,
    FileCheck,
    ArrowUpRight,
    ChevronRight
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
    formatBrl,
    formatCbm,
    formatUsd,
} from "@/features/compras/aurora/import-metrics"
import {
    buildFactorySummaries,
    FACTORY_BAR_COLORS,
    normalizeFactoryName,
} from "@/features/compras/aurora/factory-metrics"
import styles from "@/features/compras/aurora/importacoes-aurora.module.css"

export interface FactoriesExplorerHandle {
    openCreate: () => void
}

interface FactoriesExplorerProps {
    initialTab?: "products" | "molds"
    hideHeader?: boolean
    currency?: "brl" | "usd"
}

const formatUnits = (value: number) =>
    new Intl.NumberFormat("pt-BR").format(Math.max(0, Math.round(value)))

const EASE_CURVE = "cubic-bezier(0.22, 1, 0.36, 1)"

const cardActionClass =
    "inline-flex size-7 max-md:size-9 shrink-0 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[var(--aurora-soft)] motion-safe:transition-[background-color,color,translate,scale] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:-translate-y-px motion-safe:active:scale-90 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]"

const cardMotionClass =
    "motion-safe:animate-slide-up motion-reduce:animate-none motion-safe:transition-[translate,box-shadow,border-color,background-color,color]! motion-safe:duration-300! motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]! motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-[0_16px_32px_-24px_rgba(33,30,48,0.45)] motion-reduce:transition-none! motion-reduce:hover:translate-y-0"

const rowMotionClass =
    "animate-in fade-in slide-in-from-bottom-1 duration-300 fill-mode-backwards motion-reduce:animate-none motion-safe:transition-[background-color,translate,color]! motion-safe:duration-200! motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]! motion-safe:hover:-translate-y-px motion-reduce:transition-none!"

const searchMotionClass =
    "motion-safe:transition-[border-color,box-shadow,background-color]! motion-safe:duration-200! motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]! motion-reduce:transition-none!"

export const FactoriesExplorer = forwardRef<FactoriesExplorerHandle, FactoriesExplorerProps>(
    function FactoriesExplorer({ initialTab = "products", hideHeader = false, currency = "brl" }, ref) {
        const { activeCompanySlug } = useUserContext()
        const [search, setSearch] = useState("")
        const [factorySearch, setFactorySearch] = useState("")
        const [activeTab, setActiveTab] = useState<"products" | "molds">(initialTab)
        const [formMode, setFormMode] = useState<"factory" | "mold" | null>(null)

        const [editingFactory, setEditingFactory] = useState<SupplierFactory | null>(null)
        const [editingMold, setEditingMold] = useState<MoldFactory | null>(null)
        const [deletingItem, setDeletingItem] = useState<{ id: number; name: string; type: "factory" | "mold" } | null>(null)
        const [copiedId, setCopiedId] = useState<string | null>(null)

        const queryClient = useQueryClient()

        useEffect(() => {
            setActiveTab(initialTab)
        }, [initialTab])

        const { data: factories = [], isLoading: isLoadingFactories } = useQuery({
            queryKey: ['factories', activeCompanySlug],
            queryFn: () => getFactories(),
        })

        const { data: operations = [], isLoading: isLoadingOperations } = useQuery({
            queryKey: ['import-operations', activeCompanySlug],
            queryFn: () => getOperations(),
        })

        const { data: moldFactories = [], isLoading: isLoadingMolds } = useQuery({
            queryKey: ['mold-factories', activeCompanySlug, search],
            queryFn: () => getMoldFactories(search),
        })

        const deleteFactoryMutation = useMutation({
            mutationFn: deleteFactory,
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ['factories'] })
                toast.success("Fábrica excluída com sucesso.")
                setDeletingItem(null)
            },
            onError: () => {
                toast.error("Erro ao excluir fábrica.")
                setDeletingItem(null)
            }
        })

        const deleteMoldMutation = useMutation({
            mutationFn: deleteMoldFactory,
            onSuccess: () => {
                queryClient.invalidateQueries({ queryKey: ['mold-factories'] })
                toast.success("Fábrica de Molde excluída com sucesso.")
                setDeletingItem(null)
            },
            onError: () => {
                toast.error("Erro ao excluir fábrica de molde.")
                setDeletingItem(null)
            }
        })

        const openFactoryDialog = useCallback((factory: SupplierFactory | null = null) => {
            setEditingFactory(factory)
            setEditingMold(null)
            setFormMode("factory")
        }, [])

        const openMoldDialog = useCallback((mold: MoldFactory | null = null) => {
            setEditingMold(mold)
            setEditingFactory(null)
            setFormMode("mold")
        }, [])

        useImperativeHandle(
            ref,
            () => ({
                openCreate: () => openFactoryDialog(null),
            }),
            [openFactoryDialog],
        )

        const handleEditFactory = (factory: SupplierFactory) => {
            openFactoryDialog(factory)
        }

        const handleEditMold = (mold: MoldFactory) => {
            openMoldDialog(mold)
        }

        const handleCopyBankDetails = (factory: SupplierFactory | MoldFactory, idKey: string) => {
            const accountNumber = 'beneficiary_account' in factory
                ? factory.beneficiary_account
                : (factory as SupplierFactory).beneficiary_account_number
            const lines = [
                `Beneficiário: ${factory.beneficiary_name || 'N/I'}`,
                `Banco: ${factory.beneficiary_bank || 'N/I'}`,
                `Conta: ${accountNumber || 'N/I'}`,
                `SWIFT: ${factory.swift_code || 'N/I'}`,
            ]
            if ('bank_code' in factory && factory.bank_code) {
                lines.push(`Bank Code: ${factory.bank_code}`)
            }
            if ('branch_code' in factory && factory.branch_code) {
                lines.push(`Branch Code: ${factory.branch_code}`)
            }
            if (factory.beneficiary_bank_address) {
                lines.push(`Endereço Banco: ${factory.beneficiary_bank_address}`)
            }
            if (factory.beneficiary_address) {
                lines.push(`Endereço Beneficiário: ${factory.beneficiary_address}`)
            }
            const text = lines.join('\n')

            navigator.clipboard.writeText(text)
            setCopiedId(idKey)
            toast.success("Dados bancários copiados para a área de transferência!")
            setTimeout(() => setCopiedId(null), 2000)
        }

        const factorySummaries = useMemo(
            () => buildFactorySummaries(factories, operations),
            [factories, operations],
        )

        const filteredFactorySummaries = useMemo(() => {
            const query = normalizeFactoryName(factorySearch)
            if (!query) return factorySummaries
            return factorySummaries.filter(({ factory }) => {
                const haystack = [
                    factory.name,
                    factory.factory_name,
                    factory.signatory_company,
                    factory.port_of_loading,
                    factory.shipper_name,
                ]
                    .map(normalizeFactoryName)
                    .join(" ")
                return haystack.includes(query)
            })
        }, [factorySummaries, factorySearch])

        const isLoadingSummaries = isLoadingFactories || isLoadingOperations

        return (
            <div
                className={cn(
                    "min-w-0 text-zinc-950 dark:text-zinc-50",
                    !hideHeader && "min-h-dvh bg-background p-3 sm:p-6 lg:p-8 pb-[calc(4rem+env(safe-area-inset-bottom))]",
                )}
            >
                {activeTab === "products" && (
                    <div className="min-w-0">
                        {isLoadingSummaries ? (
                            <div className={styles.factoryTiles}>
                                {[1, 2, 3, 4].map((i) => (
                                    <div
                                        key={i}
                                        className={cn(
                                            styles.factoryTile,
                                            "pointer-events-none animate-in fade-in duration-300 fill-mode-backwards motion-reduce:animate-none",
                                        )}
                                        style={{
                                            animationDelay: `${(i - 1) * 45}ms`,
                                            animationTimingFunction: EASE_CURVE,
                                        }}
                                    >
                                        <div className={cn(styles.factoryTileHead, "min-w-0 flex-1")}>
                                            <Skeleton className="size-[46px] shrink-0 rounded-[13px]" />
                                            <div className="w-full min-w-0 space-y-2">
                                                <Skeleton className="h-4 w-2/3" />
                                                <Skeleton className="h-3 w-1/2" />
                                            </div>
                                        </div>
                                        <div className={styles.factoryVolume}>
                                            <Skeleton className="h-3 w-16" />
                                            <Skeleton className="h-2 flex-1 rounded-full" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className={styles.factoryTiles}>
                                {factorySummaries.map((summary, index) => {
                                    const { factory } = summary
                                    const portLabel = summary.port || "Porto não informado"
                                    const copied = copiedId === `factory-${factory.id}`
                                    return (
                                        <article
                                            key={factory.id}
                                            className={cn(styles.factoryTile, "group", cardMotionClass)}
                                            style={{
                                                animationDelay: `${Math.min(index, 8) * 45}ms`,
                                                animationTimingFunction: EASE_CURVE,
                                            }}
                                        >
                                            <div className={cn(styles.factoryTileHead, "min-w-0 flex-1")}>
                                                <span className={styles.factoryGlyph}>
                                                    <Factory className="size-6" aria-hidden="true" />
                                                </span>
                                                <div className={styles.factoryTileMeta}>
                                                    <b title={factory.name}>{factory.name}</b>
                                                    <small title={`${portLabel} · ${summary.operationCount} embarques`}>
                                                        {portLabel} · {summary.operationCount} embarques
                                                    </small>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => handleEditFactory(factory)}
                                                className={cardActionClass}
                                                title="Editar fábrica"
                                                aria-label={`Editar fábrica ${factory.name}`}
                                            >
                                                <ArrowUpRight
                                                    className="size-4 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-reduce:transform-none"
                                                    aria-hidden="true"
                                                />
                                            </button>

                                            <div className={styles.factoryVolume}>
                                                <span>{formatUnits(summary.units)} un.</span>
                                                <span className={styles.factoryBarTrack}>
                                                    <span
                                                        className={styles.factoryBarFill}
                                                        style={{
                                                            width: `${Math.min(100, Math.max(0, summary.sharePct))}%`,
                                                            background: FACTORY_BAR_COLORS[summary.tone],
                                                        }}
                                                    />
                                                </span>
                                                <div className="flex shrink-0 items-center gap-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEditFactory(factory)}
                                                        className={cardActionClass}
                                                        title="Editar fábrica"
                                                        aria-label={`Editar fábrica ${factory.name}`}
                                                    >
                                                        <Edit2 className="size-3.5" aria-hidden="true" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyBankDetails(factory, `factory-${factory.id}`)}
                                                        className={cardActionClass}
                                                        title={
                                                            factory.swift_code
                                                                ? `Copiar dados bancários · SWIFT ${factory.swift_code}`
                                                                : "Copiar dados bancários"
                                                        }
                                                        aria-label={`Copiar dados bancários e SWIFT de ${factory.name}`}
                                                    >
                                                        {copied ? (
                                                            <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                                        ) : (
                                                            <Copy className="size-3.5" aria-hidden="true" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeletingItem({ id: factory.id, name: factory.name, type: "factory" })}
                                                        className={cn(
                                                            cardActionClass,
                                                            "hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400",
                                                        )}
                                                        title="Excluir fábrica"
                                                        aria-label={`Excluir fábrica ${factory.name}`}
                                                    >
                                                        <Trash2 className="size-3.5" aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </div>
                                        </article>
                                    )
                                })}

                                {factories.length === 0 && (
                                    <div
                                        className={cn(
                                            styles.emptyBlock,
                                            "col-span-full animate-in fade-in duration-300 motion-reduce:animate-none",
                                        )}
                                    >
                                        <Factory className="size-7" aria-hidden="true" />
                                        <b>Nenhuma fábrica encontrada</b>
                                        <p>Comece cadastrando sua primeira fábrica de produtos.</p>
                                        <Button size="sm" onClick={() => openFactoryDialog(null)}>
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Cadastrar Fábrica</span>
                                        </Button>
                                    </div>
                                )}
                            </div>
                        )}

                        <div
                            className={cn(
                                styles.panelHead,
                                "animate-in fade-in duration-300 fill-mode-backwards motion-reduce:animate-none",
                            )}
                            style={{ animationTimingFunction: EASE_CURVE }}
                        >
                            <h2 className={styles.panelTitle}>Compras por fábrica</h2>
                            <label className={styles.searchBox}>
                                <Search className="size-3.5" aria-hidden="true" />
                                <input
                                    type="search"
                                    value={factorySearch}
                                    onChange={(e) => setFactorySearch(e.target.value)}
                                    placeholder="Buscar fábrica"
                                    aria-label="Buscar fábrica"
                                    className={searchMotionClass}
                                />
                            </label>
                        </div>

                        <div className="mt-3 min-w-0">
                            <div className={cn(styles.hubRow, styles.hubTableHead, styles.factoryTableGrid)}>
                                <span>Fábrica</span>
                                <span>SKUs</span>
                                <span>Volume</span>
                                <span>Custo total</span>
                                <span aria-hidden="true" />
                            </div>

                            {isLoadingSummaries ? (
                                [1, 2, 3].map((i) => (
                                    <div key={i} className={cn(styles.hubRow, styles.factoryTableGrid)}>
                                        <Skeleton className="h-3.5 w-2/3" />
                                        <Skeleton className="h-3.5 w-8 justify-self-end" />
                                        <Skeleton className="h-3.5 w-16 justify-self-end" />
                                        <Skeleton className="h-3.5 w-24 justify-self-end" />
                                        <Skeleton className="size-4 justify-self-end rounded" />
                                    </div>
                                ))
                            ) : filteredFactorySummaries.length > 0 ? (
                                filteredFactorySummaries.map((summary, index) => {
                                    const { factory } = summary
                                    return (
                                        <button
                                            key={factory.id}
                                            type="button"
                                            onClick={() => handleEditFactory(factory)}
                                            className={cn(styles.hubRow, styles.factoryTableGrid, rowMotionClass)}
                                            style={{
                                                animationDelay: `${Math.min(index, 8) * 28}ms`,
                                                animationTimingFunction: EASE_CURVE,
                                            }}
                                            aria-label={`Editar fábrica ${factory.name}`}
                                        >
                                            <b>{factory.name}</b>
                                            <span>{summary.skuCount}</span>
                                            <span>{formatCbm(summary.cbm)}</span>
                                            <b>
                                                {currency === "usd"
                                                    ? formatUsd(summary.costUsd)
                                                    : formatBrl(summary.costBrl)}
                                            </b>
                                            <ChevronRight className={cn(styles.hubChevron, "size-4")} aria-hidden="true" />
                                        </button>
                                    )
                                })
                            ) : (
                                <div
                                    className={cn(
                                        styles.emptyBlock,
                                        "min-h-0 py-8 animate-in fade-in duration-300 motion-reduce:animate-none",
                                    )}
                                >
                                    <b>
                                        {factorySearch
                                            ? "Nenhuma fábrica encontrada"
                                            : "Nenhuma fábrica cadastrada"}
                                    </b>
                                    <p>
                                        {factorySearch
                                            ? `Nenhum resultado para a busca "${factorySearch}".`
                                            : "Cadastre uma fábrica para acompanhar compras por fábrica."}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {activeTab === "molds" && (
                    <div className="space-y-4">
                        <div
                            className="card-surface-elevated flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-3.5 sm:px-4 animate-in fade-in slide-in-from-bottom-1 duration-300 fill-mode-backwards motion-reduce:animate-none"
                            style={{ animationTimingFunction: EASE_CURVE }}
                        >
                            <div className="flex items-center gap-2.5 flex-wrap flex-1">
                                <div className="relative w-full min-w-0 max-w-sm sm:min-w-[240px]">
                                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                                    <Input 
                                        placeholder="Buscar fornecedor, shipper, porto..." 
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        className={cn("h-8 pl-8 pr-7 text-xs font-medium", searchMotionClass)}
                                    />
                                    {search && (
                                        <BareButton 
                                            type="button"
                                            onClick={() => setSearch("")} 
                                            className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 cursor-pointer motion-safe:transition-[color,transform] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:scale-110 motion-safe:active:scale-90 motion-reduce:transform-none motion-reduce:transition-none"
                                            aria-label="Limpar busca"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                        </BareButton>
                                    )}
                                </div>

                                <Badge
                                    key={moldFactories.length}
                                    variant="zinc"
                                    size="xs"
                                    className="font-mono animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none"
                                    style={{ animationTimingFunction: EASE_CURVE }}
                                >
                                    {`${moldFactories.length} ferramentarias`}
                                </Badge>
                            </div>

                            <Button 
                                onClick={() => openMoldDialog(null)}
                                size="sm"
                                className="shrink-0 max-sm:h-10"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Novo Molde</span>
                            </Button>
                        </div>

                        {isLoadingMolds ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {[1, 2, 3].map((i) => (
                                    <div
                                        key={i}
                                        className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-5 space-y-3 animate-in fade-in duration-300 fill-mode-backwards motion-reduce:animate-none"
                                        style={{
                                            animationDelay: `${(i - 1) * 45}ms`,
                                            animationTimingFunction: EASE_CURVE,
                                        }}
                                    >
                                        <Skeleton className="h-4 w-2/3" />
                                        <Skeleton className="h-3 w-1/2" />
                                        <Skeleton className="h-24 w-full" />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {moldFactories.map((mold, index) => (
                                    <div 
                                        key={mold.id} 
                                        className={cn(
                                            "card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-5 hover:border-zinc-300 dark:hover:border-zinc-700 flex flex-col justify-between group",
                                            cardMotionClass,
                                        )}
                                        style={{
                                            animationDelay: `${Math.min(index, 8) * 40}ms`,
                                            animationTimingFunction: EASE_CURVE,
                                        }}
                                    >
                                        <div>
                                            {/* Card Top Title & Port Badge */}
                                            <div className="flex items-start justify-between gap-3 mb-4">
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <div className="w-12 h-10 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center p-1 overflow-hidden shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.03] motion-reduce:transform-none">
                                                        {mold.logo_url ? (
                                                            <img 
                                                                src={mold.logo_url} 
                                                                alt={mold.name} 
                                                                className="max-h-full max-w-full object-contain"
                                                                onError={(e) => {
                                                                    const parent = (e.target as HTMLElement).parentElement
                                                                    if (parent) {
                                                                        parent.innerHTML = `<div class="w-full h-full bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center font-semibold text-xs">${(mold.name || 'M').charAt(0).toUpperCase()}</div>`
                                                                    }
                                                                }}
                                                            />
                                                        ) : (
                                                            <div className="w-full h-full bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center font-semibold text-xs rounded">
                                                                {(mold.name || 'M').charAt(0).toUpperCase()}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 truncate" title={mold.name}>
                                                            {mold.name}
                                                        </h3>
                                                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate" title={mold.seller_name || mold.signatory_company || mold.name}>
                                                            {mold.seller_name || mold.signatory_company || 'Fábrica de Molde'}
                                                        </p>
                                                    </div>
                                                </div>

                                                {mold.port_of_loading && (
                                                    <Badge variant="indigo" size="xs" className="font-mono shrink-0">
                                                        <Ship className="w-2.5 h-2.5" />
                                                        {mold.port_of_loading}
                                                    </Badge>
                                                )}
                                            </div>

                                            {/* Mold Details List */}
                                            <div className="border-t border-zinc-200/70 dark:border-zinc-800/70 divide-y divide-zinc-200/60 dark:divide-zinc-800/60 text-xs">
                                                <div className="py-2 space-y-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                            <Building2 className="w-3.5 h-3.5" />
                                                            Seller (vendedor)
                                                        </span>
                                                        <span className="font-medium text-zinc-950 dark:text-zinc-50 truncate text-right" title={mold.seller_name}>
                                                            {mold.seller_name || 'Não informado'}
                                                        </span>
                                                    </div>
                                                    {mold.seller_address && (
                                                        <div className="flex items-center justify-between gap-2 text-[11px]">
                                                            <span className="text-zinc-400 dark:text-zinc-500 shrink-0 flex items-center gap-1.5">
                                                                <MapPin className="w-3 h-3" />
                                                                Endereço
                                                            </span>
                                                            <span className="text-zinc-500 dark:text-zinc-400 truncate text-right max-w-[200px]" title={mold.seller_address}>
                                                                {mold.seller_address}
                                                            </span>
                                                        </div>
                                                    )}
                                                    {mold.seller_phone && (
                                                        <div className="flex items-center justify-between gap-2 text-[11px]">
                                                            <span className="text-zinc-400 dark:text-zinc-500 shrink-0 flex items-center gap-1.5">
                                                                <Phone className="w-3 h-3" />
                                                                Telefone
                                                            </span>
                                                            <span className="font-mono text-zinc-700 dark:text-zinc-300 truncate text-right">
                                                                {mold.seller_phone}
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="py-2 space-y-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                            <FileCheck className="w-3.5 h-3.5" />
                                                            Signatory company
                                                        </span>
                                                        <span className="font-medium text-zinc-950 dark:text-zinc-50 truncate text-right" title={mold.signatory_company}>
                                                            {mold.signatory_company || 'Não informada'}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                                        <span className="text-zinc-400 dark:text-zinc-500 shrink-0 flex items-center gap-1.5">
                                                            <UserCheck className="w-3 h-3" />
                                                            Signatários
                                                        </span>
                                                        <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate text-right">
                                                            {mold.authorized_signatory || 'N/I'}
                                                            {mold.authorized_signatory_2 ? ` · ${mold.authorized_signatory_2}` : ''}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="py-2 space-y-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                            <Landmark className="w-3.5 h-3.5" />
                                                            Dados bancários
                                                        </span>
                                                        {mold.swift_code && (
                                                            <Badge variant="zinc" size="xs" className="font-mono">
                                                                {mold.swift_code}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="text-zinc-950 dark:text-zinc-50 font-medium truncate" title={mold.beneficiary_bank}>
                                                        {mold.beneficiary_bank || 'Banco não informado'}
                                                    </div>
                                                    {mold.beneficiary_account && (
                                                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono truncate">
                                                            Conta: <span className="text-zinc-950 dark:text-zinc-50 font-medium">{mold.beneficiary_account}</span>
                                                        </div>
                                                    )}
                                                    {(mold.bank_code || mold.branch_code) && (
                                                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono flex items-center gap-2 pt-0.5">
                                                            {mold.bank_code && <span>Bank Code: <span className="text-zinc-950 dark:text-zinc-50">{mold.bank_code}</span></span>}
                                                            {mold.bank_code && mold.branch_code && <span>·</span>}
                                                            {mold.branch_code && <span>Branch Code: <span className="text-zinc-950 dark:text-zinc-50">{mold.branch_code}</span></span>}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card Footer Actions */}
                                        <div className="flex items-center justify-between gap-2 pt-3 mt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                                            <BareButton
                                                type="button"
                                                onClick={() => handleCopyBankDetails(mold, `mold-${mold.id}`)}
                                                className="text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 flex max-sm:min-h-10 items-center gap-1.5 cursor-pointer transition-colors"
                                                title="Copiar dados bancários completos"
                                            >
                                                {copiedId === `mold-${mold.id}` ? (
                                                    <>
                                                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Copiado!</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="w-3.5 h-3.5" />
                                                        <span>Copiar banco</span>
                                                    </>
                                                )}
                                            </BareButton>

                                            <div className="flex items-center gap-1">
                                                <Button 
                                                    variant="outline" 
                                                    size="sm"
                                                    onClick={() => handleEditMold(mold)}
                                                    className="max-sm:h-10"
                                                >
                                                    <Edit2 className="w-3 h-3" />
                                                    <span>Editar</span>
                                                </Button>
                                                <Button 
                                                    variant="ghost" 
                                                    size="icon-sm"
                                                    onClick={() => setDeletingItem({ id: mold.id, name: mold.name, type: "mold" })}
                                                    className="text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10 max-sm:size-10"
                                                    title="Excluir molde"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </Button>
                                            </div>
                                        </div>

                                    </div>
                                ))}

                                {moldFactories.length === 0 && (
                                    <div className="col-span-full rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] animate-in fade-in duration-300 fill-mode-backwards motion-reduce:animate-none" style={{ animationTimingFunction: EASE_CURVE }}>
                                        <EmptyState
                                            icon={<Wrench />}
                                            title="Nenhum molde encontrado"
                                            description={search ? `Nenhum resultado para a busca "${search}".` : "Comece cadastrando sua primeira fábrica de moldes."}
                                            action={
                                                <Button 
                                                    size="sm"
                                                    onClick={() => openMoldDialog(null)}
                                                >
                                                    <Plus className="w-3.5 h-3.5" />
                                                    <span>Cadastrar Molde</span>
                                                </Button>
                                            }
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* ── Form Dialogs ── */}
                <FactoryFormDialog
                    open={formMode === "factory"}
                    onOpenChange={(open) => {
                        setFormMode(open ? "factory" : null)
                        if (!open) setEditingFactory(null)
                    }}
                    factory={editingFactory}
                />
                <MoldFormDialog
                    open={formMode === "mold"}
                    onOpenChange={(open) => {
                        setFormMode(open ? "mold" : null)
                        if (!open) setEditingMold(null)
                    }}
                    mold={editingMold}
                />

                {/* ── Safe Delete Confirmation Dialog ── */}
                <AlertDialog open={!!deletingItem} onOpenChange={(open) => !open && setDeletingItem(null)}>
                    <AlertDialogContent className="bg-white dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 border-zinc-200/80 dark:border-zinc-800/80 max-w-md rounded-xl">
                        <AlertDialogHeader>
                            <AlertDialogTitle className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                                Excluir {deletingItem?.type === "factory" ? "Fábrica" : "Fábrica de Molde"}?
                            </AlertDialogTitle>
                            <AlertDialogDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                                Você tem certeza que deseja remover <strong className="text-zinc-950 dark:text-zinc-50">{deletingItem?.name}</strong>? Esta ação não poderá ser desfeita.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="gap-2">
                            <AlertDialogCancel className="h-8 text-xs">
                                Cancelar
                            </AlertDialogCancel>
                            <AlertDialogAction 
                                onClick={() => {
                                    if (!deletingItem) return
                                    if (deletingItem.type === "factory") {
                                        deleteFactoryMutation.mutate(deletingItem.id)
                                    } else {
                                        deleteMoldMutation.mutate(deletingItem.id)
                                    }
                                }}
                                className="h-8 text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white"
                            >
                                Excluir
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        )
    },
)

FactoriesExplorer.displayName = "FactoriesExplorer"
