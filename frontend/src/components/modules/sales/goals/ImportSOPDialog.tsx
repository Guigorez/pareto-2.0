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
                    <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted/50 rounded-md transition-colors cursor-pointer">
                        <Download className="w-3.5 h-3.5 text-muted-foreground" /> Puxar do S&OP
                    </button>
                )}
            </DialogTrigger>
            <DialogContent className="w-full max-w-md bg-card border border-border rounded-xl shadow-xl">
                <DialogHeader className="mb-2">
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Database className="h-4 w-4 text-primary" />
                        Importar do S&OP
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Selecione a aba do S&OP de onde deseja importar os volumes planejados para o mês ({selectedPeriod}).
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    {isLoadingSheets ? (
                        <div className="flex items-center justify-center p-8">
                            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : sheets.length === 0 ? (
                        <div className="text-center p-4 bg-muted/20 rounded-lg border border-dashed border-border">
                            <p className="text-xs text-muted-foreground">Nenhuma aba de S&OP encontrada.</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <label className="text-xs font-medium text-muted-foreground">Aba de Origem</label>
                            <select 
                                value={selectedSheetId || ''} 
                                onChange={(e) => setSelectedSheetId(Number(e.target.value))}
                                className="w-full p-2 text-xs rounded-lg border border-border bg-white text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer font-medium"
                            >
                                {sheets.map(sheet => (
                                    <option key={sheet.id} value={sheet.id}>{sheet.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-2 mt-6 pt-3 border-t border-border">
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleImport}
                            disabled={!selectedSheetId || isImporting}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors disabled:opacity-50 cursor-pointer"
                        >
                            {isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                            Importar Metas
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    )
}
