import type {
  AuroraCalendarEvent,
  AuroraChannel,
  AuroraDocument,
  AuroraGraphSnapshot,
  AuroraMessage,
  AuroraPerson,
  AuroraReply,
  AuroraTask,
} from "./types"

/**
 * Demonstrations for the Aurora collaboration surface.
 *
 * This module is deliberately isolated: the workspace never imports it and no
 * store is ever seeded from it. A caller must opt in explicitly, which keeps
 * example channels, people and messages out of a real company's data and away
 * from any sync indicator. It exists so the visual review can still reproduce
 * the demo content without shipping it as if it were server data.
 */

export interface AuroraDemoLibrary {
  people: AuroraPerson[]
  channels: AuroraChannel[]
  messages: AuroraMessage[]
  documents: AuroraDocument[]
  tasks: AuroraTask[]
  events: AuroraCalendarEvent[]
  snapshots: AuroraGraphSnapshot[]
}

function at(dayOffset: number, hour: number, minute = 0) {
  const date = new Date()
  date.setHours(hour, minute, 0, 0)
  date.setDate(date.getDate() + dayOffset)
  return date.toISOString()
}

function dayKeyOffset(dayOffset: number) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + dayOffset)
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function minutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

export function buildAuroraDemoLibrary(viewer: AuroraPerson): AuroraDemoLibrary {
  const me = viewer
  const ana: AuroraPerson = { id: "p-ana", name: "Ana Prado", shortName: "Ana", role: "Comercial", initials: "AP", color: "#7753d9", online: true }
  const bruno: AuroraPerson = { id: "p-bruno", name: "Bruno Salles", shortName: "Bruno", role: "Importações", initials: "BS", color: "#118366", online: true }
  const carla: AuroraPerson = { id: "p-carla", name: "Carla Nunes", shortName: "Carla", role: "Financeiro", initials: "CN", color: "#b45309", online: false }
  const diego: AuroraPerson = { id: "p-diego", name: "Diego Martins", shortName: "Diego", role: "Operações", initials: "DM", color: "#2563eb", online: true }
  const elisa: AuroraPerson = { id: "p-elisa", name: "Elisa Rocha", shortName: "Elisa", role: "SOP", initials: "ER", color: "#be185d", online: false }

  const channels: AuroraChannel[] = [
    {
      id: "ch-geral",
      slug: "geral",
      name: "geral",
      sector: "Empresa",
      description: "Avisos curtos e o que toda a equipe precisa saber.",
      kind: "channel",
      memberIds: [me.id, ana.id, bruno.id, carla.id, diego.id, elisa.id],
      unreadCount: 1,
      lastActivityAt: minutesAgo(24),
    },
    {
      id: "ch-comercial",
      slug: "comercial",
      name: "comercial",
      sector: "Comercial",
      description: "Propostas, campanhas e a carteira da semana.",
      kind: "channel",
      memberIds: [me.id, ana.id],
      unreadCount: 0,
      lastActivityAt: minutesAgo(52),
    },
    {
      id: "ch-importacoes",
      slug: "importacoes",
      name: "importacoes",
      sector: "Importações",
      description: "Embarques, chegadas e liberação de contêineres.",
      kind: "channel",
      memberIds: [me.id, bruno.id, elisa.id],
      unreadCount: 3,
      lastActivityAt: minutesAgo(8),
    },
    {
      id: "ch-operacoes",
      slug: "operacoes",
      name: "operacoes",
      sector: "Operações",
      description: "Rotina de expedição e gargalos do dia.",
      kind: "channel",
      memberIds: [me.id, diego.id, elisa.id],
      unreadCount: 1,
      lastActivityAt: minutesAgo(95),
    },
    {
      id: "ch-financeiro",
      slug: "financeiro",
      name: "financeiro",
      sector: "Financeiro",
      description: "Divergências, conciliação e decisões de caixa.",
      kind: "channel",
      memberIds: [me.id, carla.id],
      unreadCount: 2,
      lastActivityAt: minutesAgo(14),
    },
    {
      id: "dm-ana",
      slug: "dm-ana",
      name: "Ana Prado",
      sector: "Mensagem direta",
      description: "Comercial",
      kind: "dm",
      memberIds: [me.id, ana.id],
      unreadCount: 2,
      lastActivityAt: minutesAgo(36),
    },
    {
      id: "dm-bruno",
      slug: "dm-bruno",
      name: "Bruno Salles",
      sector: "Mensagem direta",
      description: "Importações",
      kind: "dm",
      memberIds: [me.id, bruno.id],
      unreadCount: 0,
      lastActivityAt: minutesAgo(120),
    },
  ]

  const reactions = (emoji: string, ids: string[]) => [{ emoji, userIds: ids }]

  const reply = (id: string, messageId: string, authorId: string, body: string, minutes: number, mentions: string[] = []): AuroraReply => ({
    id,
    messageId,
    authorId,
    body,
    createdAt: minutesAgo(minutes),
    mentions,
    readBy: [authorId],
  })

  const messages: AuroraMessage[] = [
    {
      id: "msg-geral-1",
      channelId: "ch-geral",
      authorId: ana.id,
      body: `Bom dia! A Aurora está no ar: canais por setor, documentos vivos e as decisões saem da reunião direto para o trabalho. Qualquer mensagem pode virar tarefa. ${me.shortName}, o resumo do seu dia já está em Meu Dia.`,
      createdAt: minutesAgo(150),
      reactions: reactions("🚀", [bruno.id, diego.id, elisa.id]),
      replies: [],
      pinned: true,
      mentions: [me.id],
      readBy: [ana.id, bruno.id, carla.id, diego.id, elisa.id],
    },
    {
      id: "msg-geral-2",
      channelId: "ch-geral",
      authorId: diego.id,
      body: "Fechei a expedição de ontem sem pendência. Hoje o foco é liberar o EMB-118 assim que a conferência terminar.",
      createdAt: minutesAgo(100),
      reactions: reactions("✅", [ana.id]),
      replies: [],
      pinned: false,
      mentions: [],
      readBy: [diego.id, ana.id],
    },
    {
      id: "msg-comercial-1",
      channelId: "ch-comercial",
      authorId: ana.id,
      body: "Grupo Lume pediu uma revisão da proposta até amanhã. O volume é bom, mas querem condição especial no frete.",
      createdAt: minutesAgo(52),
      reactions: reactions("👀", [me.id]),
      replies: [
        reply("rep-comercial-1", "msg-comercial-1", me.id, "Vale separar o frete da negociação. Manda a planilha que eu reviso o custo landado.", 48),
        reply("rep-comercial-2", "msg-comercial-1", ana.id, "Combinado. Vou subir a versão nova ainda hoje.", 40),
      ],
      pinned: false,
      mentions: [],
      readBy: [ana.id, me.id],
    },
    {
      id: "msg-importacoes-1",
      channelId: "ch-importacoes",
      authorId: bruno.id,
      body: "EMB-118 atracou em Santos às 08h42. A conferência começa agora e o armador sinalizou demurrage se a liberação passar de sexta.",
      createdAt: minutesAgo(28),
      reactions: reactions("⚠️", [me.id, elisa.id]),
      replies: [],
      pinned: true,
      mentions: [],
      readBy: [bruno.id],
    },
    {
      id: "msg-importacoes-2",
      channelId: "ch-importacoes",
      authorId: bruno.id,
      body: `${me.shortName}, o frete real veio 12% acima do fechado. A divergência está no adicional de combustível. Preciso da sua leitura para liberar a conferência hoje.`,
      createdAt: minutesAgo(11),
      reactions: reactions("🧭", [ana.id]),
      replies: [
        reply("rep-importacoes-1", "msg-importacoes-2", elisa.id, "No checklist, o adicional de combustível aparece sem aprovação anexa.", 9),
        reply("rep-importacoes-2", "msg-importacoes-2", me.id, "Vou comparar com a cotação aprovada e devolvo aqui.", 6),
      ],
      pinned: false,
      mentions: [me.id],
      readBy: [bruno.id, elisa.id],
    },
    {
      id: "msg-importacoes-3",
      channelId: "ch-importacoes",
      authorId: elisa.id,
      body: "Checklist de recebimento atualizado: 4 de 6 itens concluídos. Faltam a aprovação do frete e a foto do lacre.",
      createdAt: minutesAgo(8),
      reactions: [],
      replies: [],
      pinned: false,
      mentions: [],
      readBy: [elisa.id],
    },
    {
      id: "msg-operacoes-1",
      channelId: "ch-operacoes",
      authorId: diego.id,
      body: "A doca 3 está liberada. Se o EMB-118 sair até 15h, conseguimos carregar o pedido da Lume na mesma janela.",
      createdAt: minutesAgo(95),
      reactions: reactions("👍", [bruno.id]),
      replies: [],
      pinned: false,
      mentions: [],
      readBy: [diego.id, bruno.id],
    },
    {
      id: "msg-financeiro-1",
      channelId: "ch-financeiro",
      authorId: carla.id,
      body: `${me.shortName}, a NF 8842 fechou com divergência de R$ 6.240 no frete. O lançamento está aguardando sua decisão para não travar a conciliação de novembro.`,
      createdAt: minutesAgo(14),
      reactions: reactions("🔎", [ana.id]),
      replies: [
        reply("rep-financeiro-1", "msg-financeiro-1", me.id, "Separa o comprovante do adicional e a cotação aprovada que eu fecho hoje.", 10),
        reply("rep-financeiro-2", "msg-financeiro-1", carla.id, "Coloquei os dois no caderno do canal.", 7),
      ],
      pinned: true,
      mentions: [me.id],
      readBy: [carla.id],
    },
    {
      id: "msg-financeiro-2",
      channelId: "ch-financeiro",
      authorId: carla.id,
      body: "Conciliação de novembro está em 92%. O único bloqueio é essa divergência da NF 8842.",
      createdAt: minutesAgo(6),
      reactions: [],
      replies: [],
      pinned: false,
      mentions: [],
      readBy: [carla.id],
    },
    {
      id: "msg-dm-ana-1",
      channelId: "dm-ana",
      authorId: ana.id,
      body: `${me.shortName}, consegue olhar a proposta da Lume antes das 17h? Quero fechar a condição de frete sem perder a margem.`,
      createdAt: minutesAgo(36),
      reactions: [],
      replies: [],
      pinned: false,
      mentions: [me.id],
      readBy: [ana.id],
    },
    {
      id: "msg-dm-ana-2",
      channelId: "dm-ana",
      authorId: ana.id,
      body: "Subi a planilha nova e marquei os dois cenários que precisam da sua decisão.",
      createdAt: minutesAgo(33),
      reactions: [],
      replies: [],
      pinned: false,
      mentions: [],
      readBy: [ana.id],
    },
    {
      id: "msg-dm-bruno-1",
      channelId: "dm-bruno",
      authorId: bruno.id,
      body: "A foto do lacre chegou. Vou anexar no checklist e te aviso quando a conferência fechar.",
      createdAt: minutesAgo(120),
      reactions: reactions("📎", [me.id]),
      replies: [],
      pinned: false,
      mentions: [],
      readBy: [bruno.id, me.id],
    },
  ]

  const documents: AuroraDocument[] = [
    {
      id: "doc-importacoes-checklist",
      channelId: "ch-importacoes",
      title: "Checklist de recebimento — EMB-118",
      kind: "checklist",
      body: "Conferência do contêiner EMB-118, atracado em Santos.",
      checklist: [
        { id: "chk-1", text: "Conferir lacre e fotos do contêiner", done: true, doneBy: elisa.id },
        { id: "chk-2", text: "Validar quantidade e avarias aparentes", done: true, doneBy: elisa.id },
        { id: "chk-3", text: "Anexar packing list assinado", done: true, doneBy: bruno.id },
        { id: "chk-4", text: "Aprovar adicional de combustível", done: false, doneBy: null },
        { id: "chk-5", text: "Comparar frete com a cotação aprovada", done: false, doneBy: null },
        { id: "chk-6", text: "Registrar foto final do lacre", done: true, doneBy: elisa.id },
      ],
      updatedAt: minutesAgo(8),
      updatedBy: elisa.id,
      version: 3,
    },
    {
      id: "doc-importacoes-caderno",
      channelId: "ch-importacoes",
      title: "Caderno de recebimento — EMB-118",
      kind: "receipt_notebook",
      body: "08h42 — atracação confirmada em Santos.\n09h10 — conferência iniciada na doca 3.\n09h35 — lacre íntegro; packing list confere.\n10h02 — adicional de combustível sem aprovação anexa. Bloqueado para decisão.\n10h15 — foto do lacre pendente de novo registro.",
      checklist: [],
      updatedAt: minutesAgo(9),
      updatedBy: bruno.id,
      version: 2,
    },
    {
      id: "doc-financeiro-ata",
      channelId: "ch-financeiro",
      title: "Ata — divergência de frete NF 8842",
      kind: "meeting_notes",
      body: "Presentes: Carla, Bruno e você.\n\nA NF 8842 trouxe R$ 6.240 de adicional de combustível não previsto na cotação aprovada. A área de importações confirma que o valor foi cobrado pelo armador.\n\nDecisão pendente: aprovar o adicional, cobrar a diferença do fornecedor ou renegociar o lançamento. A conciliação de novembro fica bloqueada até a definição.",
      checklist: [],
      updatedAt: minutesAgo(7),
      updatedBy: carla.id,
      version: 4,
    },
    {
      id: "doc-operacoes-checklist",
      channelId: "ch-operacoes",
      title: "Checklist de expedição — doca 3",
      kind: "checklist",
      body: "Rotina de abertura e fechamento da doca 3.",
      checklist: [
        { id: "chk-op-1", text: "Conferir janela de carregamento", done: true, doneBy: diego.id },
        { id: "chk-op-2", text: "Liberar acesso da transportadora", done: false, doneBy: null },
        { id: "chk-op-3", text: "Conferir romaneio assinado", done: false, doneBy: null },
      ],
      updatedAt: minutesAgo(96),
      updatedBy: diego.id,
      version: 1,
    },
  ]

  const tasks: AuroraTask[] = [
    {
      id: "task-frete-nf",
      title: "Conferir divergência de frete da NF 8842",
      description: "Comparar o adicional de combustível com a cotação aprovada antes de liberar a conciliação.",
      status: "doing",
      priority: "urgent",
      assigneeId: me.id,
      dueDate: dayKeyOffset(1),
      origin: { kind: "finance", label: "Divergência financeira", channelId: "ch-financeiro", messageId: "msg-financeiro-1" },
      channelId: "ch-financeiro",
      messageId: "msg-financeiro-1",
      createdAt: minutesAgo(13),
      updatedAt: minutesAgo(6),
      completedAt: null,
    },
    {
      id: "task-liberar-emb118",
      title: "Liberar contêiner EMB-118 após conferência",
      description: "Concluir os itens pendentes do checklist e registrar a liberação antes da janela da doca 3.",
      status: "doing",
      priority: "high",
      assigneeId: bruno.id,
      dueDate: dayKeyOffset(2),
      origin: { kind: "import", label: "#importacoes · atraso de contêiner", channelId: "ch-importacoes", messageId: "msg-importacoes-1" },
      channelId: "ch-importacoes",
      messageId: "msg-importacoes-1",
      createdAt: minutesAgo(26),
      updatedAt: minutesAgo(8),
      completedAt: null,
    },
    {
      id: "task-lume",
      title: "Responder proposta do Grupo Lume",
      description: "Revisar margem com o frete separado da negociação.",
      status: "waiting",
      priority: "medium",
      assigneeId: ana.id,
      dueDate: dayKeyOffset(1),
      origin: { kind: "channel", label: "#comercial", channelId: "ch-comercial", messageId: "msg-comercial-1" },
      channelId: "ch-comercial",
      messageId: "msg-comercial-1",
      createdAt: minutesAgo(51),
      updatedAt: minutesAgo(40),
      completedAt: null,
    },
    {
      id: "task-checklist-emb118",
      title: "Fechar checklist de recebimento do embarque 118",
      description: "Faltam aprovação do frete e foto do lacre.",
      status: "todo",
      priority: "high",
      assigneeId: elisa.id,
      dueDate: dayKeyOffset(0),
      origin: { kind: "channel", label: "#importacoes · checklist", channelId: "ch-importacoes", messageId: "msg-importacoes-3" },
      channelId: "ch-importacoes",
      messageId: "msg-importacoes-3",
      createdAt: minutesAgo(8),
      updatedAt: minutesAgo(8),
      completedAt: null,
    },
    {
      id: "task-campanha-lume",
      title: "Validar campanha Dia do Cliente",
      description: "Confirmar público, verba e peças antes da virada.",
      status: "todo",
      priority: "medium",
      assigneeId: ana.id,
      dueDate: dayKeyOffset(3),
      origin: { kind: "calendar", label: "Campanha · Dia do Cliente", href: "/tarefas/calendario" },
      channelId: "ch-comercial",
      messageId: null,
      createdAt: minutesAgo(200),
      updatedAt: minutesAgo(200),
      completedAt: null,
    },
    {
      id: "task-conciliacao",
      title: "Aprovar conciliação bancária de novembro",
      description: "Bloqueada pela divergência da NF 8842.",
      status: "waiting",
      priority: "high",
      assigneeId: carla.id,
      dueDate: dayKeyOffset(-1),
      origin: { kind: "finance", label: "Fechamento financeiro", channelId: "ch-financeiro", messageId: "msg-financeiro-2" },
      channelId: "ch-financeiro",
      messageId: "msg-financeiro-2",
      createdAt: minutesAgo(300),
      updatedAt: minutesAgo(6),
      completedAt: null,
    },
    {
      id: "task-custo-117",
      title: "Revisar custo landado do embarque 117",
      description: "Comparar o fechamento com a margem aprovada.",
      status: "todo",
      priority: "urgent",
      assigneeId: me.id,
      dueDate: dayKeyOffset(0),
      origin: { kind: "import", label: "Custo de importação", channelId: "ch-importacoes" },
      channelId: "ch-importacoes",
      messageId: null,
      createdAt: minutesAgo(400),
      updatedAt: minutesAgo(400),
      completedAt: null,
    },
  ]

  const events: AuroraCalendarEvent[] = [
    {
      id: "evt-importacoes",
      title: "Reunião de importações",
      description: "Conferência do EMB-118 e decisão sobre o adicional de frete.",
      kind: "team",
      startAt: at(0, 14, 0),
      endAt: at(0, 15, 0),
      allDay: false,
      location: "Sala Aurora",
      ownerId: bruno.id,
      createdAt: minutesAgo(600),
      updatedAt: minutesAgo(60),
    },
    {
      id: "evt-comite",
      title: "Comitê de decisões da semana",
      description: "Pauta: frete NF 8842, campanha Dia do Cliente e janela da doca 3.",
      kind: "decision",
      startAt: at(1, 10, 0),
      endAt: at(1, 11, 0),
      allDay: false,
      location: "Vídeo",
      ownerId: me.id,
      createdAt: minutesAgo(600),
      updatedAt: minutesAgo(300),
    },
    {
      id: "evt-sop",
      title: "SOP — revisão de processos",
      description: "Revisão do POP de frete e do checklist de recebimento.",
      kind: "team",
      startAt: at(2, 16, 0),
      endAt: at(2, 17, 0),
      allDay: false,
      location: "Sala Aurora",
      ownerId: elisa.id,
      createdAt: minutesAgo(600),
      updatedAt: minutesAgo(300),
    },
    {
      id: "evt-emb118",
      title: "Chegada EMB-118 — Santos",
      description: "Janela de liberação do contêiner.",
      kind: "shipment",
      startAt: at(3, 8, 0),
      endAt: at(3, 18, 0),
      allDay: true,
      location: "Porto de Santos",
      ownerId: bruno.id,
      createdAt: minutesAgo(600),
      updatedAt: minutesAgo(300),
    },
    {
      id: "evt-campanha",
      title: "Virada da campanha Dia do Cliente",
      description: "Publicação das peças e início da mídia paga.",
      kind: "campaign",
      startAt: at(5, 9, 0),
      endAt: at(5, 10, 0),
      allDay: false,
      location: "Marketing",
      ownerId: ana.id,
      createdAt: minutesAgo(600),
      updatedAt: minutesAgo(300),
    },
    {
      id: "evt-emb119",
      title: "Embarque 119 — origem Xangai",
      description: "Previsão de saída do porto de origem.",
      kind: "shipment",
      startAt: at(7, 0, 0),
      endAt: at(7, 23, 59),
      allDay: true,
      location: "Xangai",
      ownerId: bruno.id,
      createdAt: minutesAgo(600),
      updatedAt: minutesAgo(300),
    },
  ]

  const snapshots: AuroraGraphSnapshot[] = [
    {
      id: "snap-importacoes",
      channelId: "ch-importacoes",
      title: "Reunião de importações — EMB-118",
      context: "Recorte congelado no início da reunião. Compare com os valores atuais antes de decidir.",
      capturedAt: minutesAgo(35),
      metrics: [
        { label: "Frete por contêiner", before: "US$ 4.180", now: "US$ 4.930", tone: "negative" },
        { label: "Prazo de liberação", before: "6 dias", now: "9 dias", tone: "negative" },
        { label: "Custo landado", before: "R$ 318.400", now: "R$ 341.900", tone: "negative" },
        { label: "Contêineres no embarque", before: "2", now: "2", tone: "neutral" },
      ],
      decision: null,
      ownerId: null,
      dueDate: null,
      decidedAt: null,
    },
    {
      id: "snap-financeiro",
      channelId: "ch-financeiro",
      title: "Comitê financeiro — divergência NF 8842",
      context: "Recorte da reunião de segunda. O valor atual ainda não foi conciliado.",
      capturedAt: minutesAgo(1_500),
      metrics: [
        { label: "Divergência de frete", before: "R$ 0", now: "R$ 6.240", tone: "negative" },
        { label: "Conciliação de novembro", before: "100%", now: "92%", tone: "negative" },
        { label: "Títulos em aberto", before: "18", now: "18", tone: "neutral" },
      ],
      decision: "Solicitar comprovante do adicional e comparar com a cotação aprovada antes de liberar o lançamento.",
      ownerId: me.id,
      dueDate: dayKeyOffset(1),
      decidedAt: minutesAgo(1_200),
    },
    {
      id: "snap-comercial",
      channelId: "ch-comercial",
      title: "Reunião comercial — Grupo Lume",
      context: "Recorte antes da revisão da proposta.",
      capturedAt: minutesAgo(240),
      metrics: [
        { label: "Margem da proposta", before: "18,4%", now: "16,1%", tone: "negative" },
        { label: "Volume previsto", before: "R$ 420 mil", now: "R$ 468 mil", tone: "positive" },
        { label: "Prazo de entrega", before: "12 dias", now: "12 dias", tone: "neutral" },
      ],
      decision: null,
      ownerId: null,
      dueDate: null,
      decidedAt: null,
    },
  ]

  return {
    people: [me, ana, bruno, carla, diego, elisa],
    channels,
    messages,
    documents,
    tasks,
    events,
    snapshots,
  }
}