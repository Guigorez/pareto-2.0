import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import api from "@/services/api"

export interface CorreiosAddress {
  cep: string
  logradouro: string
  numero: string
  complemento?: string
  bairro: string
  cidade: string
  uf: string
  pais?: string
}

export interface CorreiosParty {
  nome: string
  cpf_cnpj?: string
  documento_estrangeiro?: string
  email?: string
  ddd_telefone?: string
  telefone?: string
  ddd_celular?: string
  celular?: string
  obs?: string
  endereco: CorreiosAddress
}

export interface CorreiosContentItem {
  conteudo: string
  quantidade: string
  valor: string
}

export interface CorreiosServiceItem {
  codigo: string
  descricao: string
  segmento: string
  is_reversa: boolean
}

export interface CorreiosSetupResponse {
  ambiente: string
  cnpj: string
  id_contrato: string
  cartao_postagem: string
  cep_origem: string
  remetente_padrao: CorreiosParty
  reversa_destinatario_padrao: CorreiosParty
  dimensoes_padrao: {
    peso_gramas: number
    comprimento_cm: number
    largura_cm: number
    altura_cm: number
    diametro_cm: number
  }
  servicos: CorreiosServiceItem[]
}

export interface CorreiosCepResponse {
  cep: string
  logradouro: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
}

export interface CorreiosOrderLookupResponse {
  pedido: string
  seupedido: string
  codigo_rastreamento_atual: string
  numero_nota_fiscal: string
  chave_nfe: string
  peso_gramas?: number | null
  altura_cm?: number | null
  largura_cm?: number | null
  comprimento_cm?: number | null
  valor_total: number
  destinatario: CorreiosParty
  itens_declaracao_conteudo: CorreiosContentItem[]
}

export interface CorreiosPrepostagemCreateRequest {
  logistica_reversa: boolean
  codigo_servico: string
  remetente: CorreiosParty
  destinatario: CorreiosParty
  formato_objeto: "1" | "2" | "3"
  peso_gramas: number
  altura_cm?: number | null
  largura_cm?: number | null
  comprimento_cm?: number | null
  diametro_cm?: number | null
  solicitar_coleta: boolean
  observacao?: string
  rfid_objeto?: string
  chave_nfe?: string
  numero_nota_fiscal?: string
  valor_declarado?: number | null
  itens_declaracao_conteudo: CorreiosContentItem[]
  ciente_objeto_nao_proibido: boolean
  prazo_postagem?: string | null
  data_validade_log_reversa?: string | null
  codigo_objeto_ida?: string | null
  pedido_externo_origem?: string | null
  emite_dce?: "S" | "N"
}

export interface CorreiosCreateResponse {
  id: string
  codigo_objeto: string
  eticket: string
  prazo_postagem: string
  codigo_servico: string
  servico: string
}

export interface CorreiosPrepostagemItem {
  id: string
  codigo_objeto: string
  eticket: string
  codigo_servico: string
  servico: string
  status_atual?: number | null
  desc_status_atual: string
  data_hora: string
  prazo_postagem: string
  logistica_reversa: string
  peso_informado: string
  altura_informada: string
  largura_informada: string
  comprimento_informado: string
  chave_nfe: string
  numero_nota_fiscal: string
  observacao: string
  remetente_nome: string
  remetente_cidade_uf: string
  destinatario_nome: string
  destinatario_cidade_uf: string
  itens_declaracao_conteudo: Array<{ conteudo?: string; quantidade?: string; valor?: string }>
}

export interface CorreiosPrepostagemListResponse {
  itens: CorreiosPrepostagemItem[]
  has_next: boolean
  page: number
  size: number
}

export interface CorreiosTrackingEvent {
  codigo: string
  tipo: string
  descricao: string
  detalhe: string
  dt_hr_criado: string
  unidade_local: string
  unidade_uf: string
}

export interface CorreiosTrackingResponse {
  codigo_objeto: string
  categoria: string
  dt_prevista: string
  peso?: number | null
  eventos: CorreiosTrackingEvent[]
}

export interface CorreiosEmbalagemPreset {
  id: string
  nome: string
  formato_objeto: "1" | "2" | "3"
  altura_cm: number
  largura_cm: number
  comprimento_cm: number
  diametro_cm: number
  peso_gramas: number
  valor_padrao?: number | null
}

