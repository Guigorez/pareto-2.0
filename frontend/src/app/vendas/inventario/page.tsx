"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from "framer-motion"
import {
    AlertCircle,
    ChevronRight,
    ClipboardList,
    Eye,
    EyeOff,
    FolderTree,
    Info,
    MessageSquare,
    PackageSearch,
    RefreshCw,
    X,
} from "lucide-react"
import { toast } from "sonner"

import { getOperations } from "@/api/purchase"
import { cn } from "@/lib/utils"
import { useUserContext } from "@/context/UserContext"
import { useInventory } from "@/hooks/use-inventory"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { Spinner } from "@/components/ui/spinner"
import { ManageGroupsDrawer } from "@/components/modules/inventory/ManageGroupsDrawer"
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale"
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css"
import {
    getInventoryFamilyColor,
    InventoryWarehouseMap,
    type InventoryFamilyMetric,
} from "@/features/operacoes/inventario/InventoryWarehouseMap"
import {
    InventoryTabsSection,
    type InventoryAuroraItem,
    type InventoryAuroraTab,
} from "@/features/operacoes/inventario/InventoryTabsSection"

const INVENTORY_LIMIT = 2000
const PRODUCT_HREF = "/operacoes/ficha-produto"
const COUNTS_STORAGE_PREFIX = "pareto.operacoes.inventario.contagens.v1"
const SHIPMENTS_HREF = "/compras/planejamento"
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]
const INACTIVE_OPERATION_STATUSES = new Set([
    "entregue",
    "delivered",
    "completed",
    "concluido",
    "concluído",
    "cancelado",
    "cancelled",
])

type SkuManifestEntry = {
    operationId: number
    cargoLabel: string
    etaDate: string | null
    etaLabel: string
    statusLabel: string
    isInTransit: boolean
    quantity: number
}

type InventoryFamilyName = "Fritadeiras" | "Mixers" | "Panelas" | "Acessórios" | "Outros"

const FAMILY_DEFINITIONS: Array<{
    name: InventoryFamilyName
    pattern: RegExp
}> = [
    { name: "Fritadeiras", pattern: /fritadeira|air\s*fryer|airfryer/ },
    { name: "Mixers", pattern: /mixer/ },
    { name: "Panelas", pattern: /panela|frigideira|cacarola|caçarola|wok|chapa/ },
    {
        name: "Acessórios",
        pattern: /acessorio|acessório|tampa|cesto|copo|jarra|lamina|lâmina|batedor|grade|suporte|protetor|filtro|peca|peça/,
    },
    { name: "Outros", pattern: /$^/ },
]

interface InventoryProduct {
    sku: string
    name: string
    group: string
    family: InventoryFamilyName
    imageUrl?: string | null
    quantity: number
    reserved: number
    available: number
    incoming: number
    nextArrivalLabel?: string
    nextCargoLabel?: string
    costPrice: number
    isHidden: boolean
    isVirtualKit: boolean
    searchText: string
}

interface LocalCountEntry {
    counted: number
    systemQuantity: number
    savedAt: string
}

type LocalCounts = Record<string, LocalCountEntry>

const numberFormatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 })
const moneyFormatter = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})

function formatNumber(value: number): string {
    return numberFormatter.format(Number.isFinite(value) ? value : 0)
}

function formatMoney(value: number): string {
    return moneyFormatter.format(Number.isFinite(value) ? value : 0)
}

function foldText(value: string): string {
    return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
}

function resolveInventoryFamily(name: string, group?: string | null): InventoryFamilyName {
    const haystack = foldText(`${name} ${group ?? ""}`)
    const match = FAMILY_DEFINITIONS.find((definition) => definition.name !== "Outros" && definition.pattern.test(haystack))
    return match?.name ?? "Outros"
}

const etaFormatter = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
})

function parseEtaDate(value: string | null | undefined): Date | null {
    if (!value) return null
    const raw = value.trim()
    if (!raw) return null

    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
    if (dateOnly) {
        const parsed = new Date(
            Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])),
        )
        return Number.isNaN(parsed.getTime()) ? null : parsed
    }

    const parsed = new Date(raw)
    return Number.isNaN(parsed.getTime()) ? null : parsed
}

function formatEtaLabel(value: string | null): string {
    if (!value) return "—"
    const parsed = parseEtaDate(value)
    if (!parsed) return "—"

    const parts = etaFormatter.formatToParts(parsed)
    const day = parts.find((part) => part.type === "day")?.value
    const month = parts.find((part) => part.type === "month")?.value.replace(/\./g, "")
    const year = parts.find((part) => part.type === "year")?.value
    if (!day || !month || !year) return "—"
    return `${day} ${month} ${year}`
}

