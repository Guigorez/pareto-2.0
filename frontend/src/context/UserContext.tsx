'use client'

import { createContext, useContext, useMemo, useState } from 'react'
import { User } from '@/components/modules/tasks/types'

type TeamId = 'financeiro' | 'vendas' | 'marketing' | 'importacao'
type UserRole = 'admin' | 'supervisor' | 'user'

export interface AppUser extends User {
  teams: TeamId[]
  role: UserRole
}

const USERS: AppUser[] = [
  {
    id: 'u1',
    name: 'Carla Mendes',
    avatar: 'https://i.pravatar.cc/150?img=32',
    teams: ['financeiro'],
    role: 'user'
  },
  {
    id: 'u2',
    name: 'Rafael Souza',
    avatar: 'https://i.pravatar.cc/150?img=12',
    teams: ['vendas'],
    role: 'supervisor'
  },
  {
    id: 'u3',
    name: 'Bianca Lima',
    avatar: 'https://i.pravatar.cc/150?img=47',
    teams: ['marketing', 'vendas'],
    role: 'user'
  },
  {
    id: 'u4',
    name: 'Pedro Alves',
    avatar: 'https://i.pravatar.cc/150?img=14',
    teams: ['importacao', 'financeiro'],
    role: 'admin'
  },
  {
    id: 'u5',
    name: 'Marina Costa',
    avatar: 'https://i.pravatar.cc/150?img=48',
    teams: ['marketing'],
    role: 'user'
  }
]

interface UserContextValue {
  users: AppUser[]
  currentUser: AppUser
  setCurrentUserId: (id: string) => void
  updateUserTeams: (id: string, teams: TeamId[]) => void
  updateUserRole: (id: string, role: UserRole) => void
}

const UserContext = createContext<UserContextValue | null>(null)

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<AppUser[]>(USERS)
  const [currentUserId, setCurrentUserId] = useState<string>(USERS[0].id)

  const currentUser = useMemo(() => {
    return users.find((u) => u.id === currentUserId) || users[0]
  }, [users, currentUserId])

  const updateUserTeams = (id: string, teams: TeamId[]) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, teams } : u)))
  }

  const updateUserRole = (id: string, role: UserRole) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)))
  }

  const value = useMemo(() => ({
    users,
    currentUser,
    setCurrentUserId,
    updateUserTeams,
    updateUserRole
  }), [users, currentUser, currentUserId])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUserContext() {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUserContext must be used within UserProvider')
  return ctx
}
