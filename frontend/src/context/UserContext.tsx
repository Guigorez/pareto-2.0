'use client'

import { createContext, useCallback, useContext, useMemo, useEffect, useRef, useState } from 'react'
import { useUser, useClerk, useAuth } from '@clerk/nextjs'
import { toast } from 'sonner'
import Cookies from 'js-cookie'
import api, { setApiAuthProviders } from '@/services/api'

type UserRole = 'admin' | 'supervisor' | 'user' | 'gerente'

interface UserIdentity {
  id: string
  name: string
  email?: string
  avatar: string
  teams?: string[]
}

interface UserPermission {
  resource: string
  can_view?: boolean
  can_edit?: boolean
  can_delete?: boolean
}

interface Company {
  id?: string | number
  slug: string
  name?: string
  trading_name?: string
  is_default?: boolean
  [key: string]: unknown
}

const COMPANY_SLUG_COOKIE = 'pareto_company_slug'
const COMPANY_SELECTION_COOKIE = 'pareto_company_user_selected'
const DEFAULT_COMPANY_SLUG = 'novoon'

interface DbUser {
  id?: string
  name?: string
  is_superuser?: boolean
  permissions?: UserPermission[]
  avatar_base64?: string | null
  image?: string | null
  nickname?: string | null
}

interface ProfileUpdate {
  name?: string
  nickname?: string
  email?: string
  language?: string
  currency?: string
  timezone?: string
  favoritePages?: string[]
  avatar?: string
}

export interface AppUser extends UserIdentity {
  nickname: string
  role: UserRole
  language?: string
  currency?: string
  timezone?: string
  favoritePages?: string[]
  is_superuser?: boolean
  permissions?: UserPermission[]
  db_id?: string
}

interface UserContextValue {
  currentUser: AppUser | null
  isLoading: boolean
  logout: () => Promise<void>
  updateProfile: (id: string, data: ProfileUpdate) => Promise<void>
  companies: Company[]
  activeCompany: Company | null
  activeCompanySlug: string
  handleCompanySwitch: (slug: string) => void
}

const UserContext = createContext<UserContextValue | null>(null)

