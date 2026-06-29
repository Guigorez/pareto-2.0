"use client"

import React, { useState } from 'react'
import { 
    Package, 
    ArrowLeft, 
    X, 
    Globe, 
    Box, 
    ShieldAlert, 
    Factory,
    ArrowDownRight,
    ArrowUpRight,
    FileText,
    Maximize,
    PanelRightClose
} from 'lucide-react'
import { cn } from '@/lib/utils'

// --- Mock Data ---
const product = {
    sku: '5009',
    name: 'Mixer FY-7019A 400W - 220V',
    group: 'Geral',
    image: 'https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=600&auto=format&fit=crop',
}

const fornecedor = {
    nome: 'Shenzhen Tech Manufacturing Co.',
    moq: 500,
    leadTime: 45,
    lastOrder: '2023-11-10',
    rating: 4.8
}

const aduaneira = {
    ncm: '8509.40.90',
    hsCode: '850940',
    ean: '7891234567890',
    uom: 'CX (6 un)'
}

const logistica = {
    espacoM3: 0.045,
    paleteTotal: 120,
    qcScore: 98.5,
    qcProblems: 'Embalagem amassada (1.5%)'
}

const kardex = [
    { id: 1, date: '2023-11-28 14:30', type: 'IN', doc: 'PO-2023-0891', qty: +500, balance: 1014 },
    { id: 2, date: '2023-11-27 09:15', type: 'OUT', doc: 'SO-10928', qty: -12, balance: 514 },
    { id: 3, date: '2023-11-26 16:45', type: 'OUT', doc: 'SO-10901', qty: -5, balance: 526 },
    { id: 4, date: '2023-11-25 11:20', type: 'IN', doc: 'DEV-991', qty: +2, balance: 531 },
    { id: 5, date: '2023-11-24 10:00', type: 'OUT', doc: 'SO-10884', qty: -40, balance: 529 },
]

