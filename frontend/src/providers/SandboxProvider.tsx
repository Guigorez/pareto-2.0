'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'

export type SandboxScenario = 'off' | 'default' | 'zeroed' | 'full' | 'skeleton'

export interface ScenarioMeta {
    id: SandboxScenario
    label: string
    shortLabel: string
    description: string
    badge?: string
    badgeColor?: string
    dotColor?: string
}

export const SANDBOX_SCENARIOS: ScenarioMeta[] = [
    {
        id: 'off',
        label: 'Desligado (Dados Reais)',
        shortLabel: 'Dados Reais',
        description: 'Conectado à API e banco de dados real em produção/homolog',
        badge: 'Live',
        badgeColor: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
        dotColor: '#71717a',
    },
    {
        id: 'default',
        label: 'Demonstração Normal',
        shortLabel: 'Normal (~R$ 48k)',
        description: 'Vendas diárias (~R$ 48k) e Meu Dia produtivo com foco ativo (~19 min) e 3 compromissos',
        badge: 'Padrão',
        badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
        dotColor: '#10b981',
    },
    {
        id: 'zeroed',
        label: 'Dados Zerados (Loja Nova / Dia Vazio)',
        shortLabel: 'Zerado (R$ 0)',
        description: 'Métricas em R$ 0 e Meu Dia aberto sem compromissos para testar empty-states',
        badge: 'Empty',
        badgeColor: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
        dotColor: '#f59e0b',
    },
    {
        id: 'full',
        label: 'Alto Volume (Black Friday / Dia Crítico)',
        shortLabel: 'High Volume (R$ 1.48M)',
        description: 'Stress test (~R$ 1.48M) e Meu Dia crítico com foco emergencial, atrasos e bloqueios',
        badge: 'Stress',
        badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300',
        dotColor: '#a855f7',
    },
    {
        id: 'skeleton',
        label: 'Modo Esqueleto (Wireframe)',
        shortLabel: 'Esqueleto (Layout)',
        description: 'Simula o loading perpétuo mostrando apenas o esqueleto visual do layout',
        badge: 'Layout',
        badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
        dotColor: '#3b82f6',
    },
]

interface SandboxContextType {
    isSandbox: boolean
    scenario: SandboxScenario
    setScenario: (scenario: SandboxScenario) => void
    toggleSandbox: () => void
    currentScenarioMeta: ScenarioMeta
}

const SandboxContext = createContext<SandboxContextType | undefined>(undefined)

const STORAGE_KEY = 'pareto_sandbox_scenario_v2'
const LEGACY_STORAGE_KEY = 'pareto_sandbox_mode'

export function SandboxProvider({ children }: { children: React.ReactNode }) {
    const [scenario, setScenarioState] = useState<SandboxScenario>('off')
    const [mounted, setMounted] = useState(false)

    // Hydrate from localStorage
    useEffect(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY)
            if (stored && ['off', 'default', 'zeroed', 'full', 'skeleton'].includes(stored)) {
                setScenarioState(stored as SandboxScenario)
            } else {
                // Check legacy key
                const legacy = localStorage.getItem(LEGACY_STORAGE_KEY)
                if (legacy === 'true') {
                    setScenarioState('default')
                }
            }
        } catch {
            // SSR or storage unavailable
        }
        setMounted(true)
    }, [])

    const setScenario = useCallback((newScenario: SandboxScenario) => {
        setScenarioState(newScenario)
        try {
            localStorage.setItem(STORAGE_KEY, newScenario)
            localStorage.setItem(LEGACY_STORAGE_KEY, newScenario !== 'off' ? 'true' : 'false')
        } catch {
            // storage unavailable
        }
    }, [])

    const toggleSandbox = useCallback(() => {
        setScenarioState(prev => {
            const next = prev === 'off' ? 'default' : 'off'
            try {
                localStorage.setItem(STORAGE_KEY, next)
                localStorage.setItem(LEGACY_STORAGE_KEY, next !== 'off' ? 'true' : 'false')
            } catch {}
            return next
        })
    }, [])

    const isSandbox = scenario !== 'off'
    const currentScenarioMeta = SANDBOX_SCENARIOS.find(s => s.id === scenario) || SANDBOX_SCENARIOS[0]

    return (
        <SandboxContext.Provider
            value={{
                isSandbox,
                scenario,
                setScenario,
                toggleSandbox,
                currentScenarioMeta,
            }}
        >
            {children}
        </SandboxContext.Provider>
    )
}

export function useSandbox() {
    const ctx = useContext(SandboxContext)
    if (!ctx) throw new Error('useSandbox must be used within SandboxProvider')
    return ctx
}
