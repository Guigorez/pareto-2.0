"use client"

import {
    type CSSProperties,
    type ChangeEvent,
    type ClipboardEvent,
    type DragEvent,
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useMemo,
    useRef,
    useState,
} from "react"
import {
    ImportOperation,
    PurchaseItem,
    NcmTax,
    fetchProductCatalog,
    fetchNcms,
    addProductToCatalog,
    updateProductInCatalog,
    deleteProductFromCatalog,
    getOperations,
} from "@/api/purchase"
import { getFactories, SupplierFactory, getMoldFactories, MoldFactory } from "@/api/factory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Calculator,
    Check,
    ChevronDown,
    DollarSign,
    Edit2,
    Image as ImageIcon,
    Layers,
    Link as LinkIcon,
    Loader2,
    Package,
    Plus,
    Save,
    Search,
    Trash2,
    Upload,
    Wrench,
    X,
} from "lucide-react"
import { toast } from "sonner"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { useUserContext } from "@/context/UserContext"
import { cn, resolveImageUrl } from "@/lib/utils"
import api from "@/services/api"
import styles from "./CatalogExplorer.module.css"

export interface CatalogExplorerHandle {
    openCreate: () => void
}

const INACTIVE_OPERATION_STATUSES = new Set([
    "entregue",
    "delivered",
    "completed",
    "finalizado",
    "concluido",
    "cancelado",
    "cancelada",
    "cancelled",
    "canceled",
])

const CATALOG_GRID_STYLE: CSSProperties = {
    gridTemplateColumns:
        "minmax(220px, 2.3fr) minmax(140px, 1.3fr) minmax(92px, 0.8fr) minmax(120px, 1fr) minmax(140px, 1.25fr) minmax(88px, 0.75fr) minmax(104px, 0.85fr) 84px",
    minWidth: 1080,
}

const SKU_FIELDS: ReadonlyArray<{
    label: string
    field: "sku_127v" | "sku_220v" | "sku_bivolt"
    placeholder: string
}> = [
    { label: "SKU 127V", field: "sku_127v", placeholder: "Ex: AF12L-127" },
    { label: "SKU 220V", field: "sku_220v", placeholder: "Ex: AF12L-220" },
    { label: "SKU Bivolt", field: "sku_bivolt", placeholder: "Ex: AF12L-BIV" },
]

const countFormatter = new Intl.NumberFormat("pt-BR")

function foldStatus(value?: string | null): string {
    return (value ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
}

function collectOperationItems(op: ImportOperation): PurchaseItem[] {
    const seen = new Set<number>()
    const items: PurchaseItem[] = []
    const append = (list?: PurchaseItem[] | null) => {
        if (!Array.isArray(list)) return
        for (const item of list) {
            if (!item) continue
            if (typeof item.id === "number") {
                if (seen.has(item.id)) continue
                seen.add(item.id)
            }
            items.push(item)
        }
    }
    append(op.items)
    if (Array.isArray(op.containers)) {
        for (const container of op.containers) {
            append(container?.items)
        }
    }
    return items
}

function operationUnits(op: ImportOperation): number {
    return collectOperationItems(op).reduce((sum, item) => {
        const quantity = Number(item.quantity)
        return sum + (Number.isFinite(quantity) && quantity > 0 ? quantity : 0)
    }, 0)
}

/**
 * Resolve fotos do catálogo da mesma forma que ProductThumbnail, cobrindo também
 * caminhos relativos antigos (`uploads/...` ou `/api/v1/uploads/...`).
 */
function resolveCatalogPhotoUrl(raw?: string | null): string {
    if (!raw) return ""
    const value = raw.trim()
    if (!value) return ""
    if (/^(https?:|data:|blob:)/i.test(value)) return value
    if (value.startsWith("/api/v1/uploads/")) {
        return resolveImageUrl(value.replace(/^\/api\/v1/, ""))
    }
    if (value.startsWith("uploads/")) {
        return resolveImageUrl(`/${value}`)
    }
    return resolveImageUrl(value)
}

/** Fallback local em Base64 caso o upload direto para o servidor falhe. */
function fileToCompressedDataUrl(file: File, maxWidth = 1000): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
            const source = typeof reader.result === "string" ? reader.result : ""
            if (!source) {
                reject(new Error("Falha ao ler imagem"))
                return
            }
            const img = new window.Image()
            img.onload = () => {
                const canvas = document.createElement("canvas")
                let w = img.width
                let h = img.height
                if (w > maxWidth) {
                    h = Math.round((h * maxWidth) / w)
                    w = maxWidth
                }
                canvas.width = w
                canvas.height = h
                const ctx = canvas.getContext("2d")
                if (!ctx) {
                    resolve(source)
                    return
                }
                ctx.drawImage(img, 0, 0, w, h)
                resolve(canvas.toDataURL("image/jpeg", 0.85))
            }
            img.onerror = () => reject(new Error("Falha ao carregar imagem"))
            img.src = source
        }
        reader.onerror = () => reject(new Error("Falha ao ler arquivo"))
        reader.readAsDataURL(file)
    })
}

