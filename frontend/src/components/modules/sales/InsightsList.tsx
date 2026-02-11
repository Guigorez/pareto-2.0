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
            case "warning": return "bg-amber-50 text-amber-800 border-amber-200"
            case "danger": return "bg-red-50 text-red-800 border-red-200"
            case "info": return "bg-sky-50 text-sky-800 border-sky-200"
            case "success": return "bg-emerald-50 text-emerald-800 border-emerald-200"
            default: return "bg-slate-50 text-slate-800 border-slate-200"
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
