'use client'

import React, { createContext, useCallback, useContext, useState, useSyncExternalStore } from 'react'

const SIDEBAR_STORAGE_KEY = 'pareto_sidebar_collapsed'
const SIDEBAR_EVENT = 'pareto-sidebar-change'

function subscribeSidebar(callback: () => void) {
    if (typeof window === 'undefined') return () => {}
    window.addEventListener('storage', callback)
    window.addEventListener(SIDEBAR_EVENT, callback)
    return () => {
        window.removeEventListener('storage', callback)
        window.removeEventListener(SIDEBAR_EVENT, callback)
    }
}

function getSidebarSnapshot(): boolean {
    if (typeof window === 'undefined') return false
    try {
        return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
    } catch {
        return false
    }
}

function getSidebarServerSnapshot(): boolean {
    return false
}

interface SidebarContextType {
    isCollapsed: boolean
    toggleSidebar: () => void
    isMobileOpen: boolean
    setMobileOpen: (open: boolean) => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ children }: { children: React.ReactNode }) {
    const isCollapsed = useSyncExternalStore(
        subscribeSidebar,
        getSidebarSnapshot,
        getSidebarServerSnapshot
    )
    const [isMobileOpen, setMobileOpen] = useState(false)

    const toggleSidebar = useCallback(() => {
        if (typeof window === 'undefined') return
        const next = !getSidebarSnapshot()
        try {
            window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
        } catch {
            // ignore storage errors
        }
        window.dispatchEvent(new Event(SIDEBAR_EVENT))
    }, [])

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
