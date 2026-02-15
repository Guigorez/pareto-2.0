'use client'

import { createContext, useContext, useMemo, useState, useEffect } from 'react'
import { User } from '@/components/modules/tasks/types'

type UserRole = 'admin' | 'supervisor' | 'user' | 'gerente'

export interface AppUser extends User {
  nickname: string
  role: UserRole
  role_id?: number
}

const USERS_INITIAL: AppUser[] = [
  {
    id: 'u1',
    name: 'Guilherme Andrade',
    nickname: 'guilherme',
    email: 'guilherme.andrade@animoshop.com',
    avatar: 'https://i.pravatar.cc/150?img=11',
    role: 'admin',
    role_id: 1 // Role "teste"
  },
  {
    id: 'u2',
    name: 'Carla Mendes',
    nickname: 'carla',
    email: 'carla.mendes@animoshop.com',
    avatar: 'https://i.pravatar.cc/150?img=32',
    role: 'user',
    role_id: 1
  },
  {
    id: 'u3',
    name: 'Rafael Souza',
    nickname: 'rafael',
    email: 'rafael.souza@animoshop.com',
    avatar: 'https://i.pravatar.cc/150?img=12',
    role: 'user',
    role_id: 1
  },
  {
    id: 'u4',
    name: 'Bianca Lima',
    nickname: 'bianca',
    email: 'bianca.lima@animoshop.com',
    avatar: 'https://i.pravatar.cc/150?img=47',
    role: 'user'
  },
  {
    id: 'u5',
    name: 'Pedro Alves',
    nickname: 'pedro',
    email: 'pedro.alves@animoshop.com',
    avatar: 'https://i.pravatar.cc/150?img=14',
    role: 'user'
  }
]

interface UserContextValue {
  users: AppUser[]
  currentUser: AppUser
  setCurrentUserId: (id: string) => void
  updateProfile: (id: string, data: Partial<AppUser>) => void
  updateUserRole: (id: string, role: UserRole) => void
}

const UserContext = createContext<UserContextValue | null>(null)

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<AppUser[]>(USERS_INITIAL)
  const [currentUserId, setCurrentUserId] = useState<string>(USERS_INITIAL[0].id)
  const [isLoaded, setIsLoaded] = useState(false)

  // Load from localStorage on mount
  useEffect(() => {
    const savedUsers = localStorage.getItem('pareto_users')
    const savedCurrentId = localStorage.getItem('pareto_current_user_id')

    if (savedUsers) {
      try {
        setUsers(JSON.parse(savedUsers))
      } catch (e) {
        console.error("Failed to parse saved users", e)
      }
    }

    if (savedCurrentId) {
      setCurrentUserId(savedCurrentId)
    }

    setIsLoaded(true)
  }, [])

  // Save to localStorage whenever users or current ID changes
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('pareto_users', JSON.stringify(users))
      localStorage.setItem('pareto_current_user_id', currentUserId)
    }
  }, [users, currentUserId, isLoaded])

  const currentUser = useMemo(() => {
    return users.find((u) => u.id === currentUserId) || users[0]
  }, [users, currentUserId])

  const updateProfile = (id: string, data: Partial<AppUser>) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...data } : u)))
  }

  const updateUserRole = (id: string, role: UserRole) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)))
  }

  const value = useMemo(() => ({
    users,
    currentUser,
    setCurrentUserId,
    updateProfile,
    updateUserRole
  }), [users, currentUser, currentUserId])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUserContext() {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUserContext must be used within UserProvider')
  return ctx
}
