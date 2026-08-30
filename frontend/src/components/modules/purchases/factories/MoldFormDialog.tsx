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
import { Wrench, Building2, Ship, Landmark, type LucideIcon } from "lucide-react"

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

    const SectionTitle = ({ title, icon: Icon }: { title: string; icon?: LucideIcon }) => (
        <div className="flex items-center gap-3 mt-6 mb-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                {Icon && <Icon className="w-3.5 h-3.5 text-amber-600" />}
                {title}
            </span>
            <Separator className="flex-1 bg-border" />
        </div>
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl h-[85vh] p-0 overflow-hidden flex flex-col bg-card text-foreground border-border">
                <DialogHeader className="p-6 pb-4 border-b border-border bg-muted/20">
                    <DialogTitle className="text-base font-bold tracking-tight text-foreground font-display flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-amber-600" />
                        <span>{isEdit ? `Editar Molde · ${mold?.name}` : 'Cadastrar Nova Fábrica de Molde'}</span>
                    </DialogTitle>
                </DialogHeader>
                
                <ScrollArea className="flex-1 p-6">
                    <Form {...form}>
                        <form id="mold-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pb-6">
                            
                            <SectionTitle title="1. Identificação Geral & Signatários" icon={Building2} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome Principal (Alias)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ramlly Kitchen (Molds)" className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="signatory_company" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatory Company</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatário Autorizado 1</FormLabel>
                                        <FormControl><Input placeholder="Ex: Jiliang Fan" className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory_2" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatário Autorizado 2</FormLabel>
                                        <FormControl><Input placeholder="Ex: Tao" className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="2. Vendedor & Porto de Origem" icon={Ship} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                                <FormField control={form.control} name="seller_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Seller (Vendedor)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="port_of_loading" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Port of Loading (Porto)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo" className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="seller_phone" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Telefone / Celular</FormLabel>
                                        <FormControl><Input placeholder="Ex: +86-138..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="seller_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço do Vendedor</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <SectionTitle title="3. Dados Bancários Internacionais" icon={Landmark} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border">
                                <FormField control={form.control} name="beneficiary_name" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome do Beneficiário (Beneficiary Name)</FormLabel>
                                        <FormControl><Input placeholder="Ningbo Chendian..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_account" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Número da Conta (Account No.)</FormLabel>
                                        <FormControl><Input placeholder="86041..." className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="swift_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">SWIFT / BIC Code</FormLabel>
                                        <FormControl><Input placeholder="BKNBCN2N" className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-medium uppercase" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="bank_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Bank Code</FormLabel>
                                        <FormControl><Input placeholder="Ex: 12345" className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="branch_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Branch Code</FormLabel>
                                        <FormControl><Input placeholder="Ex: 001" className="h-8 text-xs bg-background border-border shadow-2xs font-mono font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome do Banco (Beneficiary Bank)</FormLabel>
                                        <FormControl><Input placeholder="BANK OF NINGBO" className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço da Agência Bancária</FormLabel>
                                        <FormControl><Input placeholder="NO. 345 NINGDONG ROAD..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço do Beneficiário</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." className="h-8 text-xs bg-background border-border shadow-2xs font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                        </form>
                    </Form>
                </ScrollArea>
                
                <div className="p-4 border-t border-border flex justify-end gap-2 bg-muted/20">
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 text-xs bg-card border-border hover:bg-muted text-foreground cursor-pointer">
                        Cancelar
                    </Button>
                    <Button 
                        type="submit" 
                        size="sm"
                        form="mold-form" 
                        disabled={mutation.isPending}
                        className="h-8 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 shadow-2xs cursor-pointer"
                    >
                        {mutation.isPending ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Cadastrar Molde'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
