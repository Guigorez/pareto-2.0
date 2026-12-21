'use client'

import React, { useEffect, useRef } from 'react'
import { useAuth } from '@clerk/nextjs'
import type { Query, QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { useUserContext } from '@/context/UserContext'
import { getApiUrl } from '@/services/api'

export const REALTIME_SYNC_CHANNEL = 'pareto-realtime-sync'
export const REALTIME_CONNECTION_STATUS_EVENT = 'pareto:connection-status'
export const INVALIDATION_DEBOUNCE_MS = 250
export const RECONNECT_MIN_DELAY_MS = 1500
export const RECONNECT_MAX_DELAY_MS = 30000

const DOMAIN_PREFIXES: Record<string, readonly string[]> = {
    finance: ['finance', 'postings', 'cashflow', 'accounts', 'marketplaces', 'dre'],
    work: ['work', 'my-day', 'tasks', 'focus', 'notifications'],
    aurora: ['aurora', 'channels', 'inbox', 'calendar', 'events'],
    sales: ['sales', 'dashboard', 'goals', 'luneta'],
    purchases: ['purchase', 'purchases', 'imports', 'catalog', 'factories'],
    organization: ['organization', 'users', 'members', 'teams', 'settings', 'company', 'rbac'],
    operations: ['inventory', 'logistics', 'lisalog', 'correios', 'ficha'],
    marketing: ['marketing', 'ads', 'campaigns'],
    sop: ['sop', 'targets', 'sheets'],
}

export interface RealtimeSyncEvent {
    company_slug: string
    domain: string
    [key: string]: unknown
}

type InvalidateQueriesClient = Pick<QueryClient, 'invalidateQueries'>

function normalizeDomain(domain: string): string {
    return domain.trim().toLowerCase()
}

/**
 * Pure mapping from a backend realtime domain to React Query key prefixes.
 * Each prefix is a single-segment query key path, e.g. `['finance']`.
 * Drafts and form state are intentionally out of scope: only read queries
 * managed by React Query are invalidated.
 */
export function domainToQueryPrefixes(domain: string): string[][] {
    const prefixes = DOMAIN_PREFIXES[normalizeDomain(domain)]
    if (!prefixes) return []
    return prefixes.map((prefix) => [prefix])
}

export function queryKeyMatchesDomainPrefixes(
    queryKey: readonly unknown[],
    prefixes: readonly (readonly unknown[])[],
): boolean {
    const firstSegment = queryKey[0]
    if (typeof firstSegment !== 'string') return false
    return prefixes.some((prefix) => prefix[0] === firstSegment)
}

export function parseSseEventBlock(block: string): RealtimeSyncEvent | null {
    const dataLines: string[] = []

    for (const rawLine of block.split(/\r?\n/)) {
        const line = rawLine.trimEnd()
        if (!line || line.startsWith(':')) continue
        if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).replace(/^ /, ''))
        }
    }

    if (dataLines.length === 0) return null

    const rawData = dataLines.join('\n').trim()
    if (!rawData || rawData === '[DONE]') return null

    try {
        const parsed: unknown = JSON.parse(rawData)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
        return parsed as RealtimeSyncEvent
    } catch {
        return null
    }
}

/**
 * Incrementally parses SSE frames from streamed text chunks. Comments such as
 * `:ping` and heartbeat frames without a JSON payload are ignored.
 */
export function createSseEventParser(onEvent: (event: RealtimeSyncEvent) => void) {
    let buffer = ''

    const drain = () => {
        let separatorIndex = buffer.indexOf('\n\n')
        while (separatorIndex !== -1) {
            const block = buffer.slice(0, separatorIndex)
            buffer = buffer.slice(separatorIndex + 2)
            const event = parseSseEventBlock(block)
            if (event) onEvent(event)
            separatorIndex = buffer.indexOf('\n\n')
        }
    }

    return {
        push(chunk: string) {
            buffer = (buffer + chunk).replace(/\r\n/g, '\n')
            drain()
        },
        flush() {
            const remainder = buffer
            buffer = ''
            if (!remainder.trim()) return
            const event = parseSseEventBlock(remainder)
            if (event) onEvent(event)
        },
    }
}

