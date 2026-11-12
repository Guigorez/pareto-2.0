"use client"

import React, { useState, useMemo } from "react"
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { 
    getFactories, 
    deleteFactory, 
    SupplierFactory, 
    getMoldFactories, 
    deleteMoldFactory, 
    MoldFactory 
} from "@/api/factory"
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
    FileCheck
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { KpiCard, KpiGrid } from "@/components/layout/page"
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

interface FactoriesExplorerProps {
    initialTab?: "products" | "molds"
    hideHeader?: boolean
}

export function FactoriesExplorer({ initialTab = "products", hideHeader = false }: FactoriesExplorerProps) {
    const { activeCompanySlug } = useUserContext()
    const [search, setSearch] = useState("")
    const [activeTab, setActiveTab] = useState<"products" | "molds">(initialTab)
    const [isFormOpen, setIsFormOpen] = useState(false)

    const [editingFactory, setEditingFactory] = useState<SupplierFactory | null>(null)
    const [editingMold, setEditingMold] = useState<MoldFactory | null>(null)
    const [deletingItem, setDeletingItem] = useState<{ id: number; name: string; type: "factory" | "mold" } | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    const queryClient = useQueryClient()

    const { data: factories = [], isLoading: isLoadingFactories } = useQuery({
        queryKey: ['factories', activeCompanySlug, search],
        queryFn: () => getFactories(search),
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

    const handleEditFactory = (factory: SupplierFactory) => {
        setEditingFactory(factory)
        setIsFormOpen(true)
    }

    const handleEditMold = (mold: MoldFactory) => {
        setEditingMold(mold)
        setIsFormOpen(true)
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

    // Metric Calculations
    const uniquePorts = useMemo(() => {
        const ports = new Set<string>()
        factories.forEach(f => { if (f.port_of_loading) ports.add(f.port_of_loading.trim()) })
        moldFactories.forEach(m => { if (m.port_of_loading) ports.add(m.port_of_loading.trim()) })
        return ports.size
    }, [factories, moldFactories])

    const banksMapped = useMemo(() => {
        return factories.filter(f => f.swift_code || f.beneficiary_bank).length
    }, [factories])

    return (
        <div className={cn("text-zinc-950 dark:text-zinc-50 space-y-6", !hideHeader && "min-h-dvh bg-background p-3 sm:p-6 lg:p-8 pb-[calc(4rem+env(safe-area-inset-bottom))]")}>
            
            {/* ── 1. Top Summary KPI Cards ── */}
            <KpiGrid className="mb-0" cols={4}>
                <KpiCard
                    title="Fábricas de produto"
                    value={factories.length}
                    subtitle="Parceiros ativos"
                />
                <KpiCard
                    title="Fábricas de moldes"
                    value={moldFactories.length}
                    subtitle="Ferramentarias cadastradas"
                />
                <KpiCard
                    title="Portos de origem"
                    value={uniquePorts}
                    subtitle="Ningbo, Shanghai, etc."
                />
                <KpiCard
                    title="Bancos mapeados"
                    value={banksMapped}
                    subtitle="Com SWIFT / BIC ativo"
                />
            </KpiGrid>

            {/* ── 2. Toolbar & Controls ── */}
            <div className="card-surface-elevated flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-3.5 sm:px-4">
                <div className="flex items-center gap-2.5 flex-wrap flex-1">
                    <div className="relative min-w-[240px] max-w-sm">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                        <Input 
                            placeholder="Buscar fornecedor, shipper, porto..." 
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="h-8 pl-8 pr-7 text-xs font-medium"
                        />
                        {search && (
                            <BareButton 
                                type="button"
                                onClick={() => setSearch("")} 
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 cursor-pointer"
                                aria-label="Limpar busca"
                            >
                                <X className="w-3.5 h-3.5" />
                            </BareButton>
                        )}
                    </div>

                    <Badge variant="zinc" size="xs" className="font-mono">
                        {activeTab === "products" ? `${factories.length} fábricas` : `${moldFactories.length} ferramentarias`}
                    </Badge>
                </div>

                <Button 
                    onClick={() => {
                        if (activeTab === "products") {
                            setEditingFactory(null)
                        } else {
                            setEditingMold(null)
                        }
                        setIsFormOpen(true)
                    }}
                    size="sm"
                    className="shrink-0"
                >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{activeTab === "products" ? "Nova Fábrica" : "Novo Molde"}</span>
                </Button>
            </div>

            {/* ── 4. Main Grid Content ── */}
            {activeTab === "products" && (
                <div>
                    {isLoadingFactories ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {[1, 2, 3, 4, 5, 6].map(i => (
                                <div key={i} className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-5 space-y-3">
                                    <Skeleton className="h-4 w-2/3" />
                                    <Skeleton className="h-3 w-1/2" />
                                    <Skeleton className="h-24 w-full" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {factories.map((factory) => (
                                <div 
                                    key={factory.id} 
                                    className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between group"
                                >
                                    <div>
                                        {/* Card Top Title & Port Badge */}
                                        <div className="flex items-start justify-between gap-3 mb-4">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-lg bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center font-semibold text-xs shrink-0">
                                                    {(factory.name || 'F').charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className="font-semibold text-sm text-zinc-950 dark:text-zinc-50 truncate" title={factory.name}>
                                                        {factory.name}
                                                    </h3>
                                                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate" title={factory.signatory_company || 'Signatário não informado'}>
                                                        {factory.signatory_company || 'Signatário não informado'}
                                                    </p>
                                                </div>
                                            </div>

                                            {factory.port_of_loading && (
                                                <Badge variant="indigo" size="xs" className="font-mono shrink-0">
                                                    <Ship className="w-2.5 h-2.5" />
                                                    {factory.port_of_loading}
                                                </Badge>
                                            )}
                                        </div>

                                        {/* Factory Details List */}
                                        <div className="border-t border-zinc-200/70 dark:border-zinc-800/70 divide-y divide-zinc-200/60 dark:divide-zinc-800/60 text-xs">
                                            <div className="py-2 flex items-center justify-between gap-2">
                                                <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                    <Building2 className="w-3.5 h-3.5" />
                                                    Fabricante
                                                </span>
                                                <span className="font-medium text-zinc-950 dark:text-zinc-50 truncate text-right">
                                                    {factory.factory_name || 'Não informado'}
                                                </span>
                                            </div>

                                            <div className="py-2 flex items-center justify-between gap-2">
                                                <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                    <Ship className="w-3.5 h-3.5" />
                                                    Shipper
                                                </span>
                                                <span className="font-medium text-zinc-950 dark:text-zinc-50 truncate text-right">
                                                    {factory.shipper_name || 'Não informado'}
                                                </span>
                                            </div>

                                            <div className="py-2 space-y-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                        <Landmark className="w-3.5 h-3.5" />
                                                        Conta & SWIFT
                                                    </span>
                                                    {factory.swift_code && (
                                                        <Badge variant="zinc" size="xs" className="font-mono">
                                                            {factory.swift_code}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-zinc-950 dark:text-zinc-50 font-medium truncate">
                                                    {factory.beneficiary_bank || 'Banco não informado'}
                                                </div>
                                                {factory.beneficiary_account_number && (
                                                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono truncate">
                                                        Conta: {factory.beneficiary_account_number}
                                                    </div>
                                                )}
                                            </div>

                                            {factory.authorized_signatory && (
                                                <div className="py-2 flex items-center justify-between gap-2">
                                                    <span className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 shrink-0">
                                                        <UserCheck className="w-3.5 h-3.5" />
                                                        Signatário
                                                    </span>
                                                    <span className="font-medium text-zinc-950 dark:text-zinc-50 truncate text-right">
                                                        {factory.authorized_signatory}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Card Footer Actions */}
                                    <div className="flex items-center justify-between gap-2 pt-3 mt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                                        <BareButton
                                            type="button"
                                            onClick={() => handleCopyBankDetails(factory, `factory-${factory.id}`)}
                                            className="text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 flex items-center gap-1.5 cursor-pointer transition-colors"
                                            title="Copiar dados bancários completos"
                                        >
                                            {copiedId === `factory-${factory.id}` ? (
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
                                                onClick={() => handleEditFactory(factory)}
                                            >
                                                <Edit2 className="w-3 h-3" />
                                                <span>Editar</span>
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="icon-sm"
                                                onClick={() => setDeletingItem({ id: factory.id, name: factory.name, type: "factory" })}
                                                className="text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10"
                                                title="Excluir fábrica"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>

                                </div>
                            ))}

                            {factories.length === 0 && (
                                <div className="col-span-full rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                                    <EmptyState
                                        icon={<Factory />}
                                        title="Nenhuma fábrica encontrada"
                                        description={search ? `Nenhum resultado para a busca "${search}".` : "Comece cadastrando sua primeira fábrica de produtos."}
                                        action={
                                            <Button 
                                                size="sm"
                                                onClick={() => { setEditingFactory(null); setIsFormOpen(true); }}
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                <span>Cadastrar Fábrica</span>
                                            </Button>
                                        }
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {activeTab === "molds" && (
                <div>
                    {isLoadingMolds ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {[1, 2, 3].map(i => (
                                <div key={i} className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-5 space-y-3">
                                    <Skeleton className="h-4 w-2/3" />
                                    <Skeleton className="h-3 w-1/2" />
                                    <Skeleton className="h-24 w-full" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {moldFactories.map((mold) => (
                                <div 
                                    key={mold.id} 
                                    className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] p-5 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex flex-col justify-between group"
                                >
                                    <div>
                                        {/* Card Top Title & Port Badge */}
                                        <div className="flex items-start justify-between gap-3 mb-4">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-12 h-10 rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-center p-1 overflow-hidden shrink-0">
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
                                            className="text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 flex items-center gap-1.5 cursor-pointer transition-colors"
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
                                            >
                                                <Edit2 className="w-3 h-3" />
                                                <span>Editar</span>
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="icon-sm"
                                                onClick={() => setDeletingItem({ id: mold.id, name: mold.name, type: "mold" })}
                                                className="text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10"
                                                title="Excluir molde"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>

                                </div>
                            ))}

                            {moldFactories.length === 0 && (
                                <div className="col-span-full rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                                    <EmptyState
                                        icon={<Wrench />}
                                        title="Nenhum molde encontrado"
                                        description={search ? `Nenhum resultado para a busca "${search}".` : "Comece cadastrando sua primeira fábrica de moldes."}
                                        action={
                                            <Button 
                                                size="sm"
                                                onClick={() => { setEditingMold(null); setIsFormOpen(true); }}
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

            {/* ── 5. Form Dialogs ── */}
            {activeTab === "products" ? (
                <FactoryFormDialog 
                    open={isFormOpen} 
                    onOpenChange={setIsFormOpen} 
                    factory={editingFactory} 
                />
            ) : (
                <MoldFormDialog 
                    open={isFormOpen} 
                    onOpenChange={setIsFormOpen} 
                    mold={editingMold} 
                />
            )}

            {/* ── 6. Safe Delete Confirmation Dialog ── */}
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
}


