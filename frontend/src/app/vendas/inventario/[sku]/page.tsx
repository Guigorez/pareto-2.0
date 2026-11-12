"use client"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useMemo } from 'react'
import Image from 'next/image'
import { 
    Pencil, 
    ChevronLeft,
    ChevronRight,
    PlusCircle, 
    Calculator,
    ArrowDownRight,
    ArrowUpRight,
    FileText,
    CheckCircle2,
    X,
    TrendingUp,
    Save,
    Plus,
    AlertCircle
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
    InventoryHistorySnapshot,
    ProductProfileCatalogItem,
    useCreateInventoryEntry,
    useInventoryHistory,
    useProductDetail,
    useUpsertProductProfile,
} from '@/hooks/use-product-profile'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { DataTablePagination } from '@/components/ui/pagination'
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'
import { EmptyState } from '@/components/ui/empty-state'
import { ProductDescriptionEditor } from '@/components/modules/inventory/ProductDescriptionEditor'
import { toast } from 'sonner'

const parseNum = (val: string | number | null | undefined) => parseFloat(String(val ?? '').replace(',', '.')) || 0
const parseFormNum = (value: string, fallback: number) => value.trim() === '' ? fallback : parseNum(value)

interface ProductFormData {
    displayName: string
    imageUrl: string
    supplierName: string
    supplierLeadTime: string
    ncm: string
    ean: string
    taxCredit: string
    costPrice: string
    lengthCm: string
    widthCm: string
    heightCm: string
    weightKg: string
    qcScore: string
    qcProblems: string
    storageRate: string
    unitsPerPallet: string
    notes: string
}

interface KardexRow {
    id: string
    date: string
    type: 'IN' | 'OUT'
    doc: string
    qty: number
    balance: number
}

const profileToFormData = (profile: ProductProfileCatalogItem): ProductFormData => ({
    displayName: profile.display_name || profile.erp_name || '',
    imageUrl: profile.image_url || '',
    supplierName: profile.supplier_name || '',
    supplierLeadTime: profile.supplier_lead_time != null ? String(profile.supplier_lead_time) : '',
    ncm: profile.ncm || '',
    ean: profile.ean || '',
    taxCredit: profile.tax_credit != null ? String(profile.tax_credit) : '0.00',
    costPrice: profile.cost_price != null ? String(profile.cost_price) : '0.00',
    lengthCm: profile.length_cm != null ? String(profile.length_cm) : '',
    widthCm: profile.width_cm != null ? String(profile.width_cm) : '',
    heightCm: profile.height_cm != null ? String(profile.height_cm) : '',
    weightKg: profile.weight_kg != null ? String(profile.weight_kg) : '',
    qcScore: profile.qc_score != null ? String(profile.qc_score) : '',
    qcProblems: profile.qc_problems || '',
    storageRate: profile.storage_cost_m2 != null ? String(profile.storage_cost_m2) : '',
    unitsPerPallet: profile.units_per_pallet != null ? String(profile.units_per_pallet) : '',
    notes: profile.notes || '',
})

export default function ProductDetailPage({ params }: { params: Promise<{ sku: string }> }) {
    const { sku } = React.use(params)

    const { data: realProfile, dataUpdatedAt, isLoading: isLoadingProfile, isError } = useProductDetail(sku)

    if (isLoadingProfile) {
        return (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-muted-foreground">
                <Spinner size="lg" variant="primary" />
                <span className="text-sm">Carregando ficha do produto...</span>
            </div>
        )
    }

    if (isError || !realProfile) {
        return (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-7 w-7" />
                <span className="text-sm">Não foi possível carregar este produto.</span>
            </div>
        )
    }

    return <ProductDetailContent key={`${sku}:${dataUpdatedAt}`} sku={sku} realProfile={realProfile} />
}

