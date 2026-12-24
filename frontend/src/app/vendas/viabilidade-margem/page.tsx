'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { motion, useReducedMotion, type MotionProps } from "framer-motion"
import {
  Check,
  ChevronDown,
  MessageSquare,
  RotateCcw,
  Store,
} from "lucide-react"
import { BareButton } from "@/components/ui/button"
import { AURORA_EASE } from "@/components/aurora/AuroraMotion"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { useFinancialConfigs, useMarketplaceConfigs } from "@/hooks/use-app-config"
import {
  resolveBilledWeightKg,
  resolveChannelConfig,
  simulateChannelEconomics,
  estimateMarketplaceTargetPrice,
} from "@/lib/marketplace-rules"
import { ShippingCalculatorModal } from "@/components/modules/shipping/ShippingCalculatorModal"
import { findInventoryItemBySku } from "@/features/sales-dashboard/sku-prefill"
import styles from "@/components/modules/sales/quick-margin/quick-margin.module.css"
import {
  MARKETPLACE_CHANNELS,
  getMarketplaceChannel,
  type MarketplaceId,
  type QuickMarginBasis,
  type QuickMarginInputMode,
  type QuickMarginProductOption,
} from "@/components/modules/sales/quick-margin/quick-margin.types"
import { QuickMarginSimulator } from "@/components/modules/sales/quick-margin/QuickMarginSimulator"
import { QuickMarginFlow } from "@/components/modules/sales/quick-margin/QuickMarginFlow"
import {
  QuickMarginCompareTable,
  type CompareChannelRow,
} from "@/components/modules/sales/quick-margin/QuickMarginCompareTable"
import { QuickMarginBreakdownDialog } from "@/components/modules/sales/quick-margin/QuickMarginDialogs"

const MARKETPLACE_ALIASES: Record<string, MarketplaceId> = {
  ml: "ML",
  meli: "ML",
  mercadolivre: "ML",
  amazon: "AMAZON",
  shopee: "SHOPEE",
  magalu: "MAGALU",
  magazineluiza: "MAGALU",
  site: "SITE",
  siteproprio: "SITE",
  tiktok: "TIKTOK",
  tiktokshop: "TIKTOK",
  geral: "GERAL",
  erp: "GERAL",
}

function resolveRequestedMarketplace(raw: string): MarketplaceId | null {
  const normalized = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
  if (!normalized) return null
  const direct = MARKETPLACE_CHANNELS.find(
    (channel) => channel.id.toLowerCase() === normalized
  )
  if (direct) return direct.id
  return MARKETPLACE_ALIASES[normalized] ?? null
}

export default function RevenueCalculatorPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.page} data-aurora-full-bleed="true">
          <div className="flex min-h-[320px] items-center justify-center py-16 motion-safe:animate-enter-smooth">
            <Spinner size="lg" />
          </div>
        </div>
      }
    >
      <RevenueCalculatorContent />
    </Suspense>
  )
}

