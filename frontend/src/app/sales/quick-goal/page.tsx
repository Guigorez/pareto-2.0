'use client'
 
import { useState, useMemo, useEffect, useRef } from "react"
import { subDays, format, startOfDay, endOfDay } from "date-fns"
import { ptBR } from "date-fns/locale"
import { DateRange } from "react-day-picker"

import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Calendar } from "@/components/ui/calendar"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import api from "@/services/api"
import { ProductChannelStats } from "@/types/dashboard"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"

import {
    AlertTriangle,
    TrendingUp,
    LineChart,
    ShoppingCart,
    ArrowUpRight,
    Store,
    ShoppingBag,
    Calculator,
    ChevronDown,
    Check,
    CalendarIcon,
    Package,
    History
} from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"
import { estimateMarketplaceTargetPrice, resolveMarketplaceCommission } from "@/lib/marketplace-rules"
import { getChannelBrand } from "@/components/modules/sales/product-panel/channelUtils"

interface QuickGoalInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
    value: number | "";
    onChange: (val: number | "") => void;
}

function QuickGoalInput({ value, onChange, placeholder = "0", ...props }: QuickGoalInputProps) {
    const [prevValue, setPrevValue] = useState(value);
    const [local, setLocal] = useState(value === "" ? "" : value.toString());

    if (value !== prevValue) {
        setPrevValue(value);
        if (value === "") {
            setLocal("");
        } else {
            const parsed = parseFloat(local.replace(',', '.'));
            const currentVal = isNaN(parsed) ? "" : parsed;
            if (currentVal !== value) {
                setLocal(value.toString());
            }
        }
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = e.target.value;
        setLocal(val);
        if (val === "") {
            onChange("");
        } else {
            const parsed = parseFloat(val.replace(',', '.'));
            onChange(isNaN(parsed) ? "" : parsed);
        }
    };

    const handleBlur = () => {
        if (local === "") {
            onChange("");
        } else {
            const parsed = parseFloat(local.replace(',', '.'));
            if (isNaN(parsed)) {
                setLocal("");
                onChange("");
            } else {
                setLocal(parsed.toString());
                onChange(parsed);
            }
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

export default function QuickSimulatorPage() {
    const [price, setPrice] = useState<number | "">("")
    const [volume, setVolume] = useState<number | "">("")
    const [cmv, setCmv] = useState<number | "">("")
    const [productName, setProductName] = useState("")
    const [selectedSku, setSelectedSku] = useState<string | null>(null)
    const [otherCosts, setOtherCosts] = useState<number | "">("")
    const [stock, setStock] = useState<number | null>(null)

    // Sales Analysis State
    const [date, setDate] = useState<DateRange | undefined>({
        from: subDays(new Date(), 7),
        to: new Date()
    })
    const [salesData, setSalesData] = useState<{ volume: number, revenue: number } | null>(null)
    const [isLoadingSales, setIsLoadingSales] = useState(false)

    const configs = useFinancialConfigs()
    const { marketplaceConfigs } = useMarketplaceConfigs()
    const { data: inventory = [], isLoading } = useInventory(200)
    const { data: catalogData = [] } = useProductProfileCatalog('', true)
    
    const taxCreditMap = useMemo(() => {
        const m: Record<string, number> = {}
        catalogData.forEach((item) => {
            if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
        })
        return m
    }, [catalogData])

    const taxCredit = useMemo(() => {
        if (!selectedSku) return 0
        const currentItem = inventory.find(i => i.material_id.toString() === selectedSku)
        const skuToLook = currentItem?.sku?.trim() || selectedSku
        return taxCreditMap[skuToLook] || 0
    }, [selectedSku, inventory, taxCreditMap])

    const [adsValue, setAdsValue] = useState<number | "">("")
    const [expandedMkt, setExpandedMkt] = useState<number | null>(null)
    const [suggestionMode, setSuggestionMode] = useState<'compare' | 'suggest'>('suggest')
    const [open, setOpen] = useState(false)
    const ref = useRef<HTMLDivElement>(null)
    const calendarRef = useRef<HTMLDivElement>(null)
    const [calendarOpen, setCalendarOpen] = useState(false)

    // Close dropdowns on click outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                setOpen(false)
            }
            if (calendarRef.current && !calendarRef.current.contains(event.target as Node)) {
                setCalendarOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    // Sync adsValue with config if available and not yet set
    useEffect(() => {
        if (configs.ads_percent !== 0 && (adsValue === 0 || adsValue === "")) {
            const currentPrice = price === "" ? 0 : price;
            setAdsValue(currentPrice * configs.ads_percent)
        }
    }, [configs.ads_percent, price, adsValue])

    // Fetch Last Sales Data
    useEffect(() => {
        const fetchRecentSales = async () => {
            if (!selectedSku || !date?.from || !date?.to) {
                setSalesData(null)
                return
            }

            setIsLoadingSales(true)
            try {
                const start = format(startOfDay(date.from), "yyyy-MM-dd")
                const end = format(endOfDay(date.to), "yyyy-MM-dd")
                const response = await api.get<ProductChannelStats[]>(`/sales/analytics/product/${selectedSku}/channels?start_date=${start}&end_date=${end}`)
                
                const totalVolume = response.data.reduce((acc, curr) => acc + (curr.items_sold || 0), 0)
                const totalRevenue = response.data.reduce((acc, curr) => acc + (curr.total_revenue || 0), 0)
                
                setSalesData({ volume: totalVolume, revenue: totalRevenue })
            } catch (err) {
                console.error("Error fetching recent sales:", err)
                setSalesData(null)
            } finally {
                setIsLoadingSales(false)
            }
        }

        fetchRecentSales()
    }, [selectedSku, date])

    // --- Mock Data: Context (Left Column) ---
    // In a generic simulator, these could also be editable, but we'll leave them as placeholders for the clone
    // --- DRE Logic (Right Column) ---
    const financial = useMemo(() => {
        const safePrice = price === "" ? 0 : price;
        const safeVolume = volume === "" ? 0 : volume;
        const safeCmv = cmv === "" ? 0 : cmv;
        const safeAdsValue = adsValue === "" ? 0 : adsValue;
        const safeOtherCosts = otherCosts === "" ? 0 : otherCosts;

        const taxPct = configs.tax_percent / 100
        const commissionPct = configs.commission_percent / 100
        const freightPct = configs.freight_percent / 100
        const logisticsVal = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
        
        // Unit values
        const unitTax = safePrice * taxPct
        const unitCommission = safePrice * commissionPct
        const unitFreight = safePrice * freightPct
        
        // Total values
        const totalRevenue = safePrice * safeVolume
        const totalCmv = safeCmv * safeVolume
        const totalTax = unitTax * safeVolume
        const totalCommission = unitCommission * safeVolume
        const totalFreight = unitFreight * safeVolume
        const totalLogistics = logisticsVal * safeVolume
        const totalAds = safeAdsValue // adsValue is already Total
        const totalOther = safeOtherCosts // otherCosts is already Total

        const totalTaxCredit = taxCredit * safeVolume
        const totalCosts = totalCmv + totalTax + totalCommission + totalFreight + totalLogistics + totalAds + totalOther
        const totalProfit = totalRevenue - totalCosts + totalTaxCredit
        const marginPct = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0

        return {
            totalRevenue,
            totalCmv,
            totalTax,
            totalCommission,
            totalFreight,
            totalLogistics,
            totalAds,
            totalOther,
            totalTaxCredit,
            totalProfit,
            marginPct,
            // Unit values for reference if needed
            unitProfit: (volume === "" ? 0 : volume) > 0 ? totalProfit / (volume === "" ? 0 : volume) : 0
        }
    }, [price, volume, cmv, configs, adsValue, otherCosts, taxCredit])

    const isProfitable = financial.totalProfit > 0

    return (
        <div className="min-h-[calc(100vh-64px)] bg-white dark:bg-[#000000] relative overflow-hidden -mx-4 sm:-mx-6 md:-mx-8 -mt-4 sm:-mt-6 md:-mt-8 p-4 sm:p-6 md:p-8">
            {/* Efeito de luz ambiente espelhado do Sandbox */}
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-white/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />
            
            <div className="max-w-6xl mx-auto py-8 px-4 space-y-6 relative z-10">

            <div className="bg-white dark:bg-[#0a0a0a] rounded-2xl shadow-xl border border-slate-200 dark:border-white/[0.08] overflow-hidden">
                <div className="grid grid-cols-12 items-stretch">

                    {/* --- LEFT COLUMN (CONTEXT & INPUTS) --- */}
                    <div className="col-span-12 md:col-span-5 bg-slate-50 dark:bg-[#050505]/80 border-r border-slate-200 dark:border-white/[0.08] p-6 lg:p-8 flex flex-col gap-6">

                        <div>
                            <Label className="text-[10px] uppercase tracking-widest font-bold text-slate-500 dark:text-white/50 mb-2 block">Parâmetros da Simulação</Label>
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label>Selecione o Produto</Label>
                                    <div className="relative" ref={ref}>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            aria-expanded={open}
                                            className="w-full justify-between bg-white dark:bg-[#0a0a0a] font-normal"
                                            disabled={isLoading}
                                            onClick={() => setOpen(!open)}
                                        >
                                            {productName
                                                ? productName
                                                : isLoading ? "Carregando..." : "Selecione um produto..."}
                                        </Button>

                                        {open && (
                                            <div className="absolute left-0 top-full z-[100] mt-1 w-full rounded-md border bg-popover p-0 shadow-md animate-in fade-in-0 zoom-in-95">
                                                <Command className="w-full">
                                                    <CommandInput placeholder="Buscar produto..." className="h-9" />
                                                    <CommandList className="max-h-[300px] overflow-y-auto">
                                                        <CommandEmpty>Nenhum produto encontrado.</CommandEmpty>
                                                        <CommandGroup>
                                                            {inventory.map((item) => (
                                                                <CommandItem
                                                                    key={item.material_id}
                                                                    value={`${item.product_name} ${item.sku || ""}`}
                                                                    onSelect={() => {
                                                                        const selectedName = item.product_name || "";
                                                                        setProductName(selectedName)
                                                                        setCmv(item.cost_price || 0)
                                                                        
                                                                        // Fix: Use material_id instead of SKU.
                                                                        setSelectedSku(item.material_id.toString())
                                                                        setStock(item.quantity)
                                                                        
                                                                        setOpen(false)
                                                                    }}
                                                                >
                                                                    <div className="flex items-center w-full">
                                                                        <Check
                                                                            className={cn(
                                                                                "mr-2 h-4 w-4 shrink-0",
                                                                                productName === item.product_name ? "opacity-100" : "opacity-0"
                                                                            )}
                                                                        />
                                                                        <div className="flex flex-col min-w-0">
                                                                            <span className="font-medium truncate">
                                                                                {item.product_name || `Produto ${item.material_id}`}
                                                                            </span>
                                                                            {item.sku && (
                                                                                <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-tight">
                                                                                    SKU: {item.sku}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <QuickGoalInput
                                            value={volume}
                                            onChange={setVolume}
                                            className="bg-white dark:bg-[#0a0a0a]"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Custo do Produto (CMV)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500 dark:text-white/50 text-xs">R$</span>
                                            <QuickGoalInput
                                                step="0.10"
                                                value={cmv}
                                                onChange={setCmv}
                                                className="pl-9 bg-white dark:bg-[#0a0a0a]"
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label>Investimento ADS (Total)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500 dark:text-white/50 text-xs">R$</span>
                                            <QuickGoalInput
                                                step="0.10"
                                                value={adsValue}
                                                onChange={setAdsValue}
                                                className="pl-9 bg-white dark:bg-[#0a0a0a]"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Outros Custos (Total)</Label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-2.5 text-slate-500 dark:text-white/50 text-xs">R$</span>
                                            <QuickGoalInput
                                                step="0.10"
                                                value={otherCosts}
                                                onChange={setOtherCosts}
                                                className="pl-9 bg-white dark:bg-[#0a0a0a]"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <Separator className="bg-slate-200" />

                            {/* Histórico de Vendas */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-[10px] font-bold text-slate-400 dark:text-white/40 uppercase tracking-widest flex items-center gap-2">
                                        <History className="w-3 h-3" />
                                        Histórico de Vendas
                                    </h4>

                                    <div className="relative" ref={calendarRef}>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 px-2 text-[9px] font-bold bg-white dark:bg-[#0a0a0a] border-slate-200 dark:border-white/[0.08] text-slate-600 dark:text-white/60 hover:text-blue-600"
                                            onClick={() => setCalendarOpen(!calendarOpen)}
                                        >
                                            <CalendarIcon className="mr-1 h-3 w-3" />
                                            {date?.from ? (
                                                date.to ? (
                                                    <>
                                                        {format(date.from, "dd/MM", { locale: ptBR })} - {format(date.to, "dd/MM", { locale: ptBR })}
                                                    </>
                                                ) : (
                                                    format(date.from, "dd/MM", { locale: ptBR })
                                                )
                                            ) : (
                                                "Filtrar"
                                            )}
                                        </Button>

                                        {calendarOpen && (
                                            <div className="absolute right-0 top-full z-[100] mt-1 w-auto p-0 rounded-md border bg-popover shadow-md animate-in fade-in-0 zoom-in-95">
                                                <Calendar
                                                    initialFocus
                                                    mode="range"
                                                    defaultMonth={date?.from}
                                                    selected={date}
                                                    onSelect={(val) => {
                                                        setDate(val)
                                                        // We don't necessarily close on select for range calendars
                                                        // but usually people close it manually or click outside
                                                    }}
                                                    numberOfMonths={1}
                                                    locale={ptBR}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                    <div className="bg-white dark:bg-[#0a0a0a] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04] shadow-sm transition-all hover:border-blue-100">
                                        <p className="text-[9px] text-slate-400 dark:text-white/40 uppercase font-bold mb-1 flex items-center gap-1">
                                            <Package className="w-2.5 h-2.5" /> Saldo em Estoque
                                        </p>
                                        <p className={cn(
                                            "font-mono font-bold text-lg tabular-nums tracking-tight",
                                            stock !== null && stock <= 0 ? "text-rose-600" : "text-slate-800 dark:text-white/90"
                                        )}>
                                            {stock !== null ? stock : "--"} <span className="text-[10px] font-normal text-slate-400 dark:text-white/40">un</span>
                                        </p>
                                    </div>
                                    <div className="bg-white dark:bg-[#0a0a0a] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04] shadow-sm transition-all hover:border-blue-100">
                                        <p className="text-[9px] text-slate-400 dark:text-white/40 uppercase font-bold mb-1 flex items-center gap-1">
                                            <History className="w-2.5 h-2.5" /> Vol. Vendido
                                        </p>
                                        {isLoadingSales ? (
                                            <div className="h-5 w-12 animate-pulse bg-slate-100 dark:bg-white/[0.04] rounded" />
                                        ) : (
                                            <p className="font-black text-slate-800 dark:text-white/90 text-base">
                                                {salesData?.volume || 0} <span className="text-[10px] font-normal text-slate-400 dark:text-white/40">un</span>
                                            </p>
                                        )}
                                    </div>
                                    <div className="bg-white dark:bg-[#0a0a0a] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04] shadow-sm transition-all hover:border-blue-100">
                                        <p className="text-[9px] text-slate-400 dark:text-white/40 uppercase font-bold mb-1 flex items-center gap-1">
                                            <ArrowUpRight className="w-2.5 h-2.5" /> Ticket Médio
                                        </p>
                                        {isLoadingSales ? (
                                            <div className="h-5 w-12 animate-pulse bg-slate-100 dark:bg-white/[0.04] rounded" />
                                        ) : (
                                            <p className="font-black text-slate-800 dark:text-white/90 text-base">
                                                R$ {(salesData?.volume && salesData.volume > 0 ? (salesData.revenue / salesData.volume) : 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        )}
                                    </div>
                                    <div className="bg-white dark:bg-[#0a0a0a] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04] shadow-sm transition-all hover:border-emerald-100">
                                        <p className="text-[9px] text-slate-400 dark:text-white/40 uppercase font-bold mb-1 flex items-center gap-1">
                                            <TrendingUp className="w-2.5 h-2.5" /> Receita
                                        </p>
                                        {isLoadingSales ? (
                                            <div className="h-5 w-20 animate-pulse bg-slate-100 dark:bg-white/[0.04] rounded" />
                                        ) : (
                                            <p className="font-black text-slate-800 dark:text-white/90 text-base text-emerald-600">
                                                R$ {salesData?.revenue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Marketplace Suggestions */}
                            <div className="space-y-3 mt-auto">
                                <h4 className="text-[10px] font-bold text-slate-400 dark:text-white/40 uppercase tracking-widest flex items-center gap-2">
                                    <Store className="w-3 h-3" />
                                    Sugestão Marketplaces
                                </h4>
                                <div className="flex bg-slate-100 dark:bg-white/[0.04] p-1 rounded-md mb-2">
                                    <button
                                        onClick={() => setSuggestionMode('suggest')}
                                        className={cn(
                                            "flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm transition-all",
                                            suggestionMode === 'suggest' ? "bg-white dark:bg-[#0a0a0a] text-blue-600 shadow-sm" : "text-slate-500 dark:text-white/50 hover:text-slate-700 dark:text-white/80"
                                        )}
                                    >
                                        Manter Margem
                                    </button>
                                    <button
                                        onClick={() => setSuggestionMode('compare')}
                                        className={cn(
                                            "flex-1 text-[10px] font-bold uppercase tracking-wider py-1.5 rounded-sm transition-all",
                                            suggestionMode === 'compare' ? "bg-white dark:bg-[#0a0a0a] text-blue-600 shadow-sm" : "text-slate-500 dark:text-white/50 hover:text-slate-700 dark:text-white/80"
                                        )}
                                    >
                                        Comparar
                                    </button>
                                </div>
                                <div className="bg-white dark:bg-[#0a0a0a] rounded-lg border border-slate-100 dark:border-white/[0.04] shadow-sm overflow-hidden flex flex-col gap-0.5">
                                    {[
                                        { name: 'Shopee', multiplier: 1.18, key: 'SHOPEE' },
                                        { name: 'Mercado Livre', multiplier: 1.16, key: 'ML' },
                                        { name: 'Magalu', multiplier: 1.15, key: 'MAGALU' },
                                        { name: 'Amazon', multiplier: 1.12, key: 'AMAZON' },
                                    ].map((mkt, idx) => {
                                        const brand = getChannelBrand(mkt.name)
                                        // Get marketplace specific rates if available
                                        const mktConfig = marketplaceConfigs[mkt.key] || {}

                                        const safePrice = price === "" ? 0 : price;
                                        const safeVolume = volume === "" ? 0 : volume;
                                        const safeCmv = cmv === "" ? 0 : cmv;
                                        const safeAdsValue = adsValue === "" ? 0 : adsValue;
                                        const safeOtherCosts = otherCosts === "" ? 0 : otherCosts;

                                        const resolvedCommission = resolveMarketplaceCommission(
                                            safePrice,
                                            mktConfig,
                                            configs.commission_percent
                                        )
                                        const mktCommissionRate = resolvedCommission.commissionPercent / 100
                                        const mktFreightRate = (mktConfig.freight ?? configs.freight_percent) / 100
                                        const taxRate = configs.tax_percent / 100
                                        const mktPixRate = resolvedCommission.pixSubsidyPercent / 100
                                        const unitLogistics = (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)
                                         const unitAds = safeVolume > 0 ? safeAdsValue / safeVolume : 0
                                         const unitOther = safeVolume > 0 ? safeOtherCosts / safeVolume : 0
                                         const fixedUnitCosts = safeCmv + unitOther - taxCredit

                                        let mktPrice = 0
                                        let mktProfit = 0
                                        let mktMarginPct = 0
                                        let mktCommission = 0
                                        let mktFreight = 0
                                        const mktLogistics = unitLogistics
                                        let mktTax = 0
                                        let mktAds = mktPrice * (financial.totalRevenue > 0 ? safeAdsValue / financial.totalRevenue : 0)
                                        let mktPixSubsidy = 0

                                        if (suggestionMode === 'compare') {
                                            mktPrice = safePrice
                                            mktCommission = resolvedCommission.commissionAmount
                                            mktFreight = mktPrice * mktFreightRate
                                            mktTax = mktPrice * taxRate
                                            mktAds = mktPrice * (financial.totalRevenue > 0 ? safeAdsValue / financial.totalRevenue : 0)
                                            mktPixSubsidy = resolvedCommission.pixSubsidyAmount
                                            mktProfit = mktPrice - mktCommission - mktFreight - mktLogistics - mktTax - mktAds - mktPixSubsidy - fixedUnitCosts
                                            mktMarginPct = mktPrice > 0 ? (mktProfit / mktPrice) * 100 : 0
                                        } else {
                                            const targetMarginPct = financial.marginPct / 100
                                            const totalVariableRates = mktCommissionRate + mktFreightRate + taxRate + mktPixRate + targetMarginPct

                                            if (totalVariableRates >= 1) {
                                                // Handle edge case where cost is 100% or more
                                                mktPrice = (fixedUnitCosts + unitLogistics) > 0 ? (fixedUnitCosts + unitLogistics) * 2 : safePrice // Fallback
                                                mktProfit = 0
                                                mktMarginPct = 0
                                                const fallbackResolvedCommission = resolveMarketplaceCommission(
                                                    mktPrice,
                                                    mktConfig,
                                                    configs.commission_percent
                                                )
                                                mktCommission = fallbackResolvedCommission.commissionAmount
                                                mktFreight = mktPrice * mktFreightRate
                                                mktTax = mktPrice * taxRate
                                                mktAds = mktPrice * (financial.totalRevenue > 0 ? safeAdsValue / financial.totalRevenue : 0)
                                                mktPixSubsidy = fallbackResolvedCommission.pixSubsidyAmount
                                            } else {
                                                mktPrice = estimateMarketplaceTargetPrice({
                                                    seedPrice: safePrice,
                                                    fixedUnitCosts: fixedUnitCosts + unitLogistics,
                                                    freightRate: mktFreightRate,
                                                    taxRate,
                                                    logisticsRate: 0,
                                                    adsRate: (financial.totalRevenue > 0 ? safeAdsValue / financial.totalRevenue : 0),
                                                    targetMarginPct,
                                                    marketplaceConfig: mktConfig,
                                                    fallbackCommissionPercent: configs.commission_percent,
                                                })
                                                const pricedResolvedCommission = resolveMarketplaceCommission(
                                                    mktPrice,
                                                    mktConfig,
                                                    configs.commission_percent
                                                )
                                                mktCommission = pricedResolvedCommission.commissionAmount
                                                mktFreight = mktPrice * mktFreightRate
                                                mktTax = mktPrice * taxRate
                                                mktAds = mktPrice * (financial.totalRevenue > 0 ? safeAdsValue / financial.totalRevenue : 0)
                                                mktPixSubsidy = pricedResolvedCommission.pixSubsidyAmount
                                                mktProfit = mktPrice - mktCommission - mktFreight - mktLogistics - mktTax - mktAds - mktPixSubsidy - fixedUnitCosts
                                                mktMarginPct = financial.marginPct
                                            }
                                        }

                                        const mktIsProfitable = mktProfit > 0
                                        const isExpanded = expandedMkt === idx

                                        const rawCommission = mktCommission
                                        const rawFreight = mktFreight
                                        const rawTax = mktTax
                                        const rawPixSubsidy = mktPixSubsidy

                                        return (
                                            <div key={idx} className="flex flex-col mb-1 rounded-md overflow-hidden border border-slate-100 dark:border-white/[0.04] shadow-sm">
                                                <div className="relative">
                                                    <div 
                                                        className="absolute inset-0 pointer-events-none" 
                                                        style={{ backgroundColor: brand.hex }} 
                                                    />
                                                    <button
                                                        onClick={() => setExpandedMkt(isExpanded ? null : idx)}
                                                        className="w-full flex justify-between items-center px-3 py-2 outline-none relative z-10"
                                                    >
                                                    <div className="flex items-center">
                                                        {brand.logo ? (
                                                            <img
                                                                src={brand.logo}
                                                                alt={brand.fallbackName}
                                                                className="h-[18px] w-auto object-contain drop-shadow-sm"
                                                            />
                                                        ) : (
                                                            <span className={cn(
                                                                "font-black tracking-[0.2em] uppercase",
                                                                brand.textOnBg === "light" ? "text-white" : "text-black"
                                                            )}>
                                                                {brand.fallbackName}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className={cn(
                                                            "font-mono text-[13px] font-bold tabular-nums",
                                                            brand.textOnBg === "light" ? "text-white" : "text-black"
                                                        )}>
                                                            R$ {mktPrice.toFixed(2)}
                                                        </span>
                                                        <ChevronDown className={cn(
                                                            "w-3.5 h-3.5 transition-transform duration-300", 
                                                            isExpanded && "rotate-180",
                                                            brand.textOnBg === "light" ? "text-white/80" : "text-black/50"
                                                        )} />
                                                    </div>
                                                </button>
                                                </div>

                                                <AnimatePresence>
                                                    {isExpanded && (
                                                        <motion.div
                                                            initial={{ height: 0, opacity: 0 }}
                                                            animate={{ height: 'auto', opacity: 1 }}
                                                            exit={{ height: 0, opacity: 0 }}
                                                            transition={{ duration: 0.3, ease: 'easeInOut' }}
                                                            className="overflow-hidden bg-white dark:bg-[#0a0a0a]"
                                                        >
                                                            <div className="p-3 pt-0 space-y-1.5 border-t border-slate-100 dark:border-white/[0.04]/50">
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50">
                                                                    <span>Receita Bruta ({mkt.name})</span>
                                                                    <span className="font-medium text-slate-700 dark:text-white/80">R$ {mktPrice.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                    <span>(-) Comissão ({ (mktCommissionRate * 100).toFixed(1) }%)</span>
                                                                    <span>R$ {rawCommission.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                    <span>(-) Frete ({ (mktFreightRate * 100).toFixed(1) }%)</span>
                                                                    <span>R$ {rawFreight.toFixed(2)}</span>
                                                                </div>
                                                                 <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                     <span>(-) Logística (Fixo)</span>
                                                                     <span>R$ {mktLogistics.toFixed(2)}</span>
                                                                 </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                    <span>(-) Impostos ({ (configs.tax_percent).toFixed(2) }%)</span>
                                                                    <span>R$ {rawTax.toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                    <span>(-) CMV (Custo Produto)</span>
                                                                    <span>R$ {(typeof cmv === "number" ? cmv : 0).toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                    <span>(-) ADS (Valor Absoluto)</span>
                                                                    <span>R$ {mktAds.toFixed(2)}</span>
                                                                </div>
                                                                {rawPixSubsidy > 0 && (
                                                                    <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                        <span>(-) Subsídio Pix ({resolvedCommission.pixSubsidyPercent.toFixed(1)}%)</span>
                                                                        <span>R$ {rawPixSubsidy.toFixed(2)}</span>
                                                                    </div>
                                                                )}
                                                                <div className="flex justify-between items-center text-[10px] text-slate-500 dark:text-white/50/80 italic">
                                                                    <span>(-) Outros Custos</span>
                                                                    <span>R$ {(typeof otherCosts === "number" ? otherCosts : 0).toFixed(2)}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center text-[10px] text-blue-600/80 italic font-medium">
                                                                    <span>(+) Crédito ICMS (Unitário)</span>
                                                                    <span>R$ {taxCredit.toFixed(2)}</span>
                                                                </div>
                                                                <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-white/[0.08] flex justify-between items-center">
                                                                    <span className="font-bold text-[10px] text-slate-600 dark:text-white/60">Margem Líquida</span>
                                                                    <span className={cn(
                                                                        "font-black text-[11px]",
                                                                        mktIsProfitable ? "text-emerald-600" : "text-red-600"
                                                                    )}>
                                                                        R$ {mktProfit.toFixed(2)} ({mktMarginPct.toFixed(1)}%)
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>

                    <div className="col-span-12 md:col-span-7 flex flex-col bg-white dark:bg-[#0a0a0a]">

                        {/* Header Compacto */}
                        <div className={cn(
                            "px-6 lg:px-8 py-4 flex items-center justify-between border-b transition-colors duration-300",
                            isProfitable ? "bg-white dark:bg-[#0a0a0a] border-slate-100 dark:border-white/[0.04]" : "bg-red-50/30 border-red-100"
                        )}>
                            <div>
                                <h3 className="text-xl font-mono font-mono font-bold text-slate-900 dark:text-[#ededed] tabular-nums leading-none">
                                    Simulador DRE (Total)
                                </h3>
                                <p className="text-xs text-muted-foreground mt-1.5">
                                    Simulando: <span className="font-medium text-slate-700 dark:text-white/80">{productName}</span>
                                    <span className="mx-2">•</span>
                                    Volume projetado: <span className="font-medium text-slate-700 dark:text-white/80">{volume} un</span>
                                </p>
                            </div>
                            <div className={cn(
                                "flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-black tracking-tight transition-colors shadow-sm",
                                isProfitable ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"
                            )}>
                                {isProfitable ? "LUCRO" : "PREJUÍZO"}
                            </div>
                        </div>

                        <div className="p-6 lg:p-8 flex-1 space-y-8">

                            {/* Input de Preço */}
                            <div className="flex items-end gap-6 bg-slate-50 dark:bg-[#050505]/50 p-5 rounded-xl border border-slate-100 dark:border-white/[0.04] shadow-inner">
                                <div className="flex-1 space-y-1.5">
                                    <Label className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">Qual Preço você quer praticar?</Label>
                                    <div className="relative group">
                                        <span className="absolute left-4 top-3 text-slate-400 dark:text-white/40 font-bold text-lg group-focus-within:text-blue-600 transition-colors">R$</span>
                                        <QuickGoalInput
                                            className="pl-12 h-14 text-4xl font-mono font-bold text-[#0070f3] tabular-nums tracking-tighter border-slate-200 dark:border-white/[0.08] focus-visible:ring-blue-500 bg-white dark:bg-[#0a0a0a] transition-all shadow-sm"
                                             value={price}
                                             onChange={setPrice}
                                            step="0.10"
                                        />
                                    </div>
                                </div>
                                <div className="text-right pb-1">
                                    <p className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Margem Líquida</p>
                                    <div className={cn(
                                        "text-5xl font-mono font-bold tracking-tighter tabular-nums tabular-nums drop-shadow-sm",
                                        isProfitable ? "text-emerald-500" : "text-red-500"
                                    )}>
                                        {financial.marginPct.toFixed(1)}%
                                    </div>
                                </div>
                            </div>

                            {/* DRE Lista */}
                            <div className="space-y-4">
                                <div className="flex justify-between items-baseline text-sm pb-2 border-b border-dashed border-slate-200 dark:border-white/[0.08]">
                                    <span className="text-slate-500 dark:text-white/50 font-medium tracking-tight">Receita Bruta Total ({volume} un)</span>
                                    <span className="font-mono font-mono font-bold text-slate-900 dark:text-[#ededed] tabular-nums">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</span>
                                </div>

                                <div className="space-y-2.5 pl-4 border-l-2 border-slate-100 dark:border-white/[0.04] text-sm">
                                    {[
                                        { label: `(-) Comissão (${(configs.commission_percent || 0).toFixed(1)}%)`, value: financial.totalCommission },
                                        { label: `(-) Frete (${(configs.freight_percent || 0).toFixed(1)}%)`, value: financial.totalFreight },
                                        { label: `(-) ADS Total (Investimento)`, value: financial.totalAds },
                                        { label: `(-) Logística (Fixo)`, value: financial.totalLogistics },
                                        { label: "(-) CMV Total (Custo Produto)", value: financial.totalCmv },
                                        { label: `(-) Impostos (${(configs.tax_percent || 0).toFixed(2)}%)`, value: financial.totalTax },
                                        { label: "(-) Outros Custos Totais", value: financial.totalOther },
                                    ].map((item, idx) => (
                                        <div key={idx} className="flex justify-between group">
                                            <span className="text-slate-500 dark:text-white/50 group-hover:text-slate-900 dark:text-[#ededed] transition-colors">{item.label}</span>
                                            <span className="text-red-500 font-mono font-medium tabular-nums tabular-nums group-hover:bg-red-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.value)}
                                            </span>
                                        </div>
                                    ))}
                                        <div className="flex justify-between group">
                                            <span className="text-blue-600 group-hover:text-blue-700 transition-colors font-medium">(+) Crédito ICMS Total</span>
                                            <span className="text-blue-600 font-mono font-medium tabular-nums group-hover:bg-blue-50 px-1 rounded transition-colors text-right">
                                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalTaxCredit)}
                                            </span>
                                        </div>
                                </div>


                            </div>

                        </div>

                        {/* Footer (Faturamento Geral) */}
                        <div className="p-6 lg:p-8 bg-slate-50 dark:bg-[#050505]/50 border-t flex justify-between items-center mt-auto">
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/50 font-medium">Você simulou um faturamento total de:</p>
                                <p className="text-3xl font-mono font-mono font-bold text-slate-900 dark:text-[#ededed] tabular-nums tracking-tighter mt-1">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalRevenue)}</p>
                                <p className="text-[10px] text-muted-foreground mt-0.5">Vendendo {volume === "" ? 0 : volume} unidades a R$ {(typeof price === "number" ? price : 0).toFixed(2)}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/50 font-medium text-right">Lucro Total Estimado:</p>
                                <p className={cn(
                                    "text-3xl font-mono font-bold mt-1 text-right tabular-nums tracking-tighter",
                                    isProfitable ? "text-emerald-600" : "text-red-600"
                                )}>
                                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(financial.totalProfit)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        </div>
    )
}