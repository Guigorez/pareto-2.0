import { describe, expect, it } from "vitest"

import { buildTarefasHref, normalizeTarefasCanal, parseTarefasTab, readTarefasParams } from "../tarefas-url"

describe("endereço de Tarefas", () => {
  it("mantém /tarefas como endereço canônico da aba padrão", () => {
    expect(buildTarefasHref({})).toBe("/tarefas")
    expect(buildTarefasHref({ tab: "tarefas" })).toBe("/tarefas")
  })

  it("abre colaboração com canal e thread na mesma URL", () => {
    expect(buildTarefasHref({ tab: "colaboracao", canal: "geral", mensagem: "msg-42" })).toBe(
      "/tarefas?tab=colaboracao&canal=geral&mensagem=msg-42",
    )
  })

  it("preserva o parâmetro task_id usado pelos atalhos de outros módulos", () => {
    expect(buildTarefasHref({ taskId: "task-7" })).toBe("/tarefas?task_id=task-7")
  })

  it("codifica valores e descarta campos vazios", () => {
    expect(buildTarefasHref({ tab: "colaboracao", canal: "  vendas & margem  ", mensagem: "  " })).toBe(
      "/tarefas?tab=colaboracao&canal=vendas+%26+margem",
    )
    expect(normalizeTarefasCanal("   ")).toBeNull()
  })

  it("lê parâmetros desconhecidos como a aba padrão", () => {
    const params = readTarefasParams(new URLSearchParams("tab=coisa&canal=geral&mensagem=abc&task_id=9"))
    expect(params).toEqual({ tab: "tarefas", canal: "geral", mensagem: "abc", taskId: "9" })
  })

  it("aceita somente as três abas conhecidas", () => {
    expect(parseTarefasTab("entrada")).toBe("entrada")
    expect(parseTarefasTab("colaboracao")).toBe("colaboracao")
    expect(parseTarefasTab(null)).toBe("tarefas")
    expect(parseTarefasTab("TAREFAS")).toBe("tarefas")
  })
})
