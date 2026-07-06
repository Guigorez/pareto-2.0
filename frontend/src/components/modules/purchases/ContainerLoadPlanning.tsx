'use client'

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    ChevronLeft, ShieldCheck, Share, MoreHorizontal, Plus, Minus,
    LayoutGrid, AlertCircle, Truck, Package, ChevronDown, Edit2,
    Trash2, Filter, Settings, Search, List, Grid, RotateCcw,
    CheckSquare, Square, RefreshCw, Scale
} from 'lucide-react';

import { getOrders, PurchaseOrder, PurchaseItem } from '../../../api/purchase';
import PurchaseItemDetailModal from './PurchaseItemDetailModal';
import { PurchaseItemsTable } from './PurchaseItemsTable';
import { usePurchaseConfigs } from '@/hooks/use-app-config';

const ContainerLoadPlanning = () => {
    const searchParams = useSearchParams();
    const initialOrderId = searchParams.get('orderId');

    const [orders, setOrders] = useState<PurchaseOrder[]>([]);
    const [activeOrder, setActiveOrder] = useState<PurchaseOrder | null>(null);
    const [selectedItem, setSelectedItem] = useState<PurchaseItem | null>(null);
    const [loading, setLoading] = useState(true);
    const { cbm_40hc: cbm40hc } = usePurchaseConfigs();

    useEffect(() => {
        loadData();
    }, [initialOrderId]); // Reload if URL param changes

    const loadData = async () => {
        setLoading(true);
        try {
            const data = await getOrders();
            setOrders(data);

            if (data.length > 0) {
                // If ID in URL, prioritize it
                if (initialOrderId) {
                    const found = data.find(o => o.id === parseInt(initialOrderId));
                    if (found) {
                        setActiveOrder(found);
                    } else {
                        // Fallback to latest if not found
                        setActiveOrder(data[data.length - 1]);
                    }
                } else {
                    // Default to latest
                    setActiveOrder(data[data.length - 1]);
                }
            }
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // Estilo customizado para a textura da parede do container (CSS-in-JS)
    const containerWallStyle = {
        backgroundImage: `repeating-linear-gradient(90deg, 
      transparent, 
      transparent 19px, 
      rgba(0,0,0,0.05) 19px, 
      rgba(0,0,0,0.05) 20px
    )`
    };

    if (loading) return <div className="p-8 text-center text-slate-500">Carregando dados...</div>;

    const noOrder = !activeOrder;

    return (
        <div className="bg-slate-50 min-h-screen p-4 md:p-6 font-sans text-slate-800">

            {/* --- HEADER DA PÁGINA --- */}
            <header className="flex flex-col md:flex-row md:items-center justify-between mb-8">
                <div>
                    <div className="flex items-center gap-2 text-slate-400 text-sm mb-1 cursor-pointer hover:text-violet-600 transition-colors">
                        <ChevronLeft size={14} />
                        <span>Operações de Importação</span>
                    </div>
                    <h1 className="text-3xl font-bold text-slate-800">Planejamento de Carga</h1>
                    <p className="text-slate-500 text-sm mt-1">
                        Gestão para o embarque <span className="font-mono text-violet-600 font-medium">
                            {activeOrder ? `#${activeOrder.name}` : 'Nenhum Selecionado'}
                        </span>
                    </p>
                </div>

                <div className="flex items-center gap-3 mt-4 md:mt-0">
                    <Link href="/compras/novo">
                        <button className="p-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 transition text-slate-500 mr-2">
                            <Plus size={20} />
                        </button>
                    </Link>
                    <Link href="/compras/impostos">
                        <button className="p-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 transition text-slate-500 mr-2 flex items-center gap-2 px-3">
                            <Scale size={18} />
                            <span className="text-xs font-bold text-slate-600 hidden md:inline">Taxas</span>
                        </button>
                    </Link>
                    <button onClick={loadData} className="p-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 transition text-slate-500">
                        <RefreshCw size={20} />
                    </button>

                    <div className="relative group">
                        <button className="flex items-center gap-2 px-4 py-2 bg-white rounded-full shadow-sm border border-slate-100">
                            <ShieldCheck className="text-slate-400" size={18} />
                            <div className="flex flex-col text-left">
                                <span className="text-[10px] text-slate-400 uppercase font-bold">Pedido Atual</span>
                                <span className="text-sm font-semibold leading-tight max-w-[100px] truncate">
                                    {activeOrder ? activeOrder.name : 'Selecione'}
                                </span>
                            </div>
                            <ChevronDown className="text-slate-400" size={18} />
                        </button>
                        {/* Dropdown Simples */}
                        <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-100 hidden group-hover:block z-50">
                            {orders.map(o => (
                                <div
                                    key={o.id}
                                    onClick={() => setActiveOrder(o)}
                                    className="px-4 py-2 hover:bg-slate-50 cursor-pointer text-sm font-medium text-slate-700"
                                >
                                    {o.name}
                                </div>
                            ))}
                        </div>
                    </div>

                    <button className="px-5 py-2.5 bg-slate-900 text-white rounded-full font-medium text-sm hover:bg-slate-800 transition shadow-lg flex items-center gap-2">
                        <span>Exportar Manifesto</span>
                        <Share size={16} />
                    </button>
                </div>
            </header>

            {noOrder ? (
                <div className="text-center py-20 bg-white rounded-3xl border border-dashed border-slate-300">
                    <Package className="mx-auto h-12 w-12 text-slate-300 mb-4" />
                    <h3 className="text-lg font-medium text-slate-900">Nenhum Pedido Encontrado</h3>
                    <p className="text-slate-500 mb-6">Crie um pedido de compra para visualizar aqui.</p>
                </div>
            ) : (
                /* --- GRID PRINCIPAL --- */
                <div className="grid grid-cols-12 gap-6">

                    {/* COLUNA ESQUERDA (Visualização e Métricas) */}
                    <div className="col-span-12 lg:col-span-8 space-y-6">

                        {/* Métricas do Topo */}
                        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 px-4">
                            <div className="text-center">
                                <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Peso (GW)</div>
                                <div className="text-xl font-bold">
                                    {(activeOrder.items?.reduce((acc, item) => acc + (item.total_gross_weight || 0), 0) || 0).toLocaleString('pt-BR')} kg
                                </div>
                            </div>
                            <div className="text-center border-l border-slate-200">
                                <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Volume</div>
                                <div className="text-xl font-bold">
                                    {(activeOrder.items?.reduce((acc, item) => acc + (item.total_cbm || 0), 0) || 0).toFixed(2)} CBM
                                </div>
                            </div>
                            <div className="text-center border-l border-slate-200">
                                <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Itens</div>
                                <div className="text-xl font-bold">{activeOrder.items?.length || 0}</div>
                            </div>
                            <div className="text-center border-l border-slate-200">
                                <div className="text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Produtos (FOB)</div>
                                <div className="text-xl font-bold text-violet-600">
                                    USD {(activeOrder.total_products_value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </div>
                            </div>
                            <div className="text-center border-l border-slate-200 bg-violet-50/30 rounded-lg py-2">
                                <div className="text-violet-500 text-[10px] font-bold uppercase tracking-wider mb-1">Custo Final Est.</div>
                                <div className="text-xl font-extrabold text-violet-700">
                                    R$ {(activeOrder.final_total_cost || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </div>
                            </div>
                        </div>

                        {/* O CONTAINER VISUAL (Representativo) */}
                        <div className="bg-white rounded-3xl p-8 relative shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] overflow-hidden h-[400px] flex items-center justify-center group border border-slate-100">
                            {/* Background Grid Sutil */}
                            <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(#6366f1 1px, transparent 1px)', backgroundSize: '20px 20px' }}></div>

                            {/* O Desenho do Container */}
                            <div className="relative w-full max-w-4xl px-12">
                                <div className="relative w-full aspect-[2.8/1] bg-slate-100 border-4 border-slate-300 rounded-xl shadow-inner overflow-hidden flex flex-col justify-end" style={containerWallStyle}>
                                    <div className="absolute top-0 left-0 w-full h-2 bg-slate-300 z-10"></div>
                                    <div className="absolute bottom-0 left-0 w-full h-3 bg-slate-800 z-10"></div>

                                    <div className="absolute inset-0 flex items-center justify-center text-slate-300 font-bold text-4xl opacity-20 pointer-events-none">
                                        VISUALIZAÇÃO 3D (EM BREVE)
                                    </div>

                                    {/* Placeholder Blocks based on item count */}
                                    <div className="absolute inset-0 p-4 pb-3 pt-6 flex flex-wrap content-end items-end gap-[2px]">
                                        {activeOrder.items?.slice(0, 5).map((item, idx) => (
                                            <div key={idx} className="h-[60%] bg-blue-100 border-2 border-blue-400 rounded-sm relative group/block hover:opacity-100 hover:scale-[1.02] hover:z-10 transition-all cursor-pointer flex items-center justify-center" style={{ width: `${Math.max(10, Math.min(30, (item.total_cbm / cbm40hc) * 100))}%` }}>
                                                <div className="text-center overflow-hidden px-1">
                                                    <span className="block text-[10px] font-mono text-blue-700 font-bold mb-1 truncate">{item.ncm_code}</span>
                                                </div>
                                            </div>
                                        ))}
                                        {/* Espaço Livre (Simulated) */}
                                        <div className="flex-1 h-full border-2 border-dashed border-slate-300 rounded-sm flex flex-col items-center justify-center relative bg-slate-50/50 hover:bg-slate-100 transition-colors cursor-pointer ml-1">
                                            <LayoutGrid className="text-slate-300 mb-1" size={24} />
                                            <span className="text-slate-500 text-xs font-semibold px-2 py-1 rounded">Espaço Livre</span>
                                        </div>
                                    </div>

                                    <div className="absolute top-2 right-4 flex items-center gap-2 opacity-50">
                                        <span className="text-[10px] font-mono font-bold text-slate-400">40' HIGH CUBE (REF)</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* COLUNA DIREITA (Lista de Planejamento - ITENS DO PEDIDO) */}
                    <div className="col-span-12 lg:col-span-4 flex flex-col h-full">
                        <div className="bg-white rounded-3xl p-6 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.05)] h-full flex flex-col border border-slate-100">

                            {/* Header do Card Lateral */}
                            <div className="flex justify-between items-start mb-6">
                                <div>
                                    <div className="text-xs font-bold text-slate-500 bg-slate-100 inline-block px-2 py-1 rounded mb-2">
                                        {activeOrder.status}
                                    </div>
                                    <h2 className="text-lg font-bold text-slate-800">Itens do Pedido</h2>
                                </div>
                                <button className="text-slate-400 hover:text-slate-800">
                                    <Share size={16} />
                                </button>
                            </div>

                            {/* Barra de Ferramentas da Lista */}
                            <div className="flex items-center justify-between mb-4">
                                <div className="bg-slate-50 px-2 py-1 rounded text-xs text-slate-500">
                                    <strong>Fornecedor:</strong> {activeOrder.supplier || 'N/A'}
                                </div>
                            </div>


                            {/* Tabela de Itens (Lista) */}
                            <div className="flex-1 overflow-y-auto pr-2 space-y-3 custom-scrollbar max-h-[500px]">
                                <div className="grid grid-cols-12 text-[10px] font-bold text-slate-400 uppercase tracking-wide px-2">
                                    <div className="col-span-6">Produto</div>
                                    <div className="col-span-3 text-center">Qtd</div>
                                    <div className="col-span-3 text-right">CBM Total</div>
                                </div>

                                {/* Itens do Planejamento REAIS */}
                                {activeOrder.items?.map((item, idx) => (
                                    <div
                                        key={idx}
                                        onClick={() => setSelectedItem(item)}
                                        className="group grid grid-cols-12 items-center bg-white p-2 rounded-lg border border-transparent hover:border-violet-200 hover:bg-violet-50 hover:shadow-md transition cursor-pointer"
                                    >
                                        <div className="col-span-6 flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full bg-slate-300 group-hover:bg-violet-500 transition-colors`}></div>
                                            <div className="overflow-hidden">
                                                <div className="text-xs font-semibold text-slate-700 truncate group-hover:text-violet-700" title={item.product_name}>{item.product_name}</div>
                                                <div className="text-[10px] text-slate-400 truncate">{item.ncm_code}</div>
                                            </div>
                                        </div>
                                        <div className="col-span-3 text-center text-xs text-slate-500 font-mono">
                                            {item.quantity}
                                        </div>
                                        <div className="col-span-3 text-right text-xs font-bold text-violet-600">
                                            {(item.total_cbm || 0).toFixed(2)}
                                        </div>
                                    </div>
                                ))}

                                {(!activeOrder.items || activeOrder.items.length === 0) && (
                                    <div className="text-center py-8 text-slate-400 text-sm">
                                        Nenhum item neste pedido.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                </div>
            )}

            {/* --- TABELA DE ITENS COMPLETA (SPREADSHEET) --- */}
            {!noOrder && (
                <PurchaseItemsTable order={activeOrder} />
            )}

            <PurchaseItemDetailModal
                item={selectedItem}
                open={!!selectedItem}
                onClose={() => setSelectedItem(null)}
            />
        </div>
    );
};

export default ContainerLoadPlanning;
