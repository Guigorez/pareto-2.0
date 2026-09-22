'use client'

import React, { useState } from 'react'
import { Sliders, RotateCcw, Check, Sparkles } from 'lucide-react'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import {
    WIDGET_CATALOG,
    WidgetConfig,
    WidgetId,
    SectorType,
} from './types'

interface PersonalizeHomeModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    layout: WidgetConfig[]
    onToggleVisibility: (id: string, visible: boolean) => void
    onReset: () => void
}

const SECTOR_FILTERS: { id: SectorType | 'todos'; label: string }[] = [
    { id: 'todos', label: 'Todos os Módulos' },
    { id: 'produtividade', label: 'Produtividade' },
    { id: 'vendas', label: 'Vendas' },
    { id: 'financeiro', label: 'Financeiro' },
    { id: 'compras', label: 'Compras' },
    { id: 'operacoes', label: 'Operações' },
    { id: 'executivo', label: 'Executivo' },
]

export function PersonalizeHomeModal({
    open,
    onOpenChange,
    layout,
    onToggleVisibility,
    onReset,
}: PersonalizeHomeModalProps) {
    const [selectedSector, setSelectedSector] = useState<SectorType | 'todos'>('todos')

    const catalogList = Object.values(WIDGET_CATALOG)

    const filteredCatalog = catalogList.filter((item) => {
        if (selectedSector === 'todos') return true
        return item.sector === selectedSector
    })

    const isWidgetVisible = (id: string): boolean => {
        const found = layout.find((w) => w.id === id)
        return found ? found.visible : false
    }

    const activeCount = layout.filter((w) => w.visible).length

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                data-testid="personalize-home-modal"
                className="max-w-xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0"
            >
                <DialogHeader className="p-5 pb-3 border-b border-border">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-1">
                        <Sliders className="h-4 w-4" />
                        <span className="text-xs font-mono font-medium uppercase tracking-wider">
                            Configuração do Painel
                        </span>
                    </div>
                    <DialogTitle className="text-lg font-semibold tracking-tight">
                        Personalizar Cockpit Home
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Ative, desative e ajuste quais blocos de dados você deseja visualizar na sua tela inicial ({activeCount} de {catalogList.length} ativos).
                    </DialogDescription>

                    {/* Filter Pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto pt-3 pb-1 no-scrollbar">
                        {SECTOR_FILTERS.map((filter) => (
                            <button
                                key={filter.id}
                                type="button"
                                onClick={() => setSelectedSector(filter.id)}
                                className={`text-xs px-2.5 py-1 rounded-full whitespace-nowrap transition-colors cursor-pointer ${
                                    selectedSector === filter.id
                                        ? 'bg-foreground text-background font-medium'
                                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                                }`}
                            >
                                {filter.label}
                            </button>
                        ))}
                    </div>
                </DialogHeader>

                {/* Widgets List */}
                <div className="p-5 overflow-y-auto max-h-[50vh] space-y-3 divide-y divide-border/40">
                    {filteredCatalog.map((item) => {
                        const visible = isWidgetVisible(item.id)
                        return (
                            <div
                                key={item.id}
                                className="flex items-start justify-between gap-4 pt-3 first:pt-0"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className={`text-[10px] font-mono font-medium px-2 py-0.5 rounded-full border ${item.badgeClass}`}
                                        >
                                            {item.sectorLabel}
                                        </span>
                                        <h4 className="text-sm font-semibold text-foreground tracking-tight">
                                            {item.title}
                                        </h4>
                                    </div>
                                    <p className="text-xs text-muted-foreground leading-relaxed">
                                        {item.description}
                                    </p>
                                </div>

                                <div className="pt-0.5 shrink-0">
                                    <Switch
                                        checked={visible}
                                        onCheckedChange={(checked) => onToggleVisibility(item.id, checked)}
                                        aria-label={`Alternar visibilidade de ${item.title}`}
                                    />
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* Footer Actions */}
                <DialogFooter className="p-4 border-t border-border flex items-center justify-between sm:justify-between bg-muted/20">
                    <button
                        type="button"
                        onClick={onReset}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground p-1.5 rounded-md hover:bg-muted transition-colors cursor-pointer"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restaurar Padrão do Sistema</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-foreground text-background hover:bg-foreground/90 rounded-lg transition-colors cursor-pointer"
                    >
                        <Check className="h-3.5 w-3.5" />
                        <span>Concluir</span>
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
