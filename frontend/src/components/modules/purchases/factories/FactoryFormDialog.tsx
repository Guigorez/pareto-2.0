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
import { Factory, Building2, Ship, Landmark, type LucideIcon } from "lucide-react"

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
            port_of_loading: "",
            factory_name: "",
            factory_email: "",
            factory_address: "",
            beneficiary_name: "",
            beneficiary_address: "",
            beneficiary_account_number: "",
            swift_code: "",
            beneficiary_bank: "",
            beneficiary_bank_address: "",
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
                    port_of_loading: factory.port_of_loading || "",
                    factory_name: factory.factory_name || "",
                    factory_email: factory.factory_email || "",
                    factory_address: factory.factory_address || "",
                    beneficiary_name: factory.beneficiary_name || "",
                    beneficiary_address: factory.beneficiary_address || "",
                    beneficiary_account_number: factory.beneficiary_account_number || "",
                    swift_code: factory.swift_code || "",
                    beneficiary_bank: factory.beneficiary_bank || "",
                    beneficiary_bank_address: factory.beneficiary_bank_address || "",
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
                    port_of_loading: "",
                    factory_name: "",
                    factory_email: "",
                    factory_address: "",
                    beneficiary_name: "",
                    beneficiary_address: "",
                    beneficiary_account_number: "",
                    swift_code: "",
                    beneficiary_bank: "",
                    beneficiary_bank_address: "",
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

    const SectionTitle = ({ title, icon: Icon }: { title: string; icon?: LucideIcon }) => (
        <div className="flex items-center gap-3 mt-6 mb-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                {Icon && <Icon className="w-3.5 h-3.5 text-primary" />}
                {title}
            </span>
            <Separator className="flex-1 bg-border" />
        </div>
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl h-[85vh] p-0 overflow-hidden flex flex-col bg-card text-foreground border-border duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                <DialogHeader className="p-4 pb-4 sm:p-6 sm:pb-4 border-b border-border bg-muted/20">
                    <DialogTitle className="text-base font-semibold tracking-tight text-foreground font-display flex items-center gap-2">
                        <Factory className="w-4 h-4 text-primary" />
                        <span>{isEdit ? `Editar Fábrica · ${factory?.name}` : 'Cadastrar Nova Fábrica de Produto'}</span>
                    </DialogTitle>
                </DialogHeader>
                
                <ScrollArea className="flex-1 p-4 sm:p-6">
                    <Form {...form}>
                        <form id="factory-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pb-6">
                            
                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "40ms" }}>
                            <SectionTitle title="1. Identificação Geral & Signatários" icon={Building2} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome Principal (Alias Interno)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ramlly Kitchen" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="signatory_company" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatory Company (Razão Social)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian Imp & Exp..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatário Autorizado 1</FormLabel>
                                        <FormControl><Input placeholder="Ex: Jiliang Fan" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory_2" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatário Autorizado 2</FormLabel>
                                        <FormControl><Input placeholder="Ex: Tao" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            </section>

                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "90ms" }}>
                            <SectionTitle title="2. Despachante & Porto de Origem" icon={Ship} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="shipper_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Shipper Name</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo Chendian..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="port_of_loading" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Port of Loading (Porto de Embarque)</FormLabel>
                                        <FormControl><Input placeholder="Ex: Ningbo" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipper_contact" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Telefone / Contato</FormLabel>
                                        <FormControl><Input placeholder="Ex: +86-138..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipper_email" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">E-mail do Shipper</FormLabel>
                                        <FormControl><Input placeholder="manager@shipper.com" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="shipper_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço do Shipper</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            </section>

                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "140ms" }}>
                            <SectionTitle title="3. Fabricante Físico (Manufacturer)" icon={Factory} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="factory_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome da Fábrica / Manufacturer</FormLabel>
                                        <FormControl><Input placeholder="Ex: NINGBO RUNCHEN..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="factory_email" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">E-mail da Fábrica</FormLabel>
                                        <FormControl><Input placeholder="factory@runchen.com" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="factory_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço da Fábrica</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            </section>

                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "190ms" }}>
                            <SectionTitle title="4. Dados Bancários Internacionais" icon={Landmark} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-3.5 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="beneficiary_name" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome do Beneficiário (Beneficiary Name)</FormLabel>
                                        <FormControl><Input placeholder="Ningbo Chendian..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_account_number" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Número da Conta (Account Number)</FormLabel>
                                        <FormControl><Input placeholder="86041..." className="h-8 text-xs bg-background border-border font-mono font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="swift_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">SWIFT / BIC Code</FormLabel>
                                        <FormControl><Input placeholder="BKNBCN2N" className="h-8 text-xs bg-background border-border font-mono font-medium uppercase" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Nome do Banco (Beneficiary Bank)</FormLabel>
                                        <FormControl><Input placeholder="BANK OF NINGBO" className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço da Agência Bancária</FormLabel>
                                        <FormControl><Input placeholder="NO. 345 NINGDONG ROAD..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Endereço do Beneficiário</FormLabel>
                                        <FormControl><Input placeholder="No. 169 Weiyi Road..." className="h-8 text-xs bg-background border-border font-medium" {...field} /></FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>
                            </section>
                        </form>
                    </Form>
                </ScrollArea>
                
                <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-border flex justify-end gap-2 bg-muted/20">
                    <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-8 max-sm:h-10 text-xs bg-card border-border hover:bg-muted text-foreground cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none">
                        Cancelar
                    </Button>
                    <Button 
                        type="submit" 
                        size="sm"
                        form="factory-form" 
                        disabled={mutation.isPending}
                        className="h-8 max-sm:h-10 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                    >
                        {mutation.isPending ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Cadastrar Fábrica'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
