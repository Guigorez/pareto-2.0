"use client"
import { BareButton } from "@/components/ui/button"

import React, { useEffect } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

export interface FloatingSelectionAction {
    id: string
    label: string
    icon?: React.ReactNode
    onClick: () => void
    variant?: "default" | "danger"
    disabled?: boolean
}

export interface FloatingSelectionDockProps {
    selectedCount: number
    selectedLabel?: string
    actions?: FloatingSelectionAction[]
    children?: React.ReactNode
    onClear?: () => void
    clearLabel?: string
    enableEscapeShortcut?: boolean
    className?: string
}

export function FloatingSelectionDock({
    selectedCount,
    selectedLabel,
    actions,
    children,
    onClear,
    clearLabel = "Limpar",
    enableEscapeShortcut = true,
    className,
}: FloatingSelectionDockProps) {
    const prefersReducedMotion = useReducedMotion()

    useEffect(() => {
        if (!enableEscapeShortcut || selectedCount <= 0 || !onClear) return

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape" || event.defaultPrevented) return
            const activeDialog = document.querySelector("[role='dialog']")
            if (activeDialog) return
            onClear()
        }

        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [enableEscapeShortcut, selectedCount, onClear])

    const defaultLabel = selectedCount === 1 ? "selecionado" : "selecionados"

    return (
        <AnimatePresence>
            {selectedCount > 0 && (
                <motion.div
                    role="region"
                    aria-label="Ações em lote para itens selecionados"
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
                    transition={
                        prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
                    }
                    className={cn(
                        "fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-2rem)] overflow-x-auto",
                        "rounded-xl bg-zinc-950 dark:bg-zinc-900 text-zinc-50 border border-white/10 shadow-xl px-2.5 py-1.5",
                        "flex items-center gap-1.5 whitespace-nowrap",
                        className
                    )}
                >
                    <div className="flex items-center gap-2 pl-1 pr-1.5 text-xs">
                        <Badge variant="outline" size="sm" className="font-mono tabular-nums">
                            {selectedCount}
                        </Badge>
                        <span className="text-zinc-300 font-medium">
                            {selectedLabel ?? defaultLabel}
                        </span>
                    </div>

                    {(actions?.length || children) && (
                        <>
                            <div className="h-4 w-px bg-white/15 shrink-0" />
                            <div className="flex items-center gap-1">
                                {actions?.map((action) => (
                                    <BareButton
                                        key={action.id}
                                        type="button"
                                        disabled={action.disabled}
                                        onClick={action.onClick}
                                        className={cn(
                                            "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                                            action.variant === "danger"
                                                ? "text-rose-400 hover:text-rose-300 hover:bg-rose-500/15"
                                                : "text-zinc-200 hover:text-white hover:bg-white/10"
                                        )}
                                    >
                                        {action.icon && (
                                            <span className="inline-flex shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5">
                                                {action.icon}
                                            </span>
                                        )}
                                        <span>{action.label}</span>
                                    </BareButton>
                                ))}
                                {children}
                            </div>
                        </>
                    )}

                    {onClear && (
                        <>
                            <div className="h-4 w-px bg-white/15 shrink-0" />
                            <BareButton
                                type="button"
                                onClick={onClear}
                                className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            >
                                <span>{clearLabel}</span>
                                {enableEscapeShortcut && (
                                    <kbd className="hidden sm:inline-flex h-4 items-center justify-center rounded border border-white/15 bg-white/5 px-1 font-mono text-[10px] font-medium text-zinc-300">
                                        Esc
                                    </kbd>
                                )}
                            </BareButton>
                        </>
                    )}
                </motion.div>
            )}
        </AnimatePresence>
    )
}
