'use client'

import { SmartGoalWidget } from "@/components/modules/sales/SmartGoalWidget"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  ShoppingBag,
  BarChart3,
  Package,
  ChevronRight,
  Clock,
  AlertCircle,
  ArrowUpRight
} from "lucide-react"
import Link from "next/link"
import { useSalesDashboard } from "@/hooks/use-sales"

export default function Home() {
  // Pegar dados do dia para o resumo operacional
  const { data } = useSalesDashboard()

  const greeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return "Bom dia"
    if (hour < 18) return "Boa tarde"
    return "Boa noite"
  }

  return (
    <div className="space-y-8 max-w-[1400px] mx-auto">
      {/* Header de Boas-vindas */}
      <div className="flex flex-col gap-1">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          {greeting()}, <span className="text-emerald-600">Guilherme</span>
        </h1>
        <p className="text-slate-500 font-medium">
          Aqui está o resumo da sua operação para hoje.
        </p>
      </div>

      {/* Grid Principal */}
      <div className="grid gap-6 md:grid-cols-12">

        {/* Destaque 1: Widget de Metas (Lado Esquerdo - Grande) */}
        <div className="md:col-span-12 lg:col-span-8">
          <SmartGoalWidget className="h-full" />
        </div>

        {/* Coluna da Direita: Operação e Acesso Rápido */}
        <div className="md:col-span-12 lg:col-span-4 space-y-6">

          {/* Resumo Operacional */}
          <Card className="border-0 shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <Clock className="h-4 w-4" />
                Operação Crítica
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-orange-50 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-orange-100 dark:bg-orange-900/50 flex items-center justify-center">
                    <Package className="h-5 w-5 text-orange-600 dark:text-orange-400" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Para Processar</p>
                    <p className="text-xs text-slate-500">Pedidos pendentes</p>
                  </div>
                </div>
                <span className="text-xl font-bold text-orange-600">12</span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-blue-50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/30">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center">
                    <AlertCircle className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">Tickets Abertos</p>
                    <p className="text-xs text-slate-500">Suporte ao cliente</p>
                  </div>
                </div>
                <span className="text-xl font-bold text-blue-600">04</span>
              </div>
            </CardContent>
          </Card>

          {/* Acessos Rápidos */}
          <div className="grid grid-cols-1 gap-3">
            <Link href="/sales">
              <Button variant="outline" className="w-full justify-between h-14 text-lg border-slate-200 hover:border-primary hover:text-primary hover:bg-primary/5 transition-all group">
                <div className="flex items-center gap-3">
                  <ShoppingBag className="h-5 w-5 text-slate-400 group-hover:text-primary" />
                  Gerenciar Pedidos
                </div>
                <ChevronRight className="h-5 w-5 text-slate-300" />
              </Button>
            </Link>

            <Link href="/sales/analytics">
              <Button variant="outline" className="w-full justify-between h-14 text-lg border-slate-200 hover:border-sky-500 hover:text-sky-700 hover:bg-sky-50 transition-all group">
                <div className="flex items-center gap-3">
                  <BarChart3 className="h-5 w-5 text-slate-400 group-hover:text-sky-500" />
                  Análise Estratégica
                </div>
                <ArrowUpRight className="h-5 w-5 text-slate-300" />
              </Button>
            </Link>

            <Link href="/inventory">
              <Button variant="outline" className="w-full justify-between h-14 text-lg border-slate-200 hover:border-amber-500 hover:text-amber-700 hover:bg-amber-50 transition-all group">
                <div className="flex items-center gap-3">
                  <Package className="h-5 w-5 text-slate-400 group-hover:text-amber-500" />
                  Controle de Estoque
                </div>
                <ChevronRight className="h-5 w-5 text-slate-300" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
