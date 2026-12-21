'use client'

import React, { useMemo, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  Package,
  Search,
  Truck,
  X,
} from 'lucide-react'
import { BareButton } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProductThumbnail } from '@/components/ui/product-thumbnail'
import { cn } from '@/lib/utils'
import type {
  QuickMarginInputMode,
  QuickMarginProductOption,
} from './quick-margin.types'
import {
  formatCurrency,
  formatPct1,
} from './quick-margin.types'
import styles from './quick-margin.module.css'

export interface QuickMarginSimulatorProps {
  inputMode: QuickMarginInputMode
  onInputModeChange: (mode: QuickMarginInputMode) => void
  price: number
  onPriceChange: (value: number) => void
  marginInput: number
  onMarginInputChange: (value: number) => void
  volume: number
  onVolumeChange: (value: number) => void
  cmv: number
  onCmvChange: (value: number) => void
  taxCredit: number
  onTaxCreditChange: (value: number) => void
  freightDisplayValue: number
  isCustomFreight: boolean
  customFreightLabel: string | null
  defaultFreightHint: string
  onFreightChange: (value: number) => void
  onResetFreight: () => void
  onOpenShippingCalculator: () => void
  ads: number
  onAdsChange: (value: number) => void
  otherCosts: number
  onOtherCostsChange: (value: number) => void
  derivedMarginPct: number | null
  derivedPrice: number | null
  isLoss: boolean
  selectedProduct: QuickMarginProductOption | null
  products: QuickMarginProductOption[]
  isLoadingProducts: boolean
  onSelectProduct: (product: QuickMarginProductOption) => void
  onClearProduct: () => void
  skuLinkStatus: 'idle' | 'applied' | 'missing'
  requestedSku: string
}

function getProductImage(product: QuickMarginProductOption): string | null {
  const value = product as unknown as {
    imageUrl?: string | null
    image_url?: string | null
    image?: string | null
    thumbnail?: string | null
  }
  return value.imageUrl ?? value.image_url ?? value.image ?? value.thumbnail ?? null
}

function getProductCmv(product: QuickMarginProductOption): number {
  const value = product as unknown as {
    cmv?: number
    costPrice?: number
    cost?: number
  }
  if (typeof value.cmv === 'number' && Number.isFinite(value.cmv)) return value.cmv
  if (typeof value.costPrice === 'number' && Number.isFinite(value.costPrice)) return value.costPrice
  if (typeof value.cost === 'number' && Number.isFinite(value.cost)) return value.cost
  return 0
}

