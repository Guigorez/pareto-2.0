'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useAuth } from '@clerk/nextjs'
import Cookies from 'js-cookie'
import api, { getApiUrl } from '@/services/api'
import { useUserContext } from '@/context/UserContext'

export interface OnlineUser {
  id: string
  name: string
  nickname?: string | null
  email: string
  avatar_base64?: string | null
  status: 'online' | 'away'
  company_id?: number | null
  company_slug?: string | null
  last_seen: string
}

export interface PresenceContextValue {
  onlineUsers: OnlineUser[]
  onlineCount: number
  isLoading: boolean
  isUserOnline: (userId: string) => boolean
  getUserPresence: (userId: string) => OnlineUser | undefined
  refresh: () => Promise<void>
}

const PresenceContext = createContext<PresenceContextValue | null>(null)

const HEARTBEAT_INTERVAL_MS = 60_000 // 60s heartbeat
const HEARTBEAT_VISIBILITY_COOLDOWN_MS = 15_000 // min gap before visibility-triggered heartbeat
const AWAY_IDLE_TIMEOUT_MS = 60_000 // 60s background/idle -> away

function getOrCreateTabSessionId(): string {
  if (typeof window === 'undefined') return 'server-session'
  try {
    const key = 'pareto_tab_session_id'
    let id = sessionStorage.getItem(key)
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      sessionStorage.setItem(key, id)
    }
    return id
  } catch {
    return `sess-${Date.now()}`
  }
}

export function PresenceProvider({ children }: { children: React.ReactNode }) {
  const { currentUser, activeCompanySlug } = useUserContext()
  const { getToken } = useAuth()
  const getTokenRef = useRef(getToken)
  getTokenRef.current = getToken

  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const sessionIdRef = useRef<string>('')
  if (!sessionIdRef.current && typeof window !== 'undefined') {
    sessionIdRef.current = getOrCreateTabSessionId()
  }

  const awayTimerRef = useRef<NodeJS.Timeout | null>(null)
  const statusRef = useRef<'online' | 'away'>('online')
  const lastHeartbeatAtRef = useRef<number>(0)

  const sendHeartbeat = useCallback(async (forcedStatus?: 'online' | 'away') => {
    if (!currentUser) return
    // Never fire heartbeat requests from a hidden/background tab.
    if (typeof document !== 'undefined' && document.hidden) return
    lastHeartbeatAtRef.current = Date.now()
    const status = forcedStatus || statusRef.current
    try {
      const token = await getTokenRef.current().catch(() => null)
      const companySlug = activeCompanySlug || Cookies.get('pareto_company_slug') || ''

      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`
      if (companySlug) headers['X-Company-Slug'] = companySlug
      if (currentUser.email) headers['X-User-Email'] = currentUser.email

      const response = await api.post<{ count: number; users: OnlineUser[] }>(
        '/presence/heartbeat',
        {
          session_id: sessionIdRef.current,
          status,
          name: currentUser.name,
          nickname: currentUser.nickname,
          email: currentUser.email,
          company_slug: companySlug,
        },
        { headers }
      )
      if (response.data && Array.isArray(response.data.users)) {
        setOnlineUsers(response.data.users)
      }
    } catch (err) {
      console.warn('[Presence] Heartbeat failed:', err)
    } finally {
      setIsLoading(false)
    }
  }, [currentUser, activeCompanySlug])

  const refresh = useCallback(async () => {
    setIsLoading(true)
    await sendHeartbeat()
  }, [sendHeartbeat])

  // Periodic heartbeat & visibility listeners
  useEffect(() => {
    if (!currentUser) {
      setOnlineUsers([])
      return
    }

    // Initial heartbeat
    setIsLoading(true)
    sendHeartbeat('online')

    // Interval heartbeat, paused while the tab is hidden.
    let interval: ReturnType<typeof setInterval> | null = null
    const startInterval = () => {
      if (interval === null) {
        interval = setInterval(() => {
          sendHeartbeat()
        }, HEARTBEAT_INTERVAL_MS)
      }
    }
    const stopInterval = () => {
      if (interval !== null) {
        clearInterval(interval)
        interval = null
      }
    }
    if (!document.hidden) startInterval()

    // Visibility / Focus handlers
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (awayTimerRef.current) {
          clearTimeout(awayTimerRef.current)
          awayTimerRef.current = null
        }
        statusRef.current = 'online'
        startInterval()
        if (Date.now() - lastHeartbeatAtRef.current >= HEARTBEAT_VISIBILITY_COOLDOWN_MS) {
          sendHeartbeat('online')
        }
      } else {
        stopInterval()
        // Tab went to background -> schedule 'away' status after timeout
        if (!awayTimerRef.current) {
          awayTimerRef.current = setTimeout(() => {
            statusRef.current = 'away'
            sendHeartbeat('away')
          }, AWAY_IDLE_TIMEOUT_MS)
        }
      }
    }

    const handleFocus = () => {
      if (statusRef.current === 'away') {
        statusRef.current = 'online'
        startInterval()
        if (Date.now() - lastHeartbeatAtRef.current >= HEARTBEAT_VISIBILITY_COOLDOWN_MS) {
          sendHeartbeat('online')
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleFocus)

    // Graceful leave on unload
    const handleBeforeUnload = () => {
      const sessionId = sessionIdRef.current
      if (!sessionId) return

      const url = `${getApiUrl()}/presence/leave`
      const body = JSON.stringify({ session_id: sessionId })
      const companySlug = Cookies.get('pareto_company_slug') || activeCompanySlug

      if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
        const blob = new Blob([body], { type: 'application/json' })
        navigator.sendBeacon(url, blob)
      } else {
        fetch(url, {
          method: 'POST',
          body,
          headers: {
            'Content-Type': 'application/json',
            ...(companySlug ? { 'X-Company-Slug': companySlug } : {}),
          },
          keepalive: true,
        }).catch(() => {})
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      stopInterval()
      if (awayTimerRef.current) {
        clearTimeout(awayTimerRef.current)
        awayTimerRef.current = null
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  }, [currentUser, activeCompanySlug, sendHeartbeat])

  const isUserOnline = useCallback(
    (userId: string) => {
      if (!userId) return false
      return onlineUsers.some((u) => u.id === userId)
    },
    [onlineUsers]
  )

  const getUserPresence = useCallback(
    (userId: string) => {
      if (!userId) return undefined
      return onlineUsers.find((u) => u.id === userId)
    },
    [onlineUsers]
  )

  const value = useMemo<PresenceContextValue>(() => ({
    onlineUsers,
    onlineCount: onlineUsers.length,
    isLoading,
    isUserOnline,
    getUserPresence,
    refresh,
  }), [onlineUsers, isLoading, isUserOnline, getUserPresence, refresh])

  return (
    <PresenceContext.Provider value={value}>
      {children}
    </PresenceContext.Provider>
  )
}

export function usePresence(): PresenceContextValue {
  const context = useContext(PresenceContext)
  if (!context) {
    throw new Error('usePresence must be used within a PresenceProvider')
  }
  return context
}
