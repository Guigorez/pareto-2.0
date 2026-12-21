import { describe, expect, it } from "vitest"
import type { CorreiosParty, CorreiosServiceItem } from "@/hooks/use-correios"
import {
    emptyParty,
    isSameParty,
    missingPackageDimensions,
    missingPartyFields,
    pickServiceCode,
    resolveContractParty,
    resolveServicesForMode,
} from "../correios-form"

function party(overrides: Partial<CorreiosParty> = {}): CorreiosParty {
    return {
        ...emptyParty(),
        nome: "Empresa Exemplo",
        cpf_cnpj: "12345678000199",
        email: "logistica@exemplo.com",
        endereco: {
            cep: "88316300",
            logradouro: "Rodovia Exemplo",
            numero: "100",
            complemento: "",
            bairro: "Centro",
            cidade: "Itajaí",
            uf: "SC",
            pais: "Brasil",
        },
        ...overrides,
    }
}

const SERVICES: CorreiosServiceItem[] = [
    { codigo: "03298", descricao: "PAC", segmento: "ENCOMENDA", is_reversa: false },
    { codigo: "03301", descricao: "PAC REVERSO", segmento: "ENCOMENDA", is_reversa: true },
]

describe("resolveContractParty", () => {
    it("usa a parte devolvida pelo contrato", () => {
        const resolved = resolveContractParty(party())

        expect(resolved?.nome).toBe("Empresa Exemplo")
        expect(resolved?.endereco.cidade).toBe("Itajaí")
    })

    it("trata o marcador REMETENTE como configuração indisponível", () => {
        expect(resolveContractParty(party({ nome: "REMETENTE" }))).toBeNull()
        expect(resolveContractParty(party({ nome: "  remetente " }))).toBeNull()
        expect(resolveContractParty(party({ nome: "" }))).toBeNull()
        expect(resolveContractParty(null)).toBeNull()
    })
})

describe("isSameParty", () => {
    it("compara nome e documento", () => {
        expect(isSameParty(party(), party({ cpf_cnpj: "12.345.678/0001-99" }))).toBe(true)
        expect(isSameParty(party(), party({ nome: "Outra Empresa" }))).toBe(false)
        expect(isSameParty(party(), party({ cpf_cnpj: "99999999000199" }))).toBe(false)
    })
})

describe("missingPartyFields", () => {
    it("lista campos obrigatórios ausentes", () => {
        const missing = missingPartyFields(emptyParty())

        expect(missing).toEqual([
            "nome / razão social",
            "CPF / CNPJ",
            "CEP",
            "logradouro",
            "número",
            "bairro",
            "cidade",
            "UF",
        ])
    })

    it("exige e-mail apenas quando o fluxo pede", () => {
        const noEmail = party({ email: "" })
        expect(missingPartyFields(noEmail)).not.toContain("e-mail")
        expect(missingPartyFields(noEmail, { emailRequired: true })).toContain("e-mail")
    })
})

describe("resolveServicesForMode", () => {
    it("separa serviços reversos sem cair de volta para a lista completa", () => {
        expect(resolveServicesForMode(SERVICES, true).map((service) => service.codigo)).toEqual(["03301"])
        expect(resolveServicesForMode(SERVICES, false).map((service) => service.codigo)).toEqual(["03298"])
        expect(resolveServicesForMode([SERVICES[0]], true)).toEqual([])
    })
})

describe("pickServiceCode", () => {
    it("preserva a escolha válida e assume o primeiro serviço disponível", () => {
        expect(pickServiceCode(SERVICES, "03301")).toBe("03301")
        expect(pickServiceCode(SERVICES, "99999")).toBe("03298")
        expect(pickServiceCode([], "03298")).toBe("")
    })
})

describe("missingPackageDimensions", () => {
    it("cobra dimensões obrigatórias por formato", () => {
        expect(
            missingPackageDimensions({
                formato: "2",
                alturaCm: 0,
                larguraCm: 0,
                comprimentoCm: 0,
                diametroCm: 0,
            }),
        ).toEqual(["altura", "largura", "comprimento"])

        expect(
            missingPackageDimensions({
                formato: "3",
                alturaCm: 0,
                larguraCm: 0,
                comprimentoCm: 20,
                diametroCm: 0,
            }),
        ).toEqual(["diâmetro"])

        expect(
            missingPackageDimensions({
                formato: "1",
                alturaCm: 0,
                larguraCm: 0,
                comprimentoCm: 0,
                diametroCm: 0,
            }),
        ).toEqual([])
    })
})
