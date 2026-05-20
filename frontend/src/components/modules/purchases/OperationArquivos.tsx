'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Upload, FileText, Trash2, Download, File as FileIcon, FileSpreadsheet } from 'lucide-react';
import { toast } from 'sonner';
import {
    getOperationDocuments,
    uploadOperationDocument,
    deleteOperationDocument,
    OperationDocument,
} from '@/api/purchase';
import api from '@/services/api';
import { OperationReportButtons } from './OperationReportButtons';

interface Props {
    operationId: number;
    operationName?: string;
}

const DOC_TYPES = [
    { id: 'ci', label: 'Commercial Invoice (CI)', color: 'blue' },
    { id: 'pl', label: 'Packing List (PL)', color: 'amber' },
    { id: 'bl', label: 'Bill of Lading (BL)', color: 'emerald' },
];

const colorMap: Record<string, { bg: string; border: string; text: string; icon: string }> = {
    blue: { bg: 'bg-slate-50/50', border: 'border-slate-100', text: 'text-slate-700', icon: 'text-slate-500' },
    amber: { bg: 'bg-amber-50/50', border: 'border-amber-100', text: 'text-amber-700', icon: 'text-amber-500' },
    emerald: { bg: 'bg-emerald-50/50', border: 'border-emerald-100', text: 'text-emerald-700', icon: 'text-emerald-500' },
};

export function OperationArquivos({ operationId, operationName }: Props) {
    const [documents, setDocuments] = useState<OperationDocument[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState<string | null>(null);

    useEffect(() => {
        loadDocuments();
    }, [operationId]);

    async function loadDocuments() {
        try {
            const docs = await getOperationDocuments(operationId);
            setDocuments(docs);
        } catch {
            toast.error('Erro ao carregar documentos');
        } finally {
            setLoading(false);
        }
    }

    async function handleUpload(docType: string, files: FileList | null) {
        if (!files || files.length === 0) return;
        setUploading(docType);
        try {
            for (const file of Array.from(files)) {
                await uploadOperationDocument(operationId, docType, file);
            }
            toast.success('Arquivo(s) enviado(s)!');
            await loadDocuments();
        } catch {
            toast.error('Erro ao enviar arquivo');
        } finally {
            setUploading(null);
        }
    }

    async function handleDelete(docId: number) {
        try {
            await deleteOperationDocument(docId);
            toast.success('Arquivo removido');
            setDocuments(prev => prev.filter(d => d.id !== docId));
        } catch {
            toast.error('Erro ao remover arquivo');
        }
    }

    function handleDownload(doc: OperationDocument) {
        const baseUrl = api.defaults.baseURL || '';
        window.open(`${baseUrl}${doc.file_url}`, '_blank');
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[300px]">
                <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
            </div>
        );
    }

    return (
        <div className="space-y-6 pt-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* System Reports Section */}
            <Card className="border-slate-100 shadow-sm bg-slate-50/30">
                <CardContent className="p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-emerald-100 rounded-lg">
                            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div>
                            <h4 className="text-sm font-bold text-slate-800">Relatórios do Sistema</h4>
                            <p className="text-xs text-slate-500 tracking-tight">Gere planilhas de resumo, PI, Packing List e Custos da operação.</p>
                        </div>
                    </div>
                    <OperationReportButtons operationId={operationId} operationName={operationName} />
                </CardContent>
            </Card>

            <div className="grid gap-6 md:grid-cols-3">
                {DOC_TYPES.map((type) => {
                    const colors = colorMap[type.color];
                    const typeDocs = documents.filter(d => d.doc_type === type.id);
                    const isUploadingThis = uploading === type.id;

                    return (
                        <DocCard
                            key={type.id}
                            type={type}
                            colors={colors}
                            documents={typeDocs}
                            isUploading={isUploadingThis}
                            onUpload={(files) => handleUpload(type.id, files)}
                            onDelete={handleDelete}
                            onDownload={handleDownload}
                        />
                    );
                })}
            </div>
        </div>
    );
}

function DocCard({
    type,
    colors,
    documents,
    isUploading,
    onUpload,
    onDelete,
    onDownload,
}: {
    type: { id: string; label: string; color: string };
    colors: { bg: string; border: string; text: string; icon: string };
    documents: OperationDocument[];
    isUploading: boolean;
    onUpload: (files: FileList | null) => void;
    onDelete: (id: number) => void;
    onDownload: (doc: OperationDocument) => void;
}) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [isDragOver, setIsDragOver] = useState(false);

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragOver(false);
        onUpload(e.dataTransfer.files);
    };

    return (
        <Card className={`${colors.border} shadow-sm`}>
            <CardHeader className={`pb-3 ${colors.bg} rounded-t-lg`}>
                <div className="flex items-center gap-2">
                    <FileText className={`w-4 h-4 ${colors.icon}`} />
                    <CardTitle className={`text-sm font-bold ${colors.text}`}>{type.label}</CardTitle>
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">{documents.length} arquivo(s)</p>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
                {/* Upload Zone */}
                <div
                    className={`border-2 border-dashed rounded-xl p-4 text-center transition-all cursor-pointer ${isDragOver
                            ? 'border-slate-400 bg-slate-50'
                            : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                        }`}
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={handleDrop}
                >
                    <input
                        ref={fileRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => onUpload(e.target.files)}
                    />
                    {isUploading ? (
                        <Loader2 className="w-5 h-5 animate-spin text-slate-400 mx-auto" />
                    ) : (
                        <>
                            <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                            <p className="text-xs text-slate-400">Arraste ou clique para enviar</p>
                        </>
                    )}
                </div>

                {/* File List */}
                {documents.map((doc) => (
                    <div key={doc.id} className="flex items-center gap-2 p-2 rounded-lg bg-slate-50/50 border border-slate-100">
                        <FileIcon className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <span className="text-xs text-slate-700 font-medium truncate flex-1" title={doc.file_name}>
                            {doc.file_name}
                        </span>
                        <div className="flex gap-1">
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-slate-400 hover:text-slate-900"
                                onClick={() => onDownload(doc)}
                            >
                                <Download className="w-3 h-3" />
                            </Button>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-slate-400 hover:text-red-600"
                                onClick={() => onDelete(doc.id)}
                            >
                                <Trash2 className="w-3 h-3" />
                            </Button>
                        </div>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
}
