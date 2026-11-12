'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { arrayMove } from '@dnd-kit/sortable'
import { useQuery } from '@tanstack/react-query'
import api from '@/services/api'
import { useUserContext } from '@/context/UserContext'
import { toast } from 'sonner'
import {
    cloneDefaultLayout,
    DEFAULT_HOME_WIDGETS,
    HomePreferencesResponse,
    STORAGE_KEY,
    WidgetConfig,
} from './types'

export function reorderWidgets(
    widgets: WidgetConfig[],
    activeId: string,
    overId: string
): WidgetConfig[] {
    const oldIndex = widgets.findIndex((w) => w.id === activeId)
    const newIndex = widgets.findIndex((w) => w.id === overId)

    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
        return [...widgets]
    }

    const moved = arrayMove(widgets, oldIndex, newIndex)
    return moved.map((w, index) => ({
        ...w,
        order: index,
    }))
}

export function toggleWidgetVisibility(
    widgets: WidgetConfig[],
    id: string,
    visible: boolean
): WidgetConfig[] {
    return widgets.map((w) => {
        if (w.id === id) {
            return { ...w, visible }
        }
        return w
    })
}

export function deserializeLayoutPreference(raw: string | null): {
    widgets: WidgetConfig[]
    isValid: boolean
    fallbackUsed: boolean
} {
    if (!raw) {
        return {
            widgets: cloneDefaultLayout(),
            isValid: false,
            fallbackUsed: true,
        }
    }

    try {
        const parsed = JSON.parse(raw)
        if (!parsed || !Array.isArray(parsed.widgets)) {
            return {
                widgets: cloneDefaultLayout(),
                isValid: false,
                fallbackUsed: true,
            }
        }

        const validIds = new Set([
            'my_day',
            'sales_mtd',
            'finance_dre',
            'purchase_rupture',
            'operations',
            'executive',
        ])

        const widgets: WidgetConfig[] = []
        for (const item of parsed.widgets) {
            if (
                typeof item === 'object' &&
                item !== null &&
                typeof item.id === 'string' &&
                validIds.has(item.id) &&
                typeof item.visible === 'boolean' &&
                typeof item.order === 'number' &&
                (item.size === 'full' || item.size === 'half')
            ) {
                widgets.push({
                    id: item.id,
                    visible: item.visible,
                    order: item.order,
                    size: item.size,
                })
            }
        }

        if (widgets.length === 0) {
            return {
                widgets: cloneDefaultLayout(),
                isValid: false,
                fallbackUsed: true,
            }
        }

        widgets.sort((a, b) => a.order - b.order)

        return {
            widgets,
            isValid: true,
            fallbackUsed: false,
        }
    } catch {
        return {
            widgets: cloneDefaultLayout(),
            isValid: false,
            fallbackUsed: true,
        }
    }
}

export function serializeLayoutPreference(widgets: WidgetConfig[]): string {
    return JSON.stringify({
        version: 1,
        widgets,
        updated_at: new Date().toISOString(),
    })
}

