'use client'

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2, AlertCircle } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SecondaryHeader } from "@/components/layout/SecondaryHeader"
import { SalesNav } from "@/components/modules/sales/SalesNav"
import { MarginScatterPlot } from "@/components/modules/sales/MarginScatterPlot"
import { fetchMarginAnalysis, ProductMarginAnalysis } from "@/api/margin"
import { MarginTable } from "@/components/modules/sales/MarginTable"

function SalesMarginPageContent() {
  const searchParams = useSearchParams()
  const startDate = searchParams.get('start_date') || undefined
  const endDate = searchParams.get('end_date') || undefined

  const [data, setData] = useState<ProductMarginAnalysis[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true)
        const result = await fetchMarginAnalysis(startDate, endDate)
        setData(result)
        setError(null)
      } catch (err: any) {
        setError(err)
      } finally {
        setIsLoading(false)
      }
    }
    loadData()
  }, [startDate, endDate])

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 text-emerald-600 animate-spin" />
        </div>
      )
    }

    if (error) {
      return (
        <div className="flex h-[50vh] items-center justify-center p-4">
          <Alert variant="destructive" className="max-w-md">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Erro ao carregar análise de margem</AlertTitle>
            <AlertDescription>
              {error.message || 'Falha ao conectar com o servidor. Verifique o backend.'}
            </AlertDescription>
          </Alert>
        </div>
      )
    }

    return (
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 animate-in fade-in-50 duration-500">

        {/* Bloco 1: Matriz BCG (Ocupa 1/3 e fica no topo no mobile) */}
        <div className="xl:col-span-1 flex flex-col gap-4">
          <Card className="h-full border-none shadow-sm">
            <CardHeader className="pb-3 border-b">
              <CardTitle className="text-lg">Radar de Produtos</CardTitle>
              <CardDescription>
                Identifique instantaneamente os geradores de caixa e os produtos gargalos.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <MarginScatterPlot data={data} />
            </CardContent>
          </Card>
        </div>

        {/* Bloco 2: Tabela Completa (Ocupa 2/3) */}
        <div className="xl:col-span-2">
          <Card className="border-none shadow-sm h-full">
            <CardHeader className="pb-3 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Detalhamento de Margem Real</CardTitle>
                <CardDescription>
                  Custo médio (CIF de Importação) cruzado em tempo real com Preço de Venda praticado.
                </CardDescription>
              </div>
              <div className="text-sm font-medium text-muted-foreground bg-muted px-3 py-1 rounded-full">
                {data.length} SKUs processados
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <MarginTable data={data} />
            </CardContent>
          </Card>
        </div>

      </div>
    )
  }

  return (
    <>
      <SecondaryHeader />
      <div className="px-1 lg:px-8 py-4 max-w-7xl mx-auto space-y-4">
        <SalesNav />
        {renderContent()}
      </div>
    </>
  )
}

import { Suspense } from 'react';
export default function SalesMarginPage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <SalesMarginPageContent />
        </Suspense>
    );
}
