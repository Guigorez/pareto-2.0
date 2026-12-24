"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Hash,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale"
import shellStyles from "@/features/operacoes/aurora/operacoes-aurora.module.css"
import {
  CorreiosContentItem,
  CorreiosCreateResponse,
  CorreiosEmbalagemPreset,
  CorreiosParty,
  downloadCorreiosLabelPdf,
  openCorreiosDeclaracaoHtml,
  useCorreiosEmbalagens,
  useCorreiosSetup,
  useCreateCorreiosPrepostagem,
  useLookupErpOrderForCorreios,
} from "@/hooks/use-correios"

import { PackagingPresetDialog } from "./packaging-preset-dialog"
import { partyPresets } from "./party-presets"
import { PartyFormCard } from "./party-form-card"
import { PrepostagensListTab } from "./prepostagens-list-tab"
import { findMatchingEmbalagemPreset } from "./preset-matcher"
import {
  cloneParty,
  emptyParty,
  isSameParty,
  missingPackageDimensions,
  missingPartyFields,
  pickServiceCode,
  resolveContractParty,
  resolveServicesForMode,
} from "./correios-form"
import styles from "./correios-aurora.module.css"

const TABS: ReadonlyArray<{ id: "nova" | "lista"; label: string }> = [
  { id: "nova", label: "Pré-postagem" },
  { id: "lista", label: "Pré-postagens & Etiquetas" },
]

interface ApiErrorInfo {
  status: number | null
  detail: string | null
}

function extractApiErrorDetail(value: unknown, depth = 0): string | null {
  if (value == null || depth > 2) return null
  if (typeof value === "string") return value.trim() || null
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  if (Array.isArray(value)) {
    const parts = value
      .map((item) => extractApiErrorDetail(item, depth + 1))
      .filter((part): part is string => Boolean(part))
    return parts.length > 0 ? parts.join("; ") : null
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>
    for (const key of ["detail", "message", "mensagem", "error"]) {
      const nested = extractApiErrorDetail(record[key], depth + 1)
      if (nested) return nested
    }
    try {
      const serialized = JSON.stringify(value)
      return serialized && serialized !== "{}" ? serialized : null
    } catch {
      return null
    }
  }
  return null
}

function describeApiError(err: unknown): ApiErrorInfo {
  const response = (err as { response?: { status?: unknown; data?: unknown } })?.response
  const status = typeof response?.status === "number" ? response.status : null
  const detail =
    extractApiErrorDetail(response?.data) ||
    (err instanceof Error && err.message ? err.message : null)
  return { status, detail }
}

function apiErrorMessage(err: unknown, fallback: string): string {
  return describeApiError(err).detail || fallback
}

function formatCep(value: string): string {
  const digits = (value || "").replace(/\D/g, "")
  if (digits.length === 8) return `${digits.slice(0, 5)}-${digits.slice(5)}`
  return value || "—"
}

function formatPartyLocation(party: CorreiosParty): string {
  const city = party.endereco.cidade?.trim()
  const uf = party.endereco.uf?.trim()
  if (!city && !uf) return "—"
  return uf ? `${city || "—"}/${uf}` : city
}

