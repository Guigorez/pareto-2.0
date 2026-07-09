import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { SupplierFactory, SupplierFactoryCreate, SupplierFactoryUpdate, createFactory, updateFactory } from "@/api/factory"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"

interface FactoryFormDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    factory?: SupplierFactory | null
}

export function FactoryFormDialog({ open, onOpenChange, factory }: FactoryFormDialogProps) {
    const queryClient = useQueryClient()
    const isEdit = !!factory

    const form = useForm<SupplierFactoryCreate>({
        defaultValues: {
            name: "",
            signatory_company: "",
            authorized_signatory: "",
            authorized_signatory_2: "",
            shipper_name: "",
            shipper_address: "",
            shipper_contact: "",
            shipper_email: "",
            factory_name: "",
            factory_email: "",
            factory_address: "",
            beneficiary_name: "",
            beneficiary_address: "",
            beneficiary_account_number: "",
            swift_code: "",
            beneficiary_bank: "",
            beneficiary_bank_address: "",
            mold_signatory_company: "",
            mold_authorized_signatory: "",
            mold_authorized_signatory_2: "",
            mold_seller_name: "",
            mold_seller_address: "",
            mold_seller_phone: "",
            mold_beneficiary_name: "",
            mold_beneficiary_account: "",
            mold_beneficiary_address: "",
            mold_swift_code: "",
            mold_beneficiary_bank: "",
            mold_beneficiary_bank_address: "",
            mold_bank_code: "",
            mold_branch_code: "",
        }
    })

    useEffect(() => {
        if (open) {
            if (factory) {
                form.reset({
                    name: factory.name || "",
                    signatory_company: factory.signatory_company || "",
                    authorized_signatory: factory.authorized_signatory || "",
                    authorized_signatory_2: factory.authorized_signatory_2 || "",
                    shipper_name: factory.shipper_name || "",
                    shipper_address: factory.shipper_address || "",
                    shipper_contact: factory.shipper_contact || "",
                    shipper_email: factory.shipper_email || "",
                    factory_name: factory.factory_name || "",
                    factory_email: factory.factory_email || "",
                    factory_address: factory.factory_address || "",
                    beneficiary_name: factory.beneficiary_name || "",
                    beneficiary_address: factory.beneficiary_address || "",
                    beneficiary_account_number: factory.beneficiary_account_number || "",
                    swift_code: factory.swift_code || "",
                    beneficiary_bank: factory.beneficiary_bank || "",
                    beneficiary_bank_address: factory.beneficiary_bank_address || "",
                    mold_signatory_company: factory.mold_signatory_company || "",
                    mold_authorized_signatory: factory.mold_authorized_signatory || "",
                    mold_authorized_signatory_2: factory.mold_authorized_signatory_2 || "",
                    mold_seller_name: factory.mold_seller_name || "",
                    mold_seller_address: factory.mold_seller_address || "",
                    mold_seller_phone: factory.mold_seller_phone || "",
                    mold_beneficiary_name: factory.mold_beneficiary_name || "",
                    mold_beneficiary_account: factory.mold_beneficiary_account || "",
                    mold_beneficiary_address: factory.mold_beneficiary_address || "",
                    mold_swift_code: factory.mold_swift_code || "",
                    mold_beneficiary_bank: factory.mold_beneficiary_bank || "",
                    mold_beneficiary_bank_address: factory.mold_beneficiary_bank_address || "",
                    mold_bank_code: factory.mold_bank_code || "",
                    mold_branch_code: factory.mold_branch_code || "",
                })
            } else {
                form.reset({
                    name: "",
                    signatory_company: "",
                    authorized_signatory: "",
                    authorized_signatory_2: "",
                    shipper_name: "",
                    shipper_address: "",
                    shipper_contact: "",
                    shipper_email: "",
                    factory_name: "",
                    factory_email: "",
                    factory_address: "",
                    beneficiary_name: "",
                    beneficiary_address: "",
                    beneficiary_account_number: "",
                    swift_code: "",
                    beneficiary_bank: "",
                    beneficiary_bank_address: "",
                    mold_signatory_company: "",
                    mold_authorized_signatory: "",
                    mold_authorized_signatory_2: "",
                    mold_seller_name: "",
                    mold_seller_address: "",
                    mold_seller_phone: "",
                    mold_beneficiary_name: "",
                    mold_beneficiary_account: "",
                    mold_beneficiary_address: "",
                    mold_swift_code: "",
                    mold_beneficiary_bank: "",
                    mold_beneficiary_bank_address: "",
                    mold_bank_code: "",
                    mold_branch_code: "",
                })
            }
        }
    }, [open, factory, form])

    const mutation = useMutation({
        mutationFn: async (data: SupplierFactoryCreate) => {
            if (isEdit) {
                return updateFactory(factory.id, data as SupplierFactoryUpdate)
            }
            return createFactory(data)
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['factories'] })
            toast.success(isEdit ? "Fábrica atualizada com sucesso!" : "Fábrica cadastrada com sucesso!")
            onOpenChange(false)
        },
        onError: () => {
            toast.error("Ocorreu um erro ao salvar a fábrica.")
        }
    })

    const onSubmit = (data: SupplierFactoryCreate) => {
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
                    <DialogTitle>{isEdit ? 'Editar Fábrica' : 'Nova Fábrica'}</DialogTitle>
                </DialogHeader>
                
                <ScrollArea className="flex-1 p-6">
                    <Form {...form}>
                        <form id="factory-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-2 pb-6">
                            
                            <SectionTitle title="Bloco Geral" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem>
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

                            <SectionTitle title="Bloco de Despachante" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="shipper_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Shipper Name</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipper_contact" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contact</FormLabel>
                                        <FormControl><Input placeholder="Ex: +86-138..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipper_email" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Mail</FormLabel>
                                        <FormControl><Input placeholder="manager@..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipper_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>ADD (Endereço)</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="Bloco de Fábrica (Manufacturer)" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="factory_name" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Name</FormLabel>
                                        <FormControl><Input placeholder="Ex: NINGBO RUNCHEN..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="factory_email" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Email</FormLabel>
                                        <FormControl><Input placeholder="manager@..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="factory_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Address</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="Bloco Bancário" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="beneficiary_name" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Name</FormLabel>
                                        <FormControl><Input placeholder="Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_account_number" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Account Number</FormLabel>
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
                                <FormField control={form.control} name="beneficiary_bank" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Bank</FormLabel>
                                        <FormControl><Input placeholder="BANK OF NINGBO" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Bank Address</FormLabel>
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

                            <SectionTitle title="MOLD - Bloco Geral" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="mold_signatory_company" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Signatory Company</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_authorized_signatory" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name of Authorized Signatory</FormLabel>
                                        <FormControl><Input placeholder="Ex: Jiliang Fan" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_authorized_signatory_2" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Name of Authorized Signatory 2</FormLabel>
                                        <FormControl><Input placeholder="Ex: Tao" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="MOLD - Bloco do Vendedor" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="mold_seller_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Seller</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_seller_phone" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Tel/Mobile</FormLabel>
                                        <FormControl><Input placeholder="Ex: +86-138..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_seller_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Address</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="MOLD - Bloco Bancário" />
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={form.control} name="mold_beneficiary_name" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Name</FormLabel>
                                        <FormControl><Input placeholder="Ningbo Chendian..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_beneficiary_account" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Beneficiary Account No.</FormLabel>
                                        <FormControl><Input placeholder="86041..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_swift_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Swift Code</FormLabel>
                                        <FormControl><Input placeholder="BKNBCN2N" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_bank_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Bank Code</FormLabel>
                                        <FormControl><Input placeholder="Ex: 12345" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_branch_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Branch Code</FormLabel>
                                        <FormControl><Input placeholder="Ex: 001" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_beneficiary_bank" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Beneficiary Bank</FormLabel>
                                        <FormControl><Input placeholder="BANK OF NINGBO" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_beneficiary_bank_address" render={({ field }) => (
                                    <FormItem className="col-span-2">
                                        <FormLabel>Bank's Address</FormLabel>
                                        <FormControl><Input placeholder="NO. 345 NINGDONG ROAD..." {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="mold_beneficiary_address" render={({ field }) => (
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
                    <Button type="submit" form="factory-form" disabled={mutation.isPending}>
                        {mutation.isPending ? 'Salvando...' : 'Salvar Fábrica'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