function AutocompleteInput({
    value,
    onChange,
    options,
    placeholder,
    ariaLabel,
}: {
    value: string
    onChange: (v: string) => void
    options: { sku: string; name: string }[]
    placeholder?: string
    ariaLabel?: string
}) {
    const [isOpen, setIsOpen] = useState(false)
    const [filteredOptions, setFilteredOptions] = useState<{ sku: string; name: string }[]>([])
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
        <div ref={containerRef} className={styles.autocomplete}>
            <input
                value={value}
                onChange={(e) => {
                    onChange(e.target.value)
                    setIsOpen(true)
                }}
                onFocus={() => setIsOpen(true)}
                placeholder={placeholder}
                aria-label={ariaLabel || placeholder || "SKU"}
                className={cn(styles.input, styles.inputMono)}
            />
            {isOpen && filteredOptions.length > 0 && (
                <div className={styles.autocompleteMenu} role="listbox">
                    {filteredOptions.map((option, index) => (
                        <button
                            type="button"
                            key={`${option.sku}-${index}`}
                            role="option"
                            aria-selected={value === option.sku}
                            className={styles.autocompleteOption}
                            onClick={() => {
                                onChange(option.sku)
                                setIsOpen(false)
                            }}
                        >
                            <span className={styles.autocompleteSku}>{option.sku}</span>
                            <span className={styles.autocompleteName}>{option.name}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

/**
 * Campo de foto do produto em acabamento Aurora. Mantém upload, substituição,
 * arrastar/soltar, colar (Ctrl+V), link URL, copiar e remover.
 */
function PhotoField({
    value,
    onChange,
}: {
    value: string
    onChange: (value: string) => void
}) {
    const [isUploading, setIsUploading] = useState(false)
    const [isDragOver, setIsDragOver] = useState(false)
    const [showUrlInput, setShowUrlInput] = useState(false)
    const [hasCopied, setHasCopied] = useState(false)
    const fileInputRef = useRef<HTMLInputElement>(null)

    const resolvedUrl = resolveCatalogPhotoUrl(value)

    const handleUploadFile = async (file: File) => {
        if (!file.type.startsWith("image/")) {
            toast.error("Por favor, selecione um arquivo de imagem (PNG, JPG, WEBP, etc.)")
            return
        }
        if (file.size > 10 * 1024 * 1024) {
            toast.error("A imagem excede o tamanho máximo de 10MB.")
            return
        }

        setIsUploading(true)
        try {
            const formData = new FormData()
            formData.append("file", file)

            const res = await api.post("/purchase/upload-photo", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            })

            if (res.data?.url) {
                onChange(res.data.url)
                toast.success("Foto enviada com sucesso!")
            } else {
                throw new Error("Resposta inválida")
            }
        } catch (err) {
            console.warn("Upload direto para o servidor falhou, usando conversão local Base64:", err)
            try {
                const base64 = await fileToCompressedDataUrl(file)
                onChange(base64)
                toast.success("Foto anexada com sucesso!")
            } catch {
                toast.error("Não foi possível carregar a imagem.")
            }
        } finally {
            setIsUploading(false)
        }
    }

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            void handleUploadFile(file)
        }
        if (fileInputRef.current) fileInputRef.current.value = ""
    }

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault()
        setIsDragOver(false)
        const file = e.dataTransfer.files?.[0]
        if (file) {
            void handleUploadFile(file)
        }
    }

    const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
        const items = e.clipboardData?.items
        if (!items) return
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith("image/")) {
                const file = items[i].getAsFile()
                if (file) {
                    e.preventDefault()
                    void handleUploadFile(file)
                    return
                }
            }
        }
    }

    const handleCopyLink = () => {
        if (!value) return
        void navigator.clipboard?.writeText(value)
        setHasCopied(true)
        toast.success("Link copiado para a área de transferência!")
        window.setTimeout(() => setHasCopied(false), 2000)
    }

    return (
        <div className={styles.photoField} onPaste={handlePaste}>
            <div className={styles.photoHeader}>
                <span className={styles.fieldLabel}>Foto do produto</span>
                <button
                    type="button"
                    className={styles.photoToggle}
                    onClick={() => setShowUrlInput((prev) => !prev)}
                >
                    <LinkIcon aria-hidden="true" />
                    <span>{showUrlInput ? "Ocultar campo de link" : "Colar link URL"}</span>
                </button>
            </div>

            <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/avif"
                className={styles.fileInput}
                onChange={handleFileChange}
            />

            <div
                tabIndex={0}
                onDragOver={(e) => {
                    e.preventDefault()
                    setIsDragOver(true)
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={(e) => {
                    if (!value && !isUploading && !(e.target as HTMLElement).closest("button")) {
                        fileInputRef.current?.click()
                    }
                }}
                onKeyDown={(e) => {
                    if (!value && !isUploading && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault()
                        fileInputRef.current?.click()
                    }
                }}
                className={cn(
                    styles.photoDropzone,
                    !value && styles.photoDropzoneEmpty,
                    isDragOver && styles.photoDropzoneDrag
                )}
            >
                {value ? (
                    <div className={styles.photoLoaded}>
                        {isUploading ? (
                            <div className={styles.photoPreviewFrame}>
                                <Loader2 className={styles.photoSpinner} aria-hidden="true" />
                            </div>
                        ) : (
                            <ProductThumbnail
                                key={resolvedUrl || value}
                                src={resolvedUrl}
                                alt="Preview do produto"
                                size="xl"
                                className={styles.photoPreviewThumb}
                            />
                        )}

                        <div className={styles.photoInfo}>
                            <div className={styles.photoInfoTop}>
                                <span className={styles.photoName}>
                                    {value.startsWith("data:")
                                        ? "Imagem incorporada (Base64)"
                                        : value.split("/").pop() || "Foto do produto"}
                                </span>
                                <span className={styles.photoStatus}>Carregada</span>
                            </div>
                            <span className={styles.photoUrl} title={value}>
                                {value.length > 50 ? `${value.slice(0, 50)}...` : value}
                            </span>
                            <div className={styles.photoActions}>
                                <button
                                    type="button"
                                    className={styles.photoAction}
                                    disabled={isUploading}
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    <Upload aria-hidden="true" />
                                    <span>Substituir</span>
                                </button>
                                <button
                                    type="button"
                                    className={cn(styles.photoAction, styles.photoActionGhost)}
                                    onClick={handleCopyLink}
                                >
                                    {hasCopied ? <Check aria-hidden="true" /> : <LinkIcon aria-hidden="true" />}
                                    <span>{hasCopied ? "Copiado!" : "Copiar"}</span>
                                </button>
                                <button
                                    type="button"
                                    className={cn(styles.photoAction, styles.photoActionDanger)}
                                    onClick={() => onChange("")}
                                >
                                    <X aria-hidden="true" />
                                    <span>Remover</span>
                                </button>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className={styles.photoEmpty}>
                        <div className={styles.photoEmptyLead}>
                            <span className={styles.photoEmptyIcon}>
                                {isUploading ? (
                                    <Loader2 className={styles.photoSpinner} aria-hidden="true" />
                                ) : (
                                    <ImageIcon aria-hidden="true" />
                                )}
                            </span>
                            <div>
                                <p className={styles.photoEmptyTitle}>
                                    {isUploading
                                        ? "Enviando imagem..."
                                        : "Arraste uma foto ou clique para escolher"}
                                </p>
                                <p className={styles.photoEmptyHint}>
                                    PNG, JPG, WEBP até 10MB • Aceita colar com <kbd>Ctrl+V</kbd>
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            className={cn(styles.btn, styles.btnSecondary, styles.btnCompact)}
                            disabled={isUploading}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {isUploading ? (
                                <Loader2 className={styles.photoSpinner} aria-hidden="true" />
                            ) : (
                                <Upload aria-hidden="true" />
                            )}
                            <span>{isUploading ? "Enviando..." : "Escolher do Computador"}</span>
                        </button>
                    </div>
                )}
            </div>

            {showUrlInput && (
                <div className={styles.photoUrlInput}>
                    <input
                        value={value}
                        onChange={(e) => onChange(e.target.value)}
                        placeholder="https://... ou faça upload do computador"
                        aria-label="URL da foto do produto"
                        className={cn(styles.input, styles.inputMono)}
                    />
                </div>
            )}
        </div>
    )
}

export const CatalogExplorer = forwardRef<CatalogExplorerHandle>(function CatalogExplorer(_props, ref) {
    const { data: globalCatalog } = useProductProfileCatalog("", false)
    const systemSkus = globalCatalog?.map(item => ({
        sku: item.product_sku,
        name: item.display_name || item.erp_name || "Produto sem nome",
    })).filter(x => x.sku) || []

    const [catalog, setCatalog] = useState<PurchaseItem[]>([])
    const [ncms, setNcms] = useState<NcmTax[]>([])
    const [factories, setFactories] = useState<SupplierFactory[]>([])
    const [moldFactories, setMoldFactories] = useState<MoldFactory[]>([])
    const [operations, setOperations] = useState<ImportOperation[] | null>(null)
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
        const operationsPromise = getOperations()
            .then((data) => data || [])
            .catch((error) => {
                console.error("Failed to load operations for catalog metrics", error)
                return null
            })
        try {
            const [catalogData, ncmsData, factoriesData, moldFactoriesData, operationsData] = await Promise.all([
                fetchProductCatalog(),
                fetchNcms(),
                getFactories(""),
                getMoldFactories(""),
                operationsPromise,
            ])
            setCatalog(catalogData || [])
            setNcms(ncmsData || [])
            setFactories(factoriesData || [])
            setMoldFactories(moldFactoriesData || [])
            setOperations(operationsData)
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
    const distinctSkuCount = new Set(
        catalog.map(item => (item.product_sku || "").trim()).filter(Boolean)
    ).size
    const totalManifestUnits = useMemo(
        () => (operations ? operations.reduce((sum, op) => sum + operationUnits(op), 0) : 0),
        [operations]
    )
    const receivableManifestUnits = useMemo(
        () => (operations
            ? operations.reduce((sum, op) => {
                if (INACTIVE_OPERATION_STATUSES.has(foldStatus(op.status))) return sum
                return sum + operationUnits(op)
            }, 0)
            : 0),
        [operations]
    )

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

    const handleOpenCreate = useCallback(() => {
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
            photo_url: "",
        })
        setIsSheetOpen(true)
    }, [])

    useImperativeHandle(ref, () => ({ openCreate: handleOpenCreate }), [handleOpenCreate])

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

    const editingCartonCbm = editingProduct && editingProduct.carton_length && editingProduct.carton_width && editingProduct.carton_height
        ? (editingProduct.carton_length * editingProduct.carton_width * editingProduct.carton_height) / 1_000_000
        : 0

    const closeSheet = () => {
        setIsSheetOpen(false)
        setEditingProduct(null)
    }

    return (
        <>
            <div className={styles.root}>
                <div className={styles.kpiStrip} aria-label="Resumo do catálogo">
                    <div className={styles.kpiItem}>
                        <span>Produtos</span>
                        <strong className="tabular-nums">
                            {isLoading ? "—" : countFormatter.format(distinctSkuCount)}
                        </strong>
                        <small>SKUs distintos</small>
                    </div>
                    <div className={styles.kpiItem}>
                        <span>Fábricas</span>
                        <strong className="tabular-nums">
                            {isLoading ? "—" : countFormatter.format(uniqueSuppliers)}
                        </strong>
                        <small>Fabricantes no catálogo</small>
                    </div>
                    <div className={styles.kpiItem}>
                        <span>Unidades</span>
                        <strong className="tabular-nums">
                            {operations ? countFormatter.format(totalManifestUnits) : "—"}
                        </strong>
                        <small>Todos os manifestos</small>
                    </div>
                    <div className={styles.kpiItem}>
                        <span>A receber</span>
                        <strong className="tabular-nums">
                            {countFormatter.format(receivableManifestUnits)}
                        </strong>
                        <small>Operações ativas</small>
                    </div>
                </div>

                <div className={styles.toolbarRow}>
                    <h2 className={styles.panelTitle}>
                        <span>Catálogo de importação</span>
                        <span
                            key={`${filteredCatalog.length}-${selectedSupplierFilter}`}
                            className={styles.countTag}
                        >
                            {filteredCatalog.length === totalItems
                                ? totalItems
                                : `${filteredCatalog.length} de ${totalItems}`}
                        </span>
                    </h2>

                    <div className={styles.toolbarControls}>
                        {uniqueSuppliersList.length > 0 && (
                            <Select value={selectedSupplierFilter} onValueChange={setSelectedSupplierFilter}>
                                <SelectTrigger size="sm" className={styles.selectTrigger}>
                                    <SelectValue placeholder="Fabricante" />
                                </SelectTrigger>
                                <SelectContent className={styles.selectContent}>
                                    <SelectItem value="all" className={styles.selectItem}>
                                        Todos os fabricantes ({uniqueSuppliersList.length})
                                    </SelectItem>
                                    {uniqueSuppliersList.map(s => (
                                        <SelectItem key={s} value={s} className={styles.selectItem}>
                                            {s}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}

                        <div className={styles.searchBox}>
                            <Search className="size-4" aria-hidden="true" />
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar produto ou SKU"
                                aria-label="Buscar produto ou SKU"
                                className={styles.searchInput}
                                style={search ? { paddingRight: 32 } : undefined}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className={styles.searchClear}
                                    aria-label="Limpar busca"
                                >
                                    <X className="size-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {isLoading ? (
                    <div className={styles.emptyBlock} role="status">
                        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
                        <p>Carregando catálogo...</p>
                    </div>
                ) : filteredCatalog.length === 0 ? (
                    <div className={styles.emptyBlock}>
                        <Package className="size-7" strokeWidth={1.75} aria-hidden="true" />
                        <b>Nenhum produto encontrado</b>
                        <p>
                            {search || selectedSupplierFilter !== "all"
                                ? "Tente ajustar os termos da busca ou os filtros aplicados."
                                : "Comece cadastrando os primeiros produtos do catálogo de importação."}
                        </p>
                        <button
                            type="button"
                            className={cn(styles.btn, styles.btnPrimary, styles.btnCompact)}
                            onClick={handleOpenCreate}
                        >
                            <Plus aria-hidden="true" />
                            <span>Adicionar Produto</span>
                        </button>
                    </div>
                ) : (
                    <div className={styles.tableScroll}>
                        <div
                            role="table"
                            aria-label="Produtos do catálogo"
                            className={styles.tableInner}
                        >
                            <div
                                className={styles.headRow}
                                style={CATALOG_GRID_STYLE}
                                role="row"
                            >
                                <span role="columnheader">Produto e identificação</span>
                                <span role="columnheader">Voltagem / SKUs</span>
                                <span role="columnheader">NCM</span>
                                <span role="columnheader">Embalagem e CBM</span>
                                <span role="columnheader">Fabricante</span>
                                <span className="text-right" role="columnheader">FOB unit.</span>
                                <span className="text-right" role="columnheader">Venda sugerida</span>
                                <span className="text-center" role="columnheader">Ações</span>
                            </div>

                            {filteredCatalog.map((product, index) => {
                                const cbm = getCartonCbm(product)
                                return (
                                    <div
                                        key={`${product.id}-${selectedSupplierFilter}`}
                                        className={styles.row}
                                        style={{
                                            ...CATALOG_GRID_STYLE,
                                            "--catalog-index": Math.min(index, 8),
                                        } as CSSProperties}
                                        role="row"
                                    >
                                        <span className={styles.productCell} role="cell">
                                            <ProductThumbnail
                                                src={resolveCatalogPhotoUrl(product.photo_url)}
                                                alt={product.product_name}
                                                size="lg"
                                                className={styles.thumb}
                                            />
                                            <span className={styles.productText}>
                                                <b className={styles.productName} title={product.product_name}>
                                                    {product.product_name}
                                                </b>
                                                <small
                                                    className={styles.productMeta}
                                                    title={`${product.product_code || ""} ${product.product_sku || ""}`.trim()}
                                                >
                                                    {product.product_code ? `Cód: ${product.product_code}` : ""}
                                                    {product.product_code && product.product_sku ? " · " : ""}
                                                    {product.product_sku || (!product.product_code ? "—" : "")}
                                                </small>
                                            </span>
                                        </span>

                                        <span className={styles.skuCell} role="cell">
                                            {product.sku_127v && (
                                                <span className={cn(styles.pill, styles.pillMuted)}>
                                                    127V: {product.sku_127v}
                                                </span>
                                            )}
                                            {product.sku_220v && (
                                                <span className={cn(styles.pill, styles.pillMuted)}>
                                                    220V: {product.sku_220v}
                                                </span>
                                            )}
                                            {product.sku_bivolt && (
                                                <span className={cn(styles.pill, styles.pillAccent)}>
                                                    Bivolt: {product.sku_bivolt}
                                                </span>
                                            )}
                                            {!product.sku_127v && !product.sku_220v && !product.sku_bivolt && (
                                                <span className={styles.mutedMono}>
                                                    {product.voltage || "Padrão"}
                                                </span>
                                            )}
                                        </span>

                                        <span role="cell">
                                            {product.ncm_code ? (
                                                <span className={styles.ncmPill}>{product.ncm_code}</span>
                                            ) : (
                                                <span className={styles.muted}>—</span>
                                            )}
                                        </span>

                                        <span className={styles.cbmCell} role="cell">
                                            <span className={styles.cbmMain}>
                                                <b>{cbm > 0 ? `${cbm.toFixed(3)} m³` : "—"}</b>
                                                <span className={styles.cbmSlash}>/ cx</span>
                                            </span>
                                            <small className={styles.cbmSub}>
                                                {product.quantity_per_carton || 1} un/cx
                                                {product.carton_gross_weight ? ` · ${product.carton_gross_weight} kg` : ""}
                                            </small>
                                        </span>

                                        <span className={styles.supplierCell} role="cell">
                                            <span className={styles.supplierName} title={product.supplier || ""}>
                                                {product.supplier || "—"}
                                            </span>
                                            {product.mold_supplier && (
                                                <span className={styles.moldRow}>
                                                    <Wrench aria-hidden="true" />
                                                    <span>Molde: {product.mold_supplier}</span>
                                                </span>
                                            )}
                                        </span>

                                        <span className={styles.priceCell} role="cell">
                                            <b className={styles.priceValue}>$ {(product.unit_fob || 0).toFixed(2)}</b>
                                            <small className={styles.priceSub}>USD</small>
                                        </span>

                                        <span className={styles.priceCell} role="cell">
                                            <b className={styles.saleValue}>
                                                R$ {(product.sale_price || 0).toFixed(2)}
                                            </b>
                                            <small className={styles.priceSub}>BRL</small>
                                        </span>

                                        <span className={styles.rowActions} role="cell">
                                            <button
                                                type="button"
                                                className={styles.iconBtn}
                                                onClick={() => handleOpenEdit(product)}
                                                title="Editar produto"
                                                aria-label={`Editar ${product.product_name}`}
                                            >
                                                <Edit2 aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                className={cn(styles.iconBtn, styles.iconBtnDanger)}
                                                onClick={() => setProductToDelete(product)}
                                                title="Excluir produto"
                                                aria-label={`Excluir ${product.product_name}`}
                                            >
                                                <Trash2 aria-hidden="true" />
                                            </button>
                                        </span>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}
            </div>

            <Dialog open={isSheetOpen} onOpenChange={(open) => { if (!open) setIsSheetOpen(false) }}>
                <DialogContent
                    className={styles.drawer}
                    overlayClassName={styles.overlay}
                    showCloseButton={false}
                >
                    {editingProduct && (
                        <div className={styles.drawerInner}>
                            <header className={styles.drawerHeader}>
                                <div className={styles.drawerHeading}>
                                    <span className={styles.drawerGlyph}>
                                        <Package aria-hidden="true" />
                                    </span>
                                    <div>
                                        <DialogTitle className={styles.drawerTitle}>
                                            {editingProduct.id ? "Editar Produto do Catálogo" : "Novo Produto no Catálogo"}
                                        </DialogTitle>
                                        <DialogDescription className={styles.drawerDesc}>
                                            Especificações técnicas, dimensões de caixa e premissas de custo.
                                        </DialogDescription>
                                    </div>
                                </div>
                                <DialogClose className={styles.drawerClose} aria-label="Fechar">
                                    <X aria-hidden="true" />
                                </DialogClose>
                            </header>

                            <div className={styles.drawerBody}>
                                {/* 1. Identificação */}
                                <section className={styles.sectionCard}>
                                    <div className={styles.sectionHead}>
                                        <span className={styles.sectionTitle}>
                                            <span className={styles.sectionIcon}>
                                                <Package aria-hidden="true" />
                                            </span>
                                            <span>Identificação básica</span>
                                        </span>
                                    </div>

                                    <div className={styles.gridThree}>
                                        <label className={cn(styles.field, styles.span2)}>
                                            <span className={styles.fieldLabel}>Nome do produto *</span>
                                            <input
                                                value={editingProduct.product_name || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_name: e.target.value })}
                                                placeholder="Ex: Air Fryer 12L Digital"
                                                className={cn(styles.input, styles.inputStrong)}
                                            />
                                        </label>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Cód. interno</span>
                                            <input
                                                value={editingProduct.product_code || ""}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, product_code: e.target.value })}
                                                placeholder="Ex: AF-12L"
                                                className={cn(styles.input, styles.inputMono)}
                                            />
                                        </label>
                                    </div>

                                    <div className={styles.gridTwo}>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Fabricante / Fornecedor</span>
                                            <span className={styles.selectWrap}>
                                                <select
                                                    value={editingProduct.supplier || ""}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, supplier: e.target.value })}
                                                    className={styles.select}
                                                >
                                                    <option value="">Selecione a fábrica...</option>
                                                    {factories.map(f => (
                                                        <option key={f.id} value={f.name}>{f.name}</option>
                                                    ))}
                                                </select>
                                                <ChevronDown className={styles.selectIcon} aria-hidden="true" />
                                            </span>
                                        </label>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Ferramentaria de molde</span>
                                            <span className={styles.selectWrap}>
                                                <select
                                                    value={editingProduct.mold_supplier || ""}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, mold_supplier: e.target.value })}
                                                    className={styles.select}
                                                >
                                                    <option value="">Selecione o molde...</option>
                                                    {moldFactories.map(f => (
                                                        <option key={f.id} value={f.name}>{f.name}</option>
                                                    ))}
                                                </select>
                                                <ChevronDown className={styles.selectIcon} aria-hidden="true" />
                                            </span>
                                        </label>
                                    </div>

                                    <div className={styles.ncmPhotoGrid}>
                                        <div className={styles.field}>
                                            <div className={styles.fieldTopLine}>
                                                <span className={styles.fieldLabel}>NCM *</span>
                                                {isCustomNcm ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCustomNcm(false)}
                                                        className={styles.textLink}
                                                    >
                                                        Selecionar
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCustomNcm(true)}
                                                        className={styles.textLink}
                                                        title="Digitar NCM manualmente"
                                                    >
                                                        Digitar
                                                    </button>
                                                )}
                                            </div>
                                            {isCustomNcm ? (
                                                <input
                                                    value={editingProduct.ncm_code || ""}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, ncm_code: e.target.value })}
                                                    placeholder="Ex: 85167920"
                                                    aria-label="Código NCM"
                                                    className={cn(styles.input, styles.inputMono, styles.inputStrong)}
                                                    autoFocus
                                                />
                                            ) : (
                                                <span className={styles.selectWrap}>
                                                    <select
                                                        value={editingProduct.ncm_code || ""}
                                                        aria-label="Código NCM"
                                                        onChange={(e) => {
                                                            if (e.target.value === "__custom__") {
                                                                setIsCustomNcm(true)
                                                            } else {
                                                                setEditingProduct({ ...editingProduct, ncm_code: e.target.value })
                                                            }
                                                        }}
                                                        className={cn(styles.select, styles.inputMono)}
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
                                                    <ChevronDown className={styles.selectIcon} aria-hidden="true" />
                                                </span>
                                            )}
                                            {(() => {
                                                const matchedNcm = ncms.find(n => n.ncm_code === editingProduct.ncm_code)
                                                if (!matchedNcm) return null
                                                return (
                                                    <span className={styles.fieldHint} title={matchedNcm.description || ""}>
                                                        {matchedNcm.description ? `${matchedNcm.description} · ` : ""}II: {(matchedNcm.ii_rate * 100).toFixed(0)}%
                                                    </span>
                                                )
                                            })()}
                                        </div>

                                        <div className={styles.field}>
                                            <PhotoField
                                                value={editingProduct.photo_url || ""}
                                                onChange={(val) => setEditingProduct({ ...editingProduct, photo_url: val })}
                                            />
                                        </div>
                                    </div>

                                    <label className={styles.field}>
                                        <span className={styles.fieldLabel}>Descrição técnica</span>
                                        <input
                                            value={editingProduct.description || ""}
                                            onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                            placeholder="Ex: 1800W, visor digital touch, acabamento inox..."
                                            className={styles.input}
                                        />
                                    </label>
                                </section>

                                {/* 2. Voltagens & SKUs */}
                                <section className={styles.sectionCard}>
                                    <div className={styles.sectionHead}>
                                        <span className={styles.sectionTitle}>
                                            <span className={styles.sectionIcon}>
                                                <Layers aria-hidden="true" />
                                            </span>
                                            <span>SKUs por voltagem</span>
                                        </span>
                                        <span className={styles.sectionMeta}>
                                            {systemSkus.length} SKUs no sistema
                                        </span>
                                    </div>

                                    <div className={styles.gridThree}>
                                        {SKU_FIELDS.map((item) => (
                                            <div key={item.field} className={styles.field}>
                                                <span className={styles.fieldLabel}>{item.label}</span>
                                                <AutocompleteInput
                                                    value={editingProduct[item.field] || ""}
                                                    onChange={(val) => handleSkuChange(item.field, val)}
                                                    options={systemSkus}
                                                    placeholder={item.placeholder}
                                                    ariaLabel={item.label}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                {/* 3. Embalagem & Cubagem */}
                                <section className={styles.sectionCard}>
                                    <div className={styles.sectionHead}>
                                        <span className={styles.sectionTitle}>
                                            <span className={styles.sectionIcon}>
                                                <Calculator aria-hidden="true" />
                                            </span>
                                            <span>Dimensões de caixa (Master Carton)</span>
                                        </span>
                                        {editingCartonCbm > 0 ? (
                                            <span className={styles.cbmBadge}>
                                                CBM: {editingCartonCbm.toFixed(4)} m³
                                            </span>
                                        ) : null}
                                    </div>

                                    <div className={styles.gridBox}>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Qtd / caixa</span>
                                            <input
                                                type="number"
                                                value={editingProduct.quantity_per_carton === 0 ? "" : (editingProduct.quantity_per_carton ?? 1)}
                                                placeholder="1"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, quantity_per_carton: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono, styles.inputStrong)}
                                            />
                                        </label>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Comp. (cm)</span>
                                            <input
                                                type="number"
                                                value={editingProduct.carton_length === 0 ? "" : (editingProduct.carton_length ?? "")}
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_length: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono)}
                                            />
                                        </label>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Larg. (cm)</span>
                                            <input
                                                type="number"
                                                value={editingProduct.carton_width === 0 ? "" : (editingProduct.carton_width ?? "")}
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_width: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono)}
                                            />
                                        </label>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Alt. (cm)</span>
                                            <input
                                                type="number"
                                                value={editingProduct.carton_height === 0 ? "" : (editingProduct.carton_height ?? "")}
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_height: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono)}
                                            />
                                        </label>
                                    </div>

                                    <div className={styles.gridTwo}>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Peso líquido (kg)</span>
                                            <input
                                                type="number"
                                                step="any"
                                                value={editingProduct.carton_net_weight === 0 ? "" : (editingProduct.carton_net_weight ?? "")}
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_net_weight: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono)}
                                            />
                                        </label>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>Peso bruto (kg)</span>
                                            <input
                                                type="number"
                                                step="any"
                                                value={editingProduct.carton_gross_weight === 0 ? "" : (editingProduct.carton_gross_weight ?? "")}
                                                placeholder="0"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, carton_gross_weight: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono)}
                                            />
                                        </label>
                                    </div>
                                </section>

                                {/* 4. Custos e Preços */}
                                <section className={styles.sectionCard}>
                                    <div className={styles.sectionHead}>
                                        <span className={styles.sectionTitle}>
                                            <span className={styles.sectionIcon}>
                                                <DollarSign aria-hidden="true" />
                                            </span>
                                            <span>Preços de referência</span>
                                        </span>
                                    </div>

                                    <div className={styles.gridTwo}>
                                        <label className={styles.field}>
                                            <span className={styles.fieldLabel}>FOB unitário (USD)</span>
                                            <input
                                                type="number"
                                                step="any"
                                                value={editingProduct.unit_fob === 0 ? "" : (editingProduct.unit_fob ?? "")}
                                                placeholder="0.00"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, unit_fob: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono, styles.inputStrong)}
                                            />
                                        </label>
                                        <label className={styles.field}>
                                            <span className={cn(styles.fieldLabel, styles.fieldLabelAccent)}>
                                                Preço venda sugerido (R$)
                                            </span>
                                            <input
                                                type="number"
                                                step="any"
                                                value={editingProduct.sale_price === 0 ? "" : (editingProduct.sale_price ?? "")}
                                                placeholder="0.00"
                                                onFocus={(e) => e.target.select()}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, sale_price: Number(e.target.value) })}
                                                className={cn(styles.input, styles.inputMono, styles.inputStrong, styles.inputPriceAccent)}
                                            />
                                        </label>
                                    </div>
                                </section>
                            </div>

                            <footer className={styles.drawerFooter}>
                                <button
                                    type="button"
                                    className={cn(styles.btn, styles.btnSecondary)}
                                    onClick={closeSheet}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    className={cn(styles.btn, styles.btnPrimary)}
                                    onClick={handleSave}
                                    disabled={isSaving}
                                >
                                    {isSaving ? (
                                        <>
                                            <Loader2 className="animate-spin" aria-hidden="true" />
                                            <span>Salvando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Save aria-hidden="true" />
                                            <span>Salvar Produto</span>
                                        </>
                                    )}
                                </button>
                            </footer>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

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
        </>
    )
})
