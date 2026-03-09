"use client";

import { useCallback, useRef, useState } from "react";
import { UploadCloud, Loader2, CheckCircle2, AlertCircle, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  useDeleteMarketplaceUpload,
  useMarketplaceUploads,
  useUploadMarketplace,
} from "@/hooks/use-marketplace";
import type {
  MarketplaceKey,
  MarketplaceUploadListItem,
  MarketplaceUploadResponse,
} from "@/types/marketplace";

const MARKETPLACE_COLORS: Record<MarketplaceKey, string> = {
  shopee: "bg-orange-50 border-orange-200",
  amazon: "bg-yellow-50 border-yellow-200",
  mercado_livre: "bg-blue-50 border-blue-200",
  magalu: "bg-sky-50 border-sky-200",
  olist: "bg-green-50 border-green-200",
  madeira_madeira: "bg-amber-50 border-amber-200",
};

const MARKETPLACE_BADGE_VARIANTS: Record<MarketplaceKey, string> = {
  shopee: "bg-orange-100 text-orange-700",
  amazon: "bg-yellow-100 text-yellow-700",
  mercado_livre: "bg-blue-100 text-blue-700",
  magalu: "bg-sky-100 text-sky-700",
  olist: "bg-green-100 text-green-700",
  madeira_madeira: "bg-amber-100 text-amber-700",
};

const CONSOLIDATION_BADGE: Record<
  "none" | "partial" | "confirmed",
  { label: string; className: string }
> = {
  none: { label: "Não consolidado", className: "bg-slate-100 text-slate-500" },
  partial: { label: "Parcial", className: "bg-yellow-100 text-yellow-700" },
  confirmed: { label: "Confirmado", className: "bg-emerald-100 text-emerald-700" },
};

function fmt(value: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(value);
}

interface Props {
  marketplace: MarketplaceKey;
  label: string;
  onResult?: (result: MarketplaceUploadResponse) => void;
}

export function MarketplaceUploadCard({ marketplace, label, onResult }: Props) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [lastResult, setLastResult] = useState<MarketplaceUploadResponse | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { mutate: upload, isPending, isError, error } = useUploadMarketplace();
  const { data: uploads } = useMarketplaceUploads(marketplace);
  const { mutate: deleteUpload, isPending: isDeleting } = useDeleteMarketplaceUpload();

  const handleFile = useCallback(
    (file: File) => {
      upload(
        { marketplace, file },
        {
          onSuccess: (result) => {
            setLastResult(result);
            onResult?.(result);
            if (inputRef.current) inputRef.current.value = "";
          },
        }
      );
    },
    [marketplace, upload, onResult]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const latestUpload: MarketplaceUploadListItem | undefined = uploads?.[0];
  const consolidationBadge = latestUpload
    ? CONSOLIDATION_BADGE[latestUpload.consolidation_status ?? "none"]
    : null;

  return (
    <Card
      className={cn(
        "border-2 transition-all duration-200",
        MARKETPLACE_COLORS[marketplace]
      )}
    >
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold text-slate-800">{label}</CardTitle>
          <span
            className={cn(
              "text-xs font-semibold px-2 py-0.5 rounded-full",
              MARKETPLACE_BADGE_VARIANTS[marketplace]
            )}
          >
            {uploads?.length ?? 0} upload{uploads?.length !== 1 ? "s" : ""}
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Dropzone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => !isPending && inputRef.current?.click()}
          className={cn(
            "border-2 border-dashed rounded-lg p-4 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors min-h-[100px]",
            isDragOver
              ? "border-blue-400 bg-blue-50"
              : "border-slate-300 hover:border-slate-400 bg-white",
            isPending && "pointer-events-none opacity-60"
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleInputChange}
          />
          {isPending ? (
            <>
              <Loader2 className="h-6 w-6 text-blue-500 animate-spin" />
              <p className="text-xs text-slate-500">Processando...</p>
            </>
          ) : isDragOver ? (
            <>
              <UploadCloud className="h-6 w-6 text-blue-500" />
              <p className="text-xs text-blue-600 font-medium">Solte o arquivo aqui</p>
            </>
          ) : (
            <>
              <UploadCloud className="h-6 w-6 text-slate-400" />
              <p className="text-xs text-slate-500 text-center">
                Arraste ou clique para enviar
                <br />
                <span className="text-slate-400">.xlsx, .xls, .csv</span>
              </p>
            </>
          )}
        </div>

        {/* Error */}
        {isError && (
          <div className="flex items-center gap-2 text-red-600 bg-red-50 rounded-md px-3 py-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <p className="text-xs">
              {(error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
                "Erro ao processar arquivo."}
            </p>
          </div>
        )}

        {/* Last result */}
        {lastResult && (
          <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 rounded-md px-3 py-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <p className="text-xs">
              {lastResult.total_records} registros &mdash; Lucro:{" "}
              <span className="font-semibold">{fmt(lastResult.total_lucro_liquido)}</span>
            </p>
          </div>
        )}

        {/* Latest upload summary */}
        {latestUpload && (
          <div className="text-xs text-slate-500 border border-slate-200 rounded-md px-3 py-2 bg-white space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-slate-700 truncate min-w-0">
                {latestUpload.original_filename}
              </p>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-slate-400 hover:text-red-500 shrink-0"
                disabled={isDeleting}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteUpload(latestUpload.upload_id);
                }}
              >
                {isDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-slate-400">
                {latestUpload.total_records} reg &bull; {fmt(latestUpload.total_lucro_liquido)} lucro
              </p>
              {consolidationBadge && (
                <span
                  className={cn(
                    "text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap",
                    consolidationBadge.className
                  )}
                >
                  {consolidationBadge.label}
                  {latestUpload.consolidation_status === "partial" && (
                    <> ({latestUpload.confirmed_count}/{latestUpload.total_records})</>
                  )}
                </span>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
