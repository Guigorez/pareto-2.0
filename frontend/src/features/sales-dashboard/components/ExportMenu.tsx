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
}

export function ExportMenu({ onExportExcel, onExportImage }: ExportMenuProps) {
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size="action" className="w-full sm:w-auto shadow-2xs">
                    <FolderUp className="w-3.5 h-3.5 text-primary" />
                    Exportar Relatório
                    <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-[var(--radix-dropdown-menu-trigger-width)] p-1 bg-card border border-border rounded-lg shadow-xl"
            >
                <DropdownMenuItem
                    onClick={onExportExcel}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                >
                    <Download className="w-3.5 h-3.5 opacity-70" />
                    Planilha Excel (.xlsx)
                </DropdownMenuItem>
                <DropdownMenuItem
                    onClick={onExportImage}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                >
                    <ImageIcon className="w-3.5 h-3.5 opacity-70" />
                    Capturar Imagem
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
