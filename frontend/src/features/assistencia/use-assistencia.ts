"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  useCreateRmaTicket,
  useDeleteRmaTicket,
  useRmaTickets,
  useUpdateRmaTicket,
  type RmaTicket,
} from "@/hooks/use-rma"
import { DEFAULT_TAG_PALETTE } from "./assistencia-config"
import type {
  AssistenciaTag,
  AssistenciaTicket,
  AssistenciaTicketPayload,
  AssistenciaTicketStatus,
  AssistenciaTicketUpdatePayload,
} from "./types"

const TAGS_STORAGE_KEY = "pareto_saved_tags_v2"
const OLD_TAGS_STORAGE_KEY = "pareto_saved_tags"
const TECHNICIANS_STORAGE_KEY = "pareto_saved_technicians"

export function useAssistenciaData() {
  const query = useRmaTickets()
  const createMutation = useCreateRmaTicket()
  const updateMutation = useUpdateRmaTicket()
  const deleteMutation = useDeleteRmaTicket()

  const tickets: AssistenciaTicket[] = useMemo(() => {
    if (!query.data) return []
    return query.data.map((t: RmaTicket) => ({
      ...t,
      status: (t.status || "estoque") as AssistenciaTicketStatus,
    }))
  }, [query.data])

  const moveTicket = useCallback(
    async (id: number, toStatus: AssistenciaTicketStatus) => {
      const ticket = tickets.find((t) => t.id === id)
      if (!ticket || ticket.status === toStatus) return

      try {
        await updateMutation.mutateAsync({
          id,
          status: toStatus,
        })
      } catch (err) {
        console.error("Erro ao mover atendimento:", err)
        toast.error("Erro ao atualizar status do atendimento")
        throw err
      }
    },
    [tickets, updateMutation],
  )

  const createTicket = useCallback(
    async (payload: AssistenciaTicketPayload) => {
      try {
        const result = await createMutation.mutateAsync({
          product_sku: payload.product_sku.trim(),
          product_name: payload.product_name?.trim() || null,
          quantity: payload.quantity || 1,
          status: payload.status,
          customer_info: payload.customer_info?.trim() || null,
          order_id: payload.order_id?.trim() || null,
          technician: payload.technician?.trim() || null,
          scheduled_date: payload.scheduled_date || null,
          due_date: payload.due_date || null,
          notes: payload.notes || null,
          tags: payload.tags || [],
          priority: payload.priority || null,
        })
        toast.success("Atendimento registrado com sucesso!")
        return result
      } catch (err) {
        console.error("Erro ao registrar atendimento:", err)
        toast.error("Erro ao registrar atendimento")
        throw err
      }
    },
    [createMutation],
  )

  const updateTicket = useCallback(
    async (id: number, payload: AssistenciaTicketUpdatePayload) => {
      try {
        const result = await updateMutation.mutateAsync({
          id,
          ...payload,
        })
        toast.success("Atendimento atualizado com sucesso!")
        return result
      } catch (err) {
        console.error("Erro ao atualizar atendimento:", err)
        toast.error("Erro ao salvar alterações")
        throw err
      }
    },
    [updateMutation],
  )

  const deleteTicket = useCallback(
    async (id: number) => {
      try {
        await deleteMutation.mutateAsync(id)
        toast.success("Atendimento excluído")
      } catch (err) {
        console.error("Erro ao excluir atendimento:", err)
        toast.error("Erro ao excluir atendimento")
        throw err
      }
    },
    [deleteMutation],
  )

  return {
    tickets,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    moveTicket,
    createTicket,
    updateTicket,
    deleteTicket,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  }
}

export function useAssistenciaTags() {
  const [tags, setTags] = useState<AssistenciaTag[]>([])
  const [isLoaded, setIsLoaded] = useState(false)

  // Load from localStorage on mount with migration
  useEffect(() => {
    try {
      const saved = localStorage.getItem(TAGS_STORAGE_KEY)
      if (saved) {
        setTags(JSON.parse(saved))
      } else {
        const oldSaved = localStorage.getItem(OLD_TAGS_STORAGE_KEY)
        if (oldSaved) {
          const parsed = JSON.parse(oldSaved)
          if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "string") {
            const migrated = parsed.map((name: string, i: number) => ({
              name,
              color: DEFAULT_TAG_PALETTE[i % DEFAULT_TAG_PALETTE.length],
            }))
            setTags(migrated)
            localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(migrated))
          }
        } else {
          // Defaults if none exist
          const defaultTags: AssistenciaTag[] = [
            { name: "Garantia", color: "#10b981" },
            { name: "Peça Faltando", color: "#ef4444" },
            { name: "Troca", color: "#3b82f6" },
            { name: "Urgente", color: "#f59e0b" },
          ]
          setTags(defaultTags)
          localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(defaultTags))
        }
      }
    } catch {
      // Ignored
    } finally {
      setIsLoaded(true)
    }
  }, [])

  const persistTags = useCallback((nextTags: AssistenciaTag[]) => {
    setTags(nextTags)
    try {
      localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(nextTags))
    } catch {
      // Ignored
    }
  }, [])

  const addTag = useCallback(
    (name: string, color?: string) => {
      const trimmed = name.trim()
      if (!trimmed) return
      if (tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
        toast.info("Esta etiqueta já existe.")
        return
      }
      const newTag: AssistenciaTag = {
        name: trimmed,
        color: color || DEFAULT_TAG_PALETTE[tags.length % DEFAULT_TAG_PALETTE.length],
      }
      const next = [...tags, newTag]
      persistTags(next)
      toast.success(`Etiqueta "${trimmed}" criada`)
    },
    [tags, persistTags],
  )

  const updateTag = useCallback(
    (oldName: string, nextName: string, color: string) => {
      const trimmed = nextName.trim()
      if (!trimmed) return
      const next = tags.map((t) => (t.name === oldName ? { name: trimmed, color } : t))
      persistTags(next)
      toast.success("Etiqueta atualizada")
    },
    [tags, persistTags],
  )

  const deleteTag = useCallback(
    (name: string) => {
      const next = tags.filter((t) => t.name !== name)
      persistTags(next)
      toast.success("Etiqueta removida")
    },
    [tags, persistTags],
  )

  return {
    tags,
    isLoaded,
    addTag,
    updateTag,
    deleteTag,
  }
}

export function useAssistenciaTechnicians(tickets: AssistenciaTicket[]) {
  const [savedTechnicians, setSavedTechnicians] = useState<string[]>([])

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TECHNICIANS_STORAGE_KEY)
      if (saved) {
        // Hydrate browser-only localStorage after SSR; this state intentionally updates on mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSavedTechnicians(JSON.parse(saved))
      }
    } catch {
      // Ignored
    }
  }, [])

  const technicians = useMemo(() => {
    const set = new Set<string>()
    for (const tech of savedTechnicians) {
      if (tech.trim()) set.add(tech.trim())
    }
    for (const t of tickets) {
      if (t.technician && t.technician.trim()) {
        set.add(t.technician.trim())
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"))
  }, [savedTechnicians, tickets])

  const registerTechnician = useCallback(
    (tech: string) => {
      const trimmed = tech.trim()
      if (!trimmed) return
      setSavedTechnicians((prev) => {
        if (prev.includes(trimmed)) return prev
        const next = [...prev, trimmed]
        try {
          localStorage.setItem(TECHNICIANS_STORAGE_KEY, JSON.stringify(next))
        } catch {
          // Ignored
        }
        return next
      })
    },
    [],
  )

  return {
    technicians,
    registerTechnician,
  }
}
