import type { CorreiosParty } from "@/hooks/use-correios"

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

export function partyPresets(role: "remetente" | "destinatario", select: (party: CorreiosParty) => void) {
  const email = "atendimento@novoon.com.br"
  return [
    { id: "lisalog", label: "LisaLog", onSelect: () => select(buildLisaLogParty(email)) },
    {
      id: "assistencia",
      label: "Assistência Técnica",
      onSelect: () => {
        const party = buildAssistenciaParty()
        if (role === "remetente") party.email = email
        select(party)
      },
    },
  ]
}
