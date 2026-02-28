import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '@/services/api'
import { toast } from 'sonner'

export interface Refund {
    id: number
    order_id?: string
    customer_name: string
    product_name?: string
    sku?: string
    amount: number
    reason: string
    status: string
    details?: string
    request_date: string
    created_at: string
}

export interface RefundCreate {
    customer_name: string
    product_name?: string
    sku?: string
    amount: number
    reason: string
    details?: string
    order_id?: string
}

export interface RefundStats {
    volume: number
    volume_trend: number
    requests_count: number
    pending_count: number
    average_ticket: number
}

export interface RefundOffender {
    product_name: string
    count: number
    total_amount: number
}

export function useRefunds(status?: string) {
    return useQuery({
        staleTime: 2 * 60 * 1000,
        queryKey: ['refunds', status],
        queryFn: async () => {
            const { data } = await api.get<Refund[]>('/refunds', {
                params: { status }
            })
            return data
        }
    })
}

export function useRefundOffenders() {
    return useQuery({
        staleTime: 5 * 60 * 1000,
        queryKey: ['refunds', 'offenders'],
        queryFn: async () => {
            const { data } = await api.get<RefundOffender[]>('/refunds/analytics/offenders')
            return data
        }
    })
}

export function useRefundStats() {
    return useQuery({
        staleTime: 5 * 60 * 1000,
        queryKey: ['refunds', 'stats'],
        queryFn: async () => {
            const { data } = await api.get<RefundStats>('/refunds/stats')
            // Add default values for safety
            return {
                volume: data.volume || 0,
                volume_trend: data.volume_trend || 0,
                requests_count: data.requests_count || 0,
                pending_count: data.pending_count || 0,
                average_ticket: data.average_ticket || 0
            }
        }
    })
}

export function useCreateRefund() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (newRefund: RefundCreate) => {
            const { data } = await api.post<Refund>('/refunds', newRefund)
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['refunds'] })
            toast.success("Solicitação criada com sucesso!")
        },
        onError: (error) => {
            console.error(error)
            toast.error("Erro ao criar solicitação.")
        }
    })
}

export function useUpdateRefundStatus() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async ({ id, status }: { id: number, status: string }) => {
            const { data } = await api.patch<Refund>(`/refunds/${id}`, { status })
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['refunds'] })
            toast.success("Status atualizado!")
        },
        onError: (error) => {
            console.error(error)
            toast.error("Erro ao atualizar status.")
        }
    })
}

export function useDeleteRefund() {
    const queryClient = useQueryClient()

    return useMutation({
        mutationFn: async (id: number) => {
            await api.delete(`/refunds/${id}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['refunds'] })
            toast.success("Solicitação removida.")
        },
        onError: (error) => {
            console.error(error)
            toast.error("Erro ao remover solicitação.")
        }
    })
}
