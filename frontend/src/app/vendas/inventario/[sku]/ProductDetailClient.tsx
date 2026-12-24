"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useReducedMotion,
} from "framer-motion";
import {
  AlertCircle,
  ChevronDown,
  MessageSquare,
  Package,
  PackageSearch,
  Search,
  SquarePen,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { cn, resolveImageUrl } from "@/lib/utils";
import api from "@/services/api";
import { getOperations } from "@/api/purchase";
import type { InventoryItem } from "@/types/inventory";
import { useUserContext } from "@/context/UserContext";
import {
  ProductProfileCatalogItem,
  useCreateInventoryEntry,
  useInventoryHistory,
  useProductDetail,
  useProductProfileCatalog,
  useUpsertProductProfile,
} from "@/hooks/use-product-profile";
import { useInventory } from "@/hooks/use-inventory";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { ProductFichaHero } from "@/features/operacoes/ficha/ProductFichaHero";
import {
  ProductFichaTabs,
  type ProductFichaKardexRow,
  type ProductFichaReceipt,
  type ProductFichaSpecItem,
  type ProductFichaTab,
} from "@/features/operacoes/ficha/ProductFichaTabs";
import { ProductCountDialog } from "@/features/operacoes/ficha/ProductCountDialog";
import {
  ProductEditSpecsDialog,
  type ProductEditFormValues,
} from "@/features/operacoes/ficha/ProductEditSpecsDialog";
import { ProductEntryDialog } from "@/features/operacoes/ficha/ProductEntryDialog";
import { extractSkuManifests } from "@/features/operacoes/ficha/product-manifests";
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale";
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css";
import { buildKardexRows } from "./kardex";
import {
  computeWeightedCost,
  validateInventoryEntry,
} from "./inventory-entry";

const CATALOG_LIMIT = 2000;
const INVENTORY_LIMIT = 2000;
const MAX_PHOTOS = 4;
const COUNTS_STORAGE_PREFIX = "pareto.operacoes.inventario.contagens.v1";
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const numberFormatter = new Intl.NumberFormat("pt-BR");
const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const fmt = (n: number) => numberFormatter.format(n);
const fmtMoney = (n: number) => currencyFormatter.format(n);

const parseNum = (val: string | number | null | undefined) =>
  parseFloat(String(val ?? "").replace(",", ".")) || 0;
const parseFormNum = (value: string, fallback: number) =>
  value.trim() === "" ? fallback : parseNum(value);

interface ProductFormData {
  displayName: string;
  imageUrl: string;
  supplierName: string;
  supplierLeadTime: string;
  ncm: string;
  ean: string;
  taxCredit: string;
  costPrice: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightKg: string;
  qcScore: string;
  qcProblems: string;
  storageRate: string;
  unitsPerPallet: string;
  notes: string;
}

interface LocalCountEntry {
  counted: number;
  systemQuantity: number;
  savedAt: string;
}

type LocalCounts = Record<string, LocalCountEntry>;

const profileToFormData = (profile: ProductProfileCatalogItem): ProductFormData => ({
  displayName: profile.display_name || profile.erp_name || "",
  imageUrl: profile.image_url || "",
  supplierName: profile.supplier_name || "",
  supplierLeadTime:
    profile.supplier_lead_time != null ? String(profile.supplier_lead_time) : "",
  ncm: profile.ncm || "",
  ean: profile.ean || "",
  taxCredit: profile.tax_credit != null ? String(profile.tax_credit) : "0.00",
  costPrice: profile.cost_price != null ? String(profile.cost_price) : "0.00",
  lengthCm: profile.length_cm != null ? String(profile.length_cm) : "",
  widthCm: profile.width_cm != null ? String(profile.width_cm) : "",
  heightCm: profile.height_cm != null ? String(profile.height_cm) : "",
  weightKg: profile.weight_kg != null ? String(profile.weight_kg) : "",
  qcScore: profile.qc_score != null ? String(profile.qc_score) : "",
  qcProblems: profile.qc_problems || "",
  storageRate:
    profile.storage_cost_m2 != null ? String(profile.storage_cost_m2) : "",
  unitsPerPallet:
    profile.units_per_pallet != null ? String(profile.units_per_pallet) : "",
  notes: profile.notes || "",
});

function parseImageList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // Fallback para o formato legado separado por vírgula.
    }
  }

  if (trimmed.startsWith("data:")) return [trimmed];
  if (trimmed.includes(",")) {
    return trimmed
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [trimmed];
}

function serializeImageList(list: string[]): string {
  if (list.length === 0) return "";
  if (list.some((url) => url.includes(","))) return JSON.stringify(list);
  return list.join(",");
}

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function htmlToPlainText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function fileToCompressedDataUrl(file: File, maxWidth = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(event.target?.result ?? ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("Imagem inválida"));
      img.src = String(event.target?.result ?? "");
    };
    reader.onerror = () => reject(new Error("Falha ao ler arquivo"));
    reader.readAsDataURL(file);
  });
}

