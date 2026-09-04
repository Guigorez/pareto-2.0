import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import api from "@/services/api"
import { useUserContext } from "@/context/UserContext"

export interface OrganizationFunction {
  id: number
  company_id: number
  slug: string
  name: string
  description?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface AccessCapability {
  id: number
  key: string
  resource: string
  action: string
  description?: string | null
  is_sensitive: boolean
  /** True only when the backend currently enforces this capability. */
  implemented: boolean
}

export interface AccessRole {
  id: number
  company_id: number
  slug: string
  name: string
  description?: string | null
  default_scope: string
  is_system: boolean
  is_active: boolean
  capability_ids: number[]
  created_at: string
  updated_at: string
}

export interface OperationalResponsibility {
  id: number
  company_id: number
  function_id?: number | null
  team_id?: number | null
  slug: string
  name: string
  description?: string | null
  default_scope: string
  is_sensitive: boolean
  is_active: boolean
  capability_ids: number[]
  created_at: string
  updated_at: string
}

export interface ChecklistTemplateItem {
  title: string
  position: number
  required: boolean
}

export interface ResponsibilityChecklistTemplate {
  id: number
  company_id: number
  responsibility_id: number
  name: string
  description?: string | null
  version: number
  is_active: boolean
  created_by?: string | null
  updated_by?: string | null
  items: ChecklistTemplateItem[]
  created_at: string
  updated_at: string
}

export interface UserFunctionAssignment {
  id: number
  company_id: number
  user_id: string
  function_id: number
  is_primary: boolean
  is_active: boolean
  starts_at?: string | null
  ends_at?: string | null
  assigned_by?: string | null
  reason?: string | null
  created_at: string
  updated_at: string
}

export interface UserTeamMembership {
  id: number
  company_id: number
  team_id: number
  user_id: string
  membership_role: string
  authority_level?: "execution" | "supervision" | "management" | "director"
  is_active: boolean
  starts_at?: string | null
  ends_at?: string | null
  created_at: string
  updated_at: string
}

export interface AccessGrant {
  capability: string
  scope: string
  source_type: string
  source_id?: string | null
  source_name?: string | null
  team_id?: string | null
}

export interface EffectiveAccess {
  user_id: string
  company_id: number
  team_ids: string[]
  capabilities: string[]
  grants: AccessGrant[]
  evaluated_at: string
}

export type CoverageMode = "share" | "replace" | "read_only"

export interface CoverageAssignment {
  responsibility_id: number
  target_user_id: string
  mode: CoverageMode
}

export interface CoveragePlan {
  id: number
  company_id: number
  absent_user_id: string
  starts_at: string
  ends_at: string
  status: "draft" | "active" | "expired" | "cancelled" | string
  reason?: string | null
  created_by: string
  assignments: CoverageAssignment[]
  created_at: string
  updated_at: string
}

export interface UserResponsibilityAssignment {
  id: number
  company_id: number
  user_id: string
  responsibility_id: number
  assignment_kind: string
  is_active: boolean
  starts_at?: string | null
  ends_at?: string | null
  granted_by?: string | null
  reason?: string | null
  created_at: string
  updated_at: string
}

export interface OrganizationOverview {
  team_memberships: UserTeamMembership[]
  function_assignments: UserFunctionAssignment[]
  responsibility_assignments: UserResponsibilityAssignment[]
}

const organizationKeys = {
  all: ["organization"] as const,
  overview: ["organization", "overview"] as const,
  functions: ["organization", "functions"] as const,
  capabilities: ["organization", "capabilities"] as const,
  roles: ["organization", "roles"] as const,
  responsibilities: ["organization", "responsibilities"] as const,
  responsibilityTemplate: (responsibilityId: number) => ["organization", "responsibility-template", responsibilityId] as const,
  coverage: ["organization", "coverage"] as const,
  myAccess: ["organization", "access", "me"] as const,
  access: (userId: string) => ["organization", "access", userId] as const,
  userFunctions: (userId: string) => ["organization", "user-functions", userId] as const,
  userTeams: (userId: string) => ["organization", "user-teams", userId] as const,
}

export function useOrganizationOverview() {
  return useQuery({
    queryKey: organizationKeys.overview,
    queryFn: async () => (await api.get<OrganizationOverview>("/organization/overview")).data,
  })
}

export function useOrganizationFunctions() {
  return useQuery({
    queryKey: organizationKeys.functions,
    queryFn: async () => (await api.get<OrganizationFunction[]>("/organization/functions")).data,
  })
}

export function useOrganizationCapabilities() {
  return useQuery({
    queryKey: organizationKeys.capabilities,
    queryFn: async () => (await api.get<AccessCapability[]>("/organization/capabilities")).data,
  })
}

export function useAccessRoles() {
  return useQuery({
    queryKey: organizationKeys.roles,
    queryFn: async () => (await api.get<AccessRole[]>("/organization/roles")).data,
  })
}

export function useOperationalResponsibilities() {
  return useQuery({
    queryKey: organizationKeys.responsibilities,
    queryFn: async () => (await api.get<OperationalResponsibility[]>("/organization/responsibilities")).data,
  })
}

export function useResponsibilityChecklistTemplate(responsibilityId?: number) {
  return useQuery({
    queryKey: responsibilityId
      ? organizationKeys.responsibilityTemplate(responsibilityId)
      : [...organizationKeys.all, "responsibility-template", "empty"],
    queryFn: async () =>
      (await api.get<ResponsibilityChecklistTemplate>(`/organization/responsibilities/${responsibilityId}/checklist-template`)).data,
    enabled: Boolean(responsibilityId),
  })
}

export function useUserEffectiveAccess(userId?: string) {
  return useQuery({
    queryKey: userId ? organizationKeys.access(userId) : [...organizationKeys.all, "access", "empty"],
    queryFn: async () => (await api.get<EffectiveAccess>(`/organization/access/users/${userId}`)).data,
    enabled: Boolean(userId),
  })
}

/** Resolve the signed-in person's effective capabilities without requiring
 * access to the administration screen. */
export function useMyEffectiveAccess(enabled = true) {
  const { activeCompanySlug } = useUserContext()
  return useQuery({
    queryKey: [...organizationKeys.myAccess, activeCompanySlug || ""],
    queryFn: async () => (await api.get<EffectiveAccess>("/organization/access/me")).data,
    enabled: enabled && Boolean(activeCompanySlug),
    staleTime: 30_000,
  })
}

/** Small UI helper for hiding or disabling one protected operation. */
export function useMyCapability(capability: string, enabled = true) {
  const { currentUser } = useUserContext()
  const accessQuery = useMyEffectiveAccess(enabled && Boolean(currentUser))
  return {
    ...accessQuery,
    allowed: Boolean(accessQuery.data?.capabilities.includes(capability)),
  }
}

export function useUserFunctionAssignments(userId?: string) {
  return useQuery({
    queryKey: userId ? organizationKeys.userFunctions(userId) : [...organizationKeys.all, "user-functions", "empty"],
    queryFn: async () => (await api.get<UserFunctionAssignment[]>(`/organization/users/${userId}/functions`)).data,
    enabled: Boolean(userId),
  })
}

export function useUserTeamMemberships(userId?: string) {
  return useQuery({
    queryKey: userId ? organizationKeys.userTeams(userId) : [...organizationKeys.all, "user-teams", "empty"],
    queryFn: async () => (await api.get<UserTeamMembership[]>(`/organization/users/${userId}/teams`)).data,
    enabled: Boolean(userId),
  })
}

export function useCoveragePlans() {
  return useQuery({
    queryKey: organizationKeys.coverage,
    queryFn: async () => (await api.get<CoveragePlan[]>("/organization/coverage")).data,
  })
}

export function useCreateOrganizationFunction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { slug: string; name: string; description?: string }) =>
      (await api.post<OrganizationFunction>("/organization/functions", payload)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: organizationKeys.functions }),
  })
}

