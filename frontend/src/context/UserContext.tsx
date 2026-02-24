'use client'

import { createContext, useContext, useMemo } from 'react'
import { useSession, authClient } from '@/lib/auth-client'
import { User } from '@/components/modules/tasks/types'

type UserRole = 'admin' | 'supervisor' | 'user' | 'gerente'

export interface AppUser extends User {
  nickname: string
  role: UserRole
}

interface UserContextValue {
  currentUser: AppUser | null
  isLoading: boolean
  logout: () => Promise<void>
  updateProfile?: (id: string, data: any) => Promise<void>
}

const UserContext = createContext<UserContextValue | null>(null)

export function UserProvider({ children }: { children: React.ReactNode }) {
  const { data: session, isPending: isLoading } = useSession()

  const currentUser = useMemo(() => {
    if (!session?.user) return null

    return {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      avatar: session.user.image || `https://i.pravatar.cc/150?u=${session.user.id}`,
      nickname: (session.user as any).nickname || session.user.email.split('@')[0],
      role: (session.user as any).role as UserRole || 'user'
    } as AppUser
  }, [session])

  const logout = async () => {
    await authClient.signOut({
      fetchOptions: {
        onSuccess: () => {
          window.location.href = '/login'
        }
      }
    })
  }

  const updateProfile = async (id: string, data: any) => {
    console.warn("Update profile is not fully implemented yet in current context API.")
  }

  const value = useMemo(() => ({
    currentUser,
    isLoading,
    logout,
    updateProfile
  }), [currentUser, isLoading])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUserContext() {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUserContext must be used within UserProvider')
  return ctx
}
