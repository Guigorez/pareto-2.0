'use client'

import React, { useState } from 'react'
import Image from 'next/image'
import {
    Package,
    TrendingUp,
    DollarSign,
    Box,
    Truck,
    AlertCircle,
    CheckCircle2,
    BarChart3,
    ShoppingCart,
    MapPin,
    ArrowUpRight,
    ArrowDownRight,
    Search,
    Eye,
    EyeOff,
    MoreHorizontal,
    Image as ImageIcon,
} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

// --- DADOS HIPOTÉTICOS (FOCADOS EM PERFIL) ---
const mockProduct = {
    sku: 'AF-8L-RA861D-127V',
    erp_name: 'Air Fryer 8L RA861D 1800W - 127V',
    display_name: 'Fritadeira Elétrica Air Fryer 8L RA861D',
    image: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=400',
    is_hidden: false,
    weight_kg: 5.4,
    height_cm: 35,
    width_cm: 30,
    length_cm: 32,
    notes: 'Produto de alto giro. Necessita embalagem reforçada para envios.',
    stock: {
        quantity: 486,
        reserved: 12,
    },
    cost_price: 180.00,
    product_group_name: 'Fritadeiras Elétricas'
}

const mockCatalog = [
    { sku: 'AF-8L-RA861D-127V', name: 'Air Fryer 8L RA861D 1800W - 127V', img: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=400', hidden: false },
    { sku: 'AF-12L-RC008-127V', name: 'Air Fryer 12L RC008 - 127V', img: null, hidden: false },
    { sku: 'AF-8L-RA861D-220V', name: 'Air Fryer 8L RA861D 1800W - 220V', img: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=400', hidden: true },
    { sku: 'AF-4.5L-RA430DV-127V', name: 'Air Fryer 4.5L Digital RA430DV - 127V', img: null, hidden: false },
]

function SidebarCatalog() {
    const [selectedSku, setSelectedSku] = useState('AF-8L-RA861D-127V')
    
    return (
        <Card className="border-slate-200 shadow-none h-full flex flex-col bg-white">
            <CardHeader className="border-b pb-4 px-5">
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">Catálogo</CardTitle>
                    <button className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors bg-slate-100 text-slate-600 hover:bg-slate-200">
                        <Eye className="h-3 w-3" /> Mostrar ocultos
                    </button>
                </div>
                <div className="relative mt-3">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Buscar SKU ou nome..."
                        className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 text-sm outline-none transition-all placeholder:text-slate-400 hover:border-slate-300 focus:border-slate-400 focus:bg-white"
                    />
                </div>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto p-3 space-y-1.5">
                {mockCatalog.map((item) => (
                    <button
                        key={item.sku}
                        onClick={() => setSelectedSku(item.sku)}
                        className={cn(
                            'flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors',
                            selectedSku === item.sku
                                ? 'border-orange-300 bg-orange-50'
                                : 'border-transparent hover:border-slate-200 hover:bg-slate-50',
                            item.hidden && 'opacity-50'
                        )}
                    >
                        <div className="flex-shrink-0 flex h-8 w-8 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                            {item.img ? (
                                <Image src={item.img} alt={item.name} width={32} height={32} className="h-full w-full object-cover" />
                            ) : (
                                <ImageIcon className="h-3.5 w-3.5 text-slate-300" />
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-semibold text-slate-950">{item.name}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-slate-500">{item.sku}</p>
                        </div>
                    </button>
                ))}
            </CardContent>
        </Card>
    )
}

// Componentes de Formulário Genéricos para os exemplos
function InputField({ label, defaultValue, type = "text", disabled = false, suffix }: any) {
    return (
        <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase tracking-wider">{label}</label>
            <div className="relative">
                <input 
                    type={type} 
                    defaultValue={defaultValue} 
                    disabled={disabled}
                    className={cn(
                        "w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 transition-colors focus:border-slate-400 focus:outline-none",
                        disabled && "bg-slate-50 text-slate-500 cursor-not-allowed",
                        suffix && "pr-8"
                    )} 
                />
                {suffix && <span className="absolute right-3 top-2.5 text-xs text-slate-400 font-medium">{suffix}</span>}
            </div>
        </div>
    )
}

function ToggleVisibility({ isHidden }: { isHidden: boolean }) {
    return (
        <div className="flex items-center justify-between p-4 rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-3">
                <div className={cn("p-2 rounded-lg", isHidden ? "bg-slate-100 text-slate-500" : "bg-emerald-100 text-emerald-600")}>
                    {isHidden ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </div>
                <div>
                    <h4 className="text-sm font-bold text-slate-900">Visibilidade do Produto</h4>
                    <p className="text-xs text-slate-500 mt-0.5">Controla se o produto aparece nas visões de vendas e estoque.</p>
                </div>
            </div>
            <button className={cn(
                "relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                isHidden ? "bg-slate-200" : "bg-emerald-500"
            )}>
                <span className={cn(
                    "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                    isHidden ? "translate-x-0" : "translate-x-5"
                )} />
            </button>
        </div>
    )
}

// ==========================================
// OPÇÃO 1: LAYOUT CLÁSSICO "DASHBOARD"
// ==========================================
function VariantOne() {
    return (
        <div className="flex flex-col gap-6">
            {/* Header / Info Básica */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="border-b border-slate-100 bg-slate-50/50 p-6 flex justify-between items-start">
                    <div className="flex gap-6">
                        <div className="h-28 w-28 flex-shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
                            <Image src={mockProduct.image} alt={mockProduct.erp_name} width={112} height={112} className="h-full w-full object-cover" />
                        </div>
                        <div className="flex flex-col justify-center">
                            <div className="flex items-center gap-2 mb-2">
                                {!mockProduct.is_hidden ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold tracking-wider text-emerald-600 ring-1 ring-inset ring-emerald-600/20 uppercase">
                                        <Eye className="h-3 w-3" /> Visível
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-500 ring-1 ring-inset ring-slate-500/20 uppercase">
                                        <EyeOff className="h-3 w-3" /> Oculto
                                    </span>
                                )}
                                <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{mockProduct.sku}</span>
                            </div>
                            <h2 className="text-xl font-bold tracking-tight text-slate-950 mb-1">{mockProduct.erp_name}</h2>
                            <p className="text-sm text-slate-500">{mockProduct.product_group_name || 'Sem grupo associado'}</p>
                        </div>
                    </div>
                </div>

                <div className="p-6">
                    <h3 className="text-sm font-bold text-slate-900 mb-5 border-b border-slate-100 pb-2">Informações Cadastrais</h3>
                    <div className="grid grid-cols-2 gap-8">
                        <div className="space-y-5">
                            <InputField label="Nome de Exibição (Opcional)" defaultValue={mockProduct.display_name} />
                            <InputField label="URL da Imagem principal" defaultValue={mockProduct.image} />
                            <div className="grid grid-cols-2 gap-4">
                                <InputField label="Custo Unitário (CMV)" defaultValue={mockProduct.cost_price.toFixed(2)} type="number" suffix="R$" />
                            </div>
                        </div>
                        <div className="space-y-5">
                            <div className="grid grid-cols-2 gap-4">
                                <InputField label="Peso" defaultValue={mockProduct.weight_kg} type="number" suffix="kg" />
                                <InputField label="Comprimento" defaultValue={mockProduct.length_cm} type="number" suffix="cm" />
                                <InputField label="Largura" defaultValue={mockProduct.width_cm} type="number" suffix="cm" />
                                <InputField label="Altura" defaultValue={mockProduct.height_cm} type="number" suffix="cm" />
                            </div>
                            <ToggleVisibility isHidden={mockProduct.is_hidden} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Segunda Linha: Estoque, Grupos e Notas */}
            <div className="grid grid-cols-3 gap-6">
                <div className="col-span-1 space-y-6">
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h3 className="text-[11px] font-bold tracking-wider text-slate-900 uppercase mb-5 flex items-center gap-2">
                            <Box className="h-4 w-4 text-slate-400" /> Estoque Atual (ERP)
                        </h3>
                        <div className="space-y-4">
                            <div className="flex justify-between items-baseline">
                                <span className="text-sm font-medium text-slate-600">Disponível</span>
                                <span className="text-lg font-bold text-slate-900">{mockProduct.stock.quantity} un</span>
                            </div>
                            <div className="flex justify-between items-baseline">
                                <span className="text-sm text-slate-500">Reservado</span>
                                <span className="text-sm font-semibold text-slate-500">{mockProduct.stock.reserved} un</span>
                            </div>
                        </div>
                    </div>
                    
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <h3 className="text-[11px] font-bold tracking-wider text-slate-900 uppercase mb-4 flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-slate-400" /> Grupo Comercial
                        </h3>
                        <div className="space-y-3">
                            <div>
                                <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase tracking-wider">Vincular a Grupo</label>
                                <select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-slate-400 focus:outline-none">
                                    <option value="1">{mockProduct.product_group_name}</option>
                                    <option value="2">Mixers e Liquidificadores</option>
                                    <option value="3">Nenhum Grupo</option>
                                </select>
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed">
                                Agrupa este produto (110v/220v ou cores) para analisar a performance de vendas unificada no Ads Weekly.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col">
                    <h3 className="text-[11px] font-bold tracking-wider text-slate-900 uppercase mb-5 flex items-center gap-2">
                        <MoreHorizontal className="h-4 w-4 text-slate-400" /> Observações Internas
                    </h3>
                    <textarea 
                        className="w-full flex-1 min-h-[100px] resize-none rounded-lg border border-slate-200 p-3 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                        defaultValue={mockProduct.notes}
                        placeholder="Adicione notas sobre o produto (logística, restrições, etc)..."
                    />
                </div>
            </div>
        </div>
    )
}

// ==========================================
// OPÇÃO 2: LAYOUT COMPACTO "LISTA/FORM"
// ==========================================
function VariantTwo() {
    return (
        <div className="flex flex-col gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <div className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border border-slate-100 bg-white">
                        <Image src={mockProduct.image} alt={mockProduct.erp_name} width={64} height={64} className="h-full w-full object-cover" />
                    </div>
                    <div>
                        <span className="font-mono text-[10px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md mb-1 inline-block">{mockProduct.sku}</span>
                        <h2 className="text-lg font-bold text-slate-900 leading-tight">{mockProduct.erp_name}</h2>
                    </div>
                </div>
                <div className="flex gap-6 text-right">
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Estoque</p>
                        <p className="text-lg font-bold text-slate-900">{mockProduct.stock.quantity}</p>
                    </div>
                    <div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">Custo</p>
                        <p className="text-lg font-bold text-slate-900">R$ {mockProduct.cost_price.toFixed(2)}</p>
                    </div>
                </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-x-8 gap-y-6">
                    <div className="col-span-12 md:col-span-6 space-y-5">
                        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 mb-4">Informações de Catálogo</h3>
                        <InputField label="Nome ERP (Original)" defaultValue={mockProduct.erp_name} disabled />
                        <InputField label="Nome de Exibição (Opcional)" defaultValue={mockProduct.display_name} />
                        <InputField label="URL da Imagem" defaultValue={mockProduct.image} />
                        
                        <div className="pt-2">
                            <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase tracking-wider">Grupo Comercial</label>
                            <select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none">
                                <option value="1">{mockProduct.product_group_name}</option>
                                <option value="2">Mixers e Liquidificadores</option>
                                <option value="3">Nenhum Grupo</option>
                            </select>
                            <p className="text-[11px] text-slate-500 mt-1">Usado para agrupar metas no Planejamento Semanal.</p>
                        </div>
                    </div>
                    
                    <div className="col-span-12 md:col-span-6 space-y-5">
                        <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2 mb-4">Logística & Status</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <InputField label="Custo Unitário (CMV)" defaultValue={mockProduct.cost_price.toFixed(2)} type="number" suffix="R$" />
                            <InputField label="Peso" defaultValue={mockProduct.weight_kg} type="number" suffix="kg" />
                        </div>
                        <div className="grid grid-cols-3 gap-4">
                            <InputField label="Comprimento" defaultValue={mockProduct.length_cm} type="number" suffix="cm" />
                            <InputField label="Largura" defaultValue={mockProduct.width_cm} type="number" suffix="cm" />
                            <InputField label="Altura" defaultValue={mockProduct.height_cm} type="number" suffix="cm" />
                        </div>
                        <div className="pt-2">
                            <ToggleVisibility isHidden={mockProduct.is_hidden} />
                        </div>
                    </div>

                    <div className="col-span-12 pt-4 border-t border-slate-100 mt-2">
                        <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase tracking-wider">Observações / Notas</label>
                        <textarea 
                            className="w-full min-h-[80px] resize-none rounded-lg border border-slate-200 p-3 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                            defaultValue={mockProduct.notes}
                        />
                    </div>
                </div>
            </div>
        </div>
    )
}

// ==========================================
// OPÇÃO 3: LAYOUT "SPLIT PANEL" TABS
// ==========================================
function VariantThree() {
    return (
        <div className="flex h-[calc(100vh-16rem)] min-h-[600px] rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            {/* Left: Info Principal (Sticky) */}
            <div className="w-[320px] flex-shrink-0 border-r border-slate-100 bg-slate-50/50 p-6 flex flex-col">
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-white border border-slate-200 mb-6">
                    <Image src={mockProduct.image} alt={mockProduct.erp_name} width={300} height={300} className="h-full w-full object-cover" />
                </div>
                <div className="mb-6">
                    <span className="inline-block rounded-md bg-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600 mb-3 font-mono">
                        {mockProduct.sku}
                    </span>
                    <h2 className="text-lg font-bold tracking-tight text-slate-900 leading-tight mb-2">{mockProduct.erp_name}</h2>
                    {mockProduct.is_hidden ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                            <EyeOff className="h-3.5 w-3.5" /> Produto Oculto
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                            <Eye className="h-3.5 w-3.5" /> Produto Visível
                        </span>
                    )}
                </div>
                
                <div className="mt-auto space-y-4">
                    <div className="rounded-xl bg-white border border-slate-200 p-4">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Resumo Estoque</p>
                        <div className="flex justify-between items-end">
                            <div>
                                <p className="text-2xl font-black text-slate-900">{mockProduct.stock.quantity}</p>
                                <p className="text-xs text-slate-500 mt-0.5">Disponível</p>
                            </div>
                            <div className="text-right">
                                <p className="text-sm font-bold text-slate-600">{mockProduct.stock.reserved}</p>
                                <p className="text-xs text-slate-500 mt-0.5">Reservado</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Right: Scrollable Content - Formulário Categorizado */}
            <div className="flex-1 overflow-y-auto bg-white p-8">
                <h3 className="text-lg font-black text-slate-900 mb-8">Edição de Perfil</h3>
                
                <div className="space-y-10 max-w-2xl">
                    {/* Section 1 */}
                    <section>
                        <h4 className="text-sm font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100">Dados Básicos</h4>
                        <div className="space-y-4">
                            <InputField label="Nome de Exibição (Substitui nome ERP nas visões)" defaultValue={mockProduct.display_name} />
                            <InputField label="URL da Imagem" defaultValue={mockProduct.image} />
                            <div className="grid grid-cols-2 gap-4">
                                <InputField label="Custo Unitário (CMV)" defaultValue={mockProduct.cost_price.toFixed(2)} type="number" suffix="R$" />
                            </div>
                        </div>
                    </section>

                    {/* Section 2: Grupo Comercial */}
                    <section>
                        <h4 className="text-sm font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100 flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-slate-400" /> Grupo Comercial
                        </h4>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
                            <label className="mb-2 block text-xs font-bold text-slate-600 uppercase tracking-wider">Vincular a Grupo de Produto</label>
                            <select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 bg-white focus:border-slate-400 focus:outline-none mb-3">
                                <option value="1">{mockProduct.product_group_name}</option>
                                <option value="2">Mixers e Liquidificadores</option>
                                <option value="3">Nenhum Grupo</option>
                            </select>
                            <p className="text-sm text-slate-500">
                                Produtos do mesmo grupo terão suas metas consolidadas no Planejamento Semanal de Ads. Variantes de voltagem (110v/220v) devem estar no mesmo grupo.
                            </p>
                        </div>
                    </section>

                    {/* Section 3 */}
                    <section>
                        <h4 className="text-sm font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100">Dimensões Físicas</h4>
                        <div className="grid grid-cols-4 gap-4">
                            <InputField label="Peso" defaultValue={mockProduct.weight_kg} type="number" suffix="kg" />
                            <InputField label="Compr" defaultValue={mockProduct.length_cm} type="number" suffix="cm" />
                            <InputField label="Larg" defaultValue={mockProduct.width_cm} type="number" suffix="cm" />
                            <InputField label="Alt" defaultValue={mockProduct.height_cm} type="number" suffix="cm" />
                        </div>
                    </section>

                    {/* Section 4 */}
                    <section>
                        <h4 className="text-sm font-bold text-slate-900 mb-4 pb-2 border-b border-slate-100">Controles & Notas</h4>
                        <div className="space-y-5">
                            <ToggleVisibility isHidden={mockProduct.is_hidden} />
                            <div>
                                <label className="mb-1.5 block text-xs font-bold text-slate-600 uppercase tracking-wider">Observações Internas</label>
                                <textarea 
                                    className="w-full min-h-[100px] resize-none rounded-lg border border-slate-200 p-3 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
                                    defaultValue={mockProduct.notes}
                                />
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    )
}

