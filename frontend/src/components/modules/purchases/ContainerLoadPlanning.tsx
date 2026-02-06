'use client'

import React from 'react';
import {
    ChevronLeft, ShieldCheck, Share, MoreHorizontal, Plus, Minus,
    LayoutGrid, AlertCircle, Truck, Package, ChevronDown, Edit2,
    Trash2, Filter, Settings, Search, List, Grid, RotateCcw,
    CheckSquare, Square
} from 'lucide-react';

const ContainerLoadPlanning = () => {

    // Estilo customizado para a textura da parede do container (CSS-in-JS)
    const containerWallStyle = {
        backgroundImage: `repeating-linear-gradient(90deg, 
      transparent, 
      transparent 19px, 
      rgba(0,0,0,0.05) 19px, 
      rgba(0,0,0,0.05) 20px
    )`
    };

    return (
        <div className="bg-slate-50 min-h-screen p-4 md:p-6 font-sans text-slate-800">

            {/* --- HEADER DA PÁGINA (Mantido, sem o Menu de Navegação) --- */}
            <header className="flex flex-col md:flex-row md:items-center justify-between mb-8">
                <div>
                    <div className="flex items-center gap-2 text-slate-400 text-sm mb-1 cursor-pointer hover:text-violet-600 transition-colors">
                        <ChevronLeft size={14} />
                        <span>Operações de Importação</span>
                    </div>
                    <h1 className="text-3xl font-bold text-slate-800">Planejamento de Carga</h1>
                    <p className="text-slate-500 text-sm mt-1">
                        Gestão de ocupação de container e distribuição de frete para o embarque <span className="font-mono text-violet-600 font-medium">#IMP-2024-X89</span>
                    </p>
                </div>

                <div className="flex items-center gap-3 mt-4 md:mt-0">
                    <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-full shadow-sm border border-slate-100">
                        <ShieldCheck className="text-slate-400" size={18} />
                        <div className="flex flex-col">
                            <span className="text-[10px] text-slate-400 uppercase font-bold">Planejador</span>
                            <span className="text-sm font-semibold leading-tight">Sarah Jenkins</span>
                        </div>
                        <ChevronDown className="text-slate-400" size={18} />
                    </div>

                    <button className="px-5 py-2.5 bg-slate-900 text-white rounded-full font-medium text-sm hover:bg-slate-800 transition shadow-lg flex items-center gap-2">
                        <span>Exportar Manifesto</span>
                        <Share size={16} />
                    </button>

                    <button className="p-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 transition text-slate-500">
                        <MoreHorizontal size={20} />
                    </button>
                </div>
            </header>

            {/* --- GRID PRINCIPAL --- */}
            <div className="grid grid-cols-12 gap-6">

                {/* COLUNA ESQUERDA (Visualização e Métricas) */}
                <div className="col-span-12 lg:col-span-8 space-y-6">

                    {/* Métricas do Topo */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-12 px-4">
                        <div className="text-center">
                            <div className="text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Peso Total</div>
                            <div className="flex items-center justify-center gap-2">
                                <span className="text-2xl font-bold">24,500 kg</span>
                                <span className="px-2 py-0.5 bg-lime-500 text-white text-xs font-bold rounded-full">+92%</span>
                            </div>
                        </div>
                        <div className="text-center border-l border-r border-slate-200">
                            <div className="text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Ocupação (Volume)</div>
                            <div className="flex items-center justify-center gap-2">
                                <span className="text-2xl font-bold">68 CBM</span>
                                <span className="px-2 py-0.5 bg-lime-500 text-white text-xs font-bold rounded-full">+85%</span>
                            </div>
                        </div>
                        <div className="text-center">
                            <div className="text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Alertas Ativos</div>
                            <div className="flex items-center justify-center gap-2">
                                <span className="text-2xl font-bold">2</span>
                                <span className="px-2 py-0.5 bg-violet-600 text-white text-xs font-bold rounded-full">Baixo</span>
                            </div>
                        </div>
                    </div>

                    {/* O CONTAINER VISUAL (Interativo) */}
                    <div className="bg-white rounded-3xl p-8 relative shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] overflow-hidden h-[400px] flex items-center justify-center group border border-slate-100">
                        {/* Background Grid Sutil */}
                        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(#6366f1 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>

                        {/* Controles Zoom (Esquerda) */}
                        <div className="absolute left-6 top-1/2 -translate-y-1/2 flex flex-col gap-2 z-20">
                            <button className="w-10 h-10 rounded-xl bg-white shadow-md flex items-center justify-center text-slate-600 hover:text-violet-600 hover:scale-110 transition border border-slate-100">
                                <Plus size={20} />
                            </button>
                            <div className="w-10 h-16 rounded-xl bg-white shadow-md flex flex-col items-center justify-center gap-2 py-2 border border-slate-100">
                                <div className="w-1 h-8 bg-slate-200 rounded-full relative overflow-hidden">
                                    <div className="absolute bottom-0 w-full h-3/4 bg-violet-600"></div>
                                </div>
                            </div>
                            <button className="w-10 h-10 rounded-xl bg-white shadow-md flex items-center justify-center text-slate-600 hover:text-violet-600 hover:scale-110 transition border border-slate-100">
                                <Minus size={20} />
                            </button>
                        </div>

                        {/* O Desenho do Container */}
                        <div className="relative w-full max-w-4xl px-12">
                            <div className="relative w-full aspect-[2.8/1] bg-slate-100 border-4 border-slate-300 rounded-xl shadow-inner overflow-hidden flex flex-col justify-end" style={containerWallStyle}>
                                <div className="absolute top-0 left-0 w-full h-2 bg-slate-300 z-10"></div>
                                <div className="absolute bottom-0 left-0 w-full h-3 bg-slate-800 z-10"></div>

                                {/* Blocos de Carga */}
                                <div className="absolute inset-0 p-4 pb-3 pt-6 flex flex-wrap content-end items-end gap-[2px]">

                                    {/* Bloco Azul */}
                                    <div className="w-[28%] h-[85%] bg-blue-100 border-2 border-blue-400 rounded-sm relative group/block hover:opacity-100 hover:scale-[1.02] hover:shadow-lg hover:z-10 transition-all cursor-pointer flex items-center justify-center">
                                        <div className="text-center">
                                            <span className="block text-xs font-mono text-blue-700 font-bold mb-1">GRP-A</span>
                                            <span className="text-[10px] text-blue-500">12 Paletes</span>
                                        </div>
                                    </div>

                                    {/* Bloco Roxo (Alerta) */}
                                    <div className="w-[18%] h-[60%] bg-purple-100 border-2 border-purple-400 rounded-sm relative group/block hover:opacity-100 hover:scale-[1.02] hover:shadow-lg hover:z-10 transition-all cursor-pointer flex items-center justify-center">
                                        <div className="w-8 h-8 bg-violet-600 text-white rounded-full flex items-center justify-center shadow-sm ring-2 ring-white">
                                            <AlertCircle size={16} />
                                        </div>
                                    </div>

                                    {/* Coluna Verde (Empilhada) */}
                                    <div className="w-[22%] h-[92%] flex flex-col gap-[2px]">
                                        <div className="h-1/2 w-full bg-emerald-100 border-2 border-emerald-400 rounded-sm relative flex items-center justify-center hover:scale-[1.02] transition-transform">
                                            <span className="text-[10px] font-mono text-emerald-700 font-bold">REF-1</span>
                                        </div>
                                        <div className="h-1/2 w-full bg-emerald-50 border-2 border-emerald-300 border-dashed rounded-sm relative flex items-center justify-center">
                                            <span className="text-[10px] text-emerald-600">Vazio</span>
                                        </div>
                                    </div>

                                    {/* Espaço Livre */}
                                    <div className="flex-1 h-full border-2 border-dashed border-slate-300 rounded-sm flex flex-col items-center justify-center relative bg-slate-50/50 hover:bg-slate-100 transition-colors cursor-pointer ml-1">
                                        <LayoutGrid className="text-slate-300 mb-1" size={24} />
                                        <span className="text-slate-500 text-xs font-semibold px-2 py-1 rounded">Espaço Livre</span>
                                        <span className="text-slate-400 text-[10px] font-mono">12 CBM</span>
                                    </div>
                                </div>

                                {/* Label Tipo Container */}
                                <div className="absolute top-2 right-4 flex items-center gap-2 opacity-50">
                                    <span className="text-[10px] font-mono font-bold text-slate-400">40' HIGH CUBE</span>
                                </div>
                            </div>

                            {/* Régua de Medida Abaixo */}
                            <div className="flex justify-between mt-2 px-1">
                                <div className="h-2 w-px bg-slate-300"></div>
                                <div className="h-px bg-slate-300 flex-1 relative top-1"></div>
                                <span className="text-[10px] text-slate-400 px-2 font-mono">12.03 m (Comprimento Interno)</span>
                                <div className="h-px bg-slate-300 flex-1 relative top-1"></div>
                                <div className="h-2 w-px bg-slate-300"></div>
                            </div>

                            {/* Tooltip Flutuante Container ID */}
                            <div className="absolute -bottom-0 -right-4 bg-white px-4 py-2 rounded-lg shadow-lg border border-slate-100 flex items-center gap-3 z-30 translate-y-1/2">
                                <span className="block w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
                                <span className="text-xs font-semibold text-slate-700">ID do Container: CXMU-892102</span>
                            </div>
                        </div>
                    </div>

                    {/* Cards de Navegação de Cargas */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        {/* Card Ativo */}
                        <div className="bg-white p-4 rounded-xl border border-violet-500 ring-2 ring-violet-500 ring-opacity-10 shadow-lg relative overflow-hidden group cursor-pointer">
                            <div className="absolute top-2 right-2 text-violet-600 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Edit2 size={14} />
                            </div>
                            <div className="text-[10px] uppercase text-slate-400 font-bold mb-1">Visualização Atual</div>
                            <div className="font-mono text-sm font-bold mb-2 text-slate-800">USA-146279BS</div>
                            <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                <div className="h-full bg-violet-600 w-3/4"></div>
                            </div>
                        </div>

                        {/* Próximos Cards */}
                        <div className="bg-white p-4 rounded-xl border border-transparent hover:border-slate-200 transition shadow-sm opacity-60 hover:opacity-100 cursor-pointer">
                            <div className="text-[10px] uppercase text-slate-400 font-bold mb-1">Próximo</div>
                            <div className="font-mono text-sm font-bold mb-2 text-slate-800">USA-146280BS</div>
                            <div className="flex gap-1 mt-2 text-slate-300">
                                <Truck size={18} />
                                <Package size={18} />
                            </div>
                        </div>

                        <div className="bg-white p-4 rounded-xl border border-transparent hover:border-slate-200 transition shadow-sm opacity-60 hover:opacity-100 cursor-pointer">
                            <div className="text-[10px] uppercase text-slate-400 font-bold mb-1">Pendente</div>
                            <div className="font-mono text-sm font-bold mb-2 text-slate-800">USA-146281BS</div>
                            <div className="flex gap-1 mt-2 text-slate-300">
                                <Truck size={18} />
                            </div>
                        </div>

                        {/* Botão Adicionar */}
                        <div className="bg-white p-4 rounded-xl border-2 border-dashed border-slate-200 flex items-center justify-center text-slate-400 cursor-pointer hover:border-violet-600 hover:text-violet-600 transition">
                            <Plus size={24} />
                        </div>
                    </div>
                </div>

                {/* COLUNA DIREITA (Lista de Planejamento) */}
                <div className="col-span-12 lg:col-span-4 flex flex-col h-full">
                    <div className="bg-white rounded-3xl p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] h-full flex flex-col border border-slate-100">

                        {/* Header do Card Lateral */}
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <div className="text-xs font-bold text-slate-500 bg-slate-100 inline-block px-2 py-1 rounded mb-2">C2-11_1</div>
                                <h2 className="text-lg font-bold text-slate-800">Planejamento</h2>
                            </div>
                            <button className="text-slate-400 hover:text-slate-800">
                                <Share size={16} />
                            </button>
                        </div>

                        {/* Botões de Ação */}
                        <div className="flex gap-2 mb-6">
                            <button className="flex-1 py-2 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition">Remover Atrib.</button>
                            <button className="flex-1 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition shadow-md flex items-center justify-center gap-1">
                                <Plus size={12} /> Novo Plano
                            </button>
                        </div>

                        {/* Barra de Ferramentas da Lista */}
                        <div className="flex items-center justify-between mb-4">
                            <button className="text-xs font-semibold text-red-500 flex items-center gap-1 hover:underline">
                                <RotateCcw size={14} /> Limpar Plano
                            </button>
                            <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                                <button className="p-1 rounded bg-white shadow-sm text-slate-800"><List size={16} /></button>
                                <button className="p-1 rounded text-slate-400 hover:text-slate-600"><Grid size={16} /></button>
                                <button className="p-1 rounded text-slate-400 hover:text-slate-600"><Search size={16} /></button>
                            </div>
                        </div>

                        {/* Tabela de Itens (Lista) */}
                        <div className="flex-1 overflow-y-auto pr-2 space-y-3 custom-scrollbar">
                            <div className="grid grid-cols-12 text-[10px] font-bold text-slate-400 uppercase tracking-wide px-2">
                                <div className="col-span-4">Item</div>
                                <div className="col-span-4">Veículo/Cont</div>
                                <div className="col-span-2 text-center">Seq</div>
                                <div className="col-span-2 text-right">Ações</div>
                            </div>

                            {/* Itens do Planejamento */}
                            {[
                                { name: 'Peças_Eletricas', color: 'bg-slate-300', seq: '01' },
                                { name: 'Comp_Auto', color: 'bg-violet-600', seq: '02' },
                                { name: 'Rolos_Tex', color: 'bg-slate-300', seq: '03' },
                                { name: 'Vidro_Fragil', color: 'bg-slate-300', seq: '04' },
                                { name: 'Viga_Aco', color: 'bg-slate-300', seq: '05' },
                            ].map((item, idx) => (
                                <div key={idx} className="group grid grid-cols-12 items-center bg-white p-2 rounded-lg border border-transparent hover:border-slate-200 shadow-sm transition cursor-pointer">
                                    <div className="col-span-4 flex items-center gap-2">
                                        <div className={`w-2 h-2 rounded-full ${item.color}`}></div>
                                        <span className="text-xs font-semibold text-slate-700">{item.name}</span>
                                    </div>
                                    <div className="col-span-4 text-xs text-slate-500 font-mono">D17_CAMINHAO_2</div>
                                    <div className="col-span-2 text-center text-xs font-bold text-violet-600">{item.seq}</div>
                                    <div className="col-span-2 flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition">
                                        <button className="text-slate-400 hover:text-violet-600"><Edit2 size={12} /></button>
                                        <button className="text-slate-400 hover:text-red-500"><Trash2 size={12} /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* --- BOTTOM SECTION (Freight & Gantt) --- */}
                <div className="col-span-12 grid grid-cols-1 md:grid-cols-4 gap-6 mt-2">

                    {/* Unidades de Frete */}
                    <div className="col-span-1 bg-white rounded-3xl p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] border border-slate-100">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-bold text-slate-800">Unidades de Frete</h3>
                            <div className="text-xs text-slate-500 flex items-center gap-1 cursor-pointer hover:text-violet-600">
                                Pedidos de Frete <ChevronDown size={14} />
                            </div>
                        </div>
                        <div className="space-y-3">
                            {[
                                { id: '6477715203', label: 'Eletrônicos', w: '100kg' },
                                { id: '6477715204', label: 'Peças Auto', w: '850kg' }
                            ].map((unit, i) => (
                                <div key={i} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl hover:bg-white hover:shadow-md transition cursor-pointer border border-transparent hover:border-slate-100">
                                    <div className="flex items-center gap-3">
                                        <Square size={16} className="text-slate-300" />
                                        <div>
                                            <div className="text-xs font-bold text-slate-800">{unit.id}</div>
                                            <div className="text-[10px] text-slate-400">{unit.label}</div>
                                        </div>
                                    </div>
                                    <span className="text-xs font-mono font-medium text-slate-500">{unit.w}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Gráfico de Gantt (Timeline) */}
                    <div className="col-span-1 md:col-span-3 bg-white rounded-3xl p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] overflow-x-auto border border-slate-100">
                        <div className="flex items-center justify-between mb-6 min-w-[600px]">
                            <div className="flex items-center gap-4">
                                <h3 className="font-bold text-slate-800">Cronograma Gantt</h3>
                                <div className="px-3 py-1 bg-slate-100 rounded-lg text-xs font-medium text-slate-500">Junho 2024</div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center text-slate-500 hover:text-violet-600"><Minus size={14} /></button>
                                <button className="px-3 h-6 rounded bg-slate-900 text-white flex items-center justify-center text-xs font-bold">Zoom</button>
                                <button className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center text-slate-500 hover:text-violet-600"><Plus size={14} /></button>
                                <div className="w-px h-4 bg-slate-300 mx-2"></div>
                                <button className="text-slate-400 hover:text-violet-600"><Filter size={18} /></button>
                                <button className="text-slate-400 hover:text-violet-600"><Settings size={18} /></button>
                            </div>
                        </div>

                        {/* Cabeçalho do Gantt */}
                        <div className="flex border-b border-slate-200 pb-2 min-w-[600px]">
                            {['14 Jun', '15 Jun', '16 Jun', '17 Jun'].map((date, i) => (
                                <div key={i} className={`w-1/4 ${i > 0 ? 'border-l border-slate-100 pl-2' : ''}`}>
                                    <div className="text-xs font-bold text-slate-800">{date}</div>
                                    <div className="flex justify-between text-[10px] text-slate-400 mt-1 pr-4">
                                        <span>06:00</span><span className={i === 1 ? 'font-bold text-slate-800' : ''}>12:00</span><span>18:00</span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Corpo do Gantt */}
                        <div className="relative pt-4 min-w-[600px] h-[120px]">
                            {/* Linha Vermelha de Tempo Atual */}
                            <div className="absolute top-0 bottom-0 w-px bg-red-500 z-10 left-[42%] pointer-events-none">
                                <div className="w-2 h-2 bg-red-500 rounded-full -ml-[3px] -mt-1"></div>
                            </div>

                            {/* Linha 1 */}
                            <div className="relative h-10 mb-2 flex items-center">
                                <div className="absolute left-0 w-[42%] h-8 bg-violet-600 rounded-lg flex items-center justify-between px-3 text-white shadow-md hover:bg-violet-700 cursor-pointer transition">
                                    <span className="text-[10px] font-bold">SLO_MADRID</span>
                                    <span className="text-[10px] opacity-80">6477715203</span>
                                </div>
                                <div className="absolute left-[65%] w-[15%] h-8 bg-slate-200 rounded-lg flex items-center justify-center px-2 text-slate-500">
                                    <span className="text-[10px] font-bold">SLO_BERLIN</span>
                                </div>
                                <div className="absolute left-[82%] w-[18%] h-8 bg-slate-200 rounded-lg flex items-center justify-center px-2 text-slate-500">
                                    <span className="text-[10px] font-bold">SLO_BERLIN</span>
                                </div>
                            </div>

                            {/* Linha 2 */}
                            <div className="relative h-10 flex items-center">
                                <div className="absolute left-0 w-[20%] h-8 bg-violet-400 rounded-lg flex items-center justify-center px-2 text-white">
                                    <span className="text-[10px] font-bold">_MADRID</span>
                                </div>
                                <div className="absolute left-[22%] w-[18%] h-8 bg-violet-100 border border-violet-200 rounded-lg flex items-center justify-center px-2 text-slate-600">
                                    <span className="text-[10px] font-bold">6477715203</span>
                                </div>
                                <div className="absolute left-[42%] w-[10%] h-8 bg-slate-200 rounded-lg flex items-center justify-center px-1 text-slate-500">
                                    <span className="text-[10px] font-bold truncate">...</span>
                                </div>
                                <div className="absolute left-[65%] w-[35%] h-8 bg-violet-600 rounded-lg flex items-center justify-between px-3 text-white shadow-md hover:bg-violet-700 cursor-pointer transition">
                                    <span className="text-[10px] font-bold">SLO_BERLIN</span>
                                    <span className="text-[10px] opacity-80">6477715203</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default ContainerLoadPlanning;
