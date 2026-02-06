'use client'

import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"

// Mock Data
const metrics = {
    volume: 250,
    volumeTrend: -12,
    requests: 1,
    pending: 0,
    ticket: 150
}

const tableData = [
    {
        id: "R-001",
        date: "03/02/2026",
        client: "João Silva",
        reason: "Produto com defeito",
        status: "ESTORNADO",
        value: 129.90,
    },
    {
        id: "R-002",
        date: "01/02/2026",
        client: "Maria Oliveira",
        reason: "Atraso na entrega",
        status: "EM ANÁLISE",
        value: 59.90,
    },
    {
        id: "R-003",
        date: "30/01/2026",
        client: "Carlos Souza",
        reason: "Arrependimento",
        status: "REJEITADO",
        value: 89.90,
    }
]

export default function RefundsPage() {
    return (
        <div className="space-y-6">
            {/* Header Action */}
            <div className="flex justify-end">
                <Button className="bg-blue-900 hover:bg-blue-800 text-white font-medium shadow-md">
                    <Plus className="mr-2 h-4 w-4" />
                    NOVA SOLICITAÇÃO
                </Button>
            </div>

            {/* Dashboard Grid */}
            <div className="grid gap-6 md:grid-cols-2">

                {/* Left Column: Analysis */}
                <div className="space-y-4">
                    {/* Recurring Reasons */}
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-medium text-gray-500 uppercase tracking-wider">Motivos Recorrentes</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm font-medium">
                                    <span>Atraso na Entrega</span>
                                    <span className="text-indigo-600">85%</span>
                                </div>
                                <Progress value={85} className="h-3" indicatorColor="bg-indigo-600" />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Alert Card */}
                    <div className="rounded-xl bg-red-50 p-4 border border-red-100 flex items-start gap-3">
                        <div className="bg-red-100 p-2 rounded-full">
                            <span className="text-red-600 font-bold text-lg">!</span>
                        </div>
                        <div>
                            <h4 className="text-red-900 font-semibold">Cuidado! Camiseta Basic Preta</h4>
                            <p className="text-red-700 text-sm mt-1">Este produto tem uma taxa de devolução 3x maior que a média.</p>
                        </div>
                    </div>

                    {/* Insight Card */}
                    <div className="rounded-xl bg-blue-50 p-4 border border-blue-100">
                        <h4 className="text-blue-900 font-semibold mb-1">Insight Geral</h4>
                        <p className="text-blue-700 text-sm">
                            Atraso na Entrega é a principal causa (<strong>100%</strong>) das solicitações recentes nesta semana.
                        </p>
                    </div>
                </div>

                {/* Right Column: Financials */}
                <div className="space-y-4">
                    {/* Volume Card */}
                    <Card className="h-[200px] relative overflow-hidden flex flex-col justify-between">
                        <CardHeader className="pb-0">
                            <div className="flex justify-between items-start">
                                <CardTitle className="text-sm font-medium text-gray-400 uppercase tracking-wider">Volume (30 Dias)</CardTitle>
                                <Badge variant="secondary" className="bg-rose-100 text-rose-700 hover:bg-rose-100">-12%</Badge>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="text-4xl font-bold text-slate-900">R$ {metrics.volume},00</div>
                        </CardContent>
                        {/* Fake Area Chart Background */}
                        <div className="absolute bottom-0 left-0 right-0 h-24 opacity-20 pointer-events-none">
                            <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="w-full h-full">
                                <path d="M0,20 L0,10 Q25,2 50,12 T100,8 L100,20 Z" fill="currentColor" className="text-blue-600" />
                            </svg>
                        </div>
                    </Card>

                    {/* Mini Cards Row */}
                    <div className="grid grid-cols-2 gap-4">
                        {/* Requests */}
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-xs font-medium text-gray-500">SOLICITAÇÕES</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-3xl font-bold mb-2">{metrics.requests}</div>
                                <Progress value={100} className="h-1.5" indicatorColor="bg-emerald-500" />
                            </CardContent>
                        </Card>

                        {/* Pending (Dark) */}
                        <Card className="bg-slate-900 text-white border-none">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-xs font-medium text-slate-400">PENDENTES</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-3xl font-bold mb-1">{metrics.pending}</div>
                                <p className="text-xs text-slate-400">Ticket Médio: R$ {metrics.ticket}</p>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>

            {/* Bottom Section: Table */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h3 className="text-xl font-semibold text-slate-900">Fluxo Recente</h3>
                    <a href="#" className="text-sm font-medium text-blue-600 hover:underline">VER TODOS</a>
                </div>

                <div className="rounded-lg border bg-white overflow-hidden shadow-sm">
                    <Table>
                        <TableHeader className="bg-slate-900">
                            <TableRow className="hover:bg-slate-900">
                                <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider">ID / Data</TableHead>
                                <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider">Cliente</TableHead>
                                <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider">Status</TableHead>
                                <TableHead className="text-xs text-slate-300 font-medium uppercase tracking-wider text-right">Valor</TableHead>
                                <TableHead className="w-[50px]"></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {tableData.map((item) => (
                                <TableRow key={item.id} className="border-b-gray-100 hover:bg-slate-50">
                                    <TableCell>
                                        <div className="font-semibold text-slate-900">{item.id}</div>
                                        <div className="text-xs text-muted-foreground">{item.date}</div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="font-medium text-slate-900">{item.client}</div>
                                        <div className="text-xs text-muted-foreground">{item.reason}</div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            variant="outline"
                                            className="rounded-full px-3 py-0.5 text-[10px] font-bold border-0 bg-gray-100 text-slate-700"
                                            style={{
                                                backgroundColor: item.status === 'ESTORNADO' ? '#F3F4F6' : item.status === 'EM ANÁLISE' ? '#FEF3C7' : '#FEE2E2',
                                                color: item.status === 'ESTORNADO' ? '#1F2937' : item.status === 'EM ANÁLISE' ? '#92400E' : '#991B1B'
                                            }}
                                        >
                                            {item.status}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="font-semibold text-slate-900">R$ {item.value.toFixed(2)}</div>
                                        <div className="text-xs text-muted-foreground">Valor Total</div>
                                    </TableCell>
                                    <TableCell>
                                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-gray-400">
                                            <span className="sr-only">Open menu</span>
                                            ...
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </div>
        </div>
    )
}
