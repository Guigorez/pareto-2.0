import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/services/api'

export interface Team {
    id: number
    name: string
    description?: string
    created_at: string
}

export function useTeams() {
    return useQuery({
        queryKey: ['teams'],
        queryFn: async () => {
            const { data } = await api.get<Team[]>('/teams')
            return data
        }
    })
}

export function useCreateTeam() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (data: { name: string; description?: string }) => {
            const res = await api.post('/teams', data)
            return res.data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['teams'] })
        }
    })
}

export function useDeleteTeam() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (teamId: number) => {
            await api.delete(`/teams/${teamId}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['teams'] })
        }
    })
}
