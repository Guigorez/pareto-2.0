export type AssistenciaTicketStatus =
  | "estoque"
  | "bancada"
  | "aguardando_envio"
  | "finalizado"
  | "sucata"

export type AssistenciaWorkspaceView = "board" | "table" | "list"

export interface AssistenciaTag {
  name: string
  color: string
}

export interface AssistenciaTicket {
  id: number
  product_sku: string
  product_name?: string | null
  quantity: number
  status: AssistenciaTicketStatus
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

export interface AssistenciaTicketPayload {
  product_sku: string
  product_name?: string | null
  quantity: number
  status: AssistenciaTicketStatus
  customer_info?: string | null
  order_id?: string | null
  technician?: string | null
  scheduled_date?: string | null
  due_date?: string | null
  notes?: string | null
  tags?: string[]
  priority?: string | null
}

export type AssistenciaTicketUpdatePayload = Partial<AssistenciaTicketPayload>

export interface AssistenciaFilters {
  search: string
  status: "all" | AssistenciaTicketStatus
  technician: "all" | string
  tag: "all" | string
  hideFinalized: boolean
  overdueOnly: boolean
}
