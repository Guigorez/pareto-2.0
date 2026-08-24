import React from 'react'
import Link from 'next/link'
import { Package, TrendingUp, AlertCircle, ShoppingCart } from 'lucide-react'
import { cn } from '@/lib/utils'
export interface QuickViewProduct {
    id: number;
    sku: string;
    name: string;
    stock: number;
    sales30d: number;
    dailySales: number;
    leadTime: number;
    status: string;
    abc: string;
    cost: number;
    group: string;
    imageUrl?: string | null;
    transitQty?: number;
}

interface ProductQuickViewProps {
    product: QuickViewProduct;
}

export function ProductQuickView({ product }: ProductQuickViewProps) {
    const fmt = (n: number) => new Intl.NumberFormat('pt-BR').format(n)
    const fmtMoney = (n: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
    const coverage = product.dailySales > 0 ? Math.round(product.stock / product.dailySales) : 999
    
    // Mock Pipeline data
    const openPOs = product.transitQty || 0
    const agingRisk = 0 // Math.floor((product.id % 5) * 5)
    
    return (
        <div className="bg-slate-50 dark:bg-[#0a0a0a] border-b border-slate-200 dark:border-white/5 animate-in slide-in-from-top-2 duration-200 relative overflow-hidden w-full group transition-colors">
            {/* Background Glow */}
            <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-slate-200/50 dark:bg-white/5 rounded-full blur-[120px] pointer-events-none transition-colors" />
            
            <div className="relative flex flex-col md:flex-row min-h-[200px] w-full">
                {/* Imagem */}
                <div className="w-full md:w-48 shrink-0 h-48 md:h-auto bg-slate-100 dark:bg-[#050505] relative overflow-hidden border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/5 transition-colors group/image">
                    <Link href={`/vendas/inventario/${product.sku}`} className="absolute inset-0 z-10">
                        <div className="absolute inset-0 bg-black/0 group-hover/image:bg-black/40 transition-colors flex items-center justify-center">
                            <span className="opacity-0 group-hover/image:opacity-100 text-white font-medium text-xs bg-black/60 px-3 py-1.5 rounded backdrop-blur-sm border border-white/10 transition-opacity translate-y-2 group-hover/image:translate-y-0 duration-200">
                                Ver Ficha Completa &rarr;
                            </span>
                        </div>
                    </Link>
                    {product.imageUrl ? (
                        <img 
                            src={product.imageUrl} 
                            className="absolute inset-0 w-full h-full object-cover opacity-80 dark:opacity-50 dark:mix-blend-screen transition-opacity"
                            alt={product.name}
                        />
                    ) : (
                        <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-slate-100 dark:bg-[#111] opacity-80 transition-opacity">
                            <Package className="w-10 h-10 text-slate-300 dark:text-white/20 mb-2" />
                            <span className="text-[9px] uppercase tracking-widest font-bold text-slate-400 dark:text-white/30">Sem Imagem</span>
                        </div>
                    )}
                    <div className="absolute top-5 left-5">
                        <span className="bg-white/90 dark:bg-black/80 backdrop-blur text-slate-700 dark:text-[#ededed] text-[10px] font-mono tracking-widest px-2 py-1 rounded border border-slate-200 dark:border-white/10 transition-colors">
                            {product.group} &bull; {product.sku}
                        </span>
                    </div>
                    <div className="absolute bottom-5 left-5 flex flex-col">
                        <span className="text-[10px] text-slate-500 dark:text-white/50 uppercase tracking-widest mb-0.5 transition-colors">Status</span>
                        <span className={cn(
                            "font-bold text-[15px] transition-colors",
                            product.stock === 0 ? "text-rose-600 dark:text-[#f43f5e]" : coverage < product.leadTime ? "text-amber-600 dark:text-[#f5a623]" : "text-emerald-600 dark:text-[#4ade80]"
                        )}>{product.status}</span>
                    </div>
                </div>

                {/* Dados */}
                <div className="flex-1 p-6 grid grid-cols-2 md:grid-cols-3 gap-x-8 gap-y-6 content-start">
                    
                    <div className="border-l border-slate-200 dark:border-white/10 pl-4 transition-colors">
                        <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest mb-1 transition-colors">Saldo & Cobertura</p>
                        <p className="text-2xl font-mono text-slate-900 dark:text-[#ededed] transition-colors">
                            {fmt(product.stock)} <span className="text-xs text-slate-400 dark:text-white/40 font-sans transition-colors">un</span>
                        </p>
                        <p className={cn(
                            "text-xs font-mono mt-1 transition-colors",
                            coverage < product.leadTime ? "text-amber-600 dark:text-[#f5a623]" : "text-emerald-600 dark:text-[#4ade80]"
                        )}>{fmt(coverage)} dias <span className="text-slate-400 dark:text-white/40 font-sans transition-colors">de fôlego</span></p>
                    </div>
                    
                    <div className="border-l border-slate-200 dark:border-white/10 pl-4 transition-colors">
                        <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest mb-1 transition-colors">Giro Físico (30d)</p>
                        <p className="text-2xl font-mono text-slate-900 dark:text-[#ededed] flex items-baseline gap-2 transition-colors">
                            {fmt(product.sales30d)} <TrendingUp className="w-4 h-4 text-slate-400 dark:text-white/40 transition-colors" />
                        </p>
                        <p className="text-xs font-mono text-amber-600 dark:text-[#f5a623] mt-1 transition-colors">Aging: {agingRisk}% &gt; 90d</p>
                    </div>

                    <div className="border-l border-slate-200 dark:border-white/10 pl-4 transition-colors">
                        <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest mb-1 transition-colors">Timing (Ação)</p>
                        <p className={cn(
                            "text-2xl font-mono transition-colors",
                            coverage < product.leadTime ? "text-rose-600 dark:text-[#f43f5e]" : "text-slate-900 dark:text-[#ededed]"
                        )}>
                            {coverage < product.leadTime ? "Imediato" : `Em ${coverage - product.leadTime}`}
                            {coverage >= product.leadTime && <span className="text-xs text-slate-400 dark:text-white/40 font-sans ml-1 transition-colors">dias</span>}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-white/40 mt-1 transition-colors">Lead time: {product.leadTime} dias</p>
                    </div>

                    <div className="border-l border-slate-200 dark:border-white/10 pl-4 transition-colors">
                        <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest mb-1 transition-colors">Trânsito (PO)</p>
                        <p className="text-2xl font-mono text-blue-600 dark:text-[#0070f3] transition-colors">
                            {fmt(openPOs)} <span className="text-xs text-blue-600/50 dark:text-[#0070f3]/50 font-sans transition-colors">un</span>
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-white/40 mt-1 transition-colors">Aguardando chegada</p>
                    </div>

                    <div className="border-l border-slate-200 dark:border-white/10 pl-4 transition-colors">
                        <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest mb-1 transition-colors">Capital Imobilizado</p>
                        <p className="text-2xl font-mono text-slate-900 dark:text-[#ededed] transition-colors">
                            <span className="text-sm text-slate-400 dark:text-white/40 mr-1 transition-colors">R$</span>{fmtMoney(product.stock * product.cost)}
                        </p>
                        <p className="text-xs font-mono text-slate-500 dark:text-white/50 mt-1 transition-colors">Custo: R$ {fmtMoney(product.cost)}/un</p>
                    </div>

                    <div className="border-l border-slate-200 dark:border-white/10 pl-4 transition-colors">
                        <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest mb-1 transition-colors">Decisão Sugerida</p>
                        <div className="mt-1.5">
                            {coverage < product.leadTime ? (
                                <span className="bg-rose-50 dark:bg-[#f43f5e]/10 border border-rose-200 dark:border-[#f43f5e]/20 text-rose-600 dark:text-[#f43f5e] text-[10px] uppercase tracking-widest px-3 py-1.5 rounded font-bold inline-block transition-colors">
                                    Comprar
                                </span>
                            ) : (
                                <span className="bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-white text-[10px] uppercase tracking-widest px-3 py-1.5 rounded font-bold inline-block transition-colors">
                                    Aguardar
                                </span>
                            )}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    )
}
