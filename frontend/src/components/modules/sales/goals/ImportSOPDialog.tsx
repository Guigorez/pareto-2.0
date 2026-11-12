import React, { useState, useEffect } from "react"
import {
    Dialog, DialogContent, DialogDescription,
    DialogFooter, DialogHeader, DialogTitle, DialogTrigger
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select"
import { Download, Database } from "lucide-react"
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
                    <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                        <Download className="w-3.5 h-3.5 text-muted-foreground" />
                        Puxar do S&OP
                    </Button>
                )}
            </DialogTrigger>
            <DialogContent className="w-full max-w-md bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Database className="h-4 w-4 text-indigo-500" />
                        Importar do S&OP
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Selecione a aba do S&OP de onde deseja importar os volumes planejados para o mês ({selectedPeriod}).
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    {isLoadingSheets ? (
                        <div className="flex items-center justify-center p-8">
                            <Spinner size="md" className="text-muted-foreground" />
                        </div>
                    ) : sheets.length === 0 ? (
                        <div className="card-surface-elevated text-center p-4 bg-zinc-50/50 dark:bg-[#18181b] rounded-xl border border-zinc-200/80 dark:border-zinc-800/80">
                            <p className="text-xs text-muted-foreground">Nenhuma aba de S&OP encontrada.</p>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">Aba de Origem</label>
                            <Select
                                value={selectedSheetId ? String(selectedSheetId) : ""}
                                onValueChange={(val) => setSelectedSheetId(Number(val))}
                            >
                                <SelectTrigger className="w-full h-9 text-xs bg-white dark:bg-[#18181b] border-zinc-200/80 dark:border-zinc-800">
                                    <SelectValue placeholder="Selecione a aba..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {sheets.map((sheet) => (
                                        <SelectItem key={sheet.id} value={String(sheet.id)} className="text-xs">
                                            {sheet.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                </div>

                <DialogFooter className="flex items-center justify-end gap-2 pt-4 border-t border-zinc-200/80 dark:border-zinc-800/80 mt-4">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setOpen(false)}
                        className="h-8 px-3 text-xs font-medium rounded-lg cursor-pointer"
                    >
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleImport}
                        disabled={!selectedSheetId || isImporting}
                        className="h-8 px-3.5 text-xs font-medium rounded-lg gap-1.5 cursor-pointer"
                    >
                        {isImporting ? <Spinner size="xs" /> : <Download className="w-3.5 h-3.5" />}
                        Importar Metas
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
