'use client'

import React, { useEffect, useState } from 'react'
import { Bell, BellOff, CheckCircle2, PackageX, Target, MessageSquare, Settings2 } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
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
  const [isSnoozed, setIsSnoozed] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    let active = true

    api.get<{ notifications: ApiNotification[] }>('/notifications')
      .then(({ data }) => {
        if (active) setNotifications(data.notifications.map(mapNotification))
      })
      .catch(() => {
        if (active) setNotifications([])
      })

    return () => {
      active = false
    }
  }, [])

  const unreadCount = notifications.filter(n => !n.read).length
  // Se estiver mutado (snoozed), o bolinha azul some para não gerar ansiedade no usuário
  const hasUnread = unreadCount > 0 && !isSnoozed 

  const markAllAsRead = () => {
    setNotifications(notifications.map(n => ({ ...n, read: true })))
    void api.delete('/notifications/read-all')
  }

  const clearAll = () => {
    setNotifications([])
  }

  const getIcon = (type: Notification['type']) => {
    switch(type) {
      case 'alert': return <PackageX className="h-4 w-4 text-rose-500" />
      case 'system': return <Target className="h-4 w-4 text-emerald-500" />
      case 'task': return <CheckCircle2 className="h-4 w-4 text-blue-500" />
      case 'message': return <MessageSquare className="h-4 w-4 text-slate-500 dark:text-slate-400" />
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <button className="relative flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors cursor-pointer" aria-label="Notificações">
          {isSnoozed ? (
            <BellOff className="h-4 w-4" />
          ) : (
            <Bell className="h-4 w-4" />
          )}
          {hasUnread && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#111111]" />
          )}
        </button>
      </PopoverTrigger>
      
      <PopoverContent align="end" className="w-[min(340px,calc(100vw-1.5rem))] max-h-[calc(100dvh-1rem)] overflow-y-auto p-0 bg-card/95 backdrop-blur-xl border border-border shadow-2xl rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/[0.04]">
          <span className="font-medium text-sm text-slate-900 dark:text-[#ededed]">Notificações</span>
          <button type="button" aria-label="Configurar notificações" className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors">
            <Settings2 className="h-4 w-4" />
          </button>
        </div>

        {/* Snooze Toggle */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50/50 dark:bg-white/[0.01] border-b border-slate-100 dark:border-white/[0.04]">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-slate-700 dark:text-white/80">Modo Não Perturbe</span>
            <span className="text-[10px] text-slate-500 dark:text-white/50">Silenciar alertas (Snooze)</span>
          </div>
          <Switch aria-label="Silenciar notificações" checked={isSnoozed} onCheckedChange={setIsSnoozed} />
        </div>

        {/* List */}
        <div className="max-h-[300px] overflow-y-auto custom-scrollbar">
          {notifications.length === 0 ? (
            <div className="p-8 text-center flex flex-col items-center gap-2 text-slate-500 dark:text-white/50">
              <CheckCircle2 className="h-6 w-6 opacity-50" />
              <span className="text-sm">Tudo limpo por aqui.</span>
            </div>
          ) : (
            <div className="flex flex-col">
              {notifications.map((notif, index) => (
                <div key={notif.id} className={`flex items-start gap-3 p-4 transition-colors ${!notif.read ? 'bg-blue-50/30 dark:bg-blue-900/10' : ''} ${index !== notifications.length - 1 ? 'border-b border-slate-100 dark:border-white/[0.04]' : ''}`}>
                  <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${!notif.read ? 'border-blue-200 bg-blue-50 dark:border-blue-900/30 dark:bg-blue-900/20' : 'border-slate-200 bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.02]'}`}>
                    {getIcon(notif.type)}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className={`text-sm font-medium ${!notif.read ? 'text-slate-900 dark:text-[#ededed]' : 'text-slate-600 dark:text-white/70'}`}>{notif.title}</span>
                    <span className="text-xs text-slate-500 dark:text-white/50 leading-relaxed">{notif.description}</span>
                    <span className="text-[10px] text-slate-400 font-mono mt-1 uppercase tracking-widest">{notif.time}</span>
                  </div>
                  {!notif.read && (
                    <div className="ml-auto mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {notifications.length > 0 && (
          <div className="flex items-center gap-2 p-2 border-t border-slate-100 dark:border-white/[0.04] bg-slate-50/50 dark:bg-white/[0.01] rounded-b-xl">
            <button onClick={markAllAsRead} className="flex-1 rounded-md py-1.5 text-xs font-medium text-slate-600 dark:text-white/60 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] transition-colors">
              Marcar lidas
            </button>
            <button onClick={clearAll} className="flex-1 rounded-md py-1.5 text-xs font-medium text-slate-600 dark:text-white/60 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] transition-colors">
              Limpar
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
