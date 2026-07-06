'use client'

import { useState, useEffect, useRef } from "react"
import { usePurchaseSimulation } from "@/hooks/use-purchase-simulation"
import { SimulationRequest, PurchaseItem, NcmTax, fetchProductCatalog, fetchNcms, addProductToCatalog } from "@/api/purchase"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Button } from "@/components/ui/button"
import { Calculator, Package, Plus, Trash2, DollarSign, Save, Settings2, ChevronRight, ChevronDown } from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDebounce } from "@/hooks/use-debounce"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import api from "@/services/api"
import { usePurchaseConfigs } from "@/hooks/use-app-config"


/* ═══════════════════════════════════════════════════════
   SEARCHABLE DROPDOWNS (INLINE POSITIONING)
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
                className="h-8 text-xs w-full"
            />
            {open && filtered.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[220px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg animate-in fade-in-0 zoom-in-95">
                    {filtered.map(p => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                                onSelectProduct(p)
                                setOpen(false)
                            }}
                            className="flex flex-col w-full items-start gap-1 rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                        >
                            <span className="font-bold text-slate-800 line-clamp-1 text-[11px] leading-tight">{p.product_name}</span>
                            <div className="flex items-center gap-2 text-[10px] text-slate-500">
                                <span className="font-mono bg-slate-100 px-1 rounded text-[9px]">NCM: {p.ncm_code || '---'}</span>
                                {p.unit_fob > 0 && (
                                    <>
                                        <span>•</span>
                                        <span>FOB: USD {p.unit_fob.toFixed(2)}</span>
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
                className="h-8 text-xs font-mono w-full"
            />
            {open && filtered.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[220px] overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg animate-in fade-in-0 zoom-in-95">
                    {filtered.map(n => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                                onSelectNcm(n)
                                setOpen(false)
                            }}
                            className="flex flex-col w-full items-start gap-1 rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 cursor-pointer border-b border-slate-100 last:border-b-0"
                        >
                            <span className="font-bold text-slate-800 font-mono text-[11px]">{n.ncm_code}</span>
                            {n.description && (
                                <span className="text-[10px] text-slate-500 line-clamp-1">{n.description}</span>
                            )}
                            <div className="flex gap-2 text-[9px] text-slate-400 mt-0.5">
                                <span>II: {(n.ii_rate * 100).toFixed(1)}%</span>
                                <span>IPI: {(n.ipi_rate * 100).toFixed(1)}%</span>
                                <span>ICMS: {(n.icms_rate * 100).toFixed(1)}%</span>
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

function ProductDetailsSheet({ item }: { item: PurchaseItem }) {
    const Row = ({ label, value }: { label: string, value: string | number | undefined | null }) => (
        <div className="flex justify-between items-center py-2 border-b border-slate-100 last:border-0">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{label}</span>
            <span className="text-xs font-medium text-slate-800">{value !== undefined && value !== null ? value : '-'}</span>
        </div>
    )

    return (
        <Sheet>
            <SheetTrigger asChild>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px] text-blue-600 hover:text-blue-700 hover:bg-blue-50 uppercase font-bold tracking-wider">
                    Ver Detalhes <ChevronRight className="w-3 h-3 ml-1" />
                </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[90vw] sm:max-w-md overflow-y-auto">
                <SheetHeader className="mb-6">
                    <SheetTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                        Detalhes do Produto
                    </SheetTitle>
                    <SheetDescription>
                        Container: Visão Geral (Todos)
                    </SheetDescription>
                </SheetHeader>
                
                <div className="flex-1 overflow-y-auto space-y-1 pb-8">
                    {(() => {
                        type SectionDivider = { _section: string };
                        type FieldRow = { label: string; value: unknown };
                        type Row = SectionDivider | FieldRow;

                        const viewingItem = item;
                        const rows: Row[] = [
                            { _section: 'Informações Básicas' },
                            { label: 'PRODUCT', value: viewingItem.product_name },
                            { label: 'PHOTO', value: viewingItem.photo_url || '-' },
                            { label: 'NCM', value: viewingItem.ncm_code },
                            { label: 'FABRICANTE', value: viewingItem.supplier || viewingItem.exporter || '-' },
                            { label: 'DESCRIPTION', value: viewingItem.description || '-' },
                            { label: 'QTT', value: viewingItem.quantity },
                            { label: 'UNIT EXW', value: viewingItem.unit_exw },
                            { label: 'UNIT FOB', value: viewingItem.unit_fob },
                            { label: 'QTT /CTN', value: viewingItem.quantity_per_carton },
                            { label: 'CTN QTT', value: viewingItem.carton_quantity },
                            { label: 'TTL EXW', value: viewingItem.total_exw },
                            { label: 'TTL FOB', value: viewingItem.total_fob },
                            { label: '30% TTL FOB', value: viewingItem.fob_30_percent },
                            { label: '70% TTL FOB', value: viewingItem.fob_70_percent },
                            { label: 'CTN L', value: viewingItem.carton_length },
                            { label: 'CTN W', value: viewingItem.carton_width },
                            { label: 'CTN H', value: viewingItem.carton_height },
                            { label: 'CTN CBM', value: viewingItem.carton_cbm },
                            { label: 'TTL CBM', value: viewingItem.total_cbm },
                            { label: '% CBM /TTL', value: viewingItem.cbm_percent },
                            { label: 'CTN N.W.', value: viewingItem.carton_net_weight },
                            { label: 'CTN G.W.', value: viewingItem.carton_gross_weight },
                            { label: 'UNIT N.W.', value: viewingItem.unit_net_weight },
                            { label: 'UNIT G.W.', value: viewingItem.unit_gross_weight },
                            { label: 'TTL N.W.', value: viewingItem.total_net_weight },
                            { label: 'TTL G.W.', value: viewingItem.total_gross_weight },
                            { label: '% TTL N.W.', value: viewingItem.net_weight_percent },
                            { _section: 'Pagamento' },
                            { label: 'PYMT EXW', value: viewingItem.payment_exw },
                            { label: 'PYMT EST', value: viewingItem.payment_est },
                            { label: 'PYMT 100% USD', value: viewingItem.payment_100_usd },
                            { label: 'TTL PYMT', value: viewingItem.total_payment },
                            { label: '% PYMT', value: viewingItem.payment_percent },
                            { _section: 'Declaração de Importação' },
                            { label: 'FREIGHT', value: viewingItem.freight_cost },
                            { label: 'FREIGHT DI', value: viewingItem.freight_di },
                            { label: 'Acréscimo', value: viewingItem.thc_cost },
                            { label: 'INSURANCE', value: viewingItem.insurance_cost },
                            { label: 'INSURANCE DI', value: viewingItem.insurance_di },
                            { label: 'CUSTOM VALUE', value: viewingItem.customs_value },
                            { label: '% CSTM VALUE', value: viewingItem.customs_value_percent },
                            { label: '% II', value: viewingItem.ii_tax_rate },
                            { label: 'II', value: viewingItem.ii_value },
                            { label: '% IPI', value: viewingItem.ipi_tax_rate },
                            { label: 'IPI', value: viewingItem.ipi_value },
                            { label: '% PIS', value: viewingItem.pis_tax_rate },
                            { label: 'PIS', value: viewingItem.pis_value },
                            { label: '% COFINS', value: viewingItem.cofins_tax_rate },
                            { label: 'COFINS', value: viewingItem.cofins_value },
                            { label: 'SISCOMEX', value: viewingItem.siscomex_value },
                            { label: 'DI TAXES', value: viewingItem.di_taxes_value },
                            { _section: 'Nacionalização' },
                            { label: 'BRAZIL MAN', value: viewingItem.handling_cost },
                            { label: 'ENTER INVOICE', value: viewingItem.enter_invoice },
                            { label: 'PRODUCTS VALUE', value: viewingItem.products_value_brl },
                            { label: 'ICMS', value: viewingItem.icms_value },
                            { label: '% ENTER INVOICE', value: viewingItem.enter_invoice_percent },
                            { label: 'COACHING', value: viewingItem.coaching_cost },
                            { label: 'TTL IMPORT COST', value: viewingItem.total_import_cost },
                            { _section: 'Custos Extras' },
                            { label: 'INLAND COST', value: viewingItem.inland_cost },
                            { label: 'FCA COST', value: viewingItem.fca_cost },
                            { label: 'EXTRA COST', value: viewingItem.extra_cost },
                            { label: 'TTL EXTRA COST', value: viewingItem.total_extra_cost },
                            { _section: 'Custo da Importação' },
                            { label: 'REAL TTL IMPORT COST', value: viewingItem.real_total_import_cost },
                            { label: 'FINAL TTL COST', value: viewingItem.final_total_cost },
                            { _section: 'Pesquisa de Venda' },
                            { label: 'SALE PRICE', value: viewingItem.sale_price },
                            { label: 'OUR PRICE', value: viewingItem.our_price },
                            { label: 'ML LINK 1', value: viewingItem.ml_link_1 || '-' },
                            { label: 'ML LINK 2', value: viewingItem.ml_link_2 || '-' },
                            { label: 'ML LINK 3', value: viewingItem.ml_link_3 || '-' },
                            { label: 'ML PRICE (COMP.)', value: viewingItem.market_price_comp },
                            { label: 'UNIT COST IMPORT', value: viewingItem.unit_import_cost },
                            { _section: 'Custo de Venda' },
                            { label: 'DIFAL VENDA', value: viewingItem.difal_venda_cost },
                            { label: 'ICMS VENDA', value: viewingItem.icms_venda_cost },
                            { label: 'PIS/COFINS VENDA', value: viewingItem.pis_cofins_venda_cost },
                            { label: 'C.SHOPEE', value: viewingItem.shopee_cost },
                            { label: 'FIXO SHOPEE', value: viewingItem.shopee_fixed_cost },
                            { label: 'CUPOM SHOPEE', value: viewingItem.shopee_coupon_cost },
                            { label: 'OUTROS', value: viewingItem.other_sales_cost },
                            { label: 'UNIT COST FINAL', value: viewingItem.unit_final_cost },
                            { label: 'MARKUP', value: viewingItem.markup },
                            { label: 'MC', value: viewingItem.margin_contribution },
                            { label: '% MC', value: viewingItem.margin_contribution_percent },
                            { label: 'ICMS ACRE', value: viewingItem.icms_acre_cost },
                            { label: 'PIS/COFINS ACRE', value: viewingItem.pis_cofins_acre_cost },
                            { label: 'PIS/COFINS Venda Shopee', value: viewingItem.pis_cofins_shopee_cost },
                            { label: 'Frete Interno', value: viewingItem.inland_freight_cost },
                            { _section: 'Viabilidade' },
                            { label: 'IPI ACRE', value: viewingItem.ipi_acre_cost },
                            { label: 'MC NETO', value: viewingItem.margin_net },
                            { label: '% MC NETO', value: viewingItem.margin_net_percent },
                            { label: 'DIFAL', value: viewingItem.difal_cost },
                            { label: 'MC Sem Difal', value: viewingItem.margin_no_difal },
                            { label: 'MC % sem Difal', value: viewingItem.margin_no_difal_percent },
                        ];

                        return rows.map((row, idx) => {
                            if ('_section' in row) {
                                return (
                                    <div key={`section-${idx}`} className="flex items-center gap-2 pt-4 pb-1">
                                        <span className="text-[10px] font-bold tracking-widest uppercase text-slate-400 whitespace-nowrap">
                                            {row._section}
                                        </span>
                                        <div className="flex-1 h-px bg-slate-200" />
                                    </div>
                                );
                            }
                            const field = row as FieldRow;
                            return (
                                <div key={idx} className="flex justify-between items-center py-1 border-b border-slate-100 text-sm">
                                    <span className="text-slate-500 font-medium text-xs">{field.label}</span>
                                    <span className="text-slate-800 font-mono text-xs">
                                        {field.label === '30% TTL FOB' || field.label === '70% TTL FOB'
                                            ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(field.value || 0))
                                            : typeof field.value === 'number'
                                                ? (field.label.includes('%') ? (field.value * 100).toFixed(2) + '%' : field.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }))
                                                : field.value as string}
                                    </span>
                                </div>
                            );
                        });
                    })()}
                </div>
            </SheetContent>
        </Sheet>
    )
}

interface QuickPurchaseInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
    value: number;
    onChange: (val: number) => void;
}

function QuickPurchaseInput({ value, onChange, placeholder = "0", ...props }: QuickPurchaseInputProps) {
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
        />
    );
}

export default function QuickPurchasePage() {
    const purchaseConfigs = usePurchaseConfigs()
    
    const containerOptions = [
        { id: 'cbm_20dry', label: '20 DRY', defaultCbm: 25.0 },
        { id: 'cbm_40std', label: '40 STD', defaultCbm: 67.5 },
        { id: 'cbm_40hc', label: '40 HC', defaultCbm: 68.0 },
        { id: 'cbm_40nor', label: '40 NOR', defaultCbm: 67.5 },
        { id: 'cbm_20reefer', label: '20 REEFER', defaultCbm: 28.3 },
        { id: 'cbm_40reefer', label: '40 REEFER', defaultCbm: 59.3 },
    ]
    const [selectedContainerId, setSelectedContainerId] = useState('cbm_40hc')
    const selectedOption = containerOptions.find(o => o.id === selectedContainerId) || containerOptions[2]
    const containerCapacity = (purchaseConfigs as Record<string, any>)[selectedContainerId] as number || selectedOption.defaultCbm

    const [collapsedItems, setCollapsedItems] = useState<Record<number, boolean>>({})

    const toggleCollapse = (id: number) => {
        setCollapsedItems(prev => ({
            ...prev,
            [id]: !prev[id]
        }))
    }

    // Operation State
    // Operation State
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
            carton_quantity: 10, // 10 units per carton
            carton_length: 50,
            carton_width: 40,
            carton_height: 25,
            carton_net_weight: 12.0,
            carton_gross_weight: 13.5,
            sale_price: 150.00,
            voltage_mode: "single",
            supplier: "",
            description: ""
        }
    ])

    const [mounted, setMounted] = useState(false)
    const [catalog, setCatalog] = useState<PurchaseItem[]>([])
    const [ncms, setNcms] = useState<NcmTax[]>([])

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

    // Save to localStorage when state changes
    useEffect(() => {
        if (!mounted) return
        localStorage.setItem("quick_purchase_items", JSON.stringify(items))
    }, [items, mounted])

    // Recalculate item quantities automatically to fill a container
    useEffect(() => {
        if (!mounted) return

        // 1. Calculate manual CBM and identify auto items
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
            let newItem = { ...item };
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

    // Save to DB and localStorage when debounced premissas change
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
        // Run simulation whenever debounced inputs change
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

            toast.success(`Produto "${item.product_name}" salvo no catálogo com sucesso!`)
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

    return (
        <div className="max-w-7xl mx-auto py-8 px-4">
            <div className="space-y-6">
                
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 tracking-tight">
                            Pesquisa Rápida
                        </h1>
                        <p className="text-sm text-slate-500 mt-1">
                            Simulação rápida de custos de importação e margens de produto para um contêiner de {containerCapacity} m³.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <Label className="text-sm font-bold text-slate-700 whitespace-nowrap">Tipo de Container:</Label>
                        <Select value={selectedContainerId} onValueChange={setSelectedContainerId}>
                            <SelectTrigger className="w-[180px] bg-white h-10 border-slate-200 focus:ring-blue-500">
                                <SelectValue placeholder="Selecione..." />
                            </SelectTrigger>
                            <SelectContent>
                                {containerOptions.map(opt => (
                                    <SelectItem key={opt.id} value={opt.id}>
                                        {opt.label} ({(purchaseConfigs as Record<string, any>)[opt.id] || opt.defaultCbm} m³)
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* --- MAIN CONTENT: SIMULATION --- */}
                <div className="outline-none mt-0">
                    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
                        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[800px]">

                            {/* --- LEFT COLUMN (PRODUCTS LIST) --- */}
                            <div className="lg:col-span-5 bg-slate-50/80 border-r border-slate-200 p-6 lg:p-8 flex flex-col h-full overflow-y-auto gap-6">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs uppercase tracking-wider font-bold text-slate-500 flex items-center gap-2">
                                        <Package className="w-4 h-4" /> Produtos
                                    </Label>
                                    <div className="flex items-center gap-2">
                                        {items.length > 0 && (
                                            <Button 
                                                size="sm" 
                                                type="button"
                                                variant="ghost" 
                                                onClick={() => {
                                                    const allCollapsed = items.every(i => collapsedItems[i.id!])
                                                    const newState: Record<number, boolean> = {}
                                                    items.forEach(i => {
                                                        newState[i.id!] = !allCollapsed
                                                    })
                                                    setCollapsedItems(newState)
                                                }}
                                                className="h-8 text-[11px] font-semibold text-slate-500 hover:text-slate-700"
                                            >
                                                {items.every(i => collapsedItems[i.id!]) ? "Expandir Todos" : "Recolher Todos"}
                                            </Button>
                                        )}
                                        <Button size="sm" variant="outline" onClick={handleAddItem} className="h-8 text-xs font-bold bg-white">
                                            <Plus className="w-3 h-3 mr-1" /> Adicionar
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    {items.map((item) => (
                                        <div key={item.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative group transition-all duration-200">
                                            {/* Header de controle de colapso */}
                                            <div 
                                                onClick={() => setCollapsedItems(prev => ({ ...prev, [item.id!]: !prev[item.id!] }))}
                                                className="flex items-center justify-between cursor-pointer select-none pb-1"
                                            >
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <div className="text-slate-400 hover:text-slate-600 transition-colors">
                                                        {collapsedItems[item.id!] ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                    </div>
                                                    <span className="font-bold text-xs text-slate-800 truncate max-w-[150px] sm:max-w-[200px]">
                                                        {item.product_name || "Novo Produto"}
                                                    </span>
                                                    {item.supplier && (
                                                        <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium truncate max-w-[80px]">
                                                            {item.supplier}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2 shrink-0">
                                                    {collapsedItems[item.id!] && (
                                                        <div className="text-[10px] text-slate-500 font-medium bg-slate-50 border border-slate-100 rounded px-2 py-0.5">
                                                            <span>{item.quantity || 0} un</span>
                                                            <span className="mx-1">•</span>
                                                            <span>{((item.quantity || 0) / (item.carton_quantity || 1) * (item.carton_cbm || 0)).toFixed(2)} m³ ({Math.ceil(((item.quantity || 0) / (item.carton_quantity || 1) * (item.carton_cbm || 0)) / containerCapacity)} cont)</span>
                                                        </div>
                                                    )}
                                                    <button 
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation()
                                                            handleRemoveItem(item.id!)
                                                        }}
                                                        className="text-rose-500 hover:bg-rose-50 p-1.5 rounded transition-colors"
                                                        title="Remover produto"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                            
                                            {!collapsedItems[item.id!] && (
                                                <div className="space-y-3 mt-3 border-t border-slate-100 pt-3">
                                                    <div className="grid grid-cols-2 gap-3">
                                                        <div className="col-span-2">
                                                            <Label className="text-[10px]">Nome do Produto</Label>
                                                            <ProductSearchDropdown 
                                                                value={item.product_name || ''} 
                                                                onChange={val => handleUpdateItem(item.id!, 'product_name', val)}
                                                                onSelectProduct={prod => handleSelectProduct(item.id!, prod)}
                                                                catalog={catalog}
                                                                placeholder="Nome do produto..."
                                                            />
                                                        </div>

                                                        <div>
                                                            <Label className="text-[10px]">Fabricante</Label>
                                                            <Input 
                                                                value={item.supplier || ''} 
                                                                onChange={e => handleUpdateItem(item.id!, 'supplier', e.target.value)}
                                                                placeholder="Ex: Midea"
                                                                className="h-8 text-xs font-semibold"
                                                            />
                                                        </div>
                                                        <div>
                                                            <Label className="text-[10px]">Descrição</Label>
                                                            <Input 
                                                                value={item.description || ''} 
                                                                onChange={e => handleUpdateItem(item.id!, 'description', e.target.value)}
                                                                placeholder="Descrição do produto..."
                                                                className="h-8 text-xs font-semibold"
                                                            />
                                                        </div>

                                                        <div>
                                                            <Label className="text-[10px]">NCM</Label>
                                                            <NcmSearchDropdown 
                                                                value={item.ncm_code || ''} 
                                                                onChange={val => handleUpdateItem(item.id!, 'ncm_code', val)}
                                                                onSelectNcm={ncm => handleSelectNcm(item.id!, ncm)}
                                                                ncms={ncms}
                                                                placeholder="Ex: 8516.79.90"
                                                            />
                                                        </div>
                                                        <div>
                                                            <Label className="text-[10px]">FOB Unit (USD)</Label>
                                                            <QuickPurchaseInput 
                                                                step="0.01"
                                                                value={item.unit_fob || 0} 
                                                                onChange={val => handleUpdateItem(item.id!, 'unit_fob', val)}
                                                                className="h-8 text-xs font-semibold"
                                                            />
                                                        </div>
                                                        <div>
                                                            <Label className="text-[10px]">Qtd por Caixa (CTN)</Label>
                                                            <QuickPurchaseInput 
                                                                value={item.carton_quantity || 0} 
                                                                onChange={val => handleUpdateItem(item.id!, 'carton_quantity', val)}
                                                                className="h-8 text-xs font-semibold"
                                                            />
                                                        </div>
                                                        <div>
                                                            <Label className="text-[10px] text-blue-600 font-bold">Preço de Venda (R$)</Label>
                                                            <QuickPurchaseInput 
                                                                step="0.10"
                                                                value={item.sale_price || 0} 
                                                                onChange={val => handleUpdateItem(item.id!, 'sale_price', val)}
                                                                className="h-8 text-xs border-blue-200 focus-visible:ring-blue-500 font-bold text-blue-600 bg-blue-50/20"
                                                            />
                                                        </div>
                                                        <div className="col-span-2">
                                                            <div className="flex items-center justify-between">
                                                                <Label className="text-[10px]">CTN - Dimensões (C x L x A em cm)</Label>
                                                                {item.carton_cbm ? (
                                                                    <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                                                        CBM: {item.carton_cbm.toFixed(3)} m³
                                                                    </span>
                                                                ) : null}
                                                            </div>
                                                            <div className="grid grid-cols-3 gap-2 mt-1">
                                                                <QuickPurchaseInput 
                                                                    value={item.carton_length || 0} 
                                                                    onChange={val => handleUpdateItem(item.id!, 'carton_length', val)}
                                                                    placeholder="Compr."
                                                                    className="h-8 text-xs text-center font-semibold"
                                                                />
                                                                <QuickPurchaseInput 
                                                                    value={item.carton_width || 0} 
                                                                    onChange={val => handleUpdateItem(item.id!, 'carton_width', val)}
                                                                    placeholder="Larg."
                                                                    className="h-8 text-xs text-center font-semibold"
                                                                />
                                                                <QuickPurchaseInput 
                                                                    value={item.carton_height || 0} 
                                                                    onChange={val => handleUpdateItem(item.id!, 'carton_height', val)}
                                                                    placeholder="Alt."
                                                                    className="h-8 text-xs text-center font-semibold"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="col-span-2">
                                                            <Label className="text-[10px]">CTN - Peso Líq. / Bruto (KG)</Label>
                                                            <div className="grid grid-cols-2 gap-2 mt-1">
                                                                <QuickPurchaseInput 
                                                                    step="0.1"
                                                                    value={item.carton_net_weight || 0} 
                                                                    onChange={val => handleUpdateItem(item.id!, 'carton_net_weight', val)}
                                                                    placeholder="Peso Líquido (N)"
                                                                    className="h-8 text-xs text-center font-semibold"
                                                                />
                                                                <QuickPurchaseInput 
                                                                    step="0.1"
                                                                    value={item.carton_gross_weight || 0} 
                                                                    onChange={val => handleUpdateItem(item.id!, 'carton_gross_weight', val)}
                                                                    placeholder="Peso Bruto (G)"
                                                                    className="h-8 text-xs text-center font-semibold"
                                                                />
                                                            </div>
                                                        </div>
                                                        <div className="col-span-2 space-y-1 mt-1">
                                                            <Label className="text-[10px] uppercase font-bold text-slate-400">Modo de Quantidade</Label>
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleUpdateItem(item.id!, 'is_auto_quantity', true)}
                                                                    className={cn(
                                                                        "h-7 text-[10px] uppercase font-bold tracking-wider rounded-lg border transition-all cursor-pointer",
                                                                        item.is_auto_quantity !== false
                                                                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                                                                            : "bg-white text-slate-500 border-slate-200 hover:text-slate-800"
                                                                    )}
                                                                >
                                                                    Cheio Automático
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleUpdateItem(item.id!, 'is_auto_quantity', false)}
                                                                    className={cn(
                                                                        "h-7 text-[10px] uppercase font-bold tracking-wider rounded-lg border transition-all cursor-pointer",
                                                                        item.is_auto_quantity === false
                                                                            ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                                                                            : "bg-white text-slate-500 border-slate-200 hover:text-slate-800"
                                                                    )}
                                                                >
                                                                    Definir Manual
                                                                </button>
                                                            </div>
                                                        </div>
                                                        {item.is_auto_quantity === false && (
                                                            <div className="col-span-2">
                                                                <Label className="text-[10px] font-bold text-slate-700">Quantidade (Unidades)</Label>
                                                                <QuickPurchaseInput 
                                                                    value={item.quantity || 0} 
                                                                    onChange={val => handleUpdateItem(item.id!, 'quantity', val)}
                                                                    placeholder="Ex: 5000"
                                                                    className="h-8 text-xs font-semibold"
                                                                />
                                                            </div>
                                                        )}
                                                        <div className="col-span-2 flex items-center justify-between text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200 mt-2 font-medium">
                                                            <span>{item.is_auto_quantity !== false ? 'Calculado' : 'Definido'}: <strong className="text-slate-800 font-bold">{item.quantity || 0}</strong> un</span>
                                                            <span>•</span>
                                                            <span>Cartons: <strong className="text-slate-800 font-bold">{Math.ceil((item.quantity || 0) / (item.carton_quantity || 1))}</strong> ctn</span>
                                                            <span>•</span>
                                                            <span>Volume Total: <strong className="text-slate-800 font-bold">{((item.quantity || 0) / (item.carton_quantity || 1) * (item.carton_cbm || 0)).toFixed(2)} m³</strong> <span className="text-[10px] text-slate-400 ml-1 font-normal">({Math.ceil(((item.quantity || 0) / (item.carton_quantity || 1) * (item.carton_cbm || 0)) / containerCapacity)} cont)</span></span>
                                                        </div>
                                                        <div className="col-span-2 flex gap-2">
                                                            <Button
                                                                type="button"
                                                                onClick={() => handleSaveToCatalog(item)}
                                                                variant="outline"
                                                                className="w-full text-[11px] uppercase tracking-wider font-bold bg-white text-slate-700 hover:text-slate-900 border-slate-200 hover:border-slate-300 h-8 flex items-center justify-center gap-1.5 transition-all shadow-sm rounded-lg"
                                                            >
                                                                <Save className="w-3.5 h-3.5 text-slate-500" />
                                                                Salvar no Catálogo
                                                            </Button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                    {items.length === 0 && (
                                        <div className="text-center p-8 border-2 border-dashed border-slate-200 rounded-xl">
                                            <p className="text-sm text-slate-500 font-medium">Nenhum produto adicionado</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* --- RIGHT COLUMN (RESULTS) --- */}
                            <div className="lg:col-span-7 flex flex-col bg-slate-100">
                                <div className="px-6 lg:px-8 py-4 flex items-center justify-between border-b bg-white">
                                    <div>
                                        <h3 className="text-xl font-bold text-slate-900 leading-none flex items-center gap-3">
                                            Resultado da Simulação
                                            <Sheet>
                                                <SheetTrigger asChild>
                                                    <Button variant="outline" size="sm" className="h-7 text-[10px] uppercase font-bold tracking-wider text-slate-500 bg-slate-50 hover:bg-slate-100 hover:text-slate-700">
                                                        <Settings2 className="w-3 h-3 mr-1" />
                                                        Premissas
                                                    </Button>
                                                </SheetTrigger>
                                                <SheetContent side="right" className="w-[90vw] sm:max-w-xl md:max-w-2xl overflow-y-auto">
                                                    <SheetHeader className="mb-6">
                                                        <SheetTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                                                            <Settings2 className="w-5 h-5 text-slate-500" />
                                                            Premissas da Simulação
                                                        </SheetTitle>
                                                        <SheetDescription>
                                                            Estes parâmetros baseiam o cálculo de todas as simulações e ficam salvos no banco.
                                                        </SheetDescription>
                                                    </SheetHeader>
                                                    
                                                    {/* Premissas Form */}
                                                    <div className="pb-8 space-y-4">
                                                        {/* Header com botão de Salvar */}
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-slate-50 border border-slate-200 p-5 rounded-3xl shadow-sm gap-3">
                                                            <div>
                                                                <div className="flex items-center gap-2">
                                                                    <h2 className="text-sm font-bold text-slate-800">Parâmetros de Importação</h2>
                                                                    <span className={cn(
                                                                        "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider",
                                                                        isDirty 
                                                                            ? "bg-amber-100 text-amber-800 border border-amber-200 animate-pulse" 
                                                                            : "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                                                    )}>
                                                                        {isDirty ? "Alterações pendentes" : "Sincronizado"}
                                                                    </span>
                                                                </div>
                                                                <p className="text-xs text-slate-500 mt-1">Estes valores serão salvos permanentemente no banco de dados para as próximas simulações.</p>
                                                            </div>
                                                            <Button 
                                                                onClick={handleSavePremissas} 
                                                                disabled={savingPremissas}
                                                                className={cn(
                                                                    "text-white font-bold text-xs uppercase tracking-wider rounded-2xl h-10 px-5 flex items-center gap-2 shadow-md shrink-0 transition-all duration-200 active:scale-98",
                                                                    isDirty 
                                                                        ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/10" 
                                                                        : "bg-slate-700 hover:bg-slate-800 shadow-slate-700/10"
                                                                )}
                                                            >
                                                                {savingPremissas ? (
                                                                    <>
                                                                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                                                                        Salvando...
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <Save className="w-4 h-4" />
                                                                        {isDirty ? "Salvar no Banco" : "Salvo"}
                                                                    </>
                                                                )}
                                                            </Button>
                                                        </div>

                                                        <div className="grid grid-cols-1 gap-6">
                                                            {/* 1. Origem */}
                                                            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                                                                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b pb-2 flex items-center gap-2">
                                                                    <Calculator className="w-4 h-4 text-slate-500" /> 1. Origem (Global)
                                                                </h3>
                                                                <div className="space-y-4">
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Taxa USD (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="0.01"
                                                                            value={premissas.exchange_rate} 
                                                                            onChange={val => updatePremissa('exchange_rate', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Frete Marítimo Global (USD)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="100"
                                                                            value={premissas.freight_value} 
                                                                            onChange={val => updatePremissa('freight_value', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Seguro Internacional Global (USD)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.insurance_value} 
                                                                            onChange={val => updatePremissa('insurance_value', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Acréscimo / THC (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.thc_value} 
                                                                            onChange={val => updatePremissa('thc_value', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* 2. Nacionalização */}
                                                            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                                                                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b pb-2 flex items-center gap-2">
                                                                    <Package className="w-4 h-4 text-slate-500" /> 2. Nacionalização
                                                                </h3>
                                                                <div className="space-y-4">
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Agente de Carga (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.freight_agent_fee} 
                                                                            onChange={val => updatePremissa('freight_agent_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Marinha Mercante (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.merchant_marine_tax} 
                                                                            onChange={val => updatePremissa('merchant_marine_tax', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Armazenagem (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.storage_fee} 
                                                                            onChange={val => updatePremissa('storage_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Taxa Siscomex (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.siscomex_value} 
                                                                            onChange={val => updatePremissa('siscomex_value', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Desembaraço / Despachante (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.customs_broker_fee} 
                                                                            onChange={val => updatePremissa('customs_broker_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Outras Despesas Aduaneiras (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.li_licensing_fee} 
                                                                            onChange={val => updatePremissa('li_licensing_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* 3. Outros Custos */}
                                                            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                                                                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-widest border-b pb-2 flex items-center gap-2">
                                                                    <DollarSign className="w-4 h-4 text-slate-500" /> 3. Outros Custos
                                                                </h3>
                                                                <div className="space-y-4">
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Recebimento Lisa (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.lisa_reception_fee} 
                                                                            onChange={val => updatePremissa('lisa_reception_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">ICMS Fixo (%)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="0.5"
                                                                            value={premissas.icms_fixed_cost} 
                                                                            onChange={val => updatePremissa('icms_fixed_cost', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Inspeção (USD)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.inspection_fee} 
                                                                            onChange={val => updatePremissa('inspection_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Assessoria (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="10"
                                                                            value={premissas.advisory_fee} 
                                                                            onChange={val => updatePremissa('advisory_fee', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-1.5">
                                                                        <Label className="text-xs font-bold text-slate-600">Transporte Nacional (R$)</Label>
                                                                        <QuickPurchaseInput 
                                                                            step="100"
                                                                            value={premissas.national_transport_cost} 
                                                                            onChange={val => updatePremissa('national_transport_cost', val)}
                                                                            className="bg-white h-9 text-sm font-semibold"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Bottom Save Panel */}
                                                        <div className="bg-slate-900 text-white rounded-3xl p-6 border border-slate-800 shadow-xl flex flex-col items-center justify-between gap-4 mt-6">
                                                            <div className="flex items-center gap-3 w-full">
                                                                <div className={cn(
                                                                    "p-3 rounded-2xl border transition-colors duration-300",
                                                                    isDirty 
                                                                        ? "bg-amber-500/10 border-amber-500/20 text-amber-400" 
                                                                        : "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                                                                )}>
                                                                    <Save className="w-5 h-5" />
                                                                </div>
                                                                <div>
                                                                    <h3 className="text-sm font-bold tracking-tight">Status da Sincronização</h3>
                                                                    <p className="text-xs text-slate-400 mt-0.5">
                                                                        {isDirty 
                                                                            ? "Existem alterações não salvas." 
                                                                            : "Premissas salvas no banco."}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                            <div className="flex items-center gap-4 w-full justify-end">
                                                                <Button 
                                                                    onClick={handleSavePremissas} 
                                                                    disabled={savingPremissas}
                                                                    className={cn(
                                                                        "w-full active:scale-98 transition-all duration-200 font-black text-xs uppercase tracking-widest rounded-2xl h-12 px-6 flex items-center justify-center gap-2 shadow-lg",
                                                                        isDirty 
                                                                            ? "bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/15" 
                                                                            : "bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-emerald-500/15"
                                                                    )}
                                                                >
                                                                    {savingPremissas ? (
                                                                        <>
                                                                            <span className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></span>
                                                                            Salvando...
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Save className="w-4 h-4" />
                                                                            Salvar no Banco
                                                                        </>
                                                                    )}
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </SheetContent>
                                            </Sheet>
                                        </h3>
                                        <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-3">
                                            <span>
                                                Volume Ocupado: <strong className="text-slate-800">{simData?.total_cbm?.toFixed(2) || 0} m³</strong> <span className="text-xs text-slate-400 font-normal ml-1">({Math.ceil((simData?.total_cbm || 0) / containerCapacity)} cont)</span>
                                            </span>
                                            <span>•</span>
                                            <span>
                                                Total FOB: <strong className="text-slate-800">USD {simData?.total_fob?.toFixed(2) || 0}</strong>
                                            </span>
                                        </p>
                                        <div className="mt-3 w-[250px] md:w-[350px]">
                                            <div className="flex justify-between text-[9px] font-bold text-slate-500 mb-1">
                                                <span>
                                                    {numContainers > 1
                                                        ? `OCUPAÇÃO DOS CONTAINERS (${numContainers}x ${selectedOption.label} - ${totalCapacity.toFixed(1)} m³)`
                                                        : `OCUPAÇÃO DO CONTAINER (${selectedOption.label} - ${containerCapacity} m³)`
                                                    }
                                                </span>
                                                <span>{((simData?.total_cbm || 0) / totalCapacity * 100).toFixed(1)}%</span>
                                            </div>
                                            <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                                <div 
                                                    className={cn(
                                                        "h-full transition-all duration-500 ease-out",
                                                        "bg-blue-600"
                                                    )}
                                                    style={{ width: `${((simData?.total_cbm || 0) / totalCapacity * 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    {isPending && (
                                        <div className="text-xs font-bold text-blue-600 animate-pulse flex items-center gap-1 bg-blue-50 px-3 py-1.5 rounded-full">
                                            <span className="w-2 h-2 rounded-full bg-blue-600 animate-bounce"></span> Calculando...
                                        </div>
                                    )}
                                </div>

                                <div className="p-6 lg:p-8 flex-1 overflow-y-auto space-y-6">
                                    {/* Summary Cards */}
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Custo Total de Importação</p>
                                            <p className="text-xl font-black text-slate-800 tabular-nums">
                                                R$ {simData?.total_import_cost?.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2}) || '0,00'}
                                            </p>
                                        </div>
                                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Impostos + Despesas</p>
                                            <p className="text-xl font-black text-slate-800 tabular-nums">
                                                R$ {simData?.total_taxes?.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2}) || '0,00'}
                                            </p>
                                        </div>
                                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                                            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Frete Estimado</p>
                                            <p className="text-xl font-black text-slate-800 tabular-nums">
                                                R$ {simData?.total_freight?.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2}) || '0,00'}
                                            </p>
                                        </div>
                                        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
                                            <p className="text-[10px] uppercase font-bold text-blue-100 mb-1">Custo Total Final</p>
                                            <p className="text-xl font-black tabular-nums">
                                                R$ {simData?.final_total_cost?.toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2}) || '0,00'}
                                            </p>
                                        </div>
                                    </div>

                                    <Separator className="bg-slate-300" />
                                    
                                    <h4 className="font-bold text-slate-700 flex items-center gap-2">
                                        <DollarSign className="w-5 h-5 text-emerald-500" />
                                        Detalhamento por Produto
                                    </h4>

                                    <div className="space-y-4">
                                        {simData?.items?.map((resItem) => {
                                            const margin = resItem.margin_no_difal || 0
                                            const marginPct = resItem.margin_no_difal_percent || 0
                                            const isProfitable = margin > 0

                                            return (
                                                <div key={resItem.id} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                                                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                                                        <div>
                                                            <div className="flex items-center gap-2">
                                                                <p className="font-bold text-slate-800">{resItem.product_name || 'Produto Sem Nome'}</p>
                                                                <ProductDetailsSheet item={resItem} />
                                                            </div>
                                                            <p className="text-[10px] text-slate-500 font-mono mt-0.5">NCM: {resItem.ncm_code || '---'}</p>
                                                        </div>
                                                        <div className="text-right">
                                                            <p className="text-xs text-slate-500">Custo Unitário</p>
                                                            <p className="font-black text-slate-900 text-lg">
                                                                R$ {resItem.unit_final_cost?.toFixed(2)}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase">Preço Venda</p>
                                                            <p className="font-bold text-blue-600">R$ {resItem.sale_price?.toFixed(2)}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase">Margem Contrib.</p>
                                                            <p className={cn(
                                                                "font-black",
                                                                isProfitable ? "text-emerald-600" : "text-rose-600"
                                                            )}>
                                                                R$ {margin.toFixed(2)}
                                                            </p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase">Margem (%)</p>
                                                            <div className="flex items-center gap-2">
                                                                <span className={cn(
                                                                    "font-black text-sm px-2 py-0.5 rounded",
                                                                    isProfitable ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                                                                )}>
                                                                    {(marginPct * 100).toFixed(2)}%
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase">II / IPI / PIS / COFINS</p>
                                                            <p className="text-xs font-medium text-slate-600 mt-1">
                                                                {(resItem.ii_tax_rate * 100).toFixed(0)}% / {(resItem.ipi_tax_rate * 100).toFixed(0)}% / {(resItem.pis_tax_rate * 100).toFixed(1)}% / {(resItem.cofins_tax_rate * 100).toFixed(1)}%
                                                            </p>
                                                        </div>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>

                                </div>
                            </div>

                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
