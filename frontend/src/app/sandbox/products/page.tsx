'use client'

import React, { useState } from 'react'
import Image from 'next/image'
import {
    Save,
    Eye,
    EyeOff,
    Image as ImageIcon,
    Search,
    Pencil,
    Library
} from 'lucide-react'
import { cn } from '@/lib/utils'

// --- MOCK DATA (PRODUCT PROFILE) ---
const mockProduct = {
    sku: 'AF-8L-RA861D-127V',
    erp_name: 'Air Fryer 8L RA861D 1800W - 127V',
    display_name: 'Fritadeira Elétrica Air Fryer Vercel Edition 8L',
    image: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=400',
    high_res_image: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=100&w=2000',
    is_hidden: false,
    weight_kg: 5.4,
    height_cm: 35,
    width_cm: 30,
    length_cm: 32,
    stock: {
        quantity: 486,
        reserved: 12,
    },
    cost_price: 180.00,
    tax_credit: 21.60,
    product_group_name: 'Fritadeiras Elétricas'
}

const mockCatalog = [
    { sku: 'AF-8L-RA861D-127V', name: 'Air Fryer 8L RA861D 1800W - 127V', img: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=400', hidden: false, group: 'Fritadeiras' },
    { sku: 'AF-12L-RC008-127V', name: 'Air Fryer Oven 12L RC008 - 127V', img: null, hidden: false, group: 'Fritadeiras' },
    { sku: 'AF-8L-RA861D-220V', name: 'Air Fryer 8L RA861D 1800W - 220V', img: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=400', hidden: true, group: 'Fritadeiras' },
    { sku: 'AF-4.5L-RA430D-127V', name: 'Air Fryer 4.5L Digital RA430D', img: null, hidden: false, group: 'Fritadeiras' },
]

// =========================================================================
// CUSTOM UI COMPONENTS
// =========================================================================
interface VInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
    label?: string
    suffix?: string
}

function VInput({ label, suffix, className, ...props }: VInputProps) {
    return (
        <div className="space-y-1.5 w-full">
            {label && <label className="block text-[9px] uppercase tracking-widest text-white/40 font-bold">{label}</label>}
            <div className="relative group flex-1">
                <input
                    {...props}
                    className={cn(
                        "w-full bg-transparent border-b border-white/[0.08] hover:border-white/20 focus:border-[#0070f3] px-0 py-2 text-sm text-[#ededed] font-sans transition-all focus:outline-none placeholder:text-white/20 rounded-none",
                        suffix && "pr-10",
                        props.disabled && "opacity-40 cursor-not-allowed",
                        className
                    )}
                />
                {suffix && (
                    <span className="absolute right-0 top-2 text-xs font-mono text-white/30 font-medium">
                        {suffix}
                    </span>
                )}
            </div>
        </div>
    )
}

function CatalogList() {
    return (
        <div className="space-y-2">
            <div className="relative mb-4">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-white/30" />
                <input type="text" placeholder="Buscar no Catálogo..." className="h-9 w-full rounded-lg border border-white/[0.08] bg-black pl-9 pr-4 text-xs outline-none transition-all placeholder:text-white/20 hover:border-white/15 focus:border-[#0070f3] text-[#ededed]" />
            </div>
            {mockCatalog.map((item) => (
                <div key={item.sku} className={cn('flex w-full items-center gap-3.5 rounded-xl border p-3 transition-all', item.sku === mockProduct.sku ? 'border-[#0070f3]/30 bg-[#0070f3]/5 shadow-inner' : 'border-white/[0.05] bg-black hover:bg-white/[0.02]')}>
                    <div className="flex-shrink-0 flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-white/5 bg-[#050505]">
                        {item.img ? <Image src={item.img} alt={item.name} width={40} height={40} className="h-full w-full object-cover filter brightness-90" /> : <ImageIcon className="h-4 w-4 text-white/20" />}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex justify-between items-center">
                            <p className="truncate text-xs font-bold text-white/80">{item.name}</p>
                            {item.hidden && <EyeOff className="w-3 h-3 text-red-400" />}
                        </div>
                        <p className="mt-0.5 font-mono text-[9px] text-white/30 tracking-widest uppercase">{item.sku}</p>
                    </div>
                </div>
            ))}
        </div>
    )
}

// =========================================================================
// PERFECT VARIANT (Cinematic Split + Image Tools + Drawer)
// =========================================================================
function PerfectCinematicVariant() {
    const [drawerOpen, setDrawerOpen] = useState(false)
    const [isVisible, setIsVisible] = useState(!mockProduct.is_hidden)
    const [isEditingImage, setIsEditingImage] = useState(false)
    const [imageUrl, setImageUrl] = useState(mockProduct.high_res_image)

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-white/[0.08] overflow-hidden bg-[#000] animate-in fade-in duration-500 min-h-[750px] shadow-2xl relative">
            
            {/* Left Imagery & Image Tools */}
            <div className="lg:col-span-5 relative border-r border-white/[0.08] group">
                <Image src={imageUrl} alt={mockProduct.erp_name} fill className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
                
                {/* Image Overlay Tools: Visibility (Top Left) */}
                <div className="absolute top-6 left-6 z-20">
                    <button 
                        onClick={() => setIsVisible(!isVisible)}
                        className={cn(
                            "flex items-center gap-2 px-3 py-1.5 rounded-full backdrop-blur-xl border transition-all shadow-lg",
                            isVisible 
                                ? "bg-black/40 border-white/10 text-white hover:bg-black/60" 
                                : "bg-black/80 border-red-500/30 text-red-400 hover:bg-black"
                        )}
                    >
                        {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span className="text-[10px] font-bold uppercase tracking-widest">{isVisible ? "Visível na Loja" : "Produto Oculto"}</span>
                    </button>
                </div>

                {/* Image Overlay Tools: Edit Image URL (Top Right) */}
                <div className="absolute top-6 right-6 z-20">
                    <button 
                        onClick={() => setIsEditingImage(!isEditingImage)} 
                        className={cn(
                            "w-10 h-10 rounded-full backdrop-blur-xl border flex items-center justify-center transition-all shadow-lg",
                            isEditingImage 
                                ? "bg-[#0070f3] border-[#0070f3] text-white" 
                                : "bg-black/40 border-white/10 text-white/70 hover:text-white hover:bg-black/60"
                        )}
                    >
                        <Pencil className="w-4 h-4" />
                    </button>

                    {isEditingImage && (
                        <div className="absolute top-14 right-0 w-[320px] bg-[#0a0a0a]/95 backdrop-blur-xl border border-white/[0.08] p-5 rounded-2xl shadow-2xl animate-in fade-in slide-in-from-top-2">
                            <label className="block text-[9px] uppercase tracking-widest text-white/50 mb-3 font-bold">URL da Imagem de Alta Resolução</label>
                            <input 
                                value={imageUrl} 
                                onChange={(e) => setImageUrl(e.target.value)} 
                                className="w-full bg-[#000] border border-white/10 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#0070f3] transition-colors"
                                placeholder="https://..."
                            />
                            <div className="flex justify-end mt-4">
                                <button 
                                    onClick={() => setIsEditingImage(false)} 
                                    className="bg-white text-black text-[10px] font-bold uppercase tracking-widest px-4 py-2 rounded-lg hover:bg-white/90 transition-colors shadow-[0_0_15px_rgba(255,255,255,0.15)]"
                                >
                                    Concluir
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Bottom Gradient Data */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#000] via-[#000]/60 to-transparent flex flex-col justify-end p-10 pointer-events-none">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-[#0070f3] mb-2">{mockProduct.sku}</span>
                    <h2 className="text-4xl font-extrabold text-white tracking-tight">{mockProduct.erp_name}</h2>
                    <div className="flex items-center gap-6 mt-6 font-mono text-xs">
                        <div><span className="text-white/40 block mb-1">ESTOQUE</span><span className="text-[#4ade80]">{mockProduct.stock.quantity} UN</span></div>
                        <div><span className="text-white/40 block mb-1">RESERVADO</span><span className="text-white/80">{mockProduct.stock.reserved} UN</span></div>
                    </div>
                </div>
            </div>

            {/* Right Flow Form */}
            <div className="lg:col-span-7 bg-[#050505] flex flex-col h-full max-h-[750px]">
                {/* Header Actions */}
                <div className="flex items-center justify-between border-b border-white/[0.08] px-10 py-6">
                    <h3 className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Informações Comerciais</h3>
                    <button 
                        onClick={() => setDrawerOpen(true)} 
                        className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#0070f3] hover:text-white bg-[#0070f3]/10 hover:bg-[#0070f3] border border-[#0070f3]/20 px-4 py-2 rounded-full transition-all"
                    >
                        <Library className="w-3.5 h-3.5" /> Abrir Catálogo
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-10 space-y-12 custom-scrollbar">
                    <div className="space-y-6">
                        <h3 className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Apresentação</h3>
                        <div className="space-y-6">
                            <VInput label="Título de Exibição" defaultValue={mockProduct.display_name} />
                            <VInput label="Grupo Comercial" defaultValue={mockProduct.product_group_name} />
                        </div>
                    </div>
                    
                    <div className="space-y-6">
                        <h3 className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Logística & Cubagem</h3>
                        <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                            <VInput label="Peso (kg)" defaultValue={mockProduct.weight_kg} />
                            <VInput label="Comprimento (cm)" defaultValue={mockProduct.length_cm} />
                            <VInput label="Largura (cm)" defaultValue={mockProduct.width_cm} />
                            <VInput label="Altura (cm)" defaultValue={mockProduct.height_cm} />
                        </div>
                    </div>

                    <div className="space-y-6">
                        <h3 className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Financeiro</h3>
                        <div className="grid grid-cols-2 gap-x-8 gap-y-6">
                            <VInput label="CMV (Custo do Produto)" defaultValue={mockProduct.cost_price.toFixed(2)} suffix="R$" />
                            <VInput label="Crédito de ICMS" defaultValue={mockProduct.tax_credit.toFixed(2)} suffix="R$" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Glass Drawer for Catalog */}
            <div className={cn("absolute top-0 right-0 h-full w-[400px] bg-black/70 backdrop-blur-3xl border-l border-white/[0.08] p-8 transition-transform duration-500 z-50 flex flex-col shadow-[-20px_0_50px_rgba(0,0,0,0.8)]", drawerOpen ? "translate-x-0" : "translate-x-full")}>
                <div className="flex justify-between items-center mb-8 pb-4 border-b border-white/[0.08]">
                    <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#0070f3]">Catálogo da Loja</h3>
                    <button onClick={() => setDrawerOpen(false)} className="text-white/30 hover:text-white transition-colors">✕</button>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                    <CatalogList />
                </div>
            </div>
        </div>
    )
}

// =========================================================================
// MAIN SANDBOX PAGE
// =========================================================================
export default function SandboxPerfectProductPage() {
    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/30 pb-20">
            {/* Ambient Background Glow */}
            <div className="absolute top-0 right-1/4 w-[600px] h-[400px] bg-[#0070f3]/5 rounded-full blur-[180px] pointer-events-none" />

            <header className="sticky top-0 z-[100] border-b border-white/[0.08] bg-black/80 backdrop-blur-xl px-8 py-4">
                <div className="mx-auto flex max-w-[1200px] items-center justify-between">
                    <div>
                        <h1 className="text-base font-bold tracking-tight text-white flex items-center gap-3">
                            <span>Product Panel</span>
                            <span className="text-[9px] font-mono bg-white/10 border border-white/20 px-2 py-0.5 rounded text-white/80 tracking-widest">FINAL PROPOSAL</span>
                        </h1>
                    </div>
                    <button className="rounded-md bg-white text-black hover:bg-white/90 transition-all text-[10px] font-bold uppercase tracking-widest px-4 py-2 flex items-center gap-2 shadow-[0_0_15px_rgba(255,255,255,0.15)]">
                        <Save className="w-3.5 h-3.5" /> Salvar Alterações
                    </button>
                </div>
            </header>

            <div className="mx-auto max-w-[1200px] px-8 py-10">
                <PerfectCinematicVariant />
            </div>
        </div>
    )
}
