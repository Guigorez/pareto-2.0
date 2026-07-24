import React, { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog"
import { Download, Loader2, Database } from "lucide-react"
import api from "@/services/api"
import { toast } from "sonner"

export interface SOPSheet {
    id: number
    name: string
    start_year: number
    start_month: number
    end_year: number
    end_month: number
}

export interface ImportSOPDialogProps {
    trigger?: React.ReactNode
    selectedPeriod: string // format: YYYY-MM
    onImport: (matrixRows: any[]) => void
}

export function ImportSOPDialog({ trigger, selectedPeriod, onImport }: ImportSOPDialogProps) {
    const [open, setOpen] = useState(false)
    const [sheets, setSheets] = useState<SOPSheet[]>([])
    const [selectedSheetId, setSelectedSheetId] = useState<number | null>(null)
    const [isLoadingSheets, setIsLoadingSheets] = useState(false)
    const [isImporting, setIsImporting] = useState(false)

    useEffect(() => {
        if (open) {
            loadSheets()
        }
    }, [open])

    const loadSheets = async () => {
        setIsLoadingSheets(true)
        try {
            const { data } = await api.get<SOPSheet[]>("/sales/sop/sheets")
            setSheets(data)
            if (data.length > 0) {
                setSelectedSheetId(data[0].id)
            }
        } catch (error) {
            console.error("Failed to load SOP sheets", error)
            toast.error("Erro ao carregar abas do S&OP")
        } finally {
            setIsLoadingSheets(false)
        }
    }

    const handleImport = async () => {
        if (!selectedSheetId) return
        
        setIsImporting(true)
        try {
            const [year, month] = selectedPeriod.split('-').map(Number)
            // Fetch matrix for this specific month only
            const { data } = await api.get(
                `/sales/sop/matrix?sheet_id=${selectedSheetId}&start_year=${year}&start_month=${month}&end_year=${year}&end_month=${month}`
            )
            
            if (data?.rows) {
                onImport(data.rows)
                toast.success("Metas importadas com sucesso!")
                setOpen(false)
            } else {
                toast.error("Nenhum dado encontrado para este mês.")
            }
        } catch (error) {
            console.error("Failed to import SOP data", error)
            toast.error("Erro ao importar dados do S&OP")
        } finally {
            setIsImporting(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {trigger || (
                    <button className="flex items-center gap-2 px-4 py-2 border-r-[1.5px] border-white dark:border-[#000000] hover:bg-[#d5d5d5] dark:hover:bg-white/10 transition-colors text-[#515151] dark:text-white/90 font-medium text-[14px]">
                        <Download className="w-4 h-4 dark:text-white/70" /> Puxar do S&OP
                    </button>
                )}
            </DialogTrigger>
            <DialogContent className="w-full max-w-md bg-white dark:bg-[#0a0a0a] border-slate-200 dark:border-white/[0.08]">
                <DialogHeader className="mb-4">
                    <DialogTitle className="flex items-center gap-2 text-slate-900 dark:text-[#ededed]">
                        <Database className="h-5 w-5 text-blue-600 dark:text-[#0070f3]" />
                        Importar do S&OP
                    </DialogTitle>
                    <DialogDescription className="text-slate-500 dark:text-white/50">
                        Selecione a aba do S&OP de onde deseja importar os volumes planejados para o mês atual ({selectedPeriod}).
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    {isLoadingSheets ? (
                        <div className="flex items-center justify-center p-8">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                        </div>
                    ) : sheets.length === 0 ? (
                        <div className="text-center p-4 bg-slate-50 dark:bg-white/[0.02] rounded-lg border border-dashed border-slate-200 dark:border-white/[0.08]">
                            <p className="text-sm text-slate-500 dark:text-white/50">Nenhuma aba de S&OP encontrada.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <label className="text-xs font-semibold text-slate-700 dark:text-white/70 uppercase tracking-wider">Aba de Origem</label>
                            <select 
                                value={selectedSheetId || ''} 
                                onChange={(e) => setSelectedSheetId(Number(e.target.value))}
                                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111111] text-slate-900 dark:text-[#ededed] focus:outline-none focus:border-blue-500 dark:focus:border-[#0070f3] text-sm"
                            >
                                {sheets.map(sheet => (
                                    <option key={sheet.id} value={sheet.id}>{sheet.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-slate-100 dark:border-white/[0.04]">
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleImport}
                            disabled={!selectedSheetId || isImporting}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-[#0070f3] dark:hover:bg-[#0070f3]/90 text-white text-sm font-medium rounded-lg shadow-sm transition-colors disabled:opacity-50"
                        >
                            {isImporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                            Importar Metas
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
