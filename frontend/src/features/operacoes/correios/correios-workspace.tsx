"use client"

import React, { useMemo, useState } from "react"
import {
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileText,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import { PageHeader, PageShell } from "@/components/layout/page"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { UnderlineTabs } from "@/components/ui/tabs"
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
import { PartyFormCard } from "./party-form-card"
import { PrepostagensListTab } from "./prepostagens-list-tab"
import { findMatchingEmbalagemPreset } from "./preset-matcher"

const DEFAULT_REMETENTE_EMAIL = "atendimento@novoon.com.br"

function emptyParty(email: string = ""): CorreiosParty {
  return {
    nome: "",
    cpf_cnpj: "",
    email,
    ddd_celular: "",
    celular: "",
    endereco: {
      cep: "",
      logradouro: "",
      numero: "",
      complemento: "",
      bairro: "",
      cidade: "",
      uf: "",
      pais: "Brasil",
    },
  }
}

function buildLisaLogParty(email: string = ""): CorreiosParty {
  return {
    nome: "LISA LOG",
    cpf_cnpj: "08248539000842",
    email,
    ddd_celular: "",
    celular: "",
    endereco: {
      cep: "88316300",
      logradouro: "Rod Dep. Antonio Heil",
      numero: "1001",
      complemento: "Cond AMP Armz G3, LISA LOG.",
      bairro: "Itaipava",
      cidade: "Itajaí",
      uf: "SC",
      pais: "Brasil",
    },
  }
}

function buildAssistenciaParty(): CorreiosParty {
  return {
    nome: "SB ASSISTENCIA TECNICA",
    cpf_cnpj: "26096616000100",
    email: "",
    ddd_celular: "",
    celular: "",
    endereco: {
      cep: "41825906",
      logradouro: "Avenida ACM",
      numero: "1034",
      complemento: "PITUBA PARQUE CENTER SL 256 A",
      bairro: "Itaigara",
      cidade: "Salvador",
      uf: "BA",
      pais: "Brasil",
    },
  }
}

export default function CorreiosWorkspace() {
  const [activeTab, setActiveTab] = useState<"nova" | "lista">("nova")
  const { data: setup, isLoading: isSetupLoading, error: setupError } = useCorreiosSetup()
  const { data: embalagens = [] } = useCorreiosEmbalagens()
  const { mutateAsync: createPrepostagem, isPending: isCreating } = useCreateCorreiosPrepostagem()
  const { mutateAsync: lookupOrder, isPending: isLookingUpOrder } = useLookupErpOrderForCorreios()

  // Packaging presets dialog
  const [presetDialogOpen, setPresetDialogOpen] = useState(false)

  // Order lookup
  const [orderQuery, setOrderQuery] = useState("")

  // Form state
  const [logisticaReversa, setLogisticaReversa] = useState(false)
  const [remetenteOverride, setRemetente] = useState<CorreiosParty | null>(null)
  const [destinatario, setDestinatario] = useState<CorreiosParty>(emptyParty)
  const [formatoObjeto, setFormatoObjeto] = useState<"1" | "2" | "3">("2")
  const [pesoGramas, setPesoGramas] = useState("")
  const [alturaCm, setAlturaCm] = useState("")
  const [larguraCm, setLarguraCm] = useState("")
  const [comprimentoCm, setComprimentoCm] = useState("")
  const [diametroCm, setDiametroCm] = useState("")
  const [codigoServico, setCodigoServico] = useState("03298")
  const [solicitarColeta, setSolicitarColeta] = useState(false)
  const [observacao, setObservacao] = useState("")
  const [rfidObjeto, setRfidObjeto] = useState("")
  const [chaveNfe, setChaveNfe] = useState("")
  const [numeroNf, setNumeroNf] = useState("")
  const [valorDeclarado, setValorDeclarado] = useState("")
  const [dataValidadeReversa, setDataValidadeReversa] = useState("")
  const [cienteNaoProibido, setCienteNaoProibido] = useState(true)

  // Content declaration items
  const [itensDeclaracao, setItensDeclaracao] = useState<CorreiosContentItem[]>([])
  const [itemDesc, setItemDesc] = useState("")
  const [itemQtd, setItemQtd] = useState("1")
  const [itemValor, setItemValor] = useState("")

  // Last created result
  const [createdResult, setCreatedResult] = useState<(CorreiosCreateResponse & { pessoa_nome?: string }) | null>(null)
  const [labelLayout, setLabelLayout] = useState<"PADRAO" | "LINEAR_100_150">("PADRAO")

  const lisaLogParty = useMemo(() => buildLisaLogParty(DEFAULT_REMETENTE_EMAIL), [])
  const assistenciaParty = useMemo(() => buildAssistenciaParty(), [])

  const remetente =
    remetenteOverride ?? (!logisticaReversa ? lisaLogParty : emptyParty(DEFAULT_REMETENTE_EMAIL))

  const filteredServices = useMemo(() => {
    const all = setup?.servicos || []
    const subset = all.filter((s) => s.is_reversa === logisticaReversa)
    return subset.length > 0 ? subset : all
  }, [setup, logisticaReversa])

  const effectiveCodigoServico = useMemo(() => {
    if (filteredServices.some((s) => s.codigo === codigoServico)) return codigoServico
    const preferred = logisticaReversa
      ? filteredServices.find((s) => s.codigo === "03301") || filteredServices[0]
      : filteredServices.find((s) => s.codigo === "03298") || filteredServices[0]
    return preferred?.codigo || codigoServico
  }, [filteredServices, codigoServico, logisticaReversa])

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
      if (!destinatario.nome) {
        setDestinatario(lisaLogParty)
      }
      if (remetente.nome === "LISA LOG" || remetente.nome === "SB ASSISTENCIA TECNICA") {
        setDestinatario(remetente)
        setRemetente(emptyParty(DEFAULT_REMETENTE_EMAIL))
      }
    } else if (!remetente.nome) {
      setRemetente(lisaLogParty)
    }
  }

  const handleSwapParties = () => {
    setRemetente({ ...destinatario, email: DEFAULT_REMETENTE_EMAIL })
    setDestinatario(remetente)
  }

  const handleLookupOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!orderQuery.trim()) return
    try {
      const res = await lookupOrder(orderQuery.trim())
      if (logisticaReversa) {
        setRemetente({ ...res.destinatario, email: DEFAULT_REMETENTE_EMAIL })
        if (!destinatario.nome) setDestinatario(lisaLogParty)
      } else {
        setDestinatario(res.destinatario)
        if (!remetente.nome) setRemetente(lisaLogParty)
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

  const handleSubmit = async (andDownloadPdf: boolean) => {
    if (!cienteNaoProibido) {
      toast.error("Confirme a declaração de conteúdo permitido no fluxo postal.")
      return
    }
    const peso = parseInt(pesoGramas, 10)
    if (!peso || peso <= 0) {
      toast.error("Informe o peso em gramas.")
      return
    }

    try {
      const created = await createPrepostagem({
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
        valor_declarado: valorDeclarado ? parseFloat(valorDeclarado.replace(",", ".")) || 0 : 0,
        itens_declaracao_conteudo: itensDeclaracao,
        ciente_objeto_nao_proibido: cienteNaoProibido,
        data_validade_log_reversa: logisticaReversa && dataValidadeReversa ? dataValidadeReversa : undefined,
        pedido_externo_origem: orderQuery.trim() || undefined,
      })

      const pessoaNome = logisticaReversa
        ? remetente.nome || destinatario.nome
        : destinatario.nome || remetente.nome
      setCreatedResult({ ...created, pessoa_nome: pessoaNome })
      toast.success("Pré-postagem gravada nos Correios!", {
        description: created.codigo_objeto
          ? `Objeto: ${created.codigo_objeto}${created.eticket ? ` · e-Ticket: ${created.eticket}` : ""}`
          : undefined,
      })

      if (andDownloadPdf && (created.codigo_objeto || created.id)) {
        await downloadCorreiosLabelPdf({
          codigo_objeto: created.codigo_objeto || undefined,
          id_prepostagem: created.codigo_objeto ? undefined : created.id,
          tipo_rotulo: "P",
          formato_rotulo: "ET",
          layout_impressao: labelLayout,
          pessoa_nome: pessoaNome,
        })
      }
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err instanceof Error ? err.message : "Erro ao gerar pré-postagem.")
      toast.error("Falha nos Correios", { description: msg })
    }
  }

  const handleResetForm = () => {
    setCreatedResult(null)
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
    if (logisticaReversa) {
      setRemetente(emptyParty(DEFAULT_REMETENTE_EMAIL))
      setDestinatario(lisaLogParty)
    } else {
      setRemetente(null)
      setDestinatario(emptyParty())
    }
  }

  return (
    <PageShell>
      <PageHeader
        title="Correios & Pré-Postagem"
        subtitle="Emissão de pré-postagens a faturar, logística reversa, rótulos PDF e rastreamento oficial via CWS."
        actions={
          setup ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="emerald" size="xs">
                {setup.ambiente}
              </Badge>
              <Badge variant="zinc" size="xs" className="font-mono">
                Contrato {setup.id_contrato}
              </Badge>
              <Badge variant="zinc" size="xs" className="font-mono">
                Cartão {setup.cartao_postagem}
              </Badge>
            </div>
          ) : null
        }
      />

      <UnderlineTabs
        activeTab={activeTab}
        onTabChange={(v) => setActiveTab(v as "nova" | "lista")}
        tabs={[
          { id: "nova", label: "Gerar pré-postagem a faturar" },
          { id: "lista", label: "Pré-postagens & Etiquetas" },
        ]}
      />

      {isSetupLoading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Spinner /> Conectando ao contrato dos Correios via ERP...
        </div>
      ) : setupError ? (
        <Card className="p-6 border-rose-500/30 bg-rose-500/5 text-xs text-rose-600">
          Não foi possível carregar a configuração dos Correios do ERP (tabela <code>ECOM_CORREIOSSETUP</code>).
        </Card>
      ) : activeTab === "lista" ? (
        <PrepostagensListTab />
      ) : (
        <div className="space-y-4">
          {/* Barra superior: Logística Reversa + Busca Pedido ERP */}
          <Card className="p-4 border-border/80">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2.5">
                  <Switch
                    id="logistica-reversa"
                    checked={logisticaReversa}
                    onCheckedChange={handleToggleReversa}
                  />
                  <Label htmlFor="logistica-reversa" className="text-xs font-medium cursor-pointer">
                    Logística Reversa
                  </Label>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSwapParties}
                  className="h-8 text-xs gap-1.5"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  Inverter Remetente ↔ Destinatário
                </Button>
              </div>

              <form onSubmit={handleLookupOrder} className="flex items-center gap-2 w-full lg:w-auto">
                <div className="relative flex-1 lg:w-72">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                    placeholder="Importar pedido do ERP (nº pedido ou marketplace)..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <Button type="submit" variant="secondary" size="sm" disabled={isLookingUpOrder} className="h-8 text-xs">
                  {isLookingUpOrder ? <Spinner className="w-3.5 h-3.5" /> : "Carregar ERP"}
                </Button>
              </form>
            </div>
          </Card>

          {/* Confirmação de pré-postagem recém-criada */}
          {createdResult && (
            <Card className="border-emerald-500/40 bg-emerald-500/5 p-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-sm text-foreground">
                      Pré-postagem emitida com sucesso!
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                      {createdResult.codigo_objeto && (
                        <span>
                          Objeto: <strong className="font-mono text-foreground">{createdResult.codigo_objeto}</strong>
                        </span>
                      )}
                      {createdResult.eticket && (
                        <span>
                          · e-Ticket: <strong className="font-mono text-amber-600">{createdResult.eticket}</strong>
                        </span>
                      )}
                      {createdResult.prazo_postagem && <span>· Prazo: {createdResult.prazo_postagem}</span>}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      downloadCorreiosLabelPdf({
                        codigo_objeto: createdResult.codigo_objeto || undefined,
                        id_prepostagem: createdResult.codigo_objeto ? undefined : createdResult.id,
                        tipo_rotulo: "P",
                        formato_rotulo: "ET",
                        layout_impressao: labelLayout,
                        pessoa_nome: createdResult.pessoa_nome,
                      })
                    }
                    className="h-8 text-xs gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar Etiqueta PDF
                  </Button>
                  {itensDeclaracao.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openCorreiosDeclaracaoHtml(createdResult.id, "A4")}
                      className="h-8 text-xs gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Declaração de Conteúdo
                    </Button>
                  )}
                  <Button type="button" variant="ghost" size="sm" onClick={handleResetForm} className="h-8 text-xs">
                    Iniciar nova
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Remetente & Destinatário */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <PartyFormCard
              title="Remetente"
              subtitle={
                logisticaReversa
                  ? "Cliente que postará o objeto de retorno (e-mail obrigatório)"
                  : "Origem da postagem"
              }
              party={remetente}
              onChange={setRemetente}
              emailRequired={logisticaReversa}
              presets={[
                { id: "lisalog", label: "LisaLog", onSelect: () => setRemetente({ ...lisaLogParty, email: DEFAULT_REMETENTE_EMAIL }) },
                { id: "assistencia", label: "Assistência Técnica", onSelect: () => setRemetente({ ...assistenciaParty, email: DEFAULT_REMETENTE_EMAIL }) },
              ]}
            />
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
                { id: "lisalog", label: "LisaLog", onSelect: () => setDestinatario(lisaLogParty) },
                { id: "assistencia", label: "Assistência Técnica", onSelect: () => setDestinatario(assistenciaParty) },
              ]}
            />
          </div>

          {/* Embalagem, Serviço e Coleta */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 border-border/80 shadow-xs">
              <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-muted-foreground" />
                  Embalagem & Dimensões
                </CardTitle>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPresetDialogOpen(true)}
                  className="h-7 text-xs gap-1.5 shrink-0"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  Produtos cadastrados ({embalagens.length})
                </Button>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "1" as const, label: "Envelope" },
                    { id: "2" as const, label: "Pacote / Caixa" },
                    { id: "3" as const, label: "Cilindro / Rolo" },
                  ].map((fmt) => (
                    <Button
                      key={fmt.id}
                      type="button"
                      variant={formatoObjeto === fmt.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFormatoObjeto(fmt.id)}
                      className="h-8 text-xs"
                    >
                      {fmt.label}
                    </Button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Altura (cm) *</Label>
                    <Input
                      type="number"
                      min={1}
                      disabled={formatoObjeto !== "2"}
                      value={alturaCm}
                      onChange={(e) => setAlturaCm(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Largura (cm) *</Label>
                    <Input
                      type="number"
                      min={1}
                      disabled={formatoObjeto !== "2"}
                      value={larguraCm}
                      onChange={(e) => setLarguraCm(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Comprimento (cm) *</Label>
                    <Input
                      type="number"
                      min={1}
                      disabled={formatoObjeto === "1"}
                      value={comprimentoCm}
                      onChange={(e) => setComprimentoCm(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Diâmetro (cm)</Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={formatoObjeto !== "3"}
                      value={diametroCm}
                      onChange={(e) => setDiametroCm(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <Label className="text-[11px] font-medium">Peso (g) *</Label>
                    <Input
                      type="number"
                      min={1}
                      max={30000}
                      value={pesoGramas}
                      onChange={(e) => setPesoGramas(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5 border-border/80 shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Serviço, Coleta & Rótulo</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="space-y-1">
                  <Label className="text-[11px] font-medium">Serviço do contrato *</Label>
                  <Select value={effectiveCodigoServico} onValueChange={setCodigoServico}>
                    <SelectTrigger className="h-8 text-xs">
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
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Coleta</Label>
                    <div className="flex items-center gap-2 h-8">
                      <Button
                        type="button"
                        size="sm"
                        variant={!solicitarColeta ? "default" : "outline"}
                        onClick={() => setSolicitarColeta(false)}
                        className="h-8 flex-1 text-xs"
                      >
                        Sem Coleta
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={solicitarColeta ? "default" : "outline"}
                        onClick={() => setSolicitarColeta(true)}
                        className="h-8 flex-1 text-xs"
                      >
                        Com Coleta
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Formato da etiqueta PDF</Label>
                    <Select
                      value={labelLayout}
                      onValueChange={(v) => setLabelLayout(v as "PADRAO" | "LINEAR_100_150")}
                    >
                      <SelectTrigger className="h-8 text-xs">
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
                  <div className="space-y-1">
                    <Label className="text-[11px] font-medium">Validade da autorização (opcional)</Label>
                    <Input
                      type="date"
                      value={dataValidadeReversa}
                      onChange={(e) => setDataValidadeReversa(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Dados Complementares & Fiscais + Declaração de Conteúdo */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Dados Complementares, Fiscais & Declaração de Conteúdo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="md:col-span-5 space-y-1">
                  <Label className="text-[11px] font-medium">Observação (máx. 50 caracteres)</Label>
                  <Input
                    value={observacao}
                    maxLength={50}
                    onChange={(e) => setObservacao(e.target.value)}
                    placeholder="Referência interna, pedido ou instrução"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <Label className="text-[11px] font-medium">RFID do objeto (SSCC)</Label>
                  <Input
                    value={rfidObjeto}
                    maxLength={30}
                    onChange={(e) => setRfidObjeto(e.target.value)}
                    placeholder="Opcional"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="md:col-span-3 space-y-1">
                  <Label className="text-[11px] font-medium">Valor Declarado / Seguro (R$)</Label>
                  <Input
                    value={valorDeclarado}
                    onChange={(e) => setValorDeclarado(e.target.value)}
                    placeholder="0,00"
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-2 border-t border-border/50">
                <div className="md:col-span-8 space-y-1">
                  <Label className="text-[11px] font-medium">Chave da NF-e ou DC-e (44 dígitos)</Label>
                  <Input
                    value={chaveNfe}
                    maxLength={44}
                    onChange={(e) => setChaveNfe(e.target.value.replace(/\D/g, ""))}
                    placeholder="4226..."
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="md:col-span-4 space-y-1">
                  <Label className="text-[11px] font-medium">Número da NF-e ou DC-e</Label>
                  <Input
                    value={numeroNf}
                    maxLength={12}
                    onChange={(e) => setNumeroNf(e.target.value.replace(/\D/g, ""))}
                    placeholder="Ex.: 79512"
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Itens da Declaração de Conteúdo */}
              <div className="space-y-2.5 pt-2 border-t border-border/50">
                <Label className="text-xs font-semibold block">Declaração de Conteúdo</Label>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-6 space-y-1">
                    <Label className="text-[11px]">Descrição</Label>
                    <Input
                      value={itemDesc}
                      maxLength={60}
                      onChange={(e) => setItemDesc(e.target.value)}
                      placeholder="Ex.: Air Fryer 2.5L"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-[11px]">Quantidade</Label>
                    <Input
                      type="number"
                      min={1}
                      value={itemQtd}
                      onChange={(e) => setItemQtd(e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label className="text-[11px]">Valor unitário (R$)</Label>
                    <Input
                      value={itemValor}
                      onChange={(e) => setItemValor(e.target.value)}
                      placeholder="150,00"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="button" variant="secondary" size="sm" onClick={handleAddItem} className="h-8 w-full text-xs gap-1">
                      <Plus className="w-3.5 h-3.5" /> Adicionar
                    </Button>
                  </div>
                </div>

                {itensDeclaracao.length > 0 && (
                  <div className="border rounded-md overflow-hidden">
                    <Table className="w-full text-xs">
                      <TableHeader className="bg-muted/40">
                        <TableRow>
                          <TableHead className="px-3 py-2">Descrição</TableHead>
                          <TableHead className="px-3 py-2 w-24 text-center">Quantidade</TableHead>
                          <TableHead className="px-3 py-2 w-32 text-right">Valor unitário</TableHead>
                          <TableHead className="px-3 py-2 w-14"></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {itensDeclaracao.map((it, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="px-3 py-2">{it.conteudo}</TableCell>
                            <TableCell className="px-3 py-2 text-center font-mono">{it.quantidade}</TableCell>
                            <TableCell className="px-3 py-2 text-right font-mono">R$ {it.valor}</TableCell>
                            <TableCell className="px-3 py-2 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => handleRemoveItem(idx)}
                                className="h-6 w-6 p-0 text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>

              {/* Ações finais */}
              <div className="pt-3 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <Checkbox
                    checked={cienteNaoProibido}
                    onCheckedChange={(val) => setCienteNaoProibido(Boolean(val))}
                  />
                  <span>Declaro que o objeto não contém material proibido no fluxo postal.</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={handleResetForm} className="h-8 text-xs">
                    Limpar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isCreating}
                    onClick={() => handleSubmit(false)}
                    className="h-8 text-xs"
                  >
                    {isCreating ? "Gravando..." : "Gravar pré-postagem"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isCreating}
                    onClick={() => handleSubmit(true)}
                    className="h-8 text-xs gap-1.5"
                  >
                    {isCreating ? <Spinner className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                    Gravar e baixar etiqueta PDF
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <PackagingPresetDialog
            open={presetDialogOpen}
            onOpenChange={setPresetDialogOpen}
            presets={embalagens}
            onSelectCreated={applyEmbalagemPreset}
          />
        </div>
      )}
    </PageShell>
  )
}
