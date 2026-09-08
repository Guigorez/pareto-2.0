'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCircle2, PackageX, Target, MessageSquare, AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { toast } from 'sonner'
import api from '@/services/api'

type Notification = {
  id: string
  title: string
  description: string
  time: string
  type: 'alert' | 'system' | 'task' | 'message'
  read: boolean
}

type ApiNotification = {
  id: number
  title: string
  message: string
  type: string
  is_read: boolean
  created_at: string
}

function normalizeType(type: string): Notification['type'] {
  if (type === 'error' || type === 'alert') return 'alert'
  if (type === 'task') return 'task'
  if (type === 'message') return 'message'
  return 'system'
}

function mapNotification(notification: ApiNotification): Notification {
  return {
    id: String(notification.id),
    title: notification.title,
    description: notification.message,
    time: new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(notification.created_at)),
    type: normalizeType(notification.type),
    read: notification.is_read,
  }
}

export function NotificationMenu() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isError, setIsError] = useState(false)
  const [isMarkingRead, setIsMarkingRead] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true)
    setIsError(false)
    try {
      const { data } = await api.get<{ notifications: ApiNotification[] }>('/notifications')
      setNotifications((data.notifications || []).map(mapNotification))
    } catch (err) {
      console.error('Falha ao carregar notificações', err)
      setIsError(true)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    const load = async () => {
      setIsLoading(true)
      setIsError(false)
      try {
        const { data } = await api.get<{ notifications: ApiNotification[] }>('/notifications')
        if (active) {
          setNotifications((data.notifications || []).map(mapNotification))
        }
      } catch (err) {
        if (active) {
          console.error('Falha ao carregar notificações', err)
          setIsError(true)
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void load()

    return () => {
      active = false
    }
  }, [])

  const unreadCount = notifications.filter(n => !n.read).length
  const hasUnread = unreadCount > 0

  const markAllAsRead = async () => {
    if (isMarkingRead) return
    const unread = notifications.filter(n => !n.read)
    if (unread.length === 0) return

    const previousState = notifications
    // Atualização otimista: marcar todas como lidas no estado local
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    setIsMarkingRead(true)

    try {
      await api.delete('/notifications/read-all')
      toast.success('Notificações marcadas como lidas.')
    } catch (err) {
      console.error('Falha ao marcar notificações como lidas', err)
      // Reversão para o estado anterior em caso de erro
      setNotifications(previousState)
      toast.error('Não foi possível marcar as notificações como lidas. Tente novamente.')
    } finally {
      setIsMarkingRead(false)
    }
  }

  const getIcon = (type: Notification['type']) => {
    switch (type) {
      case 'alert': return <PackageX className="h-4 w-4 text-rose-500" />
      case 'system': return <Target className="h-4 w-4 text-emerald-500" />
      case 'task': return <CheckCircle2 className="h-4 w-4 text-blue-500" />
      case 'message': return <MessageSquare className="h-4 w-4 text-slate-500 dark:text-slate-400" />
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
          aria-label={unreadCount > 0 ? `Notificações (${unreadCount} não lidas)` : 'Notificações'}
        >
          <Bell className="h-4 w-4" />
          {hasUnread && (
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#111111]"
              aria-hidden="true"
            />
          )}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[min(340px,calc(100vw-1.5rem))] max-h-[calc(100dvh-1rem)] overflow-y-auto p-0 bg-card/95 backdrop-blur-xl border border-border shadow-2xl rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/[0.04]">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm text-slate-900 dark:text-[#ededed]">Notificações</span>
            {unreadCount > 0 && (
              <span className="text-[11px] font-mono font-medium px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
                {unreadCount}
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={isMarkingRead}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {isMarkingRead ? 'Marcando...' : 'Marcar lidas'}
            </button>
          )}
        </div>

        {/* List / States */}
        <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
          {isLoading ? (
            <div className="p-8 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground min-h-[160px]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-xs">Carregando notificações...</span>
            </div>
          ) : isError ? (
            <div className="p-6 text-center flex flex-col items-center justify-center gap-3 min-h-[160px]">
              <AlertCircle className="h-6 w-6 text-rose-500" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">Não foi possível carregar as notificações.</p>
                <p className="text-xs text-muted-foreground">Ocorreu uma falha ao consultar o servidor.</p>
              </div>
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-border hover:bg-muted/60 transition-colors text-foreground cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Tentar novamente
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground min-h-[160px]">
              <CheckCircle2 className="h-6 w-6 text-emerald-500/80" />
              <span className="text-sm text-foreground">Nenhuma notificação no momento.</span>
              <span className="text-xs text-muted-foreground">Não há notificações recentes registradas para esta empresa.</span>
            </div>
          ) : (
            <div className="flex flex-col">
              {notifications.map((notif, index) => (
                <div
                  key={notif.id}
                  className={`flex items-start gap-3 p-4 transition-colors ${
                    !notif.read ? 'bg-blue-50/30 dark:bg-blue-900/10' : ''
                  } ${index !== notifications.length - 1 ? 'border-b border-slate-100 dark:border-white/[0.04]' : ''}`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                      !notif.read
                        ? 'border-blue-200 bg-blue-50 dark:border-blue-900/30 dark:bg-blue-900/20'
                        : 'border-slate-200 bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.02]'
                    }`}
                  >
                    {getIcon(notif.type)}
                  </div>
                  <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <span
                      className={`text-sm font-medium leading-snug ${
                        !notif.read ? 'text-slate-900 dark:text-[#ededed]' : 'text-slate-600 dark:text-white/70'
                      }`}
                    >
                      {notif.title}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-white/50 leading-relaxed break-words">
                      {notif.description}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono mt-1 uppercase tracking-widest">
                      {notif.time}
                    </span>
                  </div>
                  {!notif.read && (
                    <div className="ml-auto mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" aria-label="Não lida" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {unreadCount > 0 && !isLoading && !isError && (
          <div className="p-2 border-t border-slate-100 dark:border-white/[0.04] bg-slate-50/50 dark:bg-white/[0.01] rounded-b-xl">
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={isMarkingRead}
              className="w-full rounded-md py-1.5 text-xs font-medium text-slate-700 dark:text-white/70 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
            >
              {isMarkingRead && <Loader2 className="h-3 w-3 animate-spin" />}
              Marcar lidas
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