function getProductKey(product: QuickMarginProductOption): string {
  const value = product as unknown as { id?: string | number; sku?: string; name?: string }
  return String(value.id ?? value.sku ?? value.name ?? '')
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function formatDisplayNumber(value: number, digits: number): string {
  if (!Number.isFinite(value)) return ''
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function parseLocalizedNumber(raw: string): number {
  if (raw.includes(',')) {
    return Number(raw.replace(/\./g, '').replace(',', '.'))
  }
  return Number(raw)
}

interface NumberBoxProps {
  value: number
  onChange: (value: number) => void
  unit: string
  ariaLabel: string
  step?: number
  min?: number
  digits?: number
  title?: string
}

function NumberBox({
  value,
  onChange,
  unit,
  ariaLabel,
  min = 0,
  digits = 2,
  title,
}: NumberBoxProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const displayValue = draft ?? formatDisplayNumber(value, digits)

  return (
    <div className={styles.numberBox}>
      <span className={styles.numberBoxUnit}>{unit}</span>
      <input
        className={styles.numberBoxInput}
        type="text"
        inputMode={digits === 0 ? 'numeric' : 'decimal'}
        value={displayValue}
        aria-label={ariaLabel}
        title={title}
        onFocus={(event) => {
          setDraft(
            value === 0 ? '' : formatDisplayNumber(value, digits).replace(/\./g, ''),
          )
          event.currentTarget.select()
        }}
        onChange={(event) => {
          const raw = event.target.value.replace(/[^\d.,]/g, '')
          setDraft(raw)
          if (raw === '') {
            onChange(0)
            return
          }
          const parsed = parseLocalizedNumber(raw)
          if (Number.isFinite(parsed) && parsed >= min) onChange(parsed)
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur()
          }
        }}
      />
    </div>
  )
}

export function QuickMarginSimulator({
  inputMode,
  onInputModeChange,
  price,
  onPriceChange,
  marginInput,
  onMarginInputChange,
  volume,
  onVolumeChange,
  cmv,
  onCmvChange,
  taxCredit,
  onTaxCreditChange,
  freightDisplayValue,
  isCustomFreight,
  customFreightLabel,
  defaultFreightHint,
  onFreightChange,
  onResetFreight,
  onOpenShippingCalculator,
  ads,
  onAdsChange,
  otherCosts,
  onOtherCostsChange,
  derivedMarginPct,
  derivedPrice,
  isLoss,
  selectedProduct,
  products,
  isLoadingProducts,
  onSelectProduct,
  onClearProduct,
  skuLinkStatus,
  requestedSku,
}: QuickMarginSimulatorProps) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)

  const selectedProductKey = selectedProduct ? getProductKey(selectedProduct) : null

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeSearch(query)
    if (!normalizedQuery) return products
    return products.filter((product) => {
      const haystack = normalizeSearch(`${product.name} ${product.sku}`)
      return haystack.includes(normalizedQuery)
    })
  }, [products, query])

  const derivedDisplay =
    inputMode === 'price'
      ? derivedMarginPct !== null
        ? formatPct1(derivedMarginPct)
        : '—'
      : derivedPrice !== null
        ? formatCurrency(derivedPrice)
        : '—'

  return (
    <section className={styles.parameters}>
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Simulador</h2>
        <div className={styles.choice} role="group" aria-label="Modo de cálculo">
          <BareButton
            type="button"
            className={cn(styles.choiceButton, inputMode === 'price' && styles.chosen)}
            aria-pressed={inputMode === 'price'}
            onClick={() => onInputModeChange('price')}
          >
            Por preço
          </BareButton>
          <BareButton
            type="button"
            className={cn(styles.choiceButton, inputMode === 'margin' && styles.chosen)}
            aria-pressed={inputMode === 'margin'}
            onClick={() => onInputModeChange('margin')}
          >
            Por margem
          </BareButton>
        </div>
      </div>

      <div className={styles.quoteProduct}>
        <Popover
          open={pickerOpen}
          onOpenChange={(open) => {
            setPickerOpen(open)
            if (!open) setQuery('')
          }}
        >
          <PopoverTrigger asChild>
            <BareButton
              type="button"
              className={styles.selectSku}
              title="Escolher produto do catálogo"
              aria-label="Selecionar produto"
              aria-haspopup="listbox"
              aria-expanded={pickerOpen}
            >
              {selectedProduct ? (
                <>
                  <ProductThumbnail
                    src={getProductImage(selectedProduct)}
                    alt={selectedProduct.name}
                    size="sm"
                    fallbackIcon={<Package className="size-4 text-[var(--aurora-muted)]" />}
                  />
                  <span className={styles.selectSkuMeta}>
                    <b>{selectedProduct.name}</b>
                    <small>{selectedProduct.sku}</small>
                  </span>
                  <ChevronDown
                    className={cn(
                      'size-4 shrink-0 transition-transform',
                      pickerOpen && 'rotate-180'
                    )}
                  />
                </>
              ) : (
                <>
                  <Package className="size-[18px] shrink-0" />
                  <span>{isLoadingProducts ? 'Carregando produtos...' : 'Selecionar produto'}</span>
                  <ChevronDown
                    className={cn(
                      'size-4 shrink-0 transition-transform',
                      pickerOpen && 'rotate-180'
                    )}
                  />
                </>
              )}
            </BareButton>
          </PopoverTrigger>

          <PopoverContent
            align="start"
            sideOffset={6}
            className="w-[min(420px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-0 text-[var(--aurora-ink)] shadow-lg shadow-black/[0.08]"
            onOpenAutoFocus={(event) => {
              event.preventDefault()
              searchInputRef.current?.focus()
            }}
          >
            <div className="flex items-center gap-2 border-b border-[var(--aurora-line)] px-3">
              <Search
                className="size-4 shrink-0 text-[var(--aurora-muted)]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nome ou SKU..."
                aria-label="Buscar produto por nome ou SKU"
                autoComplete="off"
                spellCheck={false}
                className="h-11 w-full min-w-0 border-0 bg-transparent text-[13px] text-[var(--aurora-ink)] outline-none placeholder:text-[var(--aurora-muted)]"
              />
              {query && (
                <BareButton
                  type="button"
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[var(--aurora-muted)] transition-colors hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)]"
                  onClick={() => {
                    setQuery('')
                    searchInputRef.current?.focus()
                  }}
                  aria-label="Limpar busca"
                >
                  <X className="size-3.5" />
                </BareButton>
              )}
            </div>

            <div
              className={cn(styles.pickerList, 'max-h-72 overflow-y-auto p-1.5')}
              role="listbox"
              aria-label="Produtos disponíveis"
            >
              {isLoadingProducts ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Carregando produtos...
                </p>
              ) : filteredProducts.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Nenhum produto encontrado.
                </p>
              ) : (
                filteredProducts.map((product) => {
                  const productKey = getProductKey(product)
                  const isSelected = selectedProductKey === productKey
                  return (
                    <button
                      key={productKey}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      className={cn(styles.pickerItem, isSelected && styles.pickerItemActive)}
                      onClick={() => {
                        onSelectProduct(product)
                        setPickerOpen(false)
                        setQuery('')
                      }}
                    >
                      <ProductThumbnail
                        src={getProductImage(product)}
                        alt={product.name}
                        size="sm"
                        className="shrink-0 rounded-lg border border-[var(--aurora-line)] bg-[var(--aurora-hover)]"
                        fallbackIcon={<Package className="size-4 text-[var(--aurora-muted)]" />}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
                        <b className="truncate text-[13.5px] font-medium leading-snug text-[var(--aurora-ink)]">
                          {product.name}
                        </b>
                        <span className="flex min-w-0 items-center gap-1.5 text-xs leading-snug text-[var(--aurora-muted)]">
                          <span className="truncate">{product.sku}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0 tabular-nums">
                            {formatCurrency(getProductCmv(product))}
                          </span>
                        </span>
                      </span>
                      {isSelected && (
                        <Check
                          className="size-4 shrink-0 text-[var(--aurora-purple)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </PopoverContent>
        </Popover>

        {selectedProduct && (
          <BareButton
            type="button"
            className={styles.selectSkuClear}
            onClick={onClearProduct}
            title="Desvincular produto"
            aria-label="Desvincular produto"
          >
            <X className="size-4" />
          </BareButton>
        )}
      </div>

      {skuLinkStatus === 'missing' && (
        <p className={styles.skuWarning} role="status">
          O SKU “{requestedSku}” do link não está no inventário carregado. Selecione o
          produto manualmente; custo e crédito não foram preenchidos.
        </p>
      )}

      <div className={styles.formGrid}>
        <div className={cn(styles.quoteField, styles.quoteFieldPrimary)}>
          <span>{inputMode === 'price' ? 'Preço de venda' : 'Margem desejada'}</span>
          {inputMode === 'price' ? (
            <NumberBox
              key="price"
              value={price}
              onChange={onPriceChange}
              unit="R$"
              ariaLabel="Preço de venda"
              step={0.01}
              digits={2}
            />
          ) : (
            <NumberBox
              key="margin"
              value={marginInput}
              onChange={onMarginInputChange}
              unit="%"
              ariaLabel="Margem desejada"
              step={0.1}
              digits={2}
            />
          )}
        </div>

        <div className={styles.quoteField}>
          <span>Volume mensal</span>
          <NumberBox
            value={volume}
            onChange={onVolumeChange}
            unit="un."
            ariaLabel="Volume mensal"
            step={1}
            digits={0}
          />
        </div>

        <div className={styles.quoteField}>
          <span>CMV por unidade</span>
          <NumberBox
            value={cmv}
            onChange={onCmvChange}
            unit="R$"
            ariaLabel="CMV por unidade"
            step={0.01}
            digits={2}
          />
        </div>

        <div className={styles.quoteField}>
          <span>Crédito fiscal por un.</span>
          <NumberBox
            value={taxCredit}
            onChange={onTaxCreditChange}
            unit="R$"
            ariaLabel="Crédito fiscal por unidade"
            step={0.01}
            digits={2}
          />
        </div>

        <div className={styles.quoteField}>
          <div className={styles.quoteFieldLabelRow}>
            <span>Frete por unidade</span>
            <span className="ml-auto flex items-center gap-1.5">
              <BareButton
                type="button"
                className={styles.freightTrigger}
                onClick={onOpenShippingCalculator}
                title="Calcular frete nos Correios"
              >
                <Truck className="size-3.5" />
                Correios
              </BareButton>
              {isCustomFreight && (
                <BareButton
                  type="button"
                  className={styles.freightPill}
                  onClick={onResetFreight}
                  title="Restaurar frete padrão do canal"
                  aria-label="Restaurar frete padrão do canal"
                >
                  <X className="size-3" />
                  Padrão
                </BareButton>
              )}
            </span>
          </div>
          <NumberBox
            value={freightDisplayValue}
            onChange={onFreightChange}
            unit="R$"
            ariaLabel="Frete por unidade"
            step={0.01}
            digits={2}
            title={customFreightLabel || defaultFreightHint}
          />
        </div>

        <div className={styles.quoteField}>
          <span>Anúncios por mês</span>
          <NumberBox
            value={ads}
            onChange={onAdsChange}
            unit="R$"
            ariaLabel="Anúncios por mês"
            step={1}
            digits={2}
          />
        </div>

        <div className={styles.quoteField}>
          <span>Outros custos mensais</span>
          <NumberBox
            value={otherCosts}
            onChange={onOtherCostsChange}
            unit="R$"
            ariaLabel="Outros custos mensais"
            step={1}
            digits={2}
          />
        </div>

        <div className={cn(styles.quoteField, styles.derived)}>
          <span>{inputMode === 'price' ? 'Margem líquida' : 'Preço sugerido'}</span>
          <output
            className={cn(styles.derivedOutput, isLoss && styles.derivedNegative)}
            aria-live="polite"
          >
            {derivedDisplay}
          </output>
        </div>
      </div>

    </section>
  )
}