export default function SandboxKardex() {
    const [viewMode, setViewMode] = useState<'PAGE' | 'DRAWER'>('PAGE')

    return (
        <div className="min-h-screen bg-black text-slate-300 font-sans">
            {/* Toolbar Topo */}
            <div className="h-14 border-b border-white/10 flex items-center justify-between px-6 bg-[#050505]">
                <div className="flex items-center gap-4">
                    <h1 className="font-mono text-sm text-white">Comparativo de Layout: Visão do Produto</h1>
                </div>
                <div className="flex bg-white/5 rounded-lg p-1">
                    <button 
                        onClick={() => setViewMode('PAGE')}
                        className={cn("px-4 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all", viewMode === 'PAGE' ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white")}
                    >
                        <Maximize className="w-3.5 h-3.5" /> Opção A (Página Inteira)
                    </button>
                    <button 
                        onClick={() => setViewMode('DRAWER')}
                        className={cn("px-4 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all", viewMode === 'DRAWER' ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white")}
                    >
                        <PanelRightClose className="w-3.5 h-3.5" /> Opção B (Drawer Lateral)
                    </button>
                </div>
            </div>

            {/* Área de Visualização */}
            <div className="p-8 flex justify-center bg-[#0a0a0a] min-h-[calc(100vh-56px)]">
                {viewMode === 'PAGE' ? <PageView /> : <DrawerView />}
            </div>
        </div>
    )
}

// ==========================================
// OPÇÃO A: PÁGINA INTEIRA (Dashboard Style)
// ==========================================
function PageView() {
    return (
        <div className="w-full max-w-6xl animate-in fade-in duration-300">
            {/* Header da Página */}
            <div className="flex items-center gap-4 mb-8">
                <button className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center hover:bg-white/5 transition-colors">
                    <ArrowLeft className="w-5 h-5 text-white" />
                </button>
                <div>
                    <div className="flex items-center gap-3">
                        <span className="bg-white/10 text-white text-[10px] uppercase tracking-widest px-2 py-0.5 rounded font-mono">{product.group} &bull; {product.sku}</span>
                    </div>
                    <h2 className="text-3xl font-bold text-white mt-1">{product.name}</h2>
                </div>
            </div>

            {/* Grid Principal */}
            <div className="grid grid-cols-12 gap-6">
                
                {/* Coluna Esquerda: Fichas Técnicas */}
                <div className="col-span-4 flex flex-col gap-6">
                    {/* Ficha Fornecedor */}
                    <div className="bg-[#111] border border-white/5 rounded-xl p-5">
                        <h3 className="text-xs font-mono text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Factory className="w-4 h-4" /> Ficha do Fornecedor
                        </h3>
                        <div className="space-y-4">
                            <div>
                                <p className="text-xs text-white/40">Nome Principal</p>
                                <p className="text-sm text-white font-medium">{fornecedor.nome}</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-white/40">MOQ</p>
                                    <p className="text-sm text-white font-mono">{fornecedor.moq} un</p>
                                </div>
                                <div>
                                    <p className="text-xs text-white/40">Lead Time</p>
                                    <p className="text-sm text-white font-mono">{fornecedor.leadTime} dias</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Ficha Aduaneira */}
                    <div className="bg-[#111] border border-white/5 rounded-xl p-5">
                        <h3 className="text-xs font-mono text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2">
                            <Globe className="w-4 h-4" /> Dados Aduaneiros & Cadastrais
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-xs text-white/40">NCM</p>
                                <p className="text-sm text-white font-mono">{aduaneira.ncm}</p>
                            </div>
                            <div>
                                <p className="text-xs text-white/40">HS Code (China)</p>
                                <p className="text-sm text-white font-mono">{aduaneira.hsCode}</p>
                            </div>
                            <div className="col-span-2">
                                <p className="text-xs text-white/40">EAN (Código de Barras)</p>
                                <p className="text-sm text-white font-mono">{aduaneira.ean}</p>
                            </div>
                            <div className="col-span-2">
                                <p className="text-xs text-white/40">Unidade de Medida (UOM)</p>
                                <p className="text-sm text-white font-mono">{aduaneira.uom}</p>
                            </div>
                        </div>
                    </div>

                    {/* Logística & Qualidade */}
                    <div className="bg-[#111] border border-white/5 rounded-xl p-5 grid grid-cols-2 gap-6">
                        <div>
                            <h3 className="text-xs font-mono text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2">
                                <Box className="w-4 h-4" /> Espaço
                            </h3>
                            <p className="text-2xl font-mono text-white">{logistica.espacoM3}<span className="text-xs text-white/40 ml-1">m³</span></p>
                            <p className="text-xs text-white/40 mt-1">Vol. por unidade</p>
                        </div>
                        <div>
                            <h3 className="text-xs font-mono text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2">
                                <ShieldAlert className="w-4 h-4" /> QC Score
                            </h3>
                            <p className="text-2xl font-mono text-emerald-400">{logistica.qcScore}<span className="text-xs text-emerald-400/50 ml-1">%</span></p>
                            <p className="text-xs text-white/40 mt-1 truncate">{logistica.qcProblems}</p>
                        </div>
                    </div>
                </div>

                {/* Coluna Direita: Kardex */}
                <div className="col-span-8">
                    <div className="bg-[#111] border border-white/5 rounded-xl flex flex-col h-full overflow-hidden">
                        <div className="p-5 border-b border-white/5 flex items-center justify-between">
                            <h3 className="text-xs font-mono text-white/40 uppercase tracking-widest flex items-center gap-2">
                                <FileText className="w-4 h-4" /> Kardex (Extrato de Movimentação)
                            </h3>
                            <div className="flex gap-2">
                                <input type="date" className="bg-black border border-white/10 rounded px-3 py-1.5 text-xs text-white focus:outline-none" />
                            </div>
                        </div>
                        
                        <div className="flex-1 p-0 overflow-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs text-white/40 font-mono uppercase bg-black/40">
                                    <tr>
                                        <th className="px-6 py-4 font-medium">Data</th>
                                        <th className="px-6 py-4 font-medium">Documento</th>
                                        <th className="px-6 py-4 font-medium">Tipo</th>
                                        <th className="px-6 py-4 font-medium text-right">Qtd</th>
                                        <th className="px-6 py-4 font-medium text-right">Saldo Físico</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {kardex.map(row => (
                                        <tr key={row.id} className="hover:bg-white/5 transition-colors">
                                            <td className="px-6 py-4 whitespace-nowrap text-white/70 font-mono">{row.date}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-blue-400 font-mono">{row.doc}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                {row.type === 'IN' ? (
                                                    <span className="inline-flex items-center gap-1 text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded text-xs font-bold">
                                                        <ArrowDownRight className="w-3 h-3" /> Entrada
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-rose-400 bg-rose-400/10 px-2 py-0.5 rounded text-xs font-bold">
                                                        <ArrowUpRight className="w-3 h-3" /> Saída
                                                    </span>
                                                )}
                                            </td>
                                            <td className={cn("px-6 py-4 whitespace-nowrap text-right font-mono font-medium", row.qty > 0 ? "text-emerald-400" : "text-rose-400")}>
                                                {row.qty > 0 ? '+' : ''}{row.qty}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right text-white font-mono font-medium">
                                                {row.balance}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    )
}

// ==========================================
// OPÇÃO B: DRAWER LATERAL (Sheet Overlay)
// ==========================================
function DrawerView() {
    return (
        <div className="w-full flex justify-end animate-in fade-in duration-300 relative">
            {/* Fundo simulando a tabela escurecida */}
            <div className="absolute inset-0 bg-black/60 rounded-xl border border-white/5 flex items-center justify-center">
                <p className="text-white/20 font-mono">[ Tabela de Inventário em Fundo ]</p>
            </div>

            {/* Drawer em si */}
            <div className="w-[550px] bg-[#0f0f0f] border-l border-white/10 h-[calc(100vh-100px)] shadow-2xl relative z-10 flex flex-col">
                
                {/* Drawer Header */}
                <div className="p-6 border-b border-white/5 flex items-start justify-between bg-black/40">
                    <div>
                        <span className="text-blue-400 font-mono text-[10px] uppercase tracking-widest">{product.group} &bull; {product.sku}</span>
                        <h2 className="text-xl font-bold text-white mt-1 leading-tight pr-4">{product.name}</h2>
                    </div>
                    <button className="w-8 h-8 rounded bg-white/5 hover:bg-white/10 flex items-center justify-center shrink-0">
                        <X className="w-4 h-4 text-white/70" />
                    </button>
                </div>

                {/* Drawer Content - Scrollable */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8">
                    
                    {/* Group: Fornecimento & Logística */}
                    <div className="space-y-4">
                        <h4 className="text-[10px] font-mono text-white/40 uppercase tracking-widest border-b border-white/5 pb-2">Fornecimento & Logística</h4>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-black border border-white/5 p-4 rounded-lg">
                                <p className="text-xs text-white/50 mb-1">Fornecedor Principal</p>
                                <p className="text-sm text-white font-medium truncate" title={fornecedor.nome}>{fornecedor.nome}</p>
                                <p className="text-xs text-white/40 mt-2 font-mono">LT: {fornecedor.leadTime}d | MOQ: {fornecedor.moq}</p>
                            </div>
                            <div className="bg-black border border-white/5 p-4 rounded-lg">
                                <p className="text-xs text-white/50 mb-1">Espaço Físico (m³)</p>
                                <p className="text-lg text-white font-mono">{logistica.espacoM3}<span className="text-xs ml-1 text-white/40 font-sans">por un.</span></p>
                            </div>
                        </div>
                        <div className="bg-black border border-white/5 p-4 rounded-lg flex justify-between items-center">
                            <div>
                                <p className="text-xs text-white/50 mb-0.5">QC Score (Avarias)</p>
                                <p className="text-xs text-emerald-400 font-medium">{logistica.qcProblems}</p>
                            </div>
                            <p className="text-xl font-mono text-emerald-400">{logistica.qcScore}%</p>
                        </div>
                    </div>

                    {/* Group: Dados Aduaneiros */}
                    <div className="space-y-4">
                        <h4 className="text-[10px] font-mono text-white/40 uppercase tracking-widest border-b border-white/5 pb-2">Dados Aduaneiros</h4>
                        <div className="bg-black border border-white/5 rounded-lg overflow-hidden">
                            <div className="grid grid-cols-2 divide-x divide-white/5 border-b border-white/5">
                                <div className="p-3">
                                    <p className="text-[10px] text-white/40">NCM</p>
                                    <p className="text-sm text-white font-mono mt-0.5">{aduaneira.ncm}</p>
                                </div>
                                <div className="p-3">
                                    <p className="text-[10px] text-white/40">HS Code</p>
                                    <p className="text-sm text-white font-mono mt-0.5">{aduaneira.hsCode}</p>
                                </div>
                            </div>
                            <div className="p-3 bg-white/[0.02]">
                                <p className="text-[10px] text-white/40">EAN</p>
                                <p className="text-sm text-white font-mono mt-0.5">{aduaneira.ean}</p>
                            </div>
                        </div>
                    </div>

                    {/* Group: Kardex Recente */}
                    <div className="space-y-4">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2">
                            <h4 className="text-[10px] font-mono text-white/40 uppercase tracking-widest">Kardex (Últimos Mvts)</h4>
                            <button className="text-[10px] text-blue-400 hover:text-blue-300 font-medium">Ver Completo &rarr;</button>
                        </div>
                        
                        <div className="space-y-2">
                            {kardex.slice(0, 4).map(row => (
                                <div key={row.id} className="bg-black border border-white/5 p-3 rounded-lg flex items-center justify-between">
                                    <div>
                                        <div className="flex items-center gap-2 mb-1">
                                            {row.type === 'IN' ? (
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                            ) : (
                                                <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                                            )}
                                            <p className="text-[10px] text-white/50 font-mono">{row.date.split(' ')[0]}</p>
                                        </div>
                                        <p className="text-xs text-white font-medium">{row.doc}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className={cn("text-sm font-mono font-bold", row.qty > 0 ? "text-emerald-400" : "text-rose-400")}>
                                            {row.qty > 0 ? '+' : ''}{row.qty}
                                        </p>
                                        <p className="text-[10px] text-white/40 font-mono">Saldo: {row.balance}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                </div>
            </div>
        </div>
    )
}