export function matchesActiveCompany(
    event: unknown,
    activeCompanySlug: string,
): event is RealtimeSyncEvent {
    if (!activeCompanySlug || !event || typeof event !== 'object' || Array.isArray(event)) {
        return false
    }
    const candidate = event as Record<string, unknown>
    return (
        typeof candidate.company_slug === 'string' &&
        candidate.company_slug === activeCompanySlug &&
        typeof candidate.domain === 'string' &&
        candidate.domain.trim().length > 0
    )
}

export function invalidateQueriesForDomains(
    queryClient: InvalidateQueriesClient,
    domains: Iterable<string>,
): boolean {
    const prefixes = Array.from(domains).flatMap((domain) => domainToQueryPrefixes(domain))
    if (prefixes.length === 0) return false

    const predicate = (query: Query) =>
        queryKeyMatchesDomainPrefixes(query.queryKey, prefixes)

    try {
        void Promise.resolve(
            queryClient.invalidateQueries({
                predicate,
                refetchType: 'active',
            }),
        ).catch(() => {})
    } catch {
        // Invalidating read-only query cache must never break event processing.
    }
    return true
}

export function invalidateDomainQueries(
    queryClient: InvalidateQueriesClient,
    domain: string,
): boolean {
    return invalidateQueriesForDomains(queryClient, [domain])
}

/**
 * Applies one parsed realtime event to the query cache, enforcing company
 * isolation before invalidating the domain's read queries.
 */
export function processRealtimeEvent(params: {
    event: unknown
    activeCompanySlug: string
    queryClient: InvalidateQueriesClient
}): boolean {
    const { event, activeCompanySlug, queryClient } = params
    if (!matchesActiveCompany(event, activeCompanySlug)) return false
    return invalidateDomainQueries(queryClient, event.domain)
}

export function createDebouncedDomainInvalidator(
    queryClient: InvalidateQueriesClient,
    delayMs: number = INVALIDATION_DEBOUNCE_MS,
) {
    const pendingDomains = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | null = null

    const clearTimer = () => {
        if (timer !== null) {
            clearTimeout(timer)
            timer = null
        }
    }

    const flush = () => {
        clearTimer()
        if (pendingDomains.size === 0) return
        const domains = Array.from(pendingDomains)
        pendingDomains.clear()
        invalidateQueriesForDomains(queryClient, domains)
    }

    return {
        schedule(domain: string): boolean {
            const normalized = normalizeDomain(domain)
            if (!normalized || domainToQueryPrefixes(normalized).length === 0) return false
            pendingDomains.add(normalized)
            clearTimer()
            timer = setTimeout(flush, delayMs)
            return true
        },
        flush,
        cancel() {
            clearTimer()
            pendingDomains.clear()
        },
    }
}

function isOnlineConnectionStatusEvent(event: Event): boolean {
    const detail = (event as CustomEvent<unknown>).detail
    if (detail === 'online') return true
    if (typeof detail === 'string') return detail.trim().toLowerCase() === 'online'
    if (detail && typeof detail === 'object') {
        const record = detail as Record<string, unknown>
        if (record.online === true) return true
        const status = record.status ?? record.state
        return typeof status === 'string' && status.trim().toLowerCase() === 'online'
    }
    return false
}