function ProductDetailContent({
    sku,
    realProfile,
}: {
    sku: string
    realProfile: ProductProfileCatalogItem
}) {
    const { mutate: upsertProfile, isPending: isSavingProfile } = useUpsertProductProfile()
    const { mutate: createInventoryEntry, isPending: isCreatingInventoryEntry } = useCreateInventoryEntry()
    const { data: historyData } = useInventoryHistory(sku)

    const [kardexPage, setKardexPage] = useState(1)
    const [kardexPageSize, setKardexPageSize] = useState(10)
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
    const [modalStep, setModalStep] = useState(0) // 0: Closed, 1: Form, 2: CMV, 3: Success

    // Gallery state
    const [activeImageIndex, setActiveImageIndex] = useState(0)
    const [isAddPhotoOpen, setIsAddPhotoOpen] = useState(false)
    const [newPhotoUrl, setNewPhotoUrl] = useState('')

    // Form edit states
    const [formData, setFormData] = useState<ProductFormData>(() => profileToFormData(realProfile))

    // Transform snapshots into real Kardex movements
    const kardexList = useMemo<KardexRow[]>(() => {
        if (!historyData || historyData.length === 0) {
            return realProfile.quantity != null
                ? [{
                    id: 'init-real',
                    date: new Date().toLocaleDateString('pt-BR'),
                    doc: 'Saldo Atual Consolidado',
                    type: 'IN',
                    qty: realProfile.quantity,
                    balance: realProfile.quantity,
                }]
                : []
        }

        const sorted = [...historyData].sort(
            (a, b) => new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime(),
        )
        const processedRows: KardexRow[] = []
        let prevQty: number | null = null

        sorted.forEach((snap: InventoryHistorySnapshot, index) => {
            const formattedDate = new Date(`${snap.snapshot_date}T12:00:00`).toLocaleDateString('pt-BR')

            if (index === 0) {
                prevQty = snap.quantity
                processedRows.push({
                    id: `init-${snap.id}`,
                    date: formattedDate,
                    type: 'IN',
                    doc: 'Saldo Inicial Consolidado',
                    qty: snap.quantity,
                    balance: snap.quantity,
                })
                return
            }

            const diff = snap.quantity - (prevQty ?? snap.quantity)
            if (diff > 0) {
                processedRows.push({
                    id: `in-${snap.id}`,
                    date: formattedDate,
                    type: 'IN',
                    doc: 'Entrada / Reposição de Estoque',
                    qty: diff,
                    balance: snap.quantity,
                })
            } else if (diff < 0) {
                processedRows.push({
                    id: `out-${snap.id}`,
                    date: formattedDate,
                    type: 'OUT',
                    doc: 'Saída de Vendas / Baixa',
                    qty: diff,
                    balance: snap.quantity,
                })
            }

            prevQty = snap.quantity
        })

        return processedRows.reverse()
    }, [historyData, realProfile.quantity])

    // Kardex Pagination
    const kardexStartIndex = (kardexPage - 1) * kardexPageSize
    const paginatedKardex = useMemo(() => {
        return kardexList.slice(kardexStartIndex, kardexStartIndex + kardexPageSize)
    }, [kardexList, kardexStartIndex, kardexPageSize])

    // Constantes de Armazenagem por Palete Padrão (1.2m x 1.0m x 1.5m)
    // 1 Palete = 1.8 m³ de volume útil e ocupa 1.2 m² de área no chão
    const PALLET_WIDTH_M = 1.2
    const PALLET_LENGTH_M = 1.0
    const PALLET_HEIGHT_M = 1.5
    const PALLET_CBM = PALLET_WIDTH_M * PALLET_LENGTH_M * PALLET_HEIGHT_M // 1.8 m³
    const PALLET_FLOOR_AREA_M2 = PALLET_WIDTH_M * PALLET_LENGTH_M // 1.2 m²
    // Taxa padrão quinzenal de R$ 20.93511 / m² -> R$ 41.87022 / m² / mês
    const DEFAULT_STORAGE_RATE_M2 = 41.87022

    // Calculations
    const currentStock = realProfile?.quantity != null ? realProfile.quantity : (kardexList[0]?.balance || 0)
    const costPriceNum = parseFormNum(formData.costPrice, realProfile?.cost_price || 0)
    const taxCreditNum = parseFormNum(formData.taxCredit, realProfile?.tax_credit || 0)
    const lengthNum = parseFormNum(formData.lengthCm, realProfile?.length_cm || 0)
    const widthNum = parseFormNum(formData.widthCm, realProfile?.width_cm || 0)
    const heightNum = parseFormNum(formData.heightCm, realProfile?.height_cm || 0)
    const weightNum = parseFormNum(formData.weightKg, realProfile?.weight_kg || 0)

    // Volume unitário do produto em m³ (CBM)
    const unitVolumeM3Num = (lengthNum > 0 && widthNum > 0 && heightNum > 0)
        ? (lengthNum * widthNum * heightNum) / 1000000
        : 0
    const volumeM3 = unitVolumeM3Num > 0 ? unitVolumeM3Num.toFixed(4) : '0.0000'

    // Taxa de armazenagem mensal por m² (se o usuário informou um valor customizado, usamos ele; se não, usamos a taxa padrão de R$ 41.87/m²)
    const userStorageRate = parseFormNum(formData.storageRate, realProfile?.storage_cost_m2 || 0)
    const storageRateNum = userStorageRate > 0 ? userStorageRate : DEFAULT_STORAGE_RATE_M2

    // Custo mensal de armazenar 1 palete no armazém = Área no chão (1.2 m²) × Taxa mensal por m²
    const palletMonthlyCost = PALLET_FLOOR_AREA_M2 * storageRateNum // Ex: 1.2 * 41.87022 = R$ 50.244

    // Capacidade de unidades por palete
    // Se o usuário preencheu unitsPerPallet, usamos o valor manual; caso contrário, calculamos pela capacidade volumétrica do palete (1.8 m³ / volume do produto)
    const manualUnitsPerPallet = parseFormNum(formData.unitsPerPallet, realProfile?.units_per_pallet || 0)
    const calculatedUnitsPerPallet = unitVolumeM3Num > 0 ? Math.floor(PALLET_CBM / unitVolumeM3Num) : 0
    const effectiveUnitsPerPallet = manualUnitsPerPallet > 0 ? manualUnitsPerPallet : calculatedUnitsPerPallet

    // Custo estimado por unidade / mês:
    // Custo do Palete Mês / Unidades por Palete
    const estimatedMonthlyStorageCostNum = effectiveUnitsPerPallet > 0
        ? (palletMonthlyCost / effectiveUnitsPerPallet)
        : (unitVolumeM3Num > 0 ? (unitVolumeM3Num / PALLET_CBM) * palletMonthlyCost : 0)

    const estimatedMonthlyStorageCost = estimatedMonthlyStorageCostNum > 0
        ? estimatedMonthlyStorageCostNum.toFixed(2)
        : '0.00'

    // Gallery images — dynamic list with max 4 photos
    const imageList: string[] = useMemo(() => {
        const raw = formData.imageUrl || realProfile?.image_url
        if (!raw) return []
        try {
            if (raw.startsWith('[') && raw.endsWith(']')) {
                const parsed = JSON.parse(raw)
                if (Array.isArray(parsed)) return parsed.map((s: unknown) => String(s).trim()).filter(Boolean)
            }
        } catch {}
        if (raw.includes(',')) {
            return raw.split(',').map(s => s.trim()).filter(Boolean)
        }
        return [raw.trim()]
    }, [formData.imageUrl, realProfile?.image_url])

    const placeholderBase = "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=1000&auto=format&fit=crop"
    const activePhoto = imageList[activeImageIndex] || imageList[0] || placeholderBase

    const nextImage = () => {
        if (imageList.length <= 1) return
        setActiveImageIndex((prev) => (prev + 1) % imageList.length)
    }
    const prevImage = () => {
        if (imageList.length <= 1) return
        setActiveImageIndex((prev) => (prev - 1 + imageList.length) % imageList.length)
    }

    const handleAddPhoto = () => {
        if (!newPhotoUrl.trim()) return
        if (imageList.length >= 4) {
            toast.error('O limite máximo é de 4 fotos.')
            return
        }
        const updated = [...imageList, newPhotoUrl.trim()]
        const updatedStr = updated.join(',')
        setFormData(prev => ({ ...prev, imageUrl: updatedStr }))
        upsertProfile({
            productSku: sku,
            payload: { image_url: updatedStr }
        }, {
            onSuccess: () => {
                toast.success('Foto adicionada com sucesso!')
                setNewPhotoUrl('')
                setIsAddPhotoOpen(false)
                setActiveImageIndex(updated.length - 1)
            },
            onError: () => {
                toast.error('Erro ao salvar foto.')
            }
        })
    }

    const handleRemovePhoto = (idxToRemove: number, e: React.MouseEvent) => {
        e.stopPropagation()
        const updated = imageList.filter((_, idx) => idx !== idxToRemove)
        const updatedStr = updated.length > 0 ? updated.join(',') : ''
        setFormData(prev => ({ ...prev, imageUrl: updatedStr }))
        setActiveImageIndex(0)
        upsertProfile({
            productSku: sku,
            payload: { image_url: updatedStr || null }
        }, {
            onSuccess: () => {
                toast.success('Foto removida!')
            }
        })
    }

    // Save profile updates
    const handleSaveProfile = () => {
        upsertProfile({
            productSku: sku,
            payload: {
                display_name: formData.displayName,
                image_url: formData.imageUrl || null,
                supplier_name: formData.supplierName,
                supplier_lead_time: parseNum(formData.supplierLeadTime),
                ncm: formData.ncm,
                ean: formData.ean,
                tax_credit: parseNum(formData.taxCredit),
                cost_price: parseNum(formData.costPrice),
                length_cm: parseNum(formData.lengthCm),
                width_cm: parseNum(formData.widthCm),
                height_cm: parseNum(formData.heightCm),
                weight_kg: parseNum(formData.weightKg),
                qc_score: parseNum(formData.qcScore),
                qc_problems: formData.qcProblems,
                storage_cost_m2: parseNum(formData.storageRate),
                units_per_pallet: parseNum(formData.unitsPerPallet),
                notes: formData.notes
            }
        }, {
            onSuccess: () => {
                toast.success('Ficha técnica atualizada com sucesso!')
                setIsEditDialogOpen(false)
            },
            onError: () => {
                toast.error('Erro ao salvar alterações.')
            }
        })
    }

    // CMV Simulation
    const oldStock = currentStock
    const oldCost = costPriceNum
    const [newStockStr, setNewStockStr] = useState('500')
    const [newCostStr, setNewCostStr] = useState(String(costPriceNum))
    const newStock = parseNum(newStockStr)
    const newCost = newCostStr.trim() === '' ? oldCost : parseNum(newCostStr)
    const newCMV = newStock > 0
        ? ((oldStock * oldCost) + (newStock * newCost)) / (oldStock + newStock)
        : oldCost
    const diff = newCMV - oldCost

    const fmtMoney = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
    const fmt = (n: number) => new Intl.NumberFormat('pt-BR').format(n)

    const handleSaveNewEntry = () => {
        if (newStock <= 0) {
            toast.error('Informe uma quantidade maior que zero.')
            return
        }

        createInventoryEntry({
            productSku: sku,
            quantity: newStock,
            unitCost: newCost,
        }, {
            onSuccess: () => {
                toast.success('Entrada de estoque registrada com sucesso!')
                setModalStep(3)
            },
            onError: () => {
                toast.error('Erro ao registrar entrada de estoque.')
            },
        })
    }

    return (
        <div className="w-full space-y-5 animate-page-enter font-sans text-foreground md:space-y-6 pb-[env(safe-area-inset-bottom)]">
            
            {/* Top Product Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-foreground">
                        {formData.displayName || realProfile?.display_name || realProfile?.erp_name || `Produto ${sku}`}
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs md:text-[13px] mt-1.5">
                        <p>
                            <span className="font-medium text-foreground">Fabricante: </span>
                            <span className="text-muted-foreground">{formData.supplierName || '—'}</span>
                        </p>
                        <p>
                            <span className="font-medium text-foreground">NCM: </span>
                            <span className="text-muted-foreground font-mono">{formData.ncm || '—'}</span>
                        </p>
                        <p>
                            <span className="font-medium text-foreground">SKU: </span>
                            <span className="text-muted-foreground font-mono">{sku}</span>
                        </p>
                    </div>
                </div>

                {/* Edit Action Button */}
                <div className="flex items-center gap-2 shrink-0">
                    <Button 
                        onClick={() => setIsEditDialogOpen(true)}
                        size="sm"
                        variant="default"
                        className="cursor-pointer"
                    >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar Ficha
                    </Button>
                </div>
            </div>

            {/* Top Row: Left Main Photo | Right KPIs + Specs (Bottom aligned with Main Photo) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                
                {/* Left: Main Active Image with Navigation Arrows */}
                <div className="lg:col-span-5">
                    <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800/80 shadow-xs group h-full flex items-center justify-center">
                        <Image
                            src={activePhoto} 
                            alt={formData.displayName || `Produto ${sku}`}
                            fill
                            sizes="(max-width: 1024px) 100vw, 42vw"
                            className="w-full h-full object-cover transition-transform duration-300"
                        />
                        
                        {/* Left / Right Chevron Overlay if multiple photos */}
                        {imageList.length > 1 && (
                            <>
                                <BareButton 
                                    onClick={prevImage}
                                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/80 hover:text-white bg-black/40 hover:bg-black/70 rounded-full transition-colors backdrop-blur-sm"
                                    aria-label="Imagem anterior"
                                >
                                    <ChevronLeft className="w-5 h-5 stroke-[2]" />
                                </BareButton>

                                <BareButton 
                                    onClick={nextImage}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/80 hover:text-white bg-black/40 hover:bg-black/70 rounded-full transition-colors backdrop-blur-sm"
                                    aria-label="Próxima imagem"
                                >
                                    <ChevronRight className="w-5 h-5 stroke-[2]" />
                                </BareButton>
                            </>
                        )}

                        {/* SKU Badge overlay */}
                        <div className="absolute top-3 left-3">
                            <span className="bg-black/60 backdrop-blur-md text-white text-[10px] font-mono px-2.5 py-1 rounded-md border border-white/10">
                                {realProfile?.product_group_name || 'Individual'} &bull; {sku}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Right Column: Top 4 KPI Cards + Specs Card (Matches Main Photo Height) */}
                <div className="lg:col-span-7 flex flex-col justify-between gap-4 h-full">
                    
                    {/* 4 Stat / KPI Cards - MoleUI */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 shrink-0">
                        
                        {/* 1. Custo de Importação */}
                        <div className="card-surface-elevated flex flex-col justify-between bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 shadow-xs">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">Custo importação</span>
                            <div className="text-lg xl:text-xl font-bold tracking-tight text-foreground font-mono tabular-nums mt-1.5">
                                {fmtMoney(costPriceNum)}
                            </div>
                        </div>

                        {/* 2. Estoque */}
                        <div className="card-surface-elevated flex flex-col justify-between bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 shadow-xs">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">Estoque</span>
                            <div className="text-lg xl:text-xl font-bold tracking-tight text-foreground font-mono tabular-nums mt-1.5">
                                {fmt(currentStock)} <span className="text-xs font-sans font-normal text-muted-foreground">un</span>
                            </div>
                        </div>

                        {/* 3. CMV */}
                        <div className="card-surface-elevated flex flex-col justify-between bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 shadow-xs">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">CMV</span>
                            <div className="text-lg xl:text-xl font-bold tracking-tight text-foreground font-mono tabular-nums mt-1.5">
                                {fmtMoney(costPriceNum)}
                            </div>
                        </div>

                        {/* 4. Crédito de ICMS */}
                        <div className="card-surface-elevated flex flex-col justify-between bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-4 shadow-xs">
                            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">Crédito de ICMS</span>
                            <div className="text-lg xl:text-xl font-bold tracking-tight text-foreground font-mono tabular-nums mt-1.5">
                                {fmtMoney(taxCreditNum)}
                            </div>
                        </div>

                    </div>

                    {/* Product Specs & Description Box */}
                    <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl p-5 shadow-xs flex-1 flex flex-col justify-between">
                        {/* Top: 4 Horizontal Specs Columns */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-start w-full">
                            <div className="flex flex-col">
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Custo armazenagem (mês)</span>
                                <span className="text-xs sm:text-sm font-semibold text-foreground font-mono tabular-nums mt-1">R$ {estimatedMonthlyStorageCost}</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Dimensões</span>
                                <span className="text-xs sm:text-sm font-semibold text-foreground font-mono tabular-nums mt-1">{lengthNum} × {widthNum} × {heightNum} cm</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Peso</span>
                                <span className="text-xs sm:text-sm font-semibold text-foreground font-mono tabular-nums mt-1">{weightNum} kg</span>
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Volume espacial</span>
                                <span className="text-xs sm:text-sm font-semibold text-foreground font-mono tabular-nums mt-1">{volumeM3} m³</span>
                            </div>
                        </div>

                        {/* Divisor */}
                        <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 my-4" />

                        {/* Bottom: Descrição com Editor Tiptap e Botão Lápis */}
                        <ProductDescriptionEditor
                            initialContent={formData.notes || realProfile?.notes || ''}
                            onSave={(newNotes) => {
                                setFormData(prev => ({ ...prev, notes: newNotes }))
                                upsertProfile({
                                    productSku: sku,
                                    payload: { notes: newNotes }
                                }, {
                                    onSuccess: () => {
                                        toast.success('Descrição atualizada com sucesso!')
                                    },
                                    onError: () => {
                                        toast.error('Erro ao salvar descrição.')
                                    }
                                })
                            }}
                            isSaving={isSavingProfile}
                        />
                    </div>

                </div>

            </div>

            {/* Thumbnails Row below Main Photo - Dynamic with Add Photo Button (+) up to 4 photos */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 -mt-2">
                <div className="lg:col-span-5 grid grid-cols-4 gap-2.5">
                    {imageList.map((url, idx) => {
                        const isActive = idx === activeImageIndex
                        return (
                            <div
                                key={idx}
                                onClick={() => setActiveImageIndex(idx)}
                                className={cn(
                                    "group relative aspect-square rounded-xl overflow-hidden bg-zinc-50 dark:bg-[#18181b] transition-all p-0.5 cursor-pointer",
                                    isActive 
                                        ? "border-2 border-indigo-500 ring-2 ring-indigo-500/20" 
                                        : "border border-zinc-200/80 dark:border-zinc-800/80 opacity-75 hover:opacity-100"
                                )}
                            >
                                <Image
                                    src={url} 
                                    alt={`Foto ${idx + 1}`} 
                                    fill
                                    sizes="(max-width: 1024px) 25vw, 10vw"
                                    className="w-full h-full object-cover rounded-lg"
                                />
                                {/* Remove photo button on hover */}
                                <BareButton
                                    type="button"
                                    onClick={(e) => handleRemovePhoto(idx, e)}
                                    title="Remover foto"
                                    className="absolute top-1 right-1 w-5 h-5 bg-black/70 hover:bg-rose-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                    <X className="w-3 h-3" />
                                </BareButton>
                            </div>
                        )
                    })}

                    {/* Plus Button (+) if less than 4 photos */}
                    {imageList.length < 4 && (
                        <BareButton
                            type="button"
                            onClick={() => setIsAddPhotoOpen(true)}
                            className="aspect-square rounded-xl border-2 border-dashed border-zinc-200/80 dark:border-zinc-800/80 hover:border-indigo-500/40 flex flex-col items-center justify-center text-muted-foreground hover:text-foreground bg-zinc-50/50 dark:bg-[#18181b] hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60 transition-all cursor-pointer group"
                            title="Adicionar mais fotos (limite de 4)"
                        >
                            <Plus className="w-5 h-5 text-muted-foreground group-hover:scale-110 group-hover:text-foreground transition-transform" />
                            <span className="text-[10px] font-medium text-muted-foreground group-hover:text-foreground mt-0.5">
                                Adicionar
                            </span>
                        </BareButton>
                    )}
                </div>
            </div>

            {/* Kardex (Extrato de Movimentação) Card - Enters after, spanning full width */}
            <div className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs overflow-hidden w-full">
                
                {/* Header Row */}
                <div className="px-5 py-4 flex items-center justify-between border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316]">
                    <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-muted-foreground" />
                        <h2 className="text-sm font-semibold text-foreground">
                            Kardex (Extrato de Movimentação)
                        </h2>
                    </div>
                    <Button 
                        variant="outline"
                        size="sm"
                        onClick={() => setModalStep(1)}
                        className="cursor-pointer"
                    >
                        <PlusCircle className="w-3.5 h-3.5" />
                        Nova Entrada
                    </Button>
                </div>

                {/* Kardex Table */}
                <div className="w-full overflow-x-auto">
                    <Table className="w-full text-left text-xs">
                        <TableHeader>
                            <TableRow className="bg-zinc-50/50 dark:bg-zinc-900/30 border-b border-zinc-200/80 dark:border-zinc-800/80 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                <TableHead className="px-6 py-3">Data</TableHead>
                                <TableHead className="px-6 py-3">Documento</TableHead>
                                <TableHead className="px-6 py-3">Tipo</TableHead>
                                <TableHead className="px-6 py-3 text-right">Qtd</TableHead>
                                <TableHead className="px-6 py-3 text-right">Saldo Físico</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                            {paginatedKardex.map((mov) => {
                                const isQtyNum = typeof mov.qty === 'number'
                                const isPositive = isQtyNum && mov.qty > 0
                                return (
                                    <TableRow key={mov.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/30 transition-colors">
                                        <TableCell className="px-6 py-3.5 font-mono tabular-nums text-muted-foreground">{mov.date}</TableCell>
                                        <TableCell className="px-6 py-3.5 font-medium text-foreground">{mov.doc}</TableCell>
                                        <TableCell className="px-6 py-3.5">
                                            {mov.type === 'IN' ? (
                                                <Badge variant="emerald" size="sm" className="gap-1">
                                                    <ArrowDownRight className="w-3 h-3" /> Entrada
                                                </Badge>
                                            ) : (
                                                <Badge variant="rose" size="sm" className="gap-1">
                                                    <ArrowUpRight className="w-3 h-3" /> Saída
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell className={cn(
                                            "px-6 py-3.5 text-right font-mono tabular-nums font-medium",
                                            isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                        )}>
                                            {isPositive ? `+${mov.qty}` : mov.qty}
                                        </TableCell>
                                        <TableCell className="px-6 py-3.5 text-right font-mono tabular-nums font-bold text-foreground">
                                            {typeof mov.balance === 'number' ? fmt(mov.balance) : mov.balance} <span className="text-muted-foreground font-sans font-normal">un</span>
                                        </TableCell>
                                    </TableRow>
                                )
                            })}

                            {kardexList.length === 0 && (
                                <TableRow>
                                    <TableCell colSpan={5} className="p-6">
                                        <EmptyState
                                            size="sm"
                                            icon={<FileText className="h-5 w-5" />}
                                            title="Nenhuma movimentação registrada"
                                            description="As movimentações do Kardex aparecerão aqui conforme entradas e saídas forem lançadas."
                                        />
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Kardex Table Footer / Pagination */}
                <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 px-5 py-3.5 bg-white dark:bg-[#131316]">
                    <DataTablePagination
                        currentPage={kardexPage}
                        totalPages={Math.max(1, Math.ceil(kardexList.length / kardexPageSize))}
                        pageSize={kardexPageSize}
                        totalItems={kardexList.length}
                        pageSizeOptions={[5, 10, 25, 50]}
                        onPageChange={setKardexPage}
                        onPageSizeChange={(newSize) => {
                            setKardexPageSize(newSize)
                            setKardexPage(1)
                        }}
                    />
                </div>

            </div>

            {/* Modal de Edição da Ficha Técnica */}
            <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
                    <DialogHeader>
                        <DialogTitle>Editar Ficha Técnica</DialogTitle>
                        <DialogDescription>
                            Altere os dados cadastrais, fornecedor, aduaneiros e dimensões do produto.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 text-xs">
                        <div className="col-span-2">
                            <label className="font-medium text-muted-foreground block mb-1.5">Nome de Exibição</label>
                            <Input 
                                type="text" 
                                value={formData.displayName} 
                                onChange={e => setFormData({ ...formData, displayName: e.target.value })}
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>

                        <div>
                            <label className="font-medium text-muted-foreground block mb-1.5">Custo de Importação / CMV (R$)</label>
                            <Input 
                                type="number" 
                                step="0.01"
                                value={formData.costPrice} 
                                onChange={e => setFormData({ ...formData, costPrice: e.target.value })}
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>

                        <div>
                            <label className="font-medium text-muted-foreground block mb-1.5">Crédito de ICMS (R$)</label>
                            <Input 
                                type="number" 
                                step="0.01"
                                value={formData.taxCredit} 
                                onChange={e => setFormData({ ...formData, taxCredit: e.target.value })}
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>

                        <div>
                            <label className="font-medium text-muted-foreground block mb-1.5">Dimensões (Comp × Larg × Alt cm)</label>
                            <div className="grid grid-cols-3 gap-1.5">
                                <Input 
                                    type="number" 
                                    placeholder="C" 
                                    value={formData.lengthCm} 
                                    onChange={e => setFormData({ ...formData, lengthCm: e.target.value })}
                                    className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                                />
                                <Input 
                                    type="number" 
                                    placeholder="L" 
                                    value={formData.widthCm} 
                                    onChange={e => setFormData({ ...formData, widthCm: e.target.value })}
                                    className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                                />
                                <Input 
                                    type="number" 
                                    placeholder="A" 
                                    value={formData.heightCm} 
                                    onChange={e => setFormData({ ...formData, heightCm: e.target.value })}
                                    className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="font-medium text-muted-foreground block mb-1.5">Peso (kg)</label>
                            <Input 
                                type="number" 
                                step="0.1"
                                value={formData.weightKg} 
                                onChange={e => setFormData({ ...formData, weightKg: e.target.value })}
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>

                        <div>
                            <label className="font-medium text-muted-foreground block mb-1.5">Taxa de Armazenagem m² (R$/mês)</label>
                            <Input 
                                type="number" 
                                step="0.01"
                                value={formData.storageRate} 
                                onChange={e => setFormData({ ...formData, storageRate: e.target.value })}
                                placeholder="Padrão: 41.87 (2x R$ 20.94)"
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>

                        <div>
                            <label className="font-medium text-muted-foreground block mb-1.5">Unidades por Palete</label>
                            <Input 
                                type="number" 
                                value={formData.unitsPerPallet} 
                                onChange={e => setFormData({ ...formData, unitsPerPallet: e.target.value })}
                                placeholder="Automático (1.8m³ / vol)"
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>

                        <div className="col-span-2">
                            <label className="font-medium text-muted-foreground block mb-1.5">Descrição</label>
                            <Textarea 
                                rows={3}
                                value={formData.notes} 
                                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                placeholder="Descrição detalhada do produto..."
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg p-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="ghost" size="sm" onClick={() => setIsEditDialogOpen(false)}>
                            Cancelar
                        </Button>
                        <Button size="sm" variant="default" onClick={handleSaveProfile} disabled={isSavingProfile} className="cursor-pointer">
                            <Save className="w-3.5 h-3.5" />
                            {isSavingProfile ? 'Salvando...' : 'Salvar Alterações'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal para Adicionar Foto */}
            <Dialog open={isAddPhotoOpen} onOpenChange={setIsAddPhotoOpen}>
                <DialogContent className="max-w-md bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
                    <DialogHeader>
                        <DialogTitle>Adicionar Foto do Produto</DialogTitle>
                        <DialogDescription>
                            Insira a URL da imagem para adicioná-la à galeria (máximo de 4 fotos).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                                URL da Imagem
                            </label>
                            <Input
                                type="url"
                                placeholder="https://exemplo.com/foto.jpg"
                                value={newPhotoUrl}
                                onChange={(e) => setNewPhotoUrl(e.target.value)}
                                className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60 font-mono"
                            />
                        </div>
                        {/^https?:\/\//i.test(newPhotoUrl.trim()) && (
                            <div className="flex justify-center p-2 bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg">
                                <Image
                                    src={newPhotoUrl.trim()} 
                                    alt="Pré-visualização" 
                                    width={320}
                                    height={144}
                                    unoptimized
                                    className="max-h-36 rounded-md object-contain"
                                    onError={(e) => { e.currentTarget.style.display = 'none' }}
                                />
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" size="sm" type="button" onClick={() => { setIsAddPhotoOpen(false); setNewPhotoUrl('') }}>
                            Cancelar
                        </Button>
                        <Button
                            size="sm"
                            variant="default"
                            type="button"
                            onClick={handleAddPhoto}
                            disabled={!newPhotoUrl.trim() || isSavingProfile}
                            className="cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            {isSavingProfile ? 'Salvando...' : 'Adicionar Foto'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal de Entrada & Conciliação CMV */}
            {modalStep > 0 && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px] animate-in fade-in duration-200">
                    {/* STEP 1: Formulário */}
                    {modalStep === 1 && (
                        <div className="w-full max-w-2xl bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-xl overflow-hidden transition-colors">
                            <div className="p-6 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex justify-between items-start">
                                <div>
                                    <h2 className="text-lg font-semibold text-foreground">Nova Movimentação Física</h2>
                                    <p className="text-xs text-muted-foreground mt-1">Insira os dados da entrada de mercadoria.</p>
                                </div>
                                <BareButton onClick={() => setModalStep(0)} className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                                    <X className="w-4 h-4" />
                                </BareButton>
                            </div>
                            
                            <div className="p-6 space-y-6">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-muted-foreground mb-2">Produto</label>
                                        <div className="bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg px-4 py-2.5 text-sm text-foreground">{formData.displayName} ({sku})</div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-muted-foreground mb-2">Tipo de Movimento</label>
                                        <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-4 py-2.5 text-sm font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                                            <ArrowDownRight className="w-4 h-4" /> Entrada (IN)
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-muted-foreground mb-2">Origem</label>
                                        <div className="bg-zinc-50/70 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg px-4 py-2.5 text-sm text-foreground">
                                            Entrada manual
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-muted-foreground mb-2">Quantidade Recebida</label>
                                        <Input
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={newStockStr}
                                            onChange={(e) => setNewStockStr(e.target.value)}
                                            className="w-full bg-white dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg px-4 py-2.5 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/60"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 bg-zinc-50/50 dark:bg-zinc-900/30 border-t border-zinc-200/80 dark:border-zinc-800/80 flex justify-end gap-2">
                                <Button variant="ghost" size="sm" onClick={() => setModalStep(0)}>
                                    Cancelar
                                </Button>
                                <Button 
                                    variant="default"
                                    size="sm"
                                    onClick={() => setModalStep(2)}
                                    disabled={newStock <= 0}
                                    className="cursor-pointer"
                                >
                                    <span>Salvar Movimentação</span>
                                    <ArrowDownRight className="w-3.5 h-3.5 rotate-[-90deg]" />
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: Conciliação CMV */}
                    {modalStep === 2 && (
                        <div className="w-full max-w-2xl bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xl overflow-hidden transition-colors animate-in zoom-in-95 duration-200">
                            <div className="p-6 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex justify-between items-start relative">
                                <div className="flex-1 flex flex-col items-center">
                                    <div className="flex items-center justify-center w-11 h-11 bg-indigo-500/10 border border-indigo-500/20 rounded-xl mb-3.5 mx-auto">
                                        <Calculator className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                                    </div>
                                    <h2 className="text-lg font-semibold text-center text-foreground">Etapa Obrigatória: Conciliação de CMV</h2>
                                    <p className="text-xs text-center text-muted-foreground mt-1.5 max-w-md mx-auto">
                                        Antes de concluir a entrada, atualize o Custo Médio Ponderado. Insira o custo unitário da nota recebida.
                                    </p>
                                </div>
                                <BareButton onClick={() => setModalStep(0)} className="text-muted-foreground hover:text-foreground transition-colors absolute right-6 top-6 cursor-pointer">
                                    <X className="w-4 h-4" />
                                </BareButton>
                            </div>

                            <div className="p-8 flex flex-col items-center justify-center space-y-6">
                                <div className="flex items-center justify-center gap-8 w-full max-w-md">
                                    <div className="text-center">
                                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mb-1">Estoque antigo</p>
                                        <p className="text-lg font-mono tabular-nums text-foreground">{fmt(oldStock)} <span className="text-xs font-sans text-muted-foreground">un</span></p>
                                        <p className="text-sm font-mono tabular-nums text-muted-foreground">a {fmtMoney(oldCost)}</p>
                                    </div>
                                    
                                    <div className="text-2xl text-zinc-300 dark:text-zinc-700 font-light">+</div>
                                    
                                    <div className="text-center bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-4 w-44">
                                        <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium mb-2">Lote novo ({newStock} un)</p>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
                                            <Input 
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={newCostStr}
                                                onChange={e => setNewCostStr(e.target.value)}
                                                className="w-full bg-white dark:bg-[#18181b] border border-indigo-500/30 rounded-lg py-1.5 pl-8 pr-2 text-base text-foreground font-mono tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="w-full max-w-md border-t border-zinc-200/80 dark:border-zinc-800/80 pt-6">
                                    <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400 font-medium mb-1">Novo custo médio ponderado</p>
                                    <div className="flex justify-center items-end gap-3">
                                        <span className="text-4xl font-mono tabular-nums font-bold text-foreground">{fmtMoney(newCMV)}</span>
                                        <span className={cn("text-sm font-mono tabular-nums font-semibold flex items-center mb-1", diff > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")}>
                                            {diff > 0 ? <TrendingUp className="w-4 h-4 mr-1"/> : <ArrowDownRight className="w-4 h-4 mr-1"/>} 
                                            {diff > 0 ? "+" : ""}{fmtMoney(diff)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 bg-zinc-50/50 dark:bg-zinc-900/30 border-t border-zinc-200/80 dark:border-zinc-800/80 flex gap-3">
                                <Button 
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setModalStep(1)}
                                    className="flex-1 cursor-pointer"
                                >
                                    Voltar
                                </Button>
                                <Button 
                                    variant="default"
                                    size="sm"
                                    onClick={handleSaveNewEntry}
                                    disabled={isCreatingInventoryEntry || newStock <= 0}
                                    className="flex-1 cursor-pointer"
                                >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Aprovar e Salvar Tudo</span>
                                </Button>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: Sucesso */}
                    {modalStep === 3 && (
                        <div className="w-full max-w-md bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-xl overflow-hidden p-10 flex flex-col items-center justify-center animate-in zoom-in-95 duration-300 text-center transition-colors">
                            <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/20 rounded-full flex items-center justify-center mb-5">
                                <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                            </div>
                            <h2 className="text-xl font-semibold text-foreground mb-2">Entrada Registrada</h2>
                            <p className="text-muted-foreground max-w-md mx-auto text-sm">
                                A entrada de {newStock} unidades foi registrada e o Custo Médio foi atualizado para <span className="font-mono tabular-nums font-medium text-foreground">{fmtMoney(newCMV)}</span>.
                            </p>
                            <Button 
                                variant="default"
                                size="sm"
                                onClick={() => setModalStep(0)}
                                className="mt-7 px-6 cursor-pointer"
                            >
                                Fechar
                            </Button>
                        </div>
                    )}
                </div>
            )}

        </div>
    )
}
