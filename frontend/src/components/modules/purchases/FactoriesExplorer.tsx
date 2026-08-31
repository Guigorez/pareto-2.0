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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
    Mail, 
    Phone, 
    MapPin, 
    UserCheck,
    CreditCard,
    ExternalLink,
    Boxes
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

interface FactoriesExplorerProps {
    initialTab?: "products" | "molds"
    hideHeader?: boolean
}

export function FactoriesExplorer({ initialTab = "products", hideHeader = false }: FactoriesExplorerProps) {
    const [search, setSearch] = useState("")
    const [activeTab, setActiveTab] = useState<"products" | "molds">(initialTab)
    const [isFormOpen, setIsFormOpen] = useState(false)

    const [editingFactory, setEditingFactory] = useState<SupplierFactory | null>(null)
    const [editingMold, setEditingMold] = useState<MoldFactory | null>(null)
    const [deletingItem, setDeletingItem] = useState<{ id: number; name: string; type: "factory" | "mold" } | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    const queryClient = useQueryClient()

    const { data: factories = [], isLoading: isLoadingFactories } = useQuery({
        queryKey: ['factories', search],
        queryFn: () => getFactories(search),
    })

    const { data: moldFactories = [], isLoading: isLoadingMolds } = useQuery({
        queryKey: ['mold-factories', search],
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
        const text = [
            `Beneficiário: ${factory.beneficiary_name || 'N/I'}`,
            `Banco: ${factory.beneficiary_bank || 'N/I'}`,
            `Conta: ${accountNumber || 'N/I'}`,
            `SWIFT: ${factory.swift_code || 'N/I'}`,
            `Endereço Banco: ${factory.beneficiary_bank_address || 'N/I'}`
        ].join('\n')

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
        <div className={cn("text-foreground space-y-5", !hideHeader && "min-h-dvh bg-[#FDFDFD] p-3 sm:p-6 lg:p-8 space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]")}>
            
            {/* ── 1. Top Summary KPI Cards (Pareto 2.0) ── */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Factory className="w-3.5 h-3.5 text-primary" />
                        <span>Fábricas de Produto</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 tabular-nums">
                        {factories.length}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Parceiros ativos</div>
                </div>

                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-amber-600" />
                        <span>Fábricas de Moldes</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 tabular-nums">
                        {moldFactories.length}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Ferramentarias cadastradas</div>
                </div>

                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Ship className="w-3.5 h-3.5 text-blue-600" />
                        <span>Portos de Origem</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 tabular-nums">
                        {uniquePorts}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Ningbo, Shanghai, etc.</div>
                </div>

                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Bancos Mapeados</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 tabular-nums">
                        {banksMapped}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Com SWIFT / BIC ativo</div>
                </div>
            </div>

            {/* ── 2. Toolbar & Controls ── */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card border border-border rounded-xl p-3.5 shadow-2xs">
                <div className="flex items-center gap-2.5 flex-wrap flex-1">
                    <div className="relative min-w-[240px] max-w-sm">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input 
                            placeholder="Buscar fornecedor, shipper, porto..." 
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="h-8 pl-8 pr-7 text-xs bg-background border-border shadow-2xs font-medium"
                        />
                        {search && (
                            <button 
                                onClick={() => setSearch("")} 
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    <span className="text-[11px] font-medium text-muted-foreground pl-1 tabular-nums">
                        {activeTab === "products" ? `${factories.length} fábricas` : `${moldFactories.length} ferramentarias`}
                    </span>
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
                    className="h-8 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs gap-1.5 cursor-pointer shrink-0"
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
                                <div key={i} className="bg-card border border-border rounded-xl p-5 shadow-2xs animate-pulse space-y-3">
                                    <div className="h-4 bg-muted rounded w-2/3" />
                                    <div className="h-3 bg-muted rounded w-1/2" />
                                    <div className="h-16 bg-muted/60 rounded" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {factories.map((factory) => (
                                <div 
                                    key={factory.id} 
                                    className="bg-card border border-border rounded-xl p-5 shadow-2xs hover:border-border/80 transition-all flex flex-col justify-between group"
                                >
                                    <div>
                                        {/* Card Top Title & Port Badge */}
                                        <div className="flex items-start justify-between gap-3 mb-3.5">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs font-display">
                                                    {(factory.name || 'F').charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className="font-bold text-sm text-foreground font-display truncate" title={factory.name}>
                                                        {factory.name}
                                                    </h3>
                                                    {factory.signatory_company ? (
                                                        <p className="text-xs text-muted-foreground truncate" title={factory.signatory_company}>
                                                            {factory.signatory_company}
                                                        </p>
                                                    ) : (
                                                        <span className="text-[11px] text-muted-foreground/60 italic">Signatário não inf.</span>
                                                    )}
                                                </div>
                                            </div>

                                            {factory.port_of_loading && (
                                                <span className="text-[10px] font-mono font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                                                    <Ship className="w-2.5 h-2.5" />
                                                    {factory.port_of_loading}
                                                </span>
                                            )}
                                        </div>

                                        {/* Factory Details Blocks */}
                                        <div className="space-y-2.5 text-xs">
                                            
                                            {/* Fabricante & Shipper */}
                                            <div className="bg-muted/30 p-2.5 rounded-lg border border-border/70 space-y-1.5">
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 shrink-0">
                                                        <Building2 className="w-3 h-3 text-muted-foreground" />
                                                        Fabricante
                                                    </span>
                                                    <span className="font-medium text-foreground truncate text-right">
                                                        {factory.factory_name || 'Não informado'}
                                                    </span>
                                                </div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 shrink-0">
                                                        <Ship className="w-3 h-3 text-muted-foreground" />
                                                        Shipper
                                                    </span>
                                                    <span className="font-medium text-foreground truncate text-right">
                                                        {factory.shipper_name || 'Não informado'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Dados Bancários */}
                                            <div className="bg-muted/30 p-2.5 rounded-lg border border-border/70 space-y-1">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                                        <Landmark className="w-3 h-3 text-muted-foreground" />
                                                        Conta & SWIFT
                                                    </span>
                                                    {factory.swift_code && (
                                                        <span className="text-[9px] font-mono font-bold bg-muted px-1.5 py-0.2 rounded border border-border">
                                                            {factory.swift_code}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-foreground font-medium truncate">
                                                    {factory.beneficiary_bank || 'Banco não informado'}
                                                </div>
                                                {factory.beneficiary_account_number && (
                                                    <div className="text-[10px] text-muted-foreground font-mono truncate">
                                                        Conta: {factory.beneficiary_account_number}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Signatário Autorizado */}
                                            {factory.authorized_signatory && (
                                                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground px-1">
                                                    <UserCheck className="w-3 h-3 text-muted-foreground/70 shrink-0" />
                                                    <span className="truncate">Signatário: <strong className="text-foreground">{factory.authorized_signatory}</strong></span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Card Footer Actions */}
                                    <div className="flex items-center justify-between gap-2 pt-3.5 mt-4 border-t border-border">
                                        <button
                                            type="button"
                                            onClick={() => handleCopyBankDetails(factory, `factory-${factory.id}`)}
                                            className="text-[11px] font-medium text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer transition-colors"
                                            title="Copiar dados bancários completos"
                                        >
                                            {copiedId === `factory-${factory.id}` ? (
                                                <>
                                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span className="text-emerald-600 font-semibold">Copiado!</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="w-3.5 h-3.5" />
                                                    <span>Copiar Banco</span>
                                                </>
                                            )}
                                        </button>

                                        <div className="flex items-center gap-1.5">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                onClick={() => handleEditFactory(factory)}
                                                className="h-7 px-2.5 text-xs font-medium bg-card border-border hover:bg-muted text-foreground gap-1 rounded-lg cursor-pointer"
                                            >
                                                <Edit2 className="w-3 h-3" />
                                                <span>Editar</span>
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="sm" 
                                                onClick={() => setDeletingItem({ id: factory.id, name: factory.name, type: "factory" })}
                                                className="h-7 px-2 text-xs text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
                                                title="Excluir fábrica"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>

                                </div>
                            ))}

                            {factories.length === 0 && (
                                <div className="col-span-full bg-card border-2 border-dashed border-border rounded-xl p-12 text-center text-muted-foreground space-y-3">
                                    <Factory className="w-9 h-9 mx-auto text-muted-foreground/40" />
                                    <div>
                                        <p className="text-sm font-semibold text-foreground">Nenhuma fábrica encontrada</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            {search ? `Nenhum resultado para a busca "${search}".` : "Comece cadastrando sua primeira fábrica de produtos."}
                                        </p>
                                    </div>
                                    <Button 
                                        size="sm" 
                                        onClick={() => { setEditingFactory(null); setIsFormOpen(true); }}
                                        className="h-8 text-xs font-semibold bg-zinc-900 text-white rounded-lg cursor-pointer"
                                    >
                                        <Plus className="w-3.5 h-3.5 mr-1" />
                                        Cadastrar Fábrica
                                    </Button>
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
                                <div key={i} className="bg-card border border-border rounded-xl p-5 shadow-2xs animate-pulse space-y-3">
                                    <div className="h-4 bg-muted rounded w-2/3" />
                                    <div className="h-3 bg-muted rounded w-1/2" />
                                    <div className="h-16 bg-muted/60 rounded" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {moldFactories.map((mold) => (
                                <div 
                                    key={mold.id} 
                                    className="bg-card border border-border rounded-xl p-5 shadow-2xs hover:border-border/80 transition-all flex flex-col justify-between group"
                                >
                                    <div>
                                        {/* Card Top Title & Port Badge */}
                                        <div className="flex items-start justify-between gap-3 mb-3.5">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs font-display">
                                                    {(mold.name || 'M').charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <h3 className="font-bold text-sm text-foreground font-display truncate" title={mold.name}>
                                                        {mold.name}
                                                    </h3>
                                                    {mold.signatory_company ? (
                                                        <p className="text-xs text-muted-foreground truncate" title={mold.signatory_company}>
                                                            {mold.signatory_company}
                                                        </p>
                                                    ) : (
                                                        <span className="text-[11px] text-muted-foreground/60 italic">Signatário não inf.</span>
                                                    )}
                                                </div>
                                            </div>

                                            {mold.port_of_loading && (
                                                <span className="text-[10px] font-mono font-medium bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1">
                                                    <Ship className="w-2.5 h-2.5" />
                                                    {mold.port_of_loading}
                                                </span>
                                            )}
                                        </div>

                                        {/* Mold Details Blocks */}
                                        <div className="space-y-2.5 text-xs">
                                            
                                            {/* Seller / Vendedor */}
                                            <div className="bg-muted/30 p-2.5 rounded-lg border border-border/70 space-y-1.5">
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 shrink-0">
                                                        <Building2 className="w-3 h-3 text-muted-foreground" />
                                                        Seller (Vendedor)
                                                    </span>
                                                    <span className="font-medium text-foreground truncate text-right">
                                                        {mold.seller_name || 'Não informado'}
                                                    </span>
                                                </div>
                                                {mold.seller_phone && (
                                                    <div className="flex items-start justify-between gap-2">
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1 shrink-0">
                                                            <Phone className="w-3 h-3 text-muted-foreground" />
                                                            Contato
                                                        </span>
                                                        <span className="font-medium text-foreground truncate text-right">
                                                            {mold.seller_phone}
                                                        </span>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Dados Bancários */}
                                            <div className="bg-muted/30 p-2.5 rounded-lg border border-border/70 space-y-1">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                                                        <Landmark className="w-3 h-3 text-muted-foreground" />
                                                        Conta & SWIFT
                                                    </span>
                                                    {mold.swift_code && (
                                                        <span className="text-[9px] font-mono font-bold bg-muted px-1.5 py-0.2 rounded border border-border">
                                                            {mold.swift_code}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-foreground font-medium truncate">
                                                    {mold.beneficiary_bank || 'Banco não informado'}
                                                </div>
                                                {mold.beneficiary_account && (
                                                    <div className="text-[10px] text-muted-foreground font-mono truncate">
                                                        Conta: {mold.beneficiary_account}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Signatário Autorizado */}
                                            {mold.authorized_signatory && (
                                                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground px-1">
                                                    <UserCheck className="w-3 h-3 text-muted-foreground/70 shrink-0" />
                                                    <span className="truncate">Signatário: <strong className="text-foreground">{mold.authorized_signatory}</strong></span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Card Footer Actions */}
                                    <div className="flex items-center justify-between gap-2 pt-3.5 mt-4 border-t border-border">
                                        <button
                                            type="button"
                                            onClick={() => handleCopyBankDetails(mold, `mold-${mold.id}`)}
                                            className="text-[11px] font-medium text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer transition-colors"
                                            title="Copiar dados bancários completos"
                                        >
                                            {copiedId === `mold-${mold.id}` ? (
                                                <>
                                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span className="text-emerald-600 font-semibold">Copiado!</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Copy className="w-3.5 h-3.5" />
                                                    <span>Copiar Banco</span>
                                                </>
                                            )}
                                        </button>

                                        <div className="flex items-center gap-1.5">
                                            <Button 
                                                variant="outline" 
                                                size="sm" 
                                                onClick={() => handleEditMold(mold)}
                                                className="h-7 px-2.5 text-xs font-medium bg-card border-border hover:bg-muted text-foreground gap-1 rounded-lg cursor-pointer"
                                            >
                                                <Edit2 className="w-3 h-3" />
                                                <span>Editar</span>
                                            </Button>
                                            <Button 
                                                variant="ghost" 
                                                size="sm" 
                                                onClick={() => setDeletingItem({ id: mold.id, name: mold.name, type: "mold" })}
                                                className="h-7 px-2 text-xs text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg cursor-pointer"
                                                title="Excluir molde"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>

                                </div>
                            ))}

                            {moldFactories.length === 0 && (
                                <div className="col-span-full bg-card border-2 border-dashed border-border rounded-xl p-12 text-center text-muted-foreground space-y-3">
                                    <Wrench className="w-9 h-9 mx-auto text-muted-foreground/40" />
                                    <div>
                                        <p className="text-sm font-semibold text-foreground">Nenhum molde encontrado</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            {search ? `Nenhum resultado para a busca "${search}".` : "Comece cadastrando sua primeira fábrica de moldes."}
                                        </p>
                                    </div>
                                    <Button 
                                        size="sm" 
                                        onClick={() => { setEditingMold(null); setIsFormOpen(true); }}
                                        className="h-8 text-xs font-semibold bg-zinc-900 text-white rounded-lg cursor-pointer"
                                    >
                                        <Plus className="w-3.5 h-3.5 mr-1" />
                                        Cadastrar Molde
                                    </Button>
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
                <AlertDialogContent className="bg-card text-foreground border-border max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-base font-bold font-display text-foreground">
                            Excluir {deletingItem?.type === "factory" ? "Fábrica" : "Fábrica de Molde"}?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-muted-foreground">
                            Você tem certeza que deseja remover <strong className="text-foreground">{deletingItem?.name}</strong>? Esta ação não poderá ser desfeita.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground">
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
                            className="h-8 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-2xs"
                        >
                            Excluir
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

        </div>
    )
}