export default function SandboxProductProfilePage() {
    return (
        <div className="min-h-screen bg-slate-50">
            {/* Header / Breadcrumbs */}
            <div className="border-b border-slate-200 bg-white px-8 py-5">
                <div className="mx-auto flex max-w-[1600px] items-center justify-between">
                    <div>
                        <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
                            <span>Vendas</span>
                            <span className="text-slate-300">/</span>
                            <span className="font-medium text-slate-900">Catálogo de Produtos</span>
                        </div>
                        <h1 className="text-2xl font-black tracking-tight text-slate-950">Perfil do Produto (Sandbox)</h1>
                    </div>
                    <div className="flex gap-3">
                        <button className="rounded-full bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-200">
                            Descartar
                        </button>
                        <button className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800">
                            Salvar Alterações
                        </button>
                    </div>
                </div>
            </div>

            <div className="mx-auto max-w-[1600px] px-8 py-8">
                <Tabs defaultValue="opt1" className="w-full">
                    <div className="flex items-center justify-between mb-6">
                        <TabsList className="bg-white border border-slate-200 p-1 rounded-full shadow-sm">
                            <TabsTrigger value="opt1" className="rounded-full px-6 text-sm font-semibold data-[state=active]:bg-slate-900 data-[state=active]:text-white">
                                Opção 1: Dashboard Pleno
                            </TabsTrigger>
                            <TabsTrigger value="opt2" className="rounded-full px-6 text-sm font-semibold data-[state=active]:bg-slate-900 data-[state=active]:text-white">
                                Opção 2: Header Compacto
                            </TabsTrigger>
                            <TabsTrigger value="opt3" className="rounded-full px-6 text-sm font-semibold data-[state=active]:bg-slate-900 data-[state=active]:text-white">
                                Opção 3: Split View Lateral
                            </TabsTrigger>
                        </TabsList>
                        <p className="text-sm text-slate-500">
                            Estrutura de página completa: Barra lateral de navegação + Área de conteúdo principal
                        </p>
                    </div>

                    <div className="grid gap-6 xl:grid-cols-[320px_1fr] h-[calc(100vh-16rem)]">
                        {/* Sidebar fixa em todas as opções para simular a navegação real */}
                        <div className="h-full">
                            <SidebarCatalog />
                        </div>

                        {/* Conteúdo Dinâmico */}
                        <div className="h-full overflow-y-auto pr-2 pb-10">
                            <TabsContent value="opt1" className="mt-0 outline-none">
                                <VariantOne />
                            </TabsContent>
                            
                            <TabsContent value="opt2" className="mt-0 outline-none">
                                <VariantTwo />
                            </TabsContent>
                            
                            <TabsContent value="opt3" className="mt-0 outline-none">
                                <VariantThree />
                            </TabsContent>
                        </div>
                    </div>
                </Tabs>
            </div>
        </div>
    )
}
