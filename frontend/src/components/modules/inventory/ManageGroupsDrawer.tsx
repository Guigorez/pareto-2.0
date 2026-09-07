'use client'

import React, { useState, useMemo } from 'react'
import { FolderTree, Settings2, Plus, X, Trash2, Star, ChevronLeft, Pencil } from 'lucide-react'
import { useProductGroups, useCreateProductGroup, useProductGroupItems, useUpdateProductGroup, useUpdateProductGroupItem, useDeleteProductGroupItem, useAddProductGroupItem, useProductProfileCatalog, useDeleteProductGroup } from '@/hooks/use-product-profile'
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
        setIsEditingName(false)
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
                className={`absolute inset-0 bg-background/80 backdrop-blur-xs transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
                onClick={() => onOpenChange(false)}
            />
            
            <div className={`relative w-[450px] max-w-full bg-card border-l border-border h-dvh max-h-dvh shadow-2xl flex flex-col transition-transform duration-300 text-card-foreground ${open ? 'translate-x-0' : 'translate-x-full'}`}>
                <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-border flex items-center justify-between bg-muted/20">
                    {selectedGroupId ? (
                        <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                            <button onClick={() => { setIsEditingName(false); setSelectedGroupId(null) }} className="size-11 sm:size-8 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer">
                                <ChevronLeft className="w-5 h-5" />
                            </button>
                            {isEditingName ? (
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <Input 
                                        value={editName}
                                        onChange={e => setEditName(e.target.value)}
                                        className="h-11 md:h-10 text-xs bg-card"
                                        autoFocus
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveName()
                                            if (e.key === 'Escape') setIsEditingName(false)
                                        }}
                                    />
                                    <Button size="sm" className="h-11 md:h-10 shrink-0 text-xs" onClick={handleSaveName} disabled={updateGroupMutation.isPending}>Salvar</Button>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between flex-1 min-w-0">
                                    <div className="min-w-0">
                                        <h2 className="text-sm font-semibold font-display text-foreground truncate" title={selectedGroup?.name}>{selectedGroup?.name}</h2>
                                        <p className="text-xs text-muted-foreground">Detalhes do grupo</p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 ml-2">
                                        <button onClick={() => { setIsEditingName(true); setEditName(selectedGroup?.name || '') }} className="size-11 sm:size-8 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                                            <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button onClick={handleDeleteGroup} disabled={deleteGroupMutation.isPending} className="size-11 sm:size-8 flex items-center justify-center rounded-md hover:bg-rose-500/10 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer">
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div>
                            <h2 className="text-sm font-semibold font-display text-foreground">Grupos Comerciais</h2>
                            <p className="text-xs text-muted-foreground">Gerencie agrupamentos de SKUs</p>
                        </div>
                    )}
                    <button aria-label="Fechar grupos" onClick={() => onOpenChange(false)} className="size-11 sm:size-8 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                        <X className="w-4 h-4" />
                    </button>
                </div>
                
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">
                    {!selectedGroupId ? (
                        <>
                            <div className="flex gap-2">
                                <Input 
                                    placeholder="Nome do novo grupo" 
                                    value={newGroupName} 
                                    onChange={(e) => setNewGroupName(e.target.value)}
                                    className="flex-1 h-11 md:h-10 text-xs bg-card"
                                />
                                <Button size="sm" onClick={handleCreateGroup} disabled={createGroupMutation.isPending || !newGroupName.trim()} className="h-11 md:h-10 px-3 text-xs">
                                    <Plus className="w-3.5 h-3.5 mr-1" /> Criar
                                </Button>
                            </div>

                            <div className="space-y-2.5">
                                {groups?.map(g => (
                                    <div 
                                        key={g.id} 
                                        className="flex items-center justify-between p-3.5 rounded-lg border border-border hover:border-primary/40 transition-colors cursor-pointer group bg-card shadow-2xs"
                                        onClick={() => { setIsEditingName(false); setSelectedGroupId(g.id) }}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 bg-muted/40 rounded-lg flex items-center justify-center shrink-0 border border-border">
                                                <FolderTree className="w-4 h-4 text-muted-foreground" />
                                            </div>
                                            <div>
                                                <div className="text-xs font-semibold text-foreground">{g.name}</div>
                                                <div className="text-[11px] text-muted-foreground mt-0.5">{g.allocation_rule === 'equal_split' ? 'Divisão igual' : g.allocation_rule}</div>
                                            </div>
                                        </div>
                                        <button className="p-1.5 text-muted-foreground hover:bg-muted rounded-md opacity-0 group-hover:opacity-100 transition-all hover:text-foreground cursor-pointer">
                                            <Settings2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                                {!groups?.length && (
                                    <p className="text-center text-xs text-muted-foreground pt-8 font-mono">Nenhum grupo cadastrado.</p>
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                            <div className="bg-muted/20 p-4 rounded-lg border border-border">
                                <Label className="text-xs font-semibold text-muted-foreground mb-2 block uppercase tracking-wider">ID Produto Shopee (Ads)</Label>
                                <div className="flex gap-2">
                                    <Input
                                        id={`shopee-id-${selectedGroupId}`}
                                        key={`shopee-id-${selectedGroupId}`}
                                        placeholder="Ex: 22598098387"
                                        defaultValue={selectedGroup?.shopee_product_id || ''}
                                        className="h-11 md:h-10 text-xs bg-card"
                                    />
                                    <Button 
                                        variant="outline" 
                                        size="sm"
                                        className="h-11 md:h-10 text-xs"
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
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-semibold text-xs text-foreground uppercase tracking-wider">SKUs Vinculados</h3>
                                    <Popover open={groupSearchOpen} onOpenChange={setGroupSearchOpen}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" size="sm" className="h-11 md:h-10 text-xs gap-1">
                                                <Plus className="h-3 w-3" />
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
                                                                    <span className="font-medium text-xs">{item.display_name || item.erp_name}</span>
                                                                    <span className="text-[10px] text-muted-foreground font-mono">SKU: {item.product_sku}</span>
                                                                </div>
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                </CommandList>
                                            </Command>
                                        </PopoverContent>
                                    </Popover>
                                </div>

                                <div className="space-y-2.5">
                                    {selectedGroupItems.map((item) => {
                                        const product = catalog.find((catalogItem) => catalogItem.product_sku === item.product_sku)
                                        return (
                                            <div key={item.id} className="flex flex-col gap-2.5 p-3.5 rounded-lg border border-border bg-card shadow-2xs">
                                                <div className="min-w-0">
                                                    <div className="text-xs font-semibold text-foreground">{product?.display_name || product?.erp_name || item.product_sku}</div>
                                                    <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{item.product_sku}</div>
                                                </div>
                                                <div className="flex items-center gap-2 pt-2 border-t border-border">
                                                    {item.is_primary ? (
                                                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400 shadow-2xs">
                                                            <Star className="h-3 w-3 fill-current" />
                                                            Principal
                                                        </span>
                                                    ) : (
                                                        <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground" onClick={() => handleSetPrimary(item.id)} disabled={updateGroupItemMutation.isPending}>
                                                            Tornar principal
                                                        </Button>
                                                    )}
                                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0 ml-auto border-border text-muted-foreground hover:text-rose-500 hover:border-rose-500/30 hover:bg-rose-500/10" onClick={() => handleRemoveItem(item.id)} disabled={deleteGroupItemMutation.isPending}>
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                    {selectedGroupItems.length === 0 && (
                                        <div className="py-8 text-center text-xs text-muted-foreground bg-muted/20 rounded-lg border border-dashed border-border font-mono">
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
