'use client'

import React, { useState, useEffect, useRef } from "react"
import { usePurchaseSimulation } from "@/hooks/use-purchase-simulation"
import { SimulationRequest, PurchaseItem, NcmTax, fetchProductCatalog, fetchNcms, addProductToCatalog } from "@/api/purchase"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { 
    Calculator, 
    Package, 
    Plus, 
    Trash2, 
    DollarSign, 
    Save, 
    Settings2, 
    ChevronRight, 
    ChevronDown,
    Ship,
    Boxes,
    FileSpreadsheet,
    FileText,
    TrendingUp,
    Percent,
    Building2,
    SlidersHorizontal,
    Sparkles,
    Check,
    Search,
    ShieldCheck,
    Coins,
    Layers
} from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDebounce } from "@/hooks/use-debounce"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import api from "@/services/api"
import { usePurchaseConfigs } from "@/hooks/use-app-config"
import { PdfUploader } from "./components/PdfUploader"

interface ExtractedPurchaseData {
    exchange_rate?: number
    freight_value?: number
    insurance_value?: number
    thc_value?: number
    siscomex_value?: number
}

/* ═══════════════════════════════════════════════════════
   SEARCHABLE DROPDOWNS (CLEAN MODERN FLOATING MENUS)
   ═══════════════════════════════════════════════════════ */

interface ProductSearchDropdownProps {
    value: string
    onChange: (val: string) => void
    onSelectProduct: (product: PurchaseItem) => void
    catalog: PurchaseItem[]
    placeholder?: string
}

