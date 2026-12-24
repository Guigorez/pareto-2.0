"use client"

import React, { useState } from "react"
import { Building2, MapPin, Search } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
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

const fieldClass =
  "h-9 rounded-lg border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 text-[13px] text-[var(--aurora-ink)] shadow-none transition-[border-color,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] placeholder:text-[var(--aurora-soft)] focus-visible:border-[var(--aurora-purple)] focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--aurora-purple)_20%,transparent)] motion-reduce:transition-none dark:border-[var(--aurora-line)] dark:bg-[var(--aurora-canvas)] dark:text-[var(--aurora-ink)]"
const labelClass = "text-[12px] font-medium text-[var(--aurora-muted)]"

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
    <section className="flex animate-enter-smooth flex-col gap-4 bg-transparent text-[var(--aurora-ink)] motion-reduce:animate-none">
      <header className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] leading-tight font-semibold tracking-tight text-[var(--aurora-ink)]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[var(--aurora-muted)]">{subtitle}</p>
          )}
        </div>
        {presets && presets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((preset) => (
              <Button
                key={preset.id}
                type="button"
                variant="ghost"
                size="sm"
                onClick={preset.onSelect}
                className="group h-7 max-sm:h-9 gap-1.5 rounded-lg border-0 bg-[var(--aurora-tint)] px-2.5 text-xs font-medium text-[var(--aurora-deep)] shadow-none transition-[background-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[color-mix(in_srgb,var(--aurora-purple)_14%,var(--aurora-tint))] hover:text-[var(--aurora-deep)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.97] motion-reduce:transition-none dark:bg-[var(--aurora-tint)] dark:text-[var(--aurora-deep)]"
              >
                <Building2 className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transition-none" />
                {preset.label}
              </Button>
            ))}
          </div>
        )}
      </header>

      <div className="space-y-3.5 text-xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="space-y-1 sm:col-span-7">
            <Label className={labelClass}>Nome completo / Razão social *</Label>
            <Input
              value={party.nome}
              maxLength={50}
              onChange={(e) => updateField("nome", e.target.value)}
              placeholder="Ex.: Nome e Sobrenome"
              className={fieldClass}
            />
          </div>
          <div className="space-y-1 sm:col-span-5">
            <Label className={labelClass}>CPF / CNPJ *</Label>
            <Input
              value={party.cpf_cnpj || ""}
              maxLength={18}
              onChange={(e) => updateField("cpf_cnpj", e.target.value)}
              placeholder="Somente números ou formatado"
              className={cn(fieldClass, "font-mono tabular-nums")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="space-y-1 sm:col-span-6">
            <Label className={labelClass}>
              E-mail {emailRequired ? "*" : "(opcional)"}
            </Label>
            <Input
              type="email"
              value={party.email || ""}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="contato@dominio.com"
              className={fieldClass}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className={labelClass}>DDD</Label>
            <Input
              value={party.ddd_celular || ""}
              maxLength={2}
              onChange={(e) => updateField("ddd_celular", e.target.value.replace(/\D/g, ""))}
              placeholder="47"
              className={cn(fieldClass, "font-mono tabular-nums")}
            />
          </div>
          <div className="space-y-1 sm:col-span-4">
            <Label className={labelClass}>Celular (9 dígitos)</Label>
            <Input
              value={party.celular || ""}
              maxLength={9}
              onChange={(e) => updateField("celular", e.target.value.replace(/\D/g, ""))}
              placeholder="999998888"
              className={cn(fieldClass, "font-mono tabular-nums")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 border-t border-[var(--aurora-line)] pt-3 sm:grid-cols-12">
          <div className="space-y-1 sm:col-span-4">
            <Label className={cn(labelClass, "flex items-center gap-1")}>
              <MapPin className="h-3 w-3 text-[var(--aurora-muted)]" /> CEP *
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
                className={cn(fieldClass, "font-mono tabular-nums")}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCepLookup}
                disabled={cepLoading}
                className="group h-9 max-sm:h-10 max-sm:w-10 shrink-0 rounded-lg border-[var(--aurora-line)] bg-[var(--aurora-canvas)] px-3 text-[var(--aurora-purple)] shadow-none transition-[background-color,color,border-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-purple)] motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.94] motion-reduce:transition-none dark:border-[var(--aurora-line)] dark:bg-[var(--aurora-canvas)] dark:text-[var(--aurora-purple)] dark:hover:bg-[var(--aurora-hover)]"
                title="Buscar endereço pelo CEP"
                aria-label="Buscar endereço pelo CEP"
              >
                {cepLoading ? (
                  <Spinner className="w-3.5 h-3.5" />
                ) : (
                  <Search className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transition-none" />
                )}
              </Button>
            </div>
          </div>

          <div className="space-y-1 sm:col-span-6">
            <Label className={labelClass}>Logradouro *</Label>
            <Input
              value={party.endereco.logradouro}
              maxLength={50}
              onChange={(e) => updateAddress("logradouro", e.target.value)}
              placeholder="Rua / Avenida / Rodovia"
              className={fieldClass}
            />
          </div>

          <div className="space-y-1 sm:col-span-2">
            <Label className={labelClass}>Número *</Label>
            <Input
              value={party.endereco.numero}
              maxLength={6}
              onChange={(e) => updateAddress("numero", e.target.value)}
              placeholder="1001"
              className={cn(fieldClass, "font-mono tabular-nums")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <div className="space-y-1 sm:col-span-4">
            <Label className={labelClass}>Complemento</Label>
            <Input
              value={party.endereco.complemento || ""}
              maxLength={30}
              onChange={(e) => updateAddress("complemento", e.target.value)}
              placeholder="Sala / Apto / Galpão"
              className={fieldClass}
            />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <Label className={labelClass}>Bairro *</Label>
            <Input
              value={party.endereco.bairro}
              maxLength={30}
              onChange={(e) => updateAddress("bairro", e.target.value)}
              placeholder="Bairro"
              className={fieldClass}
            />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <Label className={labelClass}>Cidade *</Label>
            <Input
              value={party.endereco.cidade}
              maxLength={30}
              onChange={(e) => updateAddress("cidade", e.target.value)}
              placeholder="Cidade"
              className={fieldClass}
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className={labelClass}>UF *</Label>
            <Input
              value={party.endereco.uf}
              maxLength={2}
              onChange={(e) => updateAddress("uf", e.target.value.toUpperCase())}
              placeholder="SC"
              className={cn(fieldClass, "font-mono uppercase")}
            />
          </div>
        </div>
      </div>
    </section>
  )
}
