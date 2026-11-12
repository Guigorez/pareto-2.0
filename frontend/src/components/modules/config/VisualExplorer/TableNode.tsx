import { memo } from 'react';
import { Handle, Position, NodeProps, Node } from '@xyflow/react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Database, Key, Link2, TableProperties } from "lucide-react";
import { Badge } from "@/components/ui/badge";

type Column = {
    name: string;
    type: string;
    nullable: boolean;
    isPrimaryKey?: boolean;
    isForeignKey?: boolean;
};

// Define the data shape
type TableNodeData = {
    label: string;
    columns: Column[];
    rowCount?: number;
    modules?: string[];
    onNodeClick?: (nodeId: string) => void;
} & Record<string, unknown>;

// Define the Node type
type TableNodeType = Node<TableNodeData, 'table'>;

const getModuleColor = (module: string) => {
    switch (module.toLowerCase()) {
        case 'vendas': return 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20';
        case 'estoque': return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
        case 'compras': return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
        default: return 'bg-zinc-100 text-zinc-700 dark:bg-[#18181b] dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-800/80';
    }
}

const formatNumber = (num?: number) => {
    if (num === undefined) return '-';
    return new Intl.NumberFormat('en-US', { notation: "compact", maximumFractionDigits: 1 }).format(num);
}

const TableNode = ({ id, data }: NodeProps<TableNodeType>) => {
    return (
        <Card
            className="min-w-[280px] rounded-xl shadow-xs border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] group/card hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors cursor-pointer overflow-hidden"
            onClick={() => data.onNodeClick?.(id)}
        >
            <CardHeader className="p-3 bg-zinc-50/70 dark:bg-[#18181b] border-b border-zinc-200/80 dark:border-zinc-800/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm font-semibold flex items-center gap-2 text-foreground">
                        <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span className="truncate max-w-[180px]" title={data.label}>{data.label}</span>
                    </CardTitle>
                    <div className="flex items-center text-[10px] font-mono tabular-nums text-muted-foreground bg-white dark:bg-[#131316] px-1.5 py-0.5 rounded-full border border-zinc-200/80 dark:border-zinc-800/80">
                        <TableProperties className="w-3 h-3 mr-1" />
                        {formatNumber(data.rowCount)}
                    </div>
                </div>

                {data.modules && data.modules.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                        {data.modules.map((mod: string) => (
                            <Badge key={mod} variant="outline" className={`text-[10px] px-1.5 py-0 h-4 border ${getModuleColor(mod)}`}>
                                {mod}
                            </Badge>
                        ))}
                    </div>
                )}
            </CardHeader>

            <CardContent className="p-0">
                <ScrollArea className="h-[250px] w-full">
                    <div className="flex flex-col">
                        {data.columns.map((col: Column) => (
                            <div
                                key={col.name}
                                className="relative flex items-center justify-between px-3 py-1.5 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors group border-b border-zinc-200/50 dark:border-zinc-800/50 last:border-0"
                            >
                                {/* Left Handle (Incoming) */}
                                <Handle
                                    type="target"
                                    position={Position.Left}
                                    id={`${col.name}-target`}
                                    className="w-2 h-2 !bg-zinc-400 !border-zinc-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                    style={{ left: -5 }}
                                />

                                <div className="flex items-center gap-2 overflow-hidden">
                                    {col.isPrimaryKey && <Key className="w-3 h-3 text-amber-500 shrink-0" />}
                                    {col.isForeignKey && <Link2 className="w-3 h-3 text-zinc-500 dark:text-zinc-400 shrink-0" />}
                                    <span className={`font-medium text-foreground truncate ${col.isPrimaryKey ? 'text-amber-700 dark:text-amber-400' : ''}`}>
                                        {col.name}
                                    </span>
                                </div>
                                <span className="text-muted-foreground font-mono text-[10px] ml-2 shrink-0">{col.type}</span>

                                {/* Right Handle (Outgoing) */}
                                <Handle
                                    type="source"
                                    position={Position.Right}
                                    id={`${col.name}-source`}
                                    className="w-2 h-2 !bg-indigo-500 !border-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                    style={{ right: -5 }}
                                />
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
};

export default memo(TableNode);