export function useCreateAccessRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      name: string
      description?: string
      default_scope: string
      capability_ids: number[]
    }) => (await api.post<AccessRole>("/organization/roles", payload)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: organizationKeys.roles }),
  })
}

export function useCreateOperationalResponsibility() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      slug: string
      name: string
      description?: string
      function_id?: number
      team_id?: number
      default_scope: string
      is_sensitive: boolean
      capability_ids: number[]
    }) => (await api.post<OperationalResponsibility>("/organization/responsibilities", payload)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: organizationKeys.responsibilities }),
  })
}

export function useUpsertResponsibilityChecklistTemplate() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ responsibilityId, ...payload }: {
      responsibilityId: number
      name: string
      description?: string | null
      is_active?: boolean
      items: ChecklistTemplateItem[]
      expected_version?: number
    }) =>
      (await api.put<ResponsibilityChecklistTemplate>(
        `/organization/responsibilities/${responsibilityId}/checklist-template`,
        payload,
      )).data,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: organizationKeys.responsibilityTemplate(variables.responsibilityId),
      })
    },
  })
}

export function useAssignAccessRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, ...payload }: {
      userId: string
      role_id: number
      starts_at?: string
      ends_at?: string
      reason?: string
    }) => (await api.post(`/organization/users/${userId}/roles`, payload)).data,
    onSuccess: (_data, variables) => queryClient.invalidateQueries({ queryKey: organizationKeys.access(variables.userId) }),
  })
}

