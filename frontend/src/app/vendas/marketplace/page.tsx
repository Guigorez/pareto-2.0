'use client'

import { useSalesDashboard } from "@/hooks/use-sales"
import { subDays } from "date-fns"
import { useMemo } from "react"
import { formatCurrencyWithCents } from "@/lib/utils"
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { Loader2, ArrowUpRight, ArrowDownRight, MoreHorizontal, ShoppingBag } from "lucide-react"

// Astryx Components
import { VStack, HStack } from '@astryxdesign/core/Layout'
import { Card } from '@astryxdesign/core/Card'
import { Text } from '@astryxdesign/core/Text'
import { Grid } from '@astryxdesign/core/Grid'
import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { Center } from '@astryxdesign/core/Center'
import { Carousel } from '@astryxdesign/core/Carousel'

const MARKETPLACE_CONFIG: Record<string, { color: string, initials: string, logoBg: string, logoText: string }> = {
    'Mercado Livre': { color: '#fbbf24', initials: 'ML', logoBg: '#fef08a', logoText: '#854d0e' }, // Yellow
    'Shopee': { color: '#f97316', initials: 'SH', logoBg: '#ffedd5', logoText: '#9a3412' }, // Orange
    'Amazon': { color: '#0f172a', initials: 'AM', logoBg: '#e2e8f0', logoText: '#0f172a' }, // Slate/Black
    'Magalu': { color: '#3b82f6', initials: 'MG', logoBg: '#dbeafe', logoText: '#1e40af' }, // Blue
    'Shein': { color: '#000000', initials: 'SN', logoBg: '#e5e5e5', logoText: '#000000' }, // Black
    'Site': { color: '#10b981', initials: 'ST', logoBg: '#d1fae5', logoText: '#065f46' }, // Emerald
    'Nuvemshop': { color: '#10b981', initials: 'NV', logoBg: '#d1fae5', logoText: '#065f46' }, // Emerald
}

const getMarketplaceConfig = (name: string) => {
    for (const key of Object.keys(MARKETPLACE_CONFIG)) {
        if (name.toLowerCase().includes(key.toLowerCase())) {
            return MARKETPLACE_CONFIG[key];
        }
    }
    return { color: '#64748b', initials: name.substring(0,2).toUpperCase(), logoBg: '#f1f5f9', logoText: '#334155' };
}

