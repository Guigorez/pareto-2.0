'use client'

import React, { useState, useEffect, useRef } from "react"
import { usePurchaseSimulation } from "@/hooks/use-purchase-simulation"
import { SimulationRequest, PurchaseItem, NcmTax, fetchProductCatalog, fetchNcms, addProductToCatalog } from "@/api/purchase"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { BareButton, Button } from "@/components/ui/button"
import { MarginBadge } from "@/components/ui/margin-badge"
import { 
    Calculator, 
    Package, 
    Plus, 
    Trash2, 
    Save, 
    Settings2, 
    ChevronRight, 
    ChevronDown,
    Ship,
    Boxes,
    FileText,
    TrendingUp,
    Building2,
    Search,
    Coins,
    Zap,
    Pencil,
    Loader2
} from "lucide-react"
import { Sheet, SheetContent, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { EmptyState } from "@/components/ui/empty-state"
import { useDebounce } from "@/hooks/use-debounce"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import api from "@/services/api"
import { usePurchaseConfigs } from "@/hooks/use-app-config"
import { PdfUploader } from "./components/PdfUploader"
import { PageShell } from "@/components/layout/page/PageShell"
import { PageHeader } from "@/components/layout/page/PageHeader"
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard"
import { StatusDot } from "@/components/ui/status-dot"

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
                className="h-8 text-xs w-full bg-background border-border font-medium focus-visible:ring-1 focus-visible:ring-primary"
            />
            {open && filtered.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[240px] overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-1 shadow-lg animate-in fade-in-0 zoom-in-95 divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                    {filtered.map(p => (
                        <BareButton
                            key={p.id}
                            type="button"
                            onClick={() => {
                                onSelectProduct(p)
                                setOpen(false)
                            }}
                            className="flex flex-col w-full items-start gap-1 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60 cursor-pointer"
                        >
                            <span className="font-medium text-zinc-950 dark:text-zinc-50 line-clamp-1 text-xs leading-tight">{p.product_name}</span>
                            <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                                <Badge variant="zinc" size="xs">NCM: {p.ncm_code || '---'}</Badge>
                                {p.unit_fob > 0 && (
                                    <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100 tabular-nums">FOB: ${p.unit_fob.toFixed(2)}</span>
                                )}
                            </div>
                        </BareButton>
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
                className="h-8 text-xs font-mono font-medium w-full bg-background border-border focus-visible:ring-1 focus-visible:ring-primary"
            />
            {open && filtered.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[240px] overflow-y-auto rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] p-1 shadow-lg animate-in fade-in-0 zoom-in-95 divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                    {filtered.map(n => (
                        <BareButton
                            key={n.id}
                            type="button"
                            onClick={() => {
                                onSelectNcm(n)
                                setOpen(false)
                            }}
                            className="flex flex-col w-full items-start gap-1 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/60 cursor-pointer"
                        >
                            <span className="font-semibold text-zinc-950 dark:text-zinc-50 font-mono text-xs">{n.ncm_code}</span>
                            {n.description && (
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">{n.description}</span>
                            )}
                            <div className="flex gap-1.5 text-[10px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                                <Badge variant="zinc" size="xs">II: {(n.ii_rate * 100).toFixed(1)}%</Badge>
                                <Badge variant="zinc" size="xs">IPI: {(n.ipi_rate * 100).toFixed(1)}%</Badge>
                                <Badge variant="zinc" size="xs">ICMS: {(n.icms_rate * 100).toFixed(1)}%</Badge>
                            </div>
                        </BareButton>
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
                    className="h-7 px-2.5 text-[11px] gap-1"
                >
                    <FileText className="w-3 h-3 text-zinc-500 dark:text-zinc-400" />
                    <span>Detalhamento</span>
                </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[90vw] sm:max-w-lg bg-white dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 border-zinc-200/80 dark:border-zinc-800/80 overflow-y-auto p-0 flex flex-col">
                <div className="p-6 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40">
                    <SheetTitle className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                        <Calculator className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                        <span>Memória de cálculo · {item.product_name || 'Produto'}</span>
                    </SheetTitle>
                    <SheetDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        Detalhamento completo de tributos, rateios aduaneiros e formação de preço
                    </SheetDescription>

                    <div className="relative mt-3">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-zinc-400" />
                        <Input
                            placeholder="Buscar parâmetro (ex: ICMS, FOB, Margem)..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="h-8 text-xs pl-8"
                        />
                    </div>
                </div>
                
                <div className="flex-1 p-6 space-y-1 overflow-y-auto">
                    {filteredRows.map((row, idx) => {
                        if ('_section' in row) {
                            return (
                                <div key={`section-${idx}`} className="flex items-center gap-2 pt-4 pb-1.5">
                                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                        {row._section}
                                    </span>
                                    <div className="flex-1 h-px bg-zinc-200/80 dark:bg-zinc-800/80" />
                                </div>
                            );
                        }
                        const field = row as FieldRow;
                        return (
                            <div key={idx} className="flex justify-between items-center py-1.5 border-b border-zinc-200/60 dark:border-zinc-800/60 text-xs">
                                <span className="text-zinc-500 dark:text-zinc-400 font-medium">{field.label}</span>
                                <span className="font-mono font-semibold text-zinc-950 dark:text-zinc-50 tabular-nums">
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
                "h-8 text-xs bg-background border-border font-mono font-medium focus-visible:ring-1 focus-visible:ring-primary",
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
                    } catch {}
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
        <PageShell className="space-y-6">
            
            <PageHeader
                title="Pesquisa Rápida"
                subtitle="Simule custos, ocupação e viabilidade por produto antes de iniciar a operação."
            />

            {/* ── 1. Controles e ocupação do contêiner ── */}
            <div className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                <div className="flex flex-wrap items-center justify-between gap-3">

                    {/* Top Controls Bar */}
                    <div data-slot="page-actions" className="flex w-full flex-wrap items-stretch gap-2.5 sm:items-center md:w-auto">
                        {/* Container Type Select */}
                        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-1 dark:border-zinc-800/80 dark:bg-zinc-900/50">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1.5 hidden sm:inline">Contêiner:</span>
                            <Select value={selectedContainerId} onValueChange={setSelectedContainerId}>
                                <SelectTrigger size="sm" className="h-8 min-h-8 text-xs font-medium min-w-[130px] border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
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
                                    className="h-8 gap-1.5"
                                >
                                    <Settings2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                    <span>Premissas e taxas</span>
                                    {isDirty && (
                                        <StatusDot variant="warning" size="sm" className="ml-0.5" />
                                    )}
                                </Button>
                            </SheetTrigger>
                            <SheetContent side="right" className="w-[90vw] sm:max-w-xl md:max-w-2xl bg-white dark:bg-[#131316] text-zinc-950 dark:text-zinc-50 border-zinc-200/80 dark:border-zinc-800/80 overflow-y-auto p-0 flex flex-col">
                                <div className="p-4 sm:p-6 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex items-center justify-between gap-3">
                                    <div>
                                        <SheetTitle className="text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                                            <Settings2 className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                                            <span>Premissas gerais da simulação</span>
                                        </SheetTitle>
                                        <SheetDescription className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                            Parâmetros de câmbio, frete e despesas que baseiam os cálculos em tempo real.
                                        </SheetDescription>
                                    </div>
                                    <Badge variant={isDirty ? "amber" : "emerald"} size="xs" dot>
                                        {isDirty ? "Pendência" : "Sincronizado"}
                                    </Badge>
                                </div>

                                <div className="p-4 sm:p-6 space-y-6 flex-1 overflow-y-auto">
                                    {/* 1. Câmbio & Logística Internacional */}
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                            <Ship className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                            <span>1. Câmbio e frete internacional</span>
                                        </div>
                                        <div className="card-surface-elevated grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 dark:border-zinc-800/80 dark:bg-zinc-900/30">
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Taxa de Câmbio USD (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="0.01"
                                                    value={premissas.exchange_rate} 
                                                    onChange={val => updatePremissa('exchange_rate', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Frete Marítimo Total (USD)</Label>
                                                <QuickPurchaseInput 
                                                    step="100"
                                                    value={premissas.freight_value} 
                                                    onChange={val => updatePremissa('freight_value', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Seguro Internacional (USD)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.insurance_value} 
                                                    onChange={val => updatePremissa('insurance_value', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Acréscimo / THC (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.thc_value} 
                                                    onChange={val => updatePremissa('thc_value', val)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. Nacionalização & Portuário */}
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                            <Building2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                            <span>2. Desembaraço aduaneiro e portuário</span>
                                        </div>
                                        <div className="card-surface-elevated grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 dark:border-zinc-800/80 dark:bg-zinc-900/30">
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Agente de Carga (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.freight_agent_fee} 
                                                    onChange={val => updatePremissa('freight_agent_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Marinha Mercante (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.merchant_marine_tax} 
                                                    onChange={val => updatePremissa('merchant_marine_tax', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Armazenagem (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.storage_fee} 
                                                    onChange={val => updatePremissa('storage_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Taxa Siscomex (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.siscomex_value} 
                                                    onChange={val => updatePremissa('siscomex_value', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Despachante Aduaneiro (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.customs_broker_fee} 
                                                    onChange={val => updatePremissa('customs_broker_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Outras Despesas DI (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.li_licensing_fee} 
                                                    onChange={val => updatePremissa('li_licensing_fee', val)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 3. Custos Extras & Impostos */}
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                            <Coins className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                            <span>3. Custos operacionais e fiscais</span>
                                        </div>
                                        <div className="card-surface-elevated grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 dark:border-zinc-800/80 dark:bg-zinc-900/30">
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Recebimento CD (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.lisa_reception_fee} 
                                                    onChange={val => updatePremissa('lisa_reception_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">ICMS Fixo (%)</Label>
                                                <QuickPurchaseInput 
                                                    step="0.5"
                                                    value={premissas.icms_fixed_cost} 
                                                    onChange={val => updatePremissa('icms_fixed_cost', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Inspeção de Qualidade (USD)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.inspection_fee} 
                                                    onChange={val => updatePremissa('inspection_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Assessoria Aduaneira (R$)</Label>
                                                <QuickPurchaseInput 
                                                    step="10"
                                                    value={premissas.advisory_fee} 
                                                    onChange={val => updatePremissa('advisory_fee', val)}
                                                />
                                            </div>
                                            <div className="space-y-1 sm:col-span-2">
                                                <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Transporte Rodoviário Nacional (R$)</Label>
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
                                <div className="p-4 sm:p-6 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                                        {isDirty ? 'Há alterações pendentes no formulário.' : 'Premissas salvas no banco.'}
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={savingPremissas}
                                        onClick={handleSavePremissas}
                                        className="h-8 gap-1.5"
                                    >
                                        {savingPremissas ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                                        <span>{savingPremissas ? 'Salvando...' : 'Salvar no Banco'}</span>
                                    </Button>
                                </div>
                            </SheetContent>
                        </Sheet>

                        {/* Add Product Main Button */}
                        <Button
                            size="sm"
                            onClick={handleAddItem}
                            className="h-8 gap-1.5"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Adicionar produto</span>
                        </Button>
                    </div>
                </div>

                {/* ── 2. Strip Hero de Ocupação do Contêiner ── */}
                <div className="mt-5 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex-1 min-w-0 max-w-xl">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-zinc-900 dark:text-zinc-100 text-xs flex items-center gap-1.5">
                                <Boxes className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                <span>Ocupação do contêiner: {selectedOption.label} ({containerCapacity} m³)</span>
                            </span>
                            <span className={cn(
                                "font-mono font-semibold tabular-nums text-xs",
                                occupancyPct > 100 ? "text-amber-600 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"
                            )}>
                                {occupancyPct.toFixed(1)}% {occupancyPct > 100 && `(${numContainers}x cont)`}
                            </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                            <div 
                                className={cn(
                                    "h-full rounded-full transition-all duration-300",
                                    occupancyPct > 100 ? "bg-amber-500" : "bg-emerald-500"
                                )}
                                style={{ width: `${Math.min(100, occupancyPct)}%` }}
                            />
                        </div>
                    </div>

                    {/* Quick Metric Badges */}
                    <div className="flex items-center gap-4 text-xs font-mono tabular-nums shrink-0">
                        <div className="text-right">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-sans">Volume total</div>
                            <div className="font-semibold text-zinc-950 dark:text-zinc-50">{(simData?.total_cbm || 0).toFixed(2)} m³</div>
                        </div>
                        <div className="h-6 w-px bg-zinc-200/80 dark:bg-zinc-800/80" />
                        <div className="text-right">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-sans">Total FOB</div>
                            <div className="font-semibold text-zinc-950 dark:text-zinc-50">${(simData?.total_fob || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        </div>
                        <div className="h-6 w-px bg-zinc-200/80 dark:bg-zinc-800/80" />
                        <div className="text-right">
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-sans">Custo total importação</div>
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">R$ {(simData?.final_total_cost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ── 3. Main Grid (Produtos vs Resultados) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* ── LEFT COLUMN (5 cols) - Gestor de Produtos ── */}
                <div className="lg:col-span-5 space-y-4">
                    
                    <div className="card-surface-elevated flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                        <div className="flex items-center gap-2">
                            <Package className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                                Produtos da simulação
                            </h3>
                            <Badge variant="zinc" size="xs">
                                {items.length}
                            </Badge>
                        </div>

                        <div className="flex items-center gap-2">
                            {items.length > 0 && (
                                <BareButton 
                                    type="button"
                                    onClick={() => {
                                        const allCollapsed = items.every(i => collapsedItems[i.id!])
                                        const newState: Record<number, boolean> = {}
                                        items.forEach(i => { newState[i.id!] = !allCollapsed })
                                        setCollapsedItems(newState)
                                    }}
                                    className="text-xs font-medium text-zinc-500 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                                >
                                    {items.every(i => collapsedItems[i.id!]) ? "Expandir todos" : "Recolher todos"}
                                </BareButton>
                            )}
                            <Button 
                                size="sm" 
                                variant="outline" 
                                onClick={handleAddItem} 
                                className="h-8 gap-1 px-2.5"
                            >
                                <Plus className="w-3.5 h-3.5" />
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
                                <div key={item.id} className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316] transition-all">
                                    
                                    {/* Card Header Accordion Bar */}
                                    <div 
                                        onClick={() => setCollapsedItems(prev => ({ ...prev, [item.id!]: !prev[item.id!] }))}
                                        className="p-3.5 bg-zinc-50/60 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between cursor-pointer select-none hover:bg-zinc-100/60 dark:hover:bg-zinc-900/70 transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="text-zinc-400 dark:text-zinc-500">
                                                {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                            </div>
                                            <span className="text-[11px] font-mono font-semibold text-zinc-500 dark:text-zinc-400">#{index + 1}</span>
                                            <span className="font-semibold text-xs text-zinc-950 dark:text-zinc-50 truncate max-w-[140px] sm:max-w-[200px]">
                                                {item.product_name || "Novo Produto"}
                                            </span>
                                            {item.supplier && (
                                                <Badge variant="zinc" size="xs" className="max-w-[90px] truncate">
                                                    {item.supplier}
                                                </Badge>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <Badge variant="zinc" size="xs">
                                                {item.quantity?.toLocaleString('pt-BR') || 0} un · {itemCbmTotal.toFixed(2)} m³
                                            </Badge>
                                            <BareButton 
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    handleRemoveItem(item.id!)
                                                }}
                                                className="h-7 w-7 flex items-center justify-center rounded-md text-zinc-400 hover:text-rose-600 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                                title="Remover produto"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </BareButton>
                                        </div>
                                    </div>
                                    
                                    {/* Card Expanded Form */}
                                    {!isCollapsed && (
                                        <div className="p-4 space-y-4 text-xs">
                                            
                                            {/* 1. Nome & Identificação */}
                                            <div className="space-y-2.5">
                                                <div>
                                                    <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1 block">Nome do produto</Label>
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
                                                        <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1 block">Fabricante / Fornecedor</Label>
                                                        <Input 
                                                            value={item.supplier || ''} 
                                                            onChange={e => handleUpdateItem(item.id!, 'supplier', e.target.value)}
                                                            placeholder="Ex: Midea, Runchen"
                                                            className="h-8 text-xs"
                                                        />
                                                    </div>
                                                    <div>
                                                        <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1 block">Classificação fiscal (NCM)</Label>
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
                                            <div className="card-surface-elevated grid grid-cols-2 gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-3 dark:border-zinc-800/80 dark:bg-zinc-900/30">
                                                <div>
                                                    <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1 block">FOB unitário ($ USD)</Label>
                                                    <QuickPurchaseInput 
                                                        step="0.01"
                                                        value={item.unit_fob || 0} 
                                                        onChange={val => handleUpdateItem(item.id!, 'unit_fob', val)}
                                                    />
                                                </div>
                                                <div>
                                                    <Label className="text-[11px] font-semibold text-zinc-950 dark:text-zinc-50 mb-1 block">Preço de venda sugerido (R$)</Label>
                                                    <QuickPurchaseInput 
                                                        step="0.10"
                                                        value={item.sale_price || 0} 
                                                        onChange={val => handleUpdateItem(item.id!, 'sale_price', val)}
                                                        className="font-semibold"
                                                    />
                                                </div>
                                            </div>

                                            {/* 3. Embalagem & Master Carton (CTN) */}
                                            <div className="space-y-2.5">
                                                <div className="flex items-center justify-between">
                                                    <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Embalagem master carton (CTN)</Label>
                                                    {item.carton_cbm ? (
                                                        <Badge variant="zinc" size="xs">
                                                            CBM unit: {item.carton_cbm.toFixed(3)} m³
                                                        </Badge>
                                                    ) : null}
                                                </div>

                                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                    <div>
                                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mb-0.5">Qtd / CTN</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_quantity || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_quantity', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mb-0.5">Compr. (cm)</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_length || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_length', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mb-0.5">Larg. (cm)</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_width || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_width', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mb-0.5">Alt. (cm)</span>
                                                        <QuickPurchaseInput 
                                                            value={item.carton_height || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_height', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2">
                                                    <div>
                                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mb-0.5">Peso líquido (kg)</span>
                                                        <QuickPurchaseInput 
                                                            step="0.1"
                                                            value={item.carton_net_weight || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'carton_net_weight', val)}
                                                            className="text-center"
                                                        />
                                                    </div>
                                                    <div>
                                                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mb-0.5">Peso bruto (kg)</span>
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
                                            <div className="space-y-2 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70">
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="font-medium text-zinc-900 dark:text-zinc-100">Modo de quantidade da carga</span>
                                                    <span className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                                        {item.is_auto_quantity !== false ? 'Preenchimento automático' : 'Quantidade fixa'}
                                                    </span>
                                                </div>
                                                <SegmentedControl
                                                    size="sm"
                                                    fullWidth
                                                    layoutId={`qty-mode-${item.id}`}
                                                    value={item.is_auto_quantity !== false ? 'auto' : 'manual'}
                                                    onChange={(mode) => handleUpdateItem(item.id!, 'is_auto_quantity', mode === 'auto')}
                                                    items={[
                                                        { id: 'auto', label: 'Cheio automático', icon: Zap },
                                                        { id: 'manual', label: 'Definir manual', icon: Pencil },
                                                    ]}
                                                />

                                                {item.is_auto_quantity === false && (
                                                    <div className="mt-2">
                                                        <Label className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400 mb-1 block">Quantidade fixa (unidades)</Label>
                                                        <QuickPurchaseInput 
                                                            value={item.quantity || 0} 
                                                            onChange={val => handleUpdateItem(item.id!, 'quantity', val)}
                                                            placeholder="Ex: 5000"
                                                        />
                                                    </div>
                                                )}
                                            </div>

                                            {/* 5. Mini-Dashboard de Ocupação do SKU */}
                                            <div className="card-surface-elevated flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 rounded-xl border border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800/80 dark:bg-zinc-900/30 p-2.5 font-mono tabular-nums">
                                                <span>Total: <strong className="text-zinc-950 dark:text-zinc-50">{item.quantity?.toLocaleString('pt-BR') || 0}</strong> un</span>
                                                <span className="text-zinc-300 dark:text-zinc-700">|</span>
                                                <span>{Math.ceil((item.quantity || 0) / (item.carton_quantity || 1))} ctn</span>
                                                <span className="text-zinc-300 dark:text-zinc-700">|</span>
                                                <span className="font-semibold text-zinc-950 dark:text-zinc-50">{itemCbmTotal.toFixed(2)} m³</span>
                                            </div>

                                            {/* 6. Salvar no Catálogo */}
                                            <Button
                                                type="button"
                                                onClick={() => handleSaveToCatalog(item)}
                                                variant="outline"
                                                size="sm"
                                                className="w-full h-8 gap-1.5"
                                            >
                                                <Save className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                                                <span>Salvar SKU no catálogo</span>
                                            </Button>

                                        </div>
                                    )}

                                </div>
                            )
                        })}

                        {items.length === 0 && (
                            <div className="rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                                <EmptyState
                                    size="sm"
                                    icon={<Package />}
                                    title="Nenhum produto na simulação"
                                    description="Adicione produtos manualmente ou importe um arquivo de custos para simular a carga."
                                    action={
                                        <Button size="sm" onClick={handleAddItem} className="gap-1.5">
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Adicionar primeiro produto</span>
                                        </Button>
                                    }
                                />
                            </div>
                        )}
                    </div>

                </div>

                {/* ── RIGHT COLUMN (7 cols) - Painel de Resultados & Viabilidade ── */}
                <div className="lg:col-span-7 space-y-4">
                    
                    {/* Top 4 KPI Metric Cards */}
                    <KpiGrid className="mb-0" cols={4}>
                        <KpiCard
                            title="FOB total (USD)"
                            value={`$${(simData?.total_fob || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            subtitle="Carga de fábrica"
                        />
                        <KpiCard
                            title="Frete e seguro (R$)"
                            value={`R$ ${(simData?.total_freight || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            subtitle={`Câmbio R$ ${premissas.exchange_rate.toFixed(2)}`}
                        />
                        <KpiCard
                            title="Impostos e DI (R$)"
                            value={`R$ ${(simData?.total_taxes || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            subtitle="II, IPI, PIS, COFINS, ICMS"
                        />
                        <KpiCard
                            title="Custo final (R$)"
                            value={`R$ ${(simData?.final_total_cost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                            subtitle="Custo total da carga"
                        />
                    </KpiGrid>

                    {/* Breakdown Header */}
                    <div className="card-surface-elevated flex items-center justify-between rounded-xl border border-zinc-200/80 bg-white p-4 shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                        <div className="flex items-center gap-2">
                            <TrendingUp className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                            <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                                Análise de margens e viabilidade por SKU
                            </h3>
                        </div>
                        {isPending && (
                            <Badge variant="indigo" size="xs" className="gap-1.5">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>Recalculando...</span>
                            </Badge>
                        )}
                    </div>

                    {/* Result Product Cards */}
                    <div className="space-y-3">
                        {simData?.items?.map((resItem) => {
                            const margin = resItem.margin_no_difal || 0
                            const marginPct = resItem.margin_no_difal_percent || 0
                            const isProfitable = margin > 0

                            return (
                                <div key={resItem.id} className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white shadow-xs dark:border-zinc-800/80 dark:bg-[#131316]">
                                    
                                    {/* SKU Result Header */}
                                    <div className="p-3.5 bg-zinc-50/60 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <h4 className="font-semibold text-xs text-zinc-950 dark:text-zinc-50 truncate" title={resItem.product_name}>
                                                    {resItem.product_name || 'Produto sem nome'}
                                                </h4>
                                                <ProductDetailsSheet item={resItem} />
                                            </div>
                                            <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                                                <Badge variant="zinc" size="xs">NCM {resItem.ncm_code || '---'}</Badge>
                                                <span className="tabular-nums">{resItem.quantity?.toLocaleString('pt-BR')} un</span>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">Custo unitário final</span>
                                            <span className="font-semibold font-mono text-sm text-zinc-950 dark:text-zinc-50 tabular-nums">
                                                R$ {resItem.unit_final_cost?.toFixed(2)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* SKU Metrics Row */}
                                    <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                                        <div>
                                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-0.5">Preço venda</span>
                                            <span className="font-semibold font-mono text-zinc-950 dark:text-zinc-50 tabular-nums text-sm">
                                                R$ {resItem.sale_price?.toFixed(2)}
                                            </span>
                                        </div>

                                        <div>
                                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-0.5">Margem contrib. (R$)</span>
                                            <span className={cn(
                                                "font-semibold font-mono tabular-nums text-sm",
                                                isProfitable ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                            )}>
                                                R$ {margin.toFixed(2)}
                                            </span>
                                        </div>

                                        <div>
                                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-0.5">Margem % s/ Difal</span>
                                            <MarginBadge value={marginPct * 100} />
                                        </div>

                                        <div>
                                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block mb-1">Alíquotas</span>
                                            <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                                                <Badge variant="zinc" size="xs">II {(resItem.ii_tax_rate * 100).toFixed(0)}%</Badge>
                                                <Badge variant="zinc" size="xs">IPI {(resItem.ipi_tax_rate * 100).toFixed(0)}%</Badge>
                                                <Badge variant="zinc" size="xs">PIS/COF {((resItem.pis_tax_rate + resItem.cofins_tax_rate) * 100).toFixed(1)}%</Badge>
                                            </div>
                                        </div>
                                    </div>

                                </div>
                            )
                        })}
                    </div>

                </div>

            </div>

        </PageShell>
    )
}