export function RealtimeSyncProvider({ children }: { children: React.ReactNode }) {
    const { currentUser, activeCompanySlug } = useUserContext()
    const { getToken } = useAuth()
    const queryClient = useQueryClient()
    const getTokenRef = useRef(getToken)
    getTokenRef.current = getToken

    useEffect(() => {
        if (!currentUser || !activeCompanySlug) return

        let disposed = false
        let controller: AbortController | null = null
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null
        let retryDelay = RECONNECT_MIN_DELAY_MS
        let channel: BroadcastChannel | null = null

        const invalidator = createDebouncedDomainInvalidator(queryClient)

        if (typeof BroadcastChannel !== 'undefined') {
            try {
                channel = new BroadcastChannel(REALTIME_SYNC_CHANNEL)
                channel.onmessage = (message: MessageEvent) => {
                    if (disposed) return
                    const data: unknown = message.data
                    if (!matchesActiveCompany(data, activeCompanySlug)) return
                    invalidator.schedule(data.domain)
                }
            } catch {
                channel = null
            }
        }

        const sseParser = createSseEventParser((event) => {
            if (disposed || !matchesActiveCompany(event, activeCompanySlug)) return
            const scheduled = invalidator.schedule(event.domain)
            if (!scheduled) return
            try {
                channel?.postMessage({
                    company_slug: activeCompanySlug,
                    domain: event.domain,
                })
            } catch {
                // Cross-tab sync is best effort.
            }
        })

        const clearReconnectTimer = () => {
            if (reconnectTimer !== null) {
                clearTimeout(reconnectTimer)
                reconnectTimer = null
            }
        }

        const scheduleReconnect = () => {
            if (disposed || reconnectTimer !== null) return
            const delay = retryDelay
            retryDelay = Math.min(retryDelay * 2, RECONNECT_MAX_DELAY_MS)
            reconnectTimer = setTimeout(() => {
                reconnectTimer = null
                void connect()
            }, delay)
        }

        const connect = async () => {
            if (disposed || controller) return
            const currentController = new AbortController()
            controller = currentController

            try {
                let token: string | null = null
                try {
                    token = await getTokenRef.current()
                } catch {
                    token = null
                }
                if (disposed || controller !== currentController) return

                const headers: Record<string, string> = {
                    Accept: 'text/event-stream',
                    'X-Company-Slug': activeCompanySlug,
                }
                if (token) headers.Authorization = `Bearer ${token}`

                const response = await fetch(`${getApiUrl()}/events/stream`, {
                    method: 'GET',
                    headers,
                    signal: currentController.signal,
                    cache: 'no-store',
                })

                if (disposed || controller !== currentController) return
                if (!response.ok || !response.body) {
                    throw new Error(`SSE connection failed with status ${response.status}`)
                }

                retryDelay = RECONNECT_MIN_DELAY_MS

                const reader = response.body.getReader()
                const decoder = new TextDecoder()
                try {
                    while (!disposed && controller === currentController) {
                        const { done, value } = await reader.read()
                        if (done) break
                        if (value) {
                            sseParser.push(decoder.decode(value, { stream: true }))
                        }
                    }
                    if (!disposed) {
                        sseParser.push(decoder.decode())
                        sseParser.flush()
                    }
                } finally {
                    try {
                        reader.releaseLock()
                    } catch {
                        // Reader may already be closed after abort.
                    }
                }
            } catch {
                if (disposed || currentController.signal.aborted) return
                // Network/HTTP failure: reconnect with exponential backoff below.
            } finally {
                if (controller === currentController) controller = null
            }

            if (!disposed) scheduleReconnect()
        }

        const reconnectNow = () => {
            if (disposed || controller) return
            clearReconnectTimer()
            retryDelay = RECONNECT_MIN_DELAY_MS
            void connect()
        }

        const handleOnline = () => reconnectNow()

        const handleConnectionStatus = (event: Event) => {
            if (isOnlineConnectionStatusEvent(event)) reconnectNow()
        }

        if (typeof window !== 'undefined') {
            window.addEventListener('online', handleOnline)
            window.addEventListener(REALTIME_CONNECTION_STATUS_EVENT, handleConnectionStatus)
        }

        void connect()

        return () => {
            disposed = true
            clearReconnectTimer()
            invalidator.cancel()
            controller?.abort()
            controller = null
            if (channel) {
                try {
                    channel.onmessage = null
                    channel.close()
                } catch {
                    // Ignore channel close failures during teardown.
                }
                channel = null
            }
            if (typeof window !== 'undefined') {
                window.removeEventListener('online', handleOnline)
                window.removeEventListener(REALTIME_CONNECTION_STATUS_EVENT, handleConnectionStatus)
            }
        }
    }, [currentUser, activeCompanySlug, queryClient])

    return <>{children}</>
}
