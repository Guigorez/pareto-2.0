'use client'

import { createContext, useContext, useMemo, useEffect, useState } from 'react'
import { User } from '@/components/modules/tasks/types'
import { useUser, useClerk } from '@clerk/nextjs'
import { toast } from 'sonner'
import Cookies from 'js-cookie'
import api from '@/services/api'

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
  companies: any[]
  activeCompany: any | null
  activeCompanySlug: string
  handleCompanySwitch: (slug: string) => void
}

const UserContext = createContext<UserContextValue | null>(null)

export function UserProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoaded: isClerkLoaded } = useUser();
  const { signOut } = useClerk();

  const isLoading = !isClerkLoaded;

  // Domain restriction check
  useEffect(() => {
    if (isClerkLoaded && user) {
      const email = user.primaryEmailAddress?.emailAddress || "";
      if (email && !email.endsWith('@animoshop.com.br')) {
        toast.error("Acesso Negado", { 
          description: "O sistema Módulo ERP é restrito a e-mails corporativos (@animoshop.com.br)."
        });
        signOut().then(() => {
          window.location.href = '/login';
        });
      }
    }
  }, [user, isClerkLoaded, signOut]);

  const currentUser = useMemo(() => {
    if (!user) return null;
    
    // Se não for do domínio correto, não retorna o usuário (evita renderizar)
    const email = user.primaryEmailAddress?.emailAddress || "";
    if (email && !email.endsWith('@animoshop.com.br')) return null;

    return {
      id: user.id,
      name: user.fullName || user.firstName || "Usuário",
      email: email,
      avatar: user.imageUrl || `https://ui-avatars.com/api/?name=${user.firstName}&background=random`,
      nickname: user.firstName || "Usuário",
      role: 'admin' // Temporário até integrar role do banco/metadata
    } as AppUser
  }, [user])

  const logout = async () => {
    await signOut();
    window.location.href = '/login'
  }

  const updateProfile = async (id: string, data: any) => {
    console.warn("Update profile is not fully implemented yet in current context API.")
  }

  const [companies, setCompanies] = useState<any[]>([]);
  const [activeCompanySlug, setActiveCompanySlug] = useState<string>("");

  useEffect(() => {
    if (!currentUser) return;

    const fetchCompanies = async () => {
      try {
        const response = await api.get("/auth/me/companies");
        const fetchedCompanies = response.data;
        setCompanies(fetchedCompanies);

        let currentSlug = Cookies.get("pareto_company_slug");
        if (!currentSlug && fetchedCompanies.length > 0) {
          const defaultCompany =
            fetchedCompanies.find((company: any) => company.is_default) || fetchedCompanies[0];
          currentSlug = defaultCompany.slug;
          if (currentSlug) {
            Cookies.set("pareto_company_slug", currentSlug);
            window.location.reload();
          }
        }

        if (currentSlug) {
          setActiveCompanySlug(currentSlug);
        }
      } catch (error) {
        console.error("Failed to fetch companies", error);
      }
    };

    fetchCompanies();
  }, [currentUser]);

  const handleCompanySwitch = (slug: string) => {
    Cookies.set("pareto_company_slug", slug);
    setActiveCompanySlug(slug);
    window.location.reload();
  };

  const activeCompany = useMemo(() => {
    return companies.find((company) => company.slug === activeCompanySlug) || null;
  }, [companies, activeCompanySlug]);

  const value = useMemo(() => ({
    currentUser,
    isLoading,
    logout,
    updateProfile,
    companies,
    activeCompany,
    activeCompanySlug,
    handleCompanySwitch
  }), [currentUser, isLoading, companies, activeCompany, activeCompanySlug])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUserContext() {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUserContext must be used within UserProvider')
  return ctx
}