function describeOperationStatus(status: string): { statusLabel: string; isInTransit: boolean } {
    const normalized = foldText(status.trim())

    switch (normalized) {
        case "negociacao":
        case "planning":
        case "planejamento":
        case "draft":
        case "pendente":
        case "pending":
            return { statusLabel: "Planejado", isInTransit: false }
        case "fabricacao":
        case "manufacturing":
        case "producao":
            return { statusLabel: "Fabricação", isInTransit: false }
        case "estufagem":
        case "stuffing":
            return { statusLabel: "Estufagem", isInTransit: false }
        case "embarcado":
        case "shipped":
        case "embarque":
            return { statusLabel: "Embarcado", isInTransit: true }
        case "transporte":
        case "transito":
        case "em_transito":
        case "em transito":
        case "in_transit":
            return { statusLabel: "Em trânsito", isInTransit: true }
        case "aduana":
        case "customs":
        case "desembaraco":
            return { statusLabel: "Aduana", isInTransit: true }
        default: {
            if (!normalized) return { statusLabel: "Planejado", isInTransit: false }
            const readable = status.trim().replace(/[_-]+/g, " ")
            return {
                statusLabel: readable.charAt(0).toUpperCase() + readable.slice(1),
                isInTransit: false,
            }
        }
    }
}

function parseCountInput(raw: string): number | null {
    const normalized = raw.trim().replace(",", ".")
    if (!normalized) return null
    const parsed = Number(normalized)
    if (!Number.isFinite(parsed) || parsed < 0) return null
    return parsed
}

function parseStoredCounts(raw: string | null): LocalCounts {
    if (!raw) return {}
    try {
        const parsed: unknown = JSON.parse(raw)
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {}
        const counts: LocalCounts = {}
        for (const [sku, value] of Object.entries(parsed as Record<string, unknown>)) {
            if (!value || typeof value !== "object" || Array.isArray(value)) continue
            const entry = value as Record<string, unknown>
            const counted = Number(entry.counted)
            const systemQuantity = Number(entry.systemQuantity)
            if (!Number.isFinite(counted) || !Number.isFinite(systemQuantity)) continue
            counts[sku] = {
                counted,
                systemQuantity,
                savedAt: typeof entry.savedAt === "string" ? entry.savedAt : new Date().toISOString(),
            }
        }
        return counts
    } catch {
        return {}
    }
}

function productDetailHref(sku: string): string {
    return `${PRODUCT_HREF}?sku=${encodeURIComponent(sku)}`
}

