'use client'

import { useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import {
    Check,
    CircleMinus,
    FolderTree,
    Pencil,
    Plus,
    Search,
    Star,
    Trash2,
} from 'lucide-react'
import {
    useAddProductGroupItem,
    useCreateProductGroup,
    useDeleteProductGroup,
    useDeleteProductGroupItem,
    useProductGroupItems,
    useProductGroups,
    useProductProfileCatalog,
    useUpdateProductGroup,
    useUpdateProductGroupItem,
    type ProductGroup,
} from '@/hooks/use-product-profile'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { ProductThumbnail } from '@/components/ui/product-thumbnail'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import styles from './ManageGroupsDrawer.module.css'

interface Props {
    open: boolean
    onOpenChange: (open: boolean) => void
    auroraZoom?: number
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

function GroupAdsIdsForm({
    group,
    isPending,
    onSave,
}: {
    group: ProductGroup
    isPending: boolean
    onSave: (values: { shopeeId: string; tiktokId: string; mlId: string }) => void
}) {
    const [shopeeId, setShopeeId] = useState(group.shopee_product_id || '')
    const [tiktokId, setTiktokId] = useState(group.tiktok_product_id || '')
    const [mlId, setMlId] = useState(group.ml_product_id || '')

    const isDirty =
        shopeeId.trim() !== (group.shopee_product_id || '').trim() ||
        tiktokId.trim() !== (group.tiktok_product_id || '').trim() ||
        mlId.trim() !== (group.ml_product_id || '').trim()

    const handleSubmit = () => {
        if (!isDirty || isPending) return
        onSave({ shopeeId, tiktokId, mlId })
    }

    const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
            event.preventDefault()
            handleSubmit()
        }
    }

    return (
        <section className={styles.section}>
            <div className={styles.sectionHead}>
                <h4 className={styles.sectionTitle}>IDs de anúncio por canal</h4>
                <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={!isDirty || isPending}
                    onClick={handleSubmit}
                >
                    <Check className="size-3.5" />
                    Salvar IDs
                </button>
            </div>
            <div className={styles.idsGrid}>
                <div className={styles.idField}>
                    <label className={styles.fieldLabel} htmlFor={`shopee-id-${group.id}`}>
                        <span className={styles.channelDot} style={{ backgroundColor: '#ee4d2d' }} aria-hidden="true" />
                        Shopee
                    </label>
                    <Input
                        id={`shopee-id-${group.id}`}
                        value={shopeeId}
                        onChange={(event) => setShopeeId(event.target.value)}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Ex: 22598098387"
                        className={cn(styles.textInput, styles.monoInput)}
                        autoComplete="off"
                    />
                </div>
                <div className={styles.idField}>
                    <label className={styles.fieldLabel} htmlFor={`tiktok-id-${group.id}`}>
                        <span className={styles.channelDot} style={{ backgroundColor: '#121119' }} aria-hidden="true" />
                        TikTok
                    </label>
                    <Input
                        id={`tiktok-id-${group.id}`}
                        value={tiktokId}
                        onChange={(event) => setTiktokId(event.target.value)}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Ex: 1738256861360391805"
                        className={cn(styles.textInput, styles.monoInput)}
                        autoComplete="off"
                    />
                </div>
                <div className={styles.idField}>
                    <label className={styles.fieldLabel} htmlFor={`ml-id-${group.id}`}>
                        <span className={styles.channelDot} style={{ backgroundColor: '#f5b800' }} aria-hidden="true" />
                        Mercado Livre
                    </label>
                    <Input
                        id={`ml-id-${group.id}`}
                        value={mlId}
                        onChange={(event) => setMlId(event.target.value)}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Ex: MLB6465613092"
                        className={cn(styles.textInput, styles.monoInput)}
                        autoComplete="off"
                    />
                </div>
            </div>
        </section>
    )
}

