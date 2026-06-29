'use client'

import React, { useState } from 'react'
import { Bell, BellOff, CheckCircle2, PackageX, Target, MessageSquare, Settings2 } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'

type Notification = {
  id: string
  title: string
  description: string
  time: string
  type: 'alert' | 'system' | 'task' | 'message'
  read: boolean
}

const fakeNotifications: Notification[] = [
  { id: '1', title: 'Ruptura de Estoque', description: 'Monitor UltraWide 34" atingiu zero unidades.', time: 'Há 5 min', type: 'alert', read: false },
  { id: '2', title: 'Meta Atingida', description: 'A meta de faturamento semanal foi alcançada.', time: 'Há 1 hora', type: 'system', read: false },
  { id: '3', title: 'Nova Tarefa Atribuída', description: 'Você foi marcado em "Revisão de Q3".', time: 'Há 3 horas', type: 'task', read: true },
  { id: '4', title: 'Time de Vendas', description: 'Ana deixou um comentário na sua análise.', time: 'Há 5 horas', type: 'message', read: true },
]

export function NotificationMenu() {
  const [notifications, setNotifications] = useState<Notification[]>(fakeNotifications)
  const [isSnoozed, setIsSnoozed] = useState(false)
  const [isOpen, setIsOpen] = useState(false)

  const unreadCount = notifications.filter(n => !n.read).length
  // Se estiver mutado (snoozed), o bolinha azul some para não gerar ansiedade no usuário
  const hasUnread = unreadCount > 0 && !isSnoozed 

  const markAllAsRead = () => {
    setNotifications(notifications.map(n => ({ ...n, read: true })))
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
        <button className="relative flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#000000] text-slate-500 dark:text-white/50 transition-all hover:bg-slate-50 dark:hover:bg-white/[0.02] hover:text-slate-900 dark:hover:text-[#ededed]">
          {isSnoozed ? (
            <BellOff className="h-[11px] w-[11px]" />
          ) : (
            <Bell className="h-[11px] w-[11px]" />
          )}
          {hasUnread && (
            <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-blue-500 ring-2 ring-white dark:ring-[#000000]" />
          )}
        </button>
      </PopoverTrigger>
      
      <PopoverContent align="end" className="w-[340px] p-0 bg-white/70 dark:bg-[#0a0a0a]/70 backdrop-blur-xl border border-slate-200 dark:border-white/[0.08] shadow-2xl rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/[0.04]">
          <span className="font-medium text-sm text-slate-900 dark:text-[#ededed]">Notificações</span>
          <button className="text-slate-400 hover:text-slate-600 dark:hover:text-white/80 transition-colors">
            <Settings2 className="h-4 w-4" />
          </button>
        </div>

        {/* Snooze Toggle */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-50/50 dark:bg-white/[0.01] border-b border-slate-100 dark:border-white/[0.04]">
          <div className="flex flex-col">
            <span className="text-xs font-medium text-slate-700 dark:text-white/80">Modo Não Perturbe</span>
            <span className="text-[10px] text-slate-500 dark:text-white/50">Silenciar alertas (Snooze)</span>
          </div>
          <Switch checked={isSnoozed} onCheckedChange={setIsSnoozed} className="scale-75 origin-right" />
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
