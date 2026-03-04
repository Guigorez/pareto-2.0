import { ProductMarginAnalysis } from "@/api/margin"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { cn, getMarginTextColorClass } from "@/lib/utils"

interface MarginTableProps {
    data: ProductMarginAnalysis[]
}

export function MarginTable({ data }: MarginTableProps) {
    // Sort data by Margin BRL Descending
    const sortedData = [...data].sort((a, b) => b.margin_brl - a.margin_brl)

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        }).format(value)
    }

    const getQuadrantBadge = (quadrant: string) => {
        switch (quadrant) {
            case "Stars":
                return <Badge className="bg-yellow-500 hover:bg-yellow-600">Stars ⭐</Badge>
            case "Cash Cows":
                return <Badge className="bg-emerald-500 hover:bg-emerald-600">Cash Cows 🐄</Badge>
            case "Question Marks":
                return <Badge className="bg-blue-500 hover:bg-blue-600">Question Marks ❓</Badge>
            case "Dogs":
                return <Badge className="bg-red-500 hover:bg-red-600">Dogs 🐕</Badge>
            default:
                return <Badge variant="outline">{quadrant}</Badge>
        }
    }

    return (
        <div className="rounded-md border bg-white">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Vol. Vendido</TableHead>
                        <TableHead className="text-right">Custo Médio CIF</TableHead>
                        <TableHead className="text-right">Preço Venda Médio</TableHead>
                        <TableHead className="text-right">Margem Unit. (R$)</TableHead>
                        <TableHead className="text-right">Margem (%)</TableHead>
                        <TableHead className="text-center">Quadrante</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {sortedData.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={7} className="h-24 text-center">
                                Nehum dado encontrado.
                            </TableCell>
                        </TableRow>
                    ) : (
                        sortedData.map((item) => (
                            <TableRow key={item.product_name}>
                                <TableCell className="font-medium">
                                    {item.product_name}
                                    <div className="text-xs text-muted-foreground">{item.sku || 'S/N'}</div>
                                </TableCell>
                                <TableCell className="text-right">{item.volume_sold}</TableCell>
                                <TableCell className="text-right text-red-600 font-medium">
                                    {formatCurrency(item.avg_cif_cost)}
                                </TableCell>
                                <TableCell className="text-right text-emerald-600 font-medium">
                                    {formatCurrency(item.avg_sale_price)}
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                    <span className={cn(getMarginTextColorClass(item.margin_percent))}>
                                        {formatCurrency(item.margin_brl)}
                                    </span>
                                </TableCell>
                                <TableCell className="text-right font-bold">
                                    <span className={cn(getMarginTextColorClass(item.margin_percent))}>
                                        {item.margin_percent.toFixed(2)}%
                                    </span>
                                </TableCell>
                                <TableCell className="text-center">
                                    {getQuadrantBadge(item.category_quadrant)}
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    )
}
