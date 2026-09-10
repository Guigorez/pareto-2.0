'use client'

import React, { createContext, useContext, useState } from 'react'
import { useThemeCustomizer } from '@/providers/ThemeCustomizerProvider'

interface SidebarContextType {
    isCollapsed: boolean
    toggleSidebar: () => void
    isMobileOpen: boolean
    setMobileOpen: (open: boolean) => void
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined)

export function SidebarProvider({ children }: { children: React.ReactNode }) {
    let customizer: ReturnType<typeof useThemeCustomizer> | null = null
    try {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        customizer = useThemeCustomizer()
    } catch {
        // ThemeCustomizerProvider not present in tree
    }

    const [fallbackCollapsed, setFallbackCollapsed] = useState(false)
    const [isMobileOpen, setMobileOpen] = useState(false)

    const isCollapsed = customizer
        ? customizer.config.sidebarCollapse === "icon"
        : fallbackCollapsed

    const toggleSidebar = () => {
        if (customizer) {
            if (customizer.config.sidebarCollapse === "icon") {
                customizer.setSidebarCollapse("expanded")
            } else {
                customizer.setSidebarCollapse("icon")
            }
        } else {
            setFallbackCollapsed(prev => !prev)
        }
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