export default function InventoryPage() {
    const router = useRouter()
    const auroraScale = useAuroraViewportScale()
    const { activeCompanySlug } = useUserContext()

    const {
        data: inventoryItems,
        isLoading: isInvLoading,
        error: invError,
        refetch: refetchInventory,
        isFetching: isInvFetching,
    } = useInventory(INVENTORY_LIMIT)
    const {
        data: catalogItems,
        isLoading: isCatLoading,
        error: catError,
        refetch: refetchCatalog,
        isFetching: isCatFetching,
    } = useProductProfileCatalog("", true, INVENTORY_LIMIT)

    const isLoading = isInvLoading || isCatLoading
    const isRefreshing = isInvFetching || isCatFetching
    const error = invError || catError
    const isCapped =
        (catalogItems?.length ?? 0) >= INVENTORY_LIMIT ||
        (inventoryItems?.length ?? 0) >= INVENTORY_LIMIT

    const { data: importOperations } = useQuery({
        queryKey: ["inventory-import-operations", activeCompanySlug],
        queryFn: () => getOperations(),
        staleTime: 5 * 60 * 1000,
        retry: false,
    })

    const [searchTerm, setSearchTerm] = useState("")
    const [showHidden, setShowHidden] = useState(false)
    const [isDrawerOpen, setIsDrawerOpen] = useState(false)
    const [activeTab, setActiveTab] = useState<InventoryAuroraTab>("count")
    const [selectedFamily, setSelectedFamily] = useState<string | null>(null)

    const [localCounts, setLocalCounts] = useState<LocalCounts>({})
    const [countItem, setCountItem] = useState<InventoryAuroraItem | null>(null)
    const [manifestItem, setManifestItem] = useState<InventoryAuroraItem | null>(null)
    const [countInput, setCountInput] = useState("")

    const reduceMotion = useReducedMotion() ?? false
    const pressTransition = { duration: reduceMotion ? 0 : 0.18, ease: EASE }
    const tapMotion = reduceMotion ? undefined : { scale: 0.96 }
    const hoverLift = reduceMotion ? undefined : { y: -1 }
    const revealGroup = {
        hidden: {},
        show: {
            transition: {
                staggerChildren: reduceMotion ? 0 : 0.055,
                delayChildren: reduceMotion ? 0 : 0.04,
            },
        },
    }
    const revealItem = {
        hidden: { opacity: 0, y: reduceMotion ? 0 : 10 },
        show: {
            opacity: 1,
            y: 0,
            transition: { duration: reduceMotion ? 0 : 0.4, ease: EASE },
        },
    }
    const sectionReveal = (delay: number) => ({
        initial: { opacity: 0, y: reduceMotion ? 0 : 12 },
        animate: { opacity: 1, y: 0 },
        transition: {
            duration: reduceMotion ? 0 : 0.42,
            ease: EASE,
            delay: reduceMotion ? 0 : delay,
        },
    })
    const modalReveal = (delay: number) => ({
        initial: { opacity: 0, y: reduceMotion ? 0 : 8 },
        animate: { opacity: 1, y: 0 },
        transition: {
            duration: reduceMotion ? 0 : 0.32,
            ease: EASE,
            delay: reduceMotion ? 0 : delay,
        },
    })
    const tabsControls = useAnimationControls()
    const previousTabRef = useRef(activeTab)

    useEffect(() => {
        if (previousTabRef.current === activeTab) return
        previousTabRef.current = activeTab
        if (reduceMotion) return
        void tabsControls.start({
            opacity: [0.58, 1],
            y: [6, 0],
            transition: { duration: 0.28, ease: EASE },
        })
    }, [activeTab, reduceMotion, tabsControls])

    const storageKey = `${COUNTS_STORAGE_PREFIX}:${activeCompanySlug || "empresa"}`

    useEffect(() => {
        let stored: LocalCounts = {}
        try {
            // Contagens locais da empresa ativa; o saldo do servidor não é alterado.
            stored = parseStoredCounts(window.localStorage.getItem(storageKey))
        } catch {
            stored = {}
        }
        // Sincronização única com o armazenamento local ao trocar de empresa.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setLocalCounts(stored)
    }, [storageKey])

    const manifestsBySku = useMemo<Map<string, SkuManifestEntry[]>>(() => {
        const map = new Map<string, SkuManifestEntry[]>()
        if (!Array.isArray(importOperations)) return map

        for (const op of importOperations) {
            const statusKey = foldText(String(op.status ?? "").trim())
            if (INACTIVE_OPERATION_STATUSES.has(statusKey)) continue

            const { statusLabel, isInTransit } = describeOperationStatus(String(op.status ?? ""))
            const etaDate =
                op.date_entregue ||
                op.date_aduana ||
                op.date_transporte ||
                op.date_embarcado ||
                null
            const etaLabel = formatEtaLabel(etaDate)
            const cargoLabel = op.name?.trim() || `Operação #${op.id}`

            const seenItemIds = new Set<number>()
            const operationItems = []
            for (const item of op.items ?? []) {
                if (seenItemIds.has(item.id)) continue
                seenItemIds.add(item.id)
                operationItems.push(item)
            }
            for (const container of op.containers ?? []) {
                for (const item of container.items ?? []) {
                    if (seenItemIds.has(item.id)) continue
                    seenItemIds.add(item.id)
                    operationItems.push(item)
                }
            }

            const pushEntry = (rawSku: string | undefined | null, rawQuantity: number | undefined) => {
                const skuKey = (rawSku ?? "").trim().toUpperCase()
                if (!skuKey) return
                const entry: SkuManifestEntry = {
                    operationId: op.id,
                    cargoLabel,
                    etaDate,
                    etaLabel,
                    statusLabel,
                    isInTransit,
                    quantity: Number(rawQuantity ?? 0) || 0,
                }
                const list = map.get(skuKey)
                if (list) {
                    list.push(entry)
                } else {
                    map.set(skuKey, [entry])
                }
            }

            for (const item of operationItems) {
                const variants = item.variants ?? []
                if (variants.length > 0) {
                    for (const variant of variants) {
                        pushEntry(variant.sku, variant.quantity)
                    }
                } else {
                    pushEntry(item.product_sku || item.product_code, item.quantity)
                }
            }
        }

        for (const entries of map.values()) {
            entries.sort((a, b) => {
                const aDate = parseEtaDate(a.etaDate)
                const bDate = parseEtaDate(b.etaDate)
                if (!aDate && !bDate) return a.cargoLabel.localeCompare(b.cargoLabel, "pt-BR")
                if (!aDate) return 1
                if (!bDate) return -1
                const diff = aDate.getTime() - bDate.getTime()
                return diff !== 0 ? diff : a.cargoLabel.localeCompare(b.cargoLabel, "pt-BR")
            })
        }

        return map
    }, [importOperations])

    const products = useMemo<InventoryProduct[]>(() => {
        if (!catalogItems) return []

        const inventoryBySku = new Map(
            (inventoryItems ?? []).map((item) => [item.sku?.trim() ?? "", item]),
        )

        return catalogItems.map((catItem) => {
            const sku = catItem.product_sku.trim()
            const invItem = inventoryBySku.get(sku)

            const quantity = Number(catItem.quantity ?? invItem?.quantity ?? 0) || 0
            const reserved = Math.max(0, Number(catItem.reserved ?? invItem?.reserved ?? 0) || 0)
            const incoming = Math.max(0, Number(invItem?.transit_qty ?? 0) || 0)
            const costPrice = Number(catItem.cost_price ?? invItem?.cost_price ?? 0) || 0
            const name = catItem.display_name || catItem.erp_name || "Produto sem nome"
            const group = catItem.product_group_name || "Individual"

            const skuManifests = manifestsBySku.get(sku.toUpperCase()) ?? []
            const manifestsQty = skuManifests.reduce((acc, manifest) => acc + manifest.quantity, 0)
            const effectiveIncoming = manifestsQty > 0 ? manifestsQty : incoming
            const firstManifest = skuManifests[0]
            const nextCargoLabel = firstManifest
                ? firstManifest.cargoLabel
                : effectiveIncoming > 0
                  ? "Em trânsito"
                  : undefined
            const nextArrivalLabel = firstManifest
                ? firstManifest.etaLabel
                : effectiveIncoming > 0
                  ? "—"
                  : undefined
            const family = resolveInventoryFamily(name, catItem.product_group_name)

            return {
                sku,
                name,
                group,
                family,
                imageUrl: catItem.image_url,
                quantity,
                reserved,
                available: Math.max(0, quantity - reserved),
                incoming: effectiveIncoming,
                nextArrivalLabel,
                nextCargoLabel,
                costPrice,
                isHidden: Boolean(catItem.is_hidden),
                isVirtualKit: Boolean(catItem.is_virtual_kit),
                searchText: foldText(`${name} ${sku} ${family}`),
            }
        })
    }, [catalogItems, inventoryItems, manifestsBySku])

    const physicalProducts = useMemo(
        () => products.filter((product) => !product.isHidden && !product.isVirtualKit),
        [products],
    )

    const visibleProducts = useMemo(
        () => products.filter((product) => showHidden || !product.isHidden),
        [products, showHidden],
    )

    const physicalStats = useMemo(() => {
        let totalSkus = 0
        let totalStockUnits = 0
        let totalReserved = 0
        let totalAvailable = 0
        let totalStockValue = 0
        let totalTransit = 0
        let incomingSkus = 0
        let countedPhysicalSkus = 0

        for (const product of physicalProducts) {
            totalSkus += 1
            totalStockUnits += product.quantity
            totalReserved += product.reserved
            totalAvailable += product.available
            totalStockValue += product.costPrice * product.quantity
            totalTransit += product.incoming
            if (product.incoming > 0) incomingSkus += 1
            if (localCounts[product.sku]) countedPhysicalSkus += 1
        }

        return {
            totalSkus,
            totalStockUnits,
            totalReserved,
            totalAvailable,
            totalStockValue,
            totalTransit,
            incomingSkus,
            countedPhysicalSkus,
            hasTransit: totalTransit > 0,
        }
    }, [physicalProducts, localCounts])
    const {
        totalSkus,
        totalStockUnits,
        totalReserved,
        totalAvailable,
        totalStockValue,
        totalTransit,
        incomingSkus,
        countedPhysicalSkus,
        hasTransit,
    } = physicalStats

    const familyMetrics = useMemo<InventoryFamilyMetric[]>(() => {
        const unitsByFamily = new Map<string, number>()
        for (const product of physicalProducts) {
            unitsByFamily.set(product.family, (unitsByFamily.get(product.family) ?? 0) + product.quantity)
        }
        return FAMILY_DEFINITIONS
            .filter((definition) => unitsByFamily.has(definition.name))
            .map((definition, index) => ({
                name: definition.name,
                units: unitsByFamily.get(definition.name) ?? 0,
                color: getInventoryFamilyColor(index),
            }))
    }, [physicalProducts])

    const effectiveSelectedFamily =
        selectedFamily && familyMetrics.some((family) => family.name === selectedFamily)
            ? selectedFamily
            : null

    const auroraItems = useMemo<InventoryAuroraItem[]>(() => {
        const source = effectiveSelectedFamily
            ? visibleProducts.filter((product) => product.family === effectiveSelectedFamily)
            : visibleProducts

        return source
            .slice()
            .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "pt-BR"))
            .map((product) => ({
                sku: product.sku,
                name: product.name,
                family: product.family,
                imageUrl: product.imageUrl,
                quantity: product.quantity,
                reserved: product.reserved,
                available: product.available,
                incoming: product.incoming,
                nextArrivalLabel: product.nextArrivalLabel,
                nextCargoLabel: product.nextCargoLabel,
                costPrice: product.costPrice,
                countedQuantity: localCounts[product.sku]?.counted ?? null,
            }))
    }, [effectiveSelectedFamily, visibleProducts, localCounts])

    const parsedCountInput = parseCountInput(countInput)
    const isCountInputValid = parsedCountInput !== null

    const openCountDialog = (item: InventoryAuroraItem) => {
        const existing = localCounts[item.sku]
        setCountItem(item)
        setCountInput(existing ? String(existing.counted) : "")
    }

    const handleSaveCount = () => {
        if (!countItem || parsedCountInput === null) {
            toast.error("Informe uma quantidade válida para a contagem.")
            return
        }

        const entry: LocalCountEntry = {
            counted: parsedCountInput,
            systemQuantity: countItem.quantity,
            savedAt: new Date().toISOString(),
        }
        const nextCounts: LocalCounts = { ...localCounts, [countItem.sku]: entry }
        setLocalCounts(nextCounts)

        try {
            window.localStorage.setItem(storageKey, JSON.stringify(nextCounts))
        } catch {
            // Armazenamento local indisponível: a contagem segue válida na sessão.
        }

        toast.success("Contagem física registrada", {
            description: `${countItem.name} · ${formatNumber(entry.counted)} un. (registro local)`,
        })
        setCountItem(null)
    }

    const handleRefresh = () => {
        void refetchInventory()
        void refetchCatalog()
    }

    const openProduct = (sku: string) => {
        router.push(productDetailHref(sku))
    }

    const activeManifests = useMemo<SkuManifestEntry[]>(() => {
        if (!manifestItem) return []
        return manifestsBySku.get(manifestItem.sku.trim().toUpperCase()) ?? []
    }, [manifestItem, manifestsBySku])

    return (
        <div
            className={styles.page}
            data-aurora-full-bleed="true"
            data-size={auroraScale.size}
            style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
        >
            <header className={cn(styles.coast, styles.opsCoast)}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div style={{ backgroundImage: "url(/aurora/paisagens/operacoes-claro.svg)" }} />
                    <div style={{ backgroundImage: "url(/aurora/paisagens/operacoes-escuro.svg)" }} />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div className={styles.coastTitle}>
                        <h1>Inventário</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=operacoes"
                            className={styles.teamButton}
                            title="Conversar em #operacoes"
                        >
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            <span>operacoes</span>
                        </Link>
                    </div>

                    <div className={styles.coastTools}>
                        <motion.span
                            className="inline-flex"
                            whileHover={hoverLift}
                            whileTap={tapMotion}
                            transition={pressTransition}
                        >
                            <Link href={PRODUCT_HREF} className={styles.coastButton}>
                                <PackageSearch className="size-[15px]" aria-hidden="true" />
                                <span>Ficha do produto</span>
                            </Link>
                        </motion.span>
                        <motion.button
                            type="button"
                            className={styles.coastButton}
                            onClick={() => setActiveTab("count")}
                            aria-pressed={activeTab === "count"}
                            whileHover={hoverLift}
                            whileTap={tapMotion}
                            transition={pressTransition}
                        >
                            <ClipboardList className="size-[15px]" aria-hidden="true" />
                            <span>Contagem física</span>
                        </motion.button>
                        <motion.button
                            type="button"
                            className={styles.coastButton}
                            onClick={() => setShowHidden((current) => !current)}
                            aria-pressed={showHidden}
                            title={showHidden ? "Ocultar produtos ocultos" : "Mostrar produtos ocultos"}
                            whileHover={hoverLift}
                            whileTap={tapMotion}
                            transition={pressTransition}
                        >
                            <AnimatePresence mode="wait" initial={false}>
                                {showHidden ? (
                                    <motion.span
                                        key="eye"
                                        className="inline-flex"
                                        initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.75 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.75 }}
                                        transition={{ duration: reduceMotion ? 0 : 0.16, ease: EASE }}
                                    >
                                        <Eye className="size-[15px]" aria-hidden="true" />
                                    </motion.span>
                                ) : (
                                    <motion.span
                                        key="eye-off"
                                        className="inline-flex"
                                        initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.75 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        exit={{ opacity: 0, scale: reduceMotion ? 1 : 0.75 }}
                                        transition={{ duration: reduceMotion ? 0 : 0.16, ease: EASE }}
                                    >
                                        <EyeOff className="size-[15px]" aria-hidden="true" />
                                    </motion.span>
                                )}
                            </AnimatePresence>
                            <span className="hidden sm:inline">Ocultos</span>
                        </motion.button>
                        <motion.button
                            type="button"
                            className={styles.coastButton}
                            onClick={() => setIsDrawerOpen(true)}
                            title="Gerenciar grupos comerciais"
                            whileHover={hoverLift}
                            whileTap={tapMotion}
                            transition={pressTransition}
                        >
                            <FolderTree className="size-[15px]" aria-hidden="true" />
                            <span className="hidden sm:inline">Grupos</span>
                        </motion.button>
                    </div>
                </div>
            </header>

            <div className={styles.opsBody}>
                {isLoading ? (
                    <motion.div
                        initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.34, ease: EASE }}
                        className="flex min-h-[320px] flex-col items-center justify-center gap-3 py-16"
                    >
                        <Spinner size="lg" variant="primary" />
                        <p className="text-sm text-muted-foreground">Sincronizando inventário…</p>
                    </motion.div>
                ) : error ? (
                    <motion.div
                        initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.34, ease: EASE }}
                        className="flex min-h-[280px] flex-col items-center justify-center gap-4 py-16 text-center text-destructive"
                    >
                        <AlertCircle className="size-8" aria-hidden="true" />
                        <div className="space-y-1">
                            <p className="text-sm font-medium">Erro ao carregar inventário.</p>
                            <p className="text-xs text-muted-foreground">
                                Não foi possível consultar o estoque e o catálogo agora.
                            </p>
                        </div>
                        <motion.button
                            type="button"
                            className={styles.plainButton}
                            onClick={handleRefresh}
                            disabled={isRefreshing}
                            whileHover={isRefreshing ? undefined : hoverLift}
                            whileTap={isRefreshing ? undefined : tapMotion}
                            transition={pressTransition}
                        >
                            <RefreshCw
                                className={cn("size-3.5", isRefreshing && "animate-spin motion-reduce:animate-none")}
                                aria-hidden="true"
                            />
                            Tentar novamente
                        </motion.button>
                    </motion.div>
                ) : (
                    <>
                        <motion.div
                            className={styles.kpiStrip}
                            initial="hidden"
                            animate="show"
                            variants={revealGroup}
                        >
                            <motion.div className={styles.kpiItem} variants={revealItem}>
                                <span>Estoque físico</span>
                                <strong>{formatNumber(totalStockUnits)} un.</strong>
                                <small>{formatNumber(totalSkus)} SKUs físicos</small>
                            </motion.div>
                            <motion.div className={styles.kpiItem} variants={revealItem}>
                                <span>Disponível</span>
                                <strong>{formatNumber(totalAvailable)} un.</strong>
                                <small>+ {formatNumber(totalReserved)} reservados</small>
                            </motion.div>
                            <motion.div className={styles.kpiItem} variants={revealItem}>
                                {hasTransit ? (
                                    <>
                                        <span>A receber / Em trânsito</span>
                                        <strong>{formatNumber(totalTransit)} un.</strong>
                                        <small>{formatNumber(incomingSkus)} SKUs com carga prevista</small>
                                    </>
                                ) : (
                                    <>
                                        <span>Valor em estoque</span>
                                        <strong>{formatMoney(totalStockValue)}</strong>
                                        <small>Custo total em estoque</small>
                                    </>
                                )}
                            </motion.div>
                            <motion.button
                                type="button"
                                className={styles.kpiItem}
                                onClick={() => setActiveTab("count")}
                                title="Abrir contagem física"
                                variants={revealItem}
                                whileHover={reduceMotion ? undefined : { y: -2 }}
                                whileTap={tapMotion}
                                transition={pressTransition}
                            >
                                <span>Contagem física</span>
                                <strong>
                                    {formatNumber(countedPhysicalSkus)} de {formatNumber(totalSkus)}
                                </strong>
                                <small>SKUs conferidos</small>
                            </motion.button>
                        </motion.div>

                        {isCapped && (
                            <motion.div
                                role="status"
                                {...sectionReveal(0.24)}
                                className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-foreground"
                            >
                                <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <p>
                                    <span className="font-semibold">Mostrando os primeiros 2.000 itens</span>
                                    <span className="text-muted-foreground">
                                        {" "}— refine a busca para ver mais
                                    </span>
                                </p>
                            </motion.div>
                        )}

                        <motion.div {...sectionReveal(0.16)}>
                            <InventoryWarehouseMap
                                families={familyMetrics}
                                selectedFamily={effectiveSelectedFamily}
                                onSelectFamily={setSelectedFamily}
                                panelTitle="Estoque por família"
                            />
                        </motion.div>

                        <motion.div {...sectionReveal(0.22)}>
                            <motion.div animate={tabsControls} className="min-w-0">
                                <InventoryTabsSection
                                    items={auroraItems}
                                    activeTab={activeTab}
                                    onTabChange={setActiveTab}
                                    search={searchTerm}
                                    onSearchChange={setSearchTerm}
                                    onOpenProduct={openProduct}
                                    onOpenProductSheet={() => router.push(PRODUCT_HREF)}
                                    onOpenShipments={() => router.push(SHIPMENTS_HREF)}
                                    onQuickAdjustStock={openCountDialog}
                                    isLoading={isLoading}
                                />
                            </motion.div>
                        </motion.div>
                    </>
                )}
            </div>

            <Dialog
                open={countItem !== null}
                onOpenChange={(open) => {
                    if (!open) setCountItem(null)
                }}
            >
                <DialogContent
                    showCloseButton={false}
                    className="max-w-[480px] overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-xl"
                    overlayClassName="bg-[#1b1627]/45 backdrop-blur-[2px]"
                    style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
                >
                    <div className={styles.auroraModalInner}>
                        <div className={styles.auroraModalHeader}>
                            <DialogTitle className={styles.auroraModalTitle}>Contagem física</DialogTitle>
                            <motion.button
                                type="button"
                                className={cn(styles.auroraModalClose, "group")}
                                onClick={() => setCountItem(null)}
                                aria-label="Fechar"
                                whileTap={tapMotion}
                                transition={pressTransition}
                            >
                                <X
                                    className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90 motion-reduce:transform-none motion-reduce:group-hover:rotate-0"
                                    aria-hidden="true"
                                />
                            </motion.button>
                        </div>

                        {countItem ? (
                            <>
                                <motion.div className={styles.itemSummary} {...modalReveal(0.04)}>
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ProductThumbnail src={countItem.imageUrl} alt={countItem.name} size="sm" />
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-foreground">
                                                {countItem.name}
                                            </p>
                                            <p className="truncate text-xs text-muted-foreground">{countItem.sku}</p>
                                        </div>
                                    </div>
                                    <span className={cn(styles.hubTag, styles.hubTagPlum)}>{countItem.family}</span>
                                </motion.div>

                                <motion.div className={styles.countEntry} {...modalReveal(0.08)}>
                                    <Label htmlFor="inventory-count-input" className="font-normal">
                                        Unidades no depósito
                                    </Label>
                                    <Input
                                        id="inventory-count-input"
                                        type="text"
                                        inputMode="decimal"
                                        autoComplete="off"
                                        autoFocus
                                        placeholder="—"
                                        className="w-32 text-right tabular-nums transition-shadow duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                                        value={countInput}
                                        onChange={(event) => setCountInput(event.target.value)}
                                        aria-invalid={countInput.trim() !== "" && !isCountInputValid}
                                        onKeyDown={(event) => {
                                            if (event.key === "Enter" && isCountInputValid) {
                                                event.preventDefault()
                                                handleSaveCount()
                                            }
                                        }}
                                    />
                                </motion.div>

                                <motion.p className={styles.hubNote} {...modalReveal(0.12)}>
                                    <Info className="size-3.5" aria-hidden="true" />
                                    <span>
                                        Saldo no sistema: {formatNumber(countItem.quantity)} un.
                                        {countItem.incoming > 0
                                            ? ` · ${formatNumber(countItem.incoming)} un. previstas em trânsito.`
                                            : ""}{" "}
                                        A contagem fica salva localmente neste navegador e não altera o saldo do servidor.
                                    </span>
                                </motion.p>
                            </>
                        ) : null}

                        <motion.div className={styles.auroraModalActions} {...modalReveal(0.16)}>
                            {countItem ? (
                                <motion.button
                                    type="button"
                                    className={styles.plainButton}
                                    onClick={() => {
                                        setManifestItem(countItem)
                                        setCountItem(null)
                                    }}
                                    whileHover={hoverLift}
                                    whileTap={tapMotion}
                                    transition={pressTransition}
                                >
                                    Ver manifestos
                                </motion.button>
                            ) : null}
                            {countItem ? (
                                <motion.button
                                    type="button"
                                    className={styles.plainButton}
                                    onClick={() => {
                                        const sku = countItem.sku
                                        setCountItem(null)
                                        openProduct(sku)
                                    }}
                                    whileHover={hoverLift}
                                    whileTap={tapMotion}
                                    transition={pressTransition}
                                >
                                    Ver ficha
                                </motion.button>
                            ) : null}
                            <span className={styles.push} aria-hidden="true" />
                            <motion.button
                                type="button"
                                className={styles.primaryButton}
                                onClick={handleSaveCount}
                                disabled={!isCountInputValid}
                                whileHover={isCountInputValid ? hoverLift : undefined}
                                whileTap={isCountInputValid ? tapMotion : undefined}
                                transition={pressTransition}
                            >
                                Guardar contagem
                            </motion.button>
                        </motion.div>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog
                open={manifestItem !== null}
                onOpenChange={(open) => {
                    if (!open) setManifestItem(null)
                }}
            >
                <DialogContent
                    showCloseButton={false}
                    className="max-w-[520px] overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-xl"
                    overlayClassName="bg-[#1b1627]/45 backdrop-blur-[2px]"
                    style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
                >
                    <div className={styles.auroraModalInner}>
                        <div className={styles.auroraModalHeader}>
                            <DialogTitle className={styles.auroraModalTitle}>Ficha do produto</DialogTitle>
                            <motion.button
                                type="button"
                                className={cn(styles.auroraModalClose, "group")}
                                onClick={() => setManifestItem(null)}
                                aria-label="Fechar"
                                whileTap={tapMotion}
                                transition={pressTransition}
                            >
                                <X
                                    className="size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90 motion-reduce:transform-none motion-reduce:group-hover:rotate-0"
                                    aria-hidden="true"
                                />
                            </motion.button>
                        </div>

                        {manifestItem ? (
                            <>
                                <motion.div className={styles.itemSummary} {...modalReveal(0.04)}>
                                    <div className="flex min-w-0 items-center gap-3">
                                        <ProductThumbnail
                                            src={manifestItem.imageUrl}
                                            alt={manifestItem.name}
                                            size="sm"
                                        />
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-foreground">
                                                {manifestItem.name}
                                            </p>
                                            <p className="truncate text-xs text-muted-foreground">
                                                {manifestItem.sku}
                                            </p>
                                        </div>
                                    </div>
                                    <span className={cn(styles.hubTag, styles.hubTagPlum)}>
                                        {manifestItem.family}
                                    </span>
                                </motion.div>

                                <motion.div
                                    className={styles.manifestStats}
                                    initial="hidden"
                                    animate="show"
                                    variants={{
                                        hidden: {},
                                        show: {
                                            transition: {
                                                staggerChildren: reduceMotion ? 0 : 0.05,
                                                delayChildren: reduceMotion ? 0 : 0.06,
                                            },
                                        },
                                    }}
                                >
                                    <motion.div className={styles.manifestStat} variants={revealItem}>
                                        <span>Manifestos</span>
                                        <strong>{formatNumber(activeManifests.length)}</strong>
                                    </motion.div>
                                    <motion.div className={styles.manifestStat} variants={revealItem}>
                                        <span>Unidades</span>
                                        <strong>{formatNumber(manifestItem.quantity)}</strong>
                                    </motion.div>
                                    <motion.div className={styles.manifestStat} variants={revealItem}>
                                        <span>A receber</span>
                                        <strong>{formatNumber(manifestItem.incoming)}</strong>
                                    </motion.div>
                                </motion.div>

                                <motion.button
                                    type="button"
                                    className={cn(styles.manifestLinkRow, "group")}
                                    onClick={() => {
                                        const sku = manifestItem.sku
                                        setManifestItem(null)
                                        openProduct(sku)
                                    }}
                                    initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                                    animate={{
                                        opacity: 1,
                                        y: 0,
                                        transition: {
                                            duration: reduceMotion ? 0 : 0.32,
                                            ease: EASE,
                                            delay: reduceMotion ? 0 : 0.12,
                                        },
                                    }}
                                    whileHover={reduceMotion ? undefined : { x: 2 }}
                                    whileTap={tapMotion}
                                    transition={pressTransition}
                                >
                                    <PackageSearch className="size-4 text-muted-foreground" aria-hidden="true" />
                                    <span>Ficha completa no inventário</span>
                                    <span className={styles.push} aria-hidden="true" />
                                    <ChevronRight
                                        className={cn(
                                            "size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 motion-reduce:transform-none motion-reduce:group-hover:translate-x-0",
                                            styles.hubChevron,
                                        )}
                                        aria-hidden="true"
                                    />
                                </motion.button>

                                {activeManifests.length === 0 ? (
                                    <motion.p className={styles.hubNote} {...modalReveal(0.14)}>
                                        <Info className="size-3.5" aria-hidden="true" />
                                        <span>Nenhum manifesto de importação previsto para este SKU.</span>
                                    </motion.p>
                                ) : (
                                    <motion.div
                                        className={styles.manifestList}
                                        initial="hidden"
                                        animate="show"
                                        variants={{
                                            hidden: {},
                                            show: {
                                                transition: {
                                                    staggerChildren: reduceMotion ? 0 : 0.035,
                                                    delayChildren: reduceMotion ? 0 : 0.12,
                                                },
                                            },
                                        }}
                                    >
                                        {activeManifests.map((manifest, index) => (
                                            <motion.button
                                                key={`${manifest.operationId}-${manifest.cargoLabel}-${index}`}
                                                type="button"
                                                className={styles.manifestRow}
                                                variants={revealItem}
                                                whileTap={reduceMotion ? undefined : { scale: 0.99 }}
                                                transition={pressTransition}
                                                onClick={() => {
                                                    setManifestItem(null)
                                                    router.push(SHIPMENTS_HREF)
                                                }}
                                            >
                                                <span className={styles.manifestRowMeta}>
                                                    <b>{manifest.cargoLabel}</b>
                                                    <small>ETA · {manifest.etaLabel}</small>
                                                </span>
                                                <span className={styles.manifestRowRight}>
                                                    <span>{formatNumber(manifest.quantity)} un.</span>
                                                    <span
                                                        className={cn(
                                                            styles.hubTag,
                                                            manifest.isInTransit
                                                                ? styles.hubTagSea
                                                                : styles.hubTagPlum,
                                                        )}
                                                    >
                                                        {manifest.statusLabel}
                                                    </span>
                                                    <ChevronRight
                                                        className={cn("size-4", styles.hubChevron)}
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                            </motion.button>
                                        ))}
                                    </motion.div>
                                )}
                            </>
                        ) : null}

                        <motion.div
                            className={cn(styles.auroraModalActions, styles.manifestModalActions)}
                            {...modalReveal(0.18)}
                        >
                            <motion.button
                                type="button"
                                className={styles.plainButton}
                                onClick={() => {
                                    setManifestItem(null)
                                    router.push("/compras/impostos")
                                }}
                                whileHover={hoverLift}
                                whileTap={tapMotion}
                                transition={pressTransition}
                            >
                                Tributos e NCMs
                            </motion.button>
                            <span className={styles.push} aria-hidden="true" />
                            <motion.button
                                type="button"
                                className={styles.primaryButton}
                                onClick={() => {
                                    if (!manifestItem) return
                                    const item = manifestItem
                                    setManifestItem(null)
                                    openCountDialog(item)
                                }}
                                whileHover={hoverLift}
                                whileTap={tapMotion}
                                transition={pressTransition}
                            >
                                <ClipboardList className="size-3.5" aria-hidden="true" />
                                Contagem física
                            </motion.button>
                        </motion.div>
                    </div>
                </DialogContent>
            </Dialog>

            {isDrawerOpen && (
                <ManageGroupsDrawer open={true} onOpenChange={setIsDrawerOpen} auroraZoom={auroraScale.zoom} />
            )}
        </div>
    )
}
