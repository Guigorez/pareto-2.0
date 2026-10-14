"use client";

import React, { useState, useRef } from "react";
import { Upload, Link as LinkIcon, X, Loader2, Image as ImageIcon, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveImageUrl, cn } from "@/lib/utils";
import api from "@/services/api";
import { toast } from "sonner";

interface ImageUploadInputProps {
  value?: string | null;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
}

/**
 * Resizes and compresses image to lightweight base64 Data URL (fallback).
 */
function fileToCompressedDataUrl(file: File, maxWidth = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function ImageUploadInput({
  value,
  onChange,
  label = "Foto / Imagem do Produto",
  placeholder = "https://... ou faça upload do computador",
  className,
}: ImageUploadInputProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resolvedUrl = resolveImageUrl(value);

  const handleUploadFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Por favor, selecione um arquivo de imagem (PNG, JPG, WEBP, etc.)");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("A imagem excede o tamanho máximo de 10MB.");
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await api.post("/purchase/upload-photo", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data?.url) {
        onChange(res.data.url);
        toast.success("Foto enviada com sucesso!");
      } else {
        throw new Error("Resposta inválida");
      }
    } catch (err) {
      console.warn("Upload direto para o servidor falhou, usando conversão local Base64:", err);
      try {
        const base64 = await fileToCompressedDataUrl(file);
        onChange(base64);
        toast.success("Foto anexada com sucesso!");
      } catch (convErr) {
        toast.error("Não foi possível carregar a imagem.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleUploadFile(file);
    }
    // reset input value so re-selecting same file triggers change
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleUploadFile(file);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleUploadFile(file);
          return;
        }
      }
    }
  };

  const handleCopyLink = () => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    setHasCopied(true);
    toast.success("Link copiado para a área de transferência!");
    setTimeout(() => setHasCopied(false), 2000);
  };

  return (
    <div className={cn("space-y-1.5", className)} onPaste={handlePaste}>
      <div className="flex items-center justify-between">
        {label && <Label className="text-xs font-semibold text-foreground">{label}</Label>}
        <button
          type="button"
          onClick={() => setShowUrlInput(!showUrlInput)}
          className="text-[11px] text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
        >
          <LinkIcon className="w-3 h-3" />
          {showUrlInput ? "Ocultar campo de link" : "Colar link URL"}
        </button>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/avif"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Main dropzone / preview area */}
      <div
        tabIndex={0}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={(e) => {
          if (!value && !isUploading) {
            fileInputRef.current?.click();
          }
        }}
        className={cn(
          "rounded-lg border transition-all duration-200 overflow-hidden outline-none focus:ring-1 focus:ring-primary/40",
          !value && "cursor-pointer hover:border-primary/50",
          isDragOver
            ? "border-primary bg-primary/5 ring-2 ring-primary/20"
            : "border-border bg-card/60 hover:bg-card",
          value ? "p-2.5" : "p-3.5"
        )}
      >
        {value ? (
          <div className="flex items-center gap-3">
            {/* Image Preview Box */}
            <div className="relative w-14 h-14 rounded-md overflow-hidden bg-muted/40 border border-border shrink-0 flex items-center justify-center">
              {isUploading ? (
                <Loader2 className="w-5 h-5 text-primary animate-spin" />
              ) : (
                <img
                  src={resolvedUrl}
                  alt="Preview do produto"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    // Fallback to placeholder icon on render error
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
              )}
            </div>

            {/* Info and action buttons */}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-foreground truncate">
                  {value.startsWith("data:") ? "Imagem incorporada (Base64)" : value.split("/").pop()}
                </span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 px-1.5 py-0.2 rounded">
                  Carregada
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground truncate font-mono">
                {value.length > 50 ? `${value.slice(0, 50)}...` : value}
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 text-[11px] px-2 gap-1 cursor-pointer"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-3 h-3" />
                  Substituir
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[11px] px-2 gap-1 cursor-pointer text-muted-foreground hover:text-foreground"
                  onClick={handleCopyLink}
                >
                  {hasCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <LinkIcon className="w-3 h-3" />}
                  {hasCopied ? "Copiado!" : "Copiar"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[11px] px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 gap-1 cursor-pointer"
                  onClick={() => onChange("")}
                >
                  <X className="w-3 h-3" />
                  Remover
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {isUploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <ImageIcon className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-foreground">
                  {isUploading ? "Enviando imagem..." : "Arraste uma foto ou clique para escolher"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  PNG, JPG, WEBP até 10MB • Aceita colar com <kbd className="px-1 py-0.2 bg-muted rounded font-mono text-[9px]">Ctrl+V</kbd>
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs font-medium gap-1.5 shrink-0 cursor-pointer shadow-xs"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {isUploading ? "Enviando..." : "Escolher do Computador"}
            </Button>
          </div>
        )}
      </div>

      {/* Optional URL input toggle */}
      {showUrlInput && (
        <div className="pt-1">
          <Input
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="h-8 text-xs bg-background border-border font-mono"
          />
        </div>
      )}
    </div>
  );
}
