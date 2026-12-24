import React from "react"
import { FolderUp, ChevronDown, Download, Image as ImageIcon } from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import styles from "../sales-dashboard.module.css"

interface ExportMenuProps {
    onExportExcel: () => void
    onExportImage: () => void | Promise<void>
    isCapturing: boolean
    size?: "default" | "sm"
    /** Renderiza apenas o botão quadrado com o ícone de download. */
    iconOnly?: boolean
    /** Permite aplicar a superfície translúcida do banner (.coastButton). */
    triggerClassName?: string
}

export function ExportMenu({
    onExportExcel,
    onExportImage,
    isCapturing,
    size = "default",
    iconOnly = false,
    triggerClassName,
}: ExportMenuProps) {
    const trigger = iconOnly ? (
        <Button
            variant="unstyled"
            size="unstyled"
            type="button"
            aria-label="Exportar dados de vendas"
            title="Exportar"
            isLoading={isCapturing}
            data-capture-ignore
            className={cn(
                "group flex size-[34px] items-center justify-center rounded-[8px] border border-[var(--sales-border)] bg-[var(--sales-surface)] text-[var(--sales-muted)] transition-[background-color,color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--sales-subtle)] hover:text-[var(--sales-ink)] data-[state=open]:bg-[var(--sales-subtle)] data-[state=open]:text-[var(--sales-ink)] motion-safe:active:scale-95 motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]",
                styles.exportTriggerMobile,
                triggerClassName,
            )}
        >
            <Download className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-data-[state=open]:translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true" />
        </Button>
    ) : (
        <Button variant="outline" size={size} className={cn("group w-full sm:w-auto gap-1.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none", triggerClassName)} isLoading={isCapturing} loadingText="Capturando…" data-capture-ignore>
            <FolderUp className="w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" />
            Exportar
            <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[state=open]:rotate-180 motion-reduce:transition-none motion-reduce:transform-none" />
        </Button>
    )

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                className="w-auto min-w-[180px] max-md:min-w-[min(15rem,calc(100vw-36px))] max-md:p-1.5"
            >
                <DropdownMenuItem onClick={onExportExcel} className="group max-md:min-h-11 max-md:text-[13px]">
                    <Download className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0.5 motion-reduce:transition-none motion-reduce:transform-none" />
                    <span>Planilha Excel (.xlsx)</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void onExportImage()} disabled={isCapturing} className="group max-md:min-h-11 max-md:text-[13px]">
                    <ImageIcon className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" />
                    <span>Capturar Imagem</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
