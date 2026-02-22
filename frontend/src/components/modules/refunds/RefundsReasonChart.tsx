import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"

interface ReasonMetric {
    reason: string
    percentage: number
    count?: number
}

interface RefundsReasonChartProps {
    data: ReasonMetric[]
}

export function RefundsReasonChart({ data }: RefundsReasonChartProps) {
    return (
        <Card className="h-full border-slate-200 dark:border-slate-800 shadow-sm">
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Motivos Recorrentes
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 pt-4">
                {data.map((item) => (
                    <div key={item.reason} className="space-y-2">
                        <div className="flex justify-between items-center text-sm">
                            <span className="font-medium text-slate-700 dark:text-slate-300">{item.reason}</span>
                            <span className="font-bold text-slate-900 dark:text-white">{item.percentage}%</span>
                        </div>
                        <Progress
                            value={item.percentage}
                            className="h-2 bg-slate-100 dark:bg-slate-800"
                            indicatorClassName="bg-blue-600 dark:bg-blue-500"
                        />
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}
