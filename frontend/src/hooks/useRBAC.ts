import { useMemo, useCallback } from 'react'
import { useUserContext } from '@/context/UserContext'
import { useMyEffectiveAccess } from '@/hooks/use-organization'
import { PERMISSIONS, type PermissionResource } from '@/config/permissions'

const PERMISSION_ALIASES: Partial<Record<string, PermissionResource>> = {
  'Geral / Trabalho': PERMISSIONS.PAGE_TASKS,
  'Marketing / Dashboard': PERMISSIONS.PAGE_MARKETING_DASHBOARD,
  'Sistema / Auditoria': PERMISSIONS.PAGE_SYSTEM_AUDIT,
}

interface UserPermission {
  resource: PermissionResource
  can_view?: boolean
  can_edit?: boolean
  can_delete?: boolean
}

function checkCapabilityPermission(
  resource: PermissionResource,
  action: 'can_view' | 'can_edit' | 'can_delete',
  capabilities: Set<string>
): boolean {
  switch (resource) {
    case PERMISSIONS.PAGE_HOME:
      return true

    case PERMISSIONS.PAGE_TASKS:
      if (action === 'can_delete') {
        return capabilities.has('tasks.cancel')
      }
      if (action === 'can_edit') {
        return (
          capabilities.has('tasks.create') ||
          capabilities.has('tasks.edit') ||
          capabilities.has('tasks.assign') ||
          capabilities.has('tasks.boards_manage') ||
          capabilities.has('tasks.columns_manage')
        )
      }
      return Array.from(capabilities).some((c) => c.startsWith('tasks.'))

    case PERMISSIONS.PAGE_SALES_DASHBOARD:
      return (
        capabilities.has('sales.view') ||
        capabilities.has('sales.manage') ||
        capabilities.has('sales.sync')
      )

    case PERMISSIONS.PAGE_SALES_GOALS:
      return (
        capabilities.has('sales.view') ||
        capabilities.has('sales.goals_manage') ||
        capabilities.has('sales.goals_activity') ||
        capabilities.has('sales.manage')
      )

    case PERMISSIONS.PAGE_SALES_QUICK_GOAL:
      return (
        capabilities.has('sales.margin_view') ||
        capabilities.has('sales.goals_manage') ||
        capabilities.has('sales.manage')
      )

    case PERMISSIONS.PAGE_SALES_SOP:
      return (
        capabilities.has('sales.view') ||
        capabilities.has('sales.sop_manage') ||
        capabilities.has('sales.sop_export') ||
        capabilities.has('procurement.sync_sop')
      )

    case PERMISSIONS.PAGE_SALES_INVENTORY:
      return Array.from(capabilities).some(
        (c) => c.startsWith('inventory.') || c.startsWith('operations.') || c.startsWith('rma.')
      )

    case PERMISSIONS.PAGE_MARKETING_DASHBOARD:
    case PERMISSIONS.PAGE_MARKETING_ADS:
      return Array.from(capabilities).some((c) => c.startsWith('marketing.'))

    case PERMISSIONS.PAGE_PURCHASES_IMPORT:
      return Array.from(capabilities).some((c) => c.startsWith('procurement.'))

    case PERMISSIONS.PAGE_PURCHASES_QUICK:
      return (
        capabilities.has('procurement.simulate') ||
        capabilities.has('procurement.view') ||
        capabilities.has('procurement.taxes_manage')
      )

    case PERMISSIONS.PAGE_FINANCE_DASHBOARD:
      return Array.from(capabilities).some((c) => c.startsWith('finance.'))

    case PERMISSIONS.PAGE_FINANCE_POSTINGS:
      return (
        capabilities.has('finance.manage') ||
        capabilities.has('finance.view') ||
        capabilities.has('finance.approve') ||
        capabilities.has('finance.recurring_manage') ||
        capabilities.has('finance.boleto_parse')
      )

    case PERMISSIONS.PAGE_FINANCE_MARKETPLACE:
      return (
        capabilities.has('finance.view') ||
        capabilities.has('finance.marketplace_manage') ||
        capabilities.has('finance.marketplace_confirm') ||
        capabilities.has('finance.manage')
      )

    case PERMISSIONS.PAGE_FINANCE_LISALOG:
      return (
        capabilities.has('finance.view') ||
        capabilities.has('operations.view') ||
        capabilities.has('finance.lisalog_manage') ||
        capabilities.has('finance.lisalog_export') ||
        capabilities.has('operations.manage_labels') ||
        capabilities.has('procurement.labels_export')
      )

    case PERMISSIONS.PAGE_FINANCE_DRE:
      return (
        capabilities.has('finance.dre_manage') ||
        capabilities.has('finance.dre_review') ||
        capabilities.has('finance.view') ||
        capabilities.has('finance.manage') ||
        capabilities.has('finance.approve') ||
        Array.from(capabilities).some((c) => c.startsWith('finance.'))
      )

    case PERMISSIONS.PAGE_SYSTEM_SETTINGS:
      return (
        Array.from(capabilities).some((c) => c.startsWith('access.')) ||
        capabilities.has('config.manage')
      )

    case PERMISSIONS.PAGE_SYSTEM_AUDIT:
      return capabilities.has('access.audit') || capabilities.has('tasks.audit')

    case PERMISSIONS.PAGE_SYSTEM_OBSERVABILITY:
      return capabilities.has('access.audit') || capabilities.has('config.manage')

    default:
      return false
  }
}

export function useRBAC() {
  const { currentUser, activeCompanySlug } = useUserContext()
  const { data: effectiveAccess, isLoading: isAccessLoading, isSuccess } = useMyEffectiveAccess(
    Boolean(currentUser && activeCompanySlug)
  )

  const capabilitySet = useMemo(() => {
    return new Set(effectiveAccess?.capabilities || [])
  }, [effectiveAccess?.capabilities])

  const hasPermission = useCallback(
    (
      rawResource: PermissionResource | string,
      action: 'can_view' | 'can_edit' | 'can_delete' = 'can_view'
    ) => {
      // Se não tiver usuário, bloqueia
      if (!currentUser) return false

      // Bypass para Administradores / Superusuários
      if (currentUser.is_superuser) return true

      const normalizedResource =
        (PERMISSION_ALIASES[rawResource] || rawResource) as PermissionResource

      // Checagem pelo modelo moderno de capacidades organizacionais
      if (capabilitySet.size > 0 || isSuccess) {
        if (checkCapabilityPermission(normalizedResource, action, capabilitySet)) {
          return true
        }
      }

      // Fallback para permissões legadas cadastradas (se houver no perfil)
      const permissions = (currentUser.permissions || []) as UserPermission[]
      const perm = permissions.find((p) => p.resource === normalizedResource)
      if (perm && perm[action]) {
        return true
      }

      return false
    },
    [currentUser, capabilitySet, isSuccess]
  )

  return {
    hasPermission,
    isLoading: isAccessLoading,
    isReady: isSuccess || Boolean(currentUser?.is_superuser),
    capabilities: capabilitySet,
  }
}