export function UserProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoaded: isClerkLoaded } = useUser();
  const clerk = useClerk();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const { signOut } = clerk;
  
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [resolvedUserId, setResolvedUserId] = useState<string | null>(null);

  // A Clerk session alone does not mean the workspace/profile is ready.
  const isLoading = !isClerkLoaded || Boolean(user && resolvedUserId !== user.id);

  useEffect(() => {
    if (isClerkLoaded) {
      setApiAuthProviders(
        () => getTokenRef.current(),
        () => user?.primaryEmailAddress?.emailAddress
      );
    }
  }, [isClerkLoaded, user]);

  // Domain restriction check
  useEffect(() => {
    if (isClerkLoaded && user) {
      const email = user.primaryEmailAddress?.emailAddress || "";
      if (email && !email.endsWith('@animoshop.com.br')) {
        toast.error("Acesso Negado", { 
          description: "O sistema Módulo ERP é restrito a e-mails corporativos (@animoshop.com.br)."
        });
        signOut().then(() => {
          if (window.location.pathname !== '/login') {
            window.location.href = '/login';
          }
        });
      }
    }
  }, [user, isClerkLoaded, signOut]);

  const currentUser = useMemo(() => {
    if (!user) return null;
    
    // Se não for do domínio correto, não retorna o usuário (evita renderizar)
    const email = user.primaryEmailAddress?.emailAddress || "";
    if (email && !email.endsWith('@animoshop.com.br')) return null;

    const resolvedAvatar = dbUser?.avatar_base64 || dbUser?.image || user.imageUrl || `https://ui-avatars.com/api/?name=${user.firstName}&background=random`;
    const resolvedNickname = (user.unsafeMetadata?.nickname as string) || dbUser?.nickname || user.firstName || "Usuário";
    const resolvedName = (user.unsafeMetadata?.name as string) || dbUser?.name || user.fullName || user.firstName || "Usuário";

    return {
      id: user.id,
      name: resolvedName,
      email: email,
      avatar: resolvedAvatar,
      nickname: resolvedNickname,
      language: (user.unsafeMetadata?.language as string) || 'pt-BR',
      currency: (user.unsafeMetadata?.currency as string) || 'BRL',
      timezone: (user.unsafeMetadata?.timezone as string) || 'America/Sao_Paulo',
      favoritePages: (user.unsafeMetadata?.favoritePages as string[]) || [],
      role: 'admin', // Temporário até integrar role do banco/metadata
      is_superuser: dbUser?.is_superuser || false,
      permissions: dbUser?.permissions || [],
      db_id: dbUser?.id
    } as AppUser
  }, [user, dbUser])

  const logout = useCallback(async () => {
    await signOut();
    window.location.href = '/login'
  }, [signOut])

  const updateProfile = useCallback(async (id: string, data: ProfileUpdate) => {
    if (!user) return;
    let clerkAttempted = false;
    let clerkSuccess = true;
    let internalAttempted = false;
    let internalSuccess = true;

    if ((data.name && data.name !== currentUser?.name) || 
        (data.nickname && data.nickname !== currentUser?.nickname) ||
        (data.language && data.language !== currentUser?.language) ||
        (data.currency && data.currency !== currentUser?.currency) ||
        (data.timezone && data.timezone !== currentUser?.timezone) ||
        (data.favoritePages !== undefined)) {
      clerkAttempted = true;
      try {
        const newMetadata = {
          ...user.unsafeMetadata,
        } as Record<string, unknown>;
        if (data.name) newMetadata.name = data.name;
        if (data.nickname) newMetadata.nickname = data.nickname;
        if (data.language) newMetadata.language = data.language;
        if (data.currency) newMetadata.currency = data.currency;
        if (data.timezone) newMetadata.timezone = data.timezone;
        if (data.favoritePages !== undefined) newMetadata.favoritePages = data.favoritePages;
        
        await user.update({
          unsafeMetadata: newMetadata
        });
      } catch (err) {
        console.error('Erro ao atualizar metadata do usuário:', err);
        clerkSuccess = false;
      }
    }
    
    if (data.avatar && data.avatar.startsWith('data:image')) {
      clerkAttempted = true;
      try {
        const res = await fetch(data.avatar);
        const blob = await res.blob();
        const file = new File([blob], "avatar.png", { type: blob.type });
        await user.setProfileImage({ file });
      } catch (err) {
        console.error('Erro ao atualizar imagem no Clerk:', err);
        clerkSuccess = false;
      }
    }

    // Sincroniza o perfil com a nossa base interna para exibir corretamente na tabela de Membros e chat
    if (data.name !== undefined || data.nickname !== undefined || data.avatar !== undefined) {
      internalAttempted = true;
      try {
        const targetId = currentUser?.db_id || id;
        const token = await getToken();
        await api.put(`/members/${targetId}`, {
          avatar_base64: data.avatar || undefined,
          full_name: data.name,
          nickname: data.nickname
        }, {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-User-Email": currentUser?.email
          }
        });
        setDbUser((prev) => prev ? {
          ...prev,
          ...(data.avatar !== undefined ? { avatar_base64: data.avatar, image: data.avatar } : {}),
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.nickname !== undefined ? { nickname: data.nickname } : {}),
        } : null);
      } catch (err) {
        console.error('Falha ao sincronizar perfil interno:', err);
        internalSuccess = false;
      }
    }

    if (clerkAttempted && !clerkSuccess && internalAttempted && !internalSuccess) {
      toast.error("Erro ao atualizar o perfil no servidor e no provedor de autenticação.");
      throw new Error("Falha ao salvar no provedor de autenticação e no banco interno.");
    } else if (internalAttempted && !internalSuccess) {
      toast.warning("Perfil salvo na autenticação, mas falhou ao sincronizar no banco interno.");
      throw new Error("Falha ao sincronizar com o banco interno.");
    } else if (clerkAttempted && !clerkSuccess) {
      toast.warning("Perfil salvo no banco interno, mas falhou ao atualizar na autenticação.");
      throw new Error("Falha ao sincronizar com a autenticação.");
    }
  }, [currentUser, getToken, user])

  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompanySlug, setActiveCompanySlug] = useState<string>("");
  const clerkUserId = user?.id;
  const userEmail = user?.primaryEmailAddress?.emailAddress;

  useEffect(() => {
    if (!clerkUserId) {
      setCompanies([]);
      setDbUser(null);
      setActiveCompanySlug("");
      setResolvedUserId(null);
      return;
    }

    let cancelled = false;

    const fetchCompanies = async () => {
      try {
        const token = await getTokenRef.current();
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (userEmail) headers['X-User-Email'] = userEmail;
        const response = await api.get("/auth/me/companies", { headers });
        const fetchedCompanies = response.data;
        if (cancelled) return;
        setCompanies(fetchedCompanies);

        const savedSlug = Cookies.get(COMPANY_SLUG_COOKIE)
        const hasExplicitSelection = Cookies.get(COMPANY_SELECTION_COOKIE) === 'true'
        let currentSlug = hasExplicitSelection && fetchedCompanies.some(
          (company: Company) => company.slug === savedSlug
        ) ? savedSlug : undefined

        if (!currentSlug && fetchedCompanies.length > 0) {
          const defaultCompany =
            fetchedCompanies.find((company: Company) => company.slug === DEFAULT_COMPANY_SLUG) ||
            fetchedCompanies.find((company: Company) => company.is_default) ||
            fetchedCompanies[0];
          currentSlug = defaultCompany.slug;
          if (currentSlug) {
            Cookies.set(COMPANY_SLUG_COOKIE, currentSlug);
          }
        }

        if (currentSlug) {
          setActiveCompanySlug(currentSlug);
        }
        
        // Fetch User Permissions from DB
        try {
          const token = await getTokenRef.current();
          const userRes = await api.get("/members/me", {
            headers: {
              Authorization: `Bearer ${token}`,
              "X-User-Email": userEmail
            }
          });
          if (!cancelled) setDbUser(userRes.data);
        } catch (err) {
          if (!cancelled) console.error("Failed to fetch user permissions", err);
        }
      } catch (error) {
        if (!cancelled) console.error("Failed to fetch companies", error);
      } finally {
        // Failed requests also settle initialization so existing error states
        // remain reachable instead of leaving the entrance blocked forever.
        if (!cancelled) setResolvedUserId(clerkUserId);
      }
    };

    void fetchCompanies();
    return () => {
      cancelled = true;
    };
  }, [clerkUserId, userEmail]);

  const handleCompanySwitch = useCallback((slug: string) => {
    Cookies.set(COMPANY_SLUG_COOKIE, slug);
    Cookies.set(COMPANY_SELECTION_COOKIE, 'true');
    setActiveCompanySlug(slug);
    window.location.reload();
  }, []);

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
  }), [currentUser, isLoading, logout, updateProfile, companies, activeCompany, activeCompanySlug, handleCompanySwitch])

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useUserContext() {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useUserContext must be used within UserProvider')
  return ctx
}
