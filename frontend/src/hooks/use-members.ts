import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"

export interface Member {
    id: string
    email: string
    full_name: string | null
    nickname: string | null
    is_active: boolean
    is_superuser: boolean
    role_id: number | null
    avatar_base64: string | null
}

export function useMembers() {
    return useQuery<Member[]>({
        queryKey: ['members'],
        queryFn: async () => {
            const res = await api.get('/members/')
            return res.data
        }
    })
}

export function useCreateMember() {
    const qc = useQueryClient()
    return useMutation({
        mutationFn: async (data: { email: string; full_name: string; role_id?: number | null }) => {
            const res = await api.post('/members/', data)
            return res.data
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['members'] })
    })
}
