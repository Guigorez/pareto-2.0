'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import {
    Eye,
    EyeOff,
    Image as ImageIcon,
    PackageSearch,
    Plus,
    Save,
    Search,
    Star,
    Trash2,
    TrendingUp,
    Settings,
    AlertCircle,
} from 'lucide-react'
import { toast } from 'sonner'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
    useAddProductGroupItem,
    useBulkToggleVisibility,
    useCreateProductGroup,
    useDeleteProductGroupItem,
    useProductGroupItems,
    useProductGroups,
    useProductProfileCatalog,
    useToggleProductVisibility,
    useUpdateProductGroupItem,
    useUpsertProductProfile,
    type ProductProfileCatalogItem,
    type ProductGroupItem
} from '@/hooks/use-product-profile'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import api from '@/services/api'

type ProductFormState = {
    display_name: string
    image_url: string
    weight_kg: string
    height_cm: string
    width_cm: string
    length_cm: string
    notes: string
    tax_credit: string
    cost_price: string
}

function toFormState(product?: ProductProfileCatalogItem | null): ProductFormState {
    return {
        display_name: product?.display_name ?? '',
        image_url: product?.image_url ?? '',
        weight_kg: product?.weight_kg?.toString() ?? '',
        height_cm: product?.height_cm?.toString() ?? '',
        width_cm: product?.width_cm?.toString() ?? '',
        length_cm: product?.length_cm?.toString() ?? '',
        notes: product?.notes ?? '',
        tax_credit: product?.tax_credit?.toString() ?? '',
        cost_price: product?.cost_price?.toString() ?? '',
    }
}

interface InputFieldProps {
    label: string;
    value: string;
    onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
    type?: string;
    disabled?: boolean;
    suffix?: string;
}