function RevenueCalculatorContent() {
  const searchParams = useSearchParams()
  const reducedMotion = useReducedMotion() ?? false
  const enterMotion = (delay = 0): MotionProps => ({
    initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: reducedMotion ? { duration: 0 } : { duration: 0.42, ease: AURORA_EASE, delay },
  })
  const requestedSku = (searchParams.get("sku") || "").trim()
  const requestedChannel = (searchParams.get("channel") || "").trim()

  // Estado do formulário — valores de exemplo iniciais.
  const [price, setPrice] = useState<number>(99.90)
  const [volume, setVolume] = useState<number>(100)
  const [cmv, setCmv] = useState<number>(30.00)
  const [taxCredit, setTaxCredit] = useState<number>(2.50)
  const [taxCreditOverride, setTaxCreditOverride] = useState<number | null>(null)
  const [ads, setAds] = useState<number>(500)
  const [otherCosts, setOtherCosts] = useState<number>(100)
  const [marketplace, setMarketplace] = useState<MarketplaceId>('ML')
  const [inputMode, setInputMode] = useState<QuickMarginInputMode>('price')
  const [marginInput, setMarginInput] = useState<number>(20)
  const [basis, setBasis] = useState<QuickMarginBasis>('lot')

  const [productName, setProductName] = useState("")
  const [selectedSku, setSelectedSku] = useState<string | null>(null)
  const [skuLinkStatus, setSkuLinkStatus] = useState<"idle" | "applied" | "missing">("idle")
  const appliedSkuRef = useRef<string | null>(null)

  const [channelMenuOpen, setChannelMenuOpen] = useState(false)
  const [breakdownOpen, setBreakdownOpen] = useState(false)
  const [shippingModalOpen, setShippingModalOpen] = useState(false)
  const [customFreightPerUnit, setCustomFreightPerUnit] = useState<number | null>(null)
  const [selectedFreightName, setSelectedFreightName] = useState<string | null>(null)

  const { data: inventory = [], isLoading } = useInventory(200)
  const { data: catalogData = [] } = useProductProfileCatalog('', true)
  const configs = useFinancialConfigs()
  const { marketplaceConfigs } = useMarketplaceConfigs()

  // The Vendas table shortcut passes the SKU so the simulator opens with the
  // right product, CMV and tax-credit lookup. It applies once per URL value and
  // never overwrites a product the user picked manually afterwards.
  useEffect(() => {
    if (!requestedSku || isLoading) return
    if (appliedSkuRef.current === requestedSku) return

    appliedSkuRef.current = requestedSku
    const item = findInventoryItemBySku(inventory, requestedSku)
    if (!item) {
      // URL + async inventory are external inputs for this form; applying them
      // once on arrival is the intended synchronization, not a derived render.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSkuLinkStatus("missing")
      return
    }

    setProductName(item.product_name || "")
    setSelectedSku(item.material_id.toString())
    setCmv(item.cost_price || 0)
    setTaxCreditOverride(null)
    setSkuLinkStatus("applied")
  }, [requestedSku, inventory, isLoading])

  // The Meta de Vendas margin shortcut passes ?sku=...&channel=..., so the
  // simulator opens already on that channel. Applies once per URL value.
  const appliedChannelRef = useRef<string | null>(null)
  useEffect(() => {
    if (!requestedChannel) return
    if (appliedChannelRef.current === requestedChannel) return

    const resolved = resolveRequestedMarketplace(requestedChannel)
    if (!resolved) return

    appliedChannelRef.current = requestedChannel
    // URL params are external inputs applied once on arrival, mirroring the
    // SKU deep-link effect above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMarketplace(resolved)
  }, [requestedChannel])

  const productOptions = useMemo<QuickMarginProductOption[]>(() => {
    const catalogBySku = new Map<string, (typeof catalogData)[number]>()
    catalogData.forEach((entry) => {
      const key = entry.product_sku?.trim()
      if (key) catalogBySku.set(key, entry)
    })

    return inventory.map((item) => {
      const sku = (item.sku || "").trim()
      const catalog = sku ? catalogBySku.get(sku) : undefined
      return {
        materialId: item.material_id.toString(),
        sku: sku || item.material_id.toString(),
        name: catalog?.display_name?.trim() || item.product_name || `Produto ${item.material_id}`,
        cost: catalog?.cost_price ?? item.cost_price ?? 0,
        imageUrl: catalog?.image_url ?? null,
        taxCredit: catalog?.tax_credit ?? 0,
      }
    })
  }, [inventory, catalogData])

  const taxCreditMap = useMemo(() => {
    const m: Record<string, number> = {}
    catalogData.forEach((item) => {
      if (item.product_sku) m[item.product_sku.trim()] = item.tax_credit || 0
    })
    return m
  }, [catalogData])

  const selectedTaxCredit = useMemo(() => {
    if (!selectedSku) return null
    const currentItem = inventory.find((i) => i.material_id.toString() === selectedSku)
    const skuToLook = currentItem?.sku?.trim() || selectedSku
    return taxCreditMap[skuToLook] ?? 0
  }, [selectedSku, inventory, taxCreditMap])

  const selectedProfile = useMemo(() => {
    if (!selectedSku) return null
    const currentItem = inventory.find((i) => i.material_id.toString() === selectedSku)
    const skuToLook = currentItem?.sku?.trim() || selectedSku
    const nameToLook = (productName || currentItem?.product_name || "").trim().toLowerCase()

    return (
      catalogData.find((c) => c.product_sku?.trim() === skuToLook) ||
      catalogData.find((c) => c.product_sku?.trim().toLowerCase() === skuToLook.toLowerCase()) ||
      catalogData.find((c) => nameToLook && c.erp_name?.trim().toLowerCase() === nameToLook) ||
      catalogData.find((c) => nameToLook && c.erp_name?.trim().toLowerCase().includes(nameToLook))
    )
  }, [selectedSku, inventory, catalogData, productName])

  const selectedProduct = useMemo(
    () =>
      selectedSku
        ? productOptions.find((option) => option.materialId === selectedSku) ?? null
        : null,
    [selectedSku, productOptions]
  )

  const effectiveTaxCredit = selectedSku
    ? (taxCreditOverride ?? selectedTaxCredit ?? 0)
    : taxCredit

  const selectedBilledWeightKg = useMemo(
    () =>
      resolveBilledWeightKg(
        selectedProfile?.weight_kg,
        selectedProfile?.length_cm,
        selectedProfile?.width_cm,
        selectedProfile?.height_cm
      ),
    [selectedProfile]
  )

  const currentMktData = useMemo(
    () => resolveChannelConfig(marketplace, marketplaceConfigs, configs),
    [marketplace, marketplaceConfigs, configs]
  )
  const freightRate = currentMktData.freightRate
  const taxRate = currentMktData.taxRate
  const logisticsPerUnit =
    (configs.logistics_fixed_per_order || 0) + (configs.logistics_fixed_per_item || 0)

  const activeChannel = getMarketplaceChannel(marketplace)

  const calculatedPrice = useMemo(() => {
    if (inputMode === 'price') return price > 0 ? price : null
    if (volume <= 0) return null

    const targetMargin = marginInput / 100
    const customFreightTotal = customFreightPerUnit !== null ? customFreightPerUnit * volume : 0
    const fixedOtherPerUnit = (ads + otherCosts + customFreightTotal) / volume
    const fixedUnitCosts = cmv + logisticsPerUnit - effectiveTaxCredit + fixedOtherPerUnit
    const activeFreightRate = customFreightPerUnit !== null ? 0 : freightRate

    const targetPrice = estimateMarketplaceTargetPrice({
      seedPrice: (cmv * 1.5) || 100,
      fixedUnitCosts,
      freightRate: activeFreightRate,
      taxRate,
      logisticsRate: 0,
      adsRate: 0,
      targetMarginPct: targetMargin,
      marketplaceConfig: currentMktData.config,
      fallbackCommissionPercent: currentMktData.fallbackCommission,
      weightKg: customFreightPerUnit !== null ? null : selectedBilledWeightKg,
    })

    if (!Number.isFinite(targetPrice) || targetPrice <= 0) return null
    const roundedPrice = Number(targetPrice.toFixed(2))
    return roundedPrice > 0 ? roundedPrice : null
  }, [
    inputMode,
    price,
    marginInput,
    volume,
    cmv,
    logisticsPerUnit,
    effectiveTaxCredit,
    ads,
    otherCosts,
    freightRate,
    taxRate,
    customFreightPerUnit,
    currentMktData,
    selectedBilledWeightKg,
  ])

  const simulation = useMemo(
    () =>
      calculatedPrice !== null && calculatedPrice > 0 && volume > 0
        ? simulateChannelEconomics({
            price: calculatedPrice,
            volume,
            cmv,
            channel: marketplace,
            marketplaceConfigs,
            globalConfigs: configs,
            taxCreditPerUnit: effectiveTaxCredit,
            weightKg: selectedBilledWeightKg,
            adsTotal: ads,
            otherCostsTotal: otherCosts,
            customFreightPerUnit,
          })
        : null,
    [
      calculatedPrice,
      volume,
      cmv,
      marketplace,
      marketplaceConfigs,
      configs,
      effectiveTaxCredit,
      selectedBilledWeightKg,
      ads,
      otherCosts,
      customFreightPerUnit,
    ]
  )

  const freightDisplayValue = useMemo(() => {
    if (customFreightPerUnit !== null) return customFreightPerUnit
    const fallback = calculatedPrice ? calculatedPrice * currentMktData.freightRate : 0
    return Number((simulation?.resolvedFreight.amount ?? fallback).toFixed(2))
  }, [customFreightPerUnit, simulation, calculatedPrice, currentMktData.freightRate])

  const defaultFreightHint = useMemo(() => {
    if (simulation?.resolvedFreight.isRuleApplied) {
      if (simulation.resolvedFreight.belowFreeShippingMinPrice) {
        return "Frete por peso (isento abaixo do valor mínimo)"
      }
      const weightLabel =
        selectedBilledWeightKg !== null && Number.isFinite(selectedBilledWeightKg)
          ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(selectedBilledWeightKg)
          : "0"
      return `Frete por peso (${weightLabel} kg)`
    }
    return `Padrão do canal: ${(freightRate * 100).toFixed(1).replace('.', ',')}%`
  }, [simulation, selectedBilledWeightKg, freightRate])

  const compareRows = useMemo<CompareChannelRow[]>(() => {
    if (calculatedPrice === null || calculatedPrice <= 0 || volume <= 0) return []

    return MARKETPLACE_CHANNELS.map((channel) => ({
      channel,
      simulation: simulateChannelEconomics({
        price: calculatedPrice,
        volume,
        cmv,
        channel: channel.id,
        marketplaceConfigs,
        globalConfigs: configs,
        taxCreditPerUnit: effectiveTaxCredit,
        weightKg: selectedBilledWeightKg,
        adsTotal: ads,
        otherCostsTotal: otherCosts,
        customFreightPerUnit,
      }),
    }))
  }, [
    calculatedPrice,
    volume,
    cmv,
    marketplaceConfigs,
    configs,
    effectiveTaxCredit,
    selectedBilledWeightKg,
    ads,
    otherCosts,
    customFreightPerUnit,
  ])

  const handleInputModeChange = (mode: QuickMarginInputMode) => {
    if (mode === 'price' && inputMode === 'margin' && calculatedPrice !== null) {
      setPrice(calculatedPrice)
    }
    setInputMode(mode)
  }

  const handleSelectProduct = (product: QuickMarginProductOption) => {
    setProductName(product.name)
    setSelectedSku(product.materialId)
    setCmv(product.cost)
    setTaxCreditOverride(null)
  }

  const handleClearProduct = () => {
    setProductName("")
    setSelectedSku(null)
    setTaxCreditOverride(null)
  }

  const handleResetFreight = () => {
    setCustomFreightPerUnit(null)
    setSelectedFreightName(null)
  }

  const handleFreightChange = (value: number) => {
    setCustomFreightPerUnit(value)
    setSelectedFreightName(null)
  }

  const handleResetDefaults = () => {
    setPrice(99.90)
    setVolume(100)
    setCmv(30.00)
    setTaxCredit(2.50)
    setTaxCreditOverride(null)
    setAds(500)
    setOtherCosts(100)
    setMarketplace('ML')
    setInputMode('price')
    setMarginInput(20)
    setBasis('lot')
    setCustomFreightPerUnit(null)
    setSelectedFreightName(null)
    setProductName("")
    setSelectedSku(null)
    setSkuLinkStatus("idle")
  }

  return (
    <div className={styles.page} data-aurora-full-bleed="true">
      <header className={styles.coast}>
        <motion.div
          className={styles.coastVista}
          aria-hidden="true"
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.76, ease: AURORA_EASE }}
        >
          <div style={{ backgroundImage: "url(/aurora/paisagens/porto-claro.svg)" }} />
          <div style={{ backgroundImage: "url(/aurora/paisagens/porto-escuro.svg)" }} />
        </motion.div>
        <div className={styles.coastScrim} aria-hidden="true" />

        <div className={styles.coastCopy}>
          <motion.div
            className={styles.coastTitle}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: AURORA_EASE, delay: 0.04 }}
          >
            <h1>Margem rápida</h1>
            <span className={styles.coastDivider} aria-hidden="true" />
            <Link
              href="/tarefas?tab=colaboracao&canal=comercial"
              className={`${styles.teamButton} group`}
              title="Conversar em #comercial"
            >
              <MessageSquare
                className="size-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-6 group-active:scale-90 motion-reduce:transition-none motion-reduce:transform-none"
                aria-hidden="true"
              />
              <span>comercial</span>
            </Link>
          </motion.div>

          <motion.div
            className={styles.coastTools}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.38, ease: AURORA_EASE, delay: 0.1 }}
          >
            <Popover open={channelMenuOpen} onOpenChange={setChannelMenuOpen}>
              <PopoverTrigger asChild>
                <BareButton
                  type="button"
                  className={cn(styles.coastButton, styles.shopButton, "group")}
                  title="Selecionar canal de venda"
                  aria-label={`Canal de venda: ${activeChannel.label}`}
                >
                  <span
                    className={cn(
                      styles.marketMark,
                      activeChannel.darkBg && styles.marketMarkDark,
                      "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none motion-reduce:transform-none"
                    )}
                    style={
                      activeChannel.logo
                        ? undefined
                        : { background: 'var(--aurora-tint)', color: 'var(--aurora-deep)' }
                    }
                    aria-hidden="true"
                  >
                    {activeChannel.logo ? (
                      <Image
                        src={activeChannel.logo}
                        alt=""
                        width={19}
                        height={19}
                        className="size-full object-contain"
                      />
                    ) : (
                      <Store className="size-3.5" />
                    )}
                  </span>
                  <span>{activeChannel.label}</span>
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                      channelMenuOpen ? "rotate-180 motion-reduce:rotate-0" : "rotate-0"
                    )}
                    aria-hidden="true"
                  />
                </BareButton>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[var(--radix-popover-trigger-width)] p-1.5 bg-[var(--aurora-canvas)] border border-[var(--aurora-line)] text-[var(--aurora-ink)] rounded-xl shadow-lg"
              >
                <div className="px-2 py-1 text-[11px] font-medium text-[var(--aurora-muted)]">
                  Canal de venda
                </div>
                <div className="max-h-64 overflow-y-auto space-y-0.5 mt-1">
                  {MARKETPLACE_CHANNELS.map((channel) => {
                    const isSelected = channel.id === marketplace
                    return (
                      <BareButton
                        key={channel.id}
                        type="button"
                        onClick={() => {
                          setMarketplace(channel.id)
                          setChannelMenuOpen(false)
                        }}
                        className={cn(
                          "group w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-left cursor-pointer transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.98] motion-reduce:transition-none motion-reduce:transform-none",
                          isSelected
                            ? "bg-[var(--aurora-hover)] text-[var(--aurora-ink)] font-semibold"
                            : "text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)]"
                        )}
                      >
                        <span
                          className={cn(
                            styles.marketMark,
                            channel.darkBg && styles.marketMarkDark,
                            "transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none motion-reduce:transform-none"
                          )}
                          style={
                            channel.logo
                              ? undefined
                              : { background: 'var(--aurora-tint)', color: 'var(--aurora-deep)' }
                          }
                          aria-hidden="true"
                        >
                          {channel.logo ? (
                            <Image
                              src={channel.logo}
                              alt=""
                              width={19}
                              height={19}
                              className="size-full object-contain"
                            />
                          ) : (
                            <Store className="size-3.5" />
                          )}
                        </span>
                        <span className="flex-1 truncate">{channel.label}</span>
                        {isSelected && (
                          <Check
                            className="size-3.5 shrink-0 motion-safe:animate-pop-in"
                            aria-hidden="true"
                          />
                        )}
                      </BareButton>
                    )
                  })}
                </div>
              </PopoverContent>
            </Popover>

            <BareButton
              type="button"
              className={cn(styles.coastButton, "group")}
              onClick={handleResetDefaults}
              title="Restaurar valores de exemplo"
              aria-label="Restaurar valores de exemplo"
            >
              <RotateCcw
                className="size-[15px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-45 group-active:-rotate-90 motion-reduce:transition-none motion-reduce:transform-none"
                aria-hidden="true"
              />
            </BareButton>
          </motion.div>
        </div>
      </header>

      <div className={styles.marginBody}>
        <motion.div className={styles.lab} {...enterMotion(0.06)}>
          <QuickMarginSimulator
            inputMode={inputMode}
            onInputModeChange={handleInputModeChange}
            price={price}
            onPriceChange={setPrice}
            marginInput={marginInput}
            onMarginInputChange={setMarginInput}
            volume={volume}
            onVolumeChange={setVolume}
            cmv={cmv}
            onCmvChange={setCmv}
            taxCredit={effectiveTaxCredit}
            onTaxCreditChange={(value) => {
              if (selectedSku) setTaxCreditOverride(value)
              else setTaxCredit(value)
            }}
            freightDisplayValue={freightDisplayValue}
            isCustomFreight={customFreightPerUnit !== null}
            customFreightLabel={
              selectedFreightName || (customFreightPerUnit !== null ? "Frete informado" : null)
            }
            defaultFreightHint={defaultFreightHint}
            onFreightChange={handleFreightChange}
            onResetFreight={handleResetFreight}
            onOpenShippingCalculator={() => setShippingModalOpen(true)}
            ads={ads}
            onAdsChange={setAds}
            otherCosts={otherCosts}
            onOtherCostsChange={setOtherCosts}
            derivedMarginPct={simulation ? simulation.marginPct : null}
            derivedPrice={calculatedPrice}
            isLoss={simulation === null || simulation.netProfit < 0}
            selectedProduct={selectedProduct}
            products={productOptions}
            isLoadingProducts={isLoading}
            onSelectProduct={handleSelectProduct}
            onClearProduct={handleClearProduct}
            skuLinkStatus={skuLinkStatus}
            requestedSku={requestedSku}
          />

          <motion.div
            className={styles.marginOutput}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.42, ease: AURORA_EASE, delay: 0.12 }}
          >
            <QuickMarginFlow
              simulation={simulation}
              basis={basis}
              onBasisChange={setBasis}
              onOpenBreakdown={() => setBreakdownOpen(true)}
            />
          </motion.div>
        </motion.div>

        <motion.div {...enterMotion(0.18)}>
          <QuickMarginCompareTable
            price={calculatedPrice}
            rows={compareRows}
            activeMarketplace={marketplace}
            onSelectMarketplace={setMarketplace}
          />
        </motion.div>
      </div>

      <QuickMarginBreakdownDialog
        open={breakdownOpen}
        onOpenChange={setBreakdownOpen}
        channel={activeChannel}
        simulation={simulation}
        customFreightName={customFreightPerUnit !== null ? selectedFreightName : null}
        billedWeightKg={selectedBilledWeightKg}
      />

      <ShippingCalculatorModal
        open={shippingModalOpen}
        onOpenChange={setShippingModalOpen}
        productSku={
          selectedProfile?.product_sku ||
          inventory.find((i) => i.material_id.toString() === selectedSku)?.sku ||
          selectedSku
        }
        productName={productName || selectedProfile?.display_name || selectedProfile?.erp_name}
        initialWeight={selectedProfile?.weight_kg}
        initialLength={selectedProfile?.length_cm}
        initialWidth={selectedProfile?.width_cm}
        initialHeight={selectedProfile?.height_cm}
        declaredValue={calculatedPrice}
        onSelectFreight={(option) => {
          setCustomFreightPerUnit(option.price)
          setSelectedFreightName(option.service_name)
        }}
      />
    </div>
  )
}
