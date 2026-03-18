'use client'

import { createContext, useContext, useMemo } from 'react'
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
  // Simulando loading inicial rápido
  const isLoading = false;

  const currentUser = useMemo(() => {
    return {
      id: "dev_user_fixed_id",
      name: "Desenvolvedor",
      email: "dev@animoshop.com.br",
      avatar: `https://ui-avatars.com/api/?name=Desenvolvedor&background=random`,
      nickname: "Dev",
      role: 'admin'
    } as AppUser
  }, [])

  const logout = async () => {
    // Apenas redireciona já que auth foi removido
    window.location.href = '/login'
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
