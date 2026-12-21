import type {
  AuroraChannel,
  AuroraMessage,
  AuroraPerson,
  AuroraReply,
  AuroraTask,
} from "./types"

/**
 * Cenário explícito da Caixa de entrada para o modo Simulação.
 *
 * Fonte: `prototipos/pareto-desktop/trabalho/entrada.js` (avisos) e
 * `prototipos/pareto-desktop/dados.js` (pessoas, mensagens e tarefas).
 *
 * Este módulo é somente leitura: não importa o workspace, o armazenamento local
 * nem a API. Leitura, filtros, marcadores e respostas vivem apenas no estado
 * React do componente de simulação e desaparecem ao sair.
 */

export const AURORA_INBOX_SIMULATION_DATE = "2026-12-11"

export type AuroraInboxSimulationFilter = "all" | "mentions" | "threads" | "saved"

export type AuroraInboxSimulationKind = "mention" | "indicator" | "thread" | "shipment"

export interface AuroraInboxSimulationNotice {
  id: string
  channelId: string
  messageId: string
  kind: AuroraInboxSimulationKind
  title: string
  actionLabel: string
  taskId?: string | null
}

export interface AuroraInboxSimulationDataset {
  scenarioLabel: string
  viewer: AuroraPerson
  people: AuroraPerson[]
  channels: AuroraChannel[]
  messages: AuroraMessage[]
  tasks: AuroraTask[]
  notices: AuroraInboxSimulationNotice[]
}

export interface AuroraInboxSimulationEntry {
  id: string
  kind: AuroraInboxSimulationKind
  title: string
  actionLabel: string
  createdAt: string
  unread: boolean
  saved: boolean
  author: AuroraPerson
  channel: AuroraChannel
  message: AuroraMessage
  linkedTask: AuroraTask | null
  replies: AuroraReply[]
}

export interface AuroraInboxSimulationModel {
  entries: AuroraInboxSimulationEntry[]
  visible: AuroraInboxSimulationEntry[]
  unread: number
}

function at(hour: number, minute = 0) {
  const hh = String(hour).padStart(2, "0")
  const mm = String(minute).padStart(2, "0")
  return `${AURORA_INBOX_SIMULATION_DATE}T${hh}:${mm}:00.000-03:00`
}

const MATHEUS: AuroraPerson = {
  id: "sim-p-matheus",
  name: "Matheus Sampaio",
  shortName: "Matheus",
  role: "Você",
  initials: "MS",
  color: "#7753d9",
  online: true,
}

const CLARA: AuroraPerson = {
  id: "sim-p-clara",
  name: "Clara Lima",
  shortName: "Clara",
  role: "Marketing",
  initials: "CL",
  color: "#c66b5d",
  online: true,
}

const BRUNO: AuroraPerson = {
  id: "sim-p-bruno",
  name: "Bruno Reis",
  shortName: "Bruno",
  role: "Comercial",
  initials: "BR",
  color: "#2f8c7a",
  online: true,
}

const YASMIN: AuroraPerson = {
  id: "sim-p-yasmin",
  name: "Yasmin Rocha",
  shortName: "Yasmin",
  role: "S&OP",
  initials: "YR",
  color: "#528cce",
  online: false,
}

const ALICE: AuroraPerson = {
  id: "sim-p-alice",
  name: "Alice Moraes",
  shortName: "Alice",
  role: "Operações",
  initials: "AM",
  color: "#b46b94",
  online: true,
}

const DIEGO: AuroraPerson = {
  id: "sim-p-diego",
  name: "Diego Costa",
  shortName: "Diego",
  role: "Importações",
  initials: "DC",
  color: "#c58242",
  online: true,
}

const PEDRO: AuroraPerson = {
  id: "sim-p-pedro",
  name: "Pedro Alves",
  shortName: "Pedro",
  role: "Marketing",
  initials: "PA",
  color: "#8a5a44",
  online: false,
}

