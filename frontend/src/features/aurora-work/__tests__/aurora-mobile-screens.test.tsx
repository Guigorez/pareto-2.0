import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AuroraPerson, AuroraTask } from "../types"

const person: AuroraPerson = {
  id: "viewer",
  name: "Matheus Sampaio",
  shortName: "Matheus",
  role: "Operador",
  initials: "MS",
  color: "#7753d9",
  online: true,
}

const task = (overrides: Partial<AuroraTask>): AuroraTask => ({
  id: "task-1",
  title: "Conferir embarque",
  description: "",
  status: "todo",
  priority: "medium",
  assigneeId: person.id,
  assigneeName: person.name,
  dueDate: "2026-12-21",
  dueTime: "09:00",
  createdAt: "2026-12-20T12:00:00Z",
  updatedAt: "2026-12-20T12:00:00Z",
  origin: { kind: "manual", label: "Trabalho" },
  ...overrides,
})

const tasks = [
  task({ id: "task-todo", status: "todo" }),
  task({ id: "task-doing", status: "doing", title: "Revisar previsão" }),
  task({ id: "task-done", status: "done", title: "Fechar compra" }),
]

const workspace = {
  tasks,
  events: [],
  channels: [],
  messages: [],
  documents: [],
  people: [person],
  viewer: person,
  actions: {
    createTask: vi.fn(),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    createEvent: vi.fn(),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(),
  },
  companySlug: "pareto",
  isLoading: false,
}

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}))

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}))

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    isSuccess: false,
    isError: false,
    isPlaceholderData: false,
    data: undefined,
  }),
}))

vi.mock("@/context/UserContext", () => ({
  useUserContext: () => ({
    activeCompanySlug: null,
    currentUser: null,
    isLoading: false,
  }),
}))

vi.mock("../use-aurora-work", async () => {
  const actual = await vi.importActual<typeof import("../use-aurora-work")>(
    "../use-aurora-work",
  )
  return {
    ...actual,
    useAuroraWorkspace: () => workspace,
    useAuroraPeopleMap: () => new Map([["viewer", person]]),
  }
})

import { AuroraCalendar } from "../AuroraCalendar"
import { AuroraMyDay } from "../AuroraMyDay"
import { AuroraTasksWorkspace } from "../AuroraTasksWorkspace"

describe("Aurora work mobile markup", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("renders the compact week navigator and keeps the desktop ribbon controls", () => {
    const html = renderToStaticMarkup(<AuroraMyDay />)

    expect(html).toContain('aria-label="Navegação entre semanas"')
    expect(html).toContain('aria-label="Dias da semana"')
    expect(html).toContain("Compromissos")
    expect(html).toContain("Sessão de foco")
  })

  it("renders one active Kanban column tab with all status counts", () => {
    const html = renderToStaticMarkup(<AuroraTasksWorkspace />)

    expect(html.match(/role="tab"/g)).toHaveLength(3)
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1)
    expect(html).toContain('aria-label="Colunas do quadro"')
    expect(html).toContain("A fazer")
    expect(html).toContain("Em andamento")
    expect(html).toContain("Concluído")
  })

  it("opens the Kanban mobile tab that contains the deep-linked task", () => {
    const html = renderToStaticMarkup(
      <AuroraTasksWorkspace initialTaskId="task-done" />,
    )
    const activeTab = html.match(/aria-selected="true"[\s\S]*?<\/button>/)?.[0] ?? ""

    expect(activeTab).toContain("Concluído")
  })

  it("renders navigable calendar controls for month, week and day", () => {
    const html = renderToStaticMarkup(<AuroraCalendar />)

    expect(html).toContain("Mês")
    expect(html).toContain("Semana")
    expect(html).toContain("Dia")
    expect(html).toContain('aria-label="Mês anterior"')
    expect(html).toContain('aria-label="Próximo mês"')
    expect(html).toContain("Hoje")
  })
})
