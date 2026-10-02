import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"
import { useUserContext } from "@/context/UserContext"

export interface RmaTicket {
    id: number
    company_id?: number
    product_sku: string
    product_name?: string | null
    quantity: number
    status: string
    customer_info?: string | null
    order_id?: string | null
    technician?: string | null
    scheduled_date?: string | null
    due_date?: string | null
    notes?: string | null
    tags?: string[]
    priority?: string | null
    created_at: string
    updated_at: string
}

export type RmaTicketPayload = Pick<RmaTicket, "product_sku" | "quantity" | "status"> &
    Partial<Pick<RmaTicket, "product_name" | "customer_info" | "order_id" | "technician" | "scheduled_date" | "due_date" | "notes" | "tags" | "priority">>

export type RmaTicketUpdatePayload = Partial<RmaTicketPayload>

export function useRmaTickets(companySlug?: string) {
    const { activeCompanySlug } = useUserContext()
    const slug = companySlug ?? activeCompanySlug

    return useQuery({
        queryKey: ["rma_tickets", slug],
        queryFn: async () => {
            const { data } = await api.get<RmaTicket[]>("/rma/tickets")
            return data
        }
    })
}

export function useCreateRmaTicket() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async (payload: RmaTicketPayload) => {
            const { data } = await api.post<RmaTicket>("/rma/tickets", payload)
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
        mutationFn: async ({ id, ...payload }: { id: number } & RmaTicketUpdatePayload) => {
            const { data } = await api.put<RmaTicket>(`/rma/tickets/${id}`, payload)
            return data
        },
        onMutate: async ({ id, ...payload }) => {
            await queryClient.cancelQueries({ queryKey: ["rma_tickets"] })
            const previous = queryClient.getQueriesData<RmaTicket[]>({ queryKey: ["rma_tickets"] })
            queryClient.setQueriesData<RmaTicket[]>({ queryKey: ["rma_tickets"] }, (current = []) =>
                current.map((ticket) => ticket.id === id ? { ...ticket, ...payload } : ticket)
            )
            return { previous }
        },
        onError: (_error, _variables, context) => {
            if (context?.previous) {
                for (const [key, data] of context.previous) {
                    queryClient.setQueryData(key, data)
                }
            }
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
