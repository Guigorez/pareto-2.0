'use client'

import React, { useState, useMemo, useEffect } from 'react'
import { FolderTree, Settings2, Plus, X, Trash2, Star, ChevronLeft, Pencil } from 'lucide-react'
import { useProductGroups, useCreateProductGroup, useProductGroupItems, useUpdateProductGroup, useUpdateProductGroupItem, useDeleteProductGroupItem, useAddProductGroupItem, useProductProfileCatalog, useDeleteProductGroup } from '@/hooks/use-product-profile'
import { cn } from '@/lib/utils'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function ManageGroupsDrawer({ open, onOpenChange }: Props) {
    const { data: groups = [] } = useProductGroups()
    const { data: catalog = [] } = useProductProfileCatalog('', true)
    
    const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null)
    const [newGroupName, setNewGroupName] = useState('')
    const [groupSearchOpen, setGroupSearchOpen] = useState(false)
    
    const [isEditingName, setIsEditingName] = useState(false)
    const [editName, setEditName] = useState('')

    // Reset selection when drawer opens
    useEffect(() => {
        if (open) setSelectedGroupId(null)
    }, [open])

    useEffect(() => {
        setIsEditingName(false)
    }, [selectedGroupId])

    const createGroupMutation = useCreateProductGroup()
    const updateGroupMutation = useUpdateProductGroup()
    const deleteGroupMutation = useDeleteProductGroup()
    
    const { data: selectedGroupItems = [] } = useProductGroupItems(selectedGroupId)
    const addGroupItemMutation = useAddProductGroupItem()
    const updateGroupItemMutation = useUpdateProductGroupItem()
    const deleteGroupItemMutation = useDeleteProductGroupItem()

    const selectedGroup = groups.find(g => g.id === selectedGroupId)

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

    const handleDeleteGroup = async () => {
        if (!selectedGroupId) return
        if (!confirm('Tem certeza que deseja excluir este grupo?')) return
        await deleteGroupMutation.mutateAsync(selectedGroupId)
        setSelectedGroupId(null)
        toast.success('Grupo excluído com sucesso')
    }

    const handleSaveName = async () => {
        if (!selectedGroupId) return
        if (!editName.trim()) {
            toast.error('Informe o novo nome')
            return
        }
        await updateGroupMutation.mutateAsync({
            groupId: selectedGroupId,
            payload: { name: editName.trim() }
        })
        setIsEditingName(false)
        toast.success('Nome atualizado')
    }

    return (
        <div className={`fixed inset-0 z-50 flex justify-end transition-all duration-300 ${open ? 'visible' : 'invisible'}`}>
            <div 
                className={`absolute inset-0 bg-slate-900/20 dark:bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
                onClick={() => onOpenChange(false)}
            />
            
            <div className={`relative w-[450px] max-w-full bg-white dark:bg-[#111] h-full shadow-2xl flex flex-col transition-transform duration-300 ${open ? 'translate-x-0' : 'translate-x-full'}`}>
                <div className="p-6 border-b border-slate-200 dark:border-white/5 flex items-center justify-between bg-slate-50 dark:bg-[#0a0a0a]">
                    {selectedGroupId ? (
                        <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                            <button onClick={() => setSelectedGroupId(null)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-white/10 transition-colors shrink-0">
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            {isEditingName ? (
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <Input 
                                        value={editName}
                                        onChange={e => setEditName(e.target.value)}
                                        className="h-8"
                                        autoFocus
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveName()
                                            if (e.key === 'Escape') setIsEditingName(false)
                                        }}
                                    />
                                    <Button size="sm" className="h-8 shrink-0" onClick={handleSaveName} disabled={updateGroupMutation.isPending}>Salvar</Button>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between flex-1 min-w-0">
                                    <div className="min-w-0">
                                        <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate" title={selectedGroup?.name}>{selectedGroup?.name}</h2>
                                        <p className="text-sm text-slate-500 dark:text-white/40">Detalhes do grupo</p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 ml-2">
                                        <button onClick={() => { setIsEditingName(true); setEditName(selectedGroup?.name || '') }} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 transition-colors">
                                            <Pencil className="w-4 h-4" />
                                        </button>
                                        <button onClick={handleDeleteGroup} disabled={deleteGroupMutation.isPending} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-rose-100 dark:hover:bg-rose-950 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors">
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Grupos Comerciais</h2>
                            <p className="text-sm text-slate-500 dark:text-white/40">Gerencie agrupamentos de SKUs</p>
                        </div>
                    )}
                    <button onClick={() => onOpenChange(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 transition-colors">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                
                <div className="flex-1 overflow-y-auto p-6">
                    {!selectedGroupId ? (
                        <>
                            <div className="flex gap-2 mb-6">
                                <Input 
                                    placeholder="Nome do novo grupo" 
                                    value={newGroupName} 
                                    onChange={(e) => setNewGroupName(e.target.value)}
                                    className="flex-1"
                                />
                                <Button onClick={handleCreateGroup} disabled={createGroupMutation.isPending || !newGroupName.trim()} className="bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-black dark:hover:bg-slate-200">
                                    <Plus className="w-4 h-4" />
                                </Button>
                            </div>

                            <div className="space-y-3">
                                {groups?.map(g => (
                                    <div 
                                        key={g.id} 
                                        className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-white/10 hover:border-blue-500/30 transition-colors cursor-pointer group bg-white dark:bg-[#050505] shadow-sm"
                                        onClick={() => setSelectedGroupId(g.id)}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 bg-slate-50 dark:bg-white/5 rounded flex items-center justify-center">
                                                <FolderTree className="w-5 h-5 text-slate-400" />
                                            </div>
                                            <div>
                                                <div className="text-sm font-bold text-slate-900 dark:text-white">{g.name}</div>
                                                <div className="text-[11px] text-slate-500 dark:text-white/40 mt-0.5">{g.allocation_rule === 'equal_split' ? 'Divisão igual' : g.allocation_rule}</div>
                                            </div>
                                        </div>
                                        <button className="p-2 text-slate-400 hover:bg-slate-50 dark:hover:bg-white/10 rounded-md opacity-0 group-hover:opacity-100 transition-all hover:text-slate-900 dark:hover:text-white">
                                            <Settings2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                                {!groups?.length && (
                                    <p className="text-center text-sm text-slate-400 pt-8">Nenhum grupo cadastrado.</p>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                            <div className="bg-slate-50 dark:bg-[#050505] p-4 rounded-xl border border-slate-100 dark:border-white/5">
                                <Label className="text-xs font-bold uppercase text-slate-500 dark:text-white/50 mb-2 block">ID Produto Shopee (Ads)</Label>
                                <div className="flex gap-2">
                                    <Input
                                        id={`shopee-id-${selectedGroupId}`}
                                        key={`shopee-id-${selectedGroupId}`}
                                        placeholder="Ex: 22598098387"
                                        defaultValue={selectedGroup?.shopee_product_id || ''}
                                        className="h-9"
                                    />
                                    <Button 
                                        variant="outline" 
                                        className="h-9"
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

                            <div>
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="font-semibold text-sm">SKUs Vinculados</h3>
                                    <Popover open={groupSearchOpen} onOpenChange={setGroupSearchOpen}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" size="sm" className="h-8">
                                                <Plus className="mr-1 h-3 w-3" />
                                                Vincular SKU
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
                                </div>

                                <div className="space-y-3">
                                    {selectedGroupItems.map((item) => {
                                        const product = catalog.find((catalogItem) => catalogItem.product_sku === item.product_sku)
                                        return (
                                            <div key={item.id} className="flex flex-col gap-3 p-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0a0a]">
                                                <div className="min-w-0">
                                                    <div className="text-sm font-semibold text-slate-950 dark:text-white">{product?.display_name || product?.erp_name || item.product_sku}</div>
                                                    <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-white/50">{item.product_sku}</div>
                                                </div>
                                                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                                                    {item.is_primary ? (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-500">
                                                            <Star className="h-3 w-3 fill-current" />
                                                            Principal
                                                        </span>
                                                    ) : (
                                                        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => handleSetPrimary(item.id)} disabled={updateGroupItemMutation.isPending}>
                                                            Tornar principal
                                                        </Button>
                                                    )}
                                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0 ml-auto border-rose-200 text-rose-500 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950" onClick={() => handleRemoveItem(item.id)} disabled={deleteGroupItemMutation.isPending}>
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                    {selectedGroupItems.length === 0 && (
                                        <div className="py-8 text-center text-sm text-slate-500 dark:text-white/50 bg-slate-50 dark:bg-[#050505] rounded-xl border border-dashed border-slate-200 dark:border-white/10">
                                            Nenhum SKU vinculado a este grupo.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}
