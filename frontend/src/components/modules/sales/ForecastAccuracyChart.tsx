'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tooltip as HelpTooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useForecastAccuracy } from "@/hooks/use-sales"
import { AlertCircle, HelpCircle, Loader2, TrendingUp } from "lucide-react"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area
} from "recharts"
import { format, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"

export function ForecastAccuracyChart() {
  const { data, isLoading, error } = useForecastAccuracy()

  if (isLoading) {
    return (
      <Card className="h-[400px] flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </Card>
    )
  }

  if (error || !data) {
    return (
      <Card className="h-[400px] flex items-center justify-center p-6 text-center">
        <div className="space-y-2">
          <AlertCircle className="h-8 w-8 text-red-500 mx-auto" />
          <p className="text-sm text-slate-600">Erro ao carregar dados de acurácia.</p>
        </div>
      </Card>
    )
  }

  const averageAccuracy = data.length > 0
    ? data.reduce((acc, curr) => acc + (curr.revenue_accuracy || 0), 0) / data.length
    : 0

  return (
    <Card className="col-span-1 lg:col-span-2 shadow-sm border-slate-200">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-7">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base font-semibold">
            Evolução da Acurácia do Forecast
            <TooltipProvider>
              <HelpTooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-4 w-4 text-muted-foreground cursor-help" />
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-xs text-sm">
                  <p>
                    Mede o quanto a previsão acertou em relação ao realizado. Quanto mais próximo de 100%, melhor. Valores acima
                    de 85% indicam alta confiabilidade do modelo.
                  </p>
                </TooltipContent>
              </HelpTooltip>
            </TooltipProvider>
          </CardTitle>
          <CardDescription>
            Precisão diária das previsões vs. realizado (Últimos 30 dias)
          </CardDescription>
        </div>
        <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold border border-emerald-100">
          <TrendingUp className="h-3 w-3" />
          Média: {averageAccuracy.toFixed(1)}%
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data}>
              <defs>
                <linearGradient id="colorAcc" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.1}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis 
                dataKey="date" 
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(str) => format(parseISO(str), 'dd/MM', { locale: ptBR })}
              />
              <YAxis 
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => `${val}%`}
              />
              <Tooltip 
                contentStyle={{ 
                  borderRadius: '12px', 
                  border: 'none', 
                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                  fontSize: '12px'
                }}
                labelFormatter={(str) => format(parseISO(str as string), 'dd MMM yyyy', { locale: ptBR })}
              />
              <Area 
                type="monotone" 
                dataKey="revenue_accuracy" 
                name="Acurácia (%)"
                stroke="#10b981" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorAcc)" 
                activeDot={{ r: 6, strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