export function useAssignUserFunction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, ...payload }: {
      userId: string
      function_id: number
      is_primary?: boolean
      starts_at?: string
      ends_at?: string
      reason?: string
    }) => (await api.post<UserFunctionAssignment>(`/organization/users/${userId}/functions`, payload)).data,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.userFunctions(variables.userId) })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
    },
  })
}

export function useAssignUserTeam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, ...payload }: {
      userId: string
      team_id: number
      membership_role?: string
      authority_level?: "execution" | "supervision" | "management" | "director"
      starts_at?: string
      ends_at?: string
      reason?: string
    }) => (await api.post<UserTeamMembership>(`/organization/users/${userId}/teams`, payload)).data,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.userTeams(variables.userId) })
      queryClient.invalidateQueries({ queryKey: organizationKeys.access(variables.userId) })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
      queryClient.invalidateQueries({ queryKey: ["work-teams", "mine"] })
    },
  })
}

export function useRemoveUserTeam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, teamId }: { userId: string; teamId: number }) => {
      await api.delete(`/organization/users/${userId}/teams/${teamId}`)
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.userTeams(variables.userId) })
      queryClient.invalidateQueries({ queryKey: organizationKeys.access(variables.userId) })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
      queryClient.invalidateQueries({ queryKey: ["work-teams", "mine"] })
    },
  })
}

export function useAssignResponsibility() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ userId, ...payload }: {
      userId: string
      responsibility_id: number
      assignment_kind?: "permanent" | "temporary"
      starts_at?: string
      ends_at?: string
      reason?: string
    }) => (await api.post(`/organization/users/${userId}/responsibilities`, payload)).data,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.access(variables.userId) })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
    },
  })
}

export function useCreateCoverage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      absent_user_id: string
      starts_at: string
      ends_at: string
      reason?: string
      assignments: Array<{
        responsibility_id: number
        target_user_id: string
        mode: "share" | "replace" | "read_only"
      }>
    }) => (await api.post<CoveragePlan>("/organization/coverage", payload)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.coverage })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
    },
  })
}

export function useActivateCoverage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (coverageId: number) =>
      (await api.post<CoveragePlan>(`/organization/coverage/${coverageId}/activate`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.coverage })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
    },
  })
}

export function useCancelCoverage() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (coverageId: number) =>
      (await api.post<CoveragePlan>(`/organization/coverage/${coverageId}/cancel`)).data,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: organizationKeys.coverage })
      queryClient.invalidateQueries({ queryKey: organizationKeys.overview })
    },
  })
}
