"use client"

import React, { useState } from "react"
import { Building2, MapPin, Search } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { CorreiosParty, useLookupCorreiosCep } from "@/hooks/use-correios"

export interface PartyPresetOption {
  id: string
  label: string
  onSelect: () => void
}

interface PartyFormCardProps {
  title: string
  subtitle?: string
  party: CorreiosParty
  onChange: (next: CorreiosParty) => void
  presets?: PartyPresetOption[]
  emailRequired?: boolean
}

export function PartyFormCard({
  title,
  subtitle,
  party,
  onChange,
  presets,
  emailRequired = false,
}: PartyFormCardProps) {
  const { mutateAsync: lookupCep } = useLookupCorreiosCep()
  const [cepLoading, setCepLoading] = useState(false)

  const updateField = <K extends keyof CorreiosParty>(key: K, value: CorreiosParty[K]) => {
    onChange({ ...party, [key]: value })
  }

  const updateAddress = (key: keyof CorreiosParty["endereco"], value: string) => {
    onChange({
      ...party,
      endereco: {
        ...party.endereco,
        [key]: value,
      },
    })
  }

  const handleCepLookup = async () => {
    const clean = (party.endereco.cep || "").replace(/\D/g, "")
    if (clean.length !== 8) {
      toast.error("Informe um CEP com 8 dígitos para consultar.")
      return
    }
    setCepLoading(true)
    try {
      const res = await lookupCep(clean)
      onChange({
        ...party,
        endereco: {
          ...party.endereco,
          cep: res.cep,
          logradouro: res.logradouro || party.endereco.logradouro,
          complemento: res.complemento || party.endereco.complemento,
          bairro: res.bairro || party.endereco.bairro,
          cidade: res.cidade || party.endereco.cidade,
          uf: res.uf || party.endereco.uf,
        },
      })
      toast.success(`Endereço preenchido: ${res.cidade}/${res.uf}`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "CEP não encontrado."
      toast.error("Não foi possível consultar o CEP", { description: msg })
    } finally {
      setCepLoading(false)
    }
  }

  return (
    <Card className="border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {presets && presets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => (
              <Button
                key={preset.id}
                type="button"
                variant="outline"
                size="sm"
                onClick={preset.onSelect}
                className="h-7 text-xs gap-1.5"
              >
                <Building2 className="w-3.5 h-3.5" />
                {preset.label}
              </Button>
            ))}
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-7 space-y-1">
            <Label className="text-[11px] font-medium">Nome completo / Razão social *</Label>
            <Input
              value={party.nome}
              maxLength={50}
              onChange={(e) => updateField("nome", e.target.value)}
              placeholder="Ex.: Nome e Sobrenome"
              className="h-8 text-xs"
            />
          </div>
          <div className="sm:col-span-5 space-y-1">
            <Label className="text-[11px] font-medium">CPF / CNPJ *</Label>
            <Input
              value={party.cpf_cnpj || ""}
              maxLength={18}
              onChange={(e) => updateField("cpf_cnpj", e.target.value)}
              placeholder="Somente números ou formatado"
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 space-y-1">
            <Label className="text-[11px] font-medium">
              E-mail {emailRequired ? "*" : "(opcional)"}
            </Label>
            <Input
              type="email"
              value={party.email || ""}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="contato@dominio.com"
              className="h-8 text-xs"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label className="text-[11px] font-medium">DDD</Label>
            <Input
              value={party.ddd_celular || ""}
              maxLength={2}
              onChange={(e) => updateField("ddd_celular", e.target.value.replace(/\D/g, ""))}
              placeholder="47"
              className="h-8 text-xs font-mono"
            />
          </div>
          <div className="sm:col-span-4 space-y-1">
            <Label className="text-[11px] font-medium">Celular (9 dígitos)</Label>
            <Input
              value={party.celular || ""}
              maxLength={9}
              onChange={(e) => updateField("celular", e.target.value.replace(/\D/g, ""))}
              placeholder="999998888"
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1 border-t border-border/50">
          <div className="sm:col-span-4 space-y-1">
            <Label className="text-[11px] font-medium flex items-center gap-1">
              <MapPin className="w-3 h-3 text-muted-foreground" /> CEP *
            </Label>
            <div className="flex gap-1.5">
              <Input
                value={party.endereco.cep}
                maxLength={9}
                onChange={(e) => updateAddress("cep", e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    handleCepLookup()
                  }
                }}
                placeholder="88316001"
                className="h-8 text-xs font-mono"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCepLookup}
                disabled={cepLoading}
                className="h-8 px-2.5 shrink-0"
                title="Buscar endereço pelo CEP"
              >
                {cepLoading ? <Spinner className="w-3.5 h-3.5" /> : <Search className="w-3.5 h-3.5" />}
              </Button>
            </div>
          </div>

          <div className="sm:col-span-6 space-y-1">
            <Label className="text-[11px] font-medium">Logradouro *</Label>
            <Input
              value={party.endereco.logradouro}
              maxLength={50}
              onChange={(e) => updateAddress("logradouro", e.target.value)}
              placeholder="Rua / Avenida / Rodovia"
              className="h-8 text-xs"
            />
          </div>

          <div className="sm:col-span-2 space-y-1">
            <Label className="text-[11px] font-medium">Número *</Label>
            <Input
              value={party.endereco.numero}
              maxLength={6}
              onChange={(e) => updateAddress("numero", e.target.value)}
              placeholder="1001"
              className="h-8 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4 space-y-1">
            <Label className="text-[11px] font-medium">Complemento</Label>
            <Input
              value={party.endereco.complemento || ""}
              maxLength={30}
              onChange={(e) => updateAddress("complemento", e.target.value)}
              placeholder="Sala / Apto / Galpão"
              className="h-8 text-xs"
            />
          </div>
          <div className="sm:col-span-3 space-y-1">
            <Label className="text-[11px] font-medium">Bairro *</Label>
            <Input
              value={party.endereco.bairro}
              maxLength={30}
              onChange={(e) => updateAddress("bairro", e.target.value)}
              placeholder="Bairro"
              className="h-8 text-xs"
            />
          </div>
          <div className="sm:col-span-3 space-y-1">
            <Label className="text-[11px] font-medium">Cidade *</Label>
            <Input
              value={party.endereco.cidade}
              maxLength={30}
              onChange={(e) => updateAddress("cidade", e.target.value)}
              placeholder="Cidade"
              className="h-8 text-xs"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label className="text-[11px] font-medium">UF *</Label>
            <Input
              value={party.endereco.uf}
              maxLength={2}
              onChange={(e) => updateAddress("uf", e.target.value.toUpperCase())}
              placeholder="SC"
              className="h-8 text-xs font-mono uppercase"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