export function ManageGroupsDrawer({ open, onOpenChange, auroraZoom }: Props) {
    const { data: groups = [] } = useProductGroups()
    const { data: catalog = [] } = useProductProfileCatalog('', true)

    const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null)
    const [newGroupName, setNewGroupName] = useState('')
    const [groupFilter, setGroupFilter] = useState('')
    const [groupSearchOpen, setGroupSearchOpen] = useState(false)

    const [isEditingName, setIsEditingName] = useState(false)
    const [editName, setEditName] = useState('')

    const createGroupMutation = useCreateProductGroup()
    const updateGroupMutation = useUpdateProductGroup()
    const deleteGroupMutation = useDeleteProductGroup()

    const effectiveSelectedGroupId =
        selectedGroupId && groups.some((g) => g.id === selectedGroupId)
            ? selectedGroupId
            : (groups[0]?.id ?? null)

    const { data: selectedGroupItems = [] } = useProductGroupItems(effectiveSelectedGroupId)
    const addGroupItemMutation = useAddProductGroupItem()
    const updateGroupItemMutation = useUpdateProductGroupItem()
    const deleteGroupItemMutation = useDeleteProductGroupItem()

    const selectedGroup = groups.find((g) => g.id === effectiveSelectedGroupId)
    const selectedGroupIdForActions = effectiveSelectedGroupId

    const skuCountByGroup = useMemo(() => {
        const counts = new Map<number, number>()
        for (const item of catalog) {
            if (item.product_group_id != null) {
                counts.set(item.product_group_id, (counts.get(item.product_group_id) ?? 0) + 1)
            }
        }
        return counts
    }, [catalog])

    const filteredGroups = useMemo(() => {
        const query = groupFilter.trim().toLowerCase()
        if (!query) return groups
        return groups.filter(
            (g) => g.name.toLowerCase().includes(query) || g.code.toLowerCase().includes(query)
        )
    }, [groups, groupFilter])

    const groupedSkuSet = useMemo(
        () => new Set(selectedGroupItems.map((item) => item.product_sku.trim())),
        [selectedGroupItems]
    )

    const availableSkus = useMemo(
        () =>
            catalog.filter((item) => {
                if (groupedSkuSet.has(item.product_sku.trim())) return false
                if (!selectedGroupIdForActions) return item.product_group_id == null
                return item.product_group_id == null || item.product_group_id === selectedGroupIdForActions
            }),
        [catalog, groupedSkuSet, selectedGroupIdForActions]
    )

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen) {
            setIsEditingName(false)
            setGroupSearchOpen(false)
        }
        onOpenChange(nextOpen)
    }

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
            setGroupFilter('')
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
            setGroupFilter('')
            setSelectedGroupId(created.id)
            toast.success('Grupo comercial criado')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao criar grupo comercial'))
        }
    }

    const handleAddSkuToGroup = async (sku: string) => {
        if (!selectedGroupIdForActions) return
        try {
            await addGroupItemMutation.mutateAsync({
                groupId: selectedGroupIdForActions,
                payload: { product_sku: sku, is_primary: selectedGroupItems.length === 0 },
            })
            setGroupSearchOpen(false)
            toast.success('SKU vinculado ao grupo')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao vincular SKU ao grupo'))
        }
    }

    const handleSetPrimary = async (itemId: number) => {
        if (!selectedGroupIdForActions) return
        try {
            await updateGroupItemMutation.mutateAsync({
                groupId: selectedGroupIdForActions,
                itemId,
                payload: { is_primary: true },
            })
            toast.success('SKU principal atualizado')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao definir SKU principal'))
        }
    }

    const handleRemoveItem = async (itemId: number) => {
        if (!selectedGroupIdForActions) return
        try {
            await deleteGroupItemMutation.mutateAsync({ groupId: selectedGroupIdForActions, itemId })
            toast.success('SKU removido do grupo')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao remover SKU do grupo'))
        }
    }

    const handleDeleteGroup = async () => {
        if (!selectedGroupIdForActions) return
        if (!confirm('Tem certeza que deseja excluir este grupo?')) return
        try {
            await deleteGroupMutation.mutateAsync(selectedGroupIdForActions)
            setIsEditingName(false)
            setSelectedGroupId(null)
            toast.success('Grupo excluído com sucesso')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao excluir grupo'))
        }
    }

    const handleSaveName = async () => {
        if (!selectedGroupIdForActions) return
        if (!editName.trim()) {
            toast.error('Informe o novo nome')
            return
        }
        try {
            await updateGroupMutation.mutateAsync({
                groupId: selectedGroupIdForActions,
                payload: { name: editName.trim() },
            })
            setIsEditingName(false)
            toast.success('Nome atualizado')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao atualizar nome do grupo'))
        }
    }

    const handleSaveChannelIds = async ({
        groupId,
        shopeeId,
        tiktokId,
        mlId,
    }: {
        groupId: number
        shopeeId: string
        tiktokId: string
        mlId: string
    }) => {
        try {
            await updateGroupMutation.mutateAsync({
                groupId,
                payload: {
                    shopee_product_id: shopeeId.trim() || null,
                    tiktok_product_id: tiktokId.trim() || null,
                    ml_product_id: mlId.trim() || null,
                },
            })
            toast.success('IDs de anúncio salvos')
        } catch (err) {
            toast.error(extractApiErrorMessage(err, 'Erro ao salvar IDs de anúncio'))
        }
    }

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent
                showCloseButton={false}
                aria-describedby={undefined}
                className={cn(
                    'max-w-[880px] overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-xl',
                    styles.dialogContent
                )}
                overlayClassName={cn('bg-[#1b1627]/45 backdrop-blur-[2px]', styles.dialogOverlay)}
                style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
            >
                <div className={styles.modalShell}>
                    <div className={styles.header}>
                        <DialogTitle className={styles.headerTitle}>Grupos comerciais</DialogTitle>
                        <span className={styles.countPill}>
                            {groups.length} {groups.length === 1 ? 'grupo' : 'grupos'}
                        </span>
                        <button
                            type="button"
                            className={styles.closeButton}
                            onClick={() => handleOpenChange(false)}
                            aria-label="Fechar"
                        >
                            ×
                        </button>
                    </div>

                    <div className={styles.split}>
                        <aside className={styles.sidebar}>
                            <div className={styles.createBar}>
                                <Input
                                    placeholder="Novo grupo..."
                                    value={newGroupName}
                                    onChange={(event) => setNewGroupName(event.target.value)}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') {
                                            event.preventDefault()
                                            void handleCreateGroup()
                                        }
                                    }}
                                    className={styles.textInput}
                                    autoComplete="off"
                                />
                                <button
                                    type="button"
                                    className={styles.primaryBtn}
                                    onClick={() => void handleCreateGroup()}
                                    disabled={createGroupMutation.isPending || !newGroupName.trim()}
                                >
                                    <Plus className="size-3.5" />
                                    Criar
                                </button>
                            </div>

                            {groups.length > 5 && (
                                <div className={styles.searchWrap}>
                                    <Search className={styles.searchIcon} strokeWidth={1.75} aria-hidden="true" />
                                    <Input
                                        placeholder="Filtrar grupos..."
                                        value={groupFilter}
                                        onChange={(event) => setGroupFilter(event.target.value)}
                                        className={cn(styles.textInput, styles.searchInput)}
                                        autoComplete="off"
                                    />
                                </div>
                            )}

                            <div className={styles.groupList}>
                                {filteredGroups.map((group, index) => {
                                    const skuCount = skuCountByGroup.get(group.id) ?? 0
                                    return (
                                        <button
                                            key={group.id}
                                            type="button"
                                            className={cn(
                                                styles.groupRow,
                                                group.id === effectiveSelectedGroupId && styles.groupRowActive
                                            )}
                                            style={
                                                { '--mg-index': Math.min(index, 10) } as CSSProperties
                                            }
                                            onClick={() => {
                                                setIsEditingName(false)
                                                setSelectedGroupId(group.id)
                                            }}
                                        >
                                            <span className={styles.groupRowTop}>
                                                <span className={styles.groupName}>{group.name}</span>
                                                {skuCount > 0 && (
                                                    <span className={styles.groupCount}>
                                                        {skuCount} SKU{skuCount === 1 ? '' : 's'}
                                                    </span>
                                                )}
                                            </span>
                                            <span className={styles.groupCode}>{group.code}</span>
                                        </button>
                                    )
                                })}
                                {filteredGroups.length === 0 && groups.length > 0 && (
                                    <div className={styles.groupEmpty}>Nenhum grupo encontrado.</div>
                                )}
                                {groups.length === 0 && (
                                    <div className={styles.groupEmpty}>Crie seu primeiro grupo comercial acima.</div>
                                )}
                            </div>
                        </aside>

                        <div className={styles.detail}>
                            {!selectedGroup ? (
                                <div className={styles.emptyDetail}>
                                    <FolderTree className="size-6" strokeWidth={1.5} aria-hidden="true" />
                                    <p>Crie um grupo comercial à esquerda para agrupar SKUs e IDs de anúncios.</p>
                                </div>
                            ) : (
                                <>
                                    <div key={`header-${selectedGroup.id}`} className={styles.detailHeader}>
                                        {isEditingName ? (
                                            <div className={styles.nameEditRow}>
                                                <Input
                                                    value={editName}
                                                    onChange={(event) => setEditName(event.target.value)}
                                                    className={styles.textInput}
                                                    autoFocus
                                                    autoComplete="off"
                                                    onKeyDown={(event) => {
                                                        if (event.key === 'Enter') {
                                                            event.preventDefault()
                                                            void handleSaveName()
                                                        }
                                                        if (event.key === 'Escape') setIsEditingName(false)
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    className={styles.primaryBtn}
                                                    onClick={() => void handleSaveName()}
                                                    disabled={updateGroupMutation.isPending || !editName.trim()}
                                                >
                                                    Salvar
                                                </button>
                                                <button
                                                    type="button"
                                                    className={styles.plainBtn}
                                                    onClick={() => setIsEditingName(false)}
                                                >
                                                    Cancelar
                                                </button>
                                            </div>
                                        ) : (
                                            <>
                                                <div className={styles.detailIdentity}>
                                                    <h3 className={styles.detailTitle} title={selectedGroup.name}>
                                                        {selectedGroup.name}
                                                    </h3>
                                                    <div className={styles.detailMeta}>
                                                        <span className={styles.countPill}>{selectedGroup.code}</span>
                                                        <span className={styles.countPill}>
                                                            {selectedGroup.allocation_rule === 'equal_split'
                                                                ? 'Divisão igual'
                                                                : selectedGroup.allocation_rule}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className={styles.detailActions}>
                                                    <button
                                                        type="button"
                                                        className={styles.iconAction}
                                                        title="Renomear grupo"
                                                        aria-label="Renomear grupo"
                                                        onClick={() => {
                                                            setEditName(selectedGroup.name)
                                                            setIsEditingName(true)
                                                        }}
                                                    >
                                                        <Pencil className="size-3.5" strokeWidth={1.75} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className={cn(styles.iconAction, styles.iconActionDanger)}
                                                        title="Excluir grupo"
                                                        aria-label="Excluir grupo"
                                                        onClick={() => void handleDeleteGroup()}
                                                        disabled={deleteGroupMutation.isPending}
                                                    >
                                                        <Trash2 className="size-3.5" strokeWidth={1.75} />
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    <GroupAdsIdsForm
                                        key={selectedGroup.id}
                                        group={selectedGroup}
                                        isPending={updateGroupMutation.isPending}
                                        onSave={(values) =>
                                            void handleSaveChannelIds({ groupId: selectedGroup.id, ...values })
                                        }
                                    />

                                    <section key={`skus-${selectedGroup.id}`} className={styles.section}>
                                        <div className={styles.sectionHead}>
                                            <div className={styles.sectionTitleWrap}>
                                                <h4 className={styles.sectionTitle}>SKUs vinculados</h4>
                                                <span className={styles.countPill}>{selectedGroupItems.length}</span>
                                            </div>
                                            <Popover open={groupSearchOpen} onOpenChange={setGroupSearchOpen}>
                                                <PopoverTrigger asChild>
                                                    <button type="button" className={styles.plainBtn}>
                                                        <Plus className="size-3.5" />
                                                        Vincular SKU
                                                    </button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-[min(320px,calc(100vw-1.5rem))] p-0" align="end">
                                                    <Command>
                                                        <CommandInput placeholder="Buscar SKU..." />
                                                        <CommandList>
                                                            <CommandEmpty>Nenhum SKU disponível.</CommandEmpty>
                                                            <CommandGroup>
                                                                {availableSkus.map((item) => (
                                                                    <CommandItem
                                                                        key={item.product_sku}
                                                                        value={`${item.product_sku} ${item.display_name || item.erp_name}`}
                                                                        onSelect={() => void handleAddSkuToGroup(item.product_sku)}
                                                                    >
                                                                        <ProductThumbnail
                                                                            src={item.image_url}
                                                                            alt={item.display_name || item.erp_name}
                                                                            size="xs"
                                                                        />
                                                                        <div className="flex min-w-0 flex-col">
                                                                            <span className="truncate text-xs font-medium">
                                                                                {item.display_name || item.erp_name}
                                                                            </span>
                                                                            <span className="font-mono text-[10px] text-muted-foreground">
                                                                                SKU: {item.product_sku}
                                                                            </span>
                                                                        </div>
                                                                    </CommandItem>
                                                                ))}
                                                            </CommandGroup>
                                                        </CommandList>
                                                    </Command>
                                                </PopoverContent>
                                            </Popover>
                                        </div>

                                        <div className={styles.skuList}>
                                            {selectedGroupItems.map((item, index) => {
                                                const product = catalog.find(
                                                    (catalogItem) => catalogItem.product_sku === item.product_sku
                                                )
                                                const productName =
                                                    product?.display_name || product?.erp_name || item.product_sku
                                                return (
                                                    <div
                                                        key={item.id}
                                                        className={styles.skuRow}
                                                        style={
                                                            {
                                                                '--mg-row-index': Math.min(index, 12),
                                                            } as CSSProperties
                                                        }
                                                    >
                                                        <div className={styles.skuInfo}>
                                                            <ProductThumbnail
                                                                src={product?.image_url}
                                                                alt={productName}
                                                                size="sm"
                                                            />
                                                            <div className={styles.skuText}>
                                                                <span className={styles.skuName} title={productName}>
                                                                    {productName}
                                                                </span>
                                                                <span className={styles.skuCode}>{item.product_sku}</span>
                                                            </div>
                                                        </div>
                                                        <div className={styles.skuActions}>
                                                            {item.is_primary ? (
                                                                <span className={styles.primaryBadge}>
                                                                    <Star className="size-3 fill-current" />
                                                                    Principal
                                                                </span>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    className={styles.makePrimaryBtn}
                                                                    onClick={() => void handleSetPrimary(item.id)}
                                                                    disabled={updateGroupItemMutation.isPending}
                                                                >
                                                                    Tornar principal
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                className={cn(styles.iconAction, styles.iconActionDanger)}
                                                                onClick={() => void handleRemoveItem(item.id)}
                                                                disabled={deleteGroupItemMutation.isPending}
                                                                title="Remover SKU do grupo"
                                                                aria-label="Remover SKU do grupo"
                                                            >
                                                                <CircleMinus className="size-4" strokeWidth={1.75} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                            {selectedGroupItems.length === 0 && (
                                                <div className={styles.skuEmpty}>
                                                    <span className={styles.skuEmptyTitle}>Nenhum SKU vinculado</span>
                                                    <span>Use “Vincular SKU” para adicionar produtos a este grupo.</span>
                                                </div>
                                            )}
                                        </div>
                                    </section>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
