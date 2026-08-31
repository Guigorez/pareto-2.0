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
import { 
    Package, Plus, Search, Trash2, Edit2, Save, AlertTriangle, 
    Globe, FileText, DollarSign, Layers, CheckCircle2, Factory, Wrench, X, Calculator
} from "lucide-react"
import { toast } from "sonner"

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
                className="bg-white"
            />
            {isOpen && filteredOptions.length > 0 && (
                <div className="absolute z-50 min-w-[120%] w-max max-w-[320px] mt-1 bg-white border border-slate-200 rounded-md shadow-lg max-h-60 overflow-auto py-1">
                    {filteredOptions.map((option, index) => (
                        <div 
                            key={`${option.sku}-${index}`} 
                            className="px-3 py-2 cursor-pointer hover:bg-slate-100 transition-colors flex flex-col gap-0.5 border-b border-slate-100 last:border-0"
                            onClick={() => {
                                onChange(option.sku)
                                setIsOpen(false)
                            }}
                        >
                            <span className="text-sm font-semibold text-slate-800">{option.sku}</span>
                            <span className="text-[11px] leading-tight text-slate-500 break-words whitespace-normal">{option.name}</span>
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

    useEffect(() => {
        loadData()
    }, [])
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
    const uniqueSuppliersList = Array.from(new Set(catalog.map(item => item.supplier).filter(Boolean)))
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

    const handleDelete = async (id?: number) => {
        if (!id) return
        try {
            await deleteProductFromCatalog(id)
            toast.success("Produto removido do catálogo.")
            setProductToDelete(null)
            loadData()
        } catch (e) {
            console.error("Failed to delete product", e)
            toast.error("Erro ao remover produto.")
        }
    }

    if (isLoading) {
        return (
            <div className="p-12 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="h-20 bg-muted/40 animate-pulse rounded-xl border border-border" />
                    ))}
                </div>
                <div className="h-56 md:h-96 bg-muted/30 animate-pulse rounded-xl border border-border" />
            </div>
        )
    }

    return (
        <div className="w-full space-y-5">
            {/* ── 1. Top KPI Summary Cards (Pareto 2.0) ── */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-blue-500" />
                        <span>Produtos Cadastrados</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 tabular-nums">
                        {totalItems}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">SKUs catalogados</div>
                </div>

                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Factory className="w-3.5 h-3.5 text-primary" />
                        <span>Fabricantes Vinculados</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 tabular-nums">
                        {uniqueSuppliers}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Parceiros mapeados</div>
                </div>

                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Média FOB Unitário</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 font-mono tabular-nums">
                        $ {avgFob.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Preço médio de fábrica</div>
                </div>

                <div className="bg-card border border-border/80 rounded-xl p-4 shadow-2xs">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-blue-600" />
                        <span>Média Preço de Venda</span>
                    </div>
                    <div className="text-xl font-bold font-display text-foreground mt-1 font-mono tabular-nums">
                        R$ {avgSalePrice.toFixed(2)}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5 font-medium">Ticket médio mercado</div>
                </div>
            </div>

            {/* ── 2. Toolbar & Controls ── */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-card border border-border rounded-xl p-3.5 shadow-2xs">
                <div className="flex items-center gap-2.5 flex-wrap flex-1">
                    {/* Search Input */}
                    <div className="relative min-w-[240px] max-w-sm">
                        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar produto, SKU, NCM, fabricante..."
                            className="h-8 pl-8 pr-7 text-xs bg-background border-border shadow-2xs"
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
                        <select
                            value={selectedSupplierFilter}
                            onChange={(e) => setSelectedSupplierFilter(e.target.value)}
                            className="h-8 px-2.5 text-xs rounded-lg border border-border bg-background text-foreground shadow-2xs outline-none cursor-pointer"
                        >
                            <option value="all">Todos os Fabricantes ({uniqueSuppliersList.length})</option>
                            {uniqueSuppliersList.map(s => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    )}

                    <span className="text-[11px] font-medium text-muted-foreground pl-1 tabular-nums">
                        {filteredCatalog.length} de {totalItems} produtos
                    </span>
                </div>

                {/* New Product Action Button */}
                <Button 
                    onClick={handleOpenCreate}
                    className="h-8 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs gap-1.5 cursor-pointer shrink-0"
                >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Novo Produto</span>
                </Button>
            </div>

            {/* ── 3. Full-Width Products Table ── */}
            <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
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
                            onClick={handleOpenCreate} 
                            className="mt-4 h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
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
                                                    <div className="w-9 h-9 rounded-lg bg-muted/40 border border-border/80 flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                                                        {product.photo_url ? (
                                                            <img src={product.photo_url} alt={product.product_name} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <Package className="w-4 h-4 text-muted-foreground/60" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-bold text-foreground font-display line-clamp-1" title={product.product_name}>
                                                            {product.product_name}
                                                        </div>
                                                        <div className="flex items-center gap-1.5 mt-0.5">
                                                            {product.product_code && (
                                                                <span className="text-[10px] font-mono text-muted-foreground bg-muted/50 px-1 rounded border border-border/60">
                                                                    Cód: {product.product_code}
                                                                </span>
                                                            )}
                                                            {product.product_sku && (
                                                                <span className="text-[10px] font-mono text-primary font-semibold">
                                                                    {product.product_sku}
                                                                </span>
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
                                                            <span className="text-[9px] font-mono font-semibold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-1.5 py-0.2 rounded border border-blue-200 dark:border-blue-800">
                                                                127V: {product.sku_127v}
                                                            </span>
                                                        )}
                                                        {product.sku_220v && (
                                                            <span className="text-[9px] font-mono font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 px-1.5 py-0.2 rounded border border-purple-200 dark:border-purple-800">
                                                                220V: {product.sku_220v}
                                                            </span>
                                                        )}
                                                        {product.sku_bivolt && (
                                                            <span className="text-[9px] font-mono font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.2 rounded border border-emerald-200 dark:border-emerald-800">
                                                                BIVOLT: {product.sku_bivolt}
                                                            </span>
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
                                                    <span className="text-[11px] font-mono bg-muted/50 text-foreground px-2 py-0.5 rounded border border-border/80 font-medium">
                                                        {product.ncm_code}
                                                    </span>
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
                                                        className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md cursor-pointer"
                                                        title="Editar produto"
                                                    >
                                                        <Edit2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                    <Button 
                                                        size="sm" 
                                                        variant="ghost" 
                                                        onClick={() => setProductToDelete(product)}
                                                        className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 rounded-md cursor-pointer"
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
            </div>

            {/* ── 4. Edit / Create Sheet (Drawer) ── */}
            <Sheet open={isSheetOpen} onOpenChange={(open) => !open && setIsSheetOpen(false)}>
                <SheetContent side="right" className="w-[90vw] sm:max-w-xl overflow-y-auto bg-card border-l border-border text-foreground p-6">
                    {editingProduct && (
                        <div className="flex flex-col h-full space-y-6">
                            <SheetHeader className="border-b border-border pb-4">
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

                            <div className="flex-1 space-y-4 pb-6">
                                {/* 1. Identificação */}
                                <div className="bg-muted/20 border border-border/70 rounded-xl p-4 space-y-3">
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
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-medium"
                                            />
                                        </div>
                                        <div className="col-span-1 space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Cód. Interno</Label>
                                            <Input 
                                                value={editingProduct.product_code || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_code: e.target.value })}
                                                placeholder="Ex: AF-12L"
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Fabricante / Fornecedor</Label>
                                            <select
                                                value={editingProduct.supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, supplier: e.target.value })}
                                                className="flex h-8 w-full rounded-lg border border-border bg-background px-2.5 py-1 text-xs shadow-2xs outline-none cursor-pointer font-medium"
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
                                                className="flex h-8 w-full rounded-lg border border-border bg-background px-2.5 py-1 text-xs shadow-2xs outline-none cursor-pointer font-medium"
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
                                            <Label className="text-xs font-semibold text-foreground">NCM *</Label>
                                            <Input 
                                                value={editingProduct.ncm_code || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, ncm_code: e.target.value })}
                                                placeholder="Ex: 85167920"
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-bold"
                                            />
                                        </div>
                                        <div className="col-span-2 space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">URL da Imagem / Foto</Label>
                                            <Input 
                                                value={editingProduct.photo_url || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, photo_url: e.target.value })}
                                                placeholder="https://..."
                                                className="h-8 text-xs bg-background border-border shadow-2xs"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <Label className="text-xs font-semibold text-foreground">Descrição Técnica</Label>
                                        <Input 
                                            value={editingProduct.description || ""} 
                                            onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                            placeholder="Ex: 1800W, visor digital touch, acabamento inox..."
                                            className="h-8 text-xs bg-background border-border shadow-2xs"
                                        />
                                    </div>
                                </div>

                                {/* 2. Voltagens & SKUs */}
                                <div className="bg-muted/20 border border-border/70 rounded-xl p-4 space-y-3">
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
                                <div className="bg-muted/20 border border-border/70 rounded-xl p-4 space-y-3">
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
                                                value={editingProduct.quantity_per_carton || 1} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, quantity_per_carton: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-bold"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Comp. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_length || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_length: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Larg. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_width || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_width: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-[10px] font-semibold text-muted-foreground uppercase">Alt. (cm)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_height || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_height: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-1">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Peso Líquido (kg)</Label>
                                            <Input 
                                                type="number" step="0.1"
                                                value={editingProduct.carton_net_weight || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_net_weight: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">Peso Bruto (kg)</Label>
                                            <Input 
                                                type="number" step="0.1"
                                                value={editingProduct.carton_gross_weight || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_gross_weight: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* 4. Custos e Preços */}
                                <div className="bg-muted/20 border border-border/70 rounded-xl p-4 space-y-3">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                        <DollarSign className="w-3 h-3 text-emerald-600" />
                                        <span>Preços de Referência</span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-foreground">FOB Unitário (USD)</Label>
                                            <Input 
                                                type="number" step="0.01"
                                                value={editingProduct.unit_fob || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, unit_fob: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-bold"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs font-semibold text-blue-600 dark:text-blue-400">Preço Venda Sugerido (R$)</Label>
                                            <Input 
                                                type="number" step="0.10"
                                                value={editingProduct.sale_price || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, sale_price: Number(e.target.value) })}
                                                className="h-8 text-xs bg-background border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 shadow-2xs font-mono font-bold"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Drawer Footer Actions */}
                            <div className="border-t border-border pt-4 mt-auto flex items-center justify-end gap-2.5 bg-card sticky bottom-0 z-10 py-3">
                                <Button 
                                    variant="outline" 
                                    onClick={() => {
                                        setIsSheetOpen(false)
                                        setEditingProduct(null)
                                    }}
                                    className="h-8 px-4 text-xs font-semibold cursor-pointer"
                                >
                                    Cancelar
                                </Button>
                                <Button 
                                    onClick={handleSave} 
                                    disabled={isSaving}
                                    className="h-8 px-5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs flex items-center gap-1.5 cursor-pointer"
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
            {productToDelete && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in-0">
                    <div className="bg-card border border-border rounded-xl p-6 max-w-sm w-full shadow-xl space-y-4 animate-in zoom-in-95">
                        <div className="flex items-center gap-2.5 text-destructive">
                            <AlertTriangle className="w-5 h-5" />
                            <h3 className="font-bold text-foreground text-sm font-display">Excluir Produto do Catálogo?</h3>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            Tem certeza que deseja remover <strong>"{productToDelete.product_name}"</strong>? O item deixará de aparecer nas sugestões rápidas de contêineres.
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-2">
                            <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => setProductToDelete(null)}
                                className="h-8 text-xs font-semibold cursor-pointer"
                            >
                                Cancelar
                            </Button>
                            <Button 
                                variant="destructive" 
                                size="sm"
                                onClick={() => handleDelete(productToDelete.id)}
                                className="h-8 text-xs font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                            >
                                Sim, Excluir
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}