export type CorreiosEmbalagemPresetCreate = Omit<CorreiosEmbalagemPreset, "id">

export function useCorreiosSetup() {
  return useQuery<CorreiosSetupResponse>({
    queryKey: ["correios", "setup"],
    queryFn: async () => {
      const { data } = await api.get<CorreiosSetupResponse>("/correios/setup")
      return data
    },
    staleTime: 1000 * 60 * 5,
  })
}

export function useCorreiosPrepostagens(params: {
  status?: string
  codigo_objeto?: string
  eticket?: string
  logistica_reversa?: string
  page?: number
  size?: number
  enabled?: boolean
}) {
  return useQuery<CorreiosPrepostagemListResponse>({
    queryKey: ["correios", "prepostagens", params],
    queryFn: async () => {
      const { data } = await api.get<CorreiosPrepostagemListResponse>("/correios/prepostagens", {
        params: {
          status: params.status || "PREPOSTADO",
          codigo_objeto: params.codigo_objeto || undefined,
          eticket: params.eticket || undefined,
          logistica_reversa:
            params.logistica_reversa === "S" || params.logistica_reversa === "N"
              ? params.logistica_reversa
              : undefined,
          page: params.page ?? 0,
          size: params.size ?? 20,
        },
      })
      return data
    },
    enabled: params.enabled ?? true,
  })
}

export function useCreateCorreiosPrepostagem() {
  const qc = useQueryClient()
  return useMutation<CorreiosCreateResponse, Error, CorreiosPrepostagemCreateRequest>({
    mutationFn: async (payload) => {
      const { data } = await api.post<CorreiosCreateResponse>("/correios/prepostagens", payload)
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["correios", "prepostagens"] })
    },
  })
}

export function useCancelCorreiosPrepostagem() {
  const qc = useQueryClient()
  return useMutation<{ resultadoCancelamento?: string; mensagem?: string }, Error, string>({
    mutationFn: async (prepostagemId) => {
      const { data } = await api.delete(`/correios/prepostagens/${encodeURIComponent(prepostagemId)}`)
      return data
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["correios", "prepostagens"] })
    },
  })
}

export function useLookupCorreiosCep() {
  return useMutation<CorreiosCepResponse, Error, string>({
    mutationFn: async (cep) => {
      const clean = cep.replace(/\D/g, "")
      const { data } = await api.get<CorreiosCepResponse>(`/correios/cep/${clean}`)
      return data
    },
  })
}

export function useLookupErpOrderForCorreios() {
  return useMutation<CorreiosOrderLookupResponse, Error, string>({
    mutationFn: async (query) => {
      const { data } = await api.get<CorreiosOrderLookupResponse>("/correios/pedidos/buscar", {
        params: { q: query.trim() },
      })
      return data
    },
  })
}

export function useCorreiosTracking(codigoObjeto: string | null) {
  return useQuery<CorreiosTrackingResponse>({
    queryKey: ["correios", "rastreio", codigoObjeto],
    queryFn: async () => {
      const { data } = await api.get<CorreiosTrackingResponse>(
        `/correios/rastreio/${encodeURIComponent(codigoObjeto || "")}`
      )
      return data
    },
    enabled: Boolean(codigoObjeto),
  })
}

export function useCorreiosEmbalagens() {
  return useQuery<CorreiosEmbalagemPreset[]>({
    queryKey: ["correios", "embalagens"],
    queryFn: async () => {
      const { data } = await api.get<CorreiosEmbalagemPreset[]>("/correios/embalagens")
      return data
    },
    staleTime: 1000 * 60 * 5,
  })
}

export function useCreateCorreiosEmbalagem() {
  const qc = useQueryClient()
  return useMutation<CorreiosEmbalagemPreset[], Error, CorreiosEmbalagemPresetCreate>({
    mutationFn: async (payload) => {
      const { data } = await api.post<CorreiosEmbalagemPreset[]>("/correios/embalagens", payload)
      return data
    },
    onSuccess: (next) => {
      qc.setQueryData(["correios", "embalagens"], next)
    },
  })
}

