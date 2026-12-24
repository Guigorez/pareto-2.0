'use client'
import { BareButton } from "@/components/ui/button"

import React, { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Bell, CheckCircle2, PackageX, Target, MessageSquare, AlertCircle, RefreshCw } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Spinner } from '@/components/ui/spinner'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import api from '@/services/api'

const EASE_OUT = [0.22, 0.61, 0.36, 1] as const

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
  const shouldReduceMotion = useReducedMotion() ?? false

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
      case 'message': return <MessageSquare className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <BareButton
          type="button"
          className="relative flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] data-[state=open]:bg-black/[0.06] dark:data-[state=open]:bg-white/[0.08] data-[state=open]:text-zinc-950 dark:data-[state=open]:text-zinc-50 transition-[color,background-color,transform] duration-150 active:scale-95 cursor-pointer"
          aria-label={unreadCount > 0 ? `Notificações (${unreadCount} não lidas)` : 'Notificações'}
        >
          <motion.span
            key={hasUnread ? 'unread' : 'read'}
            initial={shouldReduceMotion ? false : { rotate: hasUnread ? -16 : 0, scale: 0.9 }}
            animate={{ rotate: 0, scale: 1 }}
            transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 15, mass: 0.6 }}
            className="inline-flex items-center justify-center"
          >
            <Bell className="h-4 w-4 stroke-[1.6]" />
          </motion.span>
          <span className="pointer-events-none absolute top-2 right-2 md:top-1.5 md:right-1.5 flex h-1.5 w-1.5 items-center justify-center">
            <AnimatePresence>
              {hasUnread && (
                <motion.span
                  key="unread-dot"
                  initial={shouldReduceMotion ? false : { scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { scale: 0, opacity: 0 }}
                  transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 22, mass: 0.6 }}
                  className="relative flex h-1.5 w-1.5 items-center justify-center"
                  aria-hidden="true"
                >
                  {!shouldReduceMotion && (
                    <span className="absolute inline-flex h-full w-full rounded-full bg-indigo-500 opacity-60 animate-sonar" />
                  )}
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-indigo-500 ring-2 ring-white dark:ring-[#09090b]" />
                </motion.span>
              )}
            </AnimatePresence>
          </span>
        </BareButton>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-[min(340px,calc(100vw-1.5rem))] max-h-[calc(100dvh-1rem)] overflow-y-auto p-0 bg-white dark:bg-[#18181b] border border-black/[0.08] dark:border-white/[0.10] shadow-xl rounded-xl data-[state=open]:duration-200 data-[state=closed]:duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm text-zinc-950 dark:text-zinc-50">Notificações</span>
            <AnimatePresence initial={false} mode="popLayout">
              {unreadCount > 0 && (
                <motion.span
                  key={unreadCount}
                  initial={shouldReduceMotion ? false : { scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 26, mass: 0.6 }}
                  className="inline-flex"
                >
                  <Badge variant="info" size="xs" className="font-mono tabular-nums">
                    {unreadCount}
                  </Badge>
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <AnimatePresence initial={false}>
            {unreadCount > 0 && (
              <motion.span
                key="mark-all-header"
                initial={shouldReduceMotion ? false : { opacity: 0, x: 6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: EASE_OUT }}
                className="inline-flex"
              >
                <BareButton
                  type="button"
                  onClick={markAllAsRead}
                  disabled={isMarkingRead}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isMarkingRead ? 'Marcando...' : 'Marcar lidas'}
                </BareButton>
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* List / States */}
        <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
          <AnimatePresence mode="wait">
            {isLoading ? (
              <motion.div
                key="loading"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: EASE_OUT }}
                className="p-8 text-center flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 min-h-[160px]"
              >
                <Spinner size="md" variant="muted" />
                <span className="text-xs">Carregando notificações...</span>
              </motion.div>
            ) : isError ? (
              <motion.div
                key="error"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: EASE_OUT }}
                className="p-6 text-center flex flex-col items-center justify-center gap-3 min-h-[160px]"
              >
                <AlertCircle className="h-6 w-6 text-rose-500" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">Não foi possível carregar as notificações.</p>
                  <p className="text-xs text-muted-foreground">Ocorreu uma falha ao consultar o servidor.</p>
                </div>
                <BareButton
                  type="button"
                  onClick={() => void fetchNotifications()}
                  className="group inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60 transition-[background-color,transform] duration-150 active:scale-95 text-foreground cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3 transition-transform duration-300 group-hover:rotate-90" />
                  Tentar novamente
                </BareButton>
              </motion.div>
            ) : notifications.length === 0 ? (
              <motion.div
                key="empty"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: EASE_OUT }}
                className="p-8 text-center flex flex-col items-center justify-center gap-2 text-muted-foreground min-h-[160px]"
              >
                <CheckCircle2 className="h-6 w-6 text-emerald-500/80" />
                <span className="text-sm font-medium text-zinc-950 dark:text-zinc-50">Nenhuma notificação no momento</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">Não há notificações recentes registradas para esta empresa.</span>
              </motion.div>
            ) : (
              <motion.div
                key="list"
                initial={shouldReduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: EASE_OUT }}
                className="flex flex-col"
              >
                {notifications.map((notif, index) => (
                  <motion.div
                    key={notif.id}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 0.24,
                      delay: shouldReduceMotion ? 0 : Math.min(index, 6) * 0.035,
                      ease: EASE_OUT,
                    }}
                    className={`flex items-start gap-3 p-4 transition-colors duration-300 ${
                      !notif.read ? 'bg-indigo-500/[0.05] dark:bg-indigo-500/[0.08]' : ''
                    } ${index !== notifications.length - 1 ? 'border-b border-zinc-200/60 dark:border-zinc-800/60' : ''}`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${
                        !notif.read
                          ? 'border-indigo-500/25 bg-indigo-500/10'
                          : 'border-zinc-200/80 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900'
                      }`}
                    >
                      {getIcon(notif.type)}
                    </div>
                    <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <span
                        className={`text-sm font-medium leading-snug transition-colors duration-300 ${
                          !notif.read ? 'text-zinc-950 dark:text-zinc-50' : 'text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {notif.title}
                      </span>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed break-words">
                        {notif.description}
                      </span>
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono mt-1 tabular-nums">
                        {notif.time}
                      </span>
                    </div>
                    <AnimatePresence initial={false}>
                      {!notif.read && (
                        <motion.div
                          key="unread"
                          initial={shouldReduceMotion ? false : { scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={shouldReduceMotion ? { opacity: 0 } : { scale: 0, opacity: 0 }}
                          transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 24, mass: 0.6 }}
                          className="ml-auto mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500"
                          aria-label="Não lida"
                        />
                      )}
                    </AnimatePresence>
                  </motion.div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <AnimatePresence initial={false}>
          {unreadCount > 0 && !isLoading && !isError && (
            <motion.div
              key="footer"
              initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: EASE_OUT }}
              className="overflow-hidden"
            >
              <div className="p-2 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 rounded-b-xl">
                <BareButton
                  type="button"
                  onClick={markAllAsRead}
                  disabled={isMarkingRead}
                  className="w-full rounded-lg py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
                >
                  {isMarkingRead && <Spinner size="xs" variant="current" />}
                  Marcar lidas
                </BareButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </PopoverContent>
    </Popover>
  )
}
