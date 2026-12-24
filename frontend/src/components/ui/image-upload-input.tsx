"use client";

import React, { useState, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion, type Transition } from "framer-motion";
import { Upload, Link as LinkIcon, X, Loader2, Image as ImageIcon, Check } from "lucide-react";
import { BareButton, Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  const dragDepthRef = useRef(0);
  const shouldReduceMotion = useReducedMotion();

  const resolvedUrl = resolveImageUrl(value);
  const smoothTransition: Transition = shouldReduceMotion
    ? { duration: 0 }
    : { duration: 0.2, ease: [0.22, 1, 0.36, 1] };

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

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = "copy";
    }
    if (!isDragOver) {
      setIsDragOver(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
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
        <BareButton
          type="button"
          onClick={() => setShowUrlInput(!showUrlInput)}
          className="text-[11px] text-primary hover:underline flex items-center gap-1 cursor-pointer font-medium"
        >
          <LinkIcon className="w-3 h-3" />
          {showUrlInput ? "Ocultar campo de link" : "Colar link URL"}
        </BareButton>
      </div>

      {/* Hidden file input */}
      <Input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/avif"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Main dropzone / preview area */}
      <div
        tabIndex={0}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => {
          if (!value && !isUploading) {
            fileInputRef.current?.click();
          }
        }}
        className={cn(
          "group/dropzone relative rounded-lg border overflow-hidden outline-none transition-[border-color,background-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none",
          !value && "cursor-pointer motion-safe:active:scale-[0.995]",
          isDragOver
            ? "border-primary bg-primary/[0.07] ring-2 ring-primary/25 shadow-sm motion-safe:scale-[1.01]"
            : cn(
                "border-border bg-card/60",
                !value && "hover:border-primary/50 hover:bg-card hover:shadow-xs",
                value && "hover:border-border/80 hover:bg-card"
              ),
          value ? "p-2.5" : "p-3.5"
        )}
      >
        {value ? (
          <div className="flex items-center gap-3">
            {/* Image Preview Box */}
            <div className="relative w-14 h-14 rounded-md overflow-hidden bg-muted/40 border border-border shrink-0 flex items-center justify-center">
              <AnimatePresence initial={false} mode="wait">
                <motion.div
                  key={isUploading ? "uploading" : "preview"}
                  initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                  transition={smoothTransition}
                  className="flex h-full w-full items-center justify-center will-change-transform"
                >
                  {isUploading ? (
                    <Loader2 className="w-5 h-5 text-primary animate-spin motion-reduce:animate-none" />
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
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Info and action buttons */}
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-foreground truncate">
                  {value.startsWith("data:") ? "Imagem incorporada (Base64)" : value.split("/").pop()}
                </span>
                <Badge variant="success" size="xs">
                  Carregada
                </Badge>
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
                  <motion.span
                    key={hasCopied ? "copied" : "copy"}
                    initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={smoothTransition}
                    className="inline-flex items-center will-change-transform"
                  >
                    {hasCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <LinkIcon className="w-3 h-3" />}
                  </motion.span>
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
              <div
                className={cn(
                  "w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 transition-[transform,background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  isDragOver
                    ? "bg-primary/15 shadow-xs motion-safe:scale-110"
                    : "motion-safe:group-hover/dropzone:scale-105 motion-safe:group-active/dropzone:scale-95"
                )}
              >
                {isUploading ? (
                  <Loader2 className="w-5 h-5 animate-spin motion-reduce:animate-none" />
                ) : (
                  <ImageIcon className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-foreground">
                  {isUploading
                    ? "Enviando imagem..."
                    : isDragOver
                      ? "Solte a imagem para enviar"
                      : "Arraste uma foto ou clique para escolher"}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  PNG, JPG, WEBP até 10MB • Aceita colar com <kbd className="px-1 py-0.5 bg-muted rounded font-mono text-[10px]">Ctrl+V</kbd>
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
                <Loader2 className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              {isUploading ? "Enviando..." : "Escolher do Computador"}
            </Button>
          </div>
        )}
      </div>

      {/* Optional URL input toggle */}
      <AnimatePresence initial={false}>
        {showUrlInput && (
          <motion.div
            key="url-input"
            initial={shouldReduceMotion ? false : { height: 0, opacity: 0, y: -4 }}
            animate={{ height: "auto", opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: shouldReduceMotion ? 0 : -4 }}
            transition={smoothTransition}
            className="overflow-hidden"
          >
            <div className="pt-1">
              <Input
                value={value || ""}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                className="h-8 text-xs bg-background border-border font-mono"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