export default function CorreiosWorkspace() {
  const auroraScale = useAuroraViewportScale()
  const [activeTab, setActiveTab] = useState<"nova" | "lista">("nova")
  const {
    data: setup,
    isLoading: isSetupLoading,
    error: setupError,
    refetch: refetchSetup,
    isFetching: isRefetchingSetup,
  } = useCorreiosSetup()
  const { data: embalagens = [], isError: embalagensError } = useCorreiosEmbalagens()
  const { mutateAsync: createPrepostagem, isPending: isCreating } = useCreateCorreiosPrepostagem()
  const { mutateAsync: lookupOrder, isPending: isLookingUpOrder } = useLookupErpOrderForCorreios()

  // Packaging presets dialog
  const [presetDialogOpen, setPresetDialogOpen] = useState(false)

  // Order lookup
  const [orderQuery, setOrderQuery] = useState("")

  // Form state
  const [logisticaReversa, setLogisticaReversa] = useState(false)
  const [remetenteOverride, setRemetenteOverride] = useState<CorreiosParty | null>(null)
  const [destinatario, setDestinatario] = useState<CorreiosParty>(() => emptyParty())
  const [editingRemetente, setEditingRemetente] = useState(false)
  const [formatoObjeto, setFormatoObjeto] = useState<"1" | "2" | "3">("2")
  const [pesoGramas, setPesoGramas] = useState("")
  const [alturaCm, setAlturaCm] = useState("")
  const [larguraCm, setLarguraCm] = useState("")
  const [comprimentoCm, setComprimentoCm] = useState("")
  const [diametroCm, setDiametroCm] = useState("")
  const [codigoServico, setCodigoServico] = useState("")
  const [solicitarColeta, setSolicitarColeta] = useState(false)
  const [observacao, setObservacao] = useState("")
  const [rfidObjeto, setRfidObjeto] = useState("")
  const [chaveNfe, setChaveNfe] = useState("")
  const [numeroNf, setNumeroNf] = useState("")
  const [valorDeclarado, setValorDeclarado] = useState("")
  const [dataValidadeReversa, setDataValidadeReversa] = useState("")
  const [cienteNaoProibido, setCienteNaoProibido] = useState(false)

  // Content declaration items
  const [itensDeclaracao, setItensDeclaracao] = useState<CorreiosContentItem[]>([])
  const [itemDesc, setItemDesc] = useState("")
  const [itemQtd, setItemQtd] = useState("1")
  const [itemValor, setItemValor] = useState("")

  // Last created result
  const [createdResult, setCreatedResult] = useState<(CorreiosCreateResponse & { pessoa_nome?: string }) | null>(null)
  const [labelLayout, setLabelLayout] = useState<"PADRAO" | "LINEAR_100_150">("PADRAO")
  // Falha de impressão do PDF é independente da criação da pré-postagem.
  const [pdfError, setPdfError] = useState<string | null>(null)

  // Partes padrão vêm do contrato da empresa ativa, não de dados embutidos.
  const contractRemetente = useMemo(
    () => resolveContractParty(setup?.remetente_padrao),
    [setup?.remetente_padrao],
  )
  const contractReversaDestinatario = useMemo(
    () => resolveContractParty(setup?.reversa_destinatario_padrao),
    [setup?.reversa_destinatario_padrao],
  )
  // O remetente padrão do contrato é derivado, não copiado no efeito: assim
  // uma edição do usuário vira override e refetches não desfazem a edição.
  const remetente = useMemo(() => {
    if (remetenteOverride) return remetenteOverride
    if (logisticaReversa) return emptyParty()
    return contractRemetente ? cloneParty(contractRemetente) : emptyParty()
  }, [remetenteOverride, logisticaReversa, contractRemetente])

  const filteredServices = useMemo(
    () => resolveServicesForMode(setup?.servicos, logisticaReversa),
    [setup?.servicos, logisticaReversa],
  )

  const effectiveCodigoServico = useMemo(
    () => pickServiceCode(filteredServices, codigoServico),
    [filteredServices, codigoServico],
  )

  const selectedService =
    filteredServices.find((srv) => srv.codigo === effectiveCodigoServico) || null

  const remetenteComplete =
    missingPartyFields(remetente, { emailRequired: logisticaReversa }).length === 0
  const showRemetenteForm = logisticaReversa || !remetenteComplete || editingRemetente

  const routeNodes = logisticaReversa
    ? [
        { label: "Cliente", sub: formatPartyLocation(remetente), active: false },
        { label: "Correios", sub: "Autorização", active: true },
        { label: "Depósito", sub: formatPartyLocation(destinatario), active: false },
      ]
    : [
        { label: "Depósito", sub: formatPartyLocation(remetente), active: false },
        { label: "Correios", sub: "Postagem", active: true },
        { label: "Cliente", sub: formatPartyLocation(destinatario), active: false },
      ]

  const weightSummary = pesoGramas.trim() ? `${pesoGramas.trim()} g` : "—"
  let dimensionsSummary = "—"
  if (formatoObjeto === "1") {
    dimensionsSummary = "Envelope"
  } else if (formatoObjeto === "3") {
    if (comprimentoCm.trim() || diametroCm.trim()) {
      dimensionsSummary = `${comprimentoCm.trim() || "—"} × Ø${diametroCm.trim() || "—"} cm`
    }
  } else if (alturaCm.trim() || larguraCm.trim() || comprimentoCm.trim()) {
    dimensionsSummary = `${alturaCm.trim() || "—"} × ${larguraCm.trim() || "—"} × ${comprimentoCm.trim() || "—"} cm`
  }

  const serviceSummary = selectedService
    ? `${selectedService.codigo} — ${selectedService.descricao}`
    : filteredServices.length === 0
      ? "Nenhum serviço disponível"
      : "Selecione um serviço"

  const applyEmbalagemPreset = (preset: CorreiosEmbalagemPreset, preserveExistingItems = false) => {
    setFormatoObjeto(preset.formato_objeto)
    setAlturaCm(preset.altura_cm > 0 ? String(preset.altura_cm) : "")
    setLarguraCm(preset.largura_cm > 0 ? String(preset.largura_cm) : "")
    setComprimentoCm(preset.comprimento_cm > 0 ? String(preset.comprimento_cm) : "")
    setDiametroCm(preset.diametro_cm > 0 ? String(preset.diametro_cm) : "")
    setPesoGramas(preset.peso_gramas > 0 ? String(preset.peso_gramas) : "")

    if (preset.valor_padrao != null && preset.valor_padrao > 0) {
      const valDot = preset.valor_padrao.toFixed(2)
      const valComma = valDot.replace(".", ",")
      setValorDeclarado(valComma)

      if (!preserveExistingItems) {
        setItemDesc(preset.nome)
        setItemQtd("1")
        setItemValor(valComma)

        const isSingleAutoPresetItem =
          itensDeclaracao.length === 1 &&
          embalagens.some((p) => p.nome === itensDeclaracao[0]?.conteudo)
        if (itensDeclaracao.length === 0 || isSingleAutoPresetItem) {
          setItensDeclaracao([
            {
              conteudo: preset.nome,
              quantidade: "1",
              valor: valDot,
            },
          ])
        }
      }
    } else if (!preserveExistingItems) {
      setValorDeclarado("")
    }
  }

  const handleToggleReversa = (checked: boolean) => {
    setLogisticaReversa(checked)
    if (checked) {
      // O destinatário vira o endereço de reversa do contrato, quando existir.
      if (!destinatario.nome.trim() && contractReversaDestinatario) {
        setDestinatario(cloneParty(contractReversaDestinatario))
      }
      // Se o remetente atual é apenas o padrão do contrato, ele não é o
      // cliente que postará a devolução: volte ao estado sem override.
      if (remetenteOverride && isSameParty(remetenteOverride, contractRemetente)) {
        setRemetenteOverride(null)
      }
    } else {
      setEditingRemetente(false)
      if (remetenteOverride && !remetenteOverride.nome.trim()) {
        setRemetenteOverride(null)
      }
    }
  }

  const handleSwapParties = () => {
    setRemetenteOverride(cloneParty(destinatario))
    setDestinatario(cloneParty(remetente))
  }

  // Mantém o formulário aberto enquanto o usuário edita um remetente que foi
  // expandido automaticamente por estar incompleto (evita recolher ao preencher
  // o último campo obrigatório).
  const handleRemetenteChange = (next: CorreiosParty) => {
    setEditingRemetente(true)
    setRemetenteOverride(next)
  }

  const handleLookupOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orderQuery.trim()) return
    try {
      const res = await lookupOrder(orderQuery.trim())
      if (logisticaReversa) {
        setRemetenteOverride(cloneParty(res.destinatario))
        if (!destinatario.nome.trim() && contractReversaDestinatario) {
          setDestinatario(cloneParty(contractReversaDestinatario))
        }
      } else {
        setDestinatario(cloneParty(res.destinatario))
      }
      const erpItems = res.itens_declaracao_conteudo || []
      const matchedPreset = findMatchingEmbalagemPreset(erpItems, embalagens)

      setChaveNfe(res.chave_nfe || "")
      setNumeroNf(res.numero_nota_fiscal || "")
      setItensDeclaracao(erpItems)
      if (erpItems.length > 0) {
        setItemDesc(erpItems[0].conteudo || "")
        setItemQtd(erpItems[0].quantidade || "1")
        setItemValor((erpItems[0].valor || "").replace(".", ","))
      } else {
        setItemDesc("")
        setItemQtd("1")
        setItemValor("")
      }

      if (matchedPreset) {
        applyEmbalagemPreset(matchedPreset, true)
      } else {
        setFormatoObjeto("2")
        setPesoGramas("")
        setAlturaCm("")
        setLarguraCm("")
        setComprimentoCm("")
        setDiametroCm("")
        setValorDeclarado("")
      }

      toast.success(`Pedido #${res.pedido} carregado`, {
        description: matchedPreset
          ? `Embalagem "${matchedPreset.nome}" preenchida automaticamente`
          : res.seupedido
          ? `Ref. canal: ${res.seupedido}`
          : undefined,
      })
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Pedido não encontrado no ERP.")
      toast.error("Busca no ERP", { description: msg })
    }
  }

  const handleAddItem = () => {
    if (!itemDesc.trim()) {
      toast.error("Informe a descrição do item.")
      return
    }
    const parsedValor = parseFloat((itemValor || "0").replace(",", "."))
    if (Number.isNaN(parsedValor) || parsedValor <= 0) {
      toast.error("Informe um valor unitário válido.")
      return
    }
    setItensDeclaracao((prev) => [
      ...prev,
      {
        conteudo: itemDesc.trim(),
        quantidade: String(Math.max(1, parseInt(itemQtd || "1", 10) || 1)),
        valor: parsedValor.toFixed(2),
      },
    ])
    setItemDesc("")
    setItemQtd("1")
    setItemValor("")
  }

  const handleRemoveItem = (idx: number) => {
    setItensDeclaracao((prev) => prev.filter((_, i) => i !== idx))
  }

  const handlePrintLabel = async (result: CorreiosCreateResponse & { pessoa_nome?: string }) => {
    setPdfError(null)
    try {
      await downloadCorreiosLabelPdf({
        codigo_objeto: result.codigo_objeto || undefined,
        id_prepostagem: result.codigo_objeto ? undefined : result.id,
        tipo_rotulo: "P",
        formato_rotulo: "ET",
        layout_impressao: labelLayout,
        pessoa_nome: result.pessoa_nome,
      })
    } catch (err: unknown) {
      const msg = apiErrorMessage(err, "Não foi possível gerar o PDF da etiqueta.")
      setPdfError(msg)
      toast.error("Pré-postagem criada, mas a impressão do PDF falhou", {
        description: `${msg} A pré-postagem permanece válida nos Correios.`,
      })
    }
  }

  const handleSubmit = async (andDownloadPdf: boolean) => {
    if (!cienteNaoProibido) {
      toast.error("Confirme a declaração de conteúdo permitido no fluxo postal.")
      return
    }
    if (!effectiveCodigoServico) {
      toast.error("Nenhum serviço compatível foi retornado pelo contrato ativo.", {
        description: "A gravação está bloqueada até o contrato dos Correios disponibilizar um serviço para este fluxo.",
      })
      return
    }

    const remetenteMissing = missingPartyFields(remetente, { emailRequired: logisticaReversa })
    if (remetenteMissing.length > 0) {
      toast.error("Complete os dados do remetente.", {
        description: `Campos ausentes: ${remetenteMissing.join(", ")}.`,
      })
      return
    }

    const destinatarioMissing = missingPartyFields(destinatario)
    if (destinatarioMissing.length > 0) {
      toast.error("Complete os dados do destinatário.", {
        description: `Campos ausentes: ${destinatarioMissing.join(", ")}.`,
      })
      return
    }

    const packageMissing = missingPackageDimensions({
      formato: formatoObjeto,
      alturaCm: parseInt(alturaCm, 10) || 0,
      larguraCm: parseInt(larguraCm, 10) || 0,
      comprimentoCm: parseInt(comprimentoCm, 10) || 0,
      diametroCm: parseInt(diametroCm, 10) || 0,
    })
    if (packageMissing.length > 0) {
      toast.error("Complete as dimensões da embalagem.", {
        description: `Campos ausentes: ${packageMissing.join(", ")}.`,
      })
      return
    }

    const peso = parseInt(pesoGramas, 10)
    if (!peso || peso <= 0) {
      toast.error("Informe o peso em gramas.")
      return
    }
    if (peso > 30000) {
      toast.error("O peso informado excede o limite de 30.000 g do formulário.")
      return
    }

    const valorDeclaradoNum = valorDeclarado.trim()
      ? Number(valorDeclarado.replace(",", "."))
      : 0
    if (!Number.isFinite(valorDeclaradoNum) || valorDeclaradoNum < 0) {
      toast.error("Informe um valor declarado válido (zero ou maior).")
      return
    }

    let created: CorreiosCreateResponse
    try {
      created = await createPrepostagem({
        logistica_reversa: logisticaReversa,
        codigo_servico: effectiveCodigoServico,
        remetente,
        destinatario,
        formato_objeto: formatoObjeto,
        peso_gramas: peso,
        altura_cm: formatoObjeto === "2" ? parseInt(alturaCm, 10) || 0 : undefined,
        largura_cm: formatoObjeto === "2" ? parseInt(larguraCm, 10) || 0 : undefined,
        comprimento_cm: formatoObjeto !== "1" ? parseInt(comprimentoCm, 10) || 0 : undefined,
        diametro_cm: formatoObjeto === "3" ? parseInt(diametroCm, 10) || 0 : undefined,
        solicitar_coleta: solicitarColeta,
        observacao: observacao.trim() || undefined,
        rfid_objeto: rfidObjeto.trim() || undefined,
        chave_nfe: chaveNfe.replace(/\D/g, "") || undefined,
        numero_nota_fiscal: numeroNf.replace(/\D/g, "") || undefined,
        valor_declarado: valorDeclaradoNum,
        itens_declaracao_conteudo: itensDeclaracao,
        ciente_objeto_nao_proibido: cienteNaoProibido,
        data_validade_log_reversa: logisticaReversa && dataValidadeReversa ? dataValidadeReversa : undefined,
        pedido_externo_origem: orderQuery.trim() || undefined,
      })
    } catch (err: unknown) {
      toast.error("Falha ao criar a pré-postagem nos Correios", {
        description: apiErrorMessage(err, "Nenhuma pré-postagem foi gravada. Revise os dados e tente novamente."),
      })
      return
    }

    const pessoaNome = logisticaReversa
      ? remetente.nome || destinatario.nome
      : destinatario.nome || remetente.nome
    const createdWithParty = { ...created, pessoa_nome: pessoaNome }
    setCreatedResult(createdWithParty)
    setPdfError(null)
    toast.success("Pré-postagem gravada nos Correios!", {
      description: created.codigo_objeto
        ? `Objeto: ${created.codigo_objeto}${created.eticket ? ` · e-Ticket: ${created.eticket}` : ""}`
        : undefined,
    })

    if (andDownloadPdf && (created.codigo_objeto || created.id)) {
      await handlePrintLabel(createdWithParty)
    }
  }

  const setupErrorInfo = useMemo(
    () => (setupError ? describeApiError(setupError) : null),
    [setupError],
  )

  const handleResetForm = () => {
    setCreatedResult(null)
    setPdfError(null)
    setPesoGramas("")
    setAlturaCm("")
    setLarguraCm("")
    setComprimentoCm("")
    setDiametroCm("")
    setOrderQuery("")
    setObservacao("")
    setRfidObjeto("")
    setChaveNfe("")
    setNumeroNf("")
    setValorDeclarado("")
    setItensDeclaracao([])
    setItemDesc("")
    setItemQtd("1")
    setItemValor("")
    setCodigoServico("")
    setCienteNaoProibido(false)
    setRemetenteOverride(null)
    setEditingRemetente(false)
    setDestinatario(
      logisticaReversa && contractReversaDestinatario
        ? cloneParty(contractReversaDestinatario)
        : emptyParty(),
    )
  }

  return (
    <div
      className={styles.page}
      data-aurora-full-bleed="true"
      data-size={auroraScale.size}
      style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
    >
      <header className={cn(shellStyles.coast, shellStyles.correiosCoast)}>
        <div className={shellStyles.coastVista} aria-hidden="true">
          <div
            style={{
              backgroundImage:
                "url(/aurora/paisagens/correios-claro.svg), url(/aurora/paisagens/operacoes-claro.svg)",
            }}
          />
          <div
            style={{
              backgroundImage:
                "url(/aurora/paisagens/correios-escuro.svg), url(/aurora/paisagens/operacoes-escuro.svg)",
            }}
          />
        </div>
        <div className={shellStyles.coastScrim} aria-hidden="true" />

        <div className={cn(shellStyles.coastCopy, "w-full")}>
          <div className={shellStyles.coastTitle}>
            <h1>Correios</h1>
            <span className={shellStyles.coastDivider} aria-hidden="true" />
            <Link
              href="/tarefas?tab=colaboracao&canal=operacoes"
              className={shellStyles.teamButton}
            >
              <Hash className="size-3.5" aria-hidden="true" />
              <span>operacoes</span>
            </Link>
          </div>

          <div className={shellStyles.coastTools}>
            {setup ? (
              <span
                className={cn(shellStyles.tagPill, "h-8 px-3 font-mono text-[11px]")}
                title={`Cartão ${setup.cartao_postagem || "não informado"}`}
              >
                <span className="font-sans font-medium">{setup.ambiente || "Ambiente"}</span>
                <span aria-hidden="true" className="opacity-60">
                  ·
                </span>
                <span>Contrato {setup.id_contrato || "não informado"}</span>
              </span>
            ) : null}

            <label className={cn(shellStyles.coastButton, "cursor-pointer select-none")}>
              <Switch
                id="logistica-reversa"
                checked={logisticaReversa}
                onCheckedChange={handleToggleReversa}
                className={styles.switch}
              />
              Logística reversa
            </label>

            <button type="button" onClick={handleSwapParties} className={shellStyles.coastButton}>
              <ArrowLeftRight className="size-3.5" aria-hidden="true" />
              Inverter rota
            </button>

            <button
              type="button"
              onClick={() => setPresetDialogOpen(true)}
              className={shellStyles.coastButton}
            >
              <PackagePlus className="size-3.5" aria-hidden="true" />
              {embalagensError
                ? "Embalagens indisponíveis"
                : `Produtos cadastrados (${embalagens.length})`}
            </button>
          </div>
        </div>
      </header>

      <div className={styles.body}>
        <div className={styles.tabsRow}>
          <div role="tablist" aria-label="Fluxo de pré-postagem" className={styles.tabs}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`correios-tab-${tab.id}`}
                  aria-selected={isActive}
                  aria-controls={`correios-panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(styles.tab, isActive && styles.tabActive)}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </div>

        {isSetupLoading ? (
          <div className={styles.stateBox}>
            <Spinner /> Conectando ao contrato dos Correios via ERP...
          </div>
        ) : setupError ? (
          <div role="alert" className={styles.errorBox}>
            <div className={styles.errorBoxBody}>
              <p className={styles.errorBoxTitle}>
                Não foi possível carregar a configuração dos Correios do ERP.
                Nenhum dado de contrato foi assumido.
              </p>
              {setupErrorInfo && (setupErrorInfo.status !== null || setupErrorInfo.detail) ? (
                <div className={styles.errorDetail}>
                  {setupErrorInfo.status !== null ? (
                    <p>
                      <strong>HTTP {setupErrorInfo.status}</strong>
                      {setupErrorInfo.detail
                        ? ` — ${setupErrorInfo.detail}`
                        : " — sem detalhe retornado pela API."}
                    </p>
                  ) : (
                    <p>{setupErrorInfo.detail}</p>
                  )}
                </div>
              ) : null}
              {setupErrorInfo?.status === 404 && !setupErrorInfo.detail ? (
                <p className={styles.errorFoot}>
                  Se a configuração realmente não existir no ERP, verifique a tabela{" "}
                  <code className={styles.mono}>ECOM_CORREIOSSETUP</code>.
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className={styles.outlineAction}
              onClick={() => refetchSetup()}
              disabled={isRefetchingSetup}
            >
              <RefreshCw
                className={cn("size-3.5", isRefetchingSetup && "animate-spin")}
                aria-hidden="true"
              />
              {isRefetchingSetup ? "Tentando..." : "Tentar novamente"}
            </button>
          </div>
        ) : activeTab === "lista" ? (
          <div
            key="correios-panel-lista"
            role="tabpanel"
            id="correios-panel-lista"
            aria-labelledby="correios-tab-lista"
            className={styles.tabPanel}
          >
            <div className={styles.listPanel}>
              <PrepostagensListTab />
            </div>
          </div>
        ) : (
          <div
            key="correios-panel-nova"
            role="tabpanel"
            id="correios-panel-nova"
            aria-labelledby="correios-tab-nova"
            className={styles.tabPanel}
          >
            <div className={styles.workspace}>
              <div className={styles.main}>
                {/* Confirmação de pré-postagem recém-criada */}
                {createdResult && (
                  <section className={styles.createdCard} aria-live="polite">
                    <div className={styles.createdTop}>
                      <div className={styles.createdInfo}>
                        <CheckCircle2 className={styles.createdIcon} aria-hidden="true" />
                        <div className={styles.createdText}>
                          <h2 className={styles.createdTitle}>Pré-postagem emitida com sucesso!</h2>
                          <div className={styles.createdMeta}>
                            {createdResult.codigo_objeto && (
                              <span>
                                Objeto:{" "}
                                <strong className={styles.mono}>{createdResult.codigo_objeto}</strong>
                              </span>
                            )}
                            {createdResult.eticket && (
                              <span>
                                e-Ticket:{" "}
                                <strong className={styles.mono}>{createdResult.eticket}</strong>
                              </span>
                            )}
                            {createdResult.prazo_postagem && (
                              <span>Prazo: {createdResult.prazo_postagem}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className={styles.createdActions}>
                        <button
                          type="button"
                          className={styles.primaryAction}
                          onClick={() => handlePrintLabel(createdResult)}
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                          Baixar etiqueta PDF
                        </button>
                        {itensDeclaracao.length > 0 && (
                          <button
                            type="button"
                            className={styles.outlineAction}
                            onClick={() => openCorreiosDeclaracaoHtml(createdResult.id, "A4")}
                          >
                            <FileText className="size-3.5" aria-hidden="true" />
                            Declaração de conteúdo
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.ghostAction}
                          onClick={handleResetForm}
                        >
                          Iniciar nova
                        </button>
                      </div>
                    </div>

                    {pdfError && (
                      <div role="alert" className={styles.errorInline}>
                        <AlertTriangle className="size-3.5" aria-hidden="true" />
                        <div className={styles.errorBody}>
                          <p>
                            <strong>A etiqueta foi criada, mas o PDF não foi impresso</strong>
                          </p>
                          <p>{pdfError}</p>
                          <p>
                            O objeto{" "}
                            <span className={styles.mono}>
                              {createdResult.codigo_objeto || createdResult.id}
                            </span>{" "}
                            segue válido nos Correios. Tente apenas reimprimir o PDF.
                          </p>
                          <button
                            type="button"
                            className={styles.outlineAction}
                            onClick={() => handlePrintLabel(createdResult)}
                          >
                            <RefreshCw className="size-3.5" aria-hidden="true" />
                            Tentar imprimir novamente
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {(setup &&
                  (!contractRemetente || (logisticaReversa && !contractReversaDestinatario))) && (
                  <div role="status" className={styles.notice}>
                    <AlertTriangle className="size-4" aria-hidden="true" />
                    <div>
                      <strong>Configuração de partes incompleta no contrato ativo</strong>
                      <p>
                        {!contractRemetente
                          ? "O contrato não retornou um remetente padrão. Preencha os campos manualmente e revise antes de gravar."
                          : "O contrato não retornou um destinatário padrão de logística reversa. Informe o destino manualmente."}{" "}
                        Nenhum nome ou endereço de exemplo foi preenchido.
                      </p>
                    </div>
                  </div>
                )}

                {/* Faixa inline de importação do ERP */}
                <section className={styles.erpBar} aria-label="Importar pedido do ERP">
                  <div className={styles.erpHeading}>
                    <h2 className={styles.erpTitle}>Importar pedido do ERP</h2>
                    <span className={styles.erpHint}>
                      Destinatário, itens e embalagem sugerida
                    </span>
                  </div>
                  <form onSubmit={handleLookupOrder} className={styles.erpForm}>
                    <div className={styles.searchField}>
                      <Search className={styles.searchIcon} aria-hidden="true" />
                      <Input
                        value={orderQuery}
                        onChange={(e) => setOrderQuery(e.target.value)}
                        placeholder="Importar pedido do ERP (nº pedido ou marketplace)..."
                        className={cn(styles.field, styles.searchInput)}
                        aria-label="Número do pedido ou referência do marketplace"
                      />
                    </div>
                    <button
                      type="submit"
                      className={styles.tintButton}
                      disabled={isLookingUpOrder}
                    >
                      {isLookingUpOrder ? <Spinner size="sm" variant="current" /> : null}
                      Carregar ERP
                    </button>
                  </form>
                </section>

                {/* Remetente inteligente */}
                <section
                  className={cn(styles.section, styles.sectionFirst)}
                  aria-label="Remetente"
                >
                  {showRemetenteForm ? (
                    <>
                      <PartyFormCard
                        title="Remetente"
                        subtitle={
                          logisticaReversa
                            ? "Cliente que postará o objeto de retorno (e-mail obrigatório)"
                            : "Origem da postagem"
                        }
                        party={remetente}
                        onChange={handleRemetenteChange}
                        emailRequired={logisticaReversa}
                        presets={[
                          ...partyPresets("remetente", handleRemetenteChange),
                          ...(contractRemetente && !logisticaReversa
                            ? [{
                                id: "contract-remetente",
                                label: "Padrão do contrato",
                                onSelect: () => setRemetenteOverride(cloneParty(contractRemetente)),
                              }]
                            : []),
                        ]}
                      />
                      {editingRemetente && remetenteComplete && !logisticaReversa ? (
                        <div className={styles.partyFoot}>
                          <button
                            type="button"
                            className={styles.ghostAction}
                            onClick={() => setEditingRemetente(false)}
                          >
                            Recolher remetente
                          </button>
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className={styles.originSummary}>
                      <div className={styles.originLine}>
                        <span className={styles.originLabel}>Origem</span>
                        <span className={styles.originSep} aria-hidden="true">
                          ·
                        </span>
                        <strong>{remetente.nome}</strong>
                        <span className={styles.originSep} aria-hidden="true">
                          ·
                        </span>
                        <span>{formatPartyLocation(remetente)}</span>
                        <span className={styles.originSep} aria-hidden="true">
                          ·
                        </span>
                        <span className={cn(styles.mono, styles.originCep)}>
                          CEP {formatCep(remetente.endereco.cep)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className={styles.ghostAction}
                        onClick={() => setEditingRemetente(true)}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Editar remetente
                      </button>
                    </div>
                  )}
                </section>

                {/* Destinatário */}
                <section className={styles.section} aria-label="Destinatário">
                  <PartyFormCard
                    title="Destinatário"
                    subtitle={
                      logisticaReversa
                        ? "Empresa que receberá a devolução"
                        : "Cliente / destino da encomenda"
                    }
                    party={destinatario}
                    onChange={setDestinatario}
                    presets={[
                      ...partyPresets("destinatario", setDestinatario),
                      ...(contractReversaDestinatario && logisticaReversa
                        ? [{
                            id: "contract-reversa",
                            label: "Destino da reversa",
                            onSelect: () => setDestinatario(cloneParty(contractReversaDestinatario)),
                          }]
                        : []),
                    ]}
                  />
                </section>

                {/* Embalagem & Dimensões */}
                <section className={styles.section} aria-label="Embalagem e dimensões">
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>
                      <Package className="size-4" aria-hidden="true" />
                      Embalagem & dimensões
                    </h2>
                  </div>
                  <div className={styles.formStack}>
                    {embalagensError && (
                      <p role="status" className={styles.inlineWarning}>
                        Não foi possível carregar as embalagens cadastradas. A lista não está sendo
                        tratada como vazia: preencha as dimensões manualmente e confira antes de
                        gravar.
                      </p>
                    )}

                    <div
                      className={styles.segmented}
                      role="group"
                      aria-label="Formato do objeto"
                    >
                      {[
                        { id: "1" as const, label: "Envelope" },
                        { id: "2" as const, label: "Pacote / Caixa" },
                        { id: "3" as const, label: "Cilindro / Rolo" },
                      ].map((fmt) => {
                        const isActive = formatoObjeto === fmt.id
                        return (
                          <button
                            key={fmt.id}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() => setFormatoObjeto(fmt.id)}
                            className={cn(styles.segment, isActive && styles.segmentActive)}
                          >
                            {fmt.label}
                          </button>
                        )
                      })}
                    </div>

                    <div className={styles.dimensionsGrid}>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Altura (cm) *</Label>
                        <Input
                          type="number"
                          min={1}
                          disabled={formatoObjeto !== "2"}
                          value={alturaCm}
                          onChange={(e) => setAlturaCm(e.target.value)}
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Largura (cm) *</Label>
                        <Input
                          type="number"
                          min={1}
                          disabled={formatoObjeto !== "2"}
                          value={larguraCm}
                          onChange={(e) => setLarguraCm(e.target.value)}
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Comprimento (cm) *</Label>
                        <Input
                          type="number"
                          min={1}
                          disabled={formatoObjeto === "1"}
                          value={comprimentoCm}
                          onChange={(e) => setComprimentoCm(e.target.value)}
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Diâmetro (cm)</Label>
                        <Input
                          type="number"
                          min={0}
                          disabled={formatoObjeto !== "3"}
                          value={diametroCm}
                          onChange={(e) => setDiametroCm(e.target.value)}
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Peso (g) *</Label>
                        <Input
                          type="number"
                          min={1}
                          max={30000}
                          value={pesoGramas}
                          onChange={(e) => setPesoGramas(e.target.value)}
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Serviço, Coleta & Rótulo */}
                <section className={styles.section} aria-label="Serviço, coleta e rótulo">
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>Serviço, coleta & rótulo</h2>
                  </div>
                  <div className={styles.formStack}>
                    <div className={styles.fieldGroup}>
                      <Label className={styles.label}>Serviço do contrato *</Label>
                      <Select
                        value={effectiveCodigoServico}
                        onValueChange={setCodigoServico}
                        disabled={filteredServices.length === 0}
                      >
                        <SelectTrigger className={cn(styles.field, styles.selectTrigger)}>
                          <SelectValue placeholder="Escolha um serviço" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredServices.map((srv) => (
                            <SelectItem key={srv.codigo} value={srv.codigo}>
                              {srv.codigo} — {srv.descricao}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {filteredServices.length === 0 && (
                        <p role="status" className={styles.inlineWarning}>
                          Nenhum serviço {logisticaReversa ? "de logística reversa" : "de postagem"}{" "}
                          foi retornado pelo contrato ativo. A gravação está bloqueada até o
                          contrato ser corrigido.
                        </p>
                      )}
                    </div>

                    <div className={styles.collectionGrid}>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Coleta</Label>
                        <div
                          role="group"
                          aria-label="Coleta"
                          className={cn(styles.segmented, styles.segmentedFull)}
                        >
                          <button
                            type="button"
                            aria-pressed={!solicitarColeta}
                            onClick={() => setSolicitarColeta(false)}
                            className={cn(styles.segment, !solicitarColeta && styles.segmentActive)}
                          >
                            Sem Coleta
                          </button>
                          <button
                            type="button"
                            aria-pressed={solicitarColeta}
                            onClick={() => setSolicitarColeta(true)}
                            className={cn(styles.segment, solicitarColeta && styles.segmentActive)}
                          >
                            Com Coleta
                          </button>
                        </div>
                      </div>

                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Formato da etiqueta PDF</Label>
                        <Select
                          value={labelLayout}
                          onValueChange={(v) => setLabelLayout(v as "PADRAO" | "LINEAR_100_150")}
                        >
                          <SelectTrigger className={cn(styles.field, styles.selectTrigger)}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="PADRAO">Padrão (A4)</SelectItem>
                            <SelectItem value="LINEAR_100_150">Térmica 100 × 150 mm</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {logisticaReversa && (
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Validade da autorização (opcional)</Label>
                        <Input
                          type="date"
                          value={dataValidadeReversa}
                          onChange={(e) => setDataValidadeReversa(e.target.value)}
                          className={styles.field}
                        />
                      </div>
                    )}
                  </div>
                </section>

                {/* Dados Complementares, Fiscais & Declaração de Conteúdo */}
                <section
                  className={styles.section}
                  aria-label="Declaração de conteúdo e dados fiscais"
                >
                  <div className={styles.sectionHead}>
                    <h2 className={styles.sectionTitle}>
                      Declaração de conteúdo & dados fiscais
                    </h2>
                  </div>
                  <div className={styles.formStack}>
                    <div className={styles.complementGrid}>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Observação (máx. 50 caracteres)</Label>
                        <Input
                          value={observacao}
                          maxLength={50}
                          onChange={(e) => setObservacao(e.target.value)}
                          placeholder="Referência interna, pedido ou instrução"
                          className={styles.field}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>RFID do objeto (SSCC)</Label>
                        <Input
                          value={rfidObjeto}
                          maxLength={30}
                          onChange={(e) => setRfidObjeto(e.target.value)}
                          placeholder="Opcional"
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Valor Declarado / Seguro (R$)</Label>
                        <Input
                          value={valorDeclarado}
                          onChange={(e) => setValorDeclarado(e.target.value)}
                          placeholder="0,00"
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                    </div>

                    <div className={styles.fiscalGrid}>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Chave da NF-e ou DC-e (44 dígitos)</Label>
                        <Input
                          value={chaveNfe}
                          maxLength={44}
                          onChange={(e) => setChaveNfe(e.target.value.replace(/\D/g, ""))}
                          placeholder="4226..."
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                      <div className={styles.fieldGroup}>
                        <Label className={styles.label}>Número da NF-e ou DC-e</Label>
                        <Input
                          value={numeroNf}
                          maxLength={12}
                          onChange={(e) => setNumeroNf(e.target.value.replace(/\D/g, ""))}
                          placeholder="Ex.: 79512"
                          className={cn(styles.field, styles.mono)}
                        />
                      </div>
                    </div>

                    <div className={styles.itemsBlock}>
                      <h3 className={styles.subTitle}>Itens da declaração de conteúdo</h3>
                      <div className={styles.addItemGrid}>
                        <div className={styles.fieldGroup}>
                          <Label className={styles.label}>Descrição</Label>
                          <Input
                            value={itemDesc}
                            maxLength={60}
                            onChange={(e) => setItemDesc(e.target.value)}
                            placeholder="Ex.: Air Fryer 2.5L"
                            className={styles.field}
                          />
                        </div>
                        <div className={styles.fieldGroup}>
                          <Label className={styles.label}>Quantidade</Label>
                          <Input
                            type="number"
                            min={1}
                            value={itemQtd}
                            onChange={(e) => setItemQtd(e.target.value)}
                            className={cn(styles.field, styles.mono)}
                          />
                        </div>
                        <div className={styles.fieldGroup}>
                          <Label className={styles.label}>Valor unitário (R$)</Label>
                          <Input
                            value={itemValor}
                            onChange={(e) => setItemValor(e.target.value)}
                            placeholder="150,00"
                            className={cn(styles.field, styles.mono)}
                          />
                        </div>
                        <button
                          type="button"
                          className={styles.outlineAction}
                          onClick={handleAddItem}
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                          Adicionar
                        </button>
                      </div>

                      {itensDeclaracao.length > 0 && (
                        <div className={styles.itemsTableWrap}>
                          <table className={styles.itemsTable}>
                            <caption className="sr-only">
                              Itens da declaração de conteúdo adicionados
                            </caption>
                            <thead>
                              <tr>
                                <th scope="col">Descrição</th>
                                <th scope="col" className={styles.itemsNum}>
                                  Quantidade
                                </th>
                                <th scope="col" className={styles.itemsMoney}>
                                  Valor unitário
                                </th>
                                <th scope="col" className={styles.itemsAction}>
                                  <span className="sr-only">Remover</span>
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {itensDeclaracao.map((it, idx) => (
                                <tr key={idx}>
                                  <td>{it.conteudo}</td>
                                  <td className={cn(styles.itemsNum, styles.mono)}>
                                    {it.quantidade}
                                  </td>
                                  <td className={cn(styles.itemsMoney, styles.mono)}>
                                    R$ {it.valor}
                                  </td>
                                  <td className={styles.itemsAction}>
                                    <button
                                      type="button"
                                      className={styles.iconButton}
                                      onClick={() => handleRemoveItem(idx)}
                                      aria-label={`Remover ${it.conteudo}`}
                                    >
                                      <Trash2 className="size-3.5" aria-hidden="true" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <label className={styles.consentRow}>
                      <Checkbox
                        checked={cienteNaoProibido}
                        onCheckedChange={(val) => setCienteNaoProibido(Boolean(val))}
                        className={styles.checkbox}
                      />
                      <span>Declaro que o objeto não contém material proibido no fluxo postal.</span>
                    </label>
                  </div>
                </section>
              </div>

              <aside className={styles.side} aria-label="Resumo da pré-postagem">
                <section className={styles.sideSection}>
                  <div className={styles.sideHead}>
                    <h2 className={styles.sideTitle}>Rota da postagem</h2>
                    <span className={styles.modePill}>
                      {logisticaReversa ? "Logística reversa" : "Postagem direta"}
                    </span>
                  </div>
                  <div
                    className={styles.laneBox}
                    role="group"
                    aria-label={
                      logisticaReversa
                        ? "Rota: cliente para depósito via Correios"
                        : "Rota: depósito para cliente via Correios"
                    }
                  >
                    {routeNodes.map((node, index) => (
                      <React.Fragment key={`${node.label}-${index}`}>
                        {index > 0 && <span className={styles.laneLink} aria-hidden="true" />}
                        <div
                          className={cn(
                            styles.laneNode,
                            node.active && styles.laneNodeActive,
                          )}
                        >
                          <span className={styles.laneDot} aria-hidden="true" />
                          <span className={styles.laneLabel}>{node.label}</span>
                          <span className={styles.laneSub}>{node.sub}</span>
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                </section>

                <section className={cn(styles.sideSection, styles.sideDivider)}>
                  <h2 className={styles.sideTitle}>Prévia da etiqueta</h2>
                  <div className={styles.labelPreview}>
                    <div className={styles.labelTop}>
                      <span className={styles.labelEyebrow}>Pré-postagem</span>
                      <span className={styles.labelService} title={serviceSummary}>
                        {selectedService
                          ? `${selectedService.codigo} · ${selectedService.descricao}`
                          : "Serviço não definido"}
                      </span>
                    </div>
                    <div className={styles.labelRoute}>
                      <div className={styles.labelParty}>
                        <span className={styles.labelTag}>De</span>
                        <strong title={remetente.nome || undefined}>
                          {remetente.nome || "Remetente"}
                        </strong>
                        <span>{formatPartyLocation(remetente)}</span>
                      </div>
                      <ArrowRight className={cn(styles.labelArrow, "size-3.5")} aria-hidden="true" />
                      <div className={cn(styles.labelParty, styles.labelPartyRight)}>
                        <span className={styles.labelTag}>Para</span>
                        <strong title={destinatario.nome || undefined}>
                          {destinatario.nome || "Destinatário"}
                        </strong>
                        <span>{formatPartyLocation(destinatario)}</span>
                      </div>
                    </div>
                    <div className={styles.labelMeta}>
                      <div>
                        <span>CEP destino</span>
                        <strong className={styles.mono}>
                          {formatCep(destinatario.endereco.cep)}
                        </strong>
                      </div>
                      <div>
                        <span>Peso</span>
                        <strong className={styles.mono}>{weightSummary}</strong>
                      </div>
                      <div>
                        <span>Dimensões</span>
                        <strong className={styles.mono} title={dimensionsSummary}>
                          {dimensionsSummary}
                        </strong>
                      </div>
                    </div>
                    <div className={styles.barcode} aria-hidden="true" />
                  </div>
                </section>

                <section className={cn(styles.sideSection, styles.sideDivider)}>
                  <h2 className={styles.sideTitle}>Resumo & ação</h2>
                  <dl className={styles.summaryList}>
                    <div className={styles.summaryRow}>
                      <dt>Serviço</dt>
                      <dd>{serviceSummary}</dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>Coleta</dt>
                      <dd>{solicitarColeta ? "Com coleta" : "Sem coleta"}</dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>Rótulo</dt>
                      <dd>
                        {labelLayout === "PADRAO" ? "Padrão (A4)" : "Térmica 100 × 150 mm"}
                      </dd>
                    </div>
                  </dl>
                  <div className={styles.sideActions}>
                    <button
                      type="button"
                      className={styles.primaryAction}
                      disabled={isCreating || filteredServices.length === 0}
                      onClick={() => handleSubmit(true)}
                    >
                      {isCreating ? <Spinner size="sm" variant="current" /> : null}
                      <span>Gerar pré-postagem →</span>
                    </button>
                    <button
                      type="button"
                      className={styles.outlineAction}
                      disabled={isCreating || filteredServices.length === 0}
                      onClick={() => handleSubmit(false)}
                    >
                      {isCreating ? "Gravando..." : "Gravar sem baixar etiqueta"}
                    </button>
                    <button
                      type="button"
                      className={styles.ghostAction}
                      onClick={handleResetForm}
                    >
                      Limpar formulário
                    </button>
                  </div>
                </section>
              </aside>
            </div>
          </div>
        )}
      </div>

      <PackagingPresetDialog
        open={presetDialogOpen}
        onOpenChange={setPresetDialogOpen}
        presets={embalagens}
        onSelectCreated={applyEmbalagemPreset}
      />
    </div>
  )
}
