'use client'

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
            toast.error("O arquivo deve ser um PDF.");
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
                toast.success("Custos extraídos com sucesso!");
                onExtractionSuccess(response.data.data);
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
            <input 
                type="file" 
                accept="application/pdf"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                onChange={handleFileChange}
                disabled={isUploading}
            />
            <Button 
                type="button"
                variant="outline"
                disabled={isUploading}
                className="border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold text-xs uppercase tracking-wider rounded-2xl h-10 px-4 flex items-center gap-2 shadow-sm transition-all duration-200"
            >
                {isUploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                    <FileUp className="w-4 h-4" />
                )}
                Ler PDF
            </Button>
        </div>
    );
}
