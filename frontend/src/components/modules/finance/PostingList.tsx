import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { FinancialPosting } from "@/types/finance";
import { format } from "date-fns";

interface PostingListProps {
    postings: FinancialPosting[];
    onSelectPosting: (posting: FinancialPosting) => void;
}

export function PostingList({ postings, onSelectPosting }: PostingListProps) {
    return (
        <div className="rounded-md border">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Vencimento</TableHead>
                        <TableHead>Pagamento</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Valor</TableHead>
                        <TableHead>Status</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {postings.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                                Nenhum lançamento encontrado.
                            </TableCell>
                        </TableRow>
                    ) : (
                        postings.map((posting) => (
                            <TableRow
                                key={posting.id}
                                className="cursor-pointer hover:bg-slate-50"
                                onClick={() => onSelectPosting(posting)}
                            >
                                <TableCell className="font-medium">
                                    {format(new Date(posting.due_date), "dd/MM/yyyy")}
                                </TableCell>
                                <TableCell>
                                    {posting.payment_date ? format(new Date(posting.payment_date), "dd/MM/yyyy") : "-"}
                                </TableCell>
                                <TableCell>
                                    <div className="flex flex-col">
                                        <span className="font-medium">{posting.title}</span>
                                        <span className="text-xs text-muted-foreground">{posting.category}</span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <span className={posting.type === 'payable' ? "text-red-500 font-medium" : "text-green-500 font-medium"}>
                                        {posting.type === 'payable' ? "- " : "+ "}
                                        {new Intl.NumberFormat("pt-BR", {
                                            style: "currency",
                                            currency: "BRL",
                                        }).format(posting.amount)}
                                    </span>
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        className={
                                            posting.status === "paid" ? "bg-green-100 text-green-800 hover:bg-green-200 border-green-200" :
                                                posting.status === "overdue" ? "bg-red-100 text-red-800 hover:bg-red-200 border-red-200" :
                                                    "bg-slate-100 text-slate-800 hover:bg-slate-200 border-slate-200"
                                        }
                                        variant="outline"
                                    >
                                        {posting.status === "paid" ? "Pago" : posting.status === "overdue" ? "Atrasado" : "Pendente"}
                                    </Badge>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
        </div>
    );
}