function parseCountInput(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function parseStoredCounts(raw: string | null): LocalCounts {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const counts: LocalCounts = {};
    for (const [sku, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const entry = value as Record<string, unknown>;
      const counted = Number(entry.counted);
      const systemQuantity = Number(entry.systemQuantity);
      if (!Number.isFinite(counted) || !Number.isFinite(systemQuantity)) continue;
      counts[sku] = {
        counted,
        systemQuantity,
        savedAt:
          typeof entry.savedAt === "string"
            ? entry.savedAt
            : new Date().toISOString(),
      };
    }
    return counts;
  } catch {
    return {};
  }
}

interface ProductPickerOption {
  sku: string;
  name: string;
  hasDistinctName: boolean;
  imageUrl: string | null;
  groupName: string | null;
  searchText: string;
}

const normalizeSkuKey = (value: string | null | undefined): string =>
  String(value ?? "").trim().toLowerCase();

const numericSkuKey = (value: string | null | undefined): string => {
  const normalized = normalizeSkuKey(value);
  if (!/^\d+$/.test(normalized)) return normalized;
  return normalized.replace(/^0+/, "") || "0";
};

const isDistinctProductName = (
  name: string | null | undefined,
  sku: string,
): boolean => {
  const trimmedName = (name ?? "").trim();
  const trimmedSku = sku.trim();
  if (!trimmedName) return false;
  if (foldText(trimmedName) === foldText(trimmedSku)) return false;
  if (/^\d+$/.test(trimmedName) && /^\d+$/.test(trimmedSku)) {
    if (numericSkuKey(trimmedName) === numericSkuKey(trimmedSku)) return false;
  }
  return true;
};

const inventoryItemHasDescriptiveName = (item: InventoryItem): boolean => {
  const name = (item.product_name ?? "").trim();
  if (!name) return false;
  const sku = (item.sku ?? "").trim();
  const materialId =
    item.material_id != null ? String(item.material_id).trim() : "";
  if (sku && !isDistinctProductName(name, sku)) return false;
  if (materialId && !isDistinctProductName(name, materialId)) return false;
  return true;
};

function buildProductPickerOptions(
  catalog: ProductProfileCatalogItem[],
  inventory: InventoryItem[] | undefined,
): ProductPickerOption[] {
  const inventoryByKey = new Map<string, InventoryItem>();

  const registerInventoryItem = (key: string, item: InventoryItem) => {
    if (!key) return;
    const existing = inventoryByKey.get(key);
    if (!existing) {
      inventoryByKey.set(key, item);
      return;
    }
    if (
      !inventoryItemHasDescriptiveName(existing) &&
      inventoryItemHasDescriptiveName(item)
    ) {
      inventoryByKey.set(key, item);
    }
  };

  for (const item of inventory ?? []) {
    const skuKey = normalizeSkuKey(item.sku);
    if (skuKey) {
      registerInventoryItem(skuKey, item);
      registerInventoryItem(numericSkuKey(item.sku), item);
    }
    if (item.material_id != null) {
      const materialKey = normalizeSkuKey(String(item.material_id));
      registerInventoryItem(materialKey, item);
      registerInventoryItem(numericSkuKey(materialKey), item);
    }
  }

  const optionsBySku = new Map<string, ProductPickerOption>();

  for (const item of catalog) {
    const sku = (item.product_sku ?? "").trim();
    if (!sku) continue;
    const key = normalizeSkuKey(sku);

    const catalogName =
      [item.display_name, item.erp_name]
        .map((candidate) => (candidate ?? "").trim())
        .find((candidate) => isDistinctProductName(candidate, sku)) ?? "";

    const inventoryItem =
      inventoryByKey.get(key) ?? inventoryByKey.get(numericSkuKey(sku));
    const inventoryName =
      inventoryItem &&
      isDistinctProductName(inventoryItem.product_name, sku)
        ? inventoryItem.product_name.trim()
        : "";

    const name = catalogName || inventoryName;
    const imageUrl = item.image_url?.trim() || null;
    const groupName = item.product_group_name?.trim() || null;

    const existing = optionsBySku.get(key);
    if (existing) {
      const mergedName = existing.name || name;
      const mergedImage = existing.imageUrl || imageUrl;
      const mergedGroup = existing.groupName || groupName;
      optionsBySku.set(key, {
        sku: existing.sku,
        name: mergedName,
        hasDistinctName: Boolean(mergedName),
        imageUrl: mergedImage,
        groupName: mergedGroup,
        searchText: foldText(
          `${existing.sku} ${mergedName} ${mergedGroup ?? ""}`,
        ),
      });
      continue;
    }

    optionsBySku.set(key, {
      sku,
      name,
      hasDistinctName: Boolean(name),
      imageUrl,
      groupName,
      searchText: foldText(`${sku} ${name} ${groupName ?? ""}`),
    });
  }

  const sortRank = (option: ProductPickerOption): number => {
    if (option.hasDistinctName && option.imageUrl) return 0;
    if (option.hasDistinctName) return 1;
    if (option.imageUrl) return 2;
    return 3;
  };

  return Array.from(optionsBySku.values()).sort((a, b) => {
    const rankDiff = sortRank(a) - sortRank(b);
    if (rankDiff !== 0) return rankDiff;
    if (a.hasDistinctName && b.hasDistinctName) {
      const nameDiff = a.name.localeCompare(b.name, "pt-BR", {
        sensitivity: "base",
      });
      if (nameDiff !== 0) return nameDiff;
    }
    return a.sku.localeCompare(b.sku, "pt-BR", {
      numeric: true,
      sensitivity: "base",
    });
  });
}

function useFichaProductOptions(catalog: ProductProfileCatalogItem[]) {
  const { data: inventory, isLoading: isInventoryLoading } =
    useInventory(INVENTORY_LIMIT);
  const options = useMemo(
    () => buildProductPickerOptions(catalog, inventory),
    [catalog, inventory],
  );
  return { options, isInventoryLoading };
}

function ProductOptionThumb({
  src,
  alt,
}: {
  src: string | null;
  alt: string;
}) {
  const resolved = src ? resolveImageUrl(src) : "";
  return (
    <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[color:var(--aurora-line,#eae8ee)] bg-[color:var(--aurora-neutral,#f3f2f6)] text-[color:var(--aurora-soft,#8a8696)]">
      {resolved ? (
        <Image
          src={resolved}
          alt={alt}
          fill
          unoptimized
          sizes="32px"
          className="object-cover"
        />
      ) : (
        <Package className="size-4" aria-hidden="true" />
      )}
    </span>
  );
}

interface ProductFichaAuroraProps {
  sku: string;
  products: ProductPickerOption[];
  isCatalogLoading?: boolean;
  onSelectSku: (sku: string) => void;
}

function ProductFichaAurora({
  sku,
  products,
  isCatalogLoading = false,
  onSelectSku,
}: ProductFichaAuroraProps) {
  const auroraScale = useAuroraViewportScale();
  const activeSku = sku;
  const {
    data: realProfile,
    isLoading: isLoadingProfile,
    isError,
  } = useProductDetail(sku);

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isSkuPickerOpen, setIsSkuPickerOpen] = useState(false);
  const [skuQuery, setSkuQuery] = useState("");

  const reduceMotion = useReducedMotion() ?? false;
  const pressTransition = { duration: reduceMotion ? 0 : 0.18, ease: EASE };
  const tapMotion = reduceMotion ? undefined : { scale: 0.96 };
  const hoverLift = reduceMotion ? undefined : { y: -1 };

  const activeProduct = useMemo(
    () =>
      products.find(
        (item) => normalizeSkuKey(item.sku) === normalizeSkuKey(activeSku),
      ) ?? null,
    [products, activeSku],
  );

  const filteredCatalog = useMemo(() => {
    const normalized = foldText(skuQuery.trim());
    const list = normalized
      ? products.filter((item) => item.searchText.includes(normalized))
      : products;
    return list.slice(0, 120);
  }, [products, skuQuery]);

  const canEdit = Boolean(sku && realProfile && !isLoadingProfile && !isError);

  let body: React.ReactNode;
  let bodyKey: string;
  if (!sku) {
    if (isCatalogLoading) {
      bodyKey = "catalog-loading";
      body = <LoadingState label="Carregando catálogo de produtos..." />;
    } else {
      bodyKey = "catalog-empty";
      body = <EmptyCatalogState />;
    }
  } else if (isLoadingProfile) {
    bodyKey = `profile-loading-${sku}`;
    body = <LoadingState label="Carregando ficha do produto..." />;
  } else if (isError || !realProfile) {
    bodyKey = `profile-error-${sku}`;
    body = (
      <motion.div
        initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE }}
        className="flex h-64 flex-col items-center justify-center gap-3 text-rose-600 dark:text-rose-400"
      >
        <AlertCircle className="h-7 w-7" aria-hidden="true" />
        <span className="text-sm">
          Não foi possível carregar este produto.
        </span>
      </motion.div>
    );
  } else {
    bodyKey = `profile-content-${sku}`;
    body = (
      <ProductFichaContent
        key={sku}
        sku={sku}
        realProfile={realProfile}
        isEditDialogOpen={isEditDialogOpen}
        onEditDialogOpenChange={setIsEditDialogOpen}
        auroraZoom={auroraScale.zoom}
      />
    );
  }

  return (
    <div
      className={styles.page}
      data-aurora-full-bleed="true"
      data-size={auroraScale.size}
      style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
    >
      <header className={cn(styles.coast, styles.productCoast)}>
        <div className={styles.coastVista} aria-hidden="true">
          <div
            style={{
              backgroundImage:
                "url(/aurora/paisagens/ficha-claro.svg), url(/aurora/paisagens/operacoes-claro.svg)",
            }}
          />
          <div
            style={{
              backgroundImage:
                "url(/aurora/paisagens/ficha-escuro.svg), url(/aurora/paisagens/operacoes-escuro.svg)",
            }}
          />
        </div>
        <div className={styles.coastScrim} aria-hidden="true" />

        <div className={styles.coastCopy}>
          <div className={styles.coastTitle}>
            <h1>Ficha do produto</h1>
            <span className={styles.coastDivider} aria-hidden="true" />
            <Link
              href="/tarefas?tab=colaboracao&canal=operacoes"
              className={styles.teamButton}
              title="Conversar em operacoes"
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              <span>operacoes</span>
            </Link>
          </div>

          <div className={styles.coastTools}>
            <Popover open={isSkuPickerOpen} onOpenChange={setIsSkuPickerOpen}>
              <PopoverTrigger asChild>
                <motion.button
                  type="button"
                  className={styles.coastButton}
                  whileHover={hoverLift}
                  whileTap={tapMotion}
                  transition={pressTransition}
                  style={
                    activeProduct?.hasDistinctName
                      ? {
                          maxWidth: "min(280px, calc(100vw - 2rem))",
                        }
                      : undefined
                  }
                  aria-label={
                    activeProduct?.hasDistinctName
                      ? `Selecionar SKU (atual: ${activeProduct.name} — ${activeSku})`
                      : activeSku
                        ? `Selecionar SKU (atual: ${activeSku})`
                        : "Selecionar SKU"
                  }
                  title={
                    activeProduct?.hasDistinctName
                      ? `SKU atual: ${activeProduct.name} (${activeSku})`
                      : activeSku
                        ? `SKU atual: ${activeSku}`
                        : "Selecionar SKU"
                  }
                >
                  {activeProduct?.hasDistinctName && activeProduct.imageUrl ? (
                    <span className="relative size-6 shrink-0 overflow-hidden rounded-md border border-[color:var(--aurora-line,#eae8ee)] bg-white/60 dark:bg-white/[0.04]">
                      <Image
                        src={resolveImageUrl(activeProduct.imageUrl)}
                        alt=""
                        fill
                        unoptimized
                        sizes="24px"
                        className="object-cover"
                      />
                    </span>
                  ) : (
                    <PackageSearch
                      className="size-[15px] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {activeProduct?.hasDistinctName ? (
                    <span className="min-w-0 max-w-[190px] truncate font-medium">
                      {activeProduct.name}
                    </span>
                  ) : (
                    <span>{activeProduct?.sku || activeSku || "SKU"}</span>
                  )}
                  <ChevronDown
                    className="size-3.5 shrink-0 opacity-60"
                    aria-hidden="true"
                  />
                </motion.button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-80 max-w-[calc(100vw-1.5rem)] border-[color:var(--aurora-line,#eae8ee)] bg-[color:var(--aurora-canvas,#ffffff)] p-2 text-[color:var(--aurora-ink,#24212e)] shadow-xl"
              >
                <div className="relative mb-2">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--aurora-soft,#8a8696)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={skuQuery}
                    onChange={(event) => setSkuQuery(event.target.value)}
                    placeholder="Buscar SKU ou produto"
                    aria-label="Buscar SKU ou produto"
                    autoFocus
                    className="h-9 w-full rounded-lg border border-[color:var(--aurora-line,#eae8ee)] bg-[color:var(--aurora-panel,#fcfbfd)] pl-9 pr-3 text-xs text-[color:var(--aurora-ink,#24212e)] outline-none transition-colors placeholder:text-[color:var(--aurora-soft,#8a8696)] focus-visible:border-[color:var(--aurora-purple,#7753d9)] focus-visible:ring-2 focus-visible:ring-[color:var(--aurora-tint,#f0ebff)]"
                  />
                </div>
                <div
                  role="listbox"
                  aria-label="Produtos do catálogo"
                  className="max-h-72 space-y-0.5 overflow-y-auto overscroll-contain pr-0.5 scroll-smooth"
                >
                  {filteredCatalog.length === 0 ? (
                    <p className="px-2 py-6 text-center text-xs text-[color:var(--aurora-muted,#736f7e)]">
                      {skuQuery.trim()
                        ? "Nenhum SKU encontrado para a busca."
                        : "Catálogo de produtos vazio."}
                    </p>
                  ) : (
                    filteredCatalog.map((item, index) => {
                      const selected =
                        normalizeSkuKey(item.sku) ===
                        normalizeSkuKey(activeSku);
                      return (
                        <motion.button
                          key={item.sku}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: reduceMotion ? 0 : 0.2,
                            ease: EASE,
                            delay: reduceMotion
                              ? 0
                              : Math.min(index, 8) * 0.018,
                          }}
                          whileTap={
                            reduceMotion ? undefined : { scale: 0.985 }
                          }
                          onClick={() => {
                            setIsSkuPickerOpen(false);
                            setSkuQuery("");
                            onSelectSku(item.sku);
                          }}
                          className={cn(
                            "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-[color:var(--aurora-hover,#f6f5fa)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--aurora-purple,#7753d9)]",
                            selected
                              ? "bg-[color:var(--aurora-tint,#f0ebff)] text-[color:var(--aurora-deep,#6842c2)] hover:bg-[color:var(--aurora-tint,#f0ebff)]"
                              : "text-[color:var(--aurora-ink,#24212e)]",
                          )}
                        >
                          <ProductOptionThumb
                            src={item.imageUrl}
                            alt={item.name || item.sku}
                          />
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            {item.hasDistinctName ? (
                              <>
                                <span className="max-w-full truncate font-medium">
                                  {item.name}
                                </span>
                                <span className="max-w-full truncate font-mono text-[11px] text-[color:var(--aurora-muted,#736f7e)]">
                                  {item.sku}
                                  {item.groupName
                                    ? ` · ${item.groupName}`
                                    : ""}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="max-w-full truncate font-mono font-medium">
                                  {item.sku}
                                </span>
                                {item.groupName ? (
                                  <span className="max-w-full truncate text-[11px] text-[color:var(--aurora-muted,#736f7e)]">
                                    {item.groupName}
                                  </span>
                                ) : null}
                              </>
                            )}
                          </span>
                        </motion.button>
                      );
                    })
                  )}
                </div>
              </PopoverContent>
            </Popover>

            <motion.span
              className="inline-flex"
              whileHover={hoverLift}
              whileTap={tapMotion}
              transition={pressTransition}
            >
              <Link href="/operacoes/inventario" className={styles.coastButton}>
                <Warehouse className="size-[15px]" aria-hidden="true" />
                <span>Inventário</span>
              </Link>
            </motion.span>

            <motion.button
              type="button"
              className={styles.coastButton}
              onClick={() => setIsEditDialogOpen(true)}
              disabled={!canEdit}
              whileHover={canEdit ? hoverLift : undefined}
              whileTap={canEdit ? tapMotion : undefined}
              transition={pressTransition}
            >
              <SquarePen className="size-[15px]" aria-hidden="true" />
              <span>Editar ficha</span>
            </motion.button>
          </div>
        </div>
      </header>

      <div className={styles.opsBody}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={bodyKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: { duration: reduceMotion ? 0 : 0.14, ease: EASE },
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.26,
              ease: EASE,
            }}
            className="min-w-0"
          >
            {body}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function LoadingState({ label }: { label: string }) {
  const reduceMotion = useReducedMotion() ?? false;
  return (
    <motion.div
      initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.28, ease: EASE }}
      className="flex h-64 flex-col items-center justify-center gap-3 text-muted-foreground"
    >
      <motion.div
        animate={
          reduceMotion
            ? undefined
            : { scale: [1, 1.04, 1], opacity: [0.86, 1, 0.86] }
        }
        transition={
          reduceMotion
            ? undefined
            : { duration: 2.2, repeat: Infinity, ease: EASE }
        }
      >
        <Spinner size="lg" variant="primary" />
      </motion.div>
      <span className="text-sm">{label}</span>
    </motion.div>
  );
}