function InputField({ label, value, onChange, type = "text", disabled = false, suffix }: InputFieldProps) {
    return (
        <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase tracking-wider">{label}</label>
            <div className="relative">
                <input 
                    type={type} 
                    value={value} 
                    onChange={onChange}
                    disabled={disabled}
                    className={cn(
                        "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 transition-colors focus:border-slate-400 focus:outline-none",
                        disabled && "bg-slate-50 text-slate-500 cursor-not-allowed",
                        suffix && "pr-8"
                    )} 
                />
                {suffix && <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">{suffix}</span>}
            </div>
        </div>
    )
}

function ToggleVisibility({ isHidden, onToggle, disabled }: { isHidden: boolean, onToggle: () => void, disabled?: boolean }) {
    return (
        <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-3">
                <div className={cn("p-2 rounded-lg", isHidden ? "bg-slate-100 text-slate-500" : "bg-emerald-100 text-emerald-600")}>
                    {isHidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </div>
                <div>
                    <h4 className="text-sm font-bold text-slate-900">Visibilidade do Produto</h4>
                    <p className="text-xs text-slate-500 mt-0.5">Controla se o produto aparece nas visões de vendas e estoque.</p>
                </div>
            </div>
            <button 
                type="button"
                onClick={onToggle}
                disabled={disabled}
                className={cn(
                    "relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                    isHidden ? "bg-slate-200" : "bg-emerald-500",
                    disabled && "opacity-50 cursor-not-allowed"
                )}
            >
                <span className={cn(
                    "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                    isHidden ? "translate-x-0" : "translate-x-5"
                )} />
            </button>
        </div>
    )
}

export default function ProductProfilePage() {
    const [search, setSearch] = useState('')
    const [selectedSku, setSelectedSku] = useState<string | null>(null)
    const [formState, setFormState] = useState<ProductFormState>(toFormState(null))
    const [showHidden, setShowHidden] = useState(false)
    const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set())
    
    // Group Management States
    const [isChangingGroup, setIsChangingGroup] = useState(false)
    const [manageGroupsOpen, setManageGroupsOpen] = useState(false)
    const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null)
    const [newGroupName, setNewGroupName] = useState('')
    const [groupSearchOpen, setGroupSearchOpen] = useState(false)

    const { data: catalog = [], isLoading, refetch: refetchCatalog } = useProductProfileCatalog(search, true)
    const { data: groups = [] } = useProductGroups()
    const { data: selectedGroupItems = [] } = useProductGroupItems(selectedGroupId)

    const upsertProfileMutation = useUpsertProductProfile()
    const createGroupMutation = useCreateProductGroup()
    const addGroupItemMutation = useAddProductGroupItem()
    const updateGroupItemMutation = useUpdateProductGroupItem()
    const deleteGroupItemMutation = useDeleteProductGroupItem()
    const toggleVisibilityMutation = useToggleProductVisibility()
    const bulkToggleMutation = useBulkToggleVisibility()

    useEffect(() => {
        if (!catalog.length) {
            setSelectedSku(null)
            return
        }
        setSelectedSku((current) => (current && catalog.some((item) => item.product_sku === current) ? current : catalog[0].product_sku))
    }, [catalog])

    const filteredCatalog = useMemo(
        () => (showHidden ? catalog : catalog.filter((item) => !item.is_hidden)),
        [catalog, showHidden]
    )

    const selectedProduct = useMemo(
        () => catalog.find((item) => item.product_sku === selectedSku) ?? null,
        [catalog, selectedSku]
    )

    useEffect(() => {
        setFormState(toFormState(selectedProduct))
    }, [selectedProduct])

    useEffect(() => {
        if (!groups.length) {
            setSelectedGroupId(null)
            return
        }
        setSelectedGroupId((current) => {
            if (current && groups.some((group) => group.id === current)) return current
            return groups[0].id
        })
    }, [groups])

    const groupedSkuSet = useMemo(
        () => new Set(selectedGroupItems.map((item) => item.product_sku.trim())),
        [selectedGroupItems]
    )

    const availableSkus = useMemo(
        () =>
            catalog.filter((item) => {
                if (groupedSkuSet.has(item.product_sku.trim())) return false
                if (!selectedGroupId) return item.product_group_id == null
                return item.product_group_id == null || item.product_group_id === selectedGroupId
            }),
        [catalog, groupedSkuSet, selectedGroupId]
    )

    const stats = useMemo(() => {
        const visibleItems = catalog.filter((item) => !item.is_hidden)
        const completedProfiles = visibleItems.filter(
            (item) => item.display_name || item.image_url || item.weight_kg || item.height_cm || item.width_cm || item.length_cm
        ).length
        const groupedProducts = visibleItems.filter((item) => item.product_group_id).length

        return {
            completedProfiles,
            groupedProducts,
        }
    }, [catalog])

    const handleSaveProfile = async () => {
        if (!selectedProduct) return

        await upsertProfileMutation.mutateAsync({
            productSku: selectedProduct.product_sku,
            payload: {
                display_name: formState.display_name || null,
                image_url: formState.image_url || null,
                weight_kg: formState.weight_kg ? Number(formState.weight_kg) : null,
                height_cm: formState.height_cm ? Number(formState.height_cm) : null,
                width_cm: formState.width_cm ? Number(formState.width_cm) : null,
                length_cm: formState.length_cm ? Number(formState.length_cm) : null,
                notes: formState.notes || null,
                tax_credit: formState.tax_credit ? Number(formState.tax_credit) : null,
                cost_price: formState.cost_price ? Number(formState.cost_price) : null,
            },
        })
        toast.success('Perfil do produto atualizado')
    }

    const handleToggleVisibility = async (sku: string, currentlyHidden: boolean) => {
        await toggleVisibilityMutation.mutateAsync({ productSku: sku, isHidden: !currentlyHidden })
        toast.success(currentlyHidden ? 'Produto reativado' : 'Produto oculto')
    }

    const handleBulkHide = async () => {
        if (selectedForBulk.size === 0) return
        await bulkToggleMutation.mutateAsync({ skus: Array.from(selectedForBulk), isHidden: true })
        setSelectedForBulk(new Set())
        toast.success(`${selectedForBulk.size} produtos ocultos`)
    }

    const toggleBulkSelection = (sku: string) => {
        setSelectedForBulk((prev) => {
            const next = new Set(prev)
            if (next.has(sku)) next.delete(sku)
            else next.add(sku)
            return next
        })
    }

    const handleGroupChange = async (newGroupIdStr: string) => {
        if (!selectedProduct) return
        const newGroupId = newGroupIdStr === 'none' ? null : Number(newGroupIdStr)
        const oldGroupId = selectedProduct.product_group_id

        if (newGroupId === oldGroupId) return

        try {
            setIsChangingGroup(true)
            
            // Remove from old group
            if (oldGroupId) {
                const { data: oldGroupItems } = await api.get<ProductGroupItem[]>(`/inventory/product-groups/${oldGroupId}/items`)
                const itemToRemove = oldGroupItems.find((i: ProductGroupItem) => i.product_sku === selectedProduct.product_sku)
                if (itemToRemove) {
                    await deleteGroupItemMutation.mutateAsync({ groupId: oldGroupId, itemId: itemToRemove.id })
                }
            }

            // Add to new group
            if (newGroupId) {
                await addGroupItemMutation.mutateAsync({
                    groupId: newGroupId,
                    payload: { product_sku: selectedProduct.product_sku }
                })
            }
            
            await refetchCatalog()
            toast.success('Grupo comercial atualizado')
        } catch (err: unknown) {
            const error = err as { response?: { data?: { detail?: string } } }
            toast.error(error.response?.data?.detail || 'Erro ao alterar grupo')
        } finally {
            setIsChangingGroup(false)
        }
    }

    // Modal Actions
    const handleCreateGroup = async () => {
        if (!newGroupName.trim()) {
            toast.error('Informe o nome do grupo')
            return
        }
        const internalCode = newGroupName.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toUpperCase()
        const created = await createGroupMutation.mutateAsync({
            code: internalCode || `GROUP_${Date.now()}`,
            name: newGroupName.trim(),
            channel: 'GLOBAL',
            allocation_rule: 'equal_split',
            status: 'active',
        })
        setNewGroupName('')
        setSelectedGroupId(created.id)
        toast.success('Grupo comercial criado')
    }

    const handleAddSkuToGroup = async (sku: string) => {
        if (!selectedGroupId) return
        await addGroupItemMutation.mutateAsync({
            groupId: selectedGroupId,
            payload: { product_sku: sku, is_primary: selectedGroupItems.length === 0 },
        })
        setGroupSearchOpen(false)
        toast.success('SKU vinculado ao grupo')
    }

    const handleSetPrimary = async (itemId: number) => {
        if (!selectedGroupId) return
        await updateGroupItemMutation.mutateAsync({
            groupId: selectedGroupId,
            itemId,
            payload: { is_primary: true },
        })
        toast.success('SKU principal atualizado')
    }

    const handleRemoveItem = async (itemId: number) => {
        if (!selectedGroupId) return
        await deleteGroupItemMutation.mutateAsync({ groupId: selectedGroupId, itemId })
        toast.success('SKU removido do grupo')
    }

    return (
        <div className="min-h-screen bg-slate-50">

            <div className="mx-auto max-w-[1800px] px-8 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left: Sidebar Catalog */}
                    <div className="lg:col-span-4 xl:col-span-3 sticky top-8 flex flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden max-h-[calc(100vh-8rem)]">
                        <div className="border-b pb-4 px-5 pt-5 bg-white z-10">
                            <div className="flex items-center justify-between gap-4 mb-4">
                                <div className="flex gap-4 items-center">
                                    <div className="flex flex-col">
                                        <span className="font-black text-slate-900 text-base leading-tight">{stats.completedProfiles}</span>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Preenchidos</span>
                                    </div>
                                    <div className="w-px h-6 bg-slate-200"></div>
                                    <div className="flex flex-col">
                                        <span className="font-black text-slate-900 text-base leading-tight">{stats.groupedProducts}</span>
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Agrupados</span>
                                    </div>
                                </div>
                                <Button variant="outline" size="sm" className="h-8 rounded-full text-[11px] font-bold px-3 border-slate-200 hover:bg-slate-50 transition-all active:scale-95" onClick={() => setManageGroupsOpen(true)}>
                                    <Settings className="mr-1.5 h-3.5 w-3.5 text-slate-400" /> Grupos
                                </Button>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-black text-slate-900 uppercase tracking-wider">Catálogo</h2>
                                <button
                                    type="button"
                                    onClick={() => setShowHidden((v) => !v)}
                                    className={cn(
                                        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors',
                                        showHidden ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    )}
                                >
                                    {showHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                                    {showHidden ? 'Ocultos ativados' : 'Mostrar ocultos'}
                                </button>
                            </div>
                            <div className="relative mt-3">
                                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar SKU ou nome..."
                                    className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 text-sm outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-slate-400 focus:bg-white"
                                />
                            </div>
                            {selectedForBulk.size > 0 && (
                                <div className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 mt-3 animate-in slide-in-from-top-2">
                                    <span className="text-xs font-semibold text-orange-700">{selectedForBulk.size} selecionados</span>
                                    <div className="flex gap-2">
                                        <Button size="sm" variant="outline" onClick={() => setSelectedForBulk(new Set())} className="h-7 text-[10px]">Limpar</Button>
                                        <Button size="sm" onClick={handleBulkHide} disabled={bulkToggleMutation.isPending} className="h-7 bg-orange-500 text-[10px] hover:bg-orange-600">
                                            <EyeOff className="mr-1 h-3 w-3" /> Ocultar
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                            {filteredCatalog.map((item) => (
                                <div key={item.product_sku} className="flex items-center gap-1 group">
                                    <input
                                        type="checkbox"
                                        checked={selectedForBulk.has(item.product_sku)}
                                        onChange={() => toggleBulkSelection(item.product_sku)}
                                        className="ml-1 h-3.5 w-3.5 rounded border-slate-300 accent-orange-500 cursor-pointer"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setSelectedSku(item.product_sku)}
                                        className={cn(
                                            'flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-all',
                                            selectedSku === item.product_sku
                                                ? 'border-orange-300 bg-orange-50 shadow-sm'
                                                : 'border-transparent hover:border-slate-200 hover:bg-slate-50',
                                            item.is_hidden && 'opacity-60'
                                        )}
                                    >
                                        <div className="flex-shrink-0 flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                                            {item.image_url ? (
                                                <Image src={item.image_url} alt={item.display_name || item.erp_name} width={36} height={36} className="h-full w-full object-cover" loading="lazy" />
                                            ) : (
                                                <ImageIcon className="h-4 w-4 text-slate-300" />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-[13px] font-bold text-slate-900">{item.display_name || item.erp_name}</p>
                                            <p className="mt-0.5 font-mono text-[10px] text-slate-500 tracking-wider uppercase">{item.product_sku}</p>
                                        </div>
                                    </button>
                                </div>
                            ))}
                            {!isLoading && filteredCatalog.length === 0 && (
                                <div className="px-4 py-10 text-center text-sm text-slate-500">Nenhum produto.</div>
                            )}
                        </div>
                    </div>

                    {/* Content Area */}
                    {selectedProduct ? (
                        <div className="lg:col-span-8 xl:col-span-9 grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-8 items-start">
                            {/* Middle: Info Principal (Sticky) */}
                            <div className="xl:sticky xl:top-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col">
                                <div className="relative aspect-square w-full flex items-center justify-center overflow-hidden rounded-xl bg-slate-50 border border-slate-100 mb-6 group">
                                    {formState.image_url ? (
                                        <Image src={formState.image_url} alt={selectedProduct.display_name || selectedProduct.erp_name} fill className="object-cover transition-transform group-hover:scale-110" />
                                    ) : (
                                        <ImageIcon className="h-12 w-12 text-slate-200" />
                                    )}
                                </div>
                                <div className="mb-6">
                                    <div className="flex items-center gap-2 mb-3">
                                        <span className="inline-block rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500 font-mono border border-slate-200">
                                            {selectedProduct.product_sku}
                                        </span>
                                        {selectedProduct.is_hidden ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                                                <EyeOff className="h-3 w-3" /> OCULTO
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-600">
                                                <Eye className="h-3 w-3" /> ATIVO
                                            </span>
                                        )}
                                    </div>
                                    <h2 className="text-xl font-black tracking-tight text-slate-950 leading-tight mb-2">{selectedProduct.display_name || selectedProduct.erp_name}</h2>
                                    <p className="text-sm text-slate-500 font-medium">{selectedProduct.erp_name}</p>
                                </div>
                                
                                <div className="mt-auto pt-6 border-t border-slate-100 space-y-4">
                                    {/* Grupo Comercial */}
                                    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                                        <div className="flex items-center gap-3 mb-3">
                                            <div className="p-1.5 rounded-lg bg-white border border-slate-200 shadow-sm">
                                                <TrendingUp className="h-3.5 w-3.5 text-slate-400" />
                                            </div>
                                            <div>
                                                <label className="text-[10px] font-black text-slate-600 uppercase tracking-wider">Grupo Comercial</label>
                                            </div>
                                        </div>
                                        <select 
                                            value={selectedProduct.product_group_id || 'none'}
                                            onChange={(e) => handleGroupChange(e.target.value)}
                                            disabled={isChangingGroup}
                                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-900 bg-white shadow-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 outline-none transition-all disabled:opacity-50"
                                        >
                                            <option value="none">Nenhum Grupo (Individual)</option>
                                            {groups.map(g => (
                                                <option key={g.id} value={g.id}>{g.name}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Resumo de Inventário */}
                                    <div className="rounded-xl bg-slate-50 border border-slate-200/50 p-4">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">Resumo de Inventário</p>
                                        <div className="flex justify-between items-end">
                                            <div>
                                                <p className="text-3xl font-black text-slate-950">{selectedProduct.quantity}</p>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Disponível</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-lg font-bold text-slate-600">{selectedProduct.reserved}</p>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Reservado</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Right: Detailed Form */}
                            <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                                <div className="flex items-center justify-between mb-8">
                                    <h3 className="text-lg font-black text-slate-900 tracking-tight">Configurações de Perfil</h3>
                                    <Button onClick={handleSaveProfile} disabled={upsertProfileMutation.isPending} className="bg-orange-500 hover:bg-orange-600 rounded-full px-6 shadow-md transition-all hover:shadow-lg active:scale-95">
                                        <Save className="mr-2 h-4 w-4" />
                                        Salvar Alterações
                                    </Button>
                                </div>
                                
                                <div className="space-y-10 max-w-2xl">
                                    <section>
                                        <div className="flex items-center gap-2 mb-6">
                                            <div className="h-1 w-8 bg-orange-500 rounded-full" />
                                            <h4 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Identificação Visual</h4>
                                        </div>
                                        <div className="space-y-6">
                                            <InputField label="Nome Comercial (Exibição)" value={formState.display_name} onChange={(e) => setFormState(p => ({...p, display_name: e.target.value}))} />
                                            <InputField label="URL da Imagem de Alta Resolução" value={formState.image_url} onChange={(e) => setFormState(p => ({...p, image_url: e.target.value}))} />
                                        </div>
                                    </section>



                                    <section>
                                        <div className="flex items-center gap-2 mb-6">
                                            <div className="h-1 w-8 bg-orange-500 rounded-full" />
                                            <h4 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Dimensões e Logística</h4>
                                        </div>
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                            <InputField label="Peso" value={formState.weight_kg} onChange={(e) => setFormState(p => ({...p, weight_kg: e.target.value}))} type="number" suffix="kg" />
                                            <InputField label="Comp." value={formState.length_cm} onChange={(e) => setFormState(p => ({...p, length_cm: e.target.value}))} type="number" suffix="cm" />
                                            <InputField label="Larg." value={formState.width_cm} onChange={(e) => setFormState(p => ({...p, width_cm: e.target.value}))} type="number" suffix="cm" />
                                            <InputField label="Alt." value={formState.height_cm} onChange={(e) => setFormState(p => ({...p, height_cm: e.target.value}))} type="number" suffix="cm" />
                                        </div>
                                        <div className="mt-6 p-4 rounded-xl bg-orange-50 border border-orange-100 flex gap-3">
                                            <AlertCircle className="h-5 w-5 text-orange-500 shrink-0" />
                                            <p className="text-xs text-orange-700 leading-relaxed font-medium">
                                                Certifique-se de que as dimensões correspondem à embalagem final de envio para cálculos precisos de frete.
                                            </p>
                                        </div>
                                    </section>

                                    <section>
                                        <div className="flex items-center gap-2 mb-6 mt-10">
                                            <div className="h-1 w-8 bg-orange-500 rounded-full" />
                                            <h4 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Financeiro & Tributação (Opcional)</h4>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <InputField label="Preço de Custo (R$)" value={formState.cost_price} onChange={(e) => setFormState(p => ({...p, cost_price: e.target.value}))} type="number" suffix="R$" />
                                            <InputField label="Crédito de ICMS/Imposto (R$)" value={formState.tax_credit} onChange={(e) => setFormState(p => ({...p, tax_credit: e.target.value}))} type="number" suffix="R$" />
                                        </div>

                                        <div className="flex items-center gap-2 mb-6 mt-10">
                                            <div className="h-1 w-8 bg-orange-500 rounded-full" />
                                            <h4 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Configurações Avançadas</h4>
                                        </div>
                                        <div className="space-y-6">
                                            <ToggleVisibility 
                                                isHidden={selectedProduct.is_hidden} 
                                                onToggle={() => handleToggleVisibility(selectedProduct.product_sku, selectedProduct.is_hidden)} 
                                                disabled={toggleVisibilityMutation.isPending} 
                                            />
                                            <div>
                                                <label className="mb-2 block text-xs font-black text-slate-600 uppercase tracking-wider">Notas Internas</label>
                                                <textarea 
                                                    className="w-full min-h-[120px] resize-none rounded-2xl border border-slate-200 p-4 text-sm text-slate-900 focus:ring-2 focus:ring-slate-500/10 focus:border-slate-400 outline-none transition-all placeholder:text-slate-300"
                                                    value={formState.notes}
                                                    onChange={(e) => setFormState(p => ({...p, notes: e.target.value}))}
                                                    placeholder="Observações sobre lote, qualidade ou particularidades logísticas..."
                                                />
                                            </div>
                                        </div>
                                    </section>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="lg:col-span-8 xl:col-span-9 flex items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white/50 p-20">
                            <div className="flex flex-col items-center gap-4 text-slate-400 max-w-xs text-center">
                                <div className="p-4 rounded-full bg-white shadow-sm border border-slate-100">
                                    <PackageSearch className="h-12 w-12 text-slate-200" />
                                </div>
                                <h3 className="text-lg font-bold text-slate-900">Selecione um Produto</h3>
                                <p className="text-sm font-medium leading-relaxed">
                                    Use o catálogo lateral para escolher um SKU e gerenciar suas configurações de perfil.
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            <Dialog open={manageGroupsOpen} onOpenChange={setManageGroupsOpen}>
                <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col p-0">
                    <DialogHeader className="p-6 pb-4 border-b border-slate-100 bg-white">
                        <DialogTitle>Gerenciar Grupos Comerciais</DialogTitle>
                        <DialogDescription>Crie novos grupos e vincule/desvincule SKUs para consolidar metas de Ads.</DialogDescription>
                    </DialogHeader>
                    <div className="flex-1 overflow-y-auto bg-slate-50/50 p-6">
                        <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
                            <Card className="border-slate-200 shadow-none h-fit bg-white">
                                <CardHeader className="border-b pb-4">
                                    <CardTitle className="text-base">Grupos comerciais</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4 p-6">
                                    <div className="grid gap-3">
                                        <Input placeholder="Nome do grupo" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
                                        <Button onClick={handleCreateGroup} disabled={createGroupMutation.isPending || !newGroupName.trim()} className="bg-slate-900 hover:bg-slate-800">
                                            <Plus className="mr-2 h-4 w-4" />
                                            Criar grupo
                                        </Button>
                                    </div>
                                    <div className="space-y-2">
                                        {groups.map((group) => (
                                            <button
                                                key={group.id}
                                                type="button"
                                                onClick={() => setSelectedGroupId(group.id)}
                                                className={cn(
                                                    'w-full rounded-2xl border px-4 py-3 text-left transition-colors',
                                                    selectedGroupId === group.id ? 'border-orange-300 bg-orange-50' : 'border-slate-200 hover:bg-slate-50'
                                                )}
                                            >
                                                <div className="text-sm font-semibold text-slate-950">{group.name}</div>
                                                <div className="mt-1 text-[11px] text-slate-500">{group.allocation_rule === 'equal_split' ? 'Divisão igual entre SKUs' : group.allocation_rule}</div>
                                            </button>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="border-slate-200 shadow-none h-fit bg-white">
                                <CardHeader className="border-b pb-4">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <CardTitle className="text-base">SKUs do grupo</CardTitle>
                                        </div>
                                        {selectedGroupId && (
                                            <Popover open={groupSearchOpen} onOpenChange={setGroupSearchOpen}>
                                                <PopoverTrigger asChild>
                                                    <Button variant="outline" size="sm" className="h-8">
                                                        <Plus className="mr-1 h-3 w-3" />
                                                        Vincular
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[320px] p-0" align="end">
                                                    <Command>
                                                        <CommandInput placeholder="Buscar SKU..." />
                                                        <CommandList>
                                                            <CommandEmpty>Nenhum SKU disponível.</CommandEmpty>
                                                            <CommandGroup>
                                                                {availableSkus.map((item) => (
                                                                    <CommandItem key={item.product_sku} value={`${item.product_sku} ${item.display_name || item.erp_name}`} onSelect={() => handleAddSkuToGroup(item.product_sku)}>
                                                                        <div className="flex flex-col">
                                                                            <span className="font-medium">{item.display_name || item.erp_name}</span>
                                                                            <span className="text-[10px] text-slate-400">SKU: {item.product_sku}</span>
                                                                        </div>
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                        )}
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    {selectedGroupId ? (
                                        <div className="divide-y divide-slate-100">
                                            {selectedGroupItems.map((item) => {
                                                const product = catalog.find((catalogItem) => catalogItem.product_sku === item.product_sku)
                                                return (
                                                    <div key={item.id} className="flex flex-col justify-between gap-3 px-6 py-4">
                                                        <div className="min-w-0">
                                                            <div className="text-sm font-semibold text-slate-950">{product?.display_name || product?.erp_name || item.product_sku}</div>
                                                            <div className="mt-1 font-mono text-[11px] text-slate-500">{item.product_sku}</div>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {item.is_primary ? (
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-700">
                                                                    <Star className="h-3 w-3 fill-current" />
                                                                    Principal
                                                                </span>
                                                            ) : (
                                                                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => handleSetPrimary(item.id)} disabled={updateGroupItemMutation.isPending}>
                                                                    Tornar principal
                                                                </Button>
                                                            )}
                                                            <Button variant="outline" size="sm" className="h-7 w-7 p-0 ml-auto" onClick={() => handleRemoveItem(item.id)} disabled={deleteGroupItemMutation.isPending}>
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            {selectedGroupItems.length === 0 && (
                                                <div className="px-6 py-10 text-center text-sm text-slate-500">
                                                    Nenhum SKU vinculado a este grupo ainda.
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="px-6 py-10 text-center text-sm text-slate-500">
                                            Selecione um grupo para editar.
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
