'use client'

import React, { useMemo, useState } from 'react'
import { Sliders, RotateCcw, CheckCircle2, Sparkles, Building2, Presentation, CalendarRange } from 'lucide-react'
import api from '@/services/api'
import { useUserContext } from '@/context/UserContext'
import { Spinner } from '@/components/ui/spinner'
import { useHomeLayout } from '@/components/modules/home/useHomeLayout'
import { CockpitGrid } from '@/components/modules/home/CockpitGrid'
import { PersonalizeHomeModal } from '@/components/modules/home/PersonalizeHomeModal'
import { MonthlyRetrospectiveModal } from '@/components/modules/retrospective/MonthlyRetrospectiveModal'
import { MonthlyRetrospectiveResponse } from '@/types/retrospective'

export default function HomePage() {
    const { currentUser, isLoading: isUserLoading, activeCompany } = useUserContext()
    const {
        layout,
        visibleWidgets,
        preset,
        isCustomized,
        isSyncing,
        reorder,
        toggleVisibility,
        resetToDefault,
    } = useHomeLayout()

    const [isPersonalizeOpen, setIsPersonalizeOpen] = useState(false)
    const [isRetroOpen, setIsRetroOpen] = useState(false)
    const [retroData, setRetroData] = useState<MonthlyRetrospectiveResponse | null>(null)
    const [isRetroLoading, setIsRetroLoading] = useState(false)
    const [isRetroDismissed, setIsRetroDismissed] = useState(false)

    const handleOpenRetro = async () => {
        setIsRetroOpen(true)
        if (!retroData) {
            setIsRetroLoading(true)
            try {
                const res = await api.get<MonthlyRetrospectiveResponse>('/sales/analytics/retrospective')
                setRetroData(res.data)
            } catch (err) {
                console.error('Failed to load retrospective:', err)
            } finally {
                setIsRetroLoading(false)
            }
        }
    }

    const today = useMemo(() => new Date(), [])
    const formattedDate = useMemo(() => {
        return new Intl.DateTimeFormat('pt-BR', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }).format(today)
    }, [today])

    if (isUserLoading) {
        return (
            <div className="flex min-h-[80dvh] w-full items-center justify-center px-4">
                <div className="flex flex-col items-center gap-3">
                    <Spinner size="lg" color="muted" />
                    <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                        Carregando cockpit operacional...
                    </p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-[85dvh] max-w-7xl mx-auto px-4 py-6 sm:px-6 sm:py-8 space-y-6 animate-page-enter">
            {/* Top Bar: Date, Active Tenant & Customization Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
                {/* Left: Date & Company Indicator */}
                <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-wider flex-wrap">
                        <span className="capitalize">{formattedDate}</span>
                        <span>•</span>
                        <span className="flex items-center gap-1 text-foreground font-medium">
                            <Building2 className="h-3 w-3 text-muted-foreground" />
                            {activeCompany?.trading_name || activeCompany?.name || 'Pareto Group'}
                        </span>
                        {isSyncing && (
                            <>
                                <span>•</span>
                                <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                                    <Spinner size="xs" variant="current" />
                                    Salvando layout...
                                </span>
                            </>
                        )}
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                        Cockpit Operacional
                    </h1>
                </div>

                {/* Right: Actions Controls */}
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={handleOpenRetro}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition-colors cursor-pointer"
                        title="Abrir apresentação da retrospectiva do mês"
                    >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Retrospectiva</span>
                    </button>

                    {isCustomized && (
                        <button
                            type="button"
                            onClick={() => void resetToDefault()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            title="Restaurar visualização recomendada para o seu cargo"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Restaurar Padrão</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => setIsPersonalizeOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-foreground text-background hover:bg-foreground/90 transition-colors cursor-pointer shadow-2xs"
                    >
                        <Sliders className="h-3.5 w-3.5" />
                        <span>Personalizar Cockpit</span>
                        {visibleWidgets.length < layout.length && (
                            <span className="ml-1 px-1.5 py-0.2 bg-background/20 rounded-full text-[10px] font-mono">
                                {visibleWidgets.length}/{layout.length}
                            </span>
                        )}
                    </button>
                </div>
            </div>

            {/* Retrospective Announcement Banner */}
            {!isRetroDismissed && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-primary/15 via-primary/5 to-transparent border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/20 text-primary shrink-0">
                            <Sparkles className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                                Retrospectiva do Mês Disponível
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-primary/20 text-primary uppercase font-bold">
                                    Novo
                                </span>
                            </h3>
                            <p className="text-xs text-muted-foreground mt-0.5">
                                Veja o mapa de calor de vendas (7x24 estilo GitHub), pódio de SKUs e principais destaques do mês.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={handleOpenRetro}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors cursor-pointer shadow-xs"
                        >
                            <Presentation className="w-3.5 h-3.5" />
                            <span>Ver Apresentação</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsRetroDismissed(true)}
                            className="px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                            Dispensar
                        </button>
                    </div>
                </div>
            )}

            {/* Main Interactive Grid */}
            {visibleWidgets.length > 0 ? (
                <CockpitGrid
                    widgets={visibleWidgets}
                    onReorder={reorder}
                />
            ) : (
                <div className="flex flex-col items-center justify-center p-12 text-center border border-dashed border-border rounded-xl bg-card">
                    <Sparkles className="h-8 w-8 text-muted-foreground/40 mb-3" />
                    <h3 className="text-sm font-semibold text-foreground">
                        Nenhum widget selecionado
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
                        Você desativou todos os blocos de dados da Home. Clique no botão abaixo para escolher quais seções deseja acompanhar.
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setIsPersonalizeOpen(true)}
                            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-foreground text-background hover:bg-foreground/90 transition-colors cursor-pointer"
                        >
                            Escolher Widgets
                        </button>
                        <button
                            type="button"
                            onClick={() => void resetToDefault()}
                            className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors cursor-pointer"
                        >
                            Restaurar Padrão
                        </button>
                    </div>
                </div>
            )}

            {/* Personalization Modal */}
            <PersonalizeHomeModal
                open={isPersonalizeOpen}
                onOpenChange={setIsPersonalizeOpen}
                layout={layout}
                onToggleVisibility={toggleVisibility}
                onReset={() => {
                    void resetToDefault()
                }}
            />

            {/* Retrospective Presentation Modal */}
            <MonthlyRetrospectiveModal
                open={isRetroOpen}
                onOpenChange={setIsRetroOpen}
                data={retroData}
                isLoading={isRetroLoading}
            />
        </div>
    )
}
