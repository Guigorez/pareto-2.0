import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Database, Key } from "lucide-react";

type Column = {
    name: string;
    type: string;
    nullable: boolean;
};

type TableNodeData = {
    label: string;
    columns: Column[];
};

const TableNode = ({ data }: NodeProps<TableNodeData>) => {
    return (
        <Card className="min-w-[250px] shadow-lg border-2 border-slate-200 dark:border-slate-800 bg-card">
            <CardHeader className="p-3 bg-muted/50 border-b">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Database className="w-4 h-4 text-primary" />
                    {data.label}
                </CardTitle>
            </CardHeader>

            <CardContent className="p-0">
                <ScrollArea className="h-[300px] w-full">
                    <div className="flex flex-col">
                        {data.columns.map((col: Column) => (
                            <div
                                key={col.name}
                                className="relative flex items-center justify-between px-3 py-2 text-xs hover:bg-muted/50 transition-colors group border-b border-border/40 last:border-0"
                            >
                                {/* Left Handle (Incoming) */}
                                <Handle
                                    type="target"
                                    position={Position.Left}
                                    id={`${col.name}-target`}
                                    className="w-2 h-2 !bg-slate-400 !border-slate-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                    style={{ left: -5 }}
                                />

                                <div className="flex items-center gap-2">
                                    <span className="font-medium text-foreground">{col.name}</span>
                                    {/* Icon for PK/FK could go here if known */}
                                </div>
                                <span className="text-muted-foreground font-mono text-[10px]">{col.type}</span>

                                {/* Right Handle (Outgoing) */}
                                <Handle
                                    type="source"
                                    position={Position.Right}
                                    id={`${col.name}-source`}
                                    className="w-2 h-2 !bg-primary !border-primary opacity-0 group-hover:opacity-100 transition-opacity"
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