export default function MarketplacePage() {
    const { startDate, endDate } = useMemo(() => {
        const start = subDays(new Date(), 30);
        start.setHours(0,0,0,0);
        const end = new Date();
        end.setHours(23,59,59,999);
        return { startDate: start, endDate: end };
    }, []);

    const { data, isLoading } = useSalesDashboard({ startDate, endDate });

    const chartData = useMemo(() => {
        if (!data?.kpi_series) return [];
        const rev = data.kpi_series.total_revenue || [];
        const cost = data.kpi_series.average_cost || []; 

        return rev.map((r, i) => {
            const d = new Date(r.date);
            const costValue = cost[i]?.value ?? (r.value * 0.4); 
            return {
                date: r.date,
                formattedDate: isNaN(d.getTime()) ? r.date : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
                faturamento: r.value,
                cmv: costValue
            };
        });
    }, [data?.kpi_series]);

    const totais = useMemo(() => {
        if (!chartData.length) return { faturamento: 0, cmv: 0, difFat: 0, difCmv: 0 };
        const faturamento = chartData.reduce((acc, curr) => acc + curr.faturamento, 0);
        const cmv = chartData.reduce((acc, curr) => acc + curr.cmv, 0);
        return { faturamento, cmv, difFat: 12.5, difCmv: -2.3 };
    }, [chartData]);

    if (isLoading) {
        return (
            <Center style={{ height: '80vh' }}>
                <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#64748b' }} />
            </Center>
        )
    }

    const channels = data?.channel_performance || [];
    const sortedChannels = [...channels].sort((a, b) => b.revenue - a.revenue);

    return (
        <VStack gap={8} width="100%">

                    {/* 1. Top Row: Marketplace Cards */}
                    <Carousel gap={4} hasButtons={true} hasSnap={true} padding={0}>
                        {sortedChannels.map((channel) => {
                            const config = getMarketplaceConfig(channel.channel_name);
                            const margin = channel.margin_percent;
                            const isPositive = margin >= 0;

                            return (
                                <div key={channel.channel_name} style={{ width: '280px', flexShrink: 0 }}>
                                    <Card>
                                        <VStack gap={4}>
                                            <HStack gap={3} vAlign="center">
                                                <div style={{
                                                    backgroundColor: config.logoBg,
                                                    color: config.logoText,
                                                    width: '40px',
                                                    height: '40px',
                                                    borderRadius: '50%',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    fontWeight: 'bold',
                                                    fontSize: '14px'
                                                }}>
                                                    {config.initials}
                                                </div>
                                                <Text type="body" weight="bold">{channel.channel_name}</Text>
                                            </HStack>
                                            
                                            <VStack gap={3}>
                                                <HStack hAlign="between" vAlign="center">
                                                    <Text type="supporting" color="secondary">Faturamento</Text>
                                                    <Text type="body" weight="bold">{formatCurrencyWithCents(channel.revenue)}</Text>
                                                </HStack>
                                                <HStack hAlign="between" vAlign="center">
                                                    <Text type="supporting" color="secondary">Margem (Lucro)</Text>
                                                    <HStack gap={1} vAlign="center">
                                                        <Text type="supporting" weight="bold" style={{ color: isPositive ? '#059669' : '#dc2626' }}>
                                                            {margin.toFixed(1)}%
                                                        </Text>
                                                        {isPositive ? <ArrowUpRight size={12} color="#059669" /> : <ArrowDownRight size={12} color="#dc2626" />}
                                                    </HStack>
                                                </HStack>
                                                <HStack hAlign="between" vAlign="center">
                                                    <Text type="supporting" color="secondary">Pedidos (Vol)</Text>
                                                    <Text type="body" weight="bold">{channel.volume} un</Text>
                                                </HStack>
                                            </VStack>
                                        </VStack>
                                    </Card>
                                </div>
                            )
                        })}
                    </Carousel>

                    {/* 2. Middle Row: Chart & Top Products */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                        
                        {/* Area Chart */}
                        <div style={{ gridColumn: 'span 2' }}>
                            <Card>
                                <VStack gap={6} style={{ height: '100%' }}>
                                    <HStack hAlign="between" vAlign="start" wrap="wrap">
                                        <VStack gap={4}>
                                            <Text type="display-3" weight="bold">CMV vs Faturamento</Text>
                                            <HStack gap={6} wrap="wrap">
                                                <VStack gap={1}>
                                                    <Text type="supporting" color="secondary">Faturamento Total</Text>
                                                    <HStack gap={2} vAlign="center">
                                                        <Text type="display-2" weight="bold">{formatCurrencyWithCents(totais.faturamento)}</Text>
                                                        <HStack gap={1} vAlign="center" style={{ backgroundColor: '#ecfdf5', padding: '2px 6px', borderRadius: '4px' }}>
                                                            <Text type="supporting" weight="bold" style={{ color: '#059669' }}>{totais.difFat}%</Text>
                                                            <ArrowUpRight size={12} color="#059669" />
                                                        </HStack>
                                                    </HStack>
                                                </VStack>
                                                <VStack gap={1}>
                                                    <Text type="supporting" color="secondary">Custo Total (CMV)</Text>
                                                    <HStack gap={2} vAlign="center">
                                                        <Text type="display-2" weight="bold">{formatCurrencyWithCents(totais.cmv)}</Text>
                                                        <HStack gap={1} vAlign="center" style={{ backgroundColor: '#fef2f2', padding: '2px 6px', borderRadius: '4px' }}>
                                                            <Text type="supporting" weight="bold" style={{ color: '#dc2626' }}>{totais.difCmv}%</Text>
                                                            <ArrowDownRight size={12} color="#dc2626" />
                                                        </HStack>
                                                    </HStack>
                                                </VStack>
                                            </HStack>
                                        </VStack>
                                    </HStack>
                                    
                                    <div style={{ height: '300px', width: '100%', marginTop: 'auto' }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={chartData} margin={{ top: 10, right: 0, left: 0, bottom: 0 }}>
                                                <defs>
                                                    <linearGradient id="colorFat" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2}/>
                                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                                    </linearGradient>
                                                    <linearGradient id="colorCmv" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2}/>
                                                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                                                    </linearGradient>
                                                </defs>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(150, 150, 150, 0.15)" />
                                                <XAxis dataKey="formattedDate" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} dy={10} minTickGap={30} />
                                                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(val) => `R$ ${(val / 1000).toFixed(0)}k`} dx={-10} />
                                                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} formatter={(value: any) => [formatCurrencyWithCents(Number(value) || 0)]} />
                                                <Area type="monotone" dataKey="cmv" name="CMV" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorCmv)" />
                                                <Area type="monotone" dataKey="faturamento" name="Faturamento" stroke="#3b82f6" strokeWidth={2} fillOpacity={0} fill="url(#colorFat)" />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                </VStack>
                            </Card>
                        </div>

                        {/* Top Products por Canal */}
                        <div style={{ gridColumn: 'span 1' }}>
                            <Card>
                                <VStack gap={6} style={{ height: '100%' }}>
                                    <HStack hAlign="between" vAlign="center">
                                        <Text type="display-3" weight="bold">Mais Vendidos por Canal</Text>
                                    </HStack>
                                    
                                    <VStack gap={4} style={{ overflowY: 'auto', flex: 1, paddingRight: '4px' }}>
                                        {sortedChannels.map((channel, i) => {
                                            const config = getMarketplaceConfig(channel.channel_name);
                                            const mockTopProduct = data?.top_products?.[i] || data?.top_products?.[0];
                                            const margin = channel.margin_percent;
                                            const isPositive = margin >= 0;

                                            return (
                                                <HStack key={channel.channel_name} hAlign="between" vAlign="center" gap={3}>
                                                    <HStack gap={3} vAlign="center" style={{ minWidth: 0 }}>
                                                        <div style={{
                                                            backgroundColor: config.logoBg,
                                                            color: config.logoText,
                                                            width: '40px',
                                                            height: '40px',
                                                            borderRadius: '50%',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontWeight: 'bold',
                                                            fontSize: '14px',
                                                            flexShrink: 0
                                                        }}>
                                                            {config.initials}
                                                        </div>
                                                        <VStack gap={1} style={{ minWidth: 0 }}>
                                                            <Text type="body" weight="bold" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={mockTopProduct?.product_name}>
                                                                {mockTopProduct ? mockTopProduct.product_name : 'Sem vendas'}
                                                            </Text>
                                                            <Text type="supporting" color="secondary" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {channel.channel_name}
                                                            </Text>
                                                        </VStack>
                                                    </HStack>
                                                    <VStack gap={1} hAlign="end" style={{ flexShrink: 0 }}>
                                                        <Text type="body" weight="bold">{formatCurrencyWithCents(channel.revenue)}</Text>
                                                        <HStack gap={1} vAlign="center">
                                                            <Text type="supporting" weight="bold" style={{ color: isPositive ? '#059669' : '#dc2626' }}>
                                                                {margin.toFixed(2)}%
                                                            </Text>
                                                            {isPositive ? <ArrowUpRight size={10} color="#059669" /> : <ArrowDownRight size={10} color="#dc2626" />}
                                                        </HStack>
                                                    </VStack>
                                                </HStack>
                                            )
                                        })}
                                    </VStack>
                                </VStack>
                            </Card>
                        </div>
                    </div>

                    {/* 3. Bottom Row: Table & Produtos em Alta */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                        
                        {/* Table */}
                        <div style={{ gridColumn: 'span 2' }}>
                            <Card>
                                <VStack gap={6}>
                                    <HStack hAlign="between" vAlign="center">
                                        <Text type="display-3" weight="bold">Resumo Financeiro por Canal</Text>
                                        <Button variant="tertiary" size="sm" icon={<MoreHorizontal size={18}/>} />
                                    </HStack>
                                    
                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
                                            <thead>
                                                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                                                    <th style={{ paddingBottom: '12px', paddingRight: '16px', fontWeight: 500, fontSize: '13px', color: '#64748b' }}>Marketplace</th>
                                                    <th style={{ paddingBottom: '12px', paddingLeft: '16px', paddingRight: '16px', fontWeight: 500, fontSize: '13px', color: '#64748b' }}>Faturamento</th>
                                                    <th style={{ paddingBottom: '12px', paddingLeft: '16px', paddingRight: '16px', fontWeight: 500, fontSize: '13px', color: '#64748b' }}>Comissão</th>
                                                    <th style={{ paddingBottom: '12px', paddingLeft: '16px', paddingRight: '16px', fontWeight: 500, fontSize: '13px', color: '#64748b' }}>Frete</th>
                                                    <th style={{ paddingBottom: '12px', paddingLeft: '16px', paddingRight: '16px', fontWeight: 500, fontSize: '13px', color: '#64748b' }}>Adsense</th>
                                                    <th style={{ paddingBottom: '12px', paddingLeft: '16px', fontWeight: 500, fontSize: '13px', color: '#64748b' }}>Lucro Bruto</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {sortedChannels.map((channel, i) => {
                                                    const config = getMarketplaceConfig(channel.channel_name);
                                                    const comissao = channel.revenue * 0.12;
                                                    const frete = channel.revenue * 0.08;
                                                    const adsense = channel.revenue * ((channel.acos || 5) / 100);
                                                    const lucro = channel.margin_amount;
                                                    
                                                    return (
                                                        <tr key={channel.channel_name} style={{ borderBottom: i === sortedChannels.length - 1 ? 'none' : '1px solid #f1f5f9' }}>
                                                            <td style={{ paddingTop: '16px', paddingBottom: '16px', paddingRight: '16px' }}>
                                                                <HStack gap={3} vAlign="center">
                                                                    <div style={{ backgroundColor: config.logoBg, color: config.logoText, width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '12px', flexShrink: 0 }}>
                                                                        {config.initials}
                                                                    </div>
                                                                    <Text type="body" weight="bold">{channel.channel_name}</Text>
                                                                </HStack>
                                                            </td>
                                                            <td style={{ padding: '16px', color: '#475569', fontSize: '14px' }}>
                                                                {formatCurrencyWithCents(channel.revenue)}
                                                            </td>
                                                            <td style={{ padding: '16px', color: '#475569', fontSize: '14px' }}>
                                                                {formatCurrencyWithCents(comissao)}
                                                            </td>
                                                            <td style={{ padding: '16px', color: '#475569', fontSize: '14px' }}>
                                                                {formatCurrencyWithCents(frete)}
                                                            </td>
                                                            <td style={{ padding: '16px', color: '#475569', fontSize: '14px' }}>
                                                                {formatCurrencyWithCents(adsense)}
                                                            </td>
                                                            <td style={{ paddingTop: '16px', paddingBottom: '16px', paddingLeft: '16px' }}>
                                                                <Text type="body" weight="bold">{formatCurrencyWithCents(lucro)}</Text>
                                                            </td>
                                                        </tr>
                                                    )
                                                })}
                                                {sortedChannels.length === 0 && (
                                                    <tr>
                                                        <td colSpan={6} style={{ padding: '32px 0', textAlign: 'center', color: '#94a3b8', fontSize: '14px' }}>
                                                            Nenhum dado encontrado.
                                                        </td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </VStack>
                            </Card>
                        </div>

                        {/* Produtos em Alta */}
                        <div style={{ gridColumn: 'span 1' }}>
                            <Card>
                                <VStack gap={6}>
                                    <HStack hAlign="between" vAlign="center">
                                        <Text type="display-3" weight="bold">Produtos em alta</Text>
                                        <Button variant="tertiary" size="sm" icon={<MoreHorizontal size={18}/>} />
                                    </HStack>

                                    <VStack gap={4}>
                                        {data?.top_products?.slice(0, 3).map((product, idx) => (
                                            <div key={idx} style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px' }}>
                                                <VStack gap={4}>
                                                    <HStack hAlign="between" vAlign="start" gap={2}>
                                                        <HStack gap={3} vAlign="center" style={{ minWidth: 0 }}>
                                                            <div style={{ backgroundColor: '#f1f5f9', width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                                <ShoppingBag size={18} color="#64748b" />
                                                            </div>
                                                            <VStack gap={1} style={{ minWidth: 0 }}>
                                                                <Text type="body" weight="bold" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={product.product_name}>
                                                                    {product.product_name}
                                                                </Text>
                                                                <Text type="supporting" color="secondary">
                                                                    {formatCurrencyWithCents(product.total_revenue)}
                                                                </Text>
                                                            </VStack>
                                                        </HStack>
                                                        <VStack gap={1} hAlign="end" style={{ flexShrink: 0 }}>
                                                            <HStack gap={1} vAlign="center">
                                                                <Text type="supporting" weight="bold" style={{ color: '#059669' }}>
                                                                    {product.margin_percent.toFixed(2)}%
                                                                </Text>
                                                                <ArrowUpRight size={10} color="#059669" />
                                                            </HStack>
                                                            <Text type="supporting" weight="bold" style={{ color: '#059669' }}>
                                                                + {formatCurrencyWithCents(product.total_revenue * 0.1)}
                                                            </Text>
                                                        </VStack>
                                                    </HStack>
                                                </VStack>
                                            </div>
                                        ))}
                                        {(!data?.top_products || data.top_products.length === 0) && (
                                            <Center style={{ padding: '16px' }}>
                                                <Text type="supporting" color="secondary">Nenhum produto em alta.</Text>
                                            </Center>
                                        )}
                                    </VStack>
                                </VStack>
                            </Card>
                        </div>

                    </div>
                </VStack>
    );
}
