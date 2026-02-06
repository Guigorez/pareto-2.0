import { ChannelPerformance } from "@/types/dashboard"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

interface ChannelChartProps {
    channels: ChannelPerformance[]
}

export function ChannelChart({ channels }: ChannelChartProps) {
    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    const formatNumber = (value: number) =>
        new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)

    const getChannelColor = (name: string) => {
        const lowerName = name.toLowerCase()
        if (lowerName.includes("shopee")) return "bg-[#ff4721]" // Laranja Shopee
        if (lowerName.includes("mercado") || lowerName.includes("ml")) return "bg-[#fff000]" // Amarelo ML
        if (lowerName.includes("madeira")) return "bg-[#f5821f]" // Laranja Madeira
        if (lowerName.includes("magalu")) return "bg-[#0086ff]" // Azul Magalu
        if (lowerName.includes("amazon")) return "bg-[#232f3e]" // Navy Amazon
        return "bg-slate-300"
    }

    const getDotColor = (name: string) => {
        const lowerName = name.toLowerCase()
        if (lowerName.includes("shopee")) return "text-[#ff4721]"
        if (lowerName.includes("mercado") || lowerName.includes("ml")) return "text-[#fff000]"
        if (lowerName.includes("madeira")) return "text-[#f5821f]"
        if (lowerName.includes("magalu")) return "text-[#0086ff]"
        if (lowerName.includes("amazon")) return "text-[#232f3e]"
        return "text-slate-300"
    }

    return (
        <Card className="h-full bg-card border border-slate-100 dark:border-border shadow-sm rounded-xl overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-6">
                <CardTitle className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">
                    Marketplaces
                </CardTitle>
                <Badge variant="secondary" className="bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-400 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md hover:bg-slate-100">
                    Share %
                </Badge>
            </CardHeader>
            <CardContent className="space-y-8">
                {/* Single Stacked Progress Bar */}
                <div className="h-4 w-full flex rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 shadow-inner">
                    {channels.map((channel, idx) => (
                        <div
                            key={`bar-${channel.channel_name}`}
                            style={{ width: `${channel.share_percent}%` }}
                            className={`${getChannelColor(channel.channel_name)} transition-all duration-500`}
                            title={`${channel.channel_name}: ${channel.share_percent}%`}
                        />
                    ))}
                </div>

                {/* Detailed List */}
                <div className="space-y-4">
                    {channels.map((channel) => (
                        <div key={channel.channel_name} className="flex items-center justify-between group">
                            <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full ${getChannelColor(channel.channel_name)} shadow-sm`} />
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide group-hover:text-primary transition-colors">
                                    {channel.channel_name}
                                </span>
                            </div>
                            <div className="flex items-center gap-4">
                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                    R$ {formatNumber(channel.revenue)}
                                </span>
                                <span className="text-[10px] font-bold text-slate-300 dark:text-slate-600 min-w-[40px] text-right">
                                    {channel.share_percent}%
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}
