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
                    <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
                        Metas Cadastradas <span className="text-sm font-normal text-slate-500">Animo Shop</span>
                    </h1>
                </div>
                <Button onClick={handleCreateNew} className="bg-blue-600 hover:bg-blue-700 shadow-sm font-bold">
                    <Plus className="h-4 w-4 mr-2" />
                    NOVA META
                </Button>
            </div>

            {/* Content */}
            <Card className="border shadow-sm bg-white overflow-hidden">
                <div className="p-4 border-b bg-slate-50/50 flex justify-between items-center">
                    <div className="relative w-72">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <Input
                            placeholder="Buscar período..."
                            className="pl-9 h-9 border-slate-200 bg-white focus-visible:ring-blue-500"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className="relative w-full overflow-auto">
                    <Table>
                        <TableHeader className="bg-slate-900">
                            <TableRow className="hover:bg-slate-900 border-none">
                                <TableHead className="w-[100px] text-slate-100 font-bold uppercase text-xs tracking-wider py-4 pl-6">Mês</TableHead>
                                <TableHead className="text-slate-100 font-bold uppercase text-xs tracking-wider py-4">Período</TableHead>
                                <TableHead className="text-slate-100 font-bold uppercase text-xs tracking-wider py-4 text-center">Meta (Qtd)</TableHead>
                                <TableHead className="text-slate-100 font-bold uppercase text-xs tracking-wider py-4 text-center">Criado Em</TableHead>
                                <TableHead className="text-slate-100 font-bold uppercase text-xs tracking-wider py-4 text-right pr-6">Ações</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredGoals.map((goal: any) => (
                                <TableRow key={goal.id} className="group hover:bg-slate-50/80 border-b border-slate-100 transition-colors">
                                    <TableCell className="pl-6 py-4">
                                        <div className="h-10 w-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 font-bold">
                                            {goal.period.split('-')[1]}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col">
                                            <span className="font-bold text-slate-800 group-hover:text-blue-600 transition-colors cursor-pointer" onClick={() => handleOpenGoal(goal.period)}>
                                                {goal.month_name} {goal.year}
                                            </span>
                                            {goal.status === "active" && (
                                                <Badge variant="secondary" className="w-fit mt-1 h-5 text-[10px] bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border-emerald-200 uppercase font-bold tracking-wide">
                                                    Meta Ativa
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center font-bold text-slate-700">
                                        {goal.target_items} <span className="text-[10px] text-slate-400 font-medium uppercase">UN</span>
                                    </TableCell>
                                    <TableCell className="text-center text-slate-500 text-xs font-medium">
                                        R$ {goal.target_revenue?.toLocaleString('pt-BR')}
                                    </TableCell>
                                    <TableCell className="text-right pr-6">
                                        <div className="flex items-center justify-end gap-2">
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
            </Card>
        </div>
    )
}
