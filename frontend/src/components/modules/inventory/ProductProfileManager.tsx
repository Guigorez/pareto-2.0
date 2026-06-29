'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import {
    Eye,
    EyeOff,
    Image as ImageIcon,
    Plus,
    Save,
    Search,
    Star,
    Trash2,
    Settings,
    Pencil,
    Library
} from 'lucide-react'
import { toast } from 'sonner'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
    useUpdateProductGroup,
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
    const formatValue = (val: number | null | undefined) => {
        if (val == null || val === 0) return ''
        return val.toString()
    }
    return {
        display_name: product?.display_name ?? '',
        image_url: product?.image_url ?? '',
        weight_kg: formatValue(product?.weight_kg),
        height_cm: formatValue(product?.height_cm),
        width_cm: formatValue(product?.width_cm),
        length_cm: formatValue(product?.length_cm),
        notes: product?.notes ?? '',
        tax_credit: formatValue(product?.tax_credit),
        cost_price: formatValue(product?.cost_price),
    }
}

interface VInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string
    suffix?: string
}

function VInput({ label, suffix, className, ...props }: VInputProps) {
    return (
        <div className="space-y-1.5 w-full">
            {label && <label className="block text-[9px] uppercase tracking-widest text-slate-500 dark:text-white/50 font-bold">{label}</label>}
            <div className="relative group flex-1">
                <input
                    {...props}
                    className={cn(
                        "w-full bg-transparent border-b border-slate-200 dark:border-white/[0.08] hover:border-slate-300 focus:border-[#0070f3] px-0 py-2 text-sm text-slate-900 dark:text-[#ededed] font-sans transition-all focus:outline-none placeholder:text-slate-400 dark:text-white/40 rounded-none",
                        suffix && "pr-10",
                        props.disabled && "opacity-40 cursor-not-allowed",
                        className
                    )}
                />
                {suffix && (
                    <span className="absolute right-0 top-2 text-xs font-mono text-slate-400 dark:text-white/40 font-medium">
                        {suffix}
                    </span>
                )}
            </div>
        </div>
    )
}

