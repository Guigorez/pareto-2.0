'use client'
import { useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { FileUp, Loader2 } from "lucide-react"
import { toast } from "sonner"
import api from "@/services/api"
import { cn } from "@/lib/utils"

interface PdfUploaderProps {
    onExtractionSuccess: (data: any) => void;
}

export function PdfUploader({ onExtractionSuccess }: PdfUploaderProps) {
    const [isUploading, setIsUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const dragDepth = useRef(0);

    const processFile = async (file: File) => {
        if (file.type !== "application/pdf") {
            toast.error("O arquivo selecionado deve ser um PDF.");
            return;
        }

        setIsUploading(true);
        const formData = new FormData();
        formData.append("file", file);

        try {
            const response = await api.post('/purchase/operations/extract-pdf', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            });

            if (response.data?.status === 'success') {
                toast.success("Custos e premissas extraídos com sucesso do PDF!");
                onExtractionSuccess(response.data.data);
            } else {
                toast.error(response.data?.detail || "O PDF foi lido, mas nenhum custo foi reconhecido. Revise as premissas manualmente.");
            }
        } catch (error: any) {
            console.error(error);
            toast.error(error.response?.data?.detail || "Erro ao processar PDF.");
        } finally {
            setIsUploading(false);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            await processFile(file);
        } finally {
            e.target.value = '';
        }
    };

    const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        if (isUploading) return;
        dragDepth.current += 1;
        setIsDragging(true);
    };

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        if (isUploading) return;
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setIsDragging(false);
    };

    const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        dragDepth.current = 0;
        setIsDragging(false);
        if (isUploading) return;
        const file = e.dataTransfer?.files?.[0];
        if (file) await processFile(file);
    };

    return (
        <div
            className={cn(
                "group relative inline-flex rounded-md transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                isDragging && "motion-safe:scale-[1.04]"
            )}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <Input
                type="file"
                accept="application/pdf"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 disabled:cursor-not-allowed"
                onChange={handleFileChange}
                onDrop={(e) => e.preventDefault()}
                disabled={isUploading}
                title="Importar custos de PDF / DI"
            />
            <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isUploading}
                className={cn(
                    "h-8 max-sm:h-10 gap-1.5 cursor-pointer border-[#7753d9]/30 bg-white text-[#7753d9] hover:bg-[#7753d9]/5 dark:border-[#b095ff]/30 dark:bg-transparent dark:text-[#b095ff] dark:hover:bg-[#b095ff]/10",
                    "transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.96] motion-reduce:transform-none motion-reduce:transition-none",
                    isUploading && "motion-safe:animate-pulse-soft motion-reduce:animate-none",
                    isDragging && "border-[#7753d9] bg-[#7753d9]/10 dark:border-[#b095ff] dark:bg-[#b095ff]/15"
                )}
                title="Lê valores e premissas de um PDF de proposta, packing list ou DI"
            >
                {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                    <FileUp className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:scale-110 motion-reduce:transform-none" />
                )}
                <span>{isUploading ? 'Lendo PDF...' : 'Ler PDF'}</span>
            </Button>
            {/* Tactile pulsing ring on drag-over */}
            <span
                aria-hidden="true"
                className={cn(
                    "pointer-events-none absolute -inset-1 rounded-lg border border-[#7753d9]/60 dark:border-[#b095ff]/60 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                    isDragging ? "opacity-100 scale-100 motion-safe:animate-pulse-soft" : "opacity-0 scale-95"
                )}
            />
        </div>
    );
}
