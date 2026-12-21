import type { CorreiosParty, CorreiosServiceItem } from "@/hooks/use-correios"

const CONTRACT_PLACEHOLDER_NAMES = new Set([
    "REMETENTE",
    "REMETENTE PADRAO",
    "REMETENTE PADRÃO",
    "DESTINATARIO",
    "DESTINATÁRIO",
])

export function emptyParty(email = ""): CorreiosParty {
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

export function cloneParty(party: CorreiosParty): CorreiosParty {
    return {
        ...party,
        endereco: { ...party.endereco },
    }
}

function onlyDigits(value?: string | null): string {
    return (value || "").replace(/\D/g, "")
}

/**
 * O servidor preenche o nome com "REMETENTE" quando a tabela do contrato não
 * tem a parte configurada. Esse valor é um marcador de indisponibilidade, não
 * uma empresa real, e por isso não deve ser apresentado como dado do contrato.
 */
export function resolveContractParty(
    candidate: Partial<CorreiosParty> | null | undefined,
): CorreiosParty | null {
    if (!candidate) return null

    const name = (candidate.nome || "").trim()
    if (!name || CONTRACT_PLACEHOLDER_NAMES.has(name.toUpperCase())) {
        return null
    }

    const address = candidate.endereco

    return {
        nome: name,
        cpf_cnpj: candidate.cpf_cnpj || "",
        documento_estrangeiro: candidate.documento_estrangeiro,
        email: candidate.email || "",
        ddd_telefone: candidate.ddd_telefone,
        telefone: candidate.telefone,
        ddd_celular: candidate.ddd_celular || "",
        celular: candidate.celular || "",
        obs: candidate.obs,
        endereco: {
            cep: address?.cep || "",
            logradouro: address?.logradouro || "",
            numero: address?.numero || "",
            complemento: address?.complemento || "",
            bairro: address?.bairro || "",
            cidade: address?.cidade || "",
            uf: address?.uf || "",
            pais: address?.pais || "Brasil",
        },
    }
}

export function isSameParty(
    left: Partial<CorreiosParty> | null | undefined,
    right: Partial<CorreiosParty> | null | undefined,
): boolean {
    if (!left || !right) return false

    const leftName = (left.nome || "").trim().toUpperCase()
    const rightName = (right.nome || "").trim().toUpperCase()
    if (!leftName || leftName !== rightName) return false

    const leftDocument = onlyDigits(left.cpf_cnpj)
    const rightDocument = onlyDigits(right.cpf_cnpj)
    if (!leftDocument || !rightDocument) return true

    return leftDocument === rightDocument
}

export interface MissingPartyFieldOptions {
    emailRequired?: boolean
}

export function missingPartyFields(
    party: CorreiosParty,
    options: MissingPartyFieldOptions = {},
): string[] {
    const missing: string[] = []
    if (!party.nome.trim()) missing.push("nome / razão social")
    if (!onlyDigits(party.cpf_cnpj)) missing.push("CPF / CNPJ")
    if (options.emailRequired && !party.email?.trim()) missing.push("e-mail")
    if (!onlyDigits(party.endereco.cep)) missing.push("CEP")
    if (!party.endereco.logradouro.trim()) missing.push("logradouro")
    if (!party.endereco.numero.trim()) missing.push("número")
    if (!party.endereco.bairro.trim()) missing.push("bairro")
    if (!party.endereco.cidade.trim()) missing.push("cidade")
    if (!party.endereco.uf.trim()) missing.push("UF")
    return missing
}

/**
 * Filtra os serviços pelo modo escolhido. Não cai de volta para todos os
 * serviços quando a lista filtrada está vazia: exibir um serviço normal como
 * se fosse reverso esconderia uma configuração incompleta do contrato.
 */
export function resolveServicesForMode(
    services: CorreiosServiceItem[] | null | undefined,
    reverse: boolean,
): CorreiosServiceItem[] {
    return (services || []).filter((service) => service.is_reversa === reverse)
}

export function pickServiceCode(
    services: CorreiosServiceItem[],
    preferred: string,
): string {
    if (preferred && services.some((service) => service.codigo === preferred)) {
        return preferred
    }
    return services[0]?.codigo || ""
}

export interface PackageDimensionsInput {
    formato: "1" | "2" | "3"
    alturaCm: number
    larguraCm: number
    comprimentoCm: number
    diametroCm: number
}

export function missingPackageDimensions(input: PackageDimensionsInput): string[] {
    const missing: string[] = []
    if (input.formato === "2") {
        if (!(input.alturaCm > 0)) missing.push("altura")
        if (!(input.larguraCm > 0)) missing.push("largura")
        if (!(input.comprimentoCm > 0)) missing.push("comprimento")
    }
    if (input.formato === "3") {
        if (!(input.comprimentoCm > 0)) missing.push("comprimento")
        if (!(input.diametroCm > 0)) missing.push("diâmetro")
    }
    return missing
}