function EmptyCatalogState() {
  const reduceMotion = useReducedMotion() ?? false;
  return (
    <motion.div
      initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.3, ease: EASE }}
      className="flex h-64 flex-col items-center justify-center gap-3 text-muted-foreground"
    >
      <PackageSearch className="h-7 w-7" aria-hidden="true" />
      <span className="text-sm">
        Nenhum produto encontrado no catálogo para abrir a ficha.
      </span>
    </motion.div>
  );
}

interface ProductFichaContentProps {
  sku: string;
  realProfile: ProductProfileCatalogItem;
  isEditDialogOpen: boolean;
  onEditDialogOpenChange: (open: boolean) => void;
  auroraZoom: number;
}

function ProductFichaContent({
  sku,
  realProfile,
  isEditDialogOpen,
  onEditDialogOpenChange,
  auroraZoom,
}: ProductFichaContentProps) {
  const { activeCompanySlug } = useUserContext();
  const { mutate: upsertProfile, isPending: isSavingProfile } =
    useUpsertProductProfile();
  const { mutate: createInventoryEntry, isPending: isCreatingInventoryEntry } =
    useCreateInventoryEntry();
  const { data: historyData } = useInventoryHistory(sku);
  const { data: inventoryData } = useInventory(INVENTORY_LIMIT);

  const { data: importOperations } = useQuery({
    queryKey: ["inventory-import-operations", activeCompanySlug],
    queryFn: () => getOperations(),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const [activeTab, setActiveTab] = useState<ProductFichaTab>("receipts");
  const [isEntryDialogOpen, setIsEntryDialogOpen] = useState(false);
  const [isCountDialogOpen, setIsCountDialogOpen] = useState(false);
  const [countInput, setCountInput] = useState("");
  const [newStockStr, setNewStockStr] = useState("");
  const [newCostStr, setNewCostStr] = useState("");
  const [newNoteStr, setNewNoteStr] = useState("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [localCounts, setLocalCounts] = useState<LocalCounts>({});

  const [formData, setFormData] = useState<ProductFormData>(() =>
    profileToFormData(realProfile),
  );

  const storageKey = `${COUNTS_STORAGE_PREFIX}:${activeCompanySlug || "empresa"}`;

  useEffect(() => {
    let stored: LocalCounts = {};
    try {
      stored = parseStoredCounts(window.localStorage.getItem(storageKey));
    } catch {
      stored = {};
    }
    // Sincronização única com o armazenamento local ao trocar de empresa.
    setLocalCounts(stored);
  }, [storageKey]);

  const reduceMotion = useReducedMotion() ?? false;
  const tabsControls = useAnimationControls();
  const previousTabRef = useRef(activeTab);

  useEffect(() => {
    if (previousTabRef.current === activeTab) return;
    previousTabRef.current = activeTab;
    if (reduceMotion) return;
    void tabsControls.start({
      opacity: [0.58, 1],
      y: [6, 0],
      transition: { duration: 0.28, ease: EASE },
    });
  }, [activeTab, reduceMotion, tabsControls]);

  const localCountEntry = localCounts[sku] ?? null;

  const transitQty = useMemo(() => {
    const item = (inventoryData ?? []).find(
      (candidate) => (candidate.sku ?? "").trim() === sku.trim(),
    );
    return Math.max(0, Number(item?.transit_qty ?? 0) || 0);
  }, [inventoryData, sku]);

  const manifestSummary = useMemo(
    () => extractSkuManifests(sku, importOperations, transitQty),
    [sku, importOperations, transitQty],
  );

  const receipts = useMemo<ProductFichaReceipt[]>(
    () =>
      manifestSummary.receipts.map((receipt) => ({
        id: receipt.id,
        shipment: receipt.shipment,
        route: receipt.route,
        eta: receipt.etaLabel,
        status: receipt.status,
        units: receipt.units,
        volume: receipt.volume,
      })),
    [manifestSummary.receipts],
  );

  // O histórico só contém snapshots de saldo; variações são estimadas.
  const kardexList = useMemo(() => buildKardexRows(historyData), [historyData]);
  const hasEstimatedKardex = kardexList.some((row) => row.estimated);

  const kardexRows = useMemo<ProductFichaKardexRow[]>(() => {
    const rows: ProductFichaKardexRow[] = kardexList.map((row) => ({
      id: row.id,
      date: row.date,
      type:
        row.type === "snapshot"
          ? "Saldo"
          : row.type === "in"
            ? "Entrada"
            : "Saída",
      quantity: row.qty ?? 0,
      balance: row.balance,
      note: row.estimated
        ? "Estimado · sem documento vinculado"
        : row.doc,
    }));

    if (localCountEntry) {
      rows.unshift({
        id: `count-${sku}-${localCountEntry.savedAt}`,
        date: localCountEntry.savedAt,
        type: "Contagem física",
        quantity: localCountEntry.counted - localCountEntry.systemQuantity,
        balance: localCountEntry.counted,
        note: `Contagem local: ${fmt(localCountEntry.counted)} un. (sistema: ${fmt(localCountEntry.systemQuantity)} un.)`,
      });
    }

    return rows;
  }, [kardexList, localCountEntry, sku]);

  // Constantes de Armazenagem por Palete Padrão (1.2m x 1.0m x 1.5m)
  // 1 Palete = 1.8 m³ de volume útil e ocupa 1.2 m² de área no chão
  const PALLET_WIDTH_M = 1.2;
  const PALLET_LENGTH_M = 1.0;
  const PALLET_HEIGHT_M = 1.5;
  const PALLET_CBM =
    PALLET_WIDTH_M * PALLET_LENGTH_M * PALLET_HEIGHT_M; // 1.8 m³

  // Calculations
  const currentStock = realProfile?.quantity != null ? realProfile.quantity : 0;
  const costPriceNum = parseFormNum(
    formData.costPrice,
    realProfile?.cost_price || 0,
  );
  const taxCreditNum = parseFormNum(
    formData.taxCredit,
    realProfile?.tax_credit || 0,
  );
  const lengthNum = parseFormNum(formData.lengthCm, realProfile?.length_cm || 0);
  const widthNum = parseFormNum(formData.widthCm, realProfile?.width_cm || 0);
  const heightNum = parseFormNum(
    formData.heightCm,
    realProfile?.height_cm || 0,
  );
  const weightNum = parseFormNum(formData.weightKg, realProfile?.weight_kg || 0);

  // Volume unitário do produto em m³ (CBM)
  const unitVolumeM3Num =
    lengthNum > 0 && widthNum > 0 && heightNum > 0
      ? (lengthNum * widthNum * heightNum) / 1000000
      : 0;

  // Taxa de armazenagem mensal por m² informada no cadastro do produto.
  // Sem taxa configurada não existe estimativa: não usamos um valor padrão.
  const userStorageRate = parseFormNum(
    formData.storageRate,
    realProfile?.storage_cost_m2 || 0,
  );
  const storageRateNum = userStorageRate > 0 ? userStorageRate : 0;

  // Capacidade de unidades por palete
  // Se o usuário preencheu unitsPerPallet, usamos o valor manual; caso contrário, calculamos pela capacidade volumétrica do palete (1.8 m³ / volume do produto)
  const manualUnitsPerPallet = parseFormNum(
    formData.unitsPerPallet,
    realProfile?.units_per_pallet || 0,
  );
  const calculatedUnitsPerPallet =
    unitVolumeM3Num > 0 ? Math.floor(PALLET_CBM / unitVolumeM3Num) : 0;
  const effectiveUnitsPerPallet =
    manualUnitsPerPallet > 0 ? manualUnitsPerPallet : calculatedUnitsPerPallet;

  // Gallery images — dynamic list with max 4 photos
  const imageList: string[] = useMemo(
    () => parseImageList(formData.imageUrl || realProfile?.image_url),
    [formData.imageUrl, realProfile?.image_url],
  );

  const heroImageUrl = imageList[0] ? resolveImageUrl(imageList[0]) : null;
  const heroGallery = useMemo(
    () => imageList.slice(1).map((url) => resolveImageUrl(url)),
    [imageList],
  );

  const handleUploadImage = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Selecione um arquivo de imagem válido.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("A imagem excede o tamanho máximo de 10MB.");
      return;
    }
    if (imageList.length >= MAX_PHOTOS) {
      toast.error("O limite máximo é de 4 fotos.");
      return;
    }

    setIsUploadingImage(true);
    let uploadedUrl: string;
    try {
      const payload = new FormData();
      payload.append("file", file);
      try {
        const response = await api.post<{ url?: string }>(
          "/purchase/upload-photo",
          payload,
          { headers: { "Content-Type": "multipart/form-data" } },
        );
        if (!response.data?.url) throw new Error("Resposta inválida");
        uploadedUrl = String(response.data.url);
      } catch (error) {
        console.warn(
          "Upload direto para o servidor falhou, usando conversão local Base64:",
          error,
        );
        uploadedUrl = await fileToCompressedDataUrl(file);
      }

      const updated = [...imageList, uploadedUrl];
      const updatedStr = serializeImageList(updated);
      setFormData((prev) => ({ ...prev, imageUrl: updatedStr }));
      upsertProfile(
        {
          productSku: sku,
          payload: { image_url: updatedStr },
        },
        {
          onSuccess: () => {
            toast.success("Foto enviada com sucesso!");
          },
          onError: () => {
            toast.error("Erro ao salvar foto.");
          },
          onSettled: () => {
            setIsUploadingImage(false);
          },
        },
      );
    } catch {
      toast.error("Não foi possível carregar a imagem.");
      setIsUploadingImage(false);
    }
  };

  // Save profile updates
  const handleSaveProfile = () => {
    upsertProfile(
      {
        productSku: sku,
        payload: {
          display_name: formData.displayName,
          image_url: formData.imageUrl || null,
          supplier_name: formData.supplierName,
          supplier_lead_time: parseNum(formData.supplierLeadTime),
          ncm: formData.ncm,
          ean: formData.ean,
          tax_credit: parseNum(formData.taxCredit),
          cost_price: parseNum(formData.costPrice),
          length_cm: parseNum(formData.lengthCm),
          width_cm: parseNum(formData.widthCm),
          height_cm: parseNum(formData.heightCm),
          weight_kg: parseNum(formData.weightKg),
          qc_score: parseNum(formData.qcScore),
          qc_problems: formData.qcProblems,
          storage_cost_m2: parseNum(formData.storageRate),
          units_per_pallet: parseNum(formData.unitsPerPallet),
          notes: formData.notes,
        },
      },
      {
        onSuccess: () => {
          toast.success("Ficha técnica atualizada com sucesso!");
          onEditDialogOpenChange(false);
        },
        onError: () => {
          toast.error("Erro ao salvar alterações.");
        },
      },
    );
  };

  // CMV Simulation — quantidade e custo sempre vêm do formulário.
  const oldStock = currentStock;
  const oldCost = costPriceNum;

  const entryValidation = useMemo(
    () =>
      validateInventoryEntry({
        quantity: newStockStr,
        unitCost: newCostStr,
      }),
    [newStockStr, newCostStr],
  );
  const newStock = entryValidation.quantity ?? 0;
  const newCost = entryValidation.unitCost;
  const newCMV =
    entryValidation.valid && newCost != null
      ? computeWeightedCost({
          currentQuantity: oldStock,
          currentCost: oldCost,
          incomingQuantity: newStock,
          incomingCost: newCost,
        })
      : null;
  const entryTouched =
    newStockStr.trim() !== "" || newCostStr.trim() !== "";
  const entryValidationError =
    entryTouched && !entryValidation.valid
      ? entryValidation.errors[0] ?? null
      : null;

  const reservedStock = realProfile?.reserved ?? 0;
  const displayStock = localCountEntry ? localCountEntry.counted : currentStock;
  const hasPhysicalCount = localCountEntry != null || currentStock > 0;
  const productName = useMemo(() => {
    const candidates = [
      formData.displayName,
      realProfile?.display_name,
      realProfile?.erp_name,
    ];
    const direct = candidates
      .map((candidate) => (candidate ?? "").trim())
      .find((candidate) => isDistinctProductName(candidate, sku));
    if (direct) return direct;

    const inventoryItem = (inventoryData ?? []).find((item) => {
      const skuKey = normalizeSkuKey(item.sku);
      if (!skuKey) return false;
      return (
        skuKey === normalizeSkuKey(sku) ||
        skuKey === numericSkuKey(sku) ||
        (item.material_id != null &&
          normalizeSkuKey(String(item.material_id)) === normalizeSkuKey(sku))
      );
    });
    const inventoryName = (inventoryItem?.product_name ?? "").trim();
    return isDistinctProductName(inventoryName, sku) ? inventoryName : "";
  }, [
    formData.displayName,
    realProfile?.display_name,
    realProfile?.erp_name,
    inventoryData,
    sku,
  ]);
  const family = realProfile.product_group_name || "Individual";
  const displayName = productName || `Produto ${sku}`;

  const handleCreateEntry = () => {
    const validation = validateInventoryEntry({
      quantity: newStockStr,
      unitCost: newCostStr,
    });
    const quantity = validation.quantity;
    const unitCost = validation.unitCost;
    if (!validation.valid || quantity == null || unitCost == null) {
      toast.error(
        validation.errors[0] ?? "Informe quantidade e custo válidos.",
      );
      return;
    }

    createInventoryEntry(
      {
        productSku: sku,
        quantity,
        unitCost,
      },
      {
        onSuccess: (data) => {
          const response = data as {
            quantity_added?: unknown;
            quantity?: unknown;
            cost_price?: unknown;
          } | null;
          const quantityAdded =
            typeof response?.quantity_added === "number"
              ? response.quantity_added
              : quantity;
          const balance =
            typeof response?.quantity === "number"
              ? response.quantity
              : null;
          const costPrice =
            typeof response?.cost_price === "number"
              ? response.cost_price
              : unitCost;
          const note = newNoteStr.trim();
          toast.success("Entrada de estoque registrada com sucesso!", {
            description: `${fmt(quantityAdded)} un.${
              balance != null ? ` · saldo ${fmt(balance)} un.` : ""
            } · custo médio ${fmtMoney(costPrice)}${
              note ? ` · ${note}` : ""
            }`,
          });
          setIsEntryDialogOpen(false);
        },
        onError: () => {
          toast.error("Erro ao registrar entrada de estoque.");
        },
      },
    );
  };

  const openNewEntry = () => {
    setNewStockStr("");
    setNewCostStr("");
    setNewNoteStr("");
    setIsEntryDialogOpen(true);
  };

  const parsedCountInput = parseCountInput(countInput);
  const isCountInputValid = parsedCountInput !== null;

  const openCountDialog = () => {
    setCountInput(localCountEntry ? String(localCountEntry.counted) : "");
    setIsCountDialogOpen(true);
  };

  const handleSaveLocalCount = () => {
    const counted = parseCountInput(countInput);
    if (counted == null) {
      toast.error("Informe uma quantidade válida para a contagem.");
      return;
    }

    const entry: LocalCountEntry = {
      counted,
      systemQuantity: currentStock,
      savedAt: new Date().toISOString(),
    };
    const nextCounts: LocalCounts = { ...localCounts, [sku]: entry };
    setLocalCounts(nextCounts);

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextCounts));
    } catch {
      // Armazenamento local indisponível: a contagem segue válida na sessão.
    }

    toast.success("Contagem física registrada", {
      description: `${productName || sku} · ${fmt(counted)} un. (registro local)`,
    });
    setIsCountDialogOpen(false);
  };

  const productSpecs = useMemo<ProductFichaSpecItem[]>(() => {
    const items: ProductFichaSpecItem[] = [
      {
        label: "Custo de importação / CMV",
        value: costPriceNum > 0 ? fmtMoney(costPriceNum) : "—",
      },
      {
        label: "Crédito de ICMS",
        value: taxCreditNum > 0 ? fmtMoney(taxCreditNum) : "—",
      },
      {
        label: "NCM",
        value: formData.ncm || realProfile.ncm || "Sem vínculo",
      },
    ];
    if (formData.ean.trim()) {
      items.push({ label: "EAN", value: formData.ean.trim() });
    }
    if (formData.supplierName.trim()) {
      items.push({ label: "Fornecedor", value: formData.supplierName.trim() });
    }
    return items;
  }, [
    costPriceNum,
    taxCreditNum,
    formData.ncm,
    formData.ean,
    formData.supplierName,
    realProfile.ncm,
  ]);

  const storageSpecs = useMemo<ProductFichaSpecItem[]>(() => {
    const dim = (value: number) => (value > 0 ? fmt(value) : "—");
    return [
      {
        label: "C × L × A (cm)",
        value: `${dim(lengthNum)} × ${dim(widthNum)} × ${dim(heightNum)}`,
      },
      {
        label: "Peso",
        value: weightNum > 0 ? `${fmt(weightNum)} kg` : "—",
      },
      {
        label: "Unidades por palete",
        value:
          effectiveUnitsPerPallet > 0
            ? `${fmt(effectiveUnitsPerPallet)} un.`
            : "—",
      },
      {
        label: "Armazenagem mensal por m²",
        value: storageRateNum > 0 ? fmtMoney(storageRateNum) : "—",
      },
    ];
  }, [
    lengthNum,
    widthNum,
    heightNum,
    weightNum,
    effectiveUnitsPerPallet,
    storageRateNum,
  ]);

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: reduceMotion ? 0 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.42, ease: EASE }}
      >
        <ProductFichaHero
          sku={sku}
          name={displayName}
          family={family}
          imageUrl={heroImageUrl}
          gallery={heroGallery}
          stockQty={displayStock}
          reservedQty={reservedStock}
          incomingQty={manifestSummary.totalIncoming}
          nextArrivalTitle={
            manifestSummary.nextArrival
              ? `${manifestSummary.nextArrival.shipment} · ${manifestSummary.nextArrival.units.toLocaleString("pt-BR")} un.`
              : undefined
          }
          nextArrivalRoute={manifestSummary.nextArrival?.route}
          nextArrivalDate={manifestSummary.nextArrival?.etaLabel}
          onOpenEntry={openNewEntry}
          onOpenCount={openCountDialog}
          onUploadImage={handleUploadImage}
          isUploadingImage={isUploadingImage}
          onOpenReceiptsTab={() => setActiveTab("receipts")}
          onEditSpecs={() => onEditDialogOpenChange(true)}
          auroraZoom={auroraZoom}
          hasPhysicalCount={hasPhysicalCount}
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: reduceMotion ? 0 : 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: reduceMotion ? 0 : 0.42,
          ease: EASE,
          delay: reduceMotion ? 0 : 0.07,
        }}
      >
        <motion.div animate={tabsControls} className="min-w-0">
          <ProductFichaTabs
            sku={sku}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            receipts={receipts}
            kardex={kardexRows}
            specs={productSpecs}
            storageSpecs={storageSpecs}
            description={htmlToPlainText(formData.notes || realProfile?.notes)}
            ncmCode={formData.ncm || realProfile?.ncm || ""}
            onEditSpecs={() => onEditDialogOpenChange(true)}
            onOpenEntry={openNewEntry}
          />
        </motion.div>
      </motion.div>

      <AnimatePresence initial={false}>
        {activeTab === "kardex" && hasEstimatedKardex && (
          <motion.div
            key="estimated-kardex-note"
            initial={{
              opacity: 0,
              height: 0,
              y: reduceMotion ? 0 : -4,
            }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{
              opacity: 0,
              height: 0,
              y: reduceMotion ? 0 : -4,
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.26,
              ease: EASE,
            }}
            className="overflow-hidden"
          >
            <div className="pt-4">
              <div
                role="note"
                className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <p>
                  As variações abaixo são estimadas pela diferença entre
                  snapshots de saldo. Elas não comprovam um movimento fiscal
                  com documento, tipo e saldo próprios.
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ProductEditSpecsDialog
        open={isEditDialogOpen}
        onOpenChange={onEditDialogOpenChange}
        sku={sku}
        values={formData}
        onChange={(patch: Partial<ProductEditFormValues>) =>
          setFormData((prev) => ({ ...prev, ...patch }))
        }
        onSave={handleSaveProfile}
        isSaving={isSavingProfile}
        auroraZoom={auroraZoom}
      />

      <ProductEntryDialog
        open={isEntryDialogOpen}
        onOpenChange={setIsEntryDialogOpen}
        sku={sku}
        productName={productName || `Produto ${sku}`}
        family={family}
        imageUrl={heroImageUrl}
        currentStock={currentStock}
        currentCost={costPriceNum}
        quantity={newStockStr}
        unitCost={newCostStr}
        note={newNoteStr}
        onQuantityChange={setNewStockStr}
        onUnitCostChange={setNewCostStr}
        onNoteChange={setNewNoteStr}
        onSubmit={handleCreateEntry}
        isSubmitting={isCreatingInventoryEntry}
        previewWeightedCost={newCMV}
        validationError={entryValidationError}
        auroraZoom={auroraZoom}
      />

      <ProductCountDialog
        open={isCountDialogOpen}
        onOpenChange={setIsCountDialogOpen}
        sku={sku}
        productName={productName || `Produto ${sku}`}
        family={family}
        imageUrl={heroImageUrl}
        systemStock={currentStock}
        incomingQty={manifestSummary.totalIncoming}
        value={countInput}
        onValueChange={setCountInput}
        onSave={handleSaveLocalCount}
        isValid={isCountInputValid}
        auroraZoom={auroraZoom}
      />
    </>
  );
}

