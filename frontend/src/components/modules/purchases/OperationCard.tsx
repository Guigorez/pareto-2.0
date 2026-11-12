import React from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ImportOperation } from '@/api/purchase';
import { Calendar, Package, DollarSign, ArrowRight, Truck, MoreVertical, Edit, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface OperationCardProps {
    operation: ImportOperation;
    onDelete?: (id: number) => void;
    onEdit?: (op: ImportOperation) => void;
}

export function OperationCard({ operation, onDelete, onEdit }: OperationCardProps) {
    const router = useRouter();

    // Mock progress based on status (simulated logic)
    const getProgress = (status: string) => {
        switch (status.toLowerCase()) {
            case 'planning': return 10;
            case 'pending': return 30;
            case 'in_transit': return 60;
            case 'customs': return 80;
            case 'completed': return 100;
            default: return 0;
        }
    };

    const getStatusVariant = (status: string) => {
        switch (status.toLowerCase()) {
            case 'pending': return 'warning' as const;
            case 'in_transit': return 'info' as const;
            case 'customs': return 'warning' as const;
            case 'completed': return 'success' as const;
            default: return 'secondary' as const;
        }
    };

    // Calculate totals from containers if available
    const totalContainers = operation.containers?.length || 0;
    const totalValue = operation.containers?.reduce((acc, c) => acc + (c.total_cif || 0), 0) || 0;

    return (
        <Card className="transition-all cursor-pointer border shadow-none bg-card hover:bg-muted/10">
            <CardHeader className="pb-2">
                <div className="flex justify-between items-start">
                    <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                            <Badge variant={getStatusVariant(operation.status)} size="sm" dot>
                                {operation.status.replace('_', ' ').toUpperCase()}
                            </Badge>
                            {operation.approval_status === 'approved' ? (
                                <Badge variant="success" size="sm" dot>
                                    ✓ Aprovada
                                </Badge>
                            ) : operation.approval_status === 'in_review' ? (
                                <Badge variant="warning" size="sm" dot>
                                    ⏳ Em Revisão
                                </Badge>
                            ) : operation.approval_status === 'changes_requested' ? (
                                <Badge variant="danger" size="sm" dot>
                                    ⚠ Ajustes Solicitados
                                </Badge>
                            ) : (
                                <Badge variant="secondary" size="sm">
                                    Rascunho
                                </Badge>
                            )}
                        </div>
                        <CardTitle className="text-xl font-semibold tracking-tight text-foreground">
                            {operation.name}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground line-clamp-1">{operation.description || 'Sem descrição'}</p>
                    </div>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreVertical className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit?.(operation); }}>
                                <Edit className="size-4" />
                                <span>Editar</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                variant="destructive"
                                onClick={(e) => { e.stopPropagation(); onDelete?.(operation.id); }}
                            >
                                <Trash2 className="size-4" />
                                <span>Excluir</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </CardHeader>
            <CardContent onClick={() => router.push(`/compras/operacoes/${operation.id}`)}>
                <div className="space-y-4">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground flex items-center gap-2">
                            <Truck className="w-4 h-4" /> Progresso
                        </span>
                        <span className="font-semibold">{getProgress(operation.status)}%</span>
                    </div>
                    <Progress value={getProgress(operation.status)} className="h-2" />

                    <div className="grid grid-cols-2 gap-4 pt-2">
                        <div className="flex flex-col">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Package className="w-3 h-3" /> Containers
                            </span>
                            <span className="font-medium">{totalContainers}</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <DollarSign className="w-3 h-3" /> Valor Total
                            </span>
                            <span className="font-medium text-green-600">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalValue)}
                            </span>
                        </div>
                        <div className="flex flex-col col-span-2">
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Calendar className="w-3 h-3" /> Criado em
                            </span>
                            <span className="font-medium">
                                {new Date(operation.created_at).toLocaleDateString('pt-BR')}
                            </span>
                        </div>
                    </div>
                </div>
            </CardContent>
            <CardFooter>
                <Button
                    variant="outline"
                    className="w-full group"
                >
                    Ver Detalhes
                    <ArrowRight className="w-4 h-4 ml-2 group-hover:translate-x-1 transition-transform" />
                </Button>
            </CardFooter>
        </Card>
    );
}
