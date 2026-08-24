"use client"

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { 
    ArrowLeft, 
    Pencil, 
    Trash2, 
    DollarSign, 
    Package, 
    Layers, 
    Coins, 
    ChevronLeft, 
    ChevronRight, 
    PlusCircle, 
    Calculator,
    ArrowDownRight,
    ArrowUpRight,
    FileText,
    Check,
    CheckCircle2,
    X,
    TrendingUp,
    ShieldAlert,
    Clock,
    Barcode,
    FolderTree,
    Save,
    Plus
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useInventoryHistory, useProductDetail, useUpsertProductProfile } from '@/hooks/use-product-profile'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { toast } from 'sonner'

const parseNum = (val: any) => parseFloat(String(val).replace(',', '.')) || 0

export default function ProductDetailPage({ params }: { params: Promise<{ sku: string }> }) {
    const { sku } = React.use(params)
    
    const { data: realProfile, isLoading: isLoadingProfile } = useProductDetail(sku)
    const { mutate: upsertProfile, isPending: isSavingProfile } = useUpsertProductProfile()
    const { data: historyData } = useInventoryHistory(sku)

    const [kardexList, setKardexList] = useState<any[]>([])
    const [kardexPage, setKardexPage] = useState(1)
    const [kardexPageSize, setKardexPageSize] = useState(10)
    const [isKardexPageSizeOpen, setIsKardexPageSizeOpen] = useState(false)
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
    const [modalStep, setModalStep] = useState(0) // 0: Closed, 1: Form, 2: CMV, 3: Success

    // Gallery state
    const [activeImageIndex, setActiveImageIndex] = useState(0)
    const [isAddPhotoOpen, setIsAddPhotoOpen] = useState(false)
    const [newPhotoUrl, setNewPhotoUrl] = useState('')

    // Form edit states
    const [formData, setFormData] = useState({
        displayName: '',
        imageUrl: '',
        supplierName: '',
        supplierLeadTime: '',
        ncm: '',
        ean: '',
        taxCredit: '0.00',
        costPrice: '0.00',
        lengthCm: '',
        widthCm: '',
        heightCm: '',
        weightKg: '',
        qcScore: '',
        qcProblems: '',
        storageRate: '',
        unitsPerPallet: '',
        notes: ''
    })

    useEffect(() => {
        if (realProfile) {
            setFormData({
                displayName: realProfile.display_name || realProfile.erp_name || '',
                imageUrl: realProfile.image_url || '',
                supplierName: realProfile.supplier_name || '',
                supplierLeadTime: realProfile.supplier_lead_time != null ? String(realProfile.supplier_lead_time) : '',
                ncm: realProfile.ncm || '',
                ean: realProfile.ean || '',
                taxCredit: realProfile.tax_credit != null ? String(realProfile.tax_credit) : '0.00',
                costPrice: realProfile.cost_price != null ? String(realProfile.cost_price) : '0.00',
                lengthCm: realProfile.length_cm != null ? String(realProfile.length_cm) : '',
                widthCm: realProfile.width_cm != null ? String(realProfile.width_cm) : '',
                heightCm: realProfile.height_cm != null ? String(realProfile.height_cm) : '',
                weightKg: realProfile.weight_kg != null ? String(realProfile.weight_kg) : '',
                qcScore: realProfile.qc_score != null ? String(realProfile.qc_score) : '',
                qcProblems: realProfile.qc_problems || '',
                storageRate: realProfile.storage_cost_m2 != null ? String(realProfile.storage_cost_m2) : '',
                unitsPerPallet: realProfile.units_per_pallet != null ? String(realProfile.units_per_pallet) : '',
                notes: realProfile.notes || ''
            })
        }
    }, [realProfile])

    // Transform snapshots into real Kardex movements
    useEffect(() => {
        if (!historyData || historyData.length === 0) {
            if (realProfile?.quantity != null) {
                setKardexList([
                    {
                        id: 'init-real',
                        date: new Date().toLocaleDateString('pt-BR'),
                        doc: 'Saldo Atual Consolidado',
                        type: 'IN',
                        qty: realProfile.quantity,
                        balance: realProfile.quantity
                    }
                ])
            } else {
                setKardexList([])
            }
            return
        }

        const sorted = [...historyData].sort((a, b) => new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime())
        
        let processedRows: any[] = []
        let prevQty: number | null = null

        sorted.forEach((snap, i) => {
            const formattedDate = new Date(snap.snapshot_date + 'T12:00:00').toLocaleDateString('pt-BR')
            
            if (i === 0) {
                prevQty = snap.quantity
                processedRows.push({
                    id: `init-${snap.id}`,
                    date: formattedDate,
                    type: 'IN',
                    doc: 'Saldo Inicial Consolidado',
                    qty: snap.quantity,
                    balance: snap.quantity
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
                    balance: snap.quantity
                })
            } else if (diff < 0) {
                processedRows.push({
                    id: `out-${snap.id}`,
                    date: formattedDate,
                    type: 'OUT',
                    doc: 'Saída de Vendas / Baixa',
                    qty: diff,
                    balance: snap.quantity
                })
            }
            
            prevQty = snap.quantity
        })

        // Most recent movements first
        processedRows.reverse()
        setKardexList(processedRows)
    }, [historyData, realProfile])

    // Kardex Pagination
    const totalKardexPages = Math.ceil(kardexList.length / kardexPageSize) || 1
    const kardexStartIndex = (kardexPage - 1) * kardexPageSize
    const paginatedKardex = useMemo(() => {
        return kardexList.slice(kardexStartIndex, kardexStartIndex + kardexPageSize)
    }, [kardexList, kardexStartIndex, kardexPageSize])

    // Calculations
    const currentStock = realProfile?.quantity != null ? realProfile.quantity : (kardexList[0]?.balance || 0)
    const costPriceNum = parseNum(formData.costPrice) || (realProfile?.cost_price || 0)
    const taxCreditNum = parseNum(formData.taxCredit) || (realProfile?.tax_credit || 0)
    const lengthNum = parseNum(formData.lengthCm) || (realProfile?.length_cm || 0)
    const widthNum = parseNum(formData.widthCm) || (realProfile?.width_cm || 0)
    const heightNum = parseNum(formData.heightCm) || (realProfile?.height_cm || 0)
    const weightNum = parseNum(formData.weightKg) || (realProfile?.weight_kg || 0)
    const volumeM3 = ((lengthNum * widthNum * heightNum) / 1000000).toFixed(4)
    const storageRateNum = parseNum(formData.storageRate) || (realProfile?.storage_cost_m2 || 0)
    const palletUnitsNum = parseNum(formData.unitsPerPallet) || (realProfile?.units_per_pallet || 1)
    const estimatedMonthlyStorageCost = palletUnitsNum > 0 ? (storageRateNum / palletUnitsNum).toFixed(2) : '0.00'

    // Gallery images — dynamic list with max 4 photos
    const imageList: string[] = useMemo(() => {
        const raw = formData.imageUrl || realProfile?.image_url
        if (!raw) return []
        try {
            if (raw.startsWith('[') && raw.endsWith(']')) {
                const parsed = JSON.parse(raw)
                if (Array.isArray(parsed)) return parsed.map((s: any) => String(s).trim()).filter(Boolean)
            }
        } catch (_) {}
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
    const newStock = 500
    const [newCostStr, setNewCostStr] = useState(String(costPriceNum))
    const newCost = parseNum(newCostStr) || costPriceNum
    const newCMV = ((oldStock * oldCost) + (newStock * newCost)) / (oldStock + newStock)
    const diff = newCMV - oldCost

    const fmtMoney = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)
    const fmt = (n: number) => new Intl.NumberFormat('pt-BR').format(n)

    const handleSaveNewEntry = () => {
        const newEntry = {
            id: `entry-${Date.now()}`,
            date: new Date().toLocaleDateString('pt-BR'),
            type: 'IN',
            doc: 'PO-2024-NOVA',
            qty: newStock,
            balance: oldStock + newStock
        }
        setKardexList([newEntry, ...kardexList])
        
        // Update cost price
        upsertProfile({
            productSku: sku,
            payload: { cost_price: newCMV }
        })
        
        setModalStep(3)
    }

    return (
        <div className="w-full space-y-6 animate-in fade-in duration-300 font-sans text-slate-900 dark:text-slate-100">
            
            {/* Top Product Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-[26px] font-bold tracking-tight text-slate-950 dark:text-white">
                        {formData.displayName || realProfile?.display_name || realProfile?.erp_name || `Produto ${sku}`}
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs md:text-[13px] mt-1.5">
                        <p>
                            <span className="font-semibold text-slate-900 dark:text-white">Fabricante : </span>
                            <span className="text-slate-500 dark:text-slate-400">{formData.supplierName || '—'}</span>
                        </p>
                        <p>
                            <span className="font-semibold text-slate-900 dark:text-white">NCM : </span>
                            <span className="text-slate-500 dark:text-slate-400">{formData.ncm || '—'}</span>
                        </p>
                        <p>
                            <span className="font-semibold text-slate-900 dark:text-white">SKU : </span>
                            <span className="text-slate-500 dark:text-slate-400 font-mono">{sku}</span>
                        </p>
                    </div>
                </div>

                {/* Edit Action Button */}
                <div className="flex items-center gap-2 shrink-0">
                    <button 
                        onClick={() => setIsEditDialogOpen(true)}
                        className="bg-[#18181b] dark:bg-white dark:text-black hover:bg-black text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar Ficha
                    </button>
                </div>
            </div>

            {/* Top Row: Left Main Photo | Right KPIs + Specs (Bottom aligned with Main Photo) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                
                {/* Left: Main Active Image with Navigation Arrows */}
                <div className="lg:col-span-5">
                    <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 dark:border-white/10 group shadow-sm h-full flex items-center justify-center">
                        <img 
                            src={activePhoto} 
                            alt={formData.displayName || `Produto ${sku}`}
                            className="w-full h-full object-cover transition-transform duration-300"
                        />
                        
                        {/* Left / Right Chevron Overlay if multiple photos */}
                        {imageList.length > 1 && (
                            <>
                                <button 
                                    onClick={prevImage}
                                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/80 hover:text-white bg-black/40 hover:bg-black/70 rounded-full transition-colors backdrop-blur-sm shadow-sm"
                                    aria-label="Imagem anterior"
                                >
                                    <ChevronLeft className="w-5 h-5 stroke-[2]" />
                                </button>

                                <button 
                                    onClick={nextImage}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/80 hover:text-white bg-black/40 hover:bg-black/70 rounded-full transition-colors backdrop-blur-sm shadow-sm"
                                    aria-label="Próxima imagem"
                                >
                                    <ChevronRight className="w-5 h-5 stroke-[2]" />
                                </button>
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
                    
                    {/* 4 Stat / KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 shrink-0">
                        
                        {/* 1. Custo de Importação */}
                        <div className="bg-[#f7f6f6] dark:bg-[#141416] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5">
                            <div className="w-8 h-8 rounded-full border border-slate-300/80 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 bg-white dark:bg-[#1a1a1e]">
                                <DollarSign className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">Custo de Importação</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1 font-mono">
                                    {fmtMoney(costPriceNum)}
                                </span>
                            </div>
                        </div>

                        {/* 2. Estoque */}
                        <div className="bg-[#f7f6f6] dark:bg-[#141416] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5">
                            <div className="w-8 h-8 rounded-full border border-slate-300/80 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 bg-white dark:bg-[#1a1a1e]">
                                <Package className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">Estoque</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1 font-mono">
                                    {fmt(currentStock)} <span className="text-xs font-normal text-slate-400">un</span>
                                </span>
                            </div>
                        </div>

                        {/* 3. CMV */}
                        <div className="bg-[#f7f6f6] dark:bg-[#141416] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5">
                            <div className="w-8 h-8 rounded-full border border-slate-300/80 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 bg-white dark:bg-[#1a1a1e]">
                                <Layers className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">CMV</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1 font-mono">
                                    {fmtMoney(costPriceNum)}
                                </span>
                            </div>
                        </div>

                        {/* 4. Crédito de ICMS */}
                        <div className="bg-[#f7f6f6] dark:bg-[#141416] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5">
                            <div className="w-8 h-8 rounded-full border border-slate-300/80 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 bg-white dark:bg-[#1a1a1e]">
                                <Coins className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">Crédito de ICMS</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1 font-mono">
                                    {fmtMoney(taxCreditNum)}
                                </span>
                            </div>
                        </div>

                    </div>

                    {/* Product Specs & Options Box - Stretches full height to match Main Photo */}
                    <div className="bg-white dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl p-6 shadow-sm flex-1 flex flex-col justify-start">
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start w-full">
                            
                            {/* Inner Left: Description & Key Features (6 cols) */}
                            <div className="md:col-span-6 space-y-4">
                                
                                {/* Description */}
                                <div>
                                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1">
                                        Description:
                                    </h3>
                                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                        {formData.notes}
                                    </p>
                                </div>

                                {/* Key Features */}
                                <div>
                                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1.5">
                                        Key Features:
                                    </h3>
                                    <ul className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                                        <li className="flex items-center gap-2">
                                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                            <span>Lead Time de Produção: <strong className="text-slate-700 dark:text-slate-300">{formData.supplierLeadTime} dias</strong></span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <ShieldAlert className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                            <span>Índice de Qualidade (QC): <strong className="text-emerald-600 dark:text-emerald-400">{formData.qcScore}%</strong> ({formData.qcProblems})</span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <Barcode className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                            <span>EAN / Código: <span className="font-mono text-slate-700 dark:text-slate-300">{formData.ean}</span></span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <FolderTree className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                            <span>Grupo Comercial: <span className="text-slate-700 dark:text-slate-300">{realProfile?.product_group_name || 'Individual'}</span></span>
                                        </li>
                                    </ul>
                                </div>

                            </div>

                            {/* Inner Right: Specifications Table (6 cols) */}
                            <div className="md:col-span-6 w-full">
                                <div className="border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-white/10 text-xs w-full shadow-xs">
                                    <div className="flex items-center justify-between p-3 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Custo Estimado por Unidade (Mês)</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono font-medium">R$ {estimatedMonthlyStorageCost}</span>
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Dimensões</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono">{lengthNum} x {widthNum} x {heightNum} cm</span>
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Peso</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono">{weightNum} kg</span>
                                    </div>
                                    <div className="flex items-center justify-between p-3 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Volume Espacial</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono">{volumeM3} m³</span>
                                    </div>
                                </div>
                            </div>

                        </div>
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
                                    "group relative aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 transition-all p-0.5 cursor-pointer",
                                    isActive 
                                        ? "border-2 border-black dark:border-white shadow-sm" 
                                        : "border border-slate-200 dark:border-white/15 opacity-75 hover:opacity-100"
                                )}
                            >
                                <img 
                                    src={url} 
                                    alt={`Foto ${idx + 1}`} 
                                    className="w-full h-full object-cover rounded-lg"
                                />
                                {/* Remove photo button on hover */}
                                <button
                                    type="button"
                                    onClick={(e) => handleRemovePhoto(idx, e)}
                                    title="Remover foto"
                                    className="absolute top-1 right-1 w-5 h-5 bg-black/70 hover:bg-rose-600 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </div>
                        )
                    })}

                    {/* Plus Button (+) if less than 4 photos */}
                    {imageList.length < 4 && (
                        <button
                            type="button"
                            onClick={() => setIsAddPhotoOpen(true)}
                            className="aspect-square rounded-xl border-2 border-dashed border-slate-300 dark:border-white/20 hover:border-slate-400 dark:hover:border-white/40 flex flex-col items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white bg-slate-50/50 dark:bg-white/[0.02] hover:bg-slate-100/50 dark:hover:bg-white/[0.04] transition-all cursor-pointer group shadow-2xs"
                            title="Adicionar mais fotos (limite de 4)"
                        >
                            <Plus className="w-5 h-5 text-slate-400 dark:text-slate-500 group-hover:scale-110 group-hover:text-slate-700 dark:group-hover:text-white transition-transform" />
                            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 group-hover:text-slate-700 dark:group-hover:text-white mt-0.5">
                                Adicionar
                            </span>
                        </button>
                    )}
                </div>
            </div>

            {/* Kardex (Extrato de Movimentação) Card - Enters after, spanning full width */}
            <div className="bg-white dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm w-full">
                
                {/* Header Row */}
                <div className="p-5 flex items-center justify-between border-b border-slate-100 dark:border-white/5">
                    <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                        <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                            Kardex (Extrato de Movimentação)
                        </h2>
                    </div>
                    <button 
                        onClick={() => setModalStep(1)}
                        className="border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-slate-200 text-xs font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
                    >
                        <PlusCircle className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                        Nova Entrada
                    </button>
                </div>

                {/* Kardex Table */}
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="bg-slate-50/80 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/5 text-slate-500 dark:text-slate-400 font-medium">
                                <th className="px-6 py-3.5">Data</th>
                                <th className="px-6 py-3.5">Documento</th>
                                <th className="px-6 py-3.5">Tipo</th>
                                <th className="px-6 py-3.5 text-right">Qtd</th>
                                <th className="px-6 py-3.5 text-right">Saldo Físico</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {paginatedKardex.map((mov) => {
                                const isQtyNum = typeof mov.qty === 'number'
                                const isPositive = isQtyNum && mov.qty > 0
                                return (
                                    <tr key={mov.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02] transition-colors">
                                        <td className="px-6 py-3.5 font-mono text-slate-600 dark:text-slate-400">{mov.date}</td>
                                        <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-white">{mov.doc}</td>
                                        <td className="px-6 py-3.5">
                                            {mov.type === 'IN' ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/40">
                                                    <ArrowDownRight className="w-3 h-3" /> Entrada
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200/80 dark:border-rose-800/40">
                                                    <ArrowUpRight className="w-3 h-3" /> Saída
                                                </span>
                                            )}
                                        </td>
                                        <td className={cn(
                                            "px-6 py-3.5 text-right font-mono font-medium",
                                            isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                        )}>
                                            {isPositive ? `+${mov.qty}` : mov.qty}
                                        </td>
                                        <td className="px-6 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                                            {typeof mov.balance === 'number' ? fmt(mov.balance) : mov.balance} <span className="text-slate-400 font-normal">un</span>
                                        </td>
                                    </tr>
                                )
                            })}

                            {kardexList.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-10 text-center text-slate-500 dark:text-slate-400 text-xs font-mono">
                                        Nenhuma movimentação registrada no Kardex.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Kardex Table Footer / Pagination - Matching Reference */}
                <div className="px-5 py-4 border-t border-slate-100 dark:border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
                    
                    {/* Rows per page */}
                    <div className="flex items-center gap-2">
                        <span className="text-slate-600 dark:text-slate-400">Rows per page</span>
                        <div className="relative">
                            <button 
                                type="button"
                                onClick={() => setIsKardexPageSizeOpen(!isKardexPageSizeOpen)}
                                className={cn(
                                    "border px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-2xs",
                                    isKardexPageSizeOpen 
                                        ? "border-slate-400 dark:border-white/40 bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white" 
                                        : "border-slate-200/90 dark:border-white/15 bg-white dark:bg-[#18181b] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5"
                                )}
                            >
                                <span>{kardexPageSize}</span>
                            </button>

                            {isKardexPageSizeOpen && (
                                <>
                                    <div 
                                        className="fixed inset-0 z-20" 
                                        onClick={() => setIsKardexPageSizeOpen(false)} 
                                    />
                                    <div className="absolute left-0 bottom-full mb-1.5 w-24 bg-white dark:bg-[#18181b] border border-slate-200/90 dark:border-white/10 rounded-2xl shadow-xl p-1 z-30 animate-in fade-in zoom-in-95 duration-150">
                                        {[5, 10, 25, 50].map((size) => (
                                            <button
                                                key={size}
                                                type="button"
                                                onClick={() => {
                                                    setKardexPageSize(size)
                                                    setKardexPage(1)
                                                    setIsKardexPageSizeOpen(false)
                                                }}
                                                className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl transition-colors select-none"
                                            >
                                                <span>{size}</span>
                                                {kardexPageSize === size && (
                                                    <Check className="w-3.5 h-3.5 text-slate-900 dark:text-white stroke-[2.5]" />
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Pagination info and buttons */}
                    <div className="flex items-center gap-3">
                        <span>
                            {kardexList.length > 0 ? (
                                `${kardexStartIndex + 1} - ${Math.min(kardexStartIndex + kardexPageSize, kardexList.length)} of ${kardexList.length}`
                            ) : (
                                "0 of 0"
                            )}
                        </span>

                        <div className="flex items-center gap-1">
                            {/* Prev button */}
                            <button
                                onClick={() => setKardexPage(prev => Math.max(prev - 1, 1))}
                                disabled={kardexPage === 1}
                                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                aria-label="Página anterior"
                            >
                                <ChevronLeft className="w-3.5 h-3.5" />
                            </button>

                            {/* Page numbers */}
                            {Array.from({ length: totalKardexPages }, (_, i) => i + 1)
                                .filter(page => page === 1 || page === totalKardexPages || Math.abs(page - kardexPage) <= 1)
                                .map((page, idx, arr) => {
                                    const prev = arr[idx - 1]
                                    const showEllipsis = prev && page - prev > 1

                                    return (
                                        <React.Fragment key={page}>
                                            {showEllipsis && <span className="px-1 text-slate-400">...</span>}
                                            <button
                                                onClick={() => setKardexPage(page)}
                                                className={cn(
                                                    "w-7 h-7 flex items-center justify-center rounded-lg text-xs font-medium transition-colors",
                                                    kardexPage === page
                                                        ? "border border-slate-300 dark:border-white/30 bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white font-bold"
                                                        : "border border-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-slate-400"
                                                )}
                                            >
                                                {page}
                                            </button>
                                        </React.Fragment>
                                    )
                                })}

                            {/* Next button */}
                            <button
                                onClick={() => setKardexPage(prev => Math.min(prev + 1, totalKardexPages))}
                                disabled={kardexPage >= totalKardexPages}
                                className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                aria-label="Próxima página"
                            >
                                <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                </div>

            </div>

            {/* Modal de Edição da Ficha Técnica */}
            <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Editar Ficha Técnica</DialogTitle>
                        <DialogDescription>
                            Altere os dados cadastrais, fornecedor, aduaneiros e dimensões do produto.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4 text-xs">
                        <div className="col-span-2">
                            <label className="font-semibold block mb-1">Nome de Exibição</label>
                            <input 
                                type="text" 
                                value={formData.displayName} 
                                onChange={e => setFormData({ ...formData, displayName: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div className="col-span-2">
                            <label className="font-semibold block mb-1">URL da Foto Principal</label>
                            <input 
                                type="text" 
                                value={formData.imageUrl} 
                                onChange={e => setFormData({ ...formData, imageUrl: e.target.value })}
                                placeholder="https://..."
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">Fabricante / Fornecedor</label>
                            <input 
                                type="text" 
                                value={formData.supplierName} 
                                onChange={e => setFormData({ ...formData, supplierName: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">Lead Time (dias)</label>
                            <input 
                                type="number" 
                                value={formData.supplierLeadTime} 
                                onChange={e => setFormData({ ...formData, supplierLeadTime: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">NCM</label>
                            <input 
                                type="text" 
                                value={formData.ncm} 
                                onChange={e => setFormData({ ...formData, ncm: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">EAN / Código de Barras</label>
                            <input 
                                type="text" 
                                value={formData.ean} 
                                onChange={e => setFormData({ ...formData, ean: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">Custo de Importação / CMV (R$)</label>
                            <input 
                                type="number" 
                                step="0.01"
                                value={formData.costPrice} 
                                onChange={e => setFormData({ ...formData, costPrice: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">Crédito de ICMS (R$)</label>
                            <input 
                                type="number" 
                                step="0.01"
                                value={formData.taxCredit} 
                                onChange={e => setFormData({ ...formData, taxCredit: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">Dimensões (Comp x Larg x Alt cm)</label>
                            <div className="grid grid-cols-3 gap-1">
                                <input 
                                    type="number" 
                                    placeholder="C" 
                                    value={formData.lengthCm} 
                                    onChange={e => setFormData({ ...formData, lengthCm: e.target.value })}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                                />
                                <input 
                                    type="number" 
                                    placeholder="L" 
                                    value={formData.widthCm} 
                                    onChange={e => setFormData({ ...formData, widthCm: e.target.value })}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                                />
                                <input 
                                    type="number" 
                                    placeholder="A" 
                                    value={formData.heightCm} 
                                    onChange={e => setFormData({ ...formData, heightCm: e.target.value })}
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="font-semibold block mb-1">Peso (kg)</label>
                            <input 
                                type="number" 
                                step="0.1"
                                value={formData.weightKg} 
                                onChange={e => setFormData({ ...formData, weightKg: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                        <div className="col-span-2">
                            <label className="font-semibold block mb-1">Descrição / Notas</label>
                            <textarea 
                                rows={2}
                                value={formData.notes} 
                                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg p-2 text-sm"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <button
                            onClick={() => setIsEditDialogOpen(false)}
                            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-lg"
                        >
                            Cancelar
                        </button>
                        <button
                            onClick={handleSaveProfile}
                            disabled={isSavingProfile}
                            className="bg-black dark:bg-white dark:text-black hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-sm"
                        >
                            <Save className="w-3.5 h-3.5" />
                            {isSavingProfile ? 'Salvando...' : 'Salvar Alterações'}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal para Adicionar Foto */}
            <Dialog open={isAddPhotoOpen} onOpenChange={setIsAddPhotoOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Adicionar Foto do Produto</DialogTitle>
                        <DialogDescription>
                            Insira a URL da imagem para adicioná-la à galeria (máximo de 4 fotos).
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4 space-y-4">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                URL da Imagem
                            </label>
                            <input
                                type="url"
                                placeholder="https://exemplo.com/foto.jpg"
                                value={newPhotoUrl}
                                onChange={(e) => setNewPhotoUrl(e.target.value)}
                                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-slate-400 font-mono"
                            />
                        </div>
                        {newPhotoUrl.trim() && (
                            <div className="flex justify-center p-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-lg">
                                <img 
                                    src={newPhotoUrl.trim()} 
                                    alt="Pré-visualização" 
                                    className="max-h-36 rounded-md object-contain"
                                    onError={(e) => { (e.target as any).style.display = 'none' }}
                                />
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <button
                            type="button"
                            onClick={() => {
                                setIsAddPhotoOpen(false)
                                setNewPhotoUrl('')
                            }}
                            className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-lg"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleAddPhoto}
                            disabled={!newPhotoUrl.trim() || isSavingProfile}
                            className="bg-black dark:bg-white dark:text-black hover:bg-slate-800 text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            {isSavingProfile ? 'Salvando...' : 'Adicionar Foto'}
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Modal de Entrada & Conciliação CMV */}
            {modalStep > 0 && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    {/* STEP 1: Formulário */}
                    {modalStep === 1 && (
                        <div className="w-full max-w-2xl bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-2xl shadow-xl overflow-hidden transition-colors">
                            <div className="p-6 border-b border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-[#0a0a0a] flex justify-between items-start">
                                <div>
                                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">Nova Movimentação Física</h2>
                                    <p className="text-sm text-slate-500 dark:text-white/40 mt-1">Insira os dados da entrada de mercadoria.</p>
                                </div>
                                <button onClick={() => setModalStep(0)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            
                            <div className="p-6 space-y-6">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Produto</label>
                                        <div className="bg-slate-100 dark:bg-black border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white">{formData.displayName} ({sku})</div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Tipo de Movimento</label>
                                        <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-500/30 rounded-lg px-4 py-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                                            <ArrowDownRight className="w-4 h-4" /> Entrada (IN)
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Documento Referência</label>
                                        <input type="text" defaultValue="PO-2024-NOVA" readOnly className="w-full bg-white dark:bg-black border border-slate-300 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Quantidade Recebida</label>
                                        <input type="text" defaultValue={newStock} readOnly className="w-full bg-white dark:bg-black border border-slate-300 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none" />
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 bg-slate-50 dark:bg-black border-t border-slate-200 dark:border-white/5 flex justify-end">
                                <button 
                                    onClick={() => setModalStep(2)}
                                    className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center gap-2"
                                >
                                    Salvar Movimentação <ArrowDownRight className="w-4 h-4 rotate-[-90deg]" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 2: Conciliação CMV */}
                    {modalStep === 2 && (
                        <div className="w-full max-w-2xl bg-white dark:bg-[#111] border border-blue-200 dark:border-blue-500/30 rounded-2xl shadow-2xl overflow-hidden transition-colors animate-in zoom-in-95 duration-200 ring-4 ring-blue-500/10">
                            <div className="p-6 border-b border-blue-100 dark:border-white/5 bg-blue-50 dark:bg-blue-500/5 flex justify-between items-start">
                                <div className="flex-1 flex flex-col items-center">
                                    <div className="flex items-center justify-center w-12 h-12 bg-blue-100 dark:bg-blue-500/20 rounded-full mb-4 mx-auto">
                                        <Calculator className="w-6 h-6 text-blue-600 dark:text-blue-500" />
                                    </div>
                                    <h2 className="text-xl font-bold text-center text-slate-900 dark:text-white">Etapa Obrigatória: Conciliação de CMV</h2>
                                    <p className="text-sm text-center text-slate-600 dark:text-white/60 mt-2 max-w-md mx-auto">
                                        Antes de concluir a entrada, atualize o Custo Médio Ponderado. Insira o custo unitário da nota recebida.
                                    </p>
                                </div>
                                <button onClick={() => setModalStep(0)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white absolute right-6 top-6">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="p-8 flex flex-col items-center justify-center space-y-6">
                                <div className="flex items-center justify-center gap-8 w-full max-w-md">
                                    <div className="text-center">
                                        <p className="text-xs text-slate-500 dark:text-white/40 uppercase font-mono mb-1">Estoque Antigo</p>
                                        <p className="text-lg font-mono text-slate-900 dark:text-white">{fmt(oldStock)} <span className="text-xs text-slate-400">un</span></p>
                                        <p className="text-sm font-mono text-slate-500 dark:text-white/60">a {fmtMoney(oldCost)}</p>
                                    </div>
                                    
                                    <div className="text-3xl text-slate-200 dark:text-white/10 font-light">+</div>
                                    
                                    <div className="text-center bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-4 w-40">
                                        <p className="text-xs text-blue-600 dark:text-blue-400 uppercase font-mono mb-2">Lote Novo ({newStock} un)</p>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">R$</span>
                                            <input 
                                                type="text" 
                                                value={newCostStr}
                                                onChange={e => setNewCostStr(e.target.value)}
                                                className="w-full bg-white dark:bg-black border border-blue-300 dark:border-blue-500/50 rounded-md py-1.5 pl-8 pr-2 text-base text-slate-900 dark:text-white font-mono text-center focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="w-full max-w-md border-t border-slate-200 dark:border-white/10 pt-6">
                                    <p className="text-xs text-center text-slate-500 dark:text-white/40 uppercase font-mono mb-1">Novo Custo Médio Ponderado</p>
                                    <div className="flex justify-center items-end gap-3">
                                        <span className="text-4xl font-mono font-bold text-slate-900 dark:text-white">{fmtMoney(newCMV)}</span>
                                        <span className={cn("text-sm font-bold flex items-center mb-1", diff > 0 ? "text-rose-600" : "text-emerald-600")}>
                                            {diff > 0 ? <TrendingUp className="w-4 h-4 mr-1"/> : <ArrowDownRight className="w-4 h-4 mr-1"/>} 
                                            {diff > 0 ? "+" : ""}{fmtMoney(diff)}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="p-4 bg-slate-50 dark:bg-black border-t border-slate-200 dark:border-white/5 flex gap-3">
                                <button 
                                    onClick={() => setModalStep(1)}
                                    className="flex-1 bg-white dark:bg-[#111] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-white/70 py-3 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                                >
                                    Voltar
                                </button>
                                <button 
                                    onClick={handleSaveNewEntry}
                                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center justify-center gap-2"
                                >
                                    <CheckCircle2 className="w-4 h-4" /> Aprovar e Salvar Tudo
                                </button>
                            </div>
                        </div>
                    )}

                    {/* STEP 3: Sucesso */}
                    {modalStep === 3 && (
                        <div className="w-full max-w-md bg-emerald-50 dark:bg-emerald-500/5 border border-emerald-200 dark:border-emerald-500/20 rounded-2xl shadow-xl overflow-hidden p-12 flex flex-col items-center justify-center animate-in zoom-in-95 duration-300 text-center transition-colors">
                            <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-500/20 rounded-full flex items-center justify-center mb-6">
                                <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-500" />
                            </div>
                            <h2 className="text-2xl font-bold text-emerald-900 dark:text-emerald-500 mb-2">Sucesso Total!</h2>
                            <p className="text-slate-600 dark:text-emerald-500/70 max-w-md mx-auto text-sm">
                                A entrada de {newStock} unidades foi registrada e o Custo Médio foi atualizado para {fmtMoney(newCMV)}.
                            </p>
                            <button 
                                onClick={() => setModalStep(0)}
                                className="mt-8 bg-emerald-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
                            >
                                Fechar
                            </button>
                        </div>
                    )}
                </div>
            )}

        </div>
    )
}
