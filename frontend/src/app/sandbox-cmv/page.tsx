"use client"

import React, { useState } from 'react'
import { 
    AlertTriangle, 
    Calculator, 
    ArrowRight,
    ArrowDownRight,
    FileText,
    CheckCircle2,
    X,
    TrendingUp,
    TrendingDown,
    Minus
} from 'lucide-react'
import { cn } from '@/lib/utils'

export default function SandboxCMV() {
    const [viewMode, setViewMode] = useState<'BANNER' | 'MODAL'>('BANNER')

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-slate-300 font-sans transition-colors">
            {/* Toolbar Topo */}
            <div className="h-14 border-b border-slate-200 dark:border-white/10 flex items-center justify-between px-6 bg-white dark:bg-[#050505] transition-colors">
                <div className="flex items-center gap-4">
                    <h1 className="font-mono text-sm text-slate-900 dark:text-white transition-colors">Comparativo de UI: Recálculo de CMV</h1>
                </div>
                <div className="flex bg-slate-100 dark:bg-white/5 rounded-lg p-1 transition-colors">
                    <button 
                        onClick={() => setViewMode('BANNER')}
                        className={cn("px-4 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all", viewMode === 'BANNER' ? "bg-blue-600 text-white" : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white")}
                    >
                        Opção 1: Alerta Inteligente (Banner)
                    </button>
                    <button 
                        onClick={() => setViewMode('MODAL')}
                        className={cn("px-4 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all", viewMode === 'MODAL' ? "bg-blue-600 text-white" : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white")}
                    >
                        Opção 2: Fluxo Obrigatório (Modal)
                    </button>
                </div>
            </div>

            {/* Área de Visualização */}
            <div className="p-8 flex justify-center bg-slate-50 dark:bg-[#0a0a0a] min-h-[calc(100vh-56px)] transition-colors">
                {viewMode === 'BANNER' ? <BannerView /> : <ModalView />}
            </div>
        </div>
    )
}

// ==========================================
// OPÇÃO 1: BANNER DE ALERTA ASSÍNCRONO
// ==========================================
function BannerView() {
    const [showModal, setShowModal] = useState(false)
    const [resolved, setResolved] = useState(false)
    
    // Calculadora de CMV
    const [newCostStr, setNewCostStr] = useState('42.50')
    const oldStock = 514
    const oldCost = 39.64
    const newStock = 500
    const newCost = parseFloat(newCostStr) || 0
    const newCMV = ((oldStock * oldCost) + (newStock * newCost)) / (oldStock + newStock)
    const diff = newCMV - oldCost

    const fmtMoney = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)

    return (
        <div className="w-full max-w-5xl animate-in fade-in duration-300">
            {/* O Banner que fica no topo do Kardex */}
            {!resolved && (
                <div className="mb-6 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-xl p-4 flex items-center justify-between shadow-sm transition-colors">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-500" />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-amber-900 dark:text-amber-500 transition-colors">Conciliação de CMV Pendente</h4>
                            <p className="text-sm text-amber-800 dark:text-amber-500/80 mt-0.5 transition-colors">
                                Uma nova entrada (PO-2023-0891 de 500 un) foi registrada. O custo médio precisa ser recalculado.
                            </p>
                        </div>
                    </div>
                    <button 
                        onClick={() => setShowModal(true)}
                        className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 shadow-sm"
                    >
                        <Calculator className="w-4 h-4" /> Recalcular CMV
                    </button>
                </div>
            )}

            {resolved && (
                <div className="mb-6 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-xl p-4 flex items-center gap-4 shadow-sm transition-colors animate-in fade-in zoom-in-95">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-500/20 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-500" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-500 transition-colors">CMV Atualizado com Sucesso</h4>
                        <p className="text-sm text-emerald-800 dark:text-emerald-500/80 mt-0.5 transition-colors">
                            O novo Custo Médio Ponderado foi fixado em {fmtMoney(newCMV)}.
                        </p>
                    </div>
                </div>
            )}

            {/* Simulação do Kardex Visual */}
            <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl flex flex-col overflow-hidden shadow-sm transition-colors opacity-70 pointer-events-none">
                <div className="p-5 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                    <h3 className="text-xs font-mono text-slate-500 dark:text-white/40 uppercase tracking-widest flex items-center gap-2">
                        <FileText className="w-4 h-4" /> Kardex (Mixer FY-7019A)
                    </h3>
                </div>
                <div className="p-0 overflow-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-slate-500 dark:text-white/40 font-mono uppercase bg-slate-50 dark:bg-black/40">
                            <tr>
                                <th className="px-6 py-4 font-medium">Data</th>
                                <th className="px-6 py-4 font-medium">Documento</th>
                                <th className="px-6 py-4 font-medium">Tipo</th>
                                <th className="px-6 py-4 font-medium text-right">Qtd</th>
                                <th className="px-6 py-4 font-medium text-right">Saldo Físico</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                            <tr className={cn("transition-colors", !resolved ? "bg-amber-50/50 dark:bg-amber-500/5" : "")}>
                                <td className="px-6 py-4 whitespace-nowrap text-slate-600 dark:text-white/70 font-mono">Hoje, 14:30</td>
                                <td className="px-6 py-4 whitespace-nowrap text-blue-600 dark:text-blue-400 font-mono">PO-2023-0891</td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-400/10 px-2 py-0.5 rounded text-xs font-bold">
                                        <ArrowDownRight className="w-3 h-3" /> Entrada
                                    </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-right font-mono font-medium text-emerald-600 dark:text-emerald-400">+500</td>
                                <td className="px-6 py-4 whitespace-nowrap text-right text-slate-900 dark:text-white font-mono font-medium">1.014</td>
                            </tr>
                            <tr>
                                <td className="px-6 py-4 whitespace-nowrap text-slate-600 dark:text-white/70 font-mono">Ontem, 09:15</td>
                                <td className="px-6 py-4 whitespace-nowrap text-blue-600 dark:text-blue-400 font-mono">SO-10928</td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <span className="inline-flex items-center gap-1 text-slate-500 dark:text-white/40 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded text-xs font-bold">
                                        Saldo Anterior
                                    </span>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-right font-mono font-medium text-slate-400">...</td>
                                <td className="px-6 py-4 whitespace-nowrap text-right text-slate-900 dark:text-white font-mono font-medium">514</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal de Conciliação */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/10 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col transition-colors">
                        <div className="p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between bg-slate-50 dark:bg-black/40">
                            <div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <Calculator className="w-5 h-5 text-blue-600 dark:text-blue-500" />
                                    Cálculo de Custo Médio (CMV)
                                </h2>
                                <p className="text-sm text-slate-500 dark:text-white/50 mt-1">
                                    Atualize o valor baseado na entrada da <span className="font-mono text-blue-600 dark:text-blue-400">PO-2023-0891</span>
                                </p>
                            </div>
                            <button onClick={() => setShowModal(false)} className="w-8 h-8 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-white/50 transition-colors">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        
                        <div className="p-6 grid grid-cols-2 gap-6 bg-slate-50 dark:bg-black/20">
                            {/* Bloco Estoque Antigo */}
                            <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl p-4 shadow-sm">
                                <p className="text-[10px] text-slate-500 dark:text-white/40 uppercase tracking-widest font-mono mb-3">Estoque Existente</p>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center border-b border-slate-100 dark:border-white/5 pb-2">
                                        <span className="text-sm text-slate-600 dark:text-white/60">Quantidade:</span>
                                        <span className="font-mono text-slate-900 dark:text-white font-medium">{oldStock} un</span>
                                    </div>
                                    <div className="flex justify-between items-center border-b border-slate-100 dark:border-white/5 pb-2">
                                        <span className="text-sm text-slate-600 dark:text-white/60">CMV Antigo:</span>
                                        <span className="font-mono text-slate-900 dark:text-white font-medium">{fmtMoney(oldCost)}/un</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-1">
                                        <span className="text-xs text-slate-500 dark:text-white/40">Valor Total:</span>
                                        <span className="font-mono text-xs text-slate-500 dark:text-white/40">{fmtMoney(oldStock * oldCost)}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Bloco Nova Entrada */}
                            <div className="bg-blue-50 dark:bg-blue-500/5 border border-blue-200 dark:border-blue-500/20 rounded-xl p-4 shadow-sm">
                                <p className="text-[10px] text-blue-600 dark:text-blue-400/70 uppercase tracking-widest font-mono mb-3">Nova Entrada (PO)</p>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center border-b border-blue-200 dark:border-blue-500/10 pb-2">
                                        <span className="text-sm text-blue-900 dark:text-blue-300">Quantidade:</span>
                                        <span className="font-mono text-blue-900 dark:text-white font-bold">+{newStock} un</span>
                                    </div>
                                    <div className="flex justify-between items-center border-b border-blue-200 dark:border-blue-500/10 pb-2">
                                        <span className="text-sm text-blue-900 dark:text-blue-300">Custo Nota (+Frete):</span>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">R$</span>
                                            <input 
                                                type="number" 
                                                value={newCostStr}
                                                onChange={e => setNewCostStr(e.target.value)}
                                                className="w-28 bg-white dark:bg-black border border-blue-300 dark:border-blue-500/30 rounded-md py-1 pl-8 pr-2 text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:border-blue-500"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex justify-between items-center pt-1">
                                        <span className="text-xs text-blue-700 dark:text-blue-400/50">Valor Total Lote:</span>
                                        <span className="font-mono text-xs text-blue-700 dark:text-blue-400/50">{fmtMoney(newStock * newCost)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Resultado */}
                        <div className="p-6 bg-white dark:bg-[#111] flex flex-col items-center justify-center relative overflow-hidden">
                            {/* Símbolo de Igual gigante sutil no fundo */}
                            <div className="absolute inset-0 flex items-center justify-center opacity-5 dark:opacity-10 pointer-events-none">
                                <span className="text-[150px] font-bold text-blue-600">=</span>
                            </div>

                            <p className="text-xs text-slate-500 dark:text-white/40 uppercase tracking-widest font-mono mb-2 relative z-10">Novo Custo Médio Projetado</p>
                            <div className="flex items-center gap-4 relative z-10">
                                <div className="text-5xl font-mono font-bold text-slate-900 dark:text-white tracking-tighter">
                                    {fmtMoney(newCMV)}
                                </div>
                                <div className={cn("flex flex-col text-sm font-bold", diff > 0 ? "text-rose-600 dark:text-rose-400" : diff < 0 ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400")}>
                                    {diff > 0 ? (
                                        <span className="flex items-center gap-1"><TrendingUp className="w-4 h-4" /> +{fmtMoney(Math.abs(diff))}</span>
                                    ) : diff < 0 ? (
                                        <span className="flex items-center gap-1"><TrendingDown className="w-4 h-4" /> -{fmtMoney(Math.abs(diff))}</span>
                                    ) : (
                                        <span className="flex items-center gap-1"><Minus className="w-4 h-4" /> Mantido</span>
                                    )}
                                    <span className="text-[10px] font-normal uppercase font-mono tracking-wider opacity-70">Vs CMV Anterior</span>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-black/40 flex justify-end gap-3">
                            <button onClick={() => setShowModal(false)} className="px-5 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-white/60 hover:bg-slate-200 dark:hover:bg-white/5 transition-colors">
                                Cancelar
                            </button>
                            <button onClick={() => { setShowModal(false); setResolved(true); }} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm">
                                Confirmar e Atualizar Estoque
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

// ==========================================
// OPÇÃO 2: FLUXO OBRIGATÓRIO (Modal Instantâneo na inserção)
// ==========================================
function ModalView() {
    const [step, setStep] = useState(1) // 1: Form, 2: CMV Modal, 3: Success

    // Simulando o formulário de "Nova Movimentação"
    return (
        <div className="w-full max-w-2xl animate-in fade-in duration-300">
            {step === 1 && (
                <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-2xl shadow-xl overflow-hidden transition-colors">
                    <div className="p-6 border-b border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-[#0a0a0a]">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Nova Movimentação Física</h2>
                        <p className="text-sm text-slate-500 dark:text-white/40 mt-1">Insira os dados da entrada de mercadoria.</p>
                    </div>
                    
                    <div className="p-6 space-y-6">
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Produto</label>
                                <div className="bg-slate-100 dark:bg-black border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white">Mixer FY-7019A (5009)</div>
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
                                <input type="text" value="PO-2023-0891" readOnly className="w-full bg-white dark:bg-black border border-slate-300 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Quantidade Recebida</label>
                                <input type="text" value="500" readOnly className="w-full bg-white dark:bg-black border border-slate-300 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none" />
                            </div>
                        </div>
                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-black border-t border-slate-200 dark:border-white/5 flex justify-end">
                        <button 
                            onClick={() => setStep(2)}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center gap-2"
                        >
                            Salvar Movimentação <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {step === 2 && (
                <div className="bg-white dark:bg-[#111] border border-blue-200 dark:border-blue-500/30 rounded-2xl shadow-2xl overflow-hidden transition-colors animate-in zoom-in-95 duration-200 ring-4 ring-blue-500/10">
                    <div className="p-6 border-b border-blue-100 dark:border-white/5 bg-blue-50 dark:bg-blue-500/5">
                        <div className="flex items-center justify-center w-12 h-12 bg-blue-100 dark:bg-blue-500/20 rounded-full mb-4 mx-auto">
                            <Calculator className="w-6 h-6 text-blue-600 dark:text-blue-500" />
                        </div>
                        <h2 className="text-xl font-bold text-center text-slate-900 dark:text-white">Etapa Obrigatória: Conciliação de CMV</h2>
                        <p className="text-sm text-center text-slate-600 dark:text-white/60 mt-2 max-w-md mx-auto">
                            Antes de concluir a entrada, precisamos atualizar o Custo Médio. Por favor, insira o custo unitário da nota recebida.
                        </p>
                    </div>

                    <div className="p-8 flex flex-col items-center justify-center space-y-6">
                        
                        <div className="flex items-center justify-center gap-8 w-full max-w-md">
                            <div className="text-center">
                                <p className="text-xs text-slate-500 dark:text-white/40 uppercase font-mono mb-1">Estoque Antigo</p>
                                <p className="text-lg font-mono text-slate-900 dark:text-white">514 <span className="text-xs text-slate-400">un</span></p>
                                <p className="text-sm font-mono text-slate-500 dark:text-white/60">a R$ 39,64</p>
                            </div>
                            
                            <div className="text-3xl text-slate-200 dark:text-white/10 font-light">+</div>
                            
                            <div className="text-center bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-4 w-40">
                                <p className="text-xs text-blue-600 dark:text-blue-400 uppercase font-mono mb-2">Lote Novo (500 un)</p>
                                <div className="relative">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">R$</span>
                                    <input 
                                        type="text" 
                                        defaultValue="42.50"
                                        className="w-full bg-white dark:bg-black border border-blue-300 dark:border-blue-500/50 rounded-md py-1.5 pl-8 pr-2 text-base text-slate-900 dark:text-white font-mono text-center focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="w-full max-w-md border-t border-slate-200 dark:border-white/10 pt-6">
                            <p className="text-xs text-center text-slate-500 dark:text-white/40 uppercase font-mono mb-1">Novo Custo Médio Ponderado</p>
                            <div className="flex justify-center items-end gap-3">
                                <span className="text-4xl font-mono font-bold text-slate-900 dark:text-white">R$ 41,04</span>
                                <span className="text-sm font-bold text-rose-600 flex items-center mb-1"><TrendingUp className="w-4 h-4 mr-1"/> +R$ 1,40</span>
                            </div>
                        </div>

                    </div>

                    <div className="p-4 bg-slate-50 dark:bg-black border-t border-slate-200 dark:border-white/5 flex gap-3">
                        <button 
                            onClick={() => setStep(1)}
                            className="flex-1 bg-white dark:bg-[#111] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-white/70 py-3 rounded-lg text-sm font-medium hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                        >
                            Voltar
                        </button>
                        <button 
                            onClick={() => setStep(3)}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-lg text-sm font-medium transition-colors shadow-sm flex items-center justify-center gap-2"
                        >
                            <CheckCircle2 className="w-4 h-4" /> Aprovar e Salvar Tudo
                        </button>
                    </div>
                </div>
            )}

            {step === 3 && (
                <div className="bg-emerald-50 dark:bg-emerald-500/5 border border-emerald-200 dark:border-emerald-500/20 rounded-2xl shadow-xl overflow-hidden p-12 flex flex-col items-center justify-center animate-in zoom-in-95 duration-300 text-center transition-colors">
                    <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-500/20 rounded-full flex items-center justify-center mb-6">
                        <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-500" />
                    </div>
                    <h2 className="text-2xl font-bold text-emerald-900 dark:text-emerald-500 mb-2">Sucesso Total!</h2>
                    <p className="text-slate-600 dark:text-emerald-500/70 max-w-md mx-auto">
                        A entrada de 500 unidades foi registrada no Kardex e o Custo Médio do produto foi atualizado para R$ 41,04 com sucesso.
                    </p>
                    <button 
                        onClick={() => setStep(1)}
                        className="mt-8 bg-emerald-600 text-white px-6 py-2 rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
                    >
                        Nova Movimentação
                    </button>
                </div>
            )}
        </div>
    )
}
