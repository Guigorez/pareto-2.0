import React from "react"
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
    onExportImage: () => void
    size?: "default" | "sm"
}

export function ExportMenu({ onExportExcel, onExportImage, size = "default" }: ExportMenuProps) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size={size} className="w-full sm:w-auto">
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
                <DropdownMenuItem onClick={onExportImage}>
                    <ImageIcon className="size-4" />
                    <span>Capturar Imagem</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
