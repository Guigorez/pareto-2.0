'use client'

import React, { useState } from 'react'
import { Sliders, RotateCcw, Check } from 'lucide-react'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog'
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
    WIDGET_CATALOG,
    WidgetConfig,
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
                className="max-w-xl max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0 bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80"
            >
                <DialogHeader className="p-5 pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-1">
                        <Sliders className="h-4 w-4" />
                        <span className="text-xs font-medium">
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
                            <BareButton
                                key={filter.id}
                                type="button"
                                onClick={() => setSelectedSector(filter.id)}
                                className={`text-xs px-2.5 py-1 rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                                    selectedSector === filter.id
                                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium'
                                        : 'bg-zinc-100 dark:bg-[#18181b] text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                {filter.label}
                            </BareButton>
                        ))}
                    </div>
                </DialogHeader>

                {/* Widgets List */}
                <div className="p-5 overflow-y-auto max-h-[50vh] space-y-3 divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
                    {filteredCatalog.map((item) => {
                        const visible = isWidgetVisible(item.id)
                        return (
                            <div
                                key={item.id}
                                className="flex items-start justify-between gap-4 pt-3 first:pt-0"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <Badge variant={item.badgeVariant} size="xs" className="font-mono">
                                            {item.sectorLabel}
                                        </Badge>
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
                <DialogFooter className="p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between sm:justify-between bg-zinc-50/70 dark:bg-[#18181b]">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onReset}
                        className="gap-1.5 text-muted-foreground hover:text-foreground"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restaurar Padrão do Sistema</span>
                    </Button>

                    <Button
                        type="button"
                        variant="default"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        className="gap-1.5"
                    >
                        <Check className="h-3.5 w-3.5" />
                        <span>Concluir</span>
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
