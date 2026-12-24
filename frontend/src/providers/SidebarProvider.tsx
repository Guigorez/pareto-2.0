'use client'

import React, { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from 'react'

export const SIDEBAR_STORAGE_KEY = 'pareto_sidebar_collapsed'
export const SIDEBAR_EVENT = 'pareto-sidebar-change'

export function subscribeSidebar(callback: () => void) {
    if (typeof window === 'undefined') return () => {}
    window.addEventListener(SIDEBAR_EVENT, callback)
    return () => {
        window.removeEventListener(SIDEBAR_EVENT, callback)
    }
}

export function getSidebarSnapshot(): boolean {
    if (typeof window === 'undefined') return false
    try {
        const sessionValue = window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY)
        if (sessionValue !== null) {
            return sessionValue === 'true'
        }
        return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true'
    } catch {
        return false
    }
}

export function getSidebarServerSnapshot(): boolean {
    return false
}

export function toggleSidebarState(): boolean {
    if (typeof window === 'undefined') return false
    const next = !getSidebarSnapshot()
    try {
        window.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
    } catch {
        // ignore storage errors
    }
    try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
    } catch {
        // ignore storage errors
    }
    window.dispatchEvent(new Event(SIDEBAR_EVENT))
    return next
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
    const [isMobileOpen, setIsMobileOpen] = useState(false)

    const toggleSidebar = useCallback(() => {
        toggleSidebarState()
    }, [])

    const setMobileOpen = useCallback((open: boolean) => {
        setIsMobileOpen(open)
    }, [])

    const value = useMemo(
        () => ({ isCollapsed, toggleSidebar, isMobileOpen, setMobileOpen }),
        [isCollapsed, toggleSidebar, isMobileOpen, setMobileOpen]
    )

    return (
        <SidebarContext.Provider value={value}>
            {children}
        </SidebarContext.Provider>
    )
}

/** Each desktop tab gets a sidebar context boundary while its preference stays shared. */
export function DesktopSidebarProvider({ children }: { children: React.ReactNode }) {
    return <SidebarProvider>{children}</SidebarProvider>
}

export const useSidebar = () => {
    const context = useContext(SidebarContext)
    if (!context) throw new Error("useSidebar must be used within SidebarProvider")
    return context
}
