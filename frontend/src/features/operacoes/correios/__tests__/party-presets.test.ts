import { describe, expect, it, vi } from "vitest"
import { partyPresets } from "../party-presets"

describe("Endereços dos Correios", () => {
  it.each(["remetente", "destinatario"] as const)("preenche %s com os cadastros originais", (role) => {
    const select = vi.fn()
    const [lisa, assistencia] = partyPresets(role, select)
    lisa.onSelect()
    assistencia.onSelect()
    expect(select.mock.calls[0][0]).toMatchObject({
      cpf_cnpj: "08248539000842",
      endereco: { cep: "88316300", cidade: "Itajaí", numero: "1001" },
    })
    expect(select.mock.calls[1][0]).toMatchObject({
      cpf_cnpj: "26096616000100",
      email: role === "remetente" ? "atendimento@novoon.com.br" : "",
      endereco: { cep: "41825906", cidade: "Salvador", numero: "1034" },
    })
  })
})
