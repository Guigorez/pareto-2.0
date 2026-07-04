"use client"

import React, { createContext, useContext, useState, useCallback } from "react"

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

    React.useEffect(() => {
        const down = (e: KeyboardEvent) => {
            if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                toggle()
            }
        }
        document.addEventListener("keydown", down)
        return () => document.removeEventListener("keydown", down)
    }, [toggle])

    return (
        <CommandPaletteContext.Provider value={{ isOpen, open, close, toggle, setOpen: setIsOpen }}>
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
