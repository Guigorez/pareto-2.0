"use client"

import React, { useState } from 'react'
import Link from 'next/link'
import { 
    ArrowLeft, 
    Globe, 
    Box, 
    ShieldAlert, 
    Factory,
    ArrowDownRight,
    ArrowUpRight,
    FileText,
    Calculator,
    CheckCircle2,
    X,
    TrendingUp,
    Plus,
    Pencil,
    Wallet
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useInventoryHistory, useProductProfile, useUpsertProductProfile } from '@/hooks/use-product-profile'
import { SmartDatePicker } from '@/components/ui/smart-calendar'
import { DateRange } from 'react-day-picker'

// --- Mock Data (In a real app, fetch based on SKU) ---
const getProductData = (sku: string) => ({
    sku: sku,
    name: 'Mixer FY-7019A 400W - 220V',
    group: 'Geral',
    image: 'https://images.unsplash.com/photo-1584916201218-f4242ceb4809?q=80&w=600&auto=format&fit=crop',
})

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
    comprimento: 50,
    largura: 30,
    altura: 30,
    peso: 4.5,
    espacoM3: 0.045,
    paleteTotal: 120,
    qcScore: 98.5,
    qcProblems: 'Embalagem amassada (1.5%)'
}

const parseNum = (val: any) => parseFloat(String(val).replace(',', '.')) || 0;