const COMERCIAL: AuroraChannel = {
  id: "sim-ch-comercial",
  slug: "comercial",
  name: "comercial",
  sector: "Comercial",
  description: "Campanha, indicadores e estoque dos mais vendidos.",
  kind: "channel",
  memberIds: [MATHEUS.id, CLARA.id, BRUNO.id, YASMIN.id, PEDRO.id, ALICE.id],
  unreadCount: 3,
  lastActivityAt: at(11, 6),
}

const IMPORTACOES: AuroraChannel = {
  id: "sim-ch-importacoes",
  slug: "importacoes",
  name: "importacoes",
  sector: "Importações",
  description: "Embarques, chegada e recebimento.",
  kind: "channel",
  memberIds: [MATHEUS.id, DIEGO.id, YASMIN.id, ALICE.id],
  unreadCount: 1,
  lastActivityAt: at(10, 22),
}

const MSG_COMERCIAL_CAMPANHA = "sim-msg-comercial-campanha"
const MSG_COMERCIAL_INDICADOR = "sim-msg-comercial-indicador"
const MSG_COMERCIAL_ESTOQUE = "sim-msg-comercial-estoque"
const MSG_IMPORTACOES_EMBARQUE = "sim-msg-importacoes-embarque"
const MSG_IMPORTACOES_DOCUMENTO = "sim-msg-importacoes-documento"

function reply(
  id: string,
  messageId: string,
  author: AuroraPerson,
  body: string,
  hour: number,
  minute: number,
  mentions: string[] = [],
): AuroraReply {
  return {
    id,
    messageId,
    authorId: author.id,
    authorName: author.name,
    body,
    createdAt: at(hour, minute),
    mentions,
    readBy: [author.id],
  }
}

const messages: AuroraMessage[] = [
  {
    id: MSG_COMERCIAL_CAMPANHA,
    channelId: COMERCIAL.id,
    authorId: CLARA.id,
    body: "Bom dia! A campanha do Mercado Livre acabou de entrar no ar. 🚀",
    createdAt: at(9, 0),
    reactions: [
      { emoji: "🔥", userIds: [BRUNO.id, YASMIN.id, PEDRO.id, CLARA.id] },
      { emoji: "🙌", userIds: [MATHEUS.id, ALICE.id] },
    ],
    replies: [
      reply(
        "sim-rep-comercial-campanha-1",
        MSG_COMERCIAL_CAMPANHA,
        BRUNO,
        "Já apareceram os primeiros pedidos da campanha.",
        9,
        8,
      ),
      reply(
        "sim-rep-comercial-campanha-2",
        MSG_COMERCIAL_CAMPANHA,
        YASMIN,
        "Vou acompanhar o estoque dos itens em destaque.",
        9,
        19,
      ),
      reply(
        "sim-rep-comercial-campanha-3",
        MSG_COMERCIAL_CAMPANHA,
        CLARA,
        "Obrigada! Marquei o início da campanha no gráfico de vendas.",
        9,
        24,
      ),
    ],
    pinned: false,
    mentions: [],
    readBy: [CLARA.id, BRUNO.id, YASMIN.id, PEDRO.id],
  },
  {
    id: MSG_COMERCIAL_INDICADOR,
    channelId: COMERCIAL.id,
    authorId: BRUNO.id,
    body: "O Mercado Livre já responde por 40% das vendas de hoje.",
    createdAt: at(10, 42),
    reactions: [{ emoji: "👏", userIds: [CLARA.id, YASMIN.id, PEDRO.id] }],
    replies: [],
    pinned: false,
    mentions: [],
    readBy: [BRUNO.id, CLARA.id, YASMIN.id],
  },
  {
    id: MSG_COMERCIAL_ESTOQUE,
    channelId: COMERCIAL.id,
    authorId: YASMIN.id,
    body: "@Matheus consegue revisar o estoque dos 5 mais vendidos antes da reunião?",
    createdAt: at(11, 6),
    reactions: [],
    replies: [],
    pinned: false,
    mentions: [MATHEUS.id],
    readBy: [YASMIN.id],
  },
  {
    id: MSG_IMPORTACOES_EMBARQUE,
    channelId: IMPORTACOES.id,
    authorId: DIEGO.id,
    body: "Saiu a atualização do embarque de Ningbo. A chegada a Itajaí continua prevista para 5 de janeiro.",
    createdAt: at(8, 40),
    reactions: [{ emoji: "🚢", userIds: [YASMIN.id, ALICE.id, DIEGO.id] }],
    replies: [
      reply(
        "sim-rep-importacoes-embarque-1",
        MSG_IMPORTACOES_EMBARQUE,
        YASMIN,
        "São as duas voltagens da fritadeira de 8 litros, certo?",
        9,
        5,
      ),
      reply(
        "sim-rep-importacoes-embarque-2",
        MSG_IMPORTACOES_EMBARQUE,
        DIEGO,
        "Isso! 507 unidades de 127 V e 733 de 220 V.",
        9,
        9,
      ),
    ],
    pinned: false,
    mentions: [],
    readBy: [DIEGO.id, YASMIN.id, ALICE.id],
  },
  {
    id: MSG_IMPORTACOES_DOCUMENTO,
    channelId: IMPORTACOES.id,
    authorId: ALICE.id,
    body: "Vou alinhar o recebimento com a LisaLog. Deixei as quantidades no documento.",
    createdAt: at(10, 22),
    reactions: [],
    replies: [],
    pinned: false,
    mentions: [],
    readBy: [ALICE.id, DIEGO.id],
  },
]

