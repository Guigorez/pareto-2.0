import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"

export interface RmaTicket {
    id: number
    product_sku: string
    product_name?: string
    quantity: number
    status: string
    customer_info?: string
    order_id?: string
    notes?: string
    created_at: string
    updated_at: string
}

export function useRmaTickets() {
    return useQuery({
        queryKey: ["rma_tickets"],
        queryFn: async () => {
            const { data } = await api.get<RmaTicket[]>("/rma/tickets")
            return data
        }
    })
}

export function useCreateRmaTicket() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (payload: Partial<RmaTicket>) => {
            const { data } = await api.post("/rma/tickets", payload)
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["rma_tickets"] })
        }
    })
}

export function useUpdateRmaTicket() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async ({ id, ...payload }: { id: number } & Partial<RmaTicket>) => {
            const { data } = await api.put(`/rma/tickets/${id}`, payload)
            return data
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["rma_tickets"] })
        }
    })
}

export function useDeleteRmaTicket() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (id: number) => {
            await api.delete(`/rma/tickets/${id}`)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["rma_tickets"] })
        }
    })
}
