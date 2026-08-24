'use client'

import React, { useState } from 'react'
import { 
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
    FileText
} from 'lucide-react'
import { cn } from '@/lib/utils'

export default function SandboxProductPage() {
    // Gallery State
    const galleryImages = [
        {
            id: 0,
            title: "Mixer FY-7019A",
            url: "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=1000&auto=format&fit=crop",
            thumbnail: "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=300&auto=format&fit=crop"
        },
        {
            id: 1,
            title: "Mountain Graphic T-Shirt",
            url: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=1000&auto=format&fit=crop",
            thumbnail: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=300&auto=format&fit=crop"
        },
        {
            id: 2,
            title: "Grey Sweatpants",
            url: "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?q=80&w=1000&auto=format&fit=crop",
            thumbnail: "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?q=80&w=300&auto=format&fit=crop"
        },
        {
            id: 3,
            title: "Red Baseball Cap",
            url: "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?q=80&w=1000&auto=format&fit=crop",
            thumbnail: "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?q=80&w=300&auto=format&fit=crop"
        }
    ]

    const [activeImageIndex, setActiveImageIndex] = useState(0)

    // Kardex Mock Data
    const kardexMovements = [
        { id: 1, date: "24/08/2024", doc: "PO-2024-0982 (Reposição)", type: "IN", qty: 500, balance: 2550 },
        { id: 2, date: "20/08/2024", doc: "NF-e 005421 (Vendas Shopee)", type: "OUT", qty: -120, balance: 2050 },
        { id: 3, date: "15/08/2024", doc: "NF-e 005390 (Vendas Mercado Livre)", type: "OUT", qty: -80, balance: 2170 },
        { id: 4, date: "01/08/2024", doc: "Saldo Inicial Consolidado", type: "IN", qty: 2250, balance: 2250 }
    ]

    const nextImage = () => {
        setActiveImageIndex((prev) => (prev + 1) % galleryImages.length)
    }

    const prevImage = () => {
        setActiveImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length)
    }

    return (
        <div className="w-full space-y-6 animate-in fade-in duration-300 font-sans text-slate-900 dark:text-slate-100">
            
            {/* Top Product Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-[26px] font-bold tracking-tight text-slate-950 dark:text-white">
                        Acme Prism T-Shirt
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs md:text-[13px] mt-1.5">
                        <p>
                            <span className="font-semibold text-slate-900 dark:text-white">Fabricante : </span>
                            <span className="text-slate-500 dark:text-slate-400">Poetic Fashion</span>
                        </p>
                        <p>
                            <span className="font-semibold text-slate-900 dark:text-white">NCM : </span>
                            <span className="text-slate-500 dark:text-slate-400">6109.10.00</span>
                        </p>
                        <p>
                            <span className="font-semibold text-slate-900 dark:text-white">SKU : </span>
                            <span className="text-slate-500 dark:text-slate-400">WH1000XM4</span>
                        </p>
                    </div>
                </div>

                {/* Edit & Delete Action Buttons */}
                <div className="flex items-center gap-2 shrink-0">
                    <button className="bg-[#18181b] dark:bg-white dark:text-black hover:bg-black text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm">
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                    </button>
                    <button className="bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-500 border border-rose-100 dark:border-rose-900/30 p-1.5 rounded-lg transition-colors">
                        <Trash2 className="w-4 h-4 text-rose-500" />
                    </button>
                </div>
            </div>

            {/* Top Row: Left Main Photo | Right KPIs + Specs (Bottom aligned with Main Photo) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                
                {/* Left: Main Active Image with Navigation Arrows */}
                <div className="lg:col-span-5">
                    <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-slate-900 border border-slate-200/80 dark:border-white/10 group shadow-sm h-full">
                        <img 
                            src={galleryImages[activeImageIndex].url} 
                            alt={galleryImages[activeImageIndex].title}
                            className="w-full h-full object-cover transition-transform duration-300"
                        />
                        
                        {/* Left / Right Chevron Overlay */}
                        <button 
                            onClick={prevImage}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-700 dark:text-white/80 hover:text-black dark:hover:text-white transition-colors"
                            aria-label="Imagem anterior"
                        >
                            <ChevronLeft className="w-8 h-8 stroke-[1.5]" />
                        </button>

                        <button 
                            onClick={nextImage}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-700 dark:text-white/80 hover:text-black dark:hover:text-white transition-colors"
                            aria-label="Próxima imagem"
                        >
                            <ChevronRight className="w-8 h-8 stroke-[1.5]" />
                        </button>
                    </div>
                </div>

                {/* Right Column: Top 4 KPI Cards + Details Card (Matches Main Photo Height) */}
                <div className="lg:col-span-7 flex flex-col justify-between gap-4 h-full">
                    
                    {/* 4 Stat / KPI Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 shrink-0">
                        
                        {/* 1. Custo de Importação */}
                        <div className="bg-slate-50/80 dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5 shadow-xs">
                            <div className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                                <DollarSign className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">Custo de Importação</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1">
                                    R$ 42,50
                                </span>
                            </div>
                        </div>

                        {/* 2. Estoque */}
                        <div className="bg-slate-50/80 dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5 shadow-xs">
                            <div className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                                <Package className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">Estoque</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1">
                                    2.550 <span className="text-xs font-normal text-slate-400">un</span>
                                </span>
                            </div>
                        </div>

                        {/* 3. CMV */}
                        <div className="bg-slate-50/80 dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5 shadow-xs">
                            <div className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                                <Layers className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">CMV</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1">
                                    R$ 39,64
                                </span>
                            </div>
                        </div>

                        {/* 4. Crédito de ICMS */}
                        <div className="bg-slate-50/80 dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 flex items-center gap-3.5 shadow-xs">
                            <div className="w-8 h-8 rounded-full border border-slate-300 dark:border-white/20 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
                                <Coins className="w-4 h-4" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <span className="text-xs text-slate-500 dark:text-slate-400 font-normal leading-tight truncate">Crédito de ICMS</span>
                                <span className="text-lg md:text-xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight mt-1">
                                    R$ 8.938,00
                                </span>
                            </div>
                        </div>

                    </div>

                    {/* Product Specs & Options Box - Aligned with Main Photo */}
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
                                        Tommy Hilfiger men striped pink sweatshirt. Crafted with cotton. Material composition is 100% organic cotton.
                                    </p>
                                </div>

                                {/* Key Features */}
                                <div>
                                    <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-1.5">
                                        Key Features:
                                    </h3>
                                    <ul className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                                        <li className="flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 inline-block" />
                                            <span>Industry-leading noise cancellation</span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 inline-block" />
                                            <span>30-hour battery life</span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 inline-block" />
                                            <span>Touch sensor controls</span>
                                        </li>
                                        <li className="flex items-center gap-2">
                                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 inline-block" />
                                            <span>Speak-to-chat technology</span>
                                        </li>
                                    </ul>
                                </div>
                            </div>

                            {/* Inner Right: Specifications Table (6 cols) */}
                            <div className="md:col-span-6 w-full">
                                <div className="border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden divide-y divide-slate-200 dark:divide-white/10 text-xs w-full shadow-xs">
                                    <div className="flex items-center justify-between p-3.5 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Custo Estimado por Unidade (Mês)</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono font-medium">R$ 0,38</span>
                                    </div>
                                    <div className="flex items-center justify-between p-3.5 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Dimensões</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono">50 x 30 x 30 cm</span>
                                    </div>
                                    <div className="flex items-center justify-between p-3.5 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Peso</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono">4.5 kg</span>
                                    </div>
                                    <div className="flex items-center justify-between p-3.5 bg-white dark:bg-[#121214]">
                                        <span className="font-semibold text-slate-900 dark:text-white">Volume Espacial</span>
                                        <span className="text-slate-600 dark:text-slate-400 font-mono">0.0450 m³</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                </div>

            </div>

            {/* Thumbnails Row below Main Photo */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 -mt-2">
                <div className="lg:col-span-5 grid grid-cols-4 gap-2.5">
                    {galleryImages.map((img, idx) => {
                        const isActive = idx === activeImageIndex
                        return (
                            <button
                                key={img.id}
                                onClick={() => setActiveImageIndex(idx)}
                                className={cn(
                                    "relative aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 transition-all p-0.5",
                                    isActive 
                                        ? "border-2 border-black dark:border-white shadow-sm" 
                                        : "border border-slate-200 dark:border-white/15 opacity-75 hover:opacity-100"
                                )}
                            >
                                <img 
                                    src={img.thumbnail} 
                                    alt={img.title} 
                                    className="w-full h-full object-cover rounded-lg"
                                />
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* Bottom Section: Kardex (Extrato de Movimentação) Card - Enters after, spanning full width */}
            <div className="bg-white dark:bg-[#121214] border border-slate-200/80 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm w-full">
                
                {/* Header Row */}
                <div className="p-5 flex items-center justify-between border-b border-slate-100 dark:border-white/5">
                    <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                        <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                            Kardex (Extrato de Movimentação)
                        </h2>
                    </div>
                    <button className="border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-slate-200 text-xs font-semibold px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors">
                        <PlusCircle className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                        Nova Entrada
                    </button>
                </div>

                {/* Kardex Table */}
                <div className="w-full overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="bg-slate-50/80 dark:bg-white/[0.02] border-b border-slate-100 dark:border-white/5 text-slate-500 dark:text-slate-400 font-medium">
                                <th className="px-5 py-3.5">Data</th>
                                <th className="px-5 py-3.5">Documento</th>
                                <th className="px-5 py-3.5">Tipo</th>
                                <th className="px-5 py-3.5 text-right">Qtd</th>
                                <th className="px-5 py-3.5 text-right">Saldo Físico</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {kardexMovements.map((mov) => {
                                const isQtyNum = typeof mov.qty === 'number'
                                const isPositive = isQtyNum && mov.qty > 0
                                return (
                                    <tr key={mov.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02] transition-colors">
                                        <td className="px-5 py-3.5 font-mono text-slate-600 dark:text-slate-400">{mov.date}</td>
                                        <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-white">{mov.doc}</td>
                                        <td className="px-5 py-3.5">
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
                                            "px-5 py-3.5 text-right font-mono font-medium",
                                            isPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                                        )}>
                                            {isPositive ? `+${mov.qty}` : mov.qty}
                                        </td>
                                        <td className="px-5 py-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                                            {typeof mov.balance === 'number' ? mov.balance.toLocaleString('pt-BR') : mov.balance} <span className="text-slate-400 font-normal">un</span>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>

            </div>
        </div>
    )
}
