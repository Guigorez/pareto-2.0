import { useUserContext } from '@/context/UserContext'
import { type PermissionResource } from '@/config/permissions'

interface UserPermission {
  resource: PermissionResource
  can_view?: boolean
  can_edit?: boolean
  can_delete?: boolean
}

export function useRBAC() {
  const { currentUser } = useUserContext()

  const hasPermission = (resource: PermissionResource, action: 'can_view' | 'can_edit' | 'can_delete' = 'can_view') => {
    // Se não tiver usuário, bloqueia
    if (!currentUser) return false
    
    // Bypass para Administradores / Superusuários
    if (currentUser.is_superuser) return true

    // Checagem das permissões específicas cadastradas lá na página de Roles
    const permissions = (currentUser.permissions || []) as UserPermission[]
    const perm = permissions.find((p) => p.resource === resource)
    
    if (!perm) return false
    return !!perm[action]
  }

  return { hasPermission }
}
