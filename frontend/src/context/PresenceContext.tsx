'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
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

const HEARTBEAT_INTERVAL_MS = 20_000 // 20s heartbeat
const AWAY_IDLE_TIMEOUT_MS = 90_000 // 90s background/idle -> away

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
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const sessionIdRef = useRef<string>('')
  const awayTimerRef = useRef<NodeJS.Timeout | null>(null)
  const statusRef = useRef<'online' | 'away'>('online')

  useEffect(() => {
    sessionIdRef.current = getOrCreateTabSessionId()
  }, [])

  const sendHeartbeat = useCallback(async (forcedStatus?: 'online' | 'away') => {
    if (!currentUser) return
    const status = forcedStatus || statusRef.current
    try {
      const response = await api.post<{ count: number; users: OnlineUser[] }>('/presence/heartbeat', {
        session_id: sessionIdRef.current,
        status,
      })
      if (response.data && Array.isArray(response.data.users)) {
        setOnlineUsers(response.data.users)
      }
    } catch {
      // Graceful ignore on network drops / auth transition
    } finally {
      setIsLoading(false)
    }
  }, [currentUser])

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

    // Interval heartbeat
    const interval = setInterval(() => {
      sendHeartbeat()
    }, HEARTBEAT_INTERVAL_MS)

    // Visibility / Focus handlers
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (awayTimerRef.current) {
          clearTimeout(awayTimerRef.current)
          awayTimerRef.current = null
        }
        statusRef.current = 'online'
        sendHeartbeat('online')
      } else {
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
        sendHeartbeat('online')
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
      clearInterval(interval)
      if (awayTimerRef.current) {
        clearTimeout(awayTimerRef.current)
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

  return (
    <PresenceContext.Provider
      value={{
        onlineUsers,
        onlineCount: onlineUsers.length,
        isLoading,
        isUserOnline,
        getUserPresence,
        refresh,
      }}
    >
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