export function ProductProfileManager() {
    const [search, setSearch] = useState('')
    const [selectedSku, setSelectedSku] = useState<string | null>(null)
    const [formState, setFormState] = useState<ProductFormState>(toFormState(null))
    const [showHidden, setShowHidden] = useState(false)
    const [selectedForBulk, setSelectedForBulk] = useState<Set<string>>(new Set())
    
    // Layout States
    const [drawerOpen, setDrawerOpen] = useState(true) // Start with drawer open so user sees options
    const [isEditingImage, setIsEditingImage] = useState(false)
    
    // Group Management States
    const [isChangingGroup, setIsChangingGroup] = useState(false)
    const [manageGroupsOpen, setManageGroupsOpen] = useState(false)
    const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null)
    const [newGroupName, setNewGroupName] = useState('')
    const [groupSearchOpen, setGroupSearchOpen] = useState(false)

    const { data: catalog = [], isLoading, refetch: refetchCatalog } = useProductProfileCatalog(search, true)
    const { data: groups = [] } = useProductGroups()
    const { data: selectedGroupItems = [] } = useProductGroupItems(selectedGroupId)
    const selectedGroup = groups.find((g) => g.id === selectedGroupId)

    const upsertProfileMutation = useUpsertProductProfile()
    const createGroupMutation = useCreateProductGroup()
    const addGroupItemMutation = useAddProductGroupItem()
    const updateGroupItemMutation = useUpdateProductGroupItem()
    const updateGroupMutation = useUpdateProductGroup()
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
        setIsEditingImage(false)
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
            
            if (oldGroupId) {
                const { data: oldGroupItems } = await api.get<ProductGroupItem[]>(`/inventory/product-groups/${oldGroupId}/items`)
                const itemToRemove = oldGroupItems.find((i: ProductGroupItem) => i.product_sku === selectedProduct.product_sku)
                if (itemToRemove) {
                    await deleteGroupItemMutation.mutateAsync({ groupId: oldGroupId, itemId: itemToRemove.id })
                }
            }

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
        <div className="min-h-screen bg-white dark:bg-[#000000] text-slate-900 dark:text-[#ededed] font-sans selection:bg-[#0070f3]/20 flex flex-col relative overflow-hidden">
            {/* Efeito de luz ambiente espelhado do Sandbox */}
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-white/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />

            {/* No Top Application Header */}

            <div className="relative flex-1 flex z-10">
                {selectedProduct ? (
                    <div className="w-full flex">
                        
                        {/* Left Imagery & Image Tools */}
                        <div className="w-1/2 relative border-r border-slate-200 dark:border-white/[0.08] group bg-slate-50 dark:bg-[#050505]">
                            {formState.image_url ? (
                                <Image src={formState.image_url} alt={selectedProduct.display_name || selectedProduct.erp_name} fill className="object-cover" />
                            ) : (
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 dark:text-white/40">
                                    <ImageIcon className="w-16 h-16 mb-4 opacity-50" />
                                    <span className="text-[10px] uppercase tracking-widest font-bold">Sem imagem</span>
                                </div>
                            )}
                            
                            {/* Image Overlay Tools: Visibility (Top Left) */}
                            <div className="absolute top-6 left-6 z-20">
                                <button 
                                    onClick={() => handleToggleVisibility(selectedProduct.product_sku, selectedProduct.is_hidden)}
                                    disabled={toggleVisibilityMutation.isPending}
                                    className={cn(
                                        "flex items-center gap-2 px-3 py-1.5 rounded-md backdrop-blur-xl border transition-all shadow-lg disabled:opacity-50",
                                        !selectedProduct.is_hidden 
                                            ? "bg-white dark:bg-[#0a0a0a]/80 border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-white/80 hover:bg-white dark:bg-[#0a0a0a]" 
                                            : "bg-white dark:bg-[#0a0a0a]/90 border-red-200 text-red-600 hover:bg-white dark:bg-[#0a0a0a]"
                                    )}
                                >
                                    {!selectedProduct.is_hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                    <span className="text-[10px] font-bold uppercase tracking-widest">{!selectedProduct.is_hidden ? "Visível na Loja" : "Produto Oculto"}</span>
                                </button>
                            </div>

                            {/* Image Overlay Tools: Edit Image URL (Top Right) */}
                            <div className="absolute top-6 right-6 z-20">
                                <button 
                                    onClick={() => setIsEditingImage(!isEditingImage)} 
                                    className={cn(
                                        "w-10 h-10 rounded-md backdrop-blur-xl border flex items-center justify-center transition-all shadow-lg",
                                        isEditingImage 
                                            ? "bg-[#0070f3] border-[#0070f3] text-white" 
                                            : "bg-white dark:bg-[#0a0a0a]/80 border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-white/80 hover:text-slate-900 dark:text-[#ededed] hover:bg-white dark:bg-[#0a0a0a]"
                                    )}
                                >
                                    <Pencil className="w-4 h-4" />
                                </button>

                                {isEditingImage && (
                                    <div className="absolute top-14 right-0 w-[320px] bg-white dark:bg-[#0a0a0a]/95 backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] p-5 rounded-2xl shadow-xl animate-in fade-in slide-in-from-top-2">
                                        <label className="block text-[9px] uppercase tracking-widest text-slate-500 dark:text-white/50 mb-3 font-bold">URL da Imagem de Alta Resolução</label>
                                        <input 
                                            value={formState.image_url} 
                                            onChange={(e) => setFormState(p => ({...p, image_url: e.target.value}))} 
                                            className="w-full bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-[#ededed] outline-none focus:border-[#0070f3] transition-colors"
                                            placeholder="https://..."
                                        />
                                        <div className="flex justify-end mt-4">
                                            <button 
                                                onClick={() => { setIsEditingImage(false); handleSaveProfile(); }} 
                                                className="bg-slate-900 text-white text-[10px] font-bold uppercase tracking-widest px-4 py-2 rounded-lg hover:bg-slate-800 transition-colors shadow-sm"
                                            >
                                                Salvar Imagem
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Bottom Gradient Data */}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex flex-col justify-end p-10 pointer-events-none">
                                <span className="font-mono text-[10px] uppercase tracking-widest text-[#4ade80] mb-2">{selectedProduct.product_sku}</span>
                                <h2 className="text-4xl font-extrabold text-white tracking-tight">{selectedProduct.display_name || selectedProduct.erp_name}</h2>
                                <div className="flex items-center gap-6 mt-6 font-mono text-xs">
                                    <div><span className="text-white/70 block mb-1">ESTOQUE</span><span className="text-white font-bold">{selectedProduct.quantity ?? 0} UN</span></div>
                                    <div><span className="text-white/70 block mb-1">RESERVADO</span><span className="text-white font-bold">{selectedProduct.reserved ?? 0} UN</span></div>
                                </div>
                            </div>
                        </div>

                        {/* Right Flow Form */}
                        <div className="w-1/2 bg-white dark:bg-[#0a0a0a] flex flex-col h-screen">
                            {/* Header Actions */}
                            <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-10 py-6">
                                <h3 className="text-[10px] font-bold text-slate-500 dark:text-white/50 uppercase tracking-widest">Informações Comerciais</h3>
                                <div className="flex items-center gap-4">
                                    <button 
                                        onClick={() => setManageGroupsOpen(true)}
                                        className="text-slate-500 dark:text-white/50 hover:text-slate-900 dark:text-[#ededed] transition-colors text-[10px] font-bold uppercase tracking-widest flex items-center gap-2"
                                    >
                                        <Settings className="w-3.5 h-3.5" /> Grupos
                                    </button>
                                    <button 
                                        onClick={() => setDrawerOpen(true)} 
                                        className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-700 dark:text-white/80 hover:text-slate-900 dark:text-[#ededed] bg-white dark:bg-[#0a0a0a] hover:bg-slate-50 dark:bg-[#050505] border border-slate-200 dark:border-white/[0.08] px-4 py-2.5 rounded-md transition-all shadow-sm"
                                    >
                                        <Library className="w-3.5 h-3.5" /> Abrir Catálogo
                                    </button>
                                    <button 
                                        onClick={handleSaveProfile}
                                        disabled={upsertProfileMutation.isPending || !selectedProduct}
                                        className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-white bg-slate-950 hover:bg-slate-900 px-6 py-2.5 rounded-md transition-all shadow-sm disabled:opacity-50"
                                    >
                                        <Save className="w-3.5 h-3.5" /> 
                                        {upsertProfileMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
                                    </button>
                                </div>
                            </div>

                            {/* Content */}
                            <div className="flex-1 overflow-y-auto p-10 space-y-12 custom-scrollbar">
                                <div className="space-y-6">
                                    <h3 className="text-[10px] font-bold text-slate-500 dark:text-white/50 uppercase tracking-widest">Apresentação</h3>
                                    <div className="space-y-6">
                                        <VInput 
                                            label="Título Comercial (Exibição)" 
                                            value={formState.display_name} 
                                            onChange={(e) => setFormState(p => ({...p, display_name: e.target.value}))} 
                                        />
                                        <div className="space-y-1.5 w-full">
                                            <label className="block text-[9px] uppercase tracking-widest text-slate-500 dark:text-white/50 font-bold">Grupo Comercial</label>
                                            <select 
                                                value={selectedProduct.product_group_id || 'none'}
                                                onChange={(e) => handleGroupChange(e.target.value)}
                                                disabled={isChangingGroup}
                                                className="w-full bg-transparent border-b border-slate-200 dark:border-white/[0.08] hover:border-slate-300 focus:border-[#0070f3] px-0 py-2 text-sm text-slate-900 dark:text-[#ededed] font-sans transition-all focus:outline-none appearance-none cursor-pointer disabled:opacity-50"
                                            >
                                                <option value="none" className="text-slate-900 dark:text-[#ededed]">Nenhum Grupo (Individual)</option>
                                                {groups.map(g => (
                                                    <option key={g.id} value={g.id} className="text-slate-900 dark:text-[#ededed]">{g.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="space-y-6">
                                    <h3 className="text-[10px] font-bold text-slate-500 dark:text-white/50 uppercase tracking-widest">Logística & Cubagem</h3>
                                    <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                                        <VInput label="Peso" value={formState.weight_kg} onChange={(e) => setFormState(p => ({...p, weight_kg: e.target.value}))} type="number" suffix="kg" placeholder="0" />
                                        <VInput label="Comprimento" value={formState.length_cm} onChange={(e) => setFormState(p => ({...p, length_cm: e.target.value}))} type="number" suffix="cm" placeholder="0" />
                                        <VInput label="Largura" value={formState.width_cm} onChange={(e) => setFormState(p => ({...p, width_cm: e.target.value}))} type="number" suffix="cm" placeholder="0" />
                                        <VInput label="Altura" value={formState.height_cm} onChange={(e) => setFormState(p => ({...p, height_cm: e.target.value}))} type="number" suffix="cm" placeholder="0" />
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <h3 className="text-[10px] font-bold text-slate-500 dark:text-white/50 uppercase tracking-widest">Financeiro</h3>
                                    <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                                        <VInput label="CMV (Custo de Venda)" value={formState.cost_price} onChange={(e) => setFormState(p => ({...p, cost_price: e.target.value}))} type="number" suffix="R$" placeholder="0" />
                                        <VInput label="Crédito de ICMS" value={formState.tax_credit} onChange={(e) => setFormState(p => ({...p, tax_credit: e.target.value}))} type="number" suffix="R$" placeholder="0" />
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <h3 className="text-[10px] font-bold text-slate-500 dark:text-white/50 uppercase tracking-widest">Anotações Internas</h3>
                                    <div className="w-full">
                                        <textarea 
                                            value={formState.notes}
                                            onChange={(e) => setFormState(p => ({...p, notes: e.target.value}))}
                                            placeholder="Observações sobre lote, logística ou qualidade..."
                                            className="w-full min-h-[120px] bg-transparent border border-slate-200 dark:border-white/[0.08] hover:border-slate-300 focus:border-[#0070f3] rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-[#ededed] font-sans transition-all focus:outline-none placeholder:text-slate-400 dark:text-white/40 resize-none custom-scrollbar"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Glass Drawer for Catalog */}
                        <div className={cn("absolute top-0 right-0 h-screen w-[400px] bg-white dark:bg-[#0a0a0a]/90 backdrop-blur-3xl border-l border-slate-200 dark:border-white/[0.08] p-8 transition-all duration-500 z-50 flex flex-col", drawerOpen ? "translate-x-0 shadow-[-20px_0_50px_rgba(0,0,0,0.1)]" : "translate-x-full shadow-none")}>
                            <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-200 dark:border-white/[0.08]">
                                <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-900 dark:text-[#ededed]">Catálogo da Loja</h3>
                                <button onClick={() => setDrawerOpen(false)} className="text-slate-400 dark:text-white/40 hover:text-slate-900 dark:text-[#ededed] transition-colors">✕</button>
                            </div>
                            
                            <div className="flex items-center justify-between gap-2 mb-6">
                                <button
                                    type="button"
                                    onClick={() => setShowHidden((v) => !v)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors',
                                        showHidden ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-slate-50 dark:bg-[#050505] text-slate-500 dark:text-white/50 hover:bg-slate-100 hover:text-slate-900 dark:text-[#ededed] border border-slate-200 dark:border-white/[0.08]'
                                    )}
                                >
                                    {showHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                    {showHidden ? 'Ocultos ativados' : 'Mostrar ocultos'}
                                </button>
                                {selectedForBulk.size > 0 && (
                                    <Button size="sm" onClick={handleBulkHide} disabled={bulkToggleMutation.isPending} className="h-7 bg-red-600 text-white text-[10px] hover:bg-red-700 font-bold uppercase tracking-widest rounded-full">
                                        <EyeOff className="mr-1.5 h-3.5 w-3.5" /> Esconder {selectedForBulk.size}
                                    </Button>
                                )}
                            </div>

                            <div className="relative mb-6">
                                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400 dark:text-white/40" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar SKU ou nome..."
                                    className="h-9 w-full rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#0a0a0a] pl-9 pr-4 text-xs outline-none transition-all placeholder:text-slate-400 dark:text-white/40 hover:border-slate-300 focus:border-slate-900 text-slate-900 dark:text-[#ededed] shadow-sm"
                                />
                            </div>

                            <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar pr-2">
                                {isLoading && <div className="text-center text-xs text-slate-400 dark:text-white/40 py-10">Carregando catálogo...</div>}
                                {!isLoading && filteredCatalog.length === 0 && (
                                    <div className="text-center text-xs text-slate-400 dark:text-white/40 py-10">Nenhum produto encontrado.</div>
                                )}
                                {filteredCatalog.map((item) => (
                                    <div key={item.product_sku} className="flex items-center gap-2 group">
                                        <input
                                            type="checkbox"
                                            checked={selectedForBulk.has(item.product_sku)}
                                            onChange={() => toggleBulkSelection(item.product_sku)}
                                            className="h-3.5 w-3.5 rounded border-slate-300 bg-white dark:bg-[#0a0a0a] accent-slate-900 cursor-pointer"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setSelectedSku(item.product_sku)}
                                            className={cn(
                                                'flex w-full items-center gap-3.5 rounded-xl border p-3 text-left transition-all outline-none focus:outline-none focus:ring-0',
                                                selectedSku === item.product_sku
                                                    ? 'border-slate-900 bg-slate-50 dark:bg-[#050505] shadow-sm'
                                                    : 'border-slate-100 dark:border-white/[0.04] bg-white dark:bg-[#0a0a0a] hover:bg-slate-50 dark:bg-[#050505]',
                                                item.is_hidden && 'opacity-50'
                                            )}
                                        >
                                            <div className="flex-shrink-0 flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-slate-100 dark:border-white/[0.04] bg-slate-50 dark:bg-[#050505]">
                                                {item.image_url ? (
                                                    <Image src={item.image_url} alt={item.display_name || item.erp_name} width={40} height={40} className="h-full w-full object-cover" loading="lazy" />
                                                ) : (
                                                    <ImageIcon className="h-4 w-4 text-slate-300 dark:text-white/20" />
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex justify-between items-center">
                                                    <p className="truncate text-xs font-bold text-slate-900 dark:text-[#ededed]">{item.display_name || item.erp_name}</p>
                                                    {item.is_hidden && <EyeOff className="w-3.5 h-3.5 text-red-500" />}
                                                </div>
                                                <p className="mt-0.5 font-mono text-[9px] text-slate-500 dark:text-white/50 tracking-widest uppercase">{item.product_sku}</p>
                                            </div>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="w-full flex items-center justify-center bg-slate-50 dark:bg-[#050505] h-screen">
                        <div className="flex flex-col items-center gap-4 text-slate-400 dark:text-white/40 max-w-xs text-center">
                            <div className="p-4 rounded-full bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/[0.08] shadow-sm">
                                <Search className="h-10 w-10 text-slate-300 dark:text-white/20" />
                            </div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-[#ededed] uppercase tracking-widest">Catálogo Vazio</h3>
                            <p className="text-xs leading-relaxed text-slate-500 dark:text-white/50">
                                Não foi possível carregar produtos ou o catálogo está vazio.
                            </p>
                        </div>
                    </div>
                )}
            </div>

            {/* Manage Groups Dialog (Kept light theme per original component design/components library style) */}
            <Dialog open={manageGroupsOpen} onOpenChange={setManageGroupsOpen}>
                <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col p-0 bg-white dark:bg-[#0a0a0a] text-slate-900 dark:text-[#ededed] border-none">
                    <DialogHeader className="p-6 pb-4 border-b border-slate-100 dark:border-white/[0.04]">
                        <DialogTitle>Gerenciar Grupos Comerciais</DialogTitle>
                        <DialogDescription className="text-slate-500 dark:text-white/50">Crie novos grupos e vincule/desvincule SKUs para consolidar metas de Ads.</DialogDescription>
                    </DialogHeader>
                    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-[#050505] p-6">
                        <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
                            <Card className="border-slate-200 dark:border-white/[0.08] shadow-none h-fit bg-white dark:bg-[#0a0a0a]">
                                <CardHeader className="border-b pb-4">
                                    <CardTitle className="text-base">Grupos comerciais</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4 p-6">
                                    <div className="grid gap-3">
                                        <Input placeholder="Nome do grupo" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} />
                                        <Button onClick={handleCreateGroup} disabled={createGroupMutation.isPending || !newGroupName.trim()} className="bg-slate-900 hover:bg-slate-800 text-white">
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
                                                    'w-full rounded-xl border px-4 py-3 text-left transition-all outline-none focus:outline-none focus:ring-0',
                                                    selectedGroupId === group.id ? 'border-slate-900 bg-slate-50 dark:bg-[#050505] shadow-sm' : 'border-slate-200 dark:border-white/[0.08] hover:bg-slate-50 dark:bg-[#050505]'
                                                )}
                                            >
                                                <div className="text-sm font-semibold text-slate-950">{group.name}</div>
                                                <div className="mt-1 text-[11px] text-slate-500 dark:text-white/50">{group.allocation_rule === 'equal_split' ? 'Divisão igual entre SKUs' : group.allocation_rule}</div>
                                            </button>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>

                            <Card className="border-slate-200 dark:border-white/[0.08] shadow-none h-fit bg-white dark:bg-[#0a0a0a]">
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
                                                                            <span className="text-[10px] text-slate-400 dark:text-white/40">SKU: {item.product_sku}</span>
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
                                    {selectedGroupId && selectedGroup ? (
                                        <div className="flex flex-col">
                                            <div className="p-4 border-b border-slate-100 dark:border-white/[0.04] bg-slate-50 dark:bg-[#050505]/50">
                                                <Label className="text-xs font-bold uppercase text-slate-500 dark:text-white/50 mb-2 block">ID Produto Shopee (Ads)</Label>
                                                <div className="flex gap-2">
                                                    <Input
                                                        id={`shopee-id-${selectedGroupId}`}
                                                        key={`shopee-id-${selectedGroupId}`}
                                                        placeholder="Ex: 22598098387"
                                                        defaultValue={selectedGroup.shopee_product_id || ''}
                                                        className="h-8 max-w-[200px]"
                                                    />
                                                    <Button 
                                                        variant="outline" 
                                                        size="sm" 
                                                        className="h-8"
                                                        onClick={() => {
                                                            const val = (document.getElementById(`shopee-id-${selectedGroupId}`) as HTMLInputElement)?.value
                                                            updateGroupMutation.mutate({
                                                                groupId: selectedGroupId,
                                                                payload: { shopee_product_id: val || null }
                                                            }, {
                                                                onSuccess: () => toast.success('ID salvo!')
                                                            })
                                                        }}
                                                        disabled={updateGroupMutation.isPending}
                                                    >
                                                        Salvar
                                                    </Button>
                                                </div>
                                            </div>
                                            <div className="divide-y divide-slate-100">
                                                {selectedGroupItems.map((item) => {
                                                    const product = catalog.find((catalogItem) => catalogItem.product_sku === item.product_sku)
                                                return (
                                                    <div key={item.id} className="flex flex-col justify-between gap-3 px-6 py-4">
                                                        <div className="min-w-0">
                                                            <div className="text-sm font-semibold text-slate-950">{product?.display_name || product?.erp_name || item.product_sku}</div>
                                                            <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-white/50">{item.product_sku}</div>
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
                                                <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-white/50">
                                                    Nenhum SKU vinculado a este grupo.
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    ) : (
                                        <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-white/50">
                                            Selecione ou crie um grupo comercial.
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