export function OperacoesProductFichaClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlSku = searchParams.get("sku")?.trim() ?? "";
  const { data: catalog, isLoading: isCatalogLoading } =
    useProductProfileCatalog("", true, CATALOG_LIMIT);

  const catalogList = useMemo(() => catalog ?? [], [catalog]);
  const { options: productOptions, isInventoryLoading } =
    useFichaProductOptions(catalogList);
  const hasNamedProduct = productOptions.some((item) => item.hasDistinctName);
  const waitingForProductNames =
    isInventoryLoading && catalogList.length > 0 && !hasNamedProduct;
  const firstSku = waitingForProductNames
    ? ""
    : (productOptions[0]?.sku ?? "");
  const effectiveSku = urlSku || firstSku;

  useEffect(() => {
    if (!urlSku && firstSku) {
      router.replace(
        `/operacoes/ficha-produto?sku=${encodeURIComponent(firstSku)}`,
      );
    }
  }, [urlSku, firstSku, router]);

  return (
    <ProductFichaAurora
      sku={effectiveSku}
      products={productOptions}
      isCatalogLoading={
        (isCatalogLoading || waitingForProductNames) && !effectiveSku
      }
      onSelectSku={(nextSku) =>
        router.replace(`/operacoes/ficha-produto?sku=${encodeURIComponent(nextSku)}`)
      }
    />
  );
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ sku: string }>;
}) {
  const resolvedParams = React.use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramSku =
    resolvedParams.sku === "_" ? "" : (resolvedParams.sku ?? "").trim();
  const urlSku = searchParams.get("sku")?.trim() ?? "";
  const { data: catalog, isLoading: isCatalogLoading } =
    useProductProfileCatalog("", true, CATALOG_LIMIT);

  const catalogList = useMemo(() => catalog ?? [], [catalog]);
  const { options: productOptions, isInventoryLoading } =
    useFichaProductOptions(catalogList);
  const hasNamedProduct = productOptions.some((item) => item.hasDistinctName);
  const waitingForProductNames =
    isInventoryLoading && catalogList.length > 0 && !hasNamedProduct;
  const firstSku = waitingForProductNames
    ? ""
    : (productOptions[0]?.sku ?? "");
  const effectiveSku = urlSku || paramSku || firstSku;

  return (
    <ProductFichaAurora
      sku={effectiveSku}
      products={productOptions}
      isCatalogLoading={
        (isCatalogLoading || waitingForProductNames) && !effectiveSku
      }
      onSelectSku={(nextSku) =>
        router.replace(`/operacoes/ficha-produto?sku=${encodeURIComponent(nextSku)}`)
      }
    />
  );
}
