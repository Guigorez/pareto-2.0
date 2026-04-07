'use client'

import { useEffect, useMemo, useState } from 'react'
import {
    Image as ImageIcon,
    PackageSearch,
    Plus,
    Save,
    Search,
    Star,
    Trash2,
} from 'lucide-react'
import { toast } from 'sonner'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
    useAddProductGroupItem,
    useCreateProductGroup,
    useDeleteProductGroupItem,
    useProductGroupItems,
    useProductGroups,
    useProductProfileCatalog,
    useUpdateProductGroupItem,
    useUpsertProductProfile,
    type ProductProfileCatalogItem,
} from '@/hooks/use-product-profile'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'

type ProductFormState = {
    display_name: string
    image_url: string
    weight_kg: string
    height_cm: string
    width_cm: string
    length_cm: string
    notes: string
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
    }
}

export default function ProductProfilePage() {
    const [search, setSearch] = useState('')
    const [selectedSku, setSelectedSku] = useState<string | null>(null)
    const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null)
    const [groupSearchOpen, setGroupSearchOpen] = useState(false)
    const [formState, setFormState] = useState<ProductFormState>(toFormState(null))
    const [newGroupName, setNewGroupName] = useState('')

    const { data: catalog = [], isLoading } = useProductProfileCatalog(search)
    const { data: groups = [] } = useProductGroups()
    const { data: selectedGroupItems = [] } = useProductGroupItems(selectedGroupId)

    const upsertProfileMutation = useUpsertProductProfile()
    const createGroupMutation = useCreateProductGroup()
    const addGroupItemMutation = useAddProductGroupItem()
    const updateGroupItemMutation = useUpdateProductGroupItem()
    const deleteGroupItemMutation = useDeleteProductGroupItem()

    useEffect(() => {
        if (!catalog.length) {
            setSelectedSku(null)
            return
        }

        setSelectedSku((current) => (current && catalog.some((item) => item.product_sku === current) ? current : catalog[0].product_sku))
    }, [catalog])

    const selectedProduct = useMemo(
        () => catalog.find((item) => item.product_sku === selectedSku) ?? null,
        [catalog, selectedSku]
    )

    useEffect(() => {
        setFormState(toFormState(selectedProduct))
        if (selectedProduct?.product_group_id) {
            setSelectedGroupId(selectedProduct.product_group_id)
        }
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
        const completedProfiles = catalog.filter(
            (item) => item.display_name || item.image_url || item.weight_kg || item.height_cm || item.width_cm || item.length_cm
        ).length
        const groupedProducts = catalog.filter((item) => item.product_group_id).length

        return {
            totalProducts: catalog.length,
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
            },
        })
        toast.success('Perfil do produto atualizado')
    }

    const handleCreateGroup = async () => {
        if (!newGroupName.trim()) {
            toast.error('Informe o nome do grupo')
            return
        }

        const internalCode = newGroupName
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-zA-Z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toUpperCase()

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
            payload: {
                product_sku: sku,
                is_primary: selectedGroupItems.length === 0,
            },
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
        <div className="space-y-6 px-4 py-6 xl:px-6 2xl:px-8">
            <div className="rounded-[28px] border border-slate-200 bg-gradient-to-br from-white via-orange-50/30 to-slate-50 p-6">
                <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
                    <div className="max-w-3xl space-y-3">
                        <span className="inline-flex items-center rounded-full border border-orange-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-orange-700">
                            Cadastro mestre
                        </span>
                        <div>
                            <h1 className="text-3xl font-black tracking-tight text-slate-950">Perfil do Produto</h1>
                            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                                Aqui fica a ficha comercial do produto: nome oficial, foto, dimensoes, peso e relacionamento entre variantes
                                que compartilham a mesma estrategia de anuncio.
                            </p>
                        </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                        <Card className="border-slate-200 shadow-none">
                            <CardContent className="p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Produtos</p>
                                <p className="mt-2 text-2xl font-black text-slate-950">{stats.totalProducts}</p>
                            </CardContent>
                        </Card>
                        <Card className="border-slate-200 shadow-none">
                            <CardContent className="p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Perfis preenchidos</p>
                                <p className="mt-2 text-2xl font-black text-slate-950">{stats.completedProfiles}</p>
                            </CardContent>
                        </Card>
                        <Card className="border-slate-200 shadow-none">
                            <CardContent className="p-4">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">SKUs agrupados</p>
                                <p className="mt-2 text-2xl font-black text-slate-950">{stats.groupedProducts}</p>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1.1fr)_minmax(320px,0.9fr)]">
                <Card className="border-slate-200 shadow-none">
                    <CardHeader className="border-b pb-4">
                        <CardTitle className="text-base">Catalogo</CardTitle>
                        <CardDescription>Selecione o SKU para editar o perfil comercial.</CardDescription>
                        <div className="relative pt-2">
                            <Search className="absolute left-3 top-5 h-4 w-4 text-slate-400" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar SKU ou nome..."
                                className="pl-9"
                            />
                        </div>
                    </CardHeader>
                    <CardContent className="max-h-[780px] overflow-y-auto p-2">
                        {catalog.map((item) => (
                            <button
                                key={item.product_sku}
                                type="button"
                                onClick={() => setSelectedSku(item.product_sku)}
                                className={cn(
                                    'w-full rounded-2xl border px-4 py-4 text-left transition-colors',
                                    selectedSku === item.product_sku
                                        ? 'border-orange-300 bg-orange-50'
                                        : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                                )}
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-semibold text-slate-950">{item.display_name || item.erp_name}</p>
                                        <p className="mt-1 font-mono text-[11px] text-slate-500">{item.product_sku}</p>
                                    </div>
                                    {item.product_group_name && (
                                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
                                            Em grupo
                                        </span>
                                    )}
                                </div>
                            </button>
                        ))}

                        {!isLoading && catalog.length === 0 && (
                            <div className="px-4 py-10 text-center text-sm text-slate-500">Nenhum produto encontrado.</div>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-none">
                    <CardHeader className="border-b pb-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <CardTitle className="text-base">Ficha do produto</CardTitle>
                                <CardDescription>
                                    Ajuste o nome comercial e os dados fisicos que outras abas vao consumir.
                                </CardDescription>
                            </div>
                            {selectedProduct?.product_group_name && (
                                <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-600">
                                    {selectedProduct.product_group_name}
                                </span>
                            )}
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6 p-6">
                        {selectedProduct ? (
                            <>
                                <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
                                    <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 p-4">
                                        <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white">
                                            {formState.image_url ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={formState.image_url} alt={selectedProduct.display_name || selectedProduct.erp_name} className="h-full w-full object-cover" />
                                            ) : (
                                                <div className="flex flex-col items-center gap-3 text-slate-400">
                                                    <ImageIcon className="h-8 w-8" />
                                                    <span className="text-xs font-medium">Sem foto</span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="mt-4 text-xs text-slate-500">
                                            ERP: <span className="font-semibold text-slate-700">{selectedProduct.erp_name}</span>
                                        </div>
                                        <div className="mt-1 font-mono text-[11px] text-slate-500">{selectedProduct.product_sku}</div>
                                    </div>

                                    <div className="space-y-4">
                                        <div className="grid gap-4 md:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Nome comercial</label>
                                                <Input value={formState.display_name} onChange={(e) => setFormState((prev) => ({ ...prev, display_name: e.target.value }))} />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">URL da imagem</label>
                                                <Input value={formState.image_url} onChange={(e) => setFormState((prev) => ({ ...prev, image_url: e.target.value }))} />
                                            </div>
                                        </div>

                                        <div className="grid gap-4 md:grid-cols-4">
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Peso (kg)</label>
                                                <Input value={formState.weight_kg} onChange={(e) => setFormState((prev) => ({ ...prev, weight_kg: e.target.value }))} />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Altura (cm)</label>
                                                <Input value={formState.height_cm} onChange={(e) => setFormState((prev) => ({ ...prev, height_cm: e.target.value }))} />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Largura (cm)</label>
                                                <Input value={formState.width_cm} onChange={(e) => setFormState((prev) => ({ ...prev, width_cm: e.target.value }))} />
                                            </div>
                                            <div>
                                                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Comprimento (cm)</label>
                                                <Input value={formState.length_cm} onChange={(e) => setFormState((prev) => ({ ...prev, length_cm: e.target.value }))} />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Observacoes</label>
                                            <Textarea
                                                value={formState.notes}
                                                onChange={(e) => setFormState((prev) => ({ ...prev, notes: e.target.value }))}
                                                className="min-h-[140px]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                                    <div className="flex flex-wrap gap-6 text-sm text-slate-600">
                                        <span>Estoque: <strong className="text-slate-950">{selectedProduct.quantity}</strong></span>
                                        <span>Reservado: <strong className="text-slate-950">{selectedProduct.reserved}</strong></span>
                                        <span>Custo: <strong className="text-slate-950">R$ {selectedProduct.cost_price.toFixed(2)}</strong></span>
                                    </div>

                                    <Button onClick={handleSaveProfile} disabled={upsertProfileMutation.isPending} className="bg-orange-500 hover:bg-orange-600">
                                        <Save className="mr-2 h-4 w-4" />
                                        Salvar perfil
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-center text-slate-500">
                                <PackageSearch className="h-10 w-10 text-slate-300" />
                                <p className="font-semibold text-slate-700">Selecione um produto</p>
                                <p className="max-w-sm text-sm">Escolha um SKU no catalogo lateral para abrir a ficha completa do produto.</p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="space-y-6">
                    <Card className="border-slate-200 shadow-none">
                        <CardHeader className="border-b pb-4">
                            <CardTitle className="text-base">Grupos comerciais</CardTitle>
                            <CardDescription>Cadastre familias como 127V e 220V que usam o mesmo anuncio.</CardDescription>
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
                                        <div className="mt-1 text-[11px] text-slate-500">{group.allocation_rule === 'equal_split' ? 'Divisao igual entre SKUs' : group.allocation_rule}</div>
                                    </button>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-none">
                        <CardHeader className="border-b pb-4">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <CardTitle className="text-base">SKUs do grupo</CardTitle>
                                    <CardDescription>
                                        {groups.find((group) => group.id === selectedGroupId)?.name || 'Selecione um grupo comercial'}
                                    </CardDescription>
                                </div>

                                {selectedGroupId && (
                                    <Popover open={groupSearchOpen} onOpenChange={setGroupSearchOpen}>
                                        <PopoverTrigger asChild>
                                            <Button variant="outline" size="sm">
                                                <Plus className="mr-1 h-4 w-4" />
                                                Vincular SKU
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[360px] p-0" align="end">
                                            <Command>
                                                <CommandInput placeholder="Buscar SKU..." />
                                                <CommandList>
                                                    <CommandEmpty>Nenhum SKU disponivel.</CommandEmpty>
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
                                            <div key={item.id} className="flex items-center justify-between gap-4 px-6 py-4">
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
                                                        <Button variant="ghost" size="sm" onClick={() => handleSetPrimary(item.id)} disabled={updateGroupItemMutation.isPending}>
                                                            Tornar principal
                                                        </Button>
                                                    )}

                                                    <Button variant="outline" size="sm" onClick={() => handleRemoveItem(item.id)} disabled={deleteGroupItemMutation.isPending}>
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
                                    Selecione um grupo comercial para editar os SKUs vinculados.
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}
