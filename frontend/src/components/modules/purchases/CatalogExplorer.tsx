"use client"

import api from "@/services/api"
import { useState, useEffect, useRef } from "react"
import { 
    PurchaseItem, 
    NcmTax, 
    fetchProductCatalog, 
    fetchNcms, 
    addProductToCatalog, 
    updateProductInCatalog, 
    deleteProductFromCatalog 
} from "@/api/purchase"
import { getFactories, SupplierFactory, getMoldFactories, MoldFactory } from "@/api/factory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { 
    Package, Plus, Search, Trash2, Edit2, Save, AlertTriangle, 
    Globe, FileText, DollarSign, Layers, CheckCircle2, Factory, Wrench, X, Calculator
} from "lucide-react"
import { toast } from "sonner"
import { DataTableShell } from "@/components/layout/page"
import { TagBadge } from "@/components/ui/tag-badge"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { useUserContext } from "@/context/UserContext"

function AutocompleteInput({ value, onChange, options, placeholder }: { value: string, onChange: (v: string) => void, options: { sku: string, name: string }[], placeholder?: string }) {
    const [isOpen, setIsOpen] = useState(false)
    const [filteredOptions, setFilteredOptions] = useState<{ sku: string, name: string }[]>([])
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        setFilteredOptions(options.filter(opt => 
            opt.sku.toLowerCase().includes((value || "").toLowerCase()) || 
            opt.name.toLowerCase().includes((value || "").toLowerCase())
        ))
    }, [value, options])

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    return (
        <div ref={containerRef} className="relative w-full">
            <Input 
                value={value} 
                onChange={e => {
                    onChange(e.target.value)
                    setIsOpen(true)
                }}
                onFocus={() => setIsOpen(true)}
                placeholder={placeholder}
                className="h-8 text-xs bg-card"
            />
            {isOpen && filteredOptions.length > 0 && (
                <div className="absolute z-50 min-w-[120%] w-max max-w-[320px] mt-1 bg-popover border border-border rounded-md max-h-60 overflow-auto py-1">
                    {filteredOptions.map((option, index) => (
                        <div 
                            key={`${option.sku}-${index}`} 
                            className="px-3 py-2 cursor-pointer hover:bg-muted/50 transition-colors flex flex-col gap-0.5 border-b border-border last:border-0"
                            onClick={() => {
                                onChange(option.sku)
                                setIsOpen(false)
                            }}
                        >
                            <span className="text-sm font-semibold text-foreground">{option.sku}</span>
                            <span className="text-[11px] leading-tight text-muted-foreground break-words whitespace-normal">{option.name}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

export function CatalogExplorer() {
    const { data: globalCatalog } = useProductProfileCatalog("", false)
    const systemSkus = globalCatalog?.map(item => ({ 
        sku: item.product_sku, 
        name: item.display_name || item.erp_name || "Produto sem nome"
    })).filter(x => x.sku) || []

    const [catalog, setCatalog] = useState<PurchaseItem[]>([])
    const [ncms, setNcms] = useState<NcmTax[]>([])
    const [factories, setFactories] = useState<SupplierFactory[]>([])
    const [moldFactories, setMoldFactories] = useState<MoldFactory[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [search, setSearch] = useState("")
    
    // Dialog state
    const [isSheetOpen, setIsSheetOpen] = useState(false)
    const [editingProduct, setEditingProduct] = useState<Partial<PurchaseItem> | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [isCustomNcm, setIsCustomNcm] = useState(false)

    // Delete confirmation state
    const [productToDelete, setProductToDelete] = useState<PurchaseItem | null>(null)

    // Load data
    const loadData = async () => {
        setIsLoading(true)
        try {
            const [catalogData, ncmsData, factoriesData, moldFactoriesData] = await Promise.all([
                fetchProductCatalog(),
                fetchNcms(),
                getFactories(""),
                getMoldFactories("")
            ])
            setCatalog(catalogData || [])
            setNcms(ncmsData || [])
            setFactories(factoriesData || [])
            setMoldFactories(moldFactoriesData || [])
        } catch (e) {
            console.error("Failed to load catalog data", e)
            toast.error("Erro ao carregar dados do catálogo.")
        } finally {
            setIsLoading(false)
        }
    }

    const { activeCompanySlug } = useUserContext()

    useEffect(() => {
        loadData()
    }, [activeCompanySlug])
    // Calculate Carton CBM for item
    const getCartonCbm = (item: PurchaseItem) => {
        if (item.carton_length && item.carton_width && item.carton_height) {
            return (item.carton_length * item.carton_width * item.carton_height) / 1_000_000
        }
        return 0
    }

    const [selectedSupplierFilter, setSelectedSupplierFilter] = useState<string>("all")

    const filteredCatalog = catalog.filter(item => {
        const matchesSearch = (item.product_name || "").toLowerCase().includes(search.toLowerCase()) ||
            (item.ncm_code || "").toLowerCase().includes(search.toLowerCase()) ||
            (item.supplier || "").toLowerCase().includes(search.toLowerCase()) ||
            (item.description || "").toLowerCase().includes(search.toLowerCase()) ||
            (item.product_sku || "").toLowerCase().includes(search.toLowerCase()) ||
            (item.sku_127v || "").toLowerCase().includes(search.toLowerCase()) ||
            (item.sku_220v || "").toLowerCase().includes(search.toLowerCase())

        const matchesSupplier = selectedSupplierFilter === "all" || item.supplier === selectedSupplierFilter

        return matchesSearch && matchesSupplier
    })

    // Aggregates
    const totalItems = catalog.length
    const uniqueSuppliersList = Array.from(new Set(catalog.map(item => item.supplier).filter((s): s is string => Boolean(s))))
    const uniqueSuppliers = uniqueSuppliersList.length
    const avgFob = catalog.length > 0 
        ? catalog.reduce((acc, item) => acc + (item.unit_fob || 0), 0) / catalog.length 
        : 0
    const avgSalePrice = catalog.length > 0 
        ? catalog.reduce((acc, item) => acc + (item.sale_price || 0), 0) / catalog.length 
        : 0

    const handleSkuChange = (field: keyof PurchaseItem, val: string) => {
        if (!editingProduct) return
        const updates: Partial<PurchaseItem> = { [field]: val }
        
        // Auto-fill photo_url from inventory if empty
        if (!editingProduct.photo_url && val) {
            const profile = globalCatalog?.find(p => p.product_sku === val)
            if (profile?.image_url) {
                updates.photo_url = profile.image_url
            }
        }
        
        setEditingProduct({ ...editingProduct, ...updates })
    }

    const handleOpenCreate = () => {
        setIsCustomNcm(false)
        setEditingProduct({
            product_name: "",
            ncm_code: "",
            supplier: "",
            description: "",
            quantity: 0,
            unit_fob: 0,
            quantity_per_carton: 1,
            carton_length: 0,
            carton_width: 0,
            carton_height: 0,
            carton_net_weight: 0,
            carton_gross_weight: 0,
            sale_price: 0,
            voltage_mode: "single",
            voltage: "BIVOLT",
            sku_127v: "",
            sku_220v: "",
            sku_bivolt: "",
            photo_url: ""
        })
        setIsSheetOpen(true)
    }

    const handleOpenEdit = (product: PurchaseItem) => {
        setIsCustomNcm(false)
        setEditingProduct({ ...product })
        setIsSheetOpen(true)
    }

    const handleSave = async () => {
        if (!editingProduct || !editingProduct.product_name) {
            toast.error("O nome do produto é obrigatório.")
            return
        }

        setIsSaving(true)
        try {
            if (editingProduct.id) {
                await updateProductInCatalog(editingProduct.id, editingProduct)
                toast.success("Produto atualizado com sucesso!")
            } else {
                await addProductToCatalog(editingProduct)
                toast.success("Produto adicionado ao catálogo!")
            }
            setIsSheetOpen(false)
            setEditingProduct(null)
            loadData()
        } catch (e) {
            console.error("Failed to save product", e)
            toast.error("Erro ao salvar produto no catálogo.")
        } finally {
            setIsSaving(false)
        }
    }

    const [isDeleting, setIsDeleting] = useState(false)

    const handleDelete = async (id?: number) => {
        if (!id) return
        const targetName = productToDelete?.product_name?.trim().toLowerCase()
        setIsDeleting(true)
        try {
            await deleteProductFromCatalog(id)
            toast.success("Produto removido do catálogo com sucesso.")
            // Optimistically remove from local state
            setCatalog(prev => prev.filter(item => {
                if (item.id === id) return false
                if (targetName && item.product_name?.trim().toLowerCase() === targetName) return false
                return true
            }))
            setProductToDelete(null)
            loadData()
        } catch (e: any) {
            console.error("Failed to delete product", e)
            const detailMsg = e?.response?.data?.detail || "Erro ao remover produto do catálogo."
            toast.error(detailMsg)
        } finally {
            setIsDeleting(false)
        }
    }

    if (isLoading) {
        return (
            <div className="p-12 space-y-4">
                <div className="h-56 md:h-96 bg-muted/30 animate-pulse rounded-lg border border-border" />
            </div>
        )
    }

    return (
        <div className="w-full space-y-6">

            {/* ── 2. Toolbar & Controls ── */}
            <DataTableShell
                title="Produtos do catálogo"
                count={<TagBadge color="#64748b" className="font-mono">{filteredCatalog.length} de {totalItems}</TagBadge>}
                toolbar={
                <div className="flex w-full flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2.5 flex-wrap flex-1">
                    {/* Search Input */}
                    <div className="relative min-w-[240px] max-w-sm">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar produto, SKU, NCM, fabricante..."
                            className="h-8 pl-8 pr-7 text-xs bg-background border-border"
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

                    {/* Filter by Supplier */}
                    {uniqueSuppliersList.length > 0 && (
                        <Select value={selectedSupplierFilter} onValueChange={setSelectedSupplierFilter}>
                            <SelectTrigger size="sm" className="h-8 text-xs bg-background border-border min-w-[200px]">
                                <SelectValue placeholder="Fabricante" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Todos os Fabricantes ({uniqueSuppliersList.length})</SelectItem>
                                {uniqueSuppliersList.map(s => (
                                    <SelectItem key={s} value={s}>{s}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}

                    <span className="text-[11px] font-medium text-muted-foreground pl-1 tabular-nums">
                        {filteredCatalog.length} de {totalItems} produtos
                    </span>
                    </div>

                {/* New Product Action Button */}
                <Button 
                    size="sm"
                    onClick={handleOpenCreate}
                    className="h-8 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg gap-1.5 cursor-pointer shrink-0"
                >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo Produto</span>
                </Button>
                </div>
                }
            >
                {/* ── 3. Full-Width Products Table ── */}
                {filteredCatalog.length === 0 ? (
                    <div className="p-16 text-center">
                        <Package className="w-10 h-10 text-muted-foreground/40 mx-auto mb-3" />
                        <h3 className="text-sm font-semibold text-foreground">Nenhum produto encontrado</h3>
                        <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                            {search || selectedSupplierFilter !== "all" 
                                ? "Tente ajustar os termos da busca ou os filtros aplicados." 
                                : "Comece cadastrando os primeiros produtos do catálogo de importação."}
                        </p>
                        <Button 
                            size="sm"
                            onClick={handleOpenCreate} 
                            className="mt-4 h-8 px-3 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg gap-1.5 cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Produto</span>
                        </Button>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border bg-muted/20 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                    <th className="px-4 py-3">Produto & Identificação</th>
                                    <th className="px-4 py-3">Voltagem / SKUs</th>
                                    <th className="px-4 py-3">NCM</th>
                                    <th className="px-4 py-3">Embalagem & CBM</th>
                                    <th className="px-4 py-3">Fabricante</th>
                                    <th className="px-4 py-3 text-right">FOB Unit.</th>
                                    <th className="px-4 py-3 text-right">Venda Sugerida</th>
                                    <th className="px-4 py-3 text-center">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border/60">
                                {filteredCatalog.map(product => {
                                    const cbm = getCartonCbm(product)
                                    return (
                                        <tr key={product.id} className="hover:bg-muted/30 transition-colors group">
                                            {/* Product & Photo */}
                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <ProductThumbnail
                                                        src={product.photo_url}
                                                        alt={product.product_name}
                                                        size="md"
                                                    />
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-bold text-foreground font-display line-clamp-1" title={product.product_name}>
                                                            {product.product_name}
                                                        </div>
                                                        <div className="flex items-center gap-1.5 mt-0.5">
                                                            {product.product_code && (
                                                                <TagBadge color="#64748b" className="font-mono">
                                                                    Cód: {product.product_code}
                                                                </TagBadge>
                                                            )}
                                                            {product.product_sku && (
                                                                <TagBadge color="#2563eb" className="font-mono font-semibold">
                                                                    {product.product_sku}
                                                                </TagBadge>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Voltage & Specific SKUs */}
                                            <td className="px-4 py-3.5">
                                                <div className="flex flex-col gap-1">
                                                    <div className="flex items-center gap-1 flex-wrap">
                                                        {product.sku_127v && (
                                                            <TagBadge color="#2563eb" className="font-mono font-semibold">
                                                                127V: {product.sku_127v}
                                                            </TagBadge>
                                                        )}
                                                        {product.sku_220v && (
                                                            <TagBadge color="#7c3aed" className="font-mono font-semibold">
                                                                220V: {product.sku_220v}
                                                            </TagBadge>
                                                        )}
                                                        {product.sku_bivolt && (
                                                            <TagBadge color="#059669" className="font-mono font-semibold">
                                                                BIVOLT: {product.sku_bivolt}
                                                            </TagBadge>
                                                        )}
                                                        {!product.sku_127v && !product.sku_220v && !product.sku_bivolt && (
                                                            <span className="text-[10px] text-muted-foreground font-mono">
                                                                {product.voltage || "Padrão"}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* NCM */}
                                            <td className="px-4 py-3.5">
                                                {product.ncm_code ? (
                                                    <TagBadge color="#64748b" className="font-mono">
                                                        {product.ncm_code}
                                                    </TagBadge>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">—</span>
                                                )}
                                            </td>

                                            {/* Packaging & CBM */}
                                            <td className="px-4 py-3.5">
                                                <div className="text-xs space-y-0.5">
                                                    <div className="font-mono text-[11px] font-semibold text-foreground flex items-center gap-1">
                                                        <span>{cbm > 0 ? `${cbm.toFixed(3)} m³` : "—"}</span>
                                                        <span className="text-muted-foreground font-normal">/ cx</span>
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground font-medium">
                                                        {product.quantity_per_carton || 1} un/cx
                                                        {product.carton_gross_weight ? ` • ${product.carton_gross_weight} kg` : ""}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Supplier / Factory */}
                                            <td className="px-4 py-3.5">
                                                <div className="min-w-0">
                                                    <div className="text-xs font-semibold text-foreground truncate" title={product.supplier || ''}>
                                                        {product.supplier || "—"}
                                                    </div>
                                                    {product.mold_supplier && (
                                                        <div className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5 truncate">
                                                            <Wrench className="w-2.5 h-2.5 shrink-0" />
                                                            <span>Molde: {product.mold_supplier}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </td>

                                            {/* FOB Unit USD */}
                                            <td className="px-4 py-3.5 text-right">
                                                <div className="font-mono font-bold text-xs text-foreground tabular-nums">
                                                    $ {(product.unit_fob || 0).toFixed(2)}
                                                </div>
                                                <span className="text-[10px] text-muted-foreground uppercase font-semibold">USD</span>
                                            </td>

                                            {/* Sale Price BRL */}
                                            <td className="px-4 py-3.5 text-right">
                                                <div className="font-mono font-bold text-xs text-blue-600 dark:text-blue-400 tabular-nums">
                                                    R$ {(product.sale_price || 0).toFixed(2)}
                                                </div>
                                                <span className="text-[10px] text-muted-foreground uppercase font-semibold">BRL</span>
                                            </td>

                                            {/* Actions */}
                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Button 
                                                        size="sm" 
                                                        variant="ghost" 
                                                        onClick={() => handleOpenEdit(product)}
                                                        className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md cursor-pointer"
                                                        title="Editar produto"
                                                    >
                                                        <Edit2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                    <Button 
                                                        size="sm" 
                                                        variant="ghost" 
                                                        onClick={() => setProductToDelete(product)}
                                                        className="h-8 w-8 p-0 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 rounded-md cursor-pointer"
                                                        title="Excluir produto"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </DataTableShell>

            {/* ── 4. Edit / Create Sheet (Drawer) ── */}
            <Sheet open={isSheetOpen} onOpenChange={(open) => !open && setIsSheetOpen(false)}>
                <SheetContent side="right" className="w-[90vw] sm:max-w-xl overflow-hidden bg-card border-l border-border text-foreground p-0 flex flex-col">
                    {editingProduct && (
                        <div className="flex min-h-0 flex-1 flex-col">
                            <SheetHeader className="border-b border-border px-6 py-5">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                                        <Package className="w-4 h-4 text-primary" />
                                    </div>
                                    <div>
                                        <SheetTitle className="text-base font-bold text-foreground font-display">
                                            {editingProduct.id ? "Editar Produto do Catálogo" : "Novo Produto no Catálogo"}
                                        </SheetTitle>
                                        <SheetDescription className="text-xs text-muted-foreground">
                                            Especificações técnicas, dimensões de caixa e premissas de custo.
                                        </SheetDescription>
                                    </div>
                                </div>
                            </SheetHeader>

                            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 pb-6">
                                {/* 1. Identificação */}
                                <div className="bg-muted/20 border border-border/70 rounded-lg p-4 space-y-3">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                        <Package className="w-3 h-3 text-primary" />
                                        <span>Identificação Básica</span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="col-span-2 space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Nome do Produto *</Label>
                                            <Input 
                                                value={editingProduct.product_name || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_name: e.target.value })}
                                                placeholder="Ex: Air Fryer 12L Digital"
                                                className="h-8 text-xs bg-background border-border font-medium"
                                            />
                                        </div>
                                        <div className="col-span-1 space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Cód. Interno</Label>
                                            <Input 
                                                value={editingProduct.product_code || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_code: e.target.value })}
                                                placeholder="Ex: AF-12L"
                                                className="h-8 text-xs bg-background border-border font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Fabricante / Fornecedor</Label>
                                            <select
                                                value={editingProduct.supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, supplier: e.target.value })}
                                                className="flex h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs outline-none cursor-pointer font-medium"
                                            >
                                                <option value="">Selecione a Fábrica...</option>
                                                {factories.map(f => (
                                                    <option key={f.id} value={f.name}>{f.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Ferramentaria de Molde</Label>
                                            <select
                                                value={editingProduct.mold_supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, mold_supplier: e.target.value })}
                                                className="flex h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs outline-none cursor-pointer font-medium"
                                            >
                                                <option value="">Selecione o Molde...</option>
                                                {moldFactories.map(f => (
                                                    <option key={f.id} value={f.name}>{f.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="col-span-1 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs font-semibold text-foreground">NCM *</Label>
                                                {isCustomNcm ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCustomNcm(false)}
                                                        className="text-[10px] text-primary hover:underline cursor-pointer"
                                                    >
                                                        Selecionar
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCustomNcm(true)}
                                                        className="text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                                                        title="Digitar NCM manualmente"
                                                    >
                                                        Digitar
                                                    </button>
                                                )}
                                            </div>
                                            {isCustomNcm ? (
                                                <Input 
                                                    value={editingProduct.ncm_code || ""} 
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, ncm_code: e.target.value })}
                                                    placeholder="Ex: 85167920"
                                                    className="h-8 text-xs bg-background border-border font-mono font-bold"
                                                    autoFocus
                                                />
                                            ) : (
                                                <select
                                                    value={editingProduct.ncm_code || ""}
                                                    onChange={(e) => {
                                                        if (e.target.value === "__custom__") {
                                                            setIsCustomNcm(true)
                                                        } else {
                                                            setEditingProduct({ ...editingProduct, ncm_code: e.target.value })
                                                        }
                                                    }}
                                                    className="flex h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs outline-none cursor-pointer font-medium font-mono font-bold"
                                                >
                                                    <option value="">Selecione o NCM...</option>
                                                    {ncms.map(n => (
                                                        <option key={n.id} value={n.ncm_code}>
                                                            {n.ncm_code} {n.description ? `— ${n.description}` : ""}
                                                        </option>
                                                    ))}
                                                    {editingProduct.ncm_code && !ncms.some(n => n.ncm_code === editingProduct.ncm_code) && (
                                                        <option value={editingProduct.ncm_code}>
                                                            {editingProduct.ncm_code} (Atual)
                                                        </option>
                                                    )}
                                                    <option value="__custom__">+ Digitar outro NCM...</option>
                                                </select>
                                            )}
                                            {(() => {
                                                const matchedNcm = ncms.find(n => n.ncm_code === editingProduct.ncm_code)
                                                if (!matchedNcm) return null
                                                return (
                                                    <span className="text-[10px] text-muted-foreground block truncate" title={matchedNcm.description || ""}>
                                                        {matchedNcm.description ? `${matchedNcm.description} • ` : ""}II: {(matchedNcm.ii_rate * 100).toFixed(0)}%
                                                    </span>
                                                )
                                            })()}
                                        </div>
                                        <div className="col-span-2 space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">URL da Imagem / Foto</Label>
                                            <Input 
                                                value={editingProduct.photo_url || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, photo_url: e.target.value })}
                                                placeholder="https://..."
                                                className="h-8 text-xs bg-background border-border"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <Label className="text-xs font-semibold text-foreground">Descrição Técnica</Label>
                                        <Input 
                                            value={editingProduct.description || ""} 
                                            onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                            placeholder="Ex: 1800W, visor digital touch, acabamento inox..."
                                            className="h-8 text-xs bg-background border-border"
                                        />
                                    </div>
                                </div>

                                {/* 2. Voltagens & SKUs */}
                                <div className="bg-muted/20 border border-border/70 rounded-lg p-4 space-y-3">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                                        <span className="flex items-center gap-1.5">
                                            <Layers className="w-3 h-3 text-blue-500" />
                                            <span>SKUs por Voltagem</span>
                                        </span>
                                        <span className="text-[10px] font-mono text-muted-foreground">
                                            {systemSkus.length} SKUs no sistema
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-blue-600 dark:text-blue-400">SKU 127V</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_127v || ""} 
                                                onChange={(val) => handleSkuChange('sku_127v', val)}
                                                options={systemSkus}
                                                placeholder="Ex: AF12L-127"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-purple-600 dark:text-purple-400">SKU 220V</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_220v || ""} 
                                                onChange={(val) => handleSkuChange('sku_220v', val)}
                                                options={systemSkus}
                                                placeholder="Ex: AF12L-220"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">SKU Bivolt</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_bivolt || ""} 
                                                onChange={(val) => handleSkuChange('sku_bivolt', val)}
                                                options={systemSkus}
                                                placeholder="Ex: AF12L-BIV"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* 3. Embalagem & Cubagem */}
                                <div className="bg-muted/20 border border-border/70 rounded-lg p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                            <Calculator className="w-3 h-3 text-amber-600" />
                                            <span>Dimensões de Caixa (Master Carton)</span>
                                        </div>
                                        {editingProduct.carton_length && editingProduct.carton_width && editingProduct.carton_height ? (
                                            <span className="text-[10px] font-mono font-bold text-amber-600 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                                                CBM: {((editingProduct.carton_length * editingProduct.carton_width * editingProduct.carton_height) / 1_000_000).toFixed(4)} m³
                                            </span>
                                        ) : null}
                                    </div>

                                    <div className="grid grid-cols-4 gap-2.5">
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Qtd / Caixa</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.quantity_per_carton === 0 ? '' : (editingProduct.quantity_per_carton ?? 1)} 
                                                placeholder="1"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, quantity_per_carton: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono font-bold"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Comp. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_length === 0 ? '' : (editingProduct.carton_length ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_length: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Larg. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_width === 0 ? '' : (editingProduct.carton_width ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_width: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Alt. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_height === 0 ? '' : (editingProduct.carton_height ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_height: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-1">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Peso Líquido (kg)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.carton_net_weight === 0 ? '' : (editingProduct.carton_net_weight ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_net_weight: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Peso Bruto (kg)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.carton_gross_weight === 0 ? '' : (editingProduct.carton_gross_weight ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_gross_weight: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* 4. Custos e Preços */}
                                <div className="bg-muted/20 border border-border/70 rounded-lg p-4 space-y-3">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                        <DollarSign className="w-3 h-3 text-emerald-600" />
                                        <span>Preços de Referência</span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">FOB Unitário (USD)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.unit_fob === 0 ? '' : (editingProduct.unit_fob ?? '')} 
                                                placeholder="0.00"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, unit_fob: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border font-mono font-bold"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-blue-600 dark:text-blue-400">Preço Venda Sugerido (R$)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.sale_price === 0 ? '' : (editingProduct.sale_price ?? '')} 
                                                placeholder="0.00"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, sale_price: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 font-mono font-bold"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Drawer Footer Actions */}
                            <div className="shrink-0 border-t border-border bg-card px-6 py-4 flex items-center justify-end gap-2.5">
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={() => {
                                        setIsSheetOpen(false)
                                        setEditingProduct(null)
                                    }}
                                    className="h-8 px-4 text-xs font-semibold cursor-pointer"
                                 >
                                     Cancelar
                                 </Button>
                                 <Button 
                                     size="sm"
                                     onClick={handleSave} 
                                     disabled={isSaving}
                                     className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg flex items-center gap-1.5 cursor-pointer"
                                 >
                                     {isSaving ? (
                                         <>
                                             <span className="w-3 h-3 border-2 border-white dark:border-zinc-950 border-t-transparent rounded-full animate-spin"></span>
                                             <span>Salvando...</span>
                                         </>
                                     ) : (
                                         <>
                                             <Save className="w-3.5 h-3.5" />
                                             <span>Salvar Produto</span>
                                         </>
                                     )}
                                 </Button>
                             </div>
                         </div>
                     )}
                 </SheetContent>
             </Sheet>

             {/* ── 5. Confirm Delete Modal (Pareto Standard) ── */}
             <ParetoDelete
                 open={Boolean(productToDelete)}
                 onOpenChange={(open) => !open && setProductToDelete(null)}
                 onConfirm={() => {
                     if (productToDelete?.id) {
                         handleDelete(productToDelete.id)
                     }
                 }}
                 itemName={productToDelete?.product_name || "este produto"}
                 title="Excluir Produto do Catálogo"
                 description={
                     productToDelete ? (
                         <span>
                             Tem certeza que deseja remover <strong className="font-semibold text-foreground">"{productToDelete.product_name}"</strong> do catálogo? O produto deixará de ficar disponível para seleção em novos planejamentos de compras. Pedidos e contêineres já cadastrados no histórico permanecerão intactos.
                         </span>
                     ) : undefined
                 }
                 severity="medium"
                 isLoading={isDeleting}
             />
        </div>
    )
}
