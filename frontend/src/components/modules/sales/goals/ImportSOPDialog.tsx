import React, { useState, useEffect } from "react"
import {
    Dialog, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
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
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Database className="h-4 w-4 text-primary" />
                        Importar do S&OP
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Selecione a aba do S&OP de onde deseja importar os volumes planejados para o mês ({selectedPeriod}).
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {isLoadingSheets ? (
                        <div className="flex items-center justify-center p-8">
                            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : sheets.length === 0 ? (
                        <div className="text-center p-4 bg-muted/20 rounded-lg border border-dashed border-border">
                            <p className="text-xs text-muted-foreground">Nenhuma aba de S&OP encontrada.</p>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">Aba de Origem</label>
                            <select 
                                value={selectedSheetId || ''} 
                                onChange={(e) => setSelectedSheetId(Number(e.target.value))}
                                className="w-full h-9 px-3 text-xs rounded-lg border border-border bg-background text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer font-medium"
                            >
                                {sheets.map(sheet => (
                                    <option key={sheet.id} value={sheet.id}>{sheet.name}</option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-border mt-4">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setOpen(false)}
                        className="h-8 px-3 text-xs font-medium rounded-lg border-border hover:bg-muted/50 cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleImport}
                        disabled={!selectedSheetId || isImporting}
                        className="h-8 px-3.5 text-xs font-semibold rounded-lg bg-foreground text-background hover:bg-foreground/90 shadow-2xs gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                        {isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                        Importar Metas
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
