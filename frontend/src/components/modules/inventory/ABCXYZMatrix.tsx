import React from 'react'
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { ABCXYZProduct } from "@/api/abc-xyz"

interface ABCXYZMatrixProps {
    data: ABCXYZProduct[]
    onFilterChange: (abc: string | null, xyz: string | null) => void
    activeFilters: { abc: string | null; xyz: string | null }
}

export function ABCXYZMatrix({ data, onFilterChange, activeFilters }: ABCXYZMatrixProps) {
    const abcCategories = ['A', 'B', 'C']
    const xyzCategories = ['X', 'Y', 'Z']

    const getCount = (abc: string, xyz: string) => {
        return data.filter(p => p.abc === abc && p.xyz === xyz).length
    }

    const getValue = (abc: string, xyz: string) => {
        return data.filter(p => p.abc === abc && p.xyz === xyz).reduce((acc, p) => acc + p.stock_value, 0)
    }

    const getQuadrantColor = (abc: string, xyz: string) => {
        if (abc === 'A') {
            if (xyz === 'X') return "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:border-emerald-800"
            if (xyz === 'Y') return "bg-emerald-50/50 border-emerald-100 text-emerald-600 hover:bg-emerald-100/70 dark:bg-emerald-950/20 dark:border-emerald-900"
            return "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100 dark:bg-amber-900/20 dark:border-amber-800"
        }
        if (abc === 'B') {
            if (xyz === 'X') return "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 dark:bg-blue-900/20 dark:border-blue-800"
            return "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-white/[0.08] dark:border-white/[0.04]"
        }
        if (abc === 'C' && xyz === 'Z') return "bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 dark:bg-rose-900/20 dark:border-rose-800"
        return "bg-slate-50 border-slate-100 text-slate-500 hover:bg-slate-100/70 dark:bg-white/[0.04] dark:border-white/[0.08]"
    }

    const formatCurrency = (val: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(val)
    }

    return (
        <div className="grid grid-cols-4 gap-2">
            {/* Header Y axis (XYZ) */}
            <div className="flex items-center justify-center font-bold text-[10px] uppercase text-slate-400">XYZ \ ABC</div>
            {abcCategories.map(abc => (
                <div key={abc} className="flex items-center justify-center font-bold text-sm text-slate-600 dark:text-slate-400 py-2">
                    Classe {abc}
                </div>
            ))}

            {xyzCategories.map(xyz => (
                <React.Fragment key={xyz}>
                    <div className="flex items-center justify-center font-bold text-sm text-slate-600 dark:text-slate-400 px-2 min-h-[80px]">
                        Estabilidade {xyz}
                    </div>
                    {abcCategories.map(abc => {
                        const count = getCount(abc, xyz)
                        const value = getValue(abc, xyz)
                        const isActive = activeFilters.abc === abc && activeFilters.xyz === xyz

                        return (
                            <Card
                                key={`${abc}${xyz}`}
                                className={cn(
                                    "cursor-pointer transition-all duration-200 border-2",
                                    getQuadrantColor(abc, xyz),
                                    isActive ? "ring-2 ring-blue-500 ring-offset-2 scale-[1.02] z-10" : "opacity-80 hover:opacity-100"
                                )}
                                onClick={() => onFilterChange(isActive ? null : abc, isActive ? null : xyz)}
                            >
                                <CardContent className="p-3 flex flex-col items-center justify-center h-full gap-1">
                                    <span className="text-lg font-black">{abc}{xyz}</span>
                                    <div className="flex flex-col items-center">
                                        <span className="text-xs font-bold">{count} SKUs</span>
                                        <span className="text-[10px] opacity-70">{formatCurrency(value)}</span>
                                    </div>
                                </CardContent>
                            </Card>
                        )
                    })}
                </React.Fragment>
            ))}
        </div>
    )
}