const tasks: AuroraTask[] = [
  {
    id: "sim-task-repasses",
    title: "Conferir repasses do Mercado Livre",
    description: "Exportar o extrato do Mercado Pago e identificar divergências nas taxas de frete.",
    status: "doing",
    priority: "high",
    assigneeId: MATHEUS.id,
    dueDate: AURORA_INBOX_SIMULATION_DATE,
    dueTime: "11:30",
    areaLabel: "Financeiro",
    steps: [
      "Exportar o extrato do Mercado Pago",
      "Identificar divergências nas taxas de frete",
      "Registrar o ajuste no contas a receber",
    ],
    checked: [0],
    origin: { kind: "finance", label: "Repasses do Mercado Livre" },
    channelId: null,
    messageId: null,
    createdAt: at(11, 30),
    updatedAt: at(11, 30),
    completedAt: null,
  },
  {
    id: "sim-task-curva-abc",
    title: "Revisar a curva ABC e o estoque mínimo",
    description: "Separar os cinco produtos mais vendidos e conferir o estoque mínimo de cada SKU.",
    status: "todo",
    priority: "high",
    assigneeId: YASMIN.id,
    dueDate: AURORA_INBOX_SIMULATION_DATE,
    dueTime: "13:00",
    areaLabel: "S&OP",
    steps: [
      "Separar os cinco produtos mais vendidos",
      "Conferir o estoque mínimo de cada SKU",
    ],
    checked: [],
    origin: {
      kind: "channel",
      label: "#comercial",
      channelId: COMERCIAL.id,
      messageId: MSG_COMERCIAL_ESTOQUE,
    },
    channelId: COMERCIAL.id,
    messageId: MSG_COMERCIAL_ESTOQUE,
    createdAt: at(11, 6),
    updatedAt: at(11, 6),
    completedAt: null,
  },
  {
    id: "sim-task-difal",
    title: "Atualizar as alíquotas de DIFAL no Tiny",
    description: "Revisar as alíquotas por estado antes do fechamento fiscal.",
    status: "todo",
    priority: "medium",
    assigneeId: BRUNO.id,
    dueDate: AURORA_INBOX_SIMULATION_DATE,
    dueTime: "14:00",
    areaLabel: "Financeiro",
    steps: [],
    checked: [],
    origin: { kind: "finance", label: "Alíquotas de DIFAL" },
    channelId: null,
    messageId: null,
    createdAt: at(9, 10),
    updatedAt: at(9, 10),
    completedAt: null,
  },
  {
    id: "sim-task-roas",
    title: "Alinhar orçamento e ROAS das campanhas",
    description: "Comparar o orçamento aprovado com o retorno das campanhas em andamento.",
    status: "todo",
    priority: "medium",
    assigneeId: CLARA.id,
    dueDate: AURORA_INBOX_SIMULATION_DATE,
    dueTime: "16:30",
    areaLabel: "Central de Ads",
    steps: [],
    checked: [],
    origin: { kind: "manual", label: "Campanha 12.12" },
    channelId: null,
    messageId: null,
    createdAt: at(9, 20),
    updatedAt: at(9, 20),
    completedAt: null,
  },
  {
    id: "sim-task-pedidos",
    title: "Sincronizar pedidos e entregas",
    description: "Conferir a sincronização da manhã e liberar a expedição.",
    status: "done",
    priority: "medium",
    assigneeId: DIEGO.id,
    dueDate: AURORA_INBOX_SIMULATION_DATE,
    dueTime: "08:30",
    areaLabel: "Operações",
    steps: [],
    checked: [],
    origin: { kind: "manual", label: "Rotina de expedição" },
    channelId: null,
    messageId: null,
    createdAt: at(8, 30),
    updatedAt: at(8, 30),
    completedAt: at(8, 30),
  },
  {
    id: "sim-task-cotacao",
    title: "Conferir a cotação dos contratos de importação",
    description: "Validar o câmbio e a cotação usados nos contratos do embarque.",
    status: "done",
    priority: "high",
    assigneeId: MATHEUS.id,
    dueDate: AURORA_INBOX_SIMULATION_DATE,
    dueTime: "09:00",
    areaLabel: "Importações",
    steps: [],
    checked: [],
    origin: { kind: "import", label: "Contratos de importação" },
    channelId: null,
    messageId: null,
    createdAt: at(9, 0),
    updatedAt: at(9, 0),
    completedAt: at(9, 0),
  },
]

