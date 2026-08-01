'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'

interface SandboxContextType {
    isSandbox: boolean
    toggleSandbox: () => void
}

const SandboxContext = createContext<SandboxContextType | undefined>(undefined)

const STORAGE_KEY = 'pareto_sandbox_mode'

export function SandboxProvider({ children }: { children: React.ReactNode }) {
    const [isSandbox, setIsSandbox] = useState(false)

    // Hydrate from localStorage
    useEffect(() => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY)
            if (stored === 'true') setIsSandbox(true)
        } catch {
            // SSR or storage unavailable
        }
    }, [])

    const toggleSandbox = useCallback(() => {
        setIsSandbox(prev => {
            const next = !prev
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
            } catch {
                // storage unavailable
            }
            return next
        })
    }, [])

    return (
        <SandboxContext.Provider value={{ isSandbox, toggleSandbox }}>
            {children}
        </SandboxContext.Provider>
    )
}

export function useSandbox() {
    const ctx = useContext(SandboxContext)
    if (!ctx) throw new Error('useSandbox must be used within SandboxProvider')
    return ctx
}
