import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { MoreHorizontal } from "lucide-react"

interface RefundRequest {
    id: string
    date: string
    client: string
    reason: string
    status: string
    value: number
}

interface RefundsTableProps {
    data: RefundRequest[]
}

export function RefundsTable({ data }: RefundsTableProps) {
    const formatCurrency = (value: number) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'ESTORNADO':
                return "bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800"
            case 'EM ANÁLISE':
                return "bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800"
            case 'REJEITADO':
                return "bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-900/30 dark:text-rose-400 dark:border-rose-800"
            default:
                return "bg-slate-50 text-slate-700 border-slate-100"
        }
    }

    return (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                <h3 className="font-semibold text-slate-900 dark:text-white">Solicitações Recentes</h3>
                <Button variant="outline" size="sm" className="h-8 text-xs">Ver Todos</Button>
            </div>
            <div className="overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800">
                            <TableHead className="py-3 px-4 font-semibold text-xs uppercase text-slate-500">Solicitação</TableHead>
                            <TableHead className="py-3 px-4 font-semibold text-xs uppercase text-slate-500">Cliente / Motivo</TableHead>
                            <TableHead className="py-3 px-4 text-center font-semibold text-xs uppercase text-slate-500">Status</TableHead>
                            <TableHead className="py-3 px-4 text-right font-semibold text-xs uppercase text-slate-500">Valor</TableHead>
                            <TableHead className="w-[50px]"></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {data.map((item) => (
                            <TableRow key={item.id} className="border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors">
                                <TableCell className="py-4 px-4">
                                    <div className="font-semibold text-slate-900 dark:text-slate-200 text-sm">{item.id}</div>
                                    <div className="text-xs text-slate-500">{item.date}</div>
                                </TableCell>
                                <TableCell className="py-4 px-4">
                                    <div className="font-medium text-slate-900 dark:text-slate-200 text-sm">{item.client}</div>
                                    <div className="text-xs text-slate-500 mt-0.5">{item.reason}</div>
                                </TableCell>
                                <TableCell className="text-center py-4 px-4">
                                    <Badge
                                        variant="outline"
                                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${getStatusColor(item.status)}`}
                                    >
                                        {item.status}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right py-4 px-4">
                                    <div className="font-bold text-slate-900 dark:text-slate-200 text-sm">
                                        {formatCurrency(item.value)}
                                    </div>
                                </TableCell>
                                <TableCell className="text-center py-4 px-4">
                                    <Button variant="ghost" size="sm" className="h-8 w-8 p-0 text-slate-400 hover:text-slate-600">
                                        <span className="sr-only">Ações</span>
                                        <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </div>
    )
}