const notices: AuroraInboxSimulationNotice[] = [
  {
    id: "sim-notice-curva-abc",
    channelId: COMERCIAL.id,
    messageId: MSG_COMERCIAL_ESTOQUE,
    kind: "mention",
    title: "Revisar a curva ABC e o estoque mínimo",
    actionLabel: "mencionou você · #comercial",
    taskId: "sim-task-curva-abc",
  },
  {
    id: "sim-notice-indicador",
    channelId: COMERCIAL.id,
    messageId: MSG_COMERCIAL_INDICADOR,
    kind: "indicator",
    title: "Mercado Livre · 40% das vendas de hoje",
    actionLabel: "compartilhou um indicador · #comercial",
  },
  {
    id: "sim-notice-campanha",
    channelId: COMERCIAL.id,
    messageId: MSG_COMERCIAL_CAMPANHA,
    kind: "thread",
    title: "Campanha do Mercado Livre",
    actionLabel: "marcou um ponto no gráfico · #comercial",
  },
  {
    id: "sim-notice-embarque",
    channelId: IMPORTACOES.id,
    messageId: MSG_IMPORTACOES_EMBARQUE,
    kind: "shipment",
    title: "Contêiner #6 · Ningbo → Itajaí",
    actionLabel: "atualizou um embarque · #importacoes",
  },
]

export const AURORA_INBOX_SIMULATION: AuroraInboxSimulationDataset = {
  scenarioLabel: "11 de dezembro de 2026",
  viewer: MATHEUS,
  people: [MATHEUS, CLARA, BRUNO, YASMIN, ALICE, DIEGO, PEDRO],
  channels: [COMERCIAL, IMPORTACOES],
  messages,
  tasks,
  notices,
}

