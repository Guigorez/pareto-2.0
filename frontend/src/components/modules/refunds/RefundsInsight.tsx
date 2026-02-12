import { AlertTriangle, Lightbulb } from "lucide-react"
import { cn } from "@/lib/utils"

interface RefundsInsightProps {
    type: 'warning' | 'info'
    title: string
    description: React.ReactNode
}

export function RefundsInsight({ type, title, description }: RefundsInsightProps) {
    const isWarning = type === 'warning'

    return (
        <div className={cn(
            "rounded-xl p-4 border flex items-start gap-3 transition-colors",
            isWarning
                ? "bg-amber-50 border-amber-100 dark:bg-amber-950/20 dark:border-amber-900/50"
                : "bg-blue-50 border-blue-100 dark:bg-blue-950/20 dark:border-blue-900/50"
        )}>
            <div className={cn(
                "p-2 rounded-lg shrink-0",
                isWarning
                    ? "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400"
                    : "bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400"
            )}>
                {isWarning ? <AlertTriangle className="w-5 h-5" /> : <Lightbulb className="w-5 h-5" />}
            </div>
            <div>
                <h4 className={cn(
                    "font-semibold text-sm mb-1",
                    isWarning ? "text-amber-900 dark:text-amber-200" : "text-blue-900 dark:text-blue-200"
                )}>
                    {title}
                </h4>
                <div className={cn(
                    "text-sm leading-relaxed",
                    isWarning ? "text-amber-800 dark:text-amber-300/80" : "text-blue-800 dark:text-blue-300/80"
                )}>
                    {description}
                </div>
            </div>
        </div>
    )
}
