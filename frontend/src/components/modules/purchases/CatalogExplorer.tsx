"use client"
import { NativeSelect } from "@/components/ui/native-select"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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
import { BareButton, Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { 
    Package, Plus, Search, Trash2, Edit2, Save, 
    DollarSign, Layers, Wrench, X, Calculator, Loader2
} from "lucide-react"
import { toast } from "sonner"
import { DataTableShell } from "@/components/layout/page"
import { Badge } from "@/components/ui/badge"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { useUserContext } from "@/context/UserContext"
import { ImageUploadInput } from "@/components/ui/image-upload-input"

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
        } catch (e: unknown) {
            console.error("Failed to delete product", e)
            const detailMsg = (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail || "Erro ao remover produto do catálogo."
            toast.error(detailMsg)
        } finally {
            setIsDeleting(false)
        }
    }

    return (
        <div className="w-full space-y-6">

            {/* ── 2. Toolbar & Controls ── */}
            <DataTableShell
                title="Produtos do catálogo"
                count={
                    <Badge variant="zinc" size="xs" className="font-mono">
                        {filteredCatalog.length} de {totalItems}
                    </Badge>
                }
                isLoading={isLoading}
                loadingRows={6}
                loadingCols={7}
                isEmpty={!isLoading && filteredCatalog.length === 0}
                emptyIcon={<Package />}
                emptyTitle="Nenhum produto encontrado"
                emptyDescription={
                    search || selectedSupplierFilter !== "all"
                        ? "Tente ajustar os termos da busca ou os filtros aplicados."
                        : "Comece cadastrando os primeiros produtos do catálogo de importação."
                }
                emptyAction={
                    <Button size="sm" onClick={handleOpenCreate}>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Produto</span>
                    </Button>
                }
                toolbar={
                    <div className="flex w-full flex-col items-stretch justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
                            {/* Search Input */}
                            <div className="relative w-full sm:w-auto sm:min-w-[240px] sm:max-w-sm flex-1">
                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                                <Input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar produto, SKU, NCM, fabricante..."
                                    className="h-8 pl-8 pr-7 text-xs w-full"
                                />
                                {search && (
                                    <BareButton
                                        type="button"
                                        onClick={() => setSearch("")}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                                        aria-label="Limpar busca"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </BareButton>
                                )}
                            </div>

                            {/* Filter by Supplier */}
                            {uniqueSuppliersList.length > 0 && (
                                <Select value={selectedSupplierFilter} onValueChange={setSelectedSupplierFilter}>
                                    <SelectTrigger size="sm" className="h-8 text-xs w-full sm:w-auto sm:min-w-[200px]">
                                        <SelectValue placeholder="Fabricante" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Todos os fabricantes ({uniqueSuppliersList.length})</SelectItem>
                                        {uniqueSuppliersList.map(s => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </div>

                        {/* New Product Action Button */}
                        <Button size="sm" onClick={handleOpenCreate} className="w-full sm:w-auto shrink-0">
                            <Plus className="w-3.5 h-3.5" />
                            <span>Novo Produto</span>
                        </Button>
                    </div>
                }
            >
                {/* ── 3. Full-Width Products Table (Desktop) ── */}
                <div className="hidden md:block w-full overflow-x-auto">
                <Table className="w-full text-left border-collapse">
                    <TableHeader>
                        <TableRow className="border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            <TableHead className="px-4 py-3">Produto & identificação</TableHead>
                            <TableHead className="px-4 py-3">Voltagem / SKUs</TableHead>
                            <TableHead className="px-4 py-3">NCM</TableHead>
                            <TableHead className="px-4 py-3">Embalagem & CBM</TableHead>
                            <TableHead className="px-4 py-3">Fabricante</TableHead>
                            <TableHead className="px-4 py-3 text-right">FOB unit.</TableHead>
                            <TableHead className="px-4 py-3 text-right">Venda sugerida</TableHead>
                            <TableHead className="px-4 py-3 text-center">Ações</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                        {filteredCatalog.map(product => {
                            const cbm = getCartonCbm(product)
                            return (
                                <TableRow key={product.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors group">
                                    {/* Product & Photo */}
                                    <TableCell className="px-4 py-3.5">
                                        <div className="flex items-center gap-3">
                                            <ProductThumbnail
                                                src={product.photo_url}
                                                alt={product.product_name}
                                                size="md"
                                            />
                                            <div className="min-w-0">
                                                <div className="text-xs font-semibold text-zinc-950 dark:text-zinc-50 line-clamp-1" title={product.product_name}>
                                                    {product.product_name}
                                                </div>
                                                <div className="flex items-center gap-1.5 mt-1">
                                                    {product.product_code && (
                                                        <Badge variant="zinc" size="xs" className="font-mono">
                                                            Cód: {product.product_code}
                                                        </Badge>
                                                    )}
                                                    {product.product_sku && (
                                                        <Badge variant="indigo" size="xs" className="font-mono">
                                                            {product.product_sku}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </TableCell>

                                    {/* Voltage & Specific SKUs */}
                                    <TableCell className="px-4 py-3.5">
                                        <div className="flex items-center gap-1 flex-wrap">
                                            {product.sku_127v && (
                                                <Badge variant="zinc" size="xs" className="font-mono">
                                                    127V: {product.sku_127v}
                                                </Badge>
                                            )}
                                            {product.sku_220v && (
                                                <Badge variant="zinc" size="xs" className="font-mono">
                                                    220V: {product.sku_220v}
                                                </Badge>
                                            )}
                                            {product.sku_bivolt && (
                                                <Badge variant="emerald" size="xs" className="font-mono">
                                                    Bivolt: {product.sku_bivolt}
                                                </Badge>
                                            )}
                                            {!product.sku_127v && !product.sku_220v && !product.sku_bivolt && (
                                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                                                    {product.voltage || "Padrão"}
                                                </span>
                                            )}
                                        </div>
                                    </TableCell>

                                    {/* NCM */}
                                    <TableCell className="px-4 py-3.5">
                                        {product.ncm_code ? (
                                            <Badge variant="outline" size="xs" className="font-mono">
                                                {product.ncm_code}
                                            </Badge>
                                        ) : (
                                            <span className="text-xs text-zinc-400 dark:text-zinc-500">—</span>
                                        )}
                                    </TableCell>

                                    {/* Packaging & CBM */}
                                    <TableCell className="px-4 py-3.5">
                                        <div className="text-xs space-y-0.5">
                                            <div className="font-mono tabular-nums text-[11px] font-medium text-zinc-950 dark:text-zinc-50 flex items-center gap-1">
                                                <span>{cbm > 0 ? `${cbm.toFixed(3)} m³` : "—"}</span>
                                                <span className="text-zinc-500 dark:text-zinc-400 font-normal">/ cx</span>
                                            </div>
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                                                {product.quantity_per_carton || 1} un/cx
                                                {product.carton_gross_weight ? ` · ${product.carton_gross_weight} kg` : ""}
                                            </div>
                                        </div>
                                    </TableCell>

                                    {/* Supplier / Factory */}
                                    <TableCell className="px-4 py-3.5">
                                        <div className="min-w-0">
                                            <div className="text-xs font-medium text-zinc-950 dark:text-zinc-50 truncate" title={product.supplier || ''}>
                                                {product.supplier || "—"}
                                            </div>
                                            {product.mold_supplier && (
                                                <div className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5 truncate">
                                                    <Wrench className="w-3 h-3 shrink-0" />
                                                    <span>Molde: {product.mold_supplier}</span>
                                                </div>
                                            )}
                                        </div>
                                    </TableCell>

                                    {/* FOB Unit USD */}
                                    <TableCell className="px-4 py-3.5 text-right">
                                        <div className="font-mono font-medium text-xs text-zinc-950 dark:text-zinc-50 tabular-nums">
                                            $ {(product.unit_fob || 0).toFixed(2)}
                                        </div>
                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono">USD</span>
                                    </TableCell>

                                    {/* Sale Price BRL */}
                                    <TableCell className="px-4 py-3.5 text-right">
                                        <div className="font-mono font-medium text-xs text-indigo-600 dark:text-indigo-400 tabular-nums">
                                            R$ {(product.sale_price || 0).toFixed(2)}
                                        </div>
                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono">BRL</span>
                                    </TableCell>

                                    {/* Actions */}
                                    <TableCell className="px-4 py-3.5">
                                        <div className="flex items-center justify-center gap-1">
                                            <Button 
                                                size="icon-sm" 
                                                variant="ghost"
                                                onClick={() => handleOpenEdit(product)}
                                                className="text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
                                                title="Editar produto"
                                            >
                                                <Edit2 className="w-3.5 h-3.5" />
                                            </Button>
                                            <Button 
                                                size="icon-sm" 
                                                variant="ghost"
                                                onClick={() => setProductToDelete(product)}
                                                className="text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10"
                                                title="Excluir produto"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
                </div>

                {/* Mobile Catalog Cards */}
                <div className="md:hidden divide-y divide-border">
                    {filteredCatalog.map((product) => {
                        const cbm = getCartonCbm(product)
                        return (
                            <div key={`mob-cat-${product.id}`} className="p-3.5 space-y-3">
                                <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-start gap-3 min-w-0 flex-1">
                                        <ProductThumbnail
                                            src={product.photo_url}
                                            alt={product.product_name}
                                            size="md"
                                            className="shrink-0 mt-0.5"
                                        />
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <p className="text-xs font-semibold leading-snug text-zinc-950 dark:text-zinc-50 line-clamp-2">
                                                {product.product_name}
                                            </p>
                                            <div className="flex items-center gap-1 flex-wrap">
                                                {product.product_code && (
                                                    <Badge variant="zinc" size="xs" className="font-mono">
                                                        Cód: {product.product_code}
                                                    </Badge>
                                                )}
                                                {product.product_sku && (
                                                    <Badge variant="indigo" size="xs" className="font-mono">
                                                        {product.product_sku}
                                                    </Badge>
                                                )}
                                                {product.sku_127v && (
                                                    <Badge variant="zinc" size="xs" className="font-mono">
                                                        127V: {product.sku_127v}
                                                    </Badge>
                                                )}
                                                {product.sku_220v && (
                                                    <Badge variant="zinc" size="xs" className="font-mono">
                                                        220V: {product.sku_220v}
                                                    </Badge>
                                                )}
                                                {product.sku_bivolt && (
                                                    <Badge variant="emerald" size="xs" className="font-mono">
                                                        Bivolt: {product.sku_bivolt}
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1 shrink-0">
                                        <Button
                                            size="icon-sm"
                                            variant="ghost"
                                            onClick={() => handleOpenEdit(product)}
                                            className="text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
                                            title="Editar produto"
                                            aria-label={`Editar ${product.product_name}`}
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                        </Button>
                                        <Button
                                            size="icon-sm"
                                            variant="ghost"
                                            onClick={() => setProductToDelete(product)}
                                            className="text-zinc-500 hover:text-rose-600 hover:bg-rose-500/10"
                                            title="Excluir produto"
                                            aria-label={`Excluir ${product.product_name}`}
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-border/60 bg-zinc-50/60 dark:bg-zinc-900/40 p-2.5 text-xs">
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">FOB unit. USD</span>
                                        <span className="font-mono font-medium tabular-nums text-foreground">
                                            $ {(product.unit_fob || 0).toFixed(2)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">Venda sugerida BRL</span>
                                        <span className="font-mono font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                                            R$ {(product.sale_price || 0).toFixed(2)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">Embalagem / CBM</span>
                                        <span className="font-mono tabular-nums text-foreground">
                                            {cbm > 0 ? `${cbm.toFixed(3)} m³` : "—"} · {product.quantity_per_carton || 1} un/cx
                                        </span>
                                    </div>
                                    <div>
                                        <span className="block text-[11px] text-muted-foreground">Fabricante / NCM</span>
                                        <span className="truncate block text-foreground font-medium">
                                            {product.supplier || "—"} {product.ncm_code ? `· ${product.ncm_code}` : ""}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            </DataTableShell>

            {/* ── 4. Edit / Create Sheet (Drawer) ── */}
            <Sheet open={isSheetOpen} onOpenChange={(open) => !open && setIsSheetOpen(false)}>
                <SheetContent side="right" className="w-[90vw] sm:max-w-xl overflow-hidden bg-white dark:bg-[#131316] border-l border-zinc-200/80 dark:border-zinc-800/80 text-zinc-950 dark:text-zinc-50 p-0 flex flex-col">
                    {editingProduct && (
                        <div className="flex min-h-0 flex-1 flex-col">
                            <SheetHeader className="border-b border-zinc-200/80 dark:border-zinc-800/80 px-6 py-5">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-center shrink-0">
                                        <Package className="w-4 h-4 text-zinc-600 dark:text-zinc-300" />
                                    </div>
                                    <div>
                                        <SheetTitle className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                                            {editingProduct.id ? "Editar Produto do Catálogo" : "Novo Produto no Catálogo"}
                                        </SheetTitle>
                                        <SheetDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                                            Especificações técnicas, dimensões de caixa e premissas de custo.
                                        </SheetDescription>
                                    </div>
                                </div>
                            </SheetHeader>

                            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5 pb-6">
                                {/* 1. Identificação */}
                                <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 space-y-3">
                                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                                        <Package className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                        <span>Identificação básica</span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="col-span-2 space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Nome do produto *</Label>
                                            <Input 
                                                value={editingProduct.product_name || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_name: e.target.value })}
                                                placeholder="Ex: Air Fryer 12L Digital"
                                                className="h-8 text-xs font-medium"
                                            />
                                        </div>
                                        <div className="col-span-1 space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Cód. interno</Label>
                                            <Input 
                                                value={editingProduct.product_code || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_code: e.target.value })}
                                                placeholder="Ex: AF-12L"
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Fabricante / Fornecedor</Label>
                                            <NativeSelect
                                                value={editingProduct.supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, supplier: e.target.value })}
                                                className="flex h-8 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-2.5 text-xs outline-none cursor-pointer font-medium focus:border-ring focus:ring-2 focus:ring-ring/20"
                                            >
                                                <option value="">Selecione a fábrica...</option>
                                                {factories.map(f => (
                                                    <option key={f.id} value={f.name}>{f.name}</option>
                                                ))}
                                            </NativeSelect>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Ferramentaria de molde</Label>
                                            <NativeSelect
                                                value={editingProduct.mold_supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, mold_supplier: e.target.value })}
                                                className="flex h-8 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-2.5 text-xs outline-none cursor-pointer font-medium focus:border-ring focus:ring-2 focus:ring-ring/20"
                                            >
                                                <option value="">Selecione o molde...</option>
                                                {moldFactories.map(f => (
                                                    <option key={f.id} value={f.name}>{f.name}</option>
                                                ))}
                                            </NativeSelect>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="col-span-1 space-y-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">NCM *</Label>
                                                {isCustomNcm ? (
                                                    <BareButton
                                                        type="button"
                                                        onClick={() => setIsCustomNcm(false)}
                                                        className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                                    >
                                                        Selecionar
                                                    </BareButton>
                                                ) : (
                                                    <BareButton
                                                        type="button"
                                                        onClick={() => setIsCustomNcm(true)}
                                                        className="text-[11px] text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50 cursor-pointer"
                                                        title="Digitar NCM manualmente"
                                                    >
                                                        Digitar
                                                    </BareButton>
                                                )}
                                            </div>
                                            {isCustomNcm ? (
                                                <Input 
                                                    value={editingProduct.ncm_code || ""} 
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, ncm_code: e.target.value })}
                                                    placeholder="Ex: 85167920"
                                                    className="h-8 text-xs font-mono font-medium"
                                                    autoFocus
                                                />
                                            ) : (
                                                <NativeSelect
                                                    value={editingProduct.ncm_code || ""}
                                                    onChange={(e) => {
                                                        if (e.target.value === "__custom__") {
                                                            setIsCustomNcm(true)
                                                        } else {
                                                            setEditingProduct({ ...editingProduct, ncm_code: e.target.value })
                                                        }
                                                    }}
                                                    className="flex h-8 w-full rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-2.5 text-xs outline-none cursor-pointer font-medium font-mono focus:border-ring focus:ring-2 focus:ring-ring/20"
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
                                                </NativeSelect>
                                            )}
                                            {(() => {
                                                const matchedNcm = ncms.find(n => n.ncm_code === editingProduct.ncm_code)
                                                if (!matchedNcm) return null
                                                return (
                                                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block truncate" title={matchedNcm.description || ""}>
                                                        {matchedNcm.description ? `${matchedNcm.description} · ` : ""}II: {(matchedNcm.ii_rate * 100).toFixed(0)}%
                                                    </span>
                                                )
                                            })()}
                                        </div>
                                        <div className="col-span-2">
                                            <ImageUploadInput 
                                                value={editingProduct.photo_url || ""} 
                                                onChange={(val) => setEditingProduct({ ...editingProduct, photo_url: val })}
                                                label="Foto do produto"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Descrição técnica</Label>
                                        <Input 
                                            value={editingProduct.description || ""} 
                                            onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                            placeholder="Ex: 1800W, visor digital touch, acabamento inox..."
                                            className="h-8 text-xs"
                                        />
                                    </div>
                                </div>

                                {/* 2. Voltagens & SKUs */}
                                <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 space-y-3">
                                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
                                        <span className="flex items-center gap-1.5">
                                            <Layers className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                            <span>SKUs por voltagem</span>
                                        </span>
                                        <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 font-normal">
                                            {systemSkus.length} SKUs no sistema
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">SKU 127V</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_127v || ""} 
                                                onChange={(val) => handleSkuChange('sku_127v', val)}
                                                options={systemSkus}
                                                placeholder="Ex: AF12L-127"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">SKU 220V</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_220v || ""} 
                                                onChange={(val) => handleSkuChange('sku_220v', val)}
                                                options={systemSkus}
                                                placeholder="Ex: AF12L-220"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">SKU Bivolt</Label>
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
                                <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                                            <Calculator className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                            <span>Dimensões de caixa (Master Carton)</span>
                                        </div>
                                        {editingProduct.carton_length && editingProduct.carton_width && editingProduct.carton_height ? (
                                            <Badge variant="amber" size="xs" className="font-mono">
                                                CBM: {((editingProduct.carton_length * editingProduct.carton_width * editingProduct.carton_height) / 1_000_000).toFixed(4)} m³
                                            </Badge>
                                        ) : null}
                                    </div>

                                    <div className="grid grid-cols-4 gap-2.5">
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Qtd / caixa</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.quantity_per_carton === 0 ? '' : (editingProduct.quantity_per_carton ?? 1)} 
                                                placeholder="1"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, quantity_per_carton: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono font-medium"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Comp. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_length === 0 ? '' : (editingProduct.carton_length ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_length: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Larg. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_width === 0 ? '' : (editingProduct.carton_width ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_width: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Alt. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_height === 0 ? '' : (editingProduct.carton_height ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_height: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-1">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Peso líquido (kg)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.carton_net_weight === 0 ? '' : (editingProduct.carton_net_weight ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_net_weight: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">Peso bruto (kg)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.carton_gross_weight === 0 ? '' : (editingProduct.carton_gross_weight ?? '')} 
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_gross_weight: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* 4. Custos e Preços */}
                                <div className="card-surface-elevated rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 p-4 space-y-3">
                                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                                        <DollarSign className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                        <span>Preços de referência</span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">FOB unitário (USD)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.unit_fob === 0 ? '' : (editingProduct.unit_fob ?? '')} 
                                                placeholder="0.00"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, unit_fob: Number(e.target.value) })}
                                                className="h-8 text-xs font-mono font-medium"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-medium text-indigo-600 dark:text-indigo-400">Preço venda sugerido (R$)</Label>
                                            <Input 
                                                type="number" step="any"
                                                value={editingProduct.sale_price === 0 ? '' : (editingProduct.sale_price ?? '')} 
                                                placeholder="0.00"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, sale_price: Number(e.target.value) })}
                                                className="h-8 text-xs border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 font-mono font-medium"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Drawer Footer Actions */}
                            <div className="shrink-0 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] px-6 py-4 flex items-center justify-end gap-2">
                                <Button 
                                    variant="outline" 
                                    size="sm"
                                    onClick={() => {
                                        setIsSheetOpen(false)
                                        setEditingProduct(null)
                                    }}
                                >
                                    Cancelar
                                </Button>
                                <Button 
                                    size="sm"
                                    onClick={handleSave} 
                                    disabled={isSaving}
                                >
                                    {isSaving ? (
                                        <>
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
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
