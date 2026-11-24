'use client'

import React, { useState, useMemo } from 'react'
import { FolderTree, Settings2, Plus, X, Trash2, Star, ChevronLeft, Pencil } from 'lucide-react'
import { useProductGroups, useCreateProductGroup, useProductGroupItems, useUpdateProductGroup, useUpdateProductGroupItem, useDeleteProductGroupItem, useAddProductGroupItem, useProductProfileCatalog, useDeleteProductGroup } from '@/hooks/use-product-profile'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { BareButton, Button } from "@/components/ui/button"
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { toast } from 'sonner'

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

function extractApiErrorMessage(err: unknown, fallback: string): string {
    const axiosErr = err as { response?: { data?: { detail?: string; message?: string } }; message?: string }
    return axiosErr?.response?.data?.detail || axiosErr?.response?.data?.message || axiosErr?.message || fallback
}

function buildGroupCode(name: string, existingGroups: Array<{ code: string }>): string {
    const base =
        name
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toUpperCase() || `GROUP_${Date.now()}`

    const usedCodes = new Set(existingGroups.map((g) => g.code.trim().toUpperCase()))
    if (!usedCodes.has(base)) return base

    let suffix = 2
    while (usedCodes.has(`${base}_${suffix}`)) {
        suffix += 1
    }
    return `${base}_${suffix}`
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
        const trimmedName = newGroupName.trim()
        if (!trimmedName) {
            toast.error('Informe o nome do grupo')
            return
        }

        const existingByName = groups.find(
            (g) => g.name.trim().toLowerCase() === trimmedName.toLowerCase()
        )
        if (existingByName) {
            setNewGroupName('')
            setSelectedGroupId(existingByName.id)
            toast.info(`O grupo "${existingByName.name}" já existe e foi aberto.`)
            return
        }

        const basePayload = {
            name: trimmedName,
            channel: 'GLOBAL',
            allocation_rule: 'equal_split' as const,
            status: 'active',
        }
        const candidateCode = buildGroupCode(trimmedName, groups)

        try {
            let created
            try {
                created = await createGroupMutation.mutateAsync({
                    ...basePayload,
                    code: candidateCode,
                })
            } catch (err) {
                const detail = extractApiErrorMessage(err, '')
                if (!detail.toLowerCase().includes('esse codigo nesse canal')) {
                    throw err
                }
                const fallbackCode = `${candidateCode}_${Date.now().toString(36).slice(-4).toUpperCase()}`
                created = await createGroupMutation.mutateAsync({
                    ...basePayload,
                    code: fallbackCode,
                })
            }
            setNewGroupName('')
            setSelectedGroupId(created.id)
            toast.success('Grupo comercial criado')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao criar grupo comercial'))
        }
    }

    const handleAddSkuToGroup = async (sku: string) => {
        if (!selectedGroupId) return
        try {
            await addGroupItemMutation.mutateAsync({
                groupId: selectedGroupId,
                payload: { product_sku: sku, is_primary: selectedGroupItems.length === 0 },
            })
            setGroupSearchOpen(false)
            toast.success('SKU vinculado ao grupo')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao vincular SKU ao grupo'))
        }
    }

    const handleSetPrimary = async (itemId: number) => {
        if (!selectedGroupId) return
        try {
            await updateGroupItemMutation.mutateAsync({
                groupId: selectedGroupId,
                itemId,
                payload: { is_primary: true },
            })
            toast.success('SKU principal atualizado')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao definir SKU principal'))
        }
    }

    const handleRemoveItem = async (itemId: number) => {
        if (!selectedGroupId) return
        try {
            await deleteGroupItemMutation.mutateAsync({ groupId: selectedGroupId, itemId })
            toast.success('SKU removido do grupo')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao remover SKU do grupo'))
        }
    }

    const handleDeleteGroup = async () => {
        if (!selectedGroupId) return
        if (!confirm('Tem certeza que deseja excluir este grupo?')) return
        try {
            await deleteGroupMutation.mutateAsync(selectedGroupId)
            setIsEditingName(false)
            setSelectedGroupId(null)
            toast.success('Grupo excluído com sucesso')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao excluir grupo'))
        }
    }

    const handleSaveName = async () => {
        if (!selectedGroupId) return
        if (!editName.trim()) {
            toast.error('Informe o novo nome')
            return
        }
        try {
            await updateGroupMutation.mutateAsync({
                groupId: selectedGroupId,
                payload: { name: editName.trim() }
            })
            setIsEditingName(false)
            toast.success('Nome atualizado')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao atualizar nome do grupo'))
        }
    }

    return (
        <div className={`fixed inset-0 z-50 flex justify-end transition-all duration-300 ${open ? 'visible' : 'invisible'}`}>
            <div 
                className={`absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}
                onClick={() => onOpenChange(false)}
            />
            
            <div className={`relative w-[450px] max-w-full bg-white dark:bg-[#131316] border-l border-zinc-200/80 dark:border-zinc-800/80 h-dvh max-h-dvh shadow-2xl flex flex-col transition-transform duration-300 text-foreground ${open ? 'translate-x-0' : 'translate-x-full'}`}>
                <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between bg-zinc-50/50 dark:bg-zinc-900/30">
                    {selectedGroupId ? (
                        <div className="flex items-center gap-3 flex-1 min-w-0 pr-4">
                            <BareButton onClick={() => { setIsEditingName(false); setSelectedGroupId(null) }} className="size-11 sm:size-8 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer">
                                <ChevronLeft className="w-5 h-5" />
                            </BareButton>
                            {isEditingName ? (
                                <div className="flex items-center gap-2 flex-1 min-w-0">
                                    <Input 
                                        value={editName}
                                        onChange={e => setEditName(e.target.value)}
                                        className="h-8 text-xs bg-white dark:bg-[#18181b]"
                                        autoFocus
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleSaveName()
                                            if (e.key === 'Escape') setIsEditingName(false)
                                        }}
                                    />
                                    <Button size="sm" className="h-8 shrink-0 text-xs" onClick={handleSaveName} disabled={updateGroupMutation.isPending}>Salvar</Button>
                                </div>
                            ) : (
                                <div className="flex items-center justify-between flex-1 min-w-0">
                                    <div className="min-w-0">
                                        <h2 className="text-sm font-semibold text-foreground truncate" title={selectedGroup?.name}>{selectedGroup?.name}</h2>
                                        <p className="text-xs text-muted-foreground">Detalhes do grupo</p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 ml-2">
                                        <BareButton onClick={() => { setIsEditingName(true); setEditName(selectedGroup?.name || '') }} className="size-8 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                                            <Pencil className="w-3.5 h-3.5" />
                                        </BareButton>
                                        <BareButton onClick={handleDeleteGroup} disabled={deleteGroupMutation.isPending} className="size-8 flex items-center justify-center rounded-md hover:bg-rose-500/10 text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer">
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </BareButton>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div>
                            <h2 className="text-sm font-semibold text-foreground">Grupos Comerciais</h2>
                            <p className="text-xs text-muted-foreground">Gerencie agrupamentos de SKUs</p>
                        </div>
                    )}
                    <BareButton aria-label="Fechar grupos" onClick={() => onOpenChange(false)} className="size-8 flex items-center justify-center rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                        <X className="w-4 h-4" />
                    </BareButton>
                </div>
                
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 space-y-4">
                    {!selectedGroupId ? (
                        <>
                            <div className="flex gap-2">
                                <Input 
                                    placeholder="Nome do novo grupo" 
                                    value={newGroupName} 
                                    onChange={(e) => setNewGroupName(e.target.value)}
                                    className="flex-1 h-8 text-xs bg-white dark:bg-[#18181b]"
                                />
                                <Button size="sm" onClick={handleCreateGroup} disabled={createGroupMutation.isPending || !newGroupName.trim()} className="h-8 px-3 text-xs cursor-pointer">
                                    <Plus className="w-3.5 h-3.5 mr-1" /> Criar
                                </Button>
                            </div>

                            <div className="space-y-2.5">
                                {groups?.map(g => (
                                    <div 
                                        key={g.id} 
                                        className="card-surface-elevated flex items-center justify-between p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 hover:border-indigo-500/40 transition-colors cursor-pointer group bg-zinc-50/50 dark:bg-[#18181b]"
                                        onClick={() => { setIsEditingName(false); setSelectedGroupId(g.id) }}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-9 h-9 bg-white dark:bg-[#131316] rounded-lg flex items-center justify-center shrink-0 border border-zinc-200/80 dark:border-zinc-800/80">
                                                <FolderTree className="w-4 h-4 text-muted-foreground" />
                                            </div>
                                            <div>
                                                <div className="text-xs font-semibold text-foreground">{g.name}</div>
                                                <div className="text-[11px] text-muted-foreground mt-0.5">{g.allocation_rule === 'equal_split' ? 'Divisão igual' : g.allocation_rule}</div>
                                            </div>
                                        </div>
                                        <BareButton className="p-1.5 text-muted-foreground hover:bg-muted rounded-md opacity-0 group-hover:opacity-100 transition-all hover:text-foreground cursor-pointer">
                                            <Settings2 className="w-4 h-4" />
                                        </BareButton>
                                    </div>
                                ))}
                                {!groups?.length && (
                                    <EmptyState
                                        size="compact"
                                        icon={<FolderTree className="h-4 w-4" />}
                                        title="Nenhum grupo cadastrado"
                                        description="Crie seu primeiro grupo comercial acima."
                                    />
                                )}
                            </div>
                        </>
                    ) : (
                        <div className="space-y-6 animate-in slide-in-from-right-4 duration-300">
                            <div className="card-surface-elevated bg-zinc-50/50 dark:bg-[#18181b] p-4 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 space-y-4">
                                <div>
                                    <Label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2 block">ID Produto Shopee (Ads)</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            id={`shopee-id-${selectedGroupId}`}
                                            key={`shopee-id-${selectedGroupId}-${selectedGroup?.shopee_product_id || ''}`}
                                            placeholder="Ex: 22598098387"
                                            defaultValue={selectedGroup?.shopee_product_id || ''}
                                            className="h-8 text-xs bg-white dark:bg-[#131316] font-mono"
                                        />
                                        <Button 
                                            variant="outline" 
                                            size="sm" 
                                            className="h-8 text-xs cursor-pointer"
                                            onClick={() => {
                                                const val = (document.getElementById(`shopee-id-${selectedGroupId}`) as HTMLInputElement)?.value
                                                updateGroupMutation.mutate({
                                                    groupId: selectedGroupId,
                                                    payload: { shopee_product_id: val || null }
                                                }, {
                                                    onSuccess: () => toast.success('ID Shopee salvo!'),
                                                    onError: (err) => toast.error(extractApiErrorMessage(err, 'Erro ao salvar ID Shopee')),
                                                })
                                            }}
                                            disabled={updateGroupMutation.isPending}
                                        >
                                            Salvar
                                        </Button>
                                    </div>
                                </div>
                                <div>
                                    <Label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2 block">ID Produto TikTok (Ads)</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            id={`tiktok-id-${selectedGroupId}`}
                                            key={`tiktok-id-${selectedGroupId}-${selectedGroup?.tiktok_product_id || ''}`}
                                            placeholder="Ex: 1738256861360391805"
                                            defaultValue={selectedGroup?.tiktok_product_id || ''}
                                            className="h-8 text-xs bg-white dark:bg-[#131316] font-mono"
                                        />
                                        <Button 
                                            variant="outline" 
                                            size="sm" 
                                            className="h-8 text-xs cursor-pointer"
                                            onClick={() => {
                                                const val = (document.getElementById(`tiktok-id-${selectedGroupId}`) as HTMLInputElement)?.value
                                                updateGroupMutation.mutate({
                                                    groupId: selectedGroupId,
                                                    payload: { tiktok_product_id: val || null }
                                                }, {
                                                    onSuccess: () => toast.success('ID TikTok salvo!'),
                                                    onError: (err) => toast.error(extractApiErrorMessage(err, 'Erro ao salvar ID TikTok')),
                                                })
                                            }}
                                            disabled={updateGroupMutation.isPending}
                                        >
                                            Salvar
                                        </Button>
                                    </div>
                                </div>
                                <div>
                                    <Label className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-2 block">ID Produto Mercado Livre (Ads)</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            id={`ml-id-${selectedGroupId}`}
                                            key={`ml-id-${selectedGroupId}-${selectedGroup?.ml_product_id || ''}`}
                                            placeholder="Ex: MLB6465613092"
                                            defaultValue={selectedGroup?.ml_product_id || ''}
                                            className="h-8 text-xs bg-white dark:bg-[#131316] font-mono"
                                        />
                                        <Button 
                                            variant="outline" 
                                            size="sm" 
                                            className="h-8 text-xs cursor-pointer"
                                            onClick={() => {
                                                const val = (document.getElementById(`ml-id-${selectedGroupId}`) as HTMLInputElement)?.value
                                                updateGroupMutation.mutate({
                                                    groupId: selectedGroupId,
                                                    payload: { ml_product_id: val || null }
                                                }, {
                                                    onSuccess: () => toast.success('Código Mercado Livre salvo!'),
                                                    onError: (err) => toast.error(extractApiErrorMessage(err, 'Erro ao salvar código Mercado Livre')),
                                                })
                                            }}
                                            disabled={updateGroupMutation.isPending}
                                        >
                                            Salvar
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-3">
                                    <h3 className="font-semibold text-xs text-foreground">SKUs vinculados</h3>
                                    <Popover open={groupSearchOpen} onOpenChange={setGroupSearchOpen}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" size="sm" className="h-8 text-xs gap-1 cursor-pointer">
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
                                            <div key={item.id} className="card-surface-elevated flex flex-col gap-2.5 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-[#18181b]">
                                                <div className="min-w-0">
                                                    <div className="text-xs font-semibold text-foreground">{product?.display_name || product?.erp_name || item.product_sku}</div>
                                                    <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{item.product_sku}</div>
                                                </div>
                                                <div className="flex items-center gap-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                                                    {item.is_primary ? (
                                                        <Badge variant="amber" size="xs" className="gap-1">
                                                            <Star className="h-3 w-3 fill-current" />
                                                            Principal
                                                        </Badge>
                                                    ) : (
                                                        <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground cursor-pointer" onClick={() => handleSetPrimary(item.id)} disabled={updateGroupItemMutation.isPending}>
                                                            Tornar principal
                                                        </Button>
                                                    )}
                                                    <Button variant="outline" size="sm" className="h-7 w-7 p-0 ml-auto text-muted-foreground hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10 cursor-pointer" onClick={() => handleRemoveItem(item.id)} disabled={deleteGroupItemMutation.isPending}>
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                    {selectedGroupItems.length === 0 && (
                                        <EmptyState
                                            size="compact"
                                            title="Nenhum SKU vinculado"
                                            description="Use o botão acima para vincular SKUs a este grupo."
                                        />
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
