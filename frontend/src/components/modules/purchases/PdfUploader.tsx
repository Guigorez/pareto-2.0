'use client'
import { Input } from "@/components/ui/input"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { FileUp, Loader2 } from "lucide-react"
import { toast } from "sonner"
import api from "@/services/api"

interface PdfUploaderProps {
    onExtractionSuccess: (data: any) => void;
}

export function PdfUploader({ onExtractionSuccess }: PdfUploaderProps) {
    const [isUploading, setIsUploading] = useState(false);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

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
            e.target.value = '';
        }
    };

    return (
        <div className="relative">
            <Input 
                type="file" 
                accept="application/pdf"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                onChange={handleFileChange}
                disabled={isUploading}
                title="Importar custos de PDF / DI"
            />
            <Button 
                type="button"
                variant="outline"
                size="sm"
                disabled={isUploading}
                className="h-8 max-sm:h-10 gap-1.5 cursor-pointer border-[#7753d9]/30 bg-white text-[#7753d9] hover:bg-[#7753d9]/5 dark:border-[#b095ff]/30 dark:bg-transparent dark:text-[#b095ff] dark:hover:bg-[#b095ff]/10"
                title="Lê valores e premissas de um PDF de proposta, packing list ou DI"
            >
                {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                    <FileUp className="w-3.5 h-3.5" />
                )}
                <span>{isUploading ? 'Lendo PDF...' : 'Ler PDF'}</span>
            </Button>
        </div>
    );
}