export function useDeleteCorreiosEmbalagem() {
  const qc = useQueryClient()
  return useMutation<CorreiosEmbalagemPreset[], Error, string>({
    mutationFn: async (presetId) => {
      const { data } = await api.delete<CorreiosEmbalagemPreset[]>(
        `/correios/embalagens/${encodeURIComponent(presetId)}`
      )
      return data
    },
    onSuccess: (next) => {
      qc.setQueryData(["correios", "embalagens"], next)
    },
  })
}

function sanitizeFilenamePart(value?: string): string {
  return (value || "")
    .replace(/[\\/:*?"<>|\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function buildCorreiosLabelFilename(pessoaNome?: string, identifier?: string): string {
  const safeId = (identifier || "correios").trim() || "correios"
  const safeName = sanitizeFilenamePart(pessoaNome)
  if (!safeName) {
    return `etiqueta_${safeId}.pdf`
  }
  return `${safeName}_${safeId}.pdf`
}

export function buildCorreiosNotaFiscalFilename(
  pessoaNome?: string,
  nfNumero?: string,
  identifier?: string
): string {
  const safeNf = sanitizeFilenamePart(nfNumero)
  const safeId = sanitizeFilenamePart(identifier) || "correios"
  const suffix = safeNf ? `NF_${safeNf}` : `NF_${safeId}`
  const safeName = sanitizeFilenamePart(pessoaNome)
  if (!safeName) {
    return `${suffix}.pdf`
  }
  return `${safeName}_${suffix}.pdf`
}

function triggerPdfBlobDownload(data: BlobPart, filename: string) {
  const blob = new Blob([data], { type: "application/pdf" })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.setAttribute("download", filename)
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => window.URL.revokeObjectURL(url), 5000)
}

async function fetchPdfBlob(url: string, params: Record<string, unknown>): Promise<BlobPart> {
  try {
    const response = await api.get(url, { params, responseType: "blob" })
    return response.data
  } catch (err: unknown) {
    const respData = (err as { response?: { data?: unknown } })?.response?.data
    if (typeof Blob !== "undefined" && respData instanceof Blob) {
      try {
        const text = await respData.text()
        const parsed = JSON.parse(text) as { detail?: string }
        if (parsed?.detail) {
          throw new Error(parsed.detail)
        }
      } catch (inner) {
        if (inner instanceof Error && !(inner instanceof SyntaxError)) {
          throw inner
        }
      }
    }
    throw err
  }
}

export async function downloadCorreiosLabelPdf(params: {
  codigo_objeto?: string
  id_prepostagem?: string
  tipo_rotulo?: "P" | "R"
  formato_rotulo?: "ET" | "EV"
  layout_impressao?: "PADRAO" | "LINEAR_100_150" | "LINEAR_100_80" | "LINEAR_A4"
  pessoa_nome?: string
}) {
  const { pessoa_nome, ...queryParams } = params
  const data = await fetchPdfBlob("/correios/prepostagens/rotulo/pdf", queryParams)
  const identifier = queryParams.codigo_objeto || queryParams.id_prepostagem || "correios"
  triggerPdfBlobDownload(data, buildCorreiosLabelFilename(pessoa_nome, identifier))
}

export async function downloadCorreiosNotaFiscalPdf(params: {
  chave_nfe?: string
  numero_nota_fiscal?: string
  codigo_objeto?: string
  pessoa_nome?: string
}) {
  const { pessoa_nome, ...queryParams } = params
  const data = await fetchPdfBlob("/correios/prepostagens/nota-fiscal/pdf", queryParams)
  const identifier = queryParams.codigo_objeto || queryParams.chave_nfe || "correios"
  triggerPdfBlobDownload(
    data,
    buildCorreiosNotaFiscalFilename(pessoa_nome, queryParams.numero_nota_fiscal, identifier)
  )
}

export async function openCorreiosDeclaracaoHtml(prepostagemId: string, tamFolha: "A4" | "100_150" = "A4") {
  const response = await api.get(`/correios/prepostagens/${encodeURIComponent(prepostagemId)}/declaracao`, {
    params: { tam_folha: tamFolha },
    responseType: "text",
  })
  const win = window.open("", "_blank")
  if (win) {
    win.document.open()
    win.document.write(response.data)
    win.document.close()
  }
}