const EMPTY_IDS: ReadonlySet<string> = new Set()
const EMPTY_REPLIES: Readonly<Record<string, AuroraReply[]>> = {}

export function filterAuroraInboxSimulationEntries(
  entries: AuroraInboxSimulationEntry[],
  filter: AuroraInboxSimulationFilter,
): AuroraInboxSimulationEntry[] {
  switch (filter) {
    case "mentions":
      return entries.filter((entry) => entry.kind === "mention")
    case "threads":
      return entries.filter((entry) => entry.kind === "thread" || entry.replies.length > 0)
    case "saved":
      return entries.filter((entry) => entry.saved)
    default:
      return entries
  }
}

export function buildAuroraInboxSimulation({
  dataset = AURORA_INBOX_SIMULATION,
  filter = "all",
  readIds = EMPTY_IDS,
  savedIds = EMPTY_IDS,
  replies = EMPTY_REPLIES,
}: {
  dataset?: AuroraInboxSimulationDataset
  filter?: AuroraInboxSimulationFilter
  readIds?: ReadonlySet<string>
  savedIds?: ReadonlySet<string>
  replies?: Readonly<Record<string, AuroraReply[]>>
} = {}): AuroraInboxSimulationModel {
  const peopleById = new Map(dataset.people.map((person) => [person.id, person]))
  const channelsById = new Map(dataset.channels.map((channel) => [channel.id, channel]))
  const messagesById = new Map(dataset.messages.map((message) => [message.id, message]))
  const tasksById = new Map(dataset.tasks.map((task) => [task.id, task]))

  const entries = dataset.notices
    .flatMap<AuroraInboxSimulationEntry>((notice) => {
      const message = messagesById.get(notice.messageId)
      const channel = channelsById.get(notice.channelId)
      if (!message || !channel) return []
      const author = peopleById.get(message.authorId) ?? dataset.viewer
      const linkedTask = notice.taskId ? tasksById.get(notice.taskId) ?? null : null
      const simulatedReplies = replies[message.id] ?? []
      return [
        {
          id: notice.id,
          kind: notice.kind,
          title: notice.title,
          actionLabel: notice.actionLabel,
          createdAt: message.createdAt,
          unread: !readIds.has(notice.id),
          saved: savedIds.has(notice.id) || message.pinned,
          author,
          channel,
          message,
          linkedTask,
          replies: [...message.replies, ...simulatedReplies],
        },
      ]
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return {
    entries,
    visible: filterAuroraInboxSimulationEntries(entries, filter),
    unread: entries.filter((entry) => entry.unread).length,
  }
}

export function buildAuroraInboxSimulationReply({
  id,
  messageId,
  body,
  createdAt,
  viewer = AURORA_INBOX_SIMULATION.viewer,
}: {
  id: string
  messageId: string
  body: string
  createdAt: string
  viewer?: AuroraPerson
}): AuroraReply | null {
  const trimmed = body.trim()
  if (!trimmed) return null
  return {
    id,
    messageId,
    authorId: viewer.id,
    authorName: viewer.name,
    body: trimmed,
    createdAt,
    mentions: [],
    readBy: [viewer.id],
  }
}

export function appendAuroraInboxSimulationReply(
  replies: Readonly<Record<string, AuroraReply[]>>,
  reply: AuroraReply,
): Record<string, AuroraReply[]> {
  return {
    ...replies,
    [reply.messageId]: [...(replies[reply.messageId] ?? []), reply],
  }
}

/**
 * Respostas simuladas mantêm o horário do cenário (11 de dezembro de 2026),
 * em vez de usar o relógio real, para não misturar a demonstração com "agora".
 */
export function auroraInboxSimulationReplyTimestamp(sequence: number): string {
  const offset = Math.max(0, Math.floor(sequence) - 1)
  const total = 11 * 60 + 30 + offset
  const hour = Math.floor(total / 60) % 24
  const minute = total % 60
  return at(hour, minute)
}
