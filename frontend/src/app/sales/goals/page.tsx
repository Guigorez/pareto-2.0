'use client'

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Calendar, Plus, MoreHorizontal, Trash2, Edit2, Search, Target } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"

import { useGoalCycles } from "@/hooks/use-sales"

// ... (GoalCycle interface)

export default function GoalsListPage() {
    const router = useRouter()
    const [searchTerm, setSearchTerm] = useState("")
    const { data: goalCycles, isLoading } = useGoalCycles()

    const handleCreateNew = () => {
        // Find next month
        const today = new Date()
        let year = today.getFullYear()
        let month = today.getMonth() + 2 // +1 for 0-index, +1 for next month
        if (month > 12) {
            month = 1
            year++
        }
        const periodId = `${year}-${month.toString().padStart(2, '0')}`
        router.push(`/sales/goals/${periodId}`)
    }

    const handleOpenGoal = (periodId: string) => {
        router.push(`/sales/goals/${periodId}`)
    }

    const filteredGoals = (goalCycles || []).filter((g: any) =>
        g.month_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        g.year.toString().includes(searchTerm)
    )

    if (isLoading) {
        return <div className="p-10 text-center">Carregando ciclos...</div>
    }


    return (
        <div className="space-y-6 max-w-[1400px] mx-auto py-8 px-4">

            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                        Metas Cadastradas
                    </h1>
                    <p className="text-muted-foreground text-sm">
                        Gerencie as metas mensais de vendas e acompanhe o progresso.
                    </p>
                </div>
                <Button onClick={handleCreateNew} className="bg-blue-600 hover:bg-blue-700 shadow-sm font-bold">
                    <Plus className="h-4 w-4 mr-2" />
                    NOVA META
                </Button>
            </div>

            {/* Content */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
                    <div className="relative w-72">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <Input
                            placeholder="Buscar período..."
                            className="pl-9 h-9 border-slate-200 bg-slate-50/50 focus-visible:ring-blue-500"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className="relative w-full overflow-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-100 dark:border-slate-800 hover:bg-transparent">
                                <TableHead className="py-3 px-6 font-semibold w-[100px] text-xs uppercase text-slate-500">Mês</TableHead>
                                <TableHead className="py-3 px-4 font-semibold text-xs uppercase text-slate-500">Período</TableHead>
                                <TableHead className="py-3 px-4 text-center font-semibold text-xs uppercase text-slate-500">Meta (Qtd)</TableHead>
                                <TableHead className="py-3 px-4 text-center font-semibold text-xs uppercase text-slate-500">Criado Em</TableHead>
                                <TableHead className="py-3 px-6 text-right font-semibold text-xs uppercase text-slate-500">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredGoals.map((goal: any) => (
                                <TableRow key={goal.id} className="border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/50 transition-colors group">
                                    <TableCell className="pl-6 py-4">
                                        <div className="h-8 w-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-400 text-xs font-bold border border-slate-200 dark:border-slate-700">
                                            {goal.period.split('-')[1]}
                                        </div>
                                    </TableCell>
                                    <TableCell className="py-4 px-4">
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm group-hover:text-blue-600 transition-colors cursor-pointer" onClick={() => handleOpenGoal(goal.period)}>
                                                {goal.month_name} {goal.year}
                                            </span>
                                            {goal.status === "active" && (
                                                <Badge variant="secondary" className="w-fit mt-1 h-4 text-[10px] bg-emerald-50 text-emerald-700 border-emerald-100 px-1.5 uppercase tracking-wide">
                                                    Ativa
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center font-medium text-slate-700 dark:text-slate-300 text-sm py-4">
                                        {goal.target_items}
                                    </TableCell>
                                    <TableCell className="text-center text-slate-500 text-sm py-4">
                                        R$ {goal.target_revenue?.toLocaleString('pt-BR')}
                                    </TableCell>
                                    <TableCell className="text-right pr-6 py-4">
                                        <div className="flex items-center justify-end gap-1">
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors" title="Ver Detalhes" onClick={() => handleOpenGoal(goal.period)}>
                                                <Calendar className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors" title="Editar" onClick={() => handleOpenGoal(goal.period)}>
                                                <Edit2 className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors" title="Remover">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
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
