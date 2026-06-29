"use client";

import { useCallback, useRef, useState } from "react";
import { UploadCloud, Loader2, CheckCircle2, AlertCircle, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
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

const MARKETPLACE_LOGOS: Record<MarketplaceKey, string> = {
  shopee: "/images/shopee_logo2_cropped.png",
  amazon: "/images/amazon_logo2_cropped.png",
  mercado_livre: "/images/meli_logo_cropped.png",
  magalu: "/images/magalu_logo_cropped.png",
  olist: "/images/olist_logo.png",
  madeira_madeira: "/images/madeira_logo.png",
};

const MARKETPLACE_STYLES: Record<MarketplaceKey, { theme: string; textClass: string; borderClass: string; iconBg: string; logoFilter: string }> = {
  shopee: { theme: "bg-[#FF5722]/70 hover:bg-[#FF5722]/80", textClass: "text-white", borderClass: "border-[#FF5722]", iconBg: "bg-white/20 group-hover:bg-white/30", logoFilter: "brightness-0 invert" },
  amazon: { theme: "bg-[#111827]/70 hover:bg-[#111827]/80", textClass: "text-white", borderClass: "border-[#111827]", iconBg: "bg-white/20 group-hover:bg-white/30", logoFilter: "brightness-0 invert" },
  mercado_livre: { theme: "bg-[#FFE600]/70 hover:bg-[#FFE600]/80", textClass: "text-slate-900", borderClass: "border-[#FFE600]", iconBg: "bg-black/10 group-hover:bg-black/20", logoFilter: "brightness-0 opacity-20" },
  magalu: { theme: "bg-[#0050f0]/70 hover:bg-[#0050f0]/80", textClass: "text-white", borderClass: "border-[#0050f0]", iconBg: "bg-white/20 group-hover:bg-white/30", logoFilter: "brightness-0 invert" },
  olist: { theme: "bg-[#00A650]/70 hover:bg-[#00A650]/80", textClass: "text-white", borderClass: "border-[#00A650]", iconBg: "bg-white/20 group-hover:bg-white/30", logoFilter: "brightness-0 invert" },
  madeira_madeira: { theme: "bg-[#FF6600]/70 hover:bg-[#FF6600]/80", textClass: "text-white", borderClass: "border-[#FF6600]", iconBg: "bg-white/20 group-hover:bg-white/30", logoFilter: "brightness-0 invert" },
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
  const uploadCount = uploads?.length ?? 0;

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => !isPending && inputRef.current?.click()}
        className={cn(
          "relative rounded-[10px] p-6 cursor-pointer transition-all duration-300 border-2 flex flex-col items-center justify-center min-h-[160px] overflow-hidden group",
          MARKETPLACE_STYLES[marketplace].theme,
          MARKETPLACE_STYLES[marketplace].borderClass,
          MARKETPLACE_STYLES[marketplace].textClass,
          isDragOver && "brightness-110 shadow-sm",
          isPending && "pointer-events-none opacity-80"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={handleInputChange}
        />

        {/* Upload count badge */}
        {uploadCount > 0 && (
          <div className="absolute top-3 right-3 text-[10px] font-semibold bg-white/20 px-2 py-0.5 rounded-full z-20 pointer-events-none backdrop-blur-sm">
            {uploadCount} upload{uploadCount !== 1 ? 's' : ''}
          </div>
        )}

        {/* Marca d'água gigantesca e translúcida (Fundo inteiro) */}
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <img 
            src={MARKETPLACE_LOGOS[marketplace]} 
            alt="" 
            className="w-full h-full object-contain opacity-100" 
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        </div>

        {/* Conteúdo central (Ação de Upload) */}
        <div className="relative z-10 flex flex-col items-center">
          <h3 className="font-bold text-[16px] tracking-tight mb-4 drop-shadow-sm">{label}</h3>
          
          <div className={cn(
            "w-10 h-10 rounded-full flex items-center justify-center mb-2 transition-colors",
            MARKETPLACE_STYLES[marketplace].iconBg,
            isDragOver && "bg-white/40"
          )}>
            {isPending ? (
               <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
               <UploadCloud className="h-5 w-5" />
            )}
          </div>
          
          <span className={cn(
            "text-[12px] font-medium opacity-80",
            isDragOver && "opacity-100 font-bold"
          )}>
            {isPending ? "Processando..." : (isDragOver ? "Solte o arquivo aqui" : "Soltar arquivo aqui")}
          </span>
        </div>
      </div>

      {/* Alertas e Histórico (Fora do Dropzone) */}
      
      {/* Error State */}
      {isError && (
        <div className="flex items-start gap-2 text-red-600 bg-red-50 border border-red-100 rounded-[8px] px-3 py-2.5 shadow-sm">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p className="text-xs">
            {(error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
              "Erro ao processar arquivo."}
          </p>
        </div>
      )}

      {/* Upload Success (Current session) */}
      {lastResult && (
        <div className="flex items-center justify-between text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-[8px] px-3 py-2.5 shadow-sm animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
             <CheckCircle2 className="h-4 w-4 shrink-0" />
             <p className="text-xs font-medium">Upload finalizado</p>
          </div>
          <span className="text-[11px] font-semibold">{lastResult.total_records} registros</span>
        </div>
      )}

      {/* Latest Upload History (From DB) */}
      {!lastResult && latestUpload && (
        <div className="text-xs text-slate-500 border border-slate-200 rounded-[8px] px-3 py-2 bg-white shadow-sm flex items-center justify-between group">
          <div className="flex flex-col gap-0.5 min-w-0 pr-2">
            <div className="flex items-center gap-2">
              <p className="font-medium text-slate-700 truncate min-w-0" title={latestUpload.original_filename}>
                {latestUpload.original_filename}
              </p>
              {latestUpload.consolidation_status === "confirmed" && (
                <span className="bg-emerald-100 text-emerald-700 text-[9px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap">
                  Confirmado
                </span>
              )}
              {latestUpload.consolidation_status === "partial" && (
                <span className="bg-amber-100 text-amber-700 text-[9px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap">
                  Parcial
                </span>
              )}
            </div>
            <p className="text-[10px] opacity-70">Último arquivo enviado</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-slate-400 hover:text-red-500 hover:bg-red-50 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
            disabled={isDeleting}
            onClick={(e) => { e.stopPropagation(); deleteUpload(latestUpload.upload_id); }}
            title="Excluir último upload"
          >
            {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      )}
    </div>
  );
}
