import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"

export interface Permission {
    id?: number
    role_id?: number
    resource: string
    can_view: boolean
    can_edit: boolean
    can_delete: boolean
}

export interface Role {
    id: number
    name: string
    description: string | null
    permissions: Permission[]
}

export interface RoleCreate {
    name: string
    description?: string
    permissions?: Permission[]
}

export function useRoles() {
    return useQuery<Role[]>({
        staleTime: 10 * 60 * 1000,
        queryKey: ['roles'],
        queryFn: async () => {
            const res = await api.get('/roles/')
            return res.data
        }
    })
}

export function useCreateRole() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (data: RoleCreate) => {
            const res = await api.post('/roles/', data)
            return res.data
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] })
    })
}

export function useUpdateRole() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async ({ id, ...data }: { id: number; name?: string; description?: string }) => {
            const res = await api.put(`/roles/${id}`, data)
            return res.data
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] })
    })
}

export function useDeleteRole() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (id: number) => {
            await api.delete(`/roles/${id}`)
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] })
    })
}

export function useUpdatePermissions() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async ({ roleId, permissions }: { roleId: number; permissions: Permission[] }) => {
            const res = await api.put(`/roles/${roleId}/permissions`, permissions)
            return res.data
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] })
    })
}
