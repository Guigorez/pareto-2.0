import { AlertTriangle, Info, TrendingDown, Rocket } from "lucide-react"
import { cn } from "@/lib/utils"

interface Insight {
    type: "warning" | "danger" | "info" | "success"
    message: string
}

interface InsightsListProps {
    insights?: Insight[]
}

export function InsightsList({ insights }: InsightsListProps) {
    if (!insights || insights.length === 0) return null

    const getIcon = (type: string) => {
        switch (type) {
            case "warning": return <AlertTriangle className="h-4 w-4 text-amber-500" />
            case "danger": return <TrendingDown className="h-4 w-4 text-red-500" />
            case "info": return <Info className="h-4 w-4 text-sky-500" />
            case "success": return <Rocket className="h-4 w-4 text-emerald-500" />
            default: return <Info className="h-4 w-4" />
        }
    }

    const getStyles = (type: string) => {
        switch (type) {
            case "warning": return "bg-amber-500/10 text-amber-200 border-amber-500/20"
            case "danger": return "bg-red-500/10 text-red-200 border-red-500/20"
            case "info": return "bg-sky-500/10 text-sky-200 border-sky-500/20"
            case "success": return "bg-emerald-500/10 text-emerald-200 border-emerald-500/20"
            default: return "bg-slate-500/10 text-slate-200"
        }
    }

    return (
        <div className="space-y-2 mt-4">
            {insights.map((insight, index) => (
                <div
                    key={index}
                    className={cn(
                        "flex items-start gap-2 p-2.5 rounded-lg border text-xs leading-relaxed transition-all hover:scale-[1.02]",
                        getStyles(insight.type)
                    )}
                >
                    <div className="mt-0.5 shrink-0">
                        {getIcon(insight.type)}
                    </div>
                    <div
                        className="flex-1"
                        dangerouslySetInnerHTML={{ __html: insight.message }}
                    />
                </div>
            ))}
        </div>
    )
}
