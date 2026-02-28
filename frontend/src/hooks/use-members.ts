import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"

export interface Member {
    id: number
    email: string
    full_name: string | null
    is_active: boolean
    is_superuser: boolean
    role_id: number | null
    avatar_base64: string | null
}

export function useMembers() {
    return useQuery<Member[]>({
        staleTime: 10 * 60 * 1000,
        queryKey: ['members'],
        queryFn: async () => {
            const res = await api.get('/roles/users')
            return res.data
        }
    })
}

export function useUpdateMember() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async ({ id, ...data }: { id: number; full_name?: string; email?: string; avatar_base64?: string }) => {
            const res = await api.put(`/roles/users/${id}`, data)
            return res.data
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] })
    })
}

export function useAssignRole() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async ({ userId, roleId }: { userId: number; roleId: number | null }) => {
            const res = await api.put(`/roles/users/${userId}/role`, { role_id: roleId })
            return res.data
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] })
    })
}
