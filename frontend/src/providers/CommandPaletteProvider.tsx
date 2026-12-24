"use client"

import React, { createContext, useCallback, useContext, useMemo, useState } from "react"

interface CommandPaletteContextType {
    isOpen: boolean
    open: () => void
    close: () => void
    toggle: () => void
    setOpen: (open: boolean) => void
}

const CommandPaletteContext = createContext<CommandPaletteContextType | undefined>(undefined)

export function CommandPaletteProvider({ children }: { children: React.ReactNode }) {
    const [isOpen, setIsOpen] = useState(false)

    const open = useCallback(() => setIsOpen(true), [])
    const close = useCallback(() => setIsOpen(false), [])
    const toggle = useCallback(() => setIsOpen((prev) => !prev), [])
    const setOpen = useCallback((nextOpen: boolean) => setIsOpen(nextOpen), [])

    React.useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.repeat) return
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                toggle()
            }
        }
        document.addEventListener("keydown", down)
        return () => document.removeEventListener("keydown", down)
    }, [toggle])

    const value = useMemo(
        () => ({ isOpen, open, close, toggle, setOpen }),
        [isOpen, open, close, toggle, setOpen]
    )

    return (
        <CommandPaletteContext.Provider value={value}>
            {children}
        </CommandPaletteContext.Provider>
    )
}

export function useCommandPalette() {
    const context = useContext(CommandPaletteContext)
    if (context === undefined) {
        throw new Error("useCommandPalette must be used within a CommandPaletteProvider")
    }
    return context
}
