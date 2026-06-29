"use client"
import React, { useState } from 'react'
import { Search, Filter, EyeOff, Package, FolderTree, Settings2, MoreVertical, Plus, X, Eye } from 'lucide-react'

export default function SandboxGroups() {
    const [showHidden, setShowHidden] = useState(false)
    const [activeTab, setActiveTab] = useState('catalog') // Option A
    const [isDrawerOpen, setIsDrawerOpen] = useState(false) // Option B

    const mockProducts = [
        { id: 1, sku: '1001A', name: 'Mixer Premium 400W', group: 'Eletroportáteis', stock: 150, hidden: false },
        { id: 2, sku: '1002B', name: 'Liquidificador Turbo', group: 'Eletroportáteis', stock: 80, hidden: false },
        { id: 3, sku: '2001A', name: 'Cafeteira Expressa (Antiga)', group: 'Eletroportáteis', stock: 0, hidden: true },
    ]

    const filteredProducts = showHidden ? mockProducts : mockProducts.filter(p => !p.hidden)

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#0a0a0a] text-slate-900 dark:text-white p-8">
            
            <div className="max-w-6xl mx-auto space-y-12">
                {/* Cabeçalho de Explicação */}
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/30 p-6 rounded-xl">
                    <h1 className="text-xl font-bold text-blue-900 dark:text-blue-400 mb-2">Sandbox: Grupos Comerciais & Produtos Ocultos</h1>
                    <p className="text-sm text-blue-800 dark:text-blue-300">
                        Esta página demonstra as opções de design propostas. Abaixo você pode interagir com o Toggle de produtos ocultos,
                        as Abas (Opção A) e a Gaveta Lateral (Opção B).
                    </p>
                </div>

                <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-2xl shadow-sm overflow-hidden">
                    
                    {/* OPÇÃO A: ABAS (TABS) */}
                    <div className="border-b border-slate-200 dark:border-white/5 px-6 pt-4">
                        <div className="flex items-center gap-6">
                            <button 
                                onClick={() => setActiveTab('catalog')}
                                className={`pb-4 px-2 text-sm font-medium transition-colors border-b-2 ${
                                    activeTab === 'catalog' 
                                    ? 'border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400' 
                                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-white/50 dark:hover:text-white/80'
                                }`}
                            >
                                Catálogo de Produtos
                            </button>
                            <button 
                                onClick={() => setActiveTab('groups')}
                                className={`pb-4 px-2 text-sm font-medium transition-colors border-b-2 ${
                                    activeTab === 'groups' 
                                    ? 'border-blue-600 text-blue-600 dark:border-blue-500 dark:text-blue-400' 
                                    : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-white/50 dark:hover:text-white/80'
                                }`}
                            >
                                Grupos Comerciais <span className="ml-2 text-[10px] bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full">Opção A</span>
                            </button>
                        </div>
                    </div>

                    {activeTab === 'catalog' && (
                        <div className="p-6">
                            
                            {/* Toolbar */}
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-4 flex-1">
                                    <div className="relative w-72">
                                        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input type="text" placeholder="Buscar produtos..." className="w-full pl-9 pr-4 py-2 bg-slate-100 dark:bg-white/5 border border-transparent focus:border-blue-500 focus:bg-white dark:focus:bg-[#111] outline-none rounded-lg text-sm transition-all" />
                                    </div>
                                    <button className="p-2 border border-slate-200 dark:border-white/10 rounded-lg text-slate-500 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                                        <Filter className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="flex items-center gap-6">
                                    {/* PRODUTOS OCULTOS - TOGGLE */}
                                    <label className="flex items-center gap-2 cursor-pointer group">
                                        <div className="relative">
                                            <input type="checkbox" className="sr-only" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
                                            <div className={`block w-10 h-6 rounded-full transition-colors ${showHidden ? 'bg-blue-600' : 'bg-slate-300 dark:bg-white/20'}`}></div>
                                            <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform ${showHidden ? 'translate-x-4' : 'translate-x-0'}`}></div>
                                        </div>
                                        <span className="text-sm text-slate-600 dark:text-white/60 group-hover:text-slate-900 dark:group-hover:text-white transition-colors flex items-center gap-1.5">
                                            {showHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                            Mostrar Ocultos
                                        </span>
                                    </label>

                                    <div className="w-px h-6 bg-slate-200 dark:bg-white/10"></div>

                                    {/* OPÇÃO B: BOTÃO PARA DRAWER */}
                                    <button 
                                        onClick={() => setIsDrawerOpen(true)}
                                        className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-white/80 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                                    >
                                        <FolderTree className="w-4 h-4" />
                                        Gerenciar Grupos <span className="text-[10px] bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 rounded text-slate-500">Opção B</span>
                                    </button>
                                </div>
                            </div>

                            {/* Tabela de Produtos */}
                            <div className="border border-slate-200 dark:border-white/5 rounded-xl overflow-hidden">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-white/40 uppercase tracking-wider text-xs">
                                        <tr>
                                            <th className="px-6 py-4 font-medium">Produto</th>
                                            <th className="px-6 py-4 font-medium">Grupo</th>
                                            <th className="px-6 py-4 font-medium text-right">Estoque</th>
                                            <th className="px-6 py-4 font-medium"></th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                                        {filteredProducts.map(p => (
                                            <tr key={p.id} className={`group hover:bg-slate-50 dark:hover:bg-white/5 transition-colors ${p.hidden ? 'opacity-60 bg-slate-50/50 dark:bg-white/[0.02]' : ''}`}>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-white/5 flex items-center justify-center">
                                                            <Package className="w-5 h-5 text-slate-400" />
                                                        </div>
                                                        <div>
                                                            <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                                                                {p.name}
                                                                {p.hidden && (
                                                                    <span className="text-[10px] uppercase font-bold tracking-wider bg-slate-200 dark:bg-white/20 text-slate-600 dark:text-white/60 px-1.5 py-0.5 rounded">Oculto</span>
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-slate-500 dark:text-white/40 font-mono mt-0.5">{p.sku}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800/30">
                                                        <FolderTree className="w-3 h-3" />
                                                        {p.group}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-right font-mono text-slate-600 dark:text-white/70">
                                                    {p.stock} un
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <button className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors opacity-0 group-hover:opacity-100">
                                                        <MoreVertical className="w-4 h-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* CONTEÚDO TELA ABAS (OPÇÃO A) */}
                    {activeTab === 'groups' && (
                        <div className="p-6 bg-slate-50/50 dark:bg-white/[0.02] min-h-[400px]">
                            <div className="flex items-center justify-between mb-8">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">Grupos Comerciais</h2>
                                    <p className="text-sm text-slate-500 dark:text-white/40">Gerencie a estrutura de categorias do seu catálogo.</p>
                                </div>
                                <button className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                                    <Plus className="w-4 h-4" /> Novo Grupo
                                </button>
                            </div>
                            
                            <div className="grid grid-cols-3 gap-4">
                                {[1, 2, 3].map(i => (
                                    <div key={i} className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl p-5 shadow-sm hover:border-blue-500/50 transition-colors cursor-pointer group">
                                        <div className="flex items-center justify-between mb-4">
                                            <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 dark:text-blue-400">
                                                <FolderTree className="w-5 h-5" />
                                            </div>
                                            <button className="text-slate-400 hover:text-slate-900 dark:hover:text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                                <Settings2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <h3 className="font-bold text-slate-900 dark:text-white">Grupo Exemplo {i}</h3>
                                        <p className="text-xs text-slate-500 dark:text-white/40 mt-1">45 produtos vinculados</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* DRAWER / SLIDE-OUT PANEL (OPÇÃO B) */}
            <div className={`fixed inset-0 z-50 flex justify-end transition-all duration-300 ${isDrawerOpen ? 'visible' : 'invisible'}`}>
                {/* Backdrop */}
                <div 
                    className={`absolute inset-0 bg-slate-900/20 dark:bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${isDrawerOpen ? 'opacity-100' : 'opacity-0'}`}
                    onClick={() => setIsDrawerOpen(false)}
                />
                
                {/* Panel */}
                <div className={`relative w-[450px] max-w-full bg-white dark:bg-[#111] h-full shadow-2xl flex flex-col transition-transform duration-300 ${isDrawerOpen ? 'translate-x-0' : 'translate-x-full'}`}>
                    <div className="p-6 border-b border-slate-200 dark:border-white/5 flex items-center justify-between">
                        <div>
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Grupos Comerciais (Drawer)</h2>
                            <p className="text-sm text-slate-500 dark:text-white/40">Visão rápida sem sair da tabela</p>
                        </div>
                        <button onClick={() => setIsDrawerOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-white/5 text-slate-500 transition-colors">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-6">
                        <button className="w-full mb-6 flex items-center justify-center gap-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 px-4 py-3 rounded-xl text-sm font-medium hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors border border-blue-200 dark:border-blue-800/30">
                            <Plus className="w-4 h-4" /> Criar Novo Grupo
                        </button>

                        <div className="space-y-3">
                            {[1, 2, 3, 4, 5].map(i => (
                                <div key={i} className="flex items-center justify-between p-4 rounded-xl border border-slate-200 dark:border-white/5 hover:border-blue-500/30 transition-colors group">
                                    <div className="flex items-center gap-3">
                                        <FolderTree className="w-5 h-5 text-slate-400" />
                                        <div>
                                            <div className="text-sm font-bold text-slate-900 dark:text-white">Grupo {i}</div>
                                            <div className="text-xs text-slate-500 dark:text-white/40">12 produtos</div>
                                        </div>
                                    </div>
                                    <button className="text-slate-400 hover:text-slate-900 dark:hover:text-white opacity-0 group-hover:opacity-100 transition-opacity">
                                        <Settings2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

        </div>
    )
}
