"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownToLine,
  Boxes,
  Calculator,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Ellipsis,
  ImagePlus,
  Info,
  Landmark,
  Loader2,
  Mail,
  Maximize2,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  Truck,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn, formatNumber } from "@/lib/utils";

import styles from "./product-ficha.module.css";
import { ProductPalletIcon } from "./ProductPalletIcon";

export interface ProductFichaHeroProps {
  sku: string;
  name: string;
  family: string;
  imageUrl?: string | null;
  gallery?: string[];
  stockQty: number;
  reservedQty?: number;
  incomingQty: number;
  nextArrivalTitle?: string;
  nextArrivalRoute?: string;
  nextArrivalDate?: string;
  onOpenEntry: () => void;
  onOpenCount: () => void;
  onUploadImage?: (file: File) => void;
  isUploadingImage?: boolean;
  onOpenReceiptsTab?: () => void;
  onEditSpecs?: () => void;
  auroraZoom?: number;
  hasPhysicalCount?: boolean;
}

export function ProductFichaHero({
  sku,
  name,
  family,
  imageUrl,
  gallery,
  stockQty,
  reservedQty,
  incomingQty,
  nextArrivalTitle,
  nextArrivalRoute,
  nextArrivalDate,
  onOpenEntry,
  onOpenCount,
  onUploadImage,
  isUploadingImage = false,
  onOpenReceiptsTab,
  onEditSpecs,
  auroraZoom,
  hasPhysicalCount,
}: ProductFichaHeroProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  const images = useMemo(() => {
    const merged = [imageUrl, ...(gallery ?? [])].filter(
      (url): url is string => Boolean(url && url.trim()),
    );
    return Array.from(new Set(merged));
  }, [imageUrl, gallery]);

  const activeUrl =
    selectedUrl && images.includes(selectedUrl)
      ? selectedUrl
      : (images[0] ?? null);
  const activeIndex = activeUrl ? images.indexOf(activeUrl) : -1;
  const showActiveImage = Boolean(activeUrl) && failedUrl !== activeUrl;
  const reserved = reservedQty ?? 0;
  const available = Math.max(0, stockQty - reserved);
  const showUnknownStock = stockQty === 0 && hasPhysicalCount === false;
  const hasArrival = Boolean(nextArrivalTitle?.trim());

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) onUploadImage?.(file);
    event.target.value = "";
  };

  const stepImage = (direction: -1 | 1) => {
    if (images.length <= 1) return;
    const current = activeIndex >= 0 ? activeIndex : 0;
    const next = (current + direction + images.length) % images.length;
    setSelectedUrl(images[next] ?? null);
  };

  useEffect(() => {
    if (!isExpanded || images.length <= 1) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const current = activeIndex >= 0 ? activeIndex : 0;
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      const next = (current + direction + images.length) % images.length;
      setSelectedUrl(images[next] ?? null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, images, activeIndex]);

  return (
    <section className={styles.skuTop}>
      {/* Galeria */}
      <div className={styles.skuGallery}>
        <div className={styles.skuStage}>
          {activeUrl && showActiveImage ? (
            <Image
              src={activeUrl}
              alt={`${name} — imagem ${Math.max(activeIndex, 0) + 1}`}
              fill
              unoptimized
              sizes="(min-width: 1024px) 45vw, 100vw"
              className="object-contain"
              onError={() => setFailedUrl(activeUrl)}
            />
          ) : (
            <span className="flex size-20 items-center justify-center rounded-full border border-dashed border-[var(--aurora-line,#eae8ee)] bg-white/60 dark:bg-white/[0.03]">
              <Package className="size-12 text-[var(--aurora-soft)]" />
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            aria-label="Ampliar imagem do produto"
            className={styles.skuExpandBtn}
          >
            <Maximize2 className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className={styles.skuThumbs}>
          {images.map((url, index) => {
            const isActive = url === activeUrl;
            const isBroken = failedUrl === url;
            return (
              <button
                key={`${url}-${index}`}
                type="button"
                onClick={() => setSelectedUrl(url)}
                aria-label={`Selecionar imagem ${index + 1}`}
                aria-pressed={isActive}
                className={cn(
                  styles.skuThumb,
                  isActive && styles.skuThumbActive,
                )}
              >
                {isBroken ? (
                  <span className="flex h-full w-full items-center justify-center">
                    <Package className="size-5 text-[var(--aurora-soft)]" />
                  </span>
                ) : (
                  <Image
                    src={url}
                    alt=""
                    fill
                    unoptimized
                    sizes="78px"
                    className="object-contain"
                    onError={() => setFailedUrl(url)}
                  />
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingImage}
            aria-label="Adicionar foto do produto"
            className={styles.skuAddThumb}
          >
            {isUploadingImage ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="size-4" aria-hidden="true" />
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>
      </div>

      {/* Resumo & Ações */}
      <div className={styles.skuDetails}>
        <div className={styles.skuHeading}>
          <span className={styles.skuEyebrow}>
            <Boxes
              className={cn("size-3.5", styles.skuEyebrowIcon)}
              aria-hidden="true"
            />
            {family} · {sku}
          </span>
          <Link
            href="/tarefas?tab=colaboracao&canal=operacoes"
            className={styles.skuChannelLink}
          >
            <MessageSquare className="size-3.5" aria-hidden="true" />
            Levar ao canal
          </Link>
        </div>

        <h2 className={styles.skuTitle}>{name}</h2>

        <div className={styles.skuStats}>
          <button
            type="button"
            onClick={onOpenCount}
            aria-label="Conferir contagem física"
            className={styles.skuStat}
          >
            <span className={styles.skuStatLabel}>
              Estoque físico
              <Pencil className="size-3" aria-hidden="true" />
            </span>
            <strong
              className={
                showUnknownStock ? styles.skuStatUnknown : styles.skuStatValue
              }
            >
              {showUnknownStock
                ? "Sem contagem"
                : `${formatNumber(stockQty)} un.`}
            </strong>
          </button>

          <button
            type="button"
            onClick={onOpenReceiptsTab}
            aria-label="Ver recebimentos"
            className={styles.skuStat}
          >
            <span className={styles.skuStatLabel}>
              A receber
              <ArrowDownToLine className="size-3.5" aria-hidden="true" />
            </span>
            <strong className={styles.skuStatValue}>
              {incomingQty > 0 ? `${formatNumber(incomingQty)} un.` : "—"}
            </strong>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenReceiptsTab?.()}
          className={styles.skuTransit}
        >
          <ProductPalletIcon className={styles.palletMini} />
          {hasArrival ? (
            <>
              <span className={styles.skuTransitMain}>
                <b>{nextArrivalTitle}</b>
                <small>{nextArrivalRoute || "Embarque previsto"}</small>
              </span>
              <span className={styles.skuTransitDate}>
                <small>Chegada prevista</small>
                <b>{nextArrivalDate || "—"}</b>
              </span>
            </>
          ) : (
            <>
              <span className={styles.skuTransitMain}>
                <b>Estoque disponível</b>
                <small>
                  {reserved > 0
                    ? `${formatNumber(reserved)} un. reservadas`
                    : "Sem novas chegadas previstas"}
                </small>
              </span>
              <span className={styles.skuTransitDate}>
                <small>Disponível</small>
                <b>{formatNumber(available)} un.</b>
              </span>
            </>
          )}
          <ChevronRight
            className="size-4 shrink-0 text-[var(--aurora-soft)]"
            aria-hidden="true"
          />
        </button>

        <div className={styles.skuActions}>
          <button
            type="button"
            onClick={onOpenEntry}
            className={styles.skuActionPrimary}
          >
            <Plus className="size-4" aria-hidden="true" />
            Nova entrada
          </button>

          <button
            type="button"
            onClick={onOpenCount}
            className={styles.skuActionPlain}
          >
            <ClipboardCheck className="size-4" aria-hidden="true" />
            Contagem física
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Mais ações"
                className={styles.skuActionMore}
              >
                <Ellipsis className="size-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {onEditSpecs ? (
                <DropdownMenuItem onSelect={() => onEditSpecs()}>
                  <Pencil aria-hidden="true" />
                  Editar ficha
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem asChild>
                <Link href="/operacoes/lisalog">
                  <Truck aria-hidden="true" />
                  Expedição e etiquetas
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/operacoes/correios">
                  <Mail aria-hidden="true" />
                  Rastreamento Correios
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/compras/impostos">
                  <Landmark aria-hidden="true" />
                  Tributos e NCMs
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  href={`/vendas/viabilidade-margem?sku=${encodeURIComponent(sku)}`}
                >
                  <Calculator aria-hidden="true" />
                  Simular margem
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
        <DialogContent
          showCloseButton={false}
          className="w-[calc(100%-1.5rem)] max-w-[780px] gap-0 rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-5 text-[var(--aurora-ink)] shadow-xl sm:p-6"
          overlayClassName="bg-[#1b1627]/55 backdrop-blur-[2px]"
          style={
            auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <DialogTitle className="truncate text-[16px] font-semibold tracking-[-0.02em] text-[var(--aurora-ink)]">
                {name}
              </DialogTitle>
              <p className="mt-0.5 truncate text-xs text-[var(--aurora-muted)]">
                {family} · {sku}
              </p>
              <DialogDescription className="sr-only">
                Foto ampliada do produto {name}
              </DialogDescription>
            </div>
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              aria-label="Fechar"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border-0 bg-transparent text-xl leading-none text-[var(--aurora-muted)] transition-colors hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)]"
            >
              ×
            </button>
          </div>

          <div className="relative mt-4 h-[min(56vh,460px)] w-full overflow-hidden rounded-xl border border-[var(--aurora-line)] bg-[var(--aurora-panel)]">
            {activeUrl && showActiveImage ? (
              <Image
                src={activeUrl}
                alt={`${name} — imagem ${Math.max(activeIndex, 0) + 1}`}
                fill
                unoptimized
                sizes="(min-width: 1024px) 780px, 100vw"
                className="object-contain"
                onError={() => setFailedUrl(activeUrl)}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center">
                <Package className="size-12 text-[var(--aurora-soft)]" />
              </span>
            )}
          </div>

          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => stepImage(-1)}
              disabled={images.length <= 1}
              aria-label="Foto anterior"
              className="flex size-8 items-center justify-center rounded-full border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)] transition-colors hover:bg-[var(--aurora-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--aurora-canvas)]"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span
              className="min-w-[112px] text-center text-xs font-medium tabular-nums text-[var(--aurora-muted)]"
              aria-live="polite"
            >
              Foto {activeIndex >= 0 ? activeIndex + 1 : 0} de {images.length}
            </span>
            <button
              type="button"
              onClick={() => stepImage(1)}
              disabled={images.length <= 1}
              aria-label="Próxima foto"
              className="flex size-8 items-center justify-center rounded-full border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-[var(--aurora-ink)] transition-colors hover:bg-[var(--aurora-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[var(--aurora-canvas)]"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {images.map((url, index) => {
              const isActive = url === activeUrl;
              const isBroken = failedUrl === url;
              return (
                <button
                  key={`lightbox-${url}-${index}`}
                  type="button"
                  onClick={() => setSelectedUrl(url)}
                  aria-label={`Selecionar imagem ${index + 1}`}
                  aria-pressed={isActive}
                  className={cn(
                    "relative size-16 shrink-0 overflow-hidden rounded-lg border-2 bg-[var(--aurora-panel)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--aurora-canvas)]",
                    isActive
                      ? "border-[var(--aurora-purple)]"
                      : "border-transparent hover:border-[var(--aurora-line)]",
                  )}
                >
                  {isBroken ? (
                    <span className="flex h-full w-full items-center justify-center">
                      <Package className="size-5 text-[var(--aurora-soft)]" />
                    </span>
                  ) : (
                    <Image
                      src={url}
                      alt=""
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-contain"
                      onError={() => setFailedUrl(url)}
                    />
                  )}
                </button>
              );
            })}

            {onUploadImage ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingImage}
                aria-label="Adicionar foto do produto"
                className="flex size-16 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-[var(--aurora-line)] bg-transparent text-[var(--aurora-muted)] transition-colors hover:border-[var(--aurora-purple)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-purple)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isUploadingImage ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
              </button>
            ) : null}
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 border-t border-[var(--aurora-line)] pt-3">
            <Info
              className="size-3.5 shrink-0 text-[var(--aurora-soft)]"
              aria-hidden="true"
            />
            <p className="text-center text-[11px] leading-snug text-[var(--aurora-muted)]">
              Clique nas miniaturas ou use as setas para navegar pelas fotos
              deste SKU.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default ProductFichaHero;
