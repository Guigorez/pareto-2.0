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
    Globe, FileText, DollarSign, Layers, CheckCircle2 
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

    const filteredCatalog = catalog.filter(item => 
        (item.product_name || "").toLowerCase().includes(search.toLowerCase()) ||
        (item.ncm_code || "").toLowerCase().includes(search.toLowerCase()) ||
        (item.supplier || "").toLowerCase().includes(search.toLowerCase()) ||
        (item.description || "").toLowerCase().includes(search.toLowerCase())
    )

    // Aggregates
    const totalItems = catalog.length
    const uniqueSuppliers = new Set(catalog.map(item => item.supplier).filter(Boolean)).size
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
            variants: []
        })
        setIsSheetOpen(true)
    }

    const handleOpenEdit = (product: PurchaseItem) => {
        setEditingProduct({ ...product })
        setIsSheetOpen(true)
    }

    const handleSave = async () => {
        if (!editingProduct) return
        if (!editingProduct.product_name || editingProduct.product_name.trim() === "") {
            toast.error("Por favor, preencha o nome do produto.")
            return
        }
        if (!editingProduct.ncm_code) {
            toast.error("Por favor, preencha o NCM.")
            return
        }

        setIsSaving(true)
        try {
            // Only send editable fields — strip calculated/read-only fields
            const payload: any = {
                product_name: editingProduct.product_name,
                product_code: editingProduct.product_code,
                ncm_code: editingProduct.ncm_code,
                supplier: editingProduct.supplier,
                description: editingProduct.description,
                photo_url: editingProduct.photo_url,
                quantity: editingProduct.quantity,
                unit_fob: editingProduct.unit_fob,
                unit_exw: editingProduct.unit_exw,
                sale_price: editingProduct.sale_price,
                quantity_per_carton: editingProduct.quantity_per_carton,
                carton_length: editingProduct.carton_length,
                carton_width: editingProduct.carton_width,
                carton_height: editingProduct.carton_height,
                carton_net_weight: editingProduct.carton_net_weight,
                carton_gross_weight: editingProduct.carton_gross_weight,
                voltage_mode: editingProduct.voltage_mode,
                voltage: editingProduct.voltage,
                sku_127v: editingProduct.sku_127v,
                sku_220v: editingProduct.sku_220v,
                sku_bivolt: editingProduct.sku_bivolt,
            }

            if (editingProduct.id) {
                // Update
                await updateProductInCatalog(editingProduct.id, payload)
                toast.success(`Produto "${editingProduct.product_name}" atualizado com sucesso!`)
            } else {
                // Create
                await addProductToCatalog(payload)
                toast.success(`Produto "${editingProduct.product_name}" adicionado ao catálogo!`)
            }
            setIsSheetOpen(false)
            setEditingProduct(null)
            loadData()
        } catch (e: any) {
            console.error("Failed to save product", e?.response?.status, e?.response?.data, e)
            toast.error(e?.response?.data?.detail || "Erro ao salvar produto.")
        } finally {
            setIsSaving(false)
        }
    }

    const handleDelete = async (id: number) => {
        try {
            await deleteProductFromCatalog(id)
            toast.success("Produto excluído com sucesso.")
            setProductToDelete(null)
            loadData()
        } catch (e) {
            console.error("Failed to delete product", e)
            toast.error("Erro ao excluir produto.")
        }
    }

    if (isLoading) {
        return (
            <div className="flex h-96 items-center justify-center bg-white rounded-xl border border-slate-200">
                <div className="text-[11px] font-mono text-slate-400 animate-pulse uppercase tracking-widest flex flex-col items-center gap-3">
                    <div className="w-6 h-6 border-2 border-slate-300 border-t-slate-800 rounded-full animate-spin"></div>
                    Carregando catálogo de produtos...
                </div>
            </div>
        )
    }

    return (
        <div className="w-full bg-white pt-11">
            {/* Header / Sub-Toolbar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/30 gap-4">
                <div className="flex items-center gap-4">
                    <h2 className="text-[14px] font-bold tracking-tight text-slate-900 uppercase">
                        Catálogo de Produtos
                    </h2>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                        {filteredCatalog.length} PRODUTOS
                    </span>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar por nome, fornecedor, NCM..."
                            className="h-9 pl-9 pr-4 text-[12px] rounded-lg border border-slate-200 outline-none w-full sm:w-[280px] transition-all focus:border-slate-400 placeholder:text-slate-400"
                        />
                    </div>
                    <Button 
                        onClick={handleOpenCreate}
                        className="h-9 px-4 text-[11px] font-bold uppercase tracking-widest text-white bg-slate-950 hover:bg-slate-800 rounded-lg transition-all shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" />
                        Novo Produto
                    </Button>
                </div>
            </div>

            {/* Layout Grid */}
            <div className="grid grid-cols-12">
                {/* Stats Sidebar */}
                <div className="col-span-12 lg:col-span-3 bg-slate-50/20 border-r border-slate-100 p-6 space-y-6">
                    <div className="space-y-4">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Visão Geral</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-sm">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Cadastrados</span>
                                <p className="text-xl font-black text-slate-800 mt-1">{totalItems}</p>
                            </div>
                            <div className="bg-white p-3 rounded-xl border border-slate-200/60 shadow-sm">
                                <span className="text-[9px] font-bold text-slate-400 uppercase">Fabricantes</span>
                                <p className="text-xl font-black text-slate-800 mt-1">{uniqueSuppliers}</p>
                            </div>
                        </div>
                    </div>

                    <Separator className="bg-slate-200/60" />

                    <div className="space-y-3">
                        <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Médias Globais</h3>
                        <div className="space-y-2">
                            <div className="flex justify-between items-center py-1">
                                <span className="text-[11px] text-slate-500">Média FOB Unit.</span>
                                <span className="text-[12px] font-mono font-bold text-slate-800">
                                    USD {avgFob.toFixed(2)}
                                </span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                                <span className="text-[11px] text-slate-500">Média Preço Venda</span>
                                <span className="text-[12px] font-mono font-bold text-slate-800">
                                    R$ {avgSalePrice.toFixed(2)}
                                </span>
                            </div>
                        </div>
                    </div>

                    <Separator className="bg-slate-200/60" />

                    <div className="bg-amber-50/50 border border-amber-200/60 p-4 rounded-xl space-y-2">
                        <div className="flex items-center gap-2 text-amber-800">
                            <AlertTriangle className="w-4 h-4" />
                            <span className="text-xs font-bold">Catálogo de Produtos</span>
                        </div>
                        <p className="text-[10px] text-amber-700/80 leading-relaxed font-medium">
                            Os produtos listados aqui servem como templates pré-cadastrados. Ao adicionar um produto em uma operação de importação ou na simulação, você poderá puxar estes dados automaticamente.
                        </p>
                    </div>
                </div>

                {/* Products Table/Grid */}
                <div className="col-span-12 lg:col-span-9">
                    {filteredCatalog.length === 0 ? (
                        <div className="p-16 text-center">
                            <Package className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                            <h3 className="text-sm font-bold text-slate-800">Nenhum produto cadastrado</h3>
                            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                                Crie um novo produto para iniciar o seu catálogo de importação ou mude os filtros de busca.
                            </p>
                            <Button onClick={handleOpenCreate} variant="outline" size="sm" className="mt-4 text-xs font-bold">
                                Adicionar Primeiro Produto
                            </Button>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-100 bg-slate-50/50 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                        <th className="px-6 py-3">Produto</th>
                                        <th className="px-6 py-3">NCM</th>
                                        <th className="px-6 py-3">Fabricante</th>
                                        <th className="px-6 py-3 text-right">FOB Unit (USD)</th>
                                        <th className="px-6 py-3 text-right">Venda Unit (R$)</th>
                                        <th className="px-6 py-3 text-center">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredCatalog.map(product => (
                                        <tr key={product.id} className="hover:bg-slate-50/50 transition-colors group">
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                                                        {product.photo_url ? (
                                                            <img src={product.photo_url} alt={product.product_name} className="w-full h-full object-cover rounded" />
                                                        ) : (
                                                            <Package className="w-4 h-4 text-slate-400" />
                                                        )}
                                                    </div>
                                                    <div>
                                                        <div className="text-[13px] font-bold text-slate-900 line-clamp-1">{product.product_name}</div>
                                                        {product.description && (
                                                            <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{product.description}</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200/60">
                                                    {product.ncm_code}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-xs font-semibold text-slate-600">
                                                {product.supplier || product.exporter || "—"}
                                            </td>
                                            <td className="px-6 py-4 text-right font-mono font-bold text-slate-800">
                                                USD {product.unit_fob?.toFixed(2) || "0.00"}
                                            </td>
                                            <td className="px-6 py-4 text-right font-mono font-bold text-blue-600">
                                                R$ {product.sale_price?.toFixed(2) || "0.00"}
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    <Button 
                                                        size="sm" 
                                                        variant="ghost" 
                                                        onClick={() => handleOpenEdit(product)}
                                                        className="h-8 w-8 p-0 text-slate-500 hover:text-slate-900"
                                                    >
                                                        <Edit2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                    <Button 
                                                        size="sm" 
                                                        variant="ghost" 
                                                        onClick={() => setProductToDelete(product)}
                                                        className="h-8 w-8 p-0 text-rose-500 hover:text-rose-700 hover:bg-rose-50"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {/* Edit / Create Sheet */}
            <Sheet open={isSheetOpen} onOpenChange={(open) => !open && setIsSheetOpen(false)}>
                <SheetContent side="right" className="w-[90vw] sm:max-w-xl overflow-y-auto bg-white">
                    {editingProduct && (
                        <div className="flex flex-col h-full">
                            <SheetHeader className="mb-6 border-b pb-4">
                                <SheetTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                                    <Package className="w-5 h-5 text-slate-500" />
                                    {editingProduct.id ? "Editar Produto do Catálogo" : "Novo Produto no Catálogo"}
                                </SheetTitle>
                                <SheetDescription>
                                    Preencha os campos para salvar as especificações padrão do item.
                                </SheetDescription>
                            </SheetHeader>

                            <div className="flex-1 space-y-5 pb-8">
                                {/* Informações Básicas */}
                                <div className="space-y-4 bg-slate-50/50 p-4 rounded-xl border border-slate-200/60">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Informações Básicas</h3>
                                    
                                    <div className="grid grid-cols-3 gap-4">
                                        <div className="col-span-2 space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Nome do Produto *</Label>
                                            <Input 
                                                value={editingProduct.product_name || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_name: e.target.value })}
                                                placeholder="Ex: Liquidificador Turbo 1000W"
                                                className="bg-white"
                                            />
                                        </div>
                                        <div className="col-span-1 space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Cód. Produto</Label>
                                            <Input 
                                                value={editingProduct.product_code || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_code: e.target.value })}
                                                placeholder="Ex: 5012"
                                                className="bg-white"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Fabricante / Fornecedor</Label>
                                            <select
                                                value={editingProduct.supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, supplier: e.target.value })}
                                                className="flex h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors outline-none focus-visible:ring-1 focus-visible:ring-slate-950"
                                            >
                                                <option value="">Selecione a Fábrica...</option>
                                                {factories.map(f => (
                                                    <option key={f.id} value={f.name}>{f.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Fabricante do Molde (Opcional)</Label>
                                            <select
                                                value={editingProduct.mold_supplier || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, mold_supplier: e.target.value })}
                                                className="flex h-9 w-full rounded-md border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors outline-none focus-visible:ring-1 focus-visible:ring-slate-950"
                                            >
                                                <option value="">Selecione o Fornecedor de Molde...</option>
                                                {moldFactories.map(f => (
                                                    <option key={f.id} value={f.name}>{f.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">NCM *</Label>
                                            <Input 
                                                value={editingProduct.ncm_code || ""} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, ncm_code: e.target.value })}
                                                placeholder="Ex: 8516.79.90"
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold text-slate-700">Descrição</Label>
                                        <Input 
                                            value={editingProduct.description || ""} 
                                            onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                            placeholder="Detalhes adicionais, especificações técnicas..."
                                            className="bg-white"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label className="text-xs font-semibold text-slate-700">URL da Foto</Label>
                                        <Input 
                                            value={editingProduct.photo_url || ""} 
                                            onChange={(e) => setEditingProduct({ ...editingProduct, photo_url: e.target.value })}
                                            placeholder="https://..."
                                            className="bg-white"
                                        />
                                    </div>
                                </div>

                                {/* Custos e Preços */}
                                <div className="space-y-4 bg-slate-50/50 p-4 rounded-xl border border-slate-200/60">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Custos & Viabilidade</h3>
                                    
                                    <div className="grid grid-cols-3 gap-4">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">FOB Unit. (USD)</Label>
                                            <Input 
                                                type="number" step="0.01"
                                                value={editingProduct.unit_fob || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, unit_fob: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Preço Venda (R$)</Label>
                                            <Input 
                                                type="number" step="0.10"
                                                value={editingProduct.sale_price || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, sale_price: Number(e.target.value) })}
                                                className="bg-white font-mono border-blue-200 text-blue-600 focus-visible:ring-blue-500 font-bold"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Qtd por Caixa</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.quantity_per_carton || 1} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, quantity_per_carton: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Dimensões da Caixa (Carton) */}
                                <div className="space-y-4 bg-slate-50/50 p-4 rounded-xl border border-slate-200/60">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Embalagem (Master Carton)</h3>
                                    
                                    <div className="grid grid-cols-3 gap-3">
                                        <div className="space-y-1.5">
                                            <Label className="text-[10px] font-semibold text-slate-500">COMPRIMENTO (CM)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_length || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_length: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-[10px] font-semibold text-slate-500">LARGURA (CM)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_width || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_width: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-[10px] font-semibold text-slate-500">ALTURA (CM)</Label>
                                            <Input 
                                                type="number"
                                                value={editingProduct.carton_height || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_height: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Peso Líq. Caixa (KG)</Label>
                                            <Input 
                                                type="number" step="0.1"
                                                value={editingProduct.carton_net_weight || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_net_weight: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">Peso Bruto Caixa (KG)</Label>
                                            <Input 
                                                type="number" step="0.1"
                                                value={editingProduct.carton_gross_weight || 0} 
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_gross_weight: Number(e.target.value) })}
                                                className="bg-white font-mono"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Voltagens e SKUs */}
                                <div className="space-y-4 bg-slate-50/50 p-4 rounded-xl border border-slate-200/60">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Especificação de Voltagem e SKUs (Total: {systemSkus.length})</h3>
                                    
                                    <div className="grid grid-cols-3 gap-4">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">SKU 127V</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_127v || ""} 
                                                onChange={(val) => handleSkuChange('sku_127v', val)}
                                                options={systemSkus}
                                                placeholder="Ex: SKU-127"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">SKU 220V</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_220v || ""} 
                                                onChange={(val) => handleSkuChange('sku_220v', val)}
                                                options={systemSkus}
                                                placeholder="Ex: SKU-220"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs font-semibold text-slate-700">SKU Bivolt</Label>
                                            <AutocompleteInput 
                                                value={editingProduct.sku_bivolt || ""} 
                                                onChange={(val) => handleSkuChange('sku_bivolt', val)}
                                                options={systemSkus}
                                                placeholder="Ex: SKU-BIVOLT"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Drawer Footer Actions */}
                            <div className="border-t pt-4 mt-auto flex items-center justify-end gap-3 bg-white sticky bottom-0 z-10 py-4">
                                <Button 
                                    variant="outline" 
                                    onClick={() => {
                                        setIsSheetOpen(false)
                                        setEditingProduct(null)
                                    }}
                                    className="h-10 text-xs font-bold uppercase tracking-wider rounded-lg"
                                >
                                    Cancelar
                                </Button>
                                <Button 
                                    onClick={handleSave} 
                                    disabled={isSaving}
                                    className="h-10 bg-slate-950 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider rounded-lg px-6 flex items-center gap-2 shadow-sm"
                                >
                                    {isSaving ? (
                                        <>
                                            <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                            Salvando...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-4 h-4" />
                                            Salvar Produto
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>

            {/* Confirm Delete Dialog */}
            {productToDelete && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in-0">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-sm w-full shadow-2xl space-y-4 animate-in zoom-in-95">
                        <div className="flex items-center gap-3 text-rose-600">
                            <AlertTriangle className="w-6 h-6" />
                            <h3 className="font-black text-slate-900 text-base uppercase">Excluir Produto?</h3>
                        </div>
                        <p className="text-xs text-slate-500 leading-relaxed font-medium">
                            Você tem certeza que deseja remover <strong className="text-slate-800">"{productToDelete.product_name}"</strong> do catálogo?
                            Esta ação não pode ser desfeita e removerá o item das sugestões de pesquisa rápida.
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <Button 
                                variant="outline" 
                                size="sm"
                                onClick={() => setProductToDelete(null)}
                                className="text-xs font-bold"
                            >
                                Cancelar
                            </Button>
                            <Button 
                                variant="destructive" 
                                size="sm"
                                onClick={() => handleDelete(productToDelete.id)}
                                className="text-xs font-bold bg-rose-600 hover:bg-rose-700"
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
