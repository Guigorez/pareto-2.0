import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { MoldFactory, MoldFactoryCreate, MoldFactoryUpdate, createMoldFactory, updateMoldFactory } from "@/api/factory"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"

interface MoldFormDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    mold?: MoldFactory | null
}

export function MoldFormDialog({ open, onOpenChange, mold }: MoldFormDialogProps) {
    const queryClient = useQueryClient()
    const isEdit = !!mold

    const form = useForm<MoldFactoryCreate>({
        defaultValues: {
            name: "",
            signatory_company: "",
            authorized_signatory: "",
            authorized_signatory_2: "",
            seller_name: "",
            seller_address: "",
            seller_phone: "",
            port_of_loading: "",
            beneficiary_name: "",
            beneficiary_account: "",
            beneficiary_address: "",
            swift_code: "",
            beneficiary_bank: "",
            beneficiary_bank_address: "",
            bank_code: "",
            branch_code: "",
        }
    })

    useEffect(() => {
        if (open) {
            if (mold) {
                form.reset({
                    name: mold.name || "",
                    signatory_company: mold.signatory_company || "",
                    authorized_signatory: mold.authorized_signatory || "",
                    authorized_signatory_2: mold.authorized_signatory_2 || "",
                    seller_name: mold.seller_name || "",
                    seller_address: mold.seller_address || "",
                    seller_phone: mold.seller_phone || "",
                    port_of_loading: mold.port_of_loading || "",
                    beneficiary_name: mold.beneficiary_name || "",
                    beneficiary_account: mold.beneficiary_account || "",
                    beneficiary_address: mold.beneficiary_address || "",
                    swift_code: mold.swift_code || "",
                    beneficiary_bank: mold.beneficiary_bank || "",
                    beneficiary_bank_address: mold.beneficiary_bank_address || "",
                    bank_code: mold.bank_code || "",
                    branch_code: mold.branch_code || "",
                })
            } else {
                form.reset({
                    name: "",
                    signatory_company: "",
                    authorized_signatory: "",
                    authorized_signatory_2: "",
                    seller_name: "",
                    seller_address: "",
                    seller_phone: "",
                    port_of_loading: "",
                    beneficiary_name: "",
                    beneficiary_account: "",
                    beneficiary_address: "",
                    swift_code: "",
                    beneficiary_bank: "",
                    beneficiary_bank_address: "",
                    bank_code: "",
                    branch_code: "",
                })
            }
        }
    }, [open, mold, form])

    const mutation = useMutation({
        mutationFn: async (data: MoldFactoryCreate) => {
            if (isEdit) {
                return updateMoldFactory(mold.id, data as MoldFactoryUpdate)
            }
            return createMoldFactory(data)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['mold-factories'] })
            toast.success(isEdit ? "Fábrica de Molde atualizada com sucesso!" : "Fábrica de Molde cadastrada com sucesso!")
            onOpenChange(false)
        },
        onError: () => {
            toast.error("Ocorreu um erro ao salvar o molde.")
        }
    })

    const onSubmit = (data: MoldFactoryCreate) => {
        mutation.mutate(data)
    }

    const SectionTitle = ({ title }: { title: string }) => (
        <div className="flex items-center gap-4 mt-6 mb-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-slate-400 whitespace-nowrap">{title}</h4>
            <Separator className="flex-1" />
        </div>
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl h-[85vh] p-0 overflow-hidden flex flex-col">
                <DialogHeader className="p-6 pb-4 border-b">
                    <DialogTitle>{isEdit ? 'Editar Molde' : 'Novo Molde'}</DialogTitle>
                </DialogHeader>
                
                <ScrollArea className="flex-1 p-6">
                    <Form {...form}>
                        <form id="mold-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-2 pb-6">
                            
                            <SectionTitle title="MOLD - Bloco Geral" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Nome Principal (Alias)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ramlly Kitchen" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="signatory_company" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Signatory Company</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name of Authorized Signatory</FormLabel>
                                        <FormControl><Input placeholder="Ex: Jiliang Fan" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory_2" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name of Authorized Signatory 2</FormLabel>
                                        <FormControl><Input placeholder="Ex: Tao" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="MOLD - Bloco do Vendedor" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="seller_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Seller</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="seller_phone" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Tel/Mobile</FormLabel>
                                        <FormControl><Input placeholder="Ex: +86-138..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="seller_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Address</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="port_of_loading" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Port of Loading</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="MOLD - Bloco Bancário" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="beneficiary_name" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Name</FormLabel>
                                        <FormControl><Input placeholder="Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_account" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Beneficiary Account No.</FormLabel>
                                        <FormControl><Input placeholder="86041..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="swift_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Swift Code</FormLabel>
                                        <FormControl><Input placeholder="BKNBCN2N" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="bank_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Bank Code</FormLabel>
                                        <FormControl><Input placeholder="Ex: 12345" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="branch_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Branch Code</FormLabel>
                                        <FormControl><Input placeholder="Ex: 001" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Bank</FormLabel>
                                        <FormControl><Input placeholder="BANK OF NINGBO" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Bank's Address</FormLabel>
                                        <FormControl><Input placeholder="NO. 345 NINGDONG ROAD..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Address</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                        </form>
                    </Form>
                </ScrollArea>
                
                <div className="p-4 border-t flex justify-end gap-2 bg-slate-50">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
                    <Button type="submit" form="mold-form" disabled={mutation.isPending}>
                        {mutation.isPending ? 'Salvando...' : 'Salvar Molde'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
