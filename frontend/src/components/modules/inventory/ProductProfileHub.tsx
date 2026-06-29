import React, { useState } from 'react'
import { ArrowLeft, Box, CheckCircle2, Clock, Package, ShieldAlert, Truck, BarChart2, Save, FileText, Globe, Scale } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
export interface HubProduct {
    id: number;
    sku: string;
    name: string;
    stock: number;
    sales30d: number;
    dailySales: number;
    leadTime: number;
    status: string;
    abc: string;
}

interface ProductProfileHubProps {
    product: HubProduct;
    onBack: () => void;
}

export function ProductProfileHub({ product, onBack }: ProductProfileHubProps) {
    const [buffer, setBuffer] = useState('3');
    
    // Mocks for Phase 1
    const sellThrough = "65%";
    const turnover = "4.2x ao ano";
    const openPOs = [
        { status: 'Produção', qty: 250, date: '15/07' },
        { status: 'Trânsito', qty: 100, date: '30/07' }
    ];
    
    const stockDays = product.dailySales > 0 ? Math.floor(product.stock / product.dailySales) : 999;
    const isRisk = stockDays < product.leadTime;
    
    return (
        <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500 pb-12">
            {/* Header Navigation */}
            <div className="flex items-center gap-4 mb-6">
                <Button variant="outline" size="sm" onClick={onBack} className="text-slate-500">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Voltar ao Catálogo
                </Button>
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-800"></div>
                <Badge variant="secondary" className="bg-blue-50 text-blue-700 hover:bg-blue-50 border-none uppercase tracking-widest text-[10px] font-bold">
                    Visão 360º do Produto
                </Badge>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* BLOCO 1: IDENTIDADE & MASTER DATA (PIM) */}
                <Card className="xl:col-span-1 border-slate-200 dark:border-white/[0.08] shadow-sm">
                    <CardHeader className="pb-4 border-b border-slate-100 dark:border-white/[0.04] bg-slate-50/50 dark:bg-[#050505]">
                        <div className="flex items-start justify-between">
                            <div>
                                <CardTitle className="text-xl font-bold text-slate-900 dark:text-[#ededed]">{product.name}</CardTitle>
                                <CardDescription className="font-mono text-xs mt-1 uppercase text-slate-500">{product.sku}</CardDescription>
                            </div>
                            <div className="w-16 h-16 bg-slate-100 dark:bg-white/[0.04] rounded-lg border border-slate-200 dark:border-white/[0.08] flex items-center justify-center shrink-0">
                                <Package className="w-8 h-8 text-slate-300 dark:text-white/20" />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="pt-6 space-y-6">
                        {/* Ficha Aduaneira */}
                        <div>
                            <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 dark:text-white/40 mb-3 flex items-center gap-2">
                                <Globe className="w-3.5 h-3.5" /> Ficha Aduaneira
                            </h4>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-slate-50 dark:bg-[#050505] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04]">
                                    <p className="text-[10px] text-slate-500 dark:text-white/50 mb-1">EAN / GTIN</p>
                                    <p className="font-mono text-xs font-medium text-slate-700 dark:text-white/80">7891029384756</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-[#050505] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04]">
                                    <p className="text-[10px] text-slate-500 dark:text-white/50 mb-1">NCM</p>
                                    <p className="font-mono text-xs font-medium text-slate-700 dark:text-white/80">8517.62.59</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-[#050505] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04]">
                                    <p className="text-[10px] text-slate-500 dark:text-white/50 mb-1">HS Code</p>
                                    <p className="font-mono text-xs font-medium text-slate-700 dark:text-white/80">851762</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-[#050505] p-3 rounded-lg border border-slate-100 dark:border-white/[0.04]">
                                    <p className="text-[10px] text-slate-500 dark:text-white/50 mb-1">UOM</p>
                                    <p className="font-mono text-xs font-medium text-slate-700 dark:text-white/80">Unidade (Cx)</p>
                                </div>
                            </div>
                        </div>

                        {/* Trava de Segurança */}
                        <div className="pt-4 border-t border-slate-100 dark:border-white/[0.04]">
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 dark:text-white/40 flex items-center gap-2">
                                    <ShieldAlert className="w-3.5 h-3.5" /> Buffer Logístico
                                </h4>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="relative w-24">
                                    <Input 
                                        type="number" 
                                        value={buffer} 
                                        onChange={e => setBuffer(e.target.value)}
                                        className="h-8 font-mono text-sm bg-slate-50 border-slate-200 pr-8"
                                    />
                                    <span className="absolute right-3 top-2 text-xs text-slate-400">un</span>
                                </div>
                                <div className="text-xs text-slate-500 flex-1 leading-tight">
                                    Plataforma lê: <strong className="text-slate-900 dark:text-white tabular-nums font-mono">{Math.max(0, product.stock - parseInt(buffer || '0'))} un</strong>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* MIDDLE COLUMN: MOTOR DE REPOSIÇÃO & FÍSICA */}
                <div className="xl:col-span-2 space-y-6">
                    
                    {/* BLOCO 2: MOTOR DE REPOSIÇÃO */}
                    <Card className="border-slate-200 dark:border-white/[0.08] shadow-sm">
                        <CardHeader className="pb-4 border-b border-slate-100 dark:border-white/[0.04]">
                            <CardTitle className="text-sm font-bold uppercase tracking-widest text-slate-500 dark:text-white/50 flex items-center gap-2">
                                <Clock className="w-4 h-4 text-emerald-500" /> Motor de Reposição
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Saldo Físico</p>
                                    <p className="text-3xl font-bold tabular-nums text-slate-900 font-mono">
                                        {product.stock} <span className="text-sm font-normal text-slate-400 font-sans">un</span>
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Cobertura</p>
                                    <p className={cn("text-3xl font-bold tabular-nums font-mono", isRisk ? "text-red-600" : "text-emerald-600")}>
                                        {stockDays} <span className="text-sm font-normal text-slate-400 font-sans">dias</span>
                                    </p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Sell-Through (30d)</p>
                                    <p className="text-2xl font-bold text-slate-700 mt-1">{sellThrough}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-1">Giro (Turnover)</p>
                                    <p className="text-2xl font-bold text-blue-600 mt-1">{turnover}</p>
                                </div>
                            </div>

                            {/* Open POs Pipeline */}
                            <div className="mt-8 pt-6 border-t border-slate-100 dark:border-white/[0.04]">
                                <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-4 flex items-center gap-2">
                                    <Truck className="w-3.5 h-3.5" /> Pipeline de Compras (Open POs)
                                </h4>
                                <div className="flex items-center gap-2">
                                    {openPOs.map((po, i) => (
                                        <React.Fragment key={i}>
                                            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 flex-1 relative overflow-hidden">
                                                <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500"></div>
                                                <div className="flex justify-between items-center">
                                                    <p className="text-xs font-bold text-slate-700">{po.status}</p>
                                                    <p className="text-[10px] text-slate-400">{po.date}</p>
                                                </div>
                                                <p className="font-mono text-sm font-medium mt-1">{po.qty} un</p>
                                            </div>
                                            {i < openPOs.length - 1 && (
                                                <div className="w-4 border-t-2 border-dashed border-slate-200"></div>
                                            )}
                                        </React.Fragment>
                                    ))}
                                    <div className="w-4 border-t-2 border-dashed border-slate-200"></div>
                                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-2 flex-1 opacity-50">
                                        <p className="text-xs font-bold text-emerald-700">Chegada Prevista</p>
                                        <p className="font-mono text-sm font-medium mt-1 text-emerald-600">350 un totais</p>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* BLOCO 3: FÍSICA E ESPAÇO */}
                    <Card className="border-slate-200 dark:border-white/[0.08] shadow-sm">
                        <CardHeader className="pb-4 border-b border-slate-100 dark:border-white/[0.04]">
                            <CardTitle className="text-sm font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
                                <Scale className="w-4 h-4 text-amber-500" /> Física e Espaço
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <div className="flex flex-col md:flex-row gap-8">
                                <div className="flex-1">
                                    <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-3">Cubagem (Unitária)</h4>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Input placeholder="Peso (kg)" className="h-8 text-xs font-mono" defaultValue="1.2" />
                                        <Input placeholder="Altura (cm)" className="h-8 text-xs font-mono" defaultValue="15" />
                                        <Input placeholder="Largura (cm)" className="h-8 text-xs font-mono" defaultValue="20" />
                                        <Input placeholder="Profund. (cm)" className="h-8 text-xs font-mono" defaultValue="10" />
                                    </div>
                                    <Button size="sm" variant="outline" className="w-full mt-3 h-8 text-xs">
                                        <Save className="w-3 h-3 mr-2" /> Salvar Medidas
                                    </Button>
                                </div>
                                <div className="w-px bg-slate-100 hidden md:block"></div>
                                <div className="flex-1">
                                    <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-3">Consumo de Prateleira</h4>
                                    <div className="flex items-end gap-3 mb-2">
                                        <p className="text-4xl font-bold font-mono tracking-tighter text-amber-600">2.4</p>
                                        <p className="text-sm font-medium text-slate-500 mb-1">m³ totais</p>
                                    </div>
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                        Baseado no saldo atual de {product.stock} unidades. Representa ~12% de uma rua padrão no galpão.
                                    </p>
                                </div>
                            </div>
                            
                            {/* Radar de Idade */}
                            <div className="mt-6 pt-6 border-t border-slate-100">
                                <h4 className="text-[10px] uppercase font-bold tracking-widest text-slate-400 mb-3 flex items-center gap-2">
                                    <BarChart2 className="w-3.5 h-3.5" /> Radar de Idade (Inventory Aging)
                                </h4>
                                <div className="h-6 w-full rounded-full overflow-hidden flex">
                                    <div className="bg-emerald-400 h-full w-[60%]" title="< 30 dias (60%)"></div>
                                    <div className="bg-amber-400 h-full w-[30%]" title="30-90 dias (30%)"></div>
                                    <div className="bg-red-400 h-full w-[10%]" title="> 90 dias (10%)"></div>
                                </div>
                                <div className="flex justify-between text-[10px] font-bold text-slate-500 mt-2">
                                    <span className="text-emerald-600">&lt; 30 dias (Fresco)</span>
                                    <span className="text-amber-600">30 - 90 dias</span>
                                    <span className="text-red-600">&gt; 90 dias (Risco)</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* BLOCO 4: KARDEX (HISTÓRICO) */}
                <Card className="xl:col-span-3 border-slate-200 shadow-sm mt-2">
                    <CardHeader className="pb-4 border-b border-slate-100 flex flex-row items-center justify-between">
                        <CardTitle className="text-sm font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
                            <FileText className="w-4 h-4 text-indigo-500" /> Kardex (Extrato de Movimentação)
                        </CardTitle>
                        <Button size="sm" variant="outline" className="h-7 text-[10px] uppercase tracking-wider">
                            Exportar CSV
                        </Button>
                    </CardHeader>
                    <CardContent className="pt-0 p-0">
                        <table className="w-full text-left text-sm font-sans">
                            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-widest font-mono text-slate-500">
                                <tr>
                                    <th className="px-6 py-3 font-medium">Data / Hora</th>
                                    <th className="px-6 py-3 font-medium">Tipo de Movimento</th>
                                    <th className="px-6 py-3 font-medium">Usuário / Sistema</th>
                                    <th className="px-6 py-3 font-medium text-right">Qtd</th>
                                    <th className="px-6 py-3 font-medium text-right">Saldo Final</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {[
                                    { date: 'Hoje, 14:30', type: 'Saída por Venda (ML)', user: 'API SellerCenter', qty: -5, balance: 145 },
                                    { date: 'Ontem, 09:15', type: 'Entrada por PO #4092', user: 'João Logística', qty: 100, balance: 150 },
                                    { date: '12/06, 16:40', type: 'Ajuste de Inventário', user: 'Maria (Auditoria)', qty: -2, balance: 50 },
                                ].map((row, i) => (
                                    <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                                        <td className="px-6 py-3 text-slate-600 text-xs">{row.date}</td>
                                        <td className="px-6 py-3">
                                            <span className={cn("px-2 py-0.5 rounded text-[10px] font-bold uppercase", 
                                                row.qty > 0 ? "bg-emerald-100 text-emerald-700" : row.qty < 0 && row.type.includes('Venda') ? "bg-blue-100 text-blue-700" : "bg-red-100 text-red-700"
                                            )}>
                                                {row.type}
                                            </span>
                                        </td>
                                        <td className="px-6 py-3 text-slate-500 text-xs">{row.user}</td>
                                        <td className={cn("px-6 py-3 text-right font-mono font-medium", row.qty > 0 ? "text-emerald-600" : "text-red-600")}>
                                            {row.qty > 0 ? '+' : ''}{row.qty}
                                        </td>
                                        <td className="px-6 py-3 text-right font-mono font-bold text-slate-900">{row.balance}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
