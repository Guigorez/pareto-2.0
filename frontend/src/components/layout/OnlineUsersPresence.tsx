'use client'
import { BareButton } from "@/components/ui/button"

import React from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { usePresence, OnlineUser } from '@/context/PresenceContext'
import { useUserContext } from '@/context/UserContext'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { Users, RotateCw } from 'lucide-react'

const MAX_STACK_AVATARS = 3
const EASE_OUT = [0.22, 0.61, 0.36, 1] as const

function getInitials(name?: string): string {
  if (!name) return 'U'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function OnlineUsersPresence() {
  const { onlineUsers, onlineCount, isLoading, refresh } = usePresence()
  const { currentUser, activeCompany } = useUserContext()
  const shouldReduceMotion = useReducedMotion() ?? false

  // If no one is reported yet but current user is logged in, show current user as fallback
  const displayUsers: OnlineUser[] =
    onlineUsers.length > 0
      ? onlineUsers
      : currentUser
      ? [
          {
            id: currentUser.id || 'me',
            name: currentUser.name || 'Você',
            nickname: currentUser.nickname,
            email: currentUser.email || '',
            avatar_base64: currentUser.avatar,
            status: 'online',
            last_seen: new Date().toISOString(),
          },
        ]
      : []

  const visibleAvatars = displayUsers.slice(0, MAX_STACK_AVATARS)
  const extraCount = Math.max(0, displayUsers.length - MAX_STACK_AVATARS)
  const totalCount = Math.max(onlineCount, displayUsers.length)

  if (displayUsers.length === 0) {
    return null
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <BareButton
          type="button"
          className="group relative flex items-center gap-1.5 px-1.5 py-1 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={`${totalCount} ${totalCount === 1 ? 'membro online' : 'membros online'}`}
          aria-label="Ver membros online"
        >
          {/* Minimalist Facepile stack */}
          <div className="flex items-center -space-x-1.5">
            {visibleAvatars.map((user, idx) => {
              const isOnline = user.status === 'online'
              const spread =
                visibleAvatars.length > 1
                  ? (idx - (visibleAvatars.length - 1) / 2) * 4
                  : 0
              return (
                <div
                  key={user.id || idx}
                  className="relative shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] group-hover:translate-x-[var(--presence-spread)] group-hover:scale-[1.06] group-focus-visible:translate-x-[var(--presence-spread)] group-focus-visible:scale-[1.06]"
                  style={
                    {
                      zIndex: 10 - idx,
                      '--presence-spread': `${spread}px`,
                    } as React.CSSProperties
                  }
                >
                  <Avatar className="size-6 ring-2 ring-white dark:ring-[#09090b] border border-black/[0.06] dark:border-white/[0.10]">
                    <AvatarImage
                      src={user.avatar_base64 || undefined}
                      alt={user.name}
                      className="object-cover"
                    />
                    <AvatarFallback className="text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-foreground">
                      {getInitials(user.nickname || user.name)}
                    </AvatarFallback>
                  </Avatar>
                  {/* Subtle presence dot with organic pulse */}
                  <span className="pointer-events-none absolute bottom-0 right-0 flex size-1.5 items-center justify-center">
                    {isOnline && !shouldReduceMotion && (
                      <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 animate-sonar" aria-hidden="true" />
                    )}
                    <span
                      className={cn(
                        'relative size-1.5 rounded-full ring-1 ring-white dark:ring-[#09090b]',
                        isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                      )}
                    />
                  </span>
                </div>
              )
            })}

            {/* Extra users counter */}
            {extraCount > 0 && (
              <div
                className="relative z-0 flex size-6 shrink-0 items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 border border-black/[0.08] dark:border-white/[0.10] ring-2 ring-white dark:ring-[#09090b] text-[10px] font-mono tabular-nums font-medium text-zinc-600 dark:text-zinc-300 transition-transform duration-300 ease-[cubic-bezier(0.22,0.61,0.36,1)] group-hover:translate-x-1 group-focus-visible:translate-x-1"
              >
                +{extraCount}
              </div>
            )}
          </div>
        </BareButton>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[min(20rem,calc(100vw-1.5rem))] p-0 shadow-xl border border-black/[0.08] dark:border-white/[0.10] overflow-hidden rounded-xl bg-white dark:bg-[#18181b] data-[state=open]:duration-200 data-[state=closed]:duration-150"
      >
        {/* Header */}
        <div className="p-3 bg-zinc-50/70 dark:bg-zinc-900/40 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
              <h4 className="text-[13px] font-semibold text-zinc-950 dark:text-zinc-50">
                Membros Online
              </h4>
            </div>
            <Badge
              variant="success"
              size="sm"
              className="gap-1.5 font-medium text-[11px]"
            >
              <span className="relative flex size-1.5 items-center justify-center">
                {!shouldReduceMotion && (
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 animate-sonar" aria-hidden="true" />
                )}
                <span className="relative size-1.5 rounded-full bg-emerald-500" />
              </span>
              {totalCount} {totalCount === 1 ? 'ativo' : 'ativos'}
            </Badge>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
            {activeCompany ? (activeCompany.trading_name || activeCompany.name) : 'Organização ativa'}
          </p>
        </div>

        {/* User List */}
        <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
          <AnimatePresence initial={false}>
            {displayUsers.map((user, index) => {
              const isMe =
                currentUser?.id === user.id ||
                currentUser?.email === user.email ||
                (user.id === 'me' && !!currentUser)
              const isOnline = user.status === 'online'

              return (
                <motion.div
                  key={user.id}
                  layout={!shouldReduceMotion}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.22,
                    delay: shouldReduceMotion ? 0 : Math.min(index, 8) * 0.03,
                    ease: EASE_OUT,
                  }}
                  className={cn(
                    'flex items-center gap-2.5 p-2 rounded-lg transition-[background-color,transform] duration-200 hover:translate-x-0.5',
                    isMe ? 'bg-primary/5 hover:bg-primary/10' : 'hover:bg-muted/50'
                  )}
                >
                  {/* Avatar with presence dot */}
                  <div className="relative shrink-0">
                    <Avatar className="h-8 w-8 border border-border/40">
                      <AvatarImage
                        src={user.avatar_base64 || undefined}
                        alt={user.name}
                        className="object-cover"
                      />
                      <AvatarFallback className="text-[11px] font-medium bg-muted text-foreground">
                        {getInitials(user.nickname || user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex size-2 items-center justify-center">
                      {isOnline && !shouldReduceMotion && (
                        <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 animate-sonar" aria-hidden="true" />
                      )}
                      <span
                        className={cn(
                          'relative size-2 rounded-full ring-1 ring-white dark:ring-[#131316]',
                          isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                        )}
                      />
                    </span>
                  </div>

                  {/* Name & Email */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13px] font-medium text-foreground truncate">
                        {user.nickname || user.name}
                      </span>
                      {isMe && (
                        <Badge variant="secondary" size="xs" className="px-1 py-0 h-4">
                          Você
                        </Badge>
                      )}
                      {user.company_slug && (
                        <Badge variant="secondary" size="xs" className="capitalize">
                          {user.company_slug}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {user.email || 'Membro da equipe'}
                    </p>
                  </div>

                  {/* Status indicator badge */}
                  <div className="shrink-0 text-right">
                    <span
                      className={cn(
                        'text-[11px] font-medium flex items-center gap-1 transition-colors duration-300',
                        isOnline
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      <span className="relative flex size-1.5 items-center justify-center">
                        {isOnline && !shouldReduceMotion && (
                          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 animate-sonar" aria-hidden="true" />
                        )}
                        <span
                          className={cn(
                            'relative size-1.5 rounded-full transition-colors duration-300',
                            isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                          )}
                        />
                      </span>
                      {isOnline ? 'Online' : 'Ausente'}
                    </span>
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="px-3 py-2 bg-muted/20 border-t border-border/40 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            {displayUsers.length === 1
              ? 'Apenas você ativo agora'
              : 'Presença em tempo real'}
          </span>
          <BareButton
            type="button"
            onClick={() => refresh()}
            disabled={isLoading}
            className="group flex items-center gap-1 text-muted-foreground hover:text-foreground transition-[color,transform] duration-150 active:scale-95 cursor-pointer disabled:opacity-50"
            title="Atualizar lista"
          >
            <RotateCw className={cn('h-3 w-3 transition-transform duration-300 group-hover:rotate-90', isLoading && 'animate-spin')} />
            <span>Atualizar</span>
          </BareButton>
        </div>
      </PopoverContent>
    </Popover>
  )
}
