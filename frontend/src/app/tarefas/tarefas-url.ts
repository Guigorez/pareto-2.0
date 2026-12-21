export const TAREFAS_TABS = ["tarefas", "entrada", "colaboracao"] as const

export type TarefasTab = (typeof TAREFAS_TABS)[number]

export interface TarefasParams {
  tab: TarefasTab
  canal: string | null
  mensagem: string | null
  taskId: string | null
}

export interface TarefasHrefInput {
  tab?: TarefasTab
  canal?: string | null
  mensagem?: string | null
  taskId?: string | null
}

function cleanValue(value: string | null | undefined, maxLength = 120): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  return trimmed.slice(0, maxLength)
}

export function parseTarefasTab(value: string | null | undefined): TarefasTab {
  return value === "entrada" || value === "colaboracao" ? value : "tarefas"
}

export function normalizeTarefasCanal(value: string | null | undefined): string | null {
  return cleanValue(value, 80)
}

export function normalizeTarefasMensagem(value: string | null | undefined): string | null {
  return cleanValue(value, 120)
}

export function readTarefasParams(params: Pick<URLSearchParams, "get">): TarefasParams {
  return {
    tab: parseTarefasTab(params.get("tab")),
    canal: normalizeTarefasCanal(params.get("canal")),
    mensagem: normalizeTarefasMensagem(params.get("mensagem")),
    taskId: cleanValue(params.get("task_id")),
  }
}

/**
 * Monta o endereço canônico da aba. A ordem dos parâmetros é estável para que
 * links de origem possam ser copiados e comparados sem ruído.
 */
export function buildTarefasHref(input: TarefasHrefInput): string {
  const tab = input.tab ?? "tarefas"
  const params = new URLSearchParams()

  if (tab !== "tarefas") params.set("tab", tab)
  const canal = normalizeTarefasCanal(input.canal)
  if (canal) params.set("canal", canal)
  const mensagem = normalizeTarefasMensagem(input.mensagem)
  if (mensagem) params.set("mensagem", mensagem)
  const taskId = cleanValue(input.taskId)
  if (taskId) params.set("task_id", taskId)

  const query = params.toString()
  return query ? `/tarefas?${query}` : "/tarefas"
}