function ProductSearchDropdown({
    value,
    onChange,
    onSelectProduct,
    catalog,
    placeholder
}: ProductSearchDropdownProps) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState(value)
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        setSearch(value)
    }, [value])

    useEffect(() => {
        if (!open) return
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [open])

    const filtered = catalog.filter(p => 
        (p.product_name || '').toLowerCase().includes(search.toLowerCase()) ||
        (p.ncm_code || '').toLowerCase().includes(search.toLowerCase())
    )

    return (
        <div ref={ref} className="relative w-full">
            <Input
                value={search}
                onChange={e => {
                    setSearch(e.target.value)
                    onChange(e.target.value)
                    setOpen(true)
                }}
                onFocus={() => setOpen(true)}
                placeholder={placeholder}
                className="h-8 text-xs w-full bg-background border-border shadow-2xs font-medium focus-visible:ring-1 focus-visible:ring-primary"
            />
            {open && filtered.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[240px] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-xl animate-in fade-in-0 zoom-in-95">
                    {filtered.map(p => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                                onSelectProduct(p)
                                setOpen(false)
                            }}
                            className="flex flex-col w-full items-start gap-1 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted/70 cursor-pointer border-b border-border/40 last:border-b-0"
                        >
                            <span className="font-semibold text-foreground line-clamp-1 text-xs leading-tight">{p.product_name}</span>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                <span className="font-mono bg-muted px-1.5 py-0.2 rounded border border-border text-[9px]">NCM: {p.ncm_code || '---'}</span>
                                {p.unit_fob > 0 && (
                                    <>
                                        <span>•</span>
                                        <span className="font-mono font-medium text-foreground">FOB: ${p.unit_fob.toFixed(2)}</span>
                                    </>
                                )}
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

interface NcmSearchDropdownProps {
    value: string
    onChange: (val: string) => void
    onSelectNcm: (ncm: NcmTax) => void
    ncms: NcmTax[]
    placeholder?: string
}

function NcmSearchDropdown({
    value,
    onChange,
    onSelectNcm,
    ncms,
    placeholder
}: NcmSearchDropdownProps) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState(value)
    const ref = useRef<HTMLDivElement>(null)

    useEffect(() => {
        setSearch(value)
    }, [value])

    useEffect(() => {
        if (!open) return
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
    }, [open])

    const filtered = ncms.filter(n => 
        (n.ncm_code || '').toLowerCase().includes(search.toLowerCase()) ||
        (n.description || '').toLowerCase().includes(search.toLowerCase())
    )

    return (
        <div ref={ref} className="relative w-full">
            <Input
                value={search}
                onChange={e => {
                    setSearch(e.target.value)
                    onChange(e.target.value)
                    setOpen(true)
                }}
                onFocus={() => setOpen(true)}
                placeholder={placeholder}
                className="h-8 text-xs font-mono font-medium w-full bg-background border-border shadow-2xs focus-visible:ring-1 focus-visible:ring-primary"
            />
            {open && filtered.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[240px] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-xl animate-in fade-in-0 zoom-in-95">
                    {filtered.map(n => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                                onSelectNcm(n)
                                setOpen(false)
                            }}
                            className="flex flex-col w-full items-start gap-1 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted/70 cursor-pointer border-b border-border/40 last:border-b-0"
                        >
                            <span className="font-bold text-foreground font-mono text-xs">{n.ncm_code}</span>
                            {n.description && (
                                <span className="text-[10px] text-muted-foreground line-clamp-1">{n.description}</span>
                            )}
                            <div className="flex gap-2 text-[9px] font-mono text-muted-foreground mt-0.5">
                                <span className="bg-muted px-1 rounded">II: {(n.ii_rate * 100).toFixed(1)}%</span>
                                <span className="bg-muted px-1 rounded">IPI: {(n.ipi_rate * 100).toFixed(1)}%</span>
                                <span className="bg-muted px-1 rounded">ICMS: {(n.icms_rate * 100).toFixed(1)}%</span>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

/* ═══════════════════════════════════════════════════════
   TECHNICAL PRODUCT BREAKDOWN SHEET
   ═══════════════════════════════════════════════════════ */

function ProductDetailsSheet({ item }: { item: PurchaseItem }) {
    const [searchTerm, setSearchTerm] = useState('')

    type SectionDivider = { _section: string };
    type FieldRow = { label: string; value: unknown };
    type DetailRow = SectionDivider | FieldRow;

    const rows: DetailRow[] = [
        { _section: 'Informações Básicas & Carga' },
        { label: 'Produto', value: item.product_name },
        { label: 'Foto / URL', value: item.photo_url || '-' },
        { label: 'Código NCM', value: item.ncm_code },
        { label: 'Fabricante / Fornecedor', value: item.supplier || item.exporter || '-' },
        { label: 'Descrição', value: item.description || '-' },
        { label: 'Quantidade Total', value: item.quantity },
        { label: 'FOB Unitário (USD)', value: item.unit_fob },
        { label: 'Unidades por Caixa (CTN)', value: item.quantity_per_carton },
        { label: 'Total de Caixas (CTN)', value: item.carton_quantity },
        { label: 'Total FOB (USD)', value: item.total_fob },
        { label: '30% Sinal FOB (USD)', value: item.fob_30_percent },
        { label: '70% Saldo FOB (USD)', value: item.fob_70_percent },
        { label: 'CTN Comprimento (cm)', value: item.carton_length },
        { label: 'CTN Largura (cm)', value: item.carton_width },
        { label: 'CTN Altura (cm)', value: item.carton_height },
        { label: 'Volume Unit. CTN (m³)', value: item.carton_cbm },
        { label: 'Volume Total (m³)', value: item.total_cbm },
        { label: 'Ocupação CBM (%)', value: item.cbm_percent },
        { label: 'CTN Peso Líquido (kg)', value: item.carton_net_weight },
        { label: 'CTN Peso Bruto (kg)', value: item.carton_gross_weight },
        { label: 'Peso Líquido Total (kg)', value: item.total_net_weight },
        { label: 'Peso Bruto Total (kg)', value: item.total_gross_weight },

        { _section: 'Declaração de Importação (DI)' },
        { label: 'Frete Internacional Rateado', value: item.freight_cost },
        { label: 'Frete na DI (BRL)', value: item.freight_di },
        { label: 'THC / Acréscimo', value: item.thc_cost },
        { label: 'Seguro Internacional', value: item.insurance_cost },
        { label: 'Valor Aduaneiro (BRL)', value: item.customs_value },
        { label: 'Alíquota II', value: item.ii_tax_rate },
        { label: 'Valor II (BRL)', value: item.ii_value },
        { label: 'Alíquota IPI', value: item.ipi_tax_rate },
        { label: 'Valor IPI (BRL)', value: item.ipi_value },
        { label: 'Alíquota PIS', value: item.pis_tax_rate },
        { label: 'Valor PIS (BRL)', value: item.pis_value },
        { label: 'Alíquota COFINS', value: item.cofins_tax_rate },
        { label: 'Valor COFINS (BRL)', value: item.cofins_value },
        { label: 'Taxa Siscomex Rateada', value: item.siscomex_value },
        { label: 'Total Impostos DI', value: item.di_taxes_value },

        { _section: 'Nacionalização & Despesas' },
        { label: 'Despesas Portuárias', value: item.handling_cost },
        { label: 'Valor da Nota de Entrada', value: item.enter_invoice },
        { label: 'ICMS Importação', value: item.icms_value },
        { label: 'Custo Total Importação (BRL)', value: item.total_import_cost },
        { label: 'Custos Extras Rateados', value: item.total_extra_cost },
        { label: 'Custo Total Final da Carga', value: item.final_total_cost },

        { _section: 'Comercial & Margem' },
        { label: 'Preço de Venda Sugerido', value: item.sale_price },
        { label: 'Custo Unitário Final (R$)', value: item.unit_final_cost },
        { label: 'Markup Multiplicador', value: item.markup },
        { label: 'Margem de Contribuição (R$)', value: item.margin_contribution },
        { label: 'Margem % Contribuição', value: item.margin_contribution_percent },
        { label: 'Margem Líquida sem Difal (R$)', value: item.margin_no_difal },
        { label: 'Margem % sem Difal', value: item.margin_no_difal_percent },
    ];

    const filteredRows = rows.filter(r => {
        if ('_section' in r) return true;
        if (!searchTerm) return true;
        return r.label.toLowerCase().includes(searchTerm.toLowerCase());
    });

    return (
        <Sheet>
            <SheetTrigger asChild>
                <Button 
                    variant="outline" 
                    size="sm" 
                    className="min-h-11 sm:min-h-0 sm:h-6 px-2 text-[10px] font-semibold text-primary hover:text-primary bg-primary/5 hover:bg-primary/10 border-primary/20 rounded-md cursor-pointer"
                >
                    <FileText className="w-3 h-3 mr-1" />
                    <span>Detalhamento</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[90vw] sm:max-w-lg bg-card text-foreground border-border overflow-y-auto p-0 flex flex-col">
                <div className="p-6 border-b border-border bg-muted/20">
                    <SheetTitle className="text-base font-bold tracking-tight text-foreground font-display flex items-center gap-2">
                        <Calculator className="w-4 h-4 text-primary" />
                        <span>Memória de Cálculo · {item.product_name || 'Produto'}</span>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-muted-foreground mt-1">
                        Detalhamento completo de tributos, rateios aduaneiros e formação de preço
                    </SheetDescription>

                    <div className="relative mt-3">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                        <Input
                            placeholder="Buscar parâmetro (ex: ICMS, FOB, Margem)..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="min-h-11 sm:min-h-0 sm:h-8 text-xs pl-8 bg-background border-border shadow-2xs"
                        />
                    </div>
                </div>
                
                <div className="flex-1 p-6 space-y-1 overflow-y-auto">
                    {filteredRows.map((row, idx) => {
                        if ('_section' in row) {
                            return (
                                <div key={`section-${idx}`} className="flex items-center gap-2 pt-4 pb-1">
                                    <span className="text-[10px] font-bold tracking-wider uppercase text-muted-foreground">
                                        {row._section}
                                    </span>
                                    <div className="flex-1 h-px bg-border" />
                                </div>
                            );
                        }
                        const field = row as FieldRow;
                        return (
                            <div key={idx} className="flex justify-between items-center py-1.5 border-b border-border/40 text-xs">
                                <span className="text-muted-foreground font-medium">{field.label}</span>
                                <span className="font-mono font-semibold text-foreground tabular-nums">
                                    {field.label.includes('USD') || field.label.includes('FOB')
                                        ? typeof field.value === 'number'
                                            ? `$${field.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                            : field.value as string
                                        : typeof field.value === 'number'
                                            ? field.label.includes('%')
                                                ? `${(field.value * (field.value < 1 ? 100 : 1)).toFixed(2)}%`
                                                : field.label.includes('R$') || field.label.includes('Custo') || field.label.includes('Preço') || field.label.includes('Valor')
                                                    ? `R$ ${field.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                                    : field.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                            : (field.value !== undefined && field.value !== null ? String(field.value) : '-')}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </SheetContent>
        </Sheet>
    )
}

/* ═══════════════════════════════════════════════════════
   CLEAN NUMBER INPUT WITH LIVE FORMATTING
   ═══════════════════════════════════════════════════════ */

interface QuickPurchaseInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
    value: number;
    onChange: (val: number) => void;
}

function QuickPurchaseInput({ value, onChange, placeholder = "0", className, ...props }: QuickPurchaseInputProps) {
    const [prevValue, setPrevValue] = useState(value);
    const [local, setLocal] = useState(value === 0 ? "" : value.toString());

    if (value !== prevValue) {
        setPrevValue(value);
        const parsed = parseFloat(local.replace(',', '.'));
        const currentVal = isNaN(parsed) ? 0 : parsed;
        if (currentVal !== value) {
            setLocal(value === 0 ? "" : value.toString());
        }
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setLocal(val);
        const parsed = parseFloat(val.replace(',', '.'));
        onChange(isNaN(parsed) ? 0 : parsed);
    };

    const handleBlur = () => {
        const parsed = parseFloat(local.replace(',', '.'));
        if (isNaN(parsed) || parsed === 0) {
            setLocal("");
            onChange(0);
        } else {
            setLocal(parsed.toString());
        }
    };

    return (
        <Input
            {...props}
            type="number"
            value={local}
            placeholder={placeholder}
            onChange={handleChange}
            onBlur={handleBlur}
            className={cn(
                "min-h-11 sm:min-h-0 sm:h-8 text-xs bg-background border-border shadow-2xs font-mono font-medium focus-visible:ring-1 focus-visible:ring-primary",
                className
            )}
        />
    );
}

/* ═══════════════════════════════════════════════════════
   MAIN SIMULATION PAGE COMPONENT
   ═══════════════════════════════════════════════════════ */

export default function QuickPurchasePage() {
    const purchaseConfigs = usePurchaseConfigs()
    
    const containerOptions = [
        { id: 'cbm_20dry', label: "20' DRY", defaultCbm: 25.0 },
        { id: 'cbm_40std', label: "40' STD", defaultCbm: 67.5 },
        { id: 'cbm_40hc', label: "40' HC", defaultCbm: 68.0 },
        { id: 'cbm_40nor', label: "40' NOR", defaultCbm: 67.5 },
        { id: 'cbm_20reefer', label: "20' Reefer", defaultCbm: 28.3 },
        { id: 'cbm_40reefer', label: "40' Reefer", defaultCbm: 59.3 },
    ] as const
    const [selectedContainerId, setSelectedContainerId] = useState('cbm_40hc')
    const selectedOption = containerOptions.find(o => o.id === selectedContainerId) || containerOptions[2]
    const containerCapacity = purchaseConfigs[selectedOption.id] || selectedOption.defaultCbm

    const [collapsedItems, setCollapsedItems] = useState<Record<number, boolean>>({})

    // Operation Premissas State
    const [premissas, setPremissas] = useState({
        exchange_rate: 5.50,
        freight_value: 3000,
        insurance_value: 0,
        thc_value: 0,
        siscomex_value: 0,
        extra_cost: 0,
        freight_agent_fee: 0,
        merchant_marine_tax: 0,
        storage_fee: 0,
        li_licensing_fee: 0,
        li_emission_fee: 0,
        pro_employment_fund: 0,
        customs_broker_fee: 0,
        national_transport_cost: 0,
        lisa_reception_fee: 0,
        icms_fixed_cost: 12,
        inspection_fee: 0,
        advisory_fee: 0,
    })
    const [isDirty, setIsDirty] = useState(false)
    
    // Items State
    const [items, setItems] = useState<Partial<PurchaseItem>[]>([
        {
            id: 1,
            product_name: "Novo Produto Teste",
            ncm_code: "8516.79.90",
            quantity: 13500,
            unit_fob: 10.00,
            carton_cbm: 0.05,
            carton_quantity: 10,
            carton_length: 50,
            carton_width: 40,
            carton_height: 25,
            carton_net_weight: 12.0,
            carton_gross_weight: 13.5,
            sale_price: 150.00,
            voltage_mode: "single",
            supplier: "",
            description: "",
            is_auto_quantity: true
        }
    ])

    const [mounted, setMounted] = useState(false)
    const [catalog, setCatalog] = useState<PurchaseItem[]>([])
    const [ncms, setNcms] = useState<NcmTax[]>([])
    const [isPremissasOpen, setIsPremissasOpen] = useState(false)

    // Load catalog and NCMS on mount
    useEffect(() => {
        const loadCatalogAndNcms = async () => {
            try {
                const catalogData = await fetchProductCatalog()
                setCatalog(catalogData || [])
            } catch (e) {
                console.error("Failed to load product catalog", e)
            }
            try {
                const ncmsData = await fetchNcms()
                setNcms(ncmsData || [])
            } catch (e) {
                console.error("Failed to load NCMS", e)
            }
        }
        loadCatalogAndNcms()
    }, [])

    // Load from DB or localStorage on mount
    useEffect(() => {
        const storedItems = localStorage.getItem("quick_purchase_items")

        const loadData = async () => {
            if (storedItems) {
                try {
                    setItems(JSON.parse(storedItems))
                } catch (e) {
                    console.error("Failed to parse stored quick purchase items", e)
                }
            }

            try {
                const response = await api.get('/config/quick_purchase_premissas')
                if (response.data && response.data.value) {
                    const parsed = JSON.parse(response.data.value)
                    setPremissas(prev => ({
                        ...prev,
                        ...parsed
                    }))
                } else {
                    const storedPremissas = localStorage.getItem("quick_purchase_premissas")
                    if (storedPremissas) {
                        setPremissas(prev => ({
                            ...prev,
                            ...JSON.parse(storedPremissas)
                        }))
                    }
                }
            } catch (e) {
                console.error("Failed to load premissas from DB config", e)
                const storedPremissas = localStorage.getItem("quick_purchase_premissas")
                if (storedPremissas) {
                    try {
                        setPremissas(prev => ({
                            ...prev,
                            ...JSON.parse(storedPremissas)
                        }))
                    } catch (err) {}
                }
            }
            setMounted(true)
        }

        loadData()
    }, [])

    // Save items to localStorage
    useEffect(() => {
        if (!mounted) return
        localStorage.setItem("quick_purchase_items", JSON.stringify(items))
    }, [items, mounted])

    // Recalculate item quantities automatically to fill container
    useEffect(() => {
        if (!mounted) return

        let manualCbm = 0
        const autoItems = items.filter(item => {
            const isAuto = item.is_auto_quantity !== false
            const l = Number(item.carton_length) || 0
            const w = Number(item.carton_width) || 0
            const h = Number(item.carton_height) || 0
            const cbm = (l * w * h) / 1000000 || item.carton_cbm || 0
            
            if (!isAuto) {
                const cartons = Math.ceil((Number(item.quantity) || 0) / (Number(item.carton_quantity) || 1))
                manualCbm += cartons * cbm
                return false
            }
            return cbm > 0
        })

        const remainingCapacity = Math.max(0, containerCapacity - manualCbm)
        const targetCbmPerAutoItem = autoItems.length > 0 ? remainingCapacity / autoItems.length : 0
        let hasChanges = false

        const newItems = items.map(item => {
            const newItem = { ...item };
            const l = Number(item.carton_length) || 0
            const w = Number(item.carton_width) || 0
            const h = Number(item.carton_height) || 0
            const cbm = (l * w * h) / 1000000 || item.carton_cbm || 0
            
            if (cbm !== item.carton_cbm) {
                newItem.carton_cbm = cbm;
                hasChanges = true;
            }

            const isAuto = item.is_auto_quantity !== false
            if (isAuto) {
                if (cbm > 0) {
                    const cartons = Math.floor(targetCbmPerAutoItem / cbm)
                    const qtyPerCtn = Number(item.carton_quantity) || 1
                    const newQty = cartons * qtyPerCtn
                    
                    if (item.quantity !== newQty) {
                        newItem.quantity = newQty;
                        hasChanges = true;
                    }
                } else {
                    if (item.quantity !== 0) {
                        newItem.quantity = 0;
                        hasChanges = true;
                    }
                }
            }
            return newItem;
        })

        if (hasChanges) {
            setItems(newItems)
        }
    }, [items, mounted, containerCapacity])

    // Debounced values for API simulation and DB persist
    const debouncedPremissas = useDebounce(premissas, 500)
    const debouncedItems = useDebounce(items, 800)

    useEffect(() => {
        if (!mounted || !isDirty) return
        localStorage.setItem("quick_purchase_premissas", JSON.stringify(debouncedPremissas))
        
        const saveToDb = async () => {
            try {
                await api.post('/config/', {
                    key: 'quick_purchase_premissas',
                    value: JSON.stringify(debouncedPremissas),
                    description: 'Premissas da Simulação Rápida de Compra'
                })
                setIsDirty(false)
            } catch (e) {
                console.error("Failed to save premissas to DB config", e)
            }
        }
        saveToDb()
    }, [debouncedPremissas, mounted, isDirty])

    const { mutate: simulate, data: simData, isPending } = usePurchaseSimulation()
    const numContainers = Math.ceil((simData?.total_cbm || 0) / containerCapacity) || 1
    const totalCapacity = containerCapacity * numContainers

    useEffect(() => {
        if (!mounted) return
        if (debouncedItems.length > 0) {
            const req: SimulationRequest = {
                operation_params: {
                    name: "Simulação Rápida",
                    ...debouncedPremissas
                },
                items: debouncedItems.map(item => ({
                    ...item,
                    quantity_per_carton: item.carton_quantity || 1,
                    variants: item.variants || []
                }))
            }
            simulate(req)
        }
    }, [debouncedPremissas, debouncedItems, simulate, mounted])

    const updatePremissa = (key: keyof typeof premissas, value: number) => {
        setPremissas(prev => ({
            ...prev,
            [key]: value
        }))
        setIsDirty(true)
    }

    const handleAddItem = () => {
        setItems([
            ...items, 
            {
                id: Date.now(),
                product_name: "Novo Produto",
                ncm_code: "",
                quantity: 0,
                unit_fob: 0,
                carton_cbm: 0,
                carton_quantity: 1,
                carton_length: 0,
                carton_width: 0,
                carton_height: 0,
                carton_net_weight: 0,
                carton_gross_weight: 0,
                sale_price: 0,
                voltage_mode: "single",
                supplier: "",
                description: "",
                is_auto_quantity: true
            }
        ])
    }

    const handleRemoveItem = (id: number) => {
        setItems(items.filter(i => i.id !== id))
    }

    const handleUpdateItem = <K extends keyof PurchaseItem>(
        id: number,
        field: K,
        value: PurchaseItem[K]
    ) => {
        setItems(items.map(i => i.id === id ? { ...i, [field]: value } : i))
    }

    const handleSelectProduct = (id: number, product: PurchaseItem) => {
        setItems(items.map(i => {
            if (i.id === id) {
                return {
                    ...i,
                    product_name: product.product_name,
                    ncm_code: product.ncm_code,
                    supplier: product.supplier || product.exporter || '',
                    description: product.description || '',
                    quantity: i.quantity || 100,
                    unit_fob: product.unit_fob || 0,
                    carton_cbm: product.carton_cbm || 0,
                    carton_quantity: product.quantity_per_carton || product.carton_quantity || 1,
                    carton_length: product.carton_length || 0,
                    carton_width: product.carton_width || 0,
                    carton_height: product.carton_height || 0,
                    carton_net_weight: product.carton_net_weight || 0,
                    carton_gross_weight: product.carton_gross_weight || 0,
                    sale_price: product.sale_price || 0,
                    voltage_mode: product.voltage_mode || "single",
                    is_auto_quantity: i.is_auto_quantity !== undefined ? i.is_auto_quantity : true
                }
            }
            return i
        }))
    }

    const handleSelectNcm = (id: number, ncm: NcmTax) => {
        setItems(items.map(i => {
            if (i.id === id) {
                return {
                    ...i,
                    ncm_code: ncm.ncm_code
                }
            }
            return i
        }))
    }

    const handleSaveToCatalog = async (item: Partial<PurchaseItem>) => {
        if (!item.product_name || item.product_name === "Novo Produto" || item.product_name.trim() === "") {
            toast.error("Por favor, digite um nome de produto válido antes de salvar.")
            return
        }
        if (!item.ncm_code) {
            toast.error("Por favor, selecione ou digite um NCM válido antes de salvar.")
            return
        }

        try {
            const payload: Partial<PurchaseItem> = {
                product_name: item.product_name,
                ncm_code: item.ncm_code,
                supplier: item.supplier || '',
                description: item.description || '',
                quantity: item.quantity || 0,
                unit_fob: item.unit_fob || 0,
                quantity_per_carton: item.carton_quantity || 1,
                carton_length: item.carton_length || 0,
                carton_width: item.carton_width || 0,
                carton_height: item.carton_height || 0,
                carton_net_weight: item.carton_net_weight || 0,
                carton_gross_weight: item.carton_gross_weight || 0,
                sale_price: item.sale_price || 0,
                voltage_mode: item.voltage_mode || "single",
                voltage: item.voltage_mode === "single" ? item.voltage : undefined,
            }

            await addProductToCatalog(payload)
            
            const updatedCatalog = await fetchProductCatalog()
            setCatalog(updatedCatalog)

            toast.success(`Produto "${item.product_name}" salvo no catálogo!`)
        } catch (e) {
            console.error("Failed to save product to catalog", e)
            toast.error("Erro ao salvar produto no catálogo.")
        }
    }

    const [savingPremissas, setSavingPremissas] = useState(false)

    const handleSavePremissas = async () => {
        setSavingPremissas(true)
        try {
            await api.post('/config/', {
                key: 'quick_purchase_premissas',
                value: JSON.stringify(premissas),
                description: 'Premissas da Simulação Rápida de Compra'
            })
            localStorage.setItem("quick_purchase_premissas", JSON.stringify(premissas))
            setIsDirty(false)
            toast.success("Premissas salvas com sucesso no banco de dados!")
        } catch (e) {
            console.error("Failed to save premissas to DB config", e)
            toast.error("Falha ao salvar premissas no banco de dados.")
        } finally {
            setSavingPremissas(false)
        }
    }

    const handlePdfExtracted = (extractedData: ExtractedPurchaseData) => {
        if (extractedData) {
            setPremissas(prev => ({
                ...prev,
                ...(extractedData.exchange_rate && { exchange_rate: extractedData.exchange_rate }),
                ...(extractedData.freight_value && { freight_value: extractedData.freight_value }),
                ...(extractedData.insurance_value && { insurance_value: extractedData.insurance_value }),
                ...(extractedData.thc_value && { thc_value: extractedData.thc_value }),
                ...(extractedData.siscomex_value && { siscomex_value: extractedData.siscomex_value }),
            }))
            setIsDirty(true)
            toast.success("Valores da DI aplicados à simulação!")
        }
    }

    const occupancyPct = ((simData?.total_cbm || 0) / totalCapacity) * 100

    return (
        <div className="min-h-dvh bg-white text-foreground p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
            
            {/* ── 1. Top Header Executivo ── */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                                Simulador Rápido de Importação
                            </h1>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5 shadow-2xs">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                SIMULAÇÃO AO VIVO
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                            Cálculo dinâmico de formação de preço, preenchimento de contêiner e margens líquidas de importação.
                        </p>
                    </div>

                    {/* Top Controls Bar */}
                    <div className="flex items-stretch sm:items-center gap-2.5 flex-wrap shrink-0 w-full md:w-auto">
                        {/* Container Type Select */}
                        <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-lg border border-border">
                            <span className="text-[11px] font-medium text-muted-foreground px-1.5 hidden sm:inline">Container:</span>
                            <Select value={selectedContainerId} onValueChange={setSelectedContainerId}>
                            <SelectTrigger className="min-h-11 md:min-h-0 md:h-7 text-xs bg-card border-border shadow-2xs font-semibold focus:ring-0 min-w-[130px]">
                                    <SelectValue placeholder="Selecione..." />
                                </SelectTrigger>
                                <SelectContent align="end">
                                    {containerOptions.map(opt => (
                                        <SelectItem key={opt.id} value={opt.id} className="text-xs">
                                            {opt.label} ({purchaseConfigs[opt.id] || opt.defaultCbm} m³)
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* PDF / DI Importer */}
                        <PdfUploader onExtractionSuccess={handlePdfExtracted} />

                        {/* Premissas Drawer Trigger */}
                        <Sheet open={isPremissasOpen} onOpenChange={setIsPremissasOpen}>
                            <SheetTrigger asChild>
                                <Button 
                                    variant="outline" 
                                    size="sm" 
                                    className="min-h-11 md:min-h-0 md:h-8 px-3 text-xs font-medium bg-card border-border hover:bg-muted text-foreground gap-1.5 shadow-2xs rounded-lg cursor-pointer"
                                >
                                    <Settings2 className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span>Premissas & Taxas</span>
                                    {isDirty && (
                                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" title="Alterações pendentes de salvar" />
                                    )}
                                </Button>
                            </SheetTrigger>
                            <SheetContent side="right" className="w-[90vw] sm:max-w-xl md:max-w-2xl bg-card text-foreground border-border overflow-y-auto p-0 flex flex-col">
                                        <div className="p-4 sm:p-6 border-b border-border bg-muted/20 flex items-center justify-between gap-3">
                                    <div>
                                        <SheetTitle className="text-base font-bold tracking-tight text-foreground font-display flex items-center gap-2">
                                            <Settings2 className="w-4 h-4 text-primary" />
                                            <span>Premissas Gerais da Simulação</span>
                                        </SheetTitle>
                                        <SheetDescription className="text-xs text-muted-foreground mt-0.5">
                                            Parâmetros de câmbio, frete e despesas que baseiam os cálculos em tempo real.
                                        </SheetDescription>
                                    </div>
                                    <span className={cn(
                                        "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider",
                                        isDirty 
                                            ? "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30" 
                                            : "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30"
                                    )}>
                                        {isDirty ? "Pendência" : "Sincronizado"}
                                    </span>
                                </div>

                                <div className="p-4 sm:p-6 space-y-6 flex-1 overflow-y-auto">
                                    {/* 1. Câmbio & Logística Internacional */}
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                            <Ship className="w-3.5 h-3.5" />
                                            <span>1. Câmbio & Frete Internacional</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Taxa de Câmbio USD (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="0.01"
                                                    value={premissas.exchange_rate} 
                                                    onChange={val => updatePremissa('exchange_rate', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Frete Marítimo Total (USD)</Label>
                                                <QuickPurchaseInput 
                                                    step="100"
                                                    value={premissas.freight_value} 
                                                    onChange={val => updatePremissa('freight_value', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Seguro Internacional (USD)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.insurance_value} 
                                                    onChange={val => updatePremissa('insurance_value', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Acréscimo / THC (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.thc_value} 
                                                    onChange={val => updatePremissa('thc_value', val)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. Nacionalização & Portuário */}
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                            <Building2 className="w-3.5 h-3.5" />
                                            <span>2. Desembaraço Aduaneiro & Portuário</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Agente de Carga (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.freight_agent_fee} 
                                                    onChange={val => updatePremissa('freight_agent_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Marinha Mercante (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.merchant_marine_tax} 
                                                    onChange={val => updatePremissa('merchant_marine_tax', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Armazenagem (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.storage_fee} 
                                                    onChange={val => updatePremissa('storage_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Taxa Siscomex (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.siscomex_value} 
                                                    onChange={val => updatePremissa('siscomex_value', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Despachante Aduaneiro (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.customs_broker_fee} 
                                                    onChange={val => updatePremissa('customs_broker_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Outras Despesas DI (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.li_licensing_fee} 
                                                    onChange={val => updatePremissa('li_licensing_fee', val)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 3. Custos Extras & Impostos */}
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                                            <Coins className="w-3.5 h-3.5" />
                                            <span>3. Custos Operacionais & Fiscais</span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Recebimento CD (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.lisa_reception_fee} 
                                                    onChange={val => updatePremissa('lisa_reception_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">ICMS Fixo (%)</Label>
                                                <QuickPurchaseInput 
                                                    step="0.5"
                                                    value={premissas.icms_fixed_cost} 
                                                    onChange={val => updatePremissa('icms_fixed_cost', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Inspeção de Qualidade (USD)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.inspection_fee} 
                                                    onChange={val => updatePremissa('inspection_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-foreground">Assessoria Aduaneira (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.advisory_fee} 
                                                    onChange={val => updatePremissa('advisory_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1 sm:col-span-2">
                                                <Label className="text-[11px] font-medium text-foreground">Transporte Rodoviário Nacional (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="100"
                                                    value={premissas.national_transport_cost} 
                                                    onChange={val => updatePremissa('national_transport_cost', val)}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Drawer Footer with Save Action */}
                                <div className="p-4 sm:p-6 border-t border-border bg-muted/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                                    <div className="text-xs text-muted-foreground">
                                        {isDirty ? 'Há alterações pendentes no formulário.' : 'Premissas salvas no banco.'}
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={savingPremissas}
                                        onClick={handleSavePremissas}
                                        className="min-h-11 sm:min-h-0 sm:h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                                    >
                                        <Save className="w-3.5 h-3.5" />
                                        <span>{savingPremissas ? 'Salvando...' : 'Salvar no Banco'}</span>
                                    </Button>
                                </div>
                            </SheetContent>
                        </Sheet>

                        {/* Add Product Main Button */}
                        <Button
                            size="sm"
                            onClick={handleAddItem}
                            className="min-h-11 md:min-h-0 md:h-8 px-3.5 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar Produto</span>
                        </Button>
                    </div>
                </div>

                {/* ── 2. Strip Hero de Ocupação do Contêiner ── */}
                <div className="mt-5 pt-4 border-t border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex-1 min-w-0 max-w-xl">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-semibold text-foreground text-[11px] flex items-center gap-1.5">
                                <Boxes className="w-3.5 h-3.5 text-primary" />
                                <span>Ocupação do Container: {selectedOption.label} ({containerCapacity} m³)</span>
                            </span>
                            <span className={cn(
                                "font-mono font-bold text-xs",
                                occupancyPct > 100 ? "text-amber-600 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
                            )}>
                                {occupancyPct.toFixed(1)}% {occupancyPct > 100 && `(${numContainers}x cont)`}
                            </span>
                        </div>
                        <div className="h-3 w-full bg-muted/60 rounded-md overflow-hidden p-0.5 border border-border flex items-center relative">
                            <div 
                                className={cn(
                                    "h-full rounded transition-all relative overflow-hidden",
                                    occupancyPct > 100 ? "bg-amber-500" : "bg-emerald-500"
                                )}
                                style={{ width: `${Math.min(100, occupancyPct)}%` }}
                            >
                                <div className="absolute inset-0 opacity-20 bg-[linear-gradient(45deg,rgba(255,255,255,0.25)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.25)_50%,rgba(255,255,255,0.25)_75%,transparent_75%,transparent)] bg-[length:12px_12px]" />
                            </div>
                        </div>
                    </div>

                    {/* Quick Metric Badges */}
                    <div className="flex items-center gap-4 text-xs font-mono shrink-0">
                        <div className="text-right">
                            <div className="text-[10px] text-muted-foreground font-sans">Volume Total</div>
                            <div className="font-bold text-foreground">{(simData?.total_cbm || 0).toFixed(2)} m³</div>
                        </div>
                        <div className="text-border">•</div>
                        <div className="text-right">
                            <div className="text-[10px] text-muted-foreground font-sans">Total FOB</div>
                            <div className="font-bold text-foreground">${(simData?.total_fob || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        </div>
                        <div className="text-border">•</div>
                        <div className="text-right">
                            <div className="text-[10px] text-muted-foreground font-sans">Custo Total Importação</div>
                            <div className="font-bold text-emerald-700 dark:text-emerald-400">R$ {(simData?.final_total_cost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── 3. Main Grid (Produtos vs Resultados) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* ── LEFT COLUMN (5 cols) - Gestor de Produtos ── */}
                <div className="lg:col-span-5 space-y-4">
                    
                    <div className="bg-card border border-border rounded-xl p-4 shadow-2xs flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                                <Package className="w-3.5 h-3.5 text-primary" />
                                <span>Produtos da Simulação</span>
                            </h3>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-border">
                                {items.length}
                            </span>
                        </div>

                        <div className="flex items-center gap-2">
                            {items.length > 0 && (
                                <button 
                                    type="button"
                                    onClick={() => {
                                        const allCollapsed = items.every(i => collapsedItems[i.id!])
                                        const newState: Record<number, boolean> = {}
                                        items.forEach(i => { newState[i.id!] = !allCollapsed })
                                        setCollapsedItems(newState)
                                    }}
                                    className="text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                >
                                    {items.every(i => collapsedItems[i.id!]) ? "Expandir Todos" : "Recolher Todos"}
                                </button>
                            )}
                            <Button 
                                size="sm" 
                                variant="outline" 
                                onClick={handleAddItem} 
                                className="h-7 text-xs font-medium bg-card border-border hover:bg-muted text-foreground gap-1 px-2.5 rounded-lg cursor-pointer"
                            >
                                <Plus className="w-3 h-3" />
                                <span>Adicionar</span>
                            </Button>
                        </div>
                    </div>

                    {/* Products List Cards */}
                    <div className="space-y-3.5">
                        {items.map((item, index) => {
                            const isCollapsed = collapsedItems[item.id!];
                            const itemCbmTotal = ((item.quantity || 0) / (item.carton_quantity || 1)) * (item.carton_cbm || 0);

                            return (
                                <div key={item.id} className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden transition-all">
                                    
                                    {/* Card Header Accordion Bar */}
                                    <div 
                                        onClick={() => setCollapsedItems(prev => ({ ...prev, [item.id!]: !prev[item.id!] }))}
                                        className="p-3.5 bg-muted/20 border-b border-border/60 flex items-center justify-between cursor-pointer select-none hover:bg-muted/40 transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="text-muted-foreground">
                                                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                            </div>
                                            <span className="text-[11px] font-mono font-bold text-muted-foreground">#{index + 1}</span>
                                            <span className="font-bold text-xs text-foreground truncate max-w-[140px] sm:max-w-[200px]">
                                                {item.product_name || "Novo Produto"}
                                            </span>
                                            {item.supplier && (
                                                <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.2 rounded border border-border truncate max-w-[90px]">
                                                    {item.supplier}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-[10px] font-mono font-medium text-muted-foreground bg-card border border-border rounded px-2 py-0.5">
                                                {item.quantity?.toLocaleString('pt-BR') || 0} un · {itemCbmTotal.toFixed(2)} m³
                                            </span>
                                            <button 
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleRemoveItem(item.id!)
                                                }}
                                                className="min-h-11 min-w-11 md:min-h-0 md:min-w-0 p-1 rounded text-muted-foreground hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                                title="Remover produto"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                    
                                    {/* Card Expanded Form */}
                                    {!isCollapsed && (
                                        <div className="p-4 space-y-4 text-xs">
                                            
                                            {/* 1. Nome & Identificação */}
                                            <div className="space-y-2.5">
                                                <div>
                                                    <Label className="text-[11px] font-medium text-foreground mb-1 block">Nome do Produto</Label>
                                                    <ProductSearchDropdown 
                                                        value={item.product_name || ''} 
                                                        onChange={val => handleUpdateItem(item.id!, 'product_name', val)}
                                                        onSelectProduct={prod => handleSelectProduct(item.id!, prod)}
                                                        catalog={catalog}
                                                        placeholder="Buscar no catálogo ou digitar novo nome..."
                                                    />
                                                </div>

                                                <div className="grid grid-cols-2 gap-3">
                                                    <div>
                                                        <Label className="text-[11px] font-medium text-foreground mb-1 block">Fabricante / Fornecedor</Label>
                                                        <Input 
                                                            value={item.supplier || ''} 
                                                            onChange={e => handleUpdateItem(item.id!, 'supplier', e.target.value)}
                                                            placeholder="Ex: Midea, Runchen"
                                                            className="h-8 text-xs bg-background border-border shadow-2xs"
                                                        />
                                                    </div>
                                                    <div>
                                                        <Label className="text-[11px] font-medium text-foreground mb-1 block">Classificação Fiscal (NCM)</Label>
                                                        <NcmSearchDropdown 
                                                            value={item.ncm_code || ''} 
                                                            onChange={val => handleUpdateItem(item.id!, 'ncm_code', val)}
                                                            onSelectNcm={ncm => handleSelectNcm(item.id!, ncm)}
                                                            ncms={ncms}
                                                            placeholder="Ex: 8516.79.90"
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* 2. Valores Financeiros */}
                                            <div className="grid grid-cols-2 gap-3 bg-muted/15 p-3 rounded-lg border border-border">
                                                <div>
                                                    <Label className="text-[11px] font-medium text-foreground mb-1 block">FOB Unitário ($ USD)</Label>
                                                    <QuickPurchaseInput 
                                                        step="0.01"
                                                        value={item.unit_fob || 0} 
                                                        onChange={val => handleUpdateItem(item.id!, 'unit_fob', val)}
                                                    />
                                                </div>
                                                <div>
                                                    <Label className="text-[11px] font-bold text-primary mb-1 block">Preço de Venda Sugerido (R$)</Label>
                                                    <QuickPurchaseInput 
                                                        step="0.10"
                                                        value={item.sale_price || 0} 
                                                        onChange={val => handleUpdateItem(item.id!, 'sale_price', val)}
                                                        className="border-primary/30 text-primary font-bold bg-primary/5"
                                                    />
                                                </div>
                                            </div>

                                            {/* 3. Embalagem & Master Carton (CTN) */}
                                            <div className="space-y-2.5">
                                                <div className="flex items-center justify-between">
                                                    <Label className="text-[11px] font-medium text-foreground">Embalagem Master Carton (CTN)</Label>
                                                    {item.carton_cbm ? (
                                                        <span className="text-[10px] font-mono font-bold text-muted-foreground bg-muted px-1.5 py-0.2 rounded border border-border">
                                                            CBM Unit: {item.carton_cbm.toFixed(3)} m³
                                                        </span>
                                                    ) : null}
                                                </div>

                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                    <div>
                                                        <span className="text-[10px] text-muted-foreground block mb-0.5">Qtd/CTN</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_quantity || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_quantity', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-muted-foreground block mb-0.5">Compr. (cm)</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_length || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_length', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-muted-foreground block mb-0.5">Larg. (cm)</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_width || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_width', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-muted-foreground block mb-0.5">Alt. (cm)</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_height || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_height', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2">
                                                    <div>
                                                        <span className="text-[10px] text-muted-foreground block mb-0.5">Peso Líquido (kg)</span>
                                                        <QuickPurchaseInput 
                                                            step="0.1"
                                                            value={item.carton_net_weight || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_net_weight', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-muted-foreground block mb-0.5">Peso Bruto (kg)</span>
                                                        <QuickPurchaseInput 
                                                            step="0.1"
                                                            value={item.carton_gross_weight || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_gross_weight', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* 4. Modo de Quantidade (Cheio vs Manual) */}
                                            <div className="space-y-1.5 pt-2 border-t border-border">
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="font-medium text-foreground">Modo de Quantidade da Carga</span>
                                                    <span className="text-[10px] text-muted-foreground">
                                                        {item.is_auto_quantity !== false ? 'Preenchimento automático' : 'Quantidade fixa'}
                                                    </span>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUpdateItem(item.id!, 'is_auto_quantity', true)}
                                                        className={cn(
                                                            "h-7 text-xs font-semibold rounded-lg border transition-all cursor-pointer",
                                                            item.is_auto_quantity !== false
                                                                ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-950 shadow-2xs"
                                                                : "bg-card text-muted-foreground border-border hover:bg-muted"
                                                        )}
                                                    >
                                                        ⚡ Cheio Automático
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUpdateItem(item.id!, 'is_auto_quantity', false)}
                                                        className={cn(
                                                            "h-7 text-xs font-semibold rounded-lg border transition-all cursor-pointer",
                                                            item.is_auto_quantity === false
                                                                ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-950 shadow-2xs"
                                                                : "bg-card text-muted-foreground border-border hover:bg-muted"
                                                        )}
                                                    >
                                                        ✏️ Definir Manual
                                                    </button>
                                                </div>

                                                {item.is_auto_quantity === false && (
                                                    <div className="mt-2">
                                                        <Label className="text-[11px] font-medium text-foreground mb-1 block">Quantidade Fixa (Unidades)</Label>
                                                        <QuickPurchaseInput 
                                                            value={item.quantity || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'quantity', val)}
                                                            placeholder="Ex: 5000"
                                                        />
                                                    </div>
                                                )}
                                            </div>

                                            {/* 5. Mini-Dashboard de Ocupação do SKU */}
                                            <div className="flex items-center justify-between text-xs text-muted-foreground bg-muted/30 p-2.5 rounded-lg border border-border font-mono">
                                                <span>Total: <strong className="text-foreground">{item.quantity?.toLocaleString('pt-BR') || 0}</strong> un</span>
                                                <span>•</span>
                                                <span>{Math.ceil((item.quantity || 0) / (item.carton_quantity || 1))} ctn</span>
                                                <span>•</span>
                                                <span><strong>{itemCbmTotal.toFixed(2)} m³</strong></span>
                                            </div>

                                            {/* 6. Salvar no Catálogo */}
                                            <Button
                                                type="button"
                                                onClick={() => handleSaveToCatalog(item)}
                                                variant="outline"
                                                size="sm"
                                                        className="w-full text-xs font-medium bg-card border-border hover:bg-muted text-foreground min-h-11 sm:min-h-0 sm:h-8 gap-1.5 shadow-2xs rounded-lg cursor-pointer"
                                            >
                                                <Save className="w-3.5 h-3.5 text-muted-foreground" />
                                                <span>Salvar SKU no Catálogo</span>
                                            </Button>

                                        </div>
                                    )}

                                </div>
                            )
                        })}

                        {items.length === 0 && (
                            <div className="bg-card border-2 border-dashed border-border rounded-xl p-12 text-center text-muted-foreground space-y-3">
                                <Package className="w-8 h-8 mx-auto text-muted-foreground/40" />
                                <p className="text-xs font-medium">Nenhum produto cadastrado na simulação.</p>
                                <Button size="sm" onClick={handleAddItem} className="min-h-11 sm:min-h-0 sm:h-8 text-xs font-semibold bg-zinc-900 text-white rounded-lg cursor-pointer">
                                    <Plus className="w-3.5 h-3.5 mr-1" />
                                    Adicionar Primeiro Produto
                                </Button>
                            </div>
                        )}
                    </div>

                </div>

                {/* ── RIGHT COLUMN (7 cols) - Painel de Resultados & Viabilidade ── */}
                <div className="lg:col-span-7 space-y-4">
                    
                    {/* Top 4 KPI Metric Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {/* 1. FOB Total */}
                        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                FOB Total (USD)
                            </span>
                            <div className="text-lg font-bold font-display tabular-nums text-foreground">
                                ${(simData?.total_fob || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono mt-0.5 block">
                                Carga de fábrica
                            </span>
                        </div>

                        {/* 2. Frete & Seguro */}
                        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                Frete & Seguro (R$)
                            </span>
                            <div className="text-lg font-bold font-display tabular-nums text-foreground">
                                R$ {(simData?.total_freight || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono mt-0.5 block">
                                Câmbio R$ {premissas.exchange_rate.toFixed(2)}
                            </span>
                        </div>

                        {/* 3. Impostos & Taxas */}
                        <div className="bg-card border border-border rounded-xl p-4 shadow-2xs">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                                Impostos & DI (R$)
                            </span>
                            <div className="text-lg font-bold font-display tabular-nums text-foreground">
                                R$ {(simData?.total_taxes || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] text-muted-foreground font-mono mt-0.5 block">
                                II, IPI, PIS, COFINS, ICMS
                            </span>
                        </div>

                        {/* 4. Custo Total Final */}
                        <div className="bg-card border border-emerald-500/30 rounded-xl p-4 shadow-2xs bg-emerald-500/[0.03]">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block mb-1">
                                Custo Final (R$)
                            </span>
                            <div className="text-lg font-bold font-display tabular-nums text-emerald-900 dark:text-emerald-200">
                                R$ {(simData?.final_total_cost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            <span className="text-[10px] font-bold font-mono text-emerald-600 block mt-0.5">
                                Custo Total Carga
                            </span>
                        </div>
                    </div>

                    {/* Breakdown Header */}
                    <div className="bg-card border border-border rounded-xl p-4 shadow-2xs flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <TrendingUp className="w-4 h-4 text-primary" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground font-display">
                                Análise de Margens & Viabilidade por SKU
                            </h3>
                        </div>
                        {isPending && (
                            <span className="text-[11px] font-bold text-primary animate-pulse flex items-center gap-1.5 bg-primary/10 px-2.5 py-0.5 rounded-full">
                                <span className="w-2 h-2 rounded-full bg-primary animate-bounce" />
                                Recalculando...
                            </span>
                        )}
                    </div>

                    {/* Result Product Cards */}
                    <div className="space-y-3">
                        {simData?.items?.map((resItem) => {
                            const margin = resItem.margin_no_difal || 0
                            const marginPct = resItem.margin_no_difal_percent || 0
                            const isProfitable = margin > 0

                            return (
                                <div key={resItem.id} className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
                                    
                                    {/* SKU Result Header */}
                                    <div className="p-3.5 bg-muted/20 border-b border-border flex items-center justify-between">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h4 className="font-bold text-xs text-foreground truncate" title={resItem.product_name}>
                                                    {resItem.product_name || 'Produto Sem Nome'}
                                                </h4>
                                                <ProductDetailsSheet item={resItem} />
                                            </div>
                                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono mt-0.5">
                                                <span>NCM: {resItem.ncm_code || '---'}</span>
                                                <span>•</span>
                                                <span>{resItem.quantity?.toLocaleString('pt-BR')} un</span>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <span className="text-[10px] text-muted-foreground block">Custo Unitário Final</span>
                                            <span className="font-bold font-mono text-sm text-foreground tabular-nums">
                                                R$ {resItem.unit_final_cost?.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* SKU Metrics Row */}
                                    <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                        <div>
                                            <span className="text-[10px] font-medium text-muted-foreground uppercase block mb-0.5">Preço Venda</span>
                                            <span className="font-bold font-mono text-primary tabular-nums text-sm">
                                                R$ {resItem.sale_price?.toFixed(2)}
                                            </span>
                                        </div>

                                        <div>
                                            <span className="text-[10px] font-medium text-muted-foreground uppercase block mb-0.5">Margem Contrib. (R$)</span>
                                            <span className={cn(
                                                "font-bold font-mono tabular-nums text-sm",
                                                isProfitable ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600"
                                            )}>
                                                R$ {margin.toFixed(2)}
                                            </span>
                                        </div>

                                        <div>
                                            <span className="text-[10px] font-medium text-muted-foreground uppercase block mb-0.5">Margem % s/ Difal</span>
                                            <span className={cn(
                                                "font-bold font-mono text-xs px-2 py-0.5 rounded border inline-block",
                                                isProfitable 
                                                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300" 
                                                    : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400"
                                            )}>
                                                {(marginPct * 100).toFixed(1)}%
                                            </span>
                                        </div>

                                        <div>
                                            <span className="text-[10px] font-medium text-muted-foreground uppercase block mb-0.5">Impostos Alíquotas</span>
                                            <div className="text-[10px] font-mono text-muted-foreground flex items-center gap-1 flex-wrap mt-0.5">
                                                <span className="bg-muted px-1 rounded">II {(resItem.ii_tax_rate * 100).toFixed(0)}%</span>
                                                <span className="bg-muted px-1 rounded">IPI {(resItem.ipi_tax_rate * 100).toFixed(0)}%</span>
                                                <span className="bg-muted px-1 rounded">PIS/COF {((resItem.pis_tax_rate + resItem.cofins_tax_rate) * 100).toFixed(1)}%</span>
                                            </div>
                                        </div>
                                    </div>

                                </div>
                            )
                        })}
                    </div>

                </div>

            </div>

        </div>
    )
}
