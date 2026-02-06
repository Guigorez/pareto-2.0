'use client'

import React, { createContext, useContext, useState, useEffect } from 'react'

interface SidebarContextType {
    isCollapsed: boolean
    toggleSidebar: () => void
    isMobileOpen: boolean
    setMobileOpen: (open: boolean) => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ children }: { children: React.ReactNode }) {
    const [isCollapsed, setIsCollapsed] = useState(false)
    const [isMobileOpen, setMobileOpen] = useState(false)

    // Optional: Persist state
    useEffect(() => {
        const stored = localStorage.getItem('sidebar_collapsed')
        if (stored) setIsCollapsed(JSON.parse(stored))
    }, [])

    const toggleSidebar = () => {
        setIsCollapsed(prev => {
            const newState = !prev
            localStorage.setItem('sidebar_collapsed', JSON.stringify(newState))
            return newState
        })
    }

    return (
        <SidebarContext.Provider value={{ isCollapsed, toggleSidebar, isMobileOpen, setMobileOpen }}>
            {children}
        </SidebarContext.Provider>
    )
}

export const useSidebar = () => {
    const context = useContext(SidebarContext)
    if (!context) throw new Error("useSidebar must be used within SidebarProvider")
    return context
}
