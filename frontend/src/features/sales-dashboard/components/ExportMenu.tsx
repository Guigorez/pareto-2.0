import React, { useState } from "react"
import { toast } from "sonner"
import { FolderUp, ChevronDown, Download, Image as ImageIcon } from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"

interface ExportMenuProps {
    onExportExcel: () => void
    onExportImage: () => void | Promise<void>
    size?: "default" | "sm"
}

export function ExportMenu({ onExportExcel, onExportImage, size = "default" }: ExportMenuProps) {
    const [isCapturing, setIsCapturing] = useState(false)

    const handleCapture = async () => {
        if (isCapturing) return
        setIsCapturing(true)
        try {
            await onExportImage()
            toast.success("Imagem gerada. O download foi iniciado.")
        } catch (error) {
            console.error("Error generating image:", error)
            toast.error("Não foi possível capturar a imagem. Tente novamente.")
        } finally {
            setIsCapturing(false)
        }
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size={size} className="w-full sm:w-auto" isLoading={isCapturing} loadingText="Capturando…" data-capture-ignore>
                    <FolderUp className="w-3.5 h-3.5 text-muted-foreground" />
                    Exportar
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-auto min-w-[180px]"
            >
                <DropdownMenuItem onClick={onExportExcel}>
                    <Download className="size-4" />
                    <span>Planilha Excel (.xlsx)</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleCapture()} disabled={isCapturing}>
                    <ImageIcon className="size-4" />
                    <span>Capturar Imagem</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