export function useHomeLayout() {
    const { activeCompanySlug, currentUser } = useUserContext()
    const [layout, setLayout] = useState<WidgetConfig[]>(() => {
        if (typeof window !== 'undefined') {
            const raw = localStorage.getItem(STORAGE_KEY)
            const res = deserializeLayoutPreference(raw)
            return res.widgets
        }
        return cloneDefaultLayout()
    })

    const [preset, setPreset] = useState<string>('default')
    const [isSyncing, setIsSyncing] = useState<boolean>(false)

    // Check if layout differs from default
    const isCustomized = useMemo(() => {
        if (layout.length !== DEFAULT_HOME_WIDGETS.length) return true
        for (let i = 0; i < layout.length; i++) {
            const current = layout[i]
            const initial = DEFAULT_HOME_WIDGETS[i]
            if (
                current.id !== initial.id ||
                current.visible !== initial.visible ||
                current.order !== initial.order ||
                current.size !== initial.size
            ) {
                return true
            }
        }
        return false
    }, [layout])

    // Keep initial preferences in the query cache so the entrance can wait for
    // the remote layout and any widgets it mounts, as well as widget data.
    const preferences = useQuery({
        queryKey: ['home_preferences', activeCompanySlug, currentUser?.id],
        queryFn: async () => {
            const { data } = await api.get<HomePreferencesResponse>('/home/preferences')
            return data
        },
        retry: false,
        staleTime: 0,
    })

    useEffect(() => {
        const data = preferences.data
        if (!data || !Array.isArray(data.widgets) || data.widgets.length === 0) return

        setPreset(data.preset || 'custom')

        // Preserve the existing local preference precedence.
        const localRaw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
        if (!localRaw) {
            setLayout(data.widgets)
            localStorage.setItem(STORAGE_KEY, serializeLayoutPreference(data.widgets))
        }
    }, [preferences.data])

    useEffect(() => {
        if (preferences.error) {
            console.debug('[useHomeLayout] Could not fetch remote preferences, using local.', preferences.error)
        }
    }, [preferences.error])

    // Sync changes to backend (debounced)
    const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null)

    const syncToRemote = useCallback((widgets: WidgetConfig[]) => {
        if (syncTimeoutRef.current) {
            clearTimeout(syncTimeoutRef.current)
        }

        syncTimeoutRef.current = setTimeout(async () => {
            try {
                setIsSyncing(true)
                await api.put('/home/preferences', {
                    version: 1,
                    widgets,
                    preset: 'custom',
                })
            } catch (error) {
                console.debug('[useHomeLayout] Failed to save preferences remotely.', error)
            } finally {
                setIsSyncing(false)
            }
        }, 800)
    }, [])

    // Persist to local storage and queue remote sync
    const persistLayout = useCallback(
        (newLayout: WidgetConfig[]) => {
            setLayout(newLayout)
            if (typeof window !== 'undefined') {
                localStorage.setItem(STORAGE_KEY, serializeLayoutPreference(newLayout))
            }
            syncToRemote(newLayout)
        },
        [syncToRemote]
    )

    const reorder = useCallback(
        (activeId: string, overId: string) => {
            setLayout((prev) => {
                const next = reorderWidgets(prev, activeId, overId)
                if (typeof window !== 'undefined') {
                    localStorage.setItem(STORAGE_KEY, serializeLayoutPreference(next))
                }
                syncToRemote(next)
                return next
            })
        },
        [syncToRemote]
    )

    const toggleVisibility = useCallback(
        (id: string, visible: boolean) => {
            setLayout((prev) => {
                const next = toggleWidgetVisibility(prev, id, visible)
                if (typeof window !== 'undefined') {
                    localStorage.setItem(STORAGE_KEY, serializeLayoutPreference(next))
                }
                syncToRemote(next)
                return next
            })
        },
        [syncToRemote]
    )

    const resetToDefault = useCallback(async () => {
        try {
            setIsSyncing(true)
            const { data } = await api.post<HomePreferencesResponse>('/home/preferences/reset')
            const restored = data?.widgets && data.widgets.length > 0 ? data.widgets : cloneDefaultLayout()
            setLayout(restored)
            setPreset(data?.preset || 'default')
            if (typeof window !== 'undefined') {
                localStorage.setItem(STORAGE_KEY, serializeLayoutPreference(restored))
            }
            toast.success('Layout restaurado para o padrão recomendado.')
        } catch {
            const fallback = cloneDefaultLayout()
            setLayout(fallback)
            setPreset('default')
            if (typeof window !== 'undefined') {
                localStorage.setItem(STORAGE_KEY, serializeLayoutPreference(fallback))
            }
            toast.success('Layout restaurado para o padrão.')
        } finally {
            setIsSyncing(false)
        }
    }, [])

    const visibleWidgets = useMemo(() => {
        return layout
            .filter((w) => w.visible)
            .sort((a, b) => a.order - b.order)
    }, [layout])

    return {
        layout,
        visibleWidgets,
        preset,
        isCustomized,
        isSyncing,
        reorder,
        toggleVisibility,
        resetToDefault,
        persistLayout,
    }
}