export default function ProductDetailPage({ params }: { params: Promise<{ sku: string }> }) {
    const { sku } = React.use(params)
    const product = getProductData(sku)
    
    const { data: realProfile } = useProductProfile(sku)
    const { mutate: upsertProfile } = useUpsertProductProfile()

    const { data: historyData, isLoading: isLoadingHistory } = useInventoryHistory(sku)
    const [kardexList, setKardexList] = useState<any[]>([])
    const [kardexDate, setKardexDate] = useState<DateRange | undefined>()

    // Transforma os snapshots diários em linhas de Kardex (com agrupamento mensal de saídas)
    React.useEffect(() => {
        if (!historyData || historyData.length === 0) {
            setKardexList(prev => prev.length === 0 ? prev : [])
            return
        }

        // historyData já vem ordenado descrescente do backend, mas vamos ordenar crescente para calcular diferenças
        const sorted = [...historyData].sort((a, b) => new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime())
        
        let processedRows: any[] = []
        let lastQty = 0

        // Agrupadores de vendas por mês (chave: 'YYYY-MM')
        const monthlySales: Record<string, number> = {}

        sorted.forEach((snap, i) => {
            if (i === 0) {
                lastQty = snap.quantity
                // Adiciona o saldo inicial como primeira entrada
                processedRows.push({
                    id: `init-${snap.id}`,
                    date: snap.snapshot_date,
                    type: 'IN',
                    doc: 'Saldo Inicial',
                    qty: snap.quantity,
                    balance: snap.quantity
                })
                return
            }

            const diff = snap.quantity - lastQty
            
            if (diff > 0) {
                // Entrada (Reposição/Devolução) - mantemos no dia exato
                processedRows.push({
                    id: `in-${snap.id}`,
                    date: snap.snapshot_date,
                    type: 'IN',
                    doc: 'Entrada/Ajuste',
                    qty: diff,
                    balance: snap.quantity
                })
            } else if (diff < 0) {
                // Saída (Vendas) - acumulamos no mês
                const monthKey = snap.snapshot_date.substring(0, 7) // 'YYYY-MM'
                monthlySales[monthKey] = (monthlySales[monthKey] || 0) + diff
                
                // Nós não criamos a linha OUT ainda, vamos criar depois agrupadas
            }
            
            lastQty = snap.quantity
        })

        // Agora adicionamos as linhas agregadas de Vendas Mensais (todo dia 01)
        Object.entries(monthlySales).forEach(([monthKey, totalDiff]) => {
            const [year, month] = monthKey.split('-')
            processedRows.push({
                id: `out-${monthKey}`,
                date: `${year}-${month}-01`,
                type: 'OUT',
                doc: `Vendas ${month}/${year}`,
                qty: totalDiff,
                // O balance exato no dia 01 agrupado é complexo de calcular em retrospecto nesta simulação simples, 
                // então deixaremos "-" ou um valor aproximado. Como é só visualização:
                balance: '-'
            })
        })

        // Ordena tudo descrescente (mais recente primeiro)
        processedRows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

        // Recalcula os balances de cima para baixo (do mais antigo pro mais novo)
        // Isso garante que o Kardex mostre a matemática perfeita
        let currentBalance = 0;
        const chronological = [...processedRows].reverse()
        chronological.forEach(row => {
            if (row.qty) currentBalance += row.qty
            row.balance = currentBalance
        })
        
        // Reverte de volta para descrescente (view final)
        setKardexList(chronological.reverse())

    }, [historyData])

    // Modal State
    const [modalStep, setModalStep] = useState(0) // 0: Closed, 1: Form, 2: CMV, 3: Success

    // Edit States for Cards
    const [editFornecedor, setEditFornecedor] = useState(false)
    const [editAduaneira, setEditAduaneira] = useState(false)
    const [editLogistica, setEditLogistica] = useState(false)
    const [editArmazenagem, setEditArmazenagem] = useState(false)
    const [editHeader, setEditHeader] = useState(false)
    
    // Data States for Cards
    const [fornecedorData, setFornecedorData] = useState({ ...fornecedor, moq: String(fornecedor.moq), leadTime: String(fornecedor.leadTime) })
    const [aduaneiraData, setAduaneiraData] = useState({ ...aduaneira, taxCredit: "0", costPrice: "0" })
    const [headerData, setHeaderData] = useState({ imageUrl: "" })
    const [logisticaData, setLogisticaData] = useState({
        ...logistica,
        comprimento: String(logistica.comprimento),
        largura: String(logistica.largura),
        altura: String(logistica.altura),
        peso: String(logistica.peso),
        qcScore: String(logistica.qcScore)
    })
    const [armazenagemData, setArmazenagemData] = useState({ taxa: "45.00", unPorPallet: "120" })
    
    React.useEffect(() => {
        if (realProfile) {
            setHeaderData(prev => ({
                ...prev,
                imageUrl: realProfile.image_url || prev.imageUrl,
            }));
            setFornecedorData(prev => ({
                ...prev,
                nome: realProfile.supplier_name || prev.nome,
                moq: realProfile.supplier_moq != null ? String(realProfile.supplier_moq) : prev.moq,
                leadTime: realProfile.supplier_lead_time != null ? String(realProfile.supplier_lead_time) : prev.leadTime,
            }));
            setAduaneiraData(prev => ({
                ...prev,
                ncm: realProfile.ncm || prev.ncm,
                ean: realProfile.ean || prev.ean,
                taxCredit: realProfile.tax_credit != null ? String(realProfile.tax_credit) : prev.taxCredit,
                costPrice: realProfile.cost_price != null ? String(realProfile.cost_price) : prev.costPrice,
            }));
            setLogisticaData(prev => ({
                ...prev,
                comprimento: realProfile.length_cm != null ? String(realProfile.length_cm) : prev.comprimento,
                largura: realProfile.width_cm != null ? String(realProfile.width_cm) : prev.largura,
                altura: realProfile.height_cm != null ? String(realProfile.height_cm) : prev.altura,
                peso: realProfile.weight_kg != null ? String(realProfile.weight_kg) : prev.peso,
                qcScore: realProfile.qc_score != null ? String(realProfile.qc_score) : prev.qcScore,
                qcProblems: realProfile.qc_problems || prev.qcProblems
            }));
            setArmazenagemData(prev => ({
                ...prev,
                taxa: realProfile.storage_cost_m2 != null ? String(realProfile.storage_cost_m2) : prev.taxa,
                unPorPallet: realProfile.units_per_pallet != null ? String(realProfile.units_per_pallet) : prev.unPorPallet,
            }));
        }
    }, [realProfile]);

    const handleSaveHeader = () => {
        if (editHeader) {
            upsertProfile({
                productSku: sku,
                payload: {
                    image_url: headerData.imageUrl
                }
            })
        }
        setEditHeader(!editHeader)
    }

    const handleSaveFornecedor = () => {
        if (editFornecedor) {
            upsertProfile({
                productSku: sku,
                payload: {
                    supplier_name: fornecedorData.nome,
                    qc_score: parseNum(logisticaData.qcScore),
                    qc_problems: logisticaData.qcProblems,
                    supplier_lead_time: parseNum(fornecedorData.leadTime)
                }
            })
        }
        setEditFornecedor(!editFornecedor)
    }

    const handleSaveLogistica = () => {
        if (editLogistica) {
            upsertProfile({
                productSku: sku,
                payload: {
                    length_cm: parseNum(logisticaData.comprimento),
                    width_cm: parseNum(logisticaData.largura),
                    height_cm: parseNum(logisticaData.altura),
                    weight_kg: parseNum(logisticaData.peso)
                }
            })
        }
        setEditLogistica(!editLogistica)
    }

    const handleSaveAduaneira = () => {
        if (editAduaneira) {
            upsertProfile({
                productSku: sku,
                payload: {
                    ncm: aduaneiraData.ncm,
                    ean: aduaneiraData.ean,
                    tax_credit: parseNum(aduaneiraData.taxCredit),
                    cost_price: parseNum(aduaneiraData.costPrice)
                }
            })
        }
        setEditAduaneira(!editAduaneira)
    }

    const handleSaveArmazenagem = () => {
        if (editArmazenagem) {
            upsertProfile({
                productSku: sku,
                payload: {
                    storage_cost_m2: parseNum(armazenagemData.taxa),
                    units_per_pallet: parseNum(armazenagemData.unPorPallet)
                }
            })
        }
        setEditArmazenagem(!editArmazenagem)
    }
    
    // Cálculos para o CMV
    const oldStock = kardexList.length > 0 ? kardexList[0].balance : 0
    const oldCost = 39.64
    const newStock = 500
    const [newCostStr, setNewCostStr] = useState('42.50')
    const newCost = parseFloat(newCostStr) || 0
    const newCMV = ((oldStock * oldCost) + (newStock * newCost)) / (oldStock + newStock)
    const diff = newCMV - oldCost

    const fmtMoney = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n)

    const handleSaveNewEntry = () => {
        // Simulando a adição de um novo registro no Kardex após o fluxo de CMV
        const newEntry = {
            id: Date.now(),
            date: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).replace(',', ''),
            type: 'IN',
            doc: 'PO-2023-0902',
            qty: newStock,
            balance: oldStock + newStock
        }
        setKardexList([newEntry, ...kardexList])
        setModalStep(3)
    }

    return (
        <div className="w-full max-w-7xl mx-auto p-8 animate-in fade-in duration-300">
            {/* Header da Página */}
            <div className="flex items-center gap-4 mb-8">
                <Link 
                    href="/vendas/inventario"
                    className="w-10 h-10 rounded-full border border-slate-200 dark:border-white/10 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/5 transition-colors shrink-0"
                >
                    <ArrowLeft className="w-5 h-5 text-slate-600 dark:text-white" />
                </Link>
                <div className="flex flex-col gap-2">
                    <div className="relative group shrink-0 w-14 h-14">
                        {realProfile?.image_url ? (
                            <img 
                                src={realProfile.image_url} 
                                alt={product.name}
                                className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-white/10 shadow-sm"
                            />
                        ) : (
                            <div className="w-14 h-14 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex items-center justify-center shadow-sm">
                                <Box className="w-6 h-6 text-slate-300 dark:text-white/20" />
                            </div>
                        )}
                        <button type="button" onClick={handleSaveHeader} className="absolute -top-2 -right-2 bg-white dark:bg-[#222] border border-slate-200 dark:border-white/10 rounded-full p-1 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity z-10">
                            {editHeader ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <Pencil className="w-3 h-3 text-slate-500" />}
                        </button>
                    </div>
                    {editHeader && (
                        <input 
                            type="text" 
                            placeholder="URL da Imagem" 
                            value={headerData.imageUrl} 
                            onChange={e => setHeaderData({...headerData, imageUrl: e.target.value})} 
                            className="w-48 text-xs bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none text-slate-900 dark:text-white absolute mt-16 z-20 shadow-lg"
                        />
                    )}
                </div>
                <div>
                    <div className="flex items-center gap-3">
                        <span className="bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-white text-[10px] uppercase tracking-widest px-2 py-0.5 rounded font-mono transition-colors">
                            {product.group} &bull; {product.sku}
                        </span>
                    </div>
                    <h2 className="text-3xl font-bold text-slate-900 dark:text-white mt-1 transition-colors">{realProfile?.display_name || product.name}</h2>
                </div>
            </div>

            {/* Grid Principal */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                
                {/* Coluna Esquerda: Fichas Técnicas */}
                <div className="col-span-1 md:col-span-4 flex flex-col gap-6">
                    {/* Ficha Fornecedor */}
                    <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl p-5 shadow-sm transition-colors group relative">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-xs font-mono text-slate-500 dark:text-white/40 uppercase tracking-widest flex items-center gap-2 transition-colors">
                                <Factory className="w-4 h-4" /> Ficha do Fornecedor
                            </h3>
                            <button type="button" onClick={handleSaveFornecedor} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors opacity-0 group-hover:opacity-100">
                                {editFornecedor ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Pencil className="w-4 h-4" />}
                            </button>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Nome Principal</p>
                                {editFornecedor ? (
                                    <input type="text" value={fornecedorData.nome} onChange={e => setFornecedorData({...fornecedorData, nome: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-medium transition-colors">{fornecedorData.nome}</p>
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-white/40 transition-colors flex items-center gap-1"><ShieldAlert className="w-3 h-3" /> QC Score</p>
                                    {editFornecedor ? (
                                        <div className="flex flex-col gap-1 mt-1">
                                            <input type="text" value={logisticaData.qcScore} onChange={e => setLogisticaData({...logisticaData, qcScore: e.target.value})} className="w-full text-sm bg-slate-50 dark:bg-white/5 border border-emerald-200 dark:border-emerald-500/30 rounded px-2 py-1 outline-none font-mono text-emerald-600 dark:text-emerald-400" />
                                            <input type="text" value={logisticaData.qcProblems} onChange={e => setLogisticaData({...logisticaData, qcProblems: e.target.value})} className="w-full text-xs bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none text-slate-600 dark:text-white/70" />
                                        </div>
                                    ) : (
                                        <div className="flex flex-col">
                                            <p className="text-sm font-mono text-emerald-600 dark:text-emerald-400 transition-colors">
                                                {parseNum(logisticaData.qcScore)}<span className="text-xs text-emerald-600/50 dark:text-emerald-400/50 ml-1">%</span>
                                            </p>
                                            <p className="text-[10px] text-slate-500 dark:text-white/40 truncate transition-colors">{logisticaData.qcProblems}</p>
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Lead Time</p>
                                    {editFornecedor ? (
                                        <input type="text" value={fornecedorData.leadTime} onChange={e => setFornecedorData({...fornecedorData, leadTime: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                    ) : (
                                        <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{parseNum(fornecedorData.leadTime)} dias</p>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Ficha Aduaneira */}
                    <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl p-5 shadow-sm transition-colors group relative">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-xs font-mono text-slate-500 dark:text-white/40 uppercase tracking-widest flex items-center gap-2 transition-colors">
                                <Globe className="w-4 h-4" /> Dados Aduaneiros & Cadastrais
                            </h3>
                            <button type="button" onClick={handleSaveAduaneira} className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors opacity-0 group-hover:opacity-100">
                                {editAduaneira ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Pencil className="w-4 h-4" />}
                            </button>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">NCM</p>
                                {editAduaneira ? (
                                    <input type="text" value={aduaneiraData.ncm} onChange={e => setAduaneiraData({...aduaneiraData, ncm: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{aduaneiraData.ncm}</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Crédito de ICMS</p>
                                {editAduaneira ? (
                                    <input type="text" value={aduaneiraData.taxCredit} onChange={e => setAduaneiraData({...aduaneiraData, taxCredit: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{fmtMoney(parseNum(aduaneiraData.taxCredit))}</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">EAN (Código de Barras)</p>
                                {editAduaneira ? (
                                    <input type="text" value={aduaneiraData.ean} onChange={e => setAduaneiraData({...aduaneiraData, ean: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{aduaneiraData.ean}</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">CMV (Custo de Venda)</p>
                                {editAduaneira ? (
                                    <input type="text" value={aduaneiraData.costPrice} onChange={e => setAduaneiraData({...aduaneiraData, costPrice: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{fmtMoney(parseNum(aduaneiraData.costPrice))}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Logística & Qualidade */}
                    <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl p-5 shadow-sm transition-colors group relative">
                        <button type="button" onClick={handleSaveLogistica} className="absolute top-4 right-4 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors opacity-0 group-hover:opacity-100">
                            {editLogistica ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Pencil className="w-4 h-4" />}
                        </button>
                        <h3 className="text-xs font-mono text-slate-500 dark:text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2 transition-colors">
                            <Box className="w-4 h-4" /> Dimensões & Logística
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Comprimento</p>
                                {editLogistica ? (
                                    <input type="text" value={logisticaData.comprimento} onChange={e => setLogisticaData({...logisticaData, comprimento: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{parseNum(logisticaData.comprimento)} cm</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Largura</p>
                                {editLogistica ? (
                                    <input type="text" value={logisticaData.largura} onChange={e => setLogisticaData({...logisticaData, largura: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{parseNum(logisticaData.largura)} cm</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Altura</p>
                                {editLogistica ? (
                                    <input type="text" value={logisticaData.altura} onChange={e => setLogisticaData({...logisticaData, altura: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{parseNum(logisticaData.altura)} cm</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Peso</p>
                                {editLogistica ? (
                                    <input type="text" value={logisticaData.peso} onChange={e => setLogisticaData({...logisticaData, peso: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{parseNum(logisticaData.peso)} kg</p>
                                )}
                            </div>
                            <div className="col-span-2 pt-3 mt-1 border-t border-slate-200 dark:border-white/5">
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Volume Espacial</p>
                                <p className="text-sm font-mono text-slate-900 dark:text-white mt-1 transition-colors">
                                    {((parseNum(logisticaData.comprimento) * parseNum(logisticaData.largura) * parseNum(logisticaData.altura)) / 1000000).toFixed(4)}<span className="text-xs text-slate-500 dark:text-white/40 ml-1 transition-colors">m³ por unidade</span>
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Custos de Armazenagem */}
                    <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl p-5 shadow-sm transition-colors group relative">
                        <button type="button" onClick={handleSaveArmazenagem} className="absolute top-4 right-4 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors opacity-0 group-hover:opacity-100">
                            {editArmazenagem ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Pencil className="w-4 h-4" />}
                        </button>
                        <h3 className="text-xs font-mono text-slate-500 dark:text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2 transition-colors">
                            <Wallet className="w-4 h-4" /> Custo de Armazenagem
                        </h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Fatura (arm m² pico)</p>
                                {editArmazenagem ? (
                                    <input type="text" value={armazenagemData.taxa} onChange={e => setArmazenagemData({...armazenagemData, taxa: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">R$ {(parseFloat(armazenagemData.taxa.replace(',', '.')) || 0).toFixed(2)}</p>
                                )}
                            </div>
                            <div>
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Unidades por Pallet</p>
                                {editArmazenagem ? (
                                    <input type="text" value={armazenagemData.unPorPallet} onChange={e => setArmazenagemData({...armazenagemData, unPorPallet: e.target.value})} className="mt-1 w-full text-sm bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded px-2 py-1 outline-none font-mono text-slate-900 dark:text-white" />
                                ) : (
                                    <p className="text-sm text-slate-900 dark:text-white font-mono transition-colors">{armazenagemData.unPorPallet} un</p>
                                )}
                            </div>
                            <div className="col-span-2 pt-3 mt-1 border-t border-slate-200 dark:border-white/5">
                                <p className="text-xs text-slate-500 dark:text-white/40 transition-colors">Custo Estimado por Unidade (Mês)</p>
                                <p className="text-xl font-mono text-emerald-600 dark:text-emerald-400 mt-1 transition-colors">
                                    R$ {((parseFloat(armazenagemData.taxa.replace(',', '.')) || 0) / (parseFloat(armazenagemData.unPorPallet.replace(',', '.')) || 1)).toFixed(2)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Coluna Direita: Kardex */}
                <div className="col-span-1 md:col-span-8">
                    <div className="bg-white dark:bg-[#111] border border-slate-200 dark:border-white/5 rounded-xl flex flex-col h-full overflow-hidden shadow-sm transition-colors relative">
                        <div className="p-5 border-b border-slate-200 dark:border-white/5 flex items-center justify-between transition-colors">
                            <h3 className="text-xs font-mono text-slate-500 dark:text-white/40 uppercase tracking-widest flex items-center gap-2 transition-colors">
                                <FileText className="w-4 h-4" /> Kardex (Extrato de Movimentação)
                            </h3>
                            <div className="flex gap-2 items-center">
                                <SmartDatePicker 
                                    value={kardexDate} 
                                    onChange={setKardexDate} 
                                />
                                <button 
                                    onClick={() => setModalStep(1)}
                                    className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded text-xs font-medium transition-colors flex items-center gap-1 shadow-sm"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Entrada
                                </button>
                            </div>
                        </div>
                        
                        <div className="flex-1 p-0 overflow-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="text-xs text-slate-500 dark:text-white/40 font-mono uppercase bg-slate-50 dark:bg-black/40 transition-colors">
                                    <tr>
                                        <th className="px-6 py-4 font-medium">Data</th>
                                        <th className="px-6 py-4 font-medium">Documento</th>
                                        <th className="px-6 py-4 font-medium">Tipo</th>
                                        <th className="px-6 py-4 font-medium text-right">Qtd</th>
                                        <th className="px-6 py-4 font-medium text-right">Saldo Físico</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-white/5 transition-colors">
                                    {kardexList.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-8 text-center text-slate-500 dark:text-white/40 text-sm">
                                                Nenhuma movimentação registrada.
                                            </td>
                                        </tr>
                                    )}
                                    {kardexList.map(row => (
                                        <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                                            <td className="px-6 py-4 whitespace-nowrap text-slate-600 dark:text-white/70 font-mono transition-colors">{row.date}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-blue-600 dark:text-blue-400 font-mono transition-colors">{row.doc}</td>
                                            <td className="px-6 py-4 whitespace-nowrap">
                                                {row.type === 'IN' ? (
                                                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-400/10 border border-emerald-200 dark:border-transparent px-2 py-0.5 rounded text-xs font-bold transition-colors">
                                                        <ArrowDownRight className="w-3 h-3" /> Entrada
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-400/10 border border-rose-200 dark:border-transparent px-2 py-0.5 rounded text-xs font-bold transition-colors">
                                                        <ArrowUpRight className="w-3 h-3" /> Saída
                                                    </span>
                                                )}
                                            </td>
                                            <td className={cn("px-6 py-4 whitespace-nowrap text-right font-mono font-medium transition-colors", row.qty > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
                                                {row.qty > 0 ? '+' : ''}{row.qty}
                                            </td>
                                            <td className="px-6 py-4 whitespace-nowrap text-right text-slate-900 dark:text-white font-mono font-medium transition-colors">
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
                                        <div className="bg-slate-100 dark:bg-black border border-slate-200 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white">{product.name} ({product.sku})</div>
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
                                        <input type="text" value="PO-2023-0902" readOnly className="w-full bg-white dark:bg-black border border-slate-300 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-medium text-slate-700 dark:text-white/60 mb-2">Quantidade Recebida</label>
                                        <input type="text" value={newStock} readOnly className="w-full bg-white dark:bg-black border border-slate-300 dark:border-white/10 rounded-lg px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none" />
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
                                        <p className="text-lg font-mono text-slate-900 dark:text-white">{oldStock} <span className="text-xs text-slate-400">un</span></p>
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
                            <p className="text-slate-600 dark:text-emerald-500/70 max-w-md mx-auto">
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
