import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { MoldFactory, MoldFactoryCreate, MoldFactoryUpdate, createMoldFactory, updateMoldFactory } from "@/api/factory"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Wrench, Building2, Ship, Landmark, Image as ImageIcon, FileCheck, Sparkles, Check, AlertCircle } from "lucide-react"

interface MoldFormDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    mold?: MoldFactory | null
}

export function MoldFormDialog({ open, onOpenChange, mold }: MoldFormDialogProps) {
    const queryClient = useQueryClient()
    const isEdit = !!mold
    const [logoLoadError, setLogoLoadError] = useState(false)

    const form = useForm<MoldFactoryCreate>({
        defaultValues: {
            name: "",
            logo_url: "",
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

    const watchedLogoUrl = form.watch("logo_url")

    useEffect(() => {
        setLogoLoadError(false)
    }, [watchedLogoUrl])

    useEffect(() => {
        if (open) {
            setLogoLoadError(false)
            if (mold) {
                form.reset({
                    name: mold.name || "",
                    logo_url: mold.logo_url || "",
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
                    logo_url: "",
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

    const SectionTitle = ({ title, icon: Icon }: { title: string; icon?: React.ComponentType<{ className?: string }> }) => (
        <div className="flex items-center gap-3 mt-6 mb-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                {Icon && <Icon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-500" />}
                {title}
            </span>
            <Separator className="flex-1 bg-border" />
        </div>
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl h-[88vh] p-0 overflow-hidden flex flex-col bg-card text-foreground border-border duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] data-[state=open]:slide-in-from-bottom-2 data-[state=closed]:slide-out-to-bottom-1 motion-reduce:duration-0">
                <DialogHeader className="p-4 pb-4 sm:p-6 sm:pb-4 border-b border-border bg-muted/20">
                    <DialogTitle className="text-base font-semibold tracking-tight text-foreground font-display flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-amber-600" />
                        <span>{isEdit ? `Editar Molde · ${mold?.name}` : 'Cadastrar Nova Fábrica de Molde'}</span>
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground mt-1">
                        Cadastre e gerencie os 5 elementos essenciais (Seller, Selo, Bank Details, Signatory Company e Signatários) para alternar ferramentarias de molde dinamicamente na Proforma Invoice.
                    </DialogDescription>
                </DialogHeader>
                
                <ScrollArea className="flex-1 p-4 sm:p-6">
                    <Form {...form}>
                        <form id="mold-form" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pb-6">
                            
                            {/* ── 1. Selo & Identificação no Catálogo ── */}
                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "40ms" }}>
                            <SectionTitle title="1. Selo & Identificação Geral" icon={ImageIcon} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-4 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">
                                            Nome de Identificação (Alias no Catálogo) *
                                        </FormLabel>
                                        <FormControl>
                                            <Input 
                                                placeholder="Ex: Runchen / Aoja ou Aoja Tooling Molds" 
                                                className="h-8 text-xs bg-background border-border font-medium" 
                                                required
                                                {...field} 
                                            />
                                        </FormControl>
                                        <FormDescription className="text-[10px] text-muted-foreground">
                                            Nome amigável exibido nos seletores de documentos e listas internas.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )} />

                                {/* Campo de Selo / Logo */}
                                <div className="sm:col-span-2 space-y-2 pt-1 border-t border-border/60">
                                    <FormField control={form.control} name="logo_url" render={({ field }) => (
                                        <FormItem>
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <FormLabel className="text-[11px] font-medium text-foreground flex items-center gap-1.5">
                                                    <Sparkles className="w-3 h-3 text-amber-600" />
                                                    Selo da Empresa (Caminho ou URL do Logotipo)
                                                </FormLabel>
                                                <div className="flex items-center gap-1.5">
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => form.setValue("logo_url", "/logos/aoja_logo.png", { shouldDirty: true })}
                                                        className="h-6 max-sm:h-9 px-2 text-[10px] text-muted-foreground hover:text-foreground cursor-pointer gap-1"
                                                    >
                                                        <Check className="w-2.5 h-2.5 text-amber-600" />
                                                        Selo AOJA Padrão
                                                    </Button>
                                                    {field.value && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => form.setValue("logo_url", "", { shouldDirty: true })}
                                                            className="h-6 max-sm:h-9 px-1.5 text-[10px] text-muted-foreground hover:text-rose-600 cursor-pointer"
                                                        >
                                                            Limpar
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                            <FormControl>
                                                <Input 
                                                    placeholder="Ex: /logos/aoja_logo.png ou https://..." 
                                                    className="h-8 text-xs bg-background border-border font-mono" 
                                                    {...field} 
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )} />

                                    {/* Preview do Selo */}
                                    <div className="flex items-center gap-3 p-2.5 rounded-md bg-background border border-border/80 transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                        <div className="w-24 h-12 rounded border border-border/80 bg-white flex items-center justify-center p-1 overflow-hidden shrink-0 shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transform-none">
                                            {watchedLogoUrl && !logoLoadError ? (
                                                <img 
                                                    src={watchedLogoUrl} 
                                                    alt="Preview do Selo" 
                                                    className="max-h-full max-w-full object-contain motion-safe:animate-enter-smooth motion-reduce:animate-none"
                                                    onError={() => setLogoLoadError(true)}
                                                />
                                            ) : (
                                                <div className="text-[10px] text-zinc-400 font-medium text-center leading-tight">
                                                    Sem Selo
                                                </div>
                                            )}
                                        </div>
                                        <div className="text-[11px] leading-tight">
                                            <p className="font-medium text-foreground">
                                                {watchedLogoUrl 
                                                    ? (logoLoadError ? "Falha ao carregar visualização do selo" : "Prévia do Selo da Fatura")
                                                    : "Nenhum selo configurado"}
                                            </p>
                                            <p className="text-[10px] text-muted-foreground mt-0.5">
                                                {watchedLogoUrl 
                                                    ? (logoLoadError ? "Verifique se o caminho ou URL existe e está acessível." : "Este logotipo será renderizado no topo central da Proforma Mold.")
                                                    : "A fatura será gerada sem logotipo no quadro central."}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ── 2. Seller (Vendedor & Origem) ── */}
                            </section>

                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "90ms" }}>
                            <SectionTitle title="2. Seller (Vendedor)" icon={Building2} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-4 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="seller_name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Seller (Razão Social do Vendedor)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: NINGBO AOJA ELECTRIC APPLIANCE CO.,LTD" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="port_of_loading" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Port of Loading (Porto de Embarque)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: Ningbo" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="seller_phone" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Tel / Mobile (Telefone / Celular)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: +86-13819624981" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="seller_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Addres (Endereço Completo do Vendedor)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: 9-12-4, Building 17, No. 128, Huizhan Road, Yinzhou District, Ningbo City..." className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            {/* ── 3. Bank Details (Dados Bancários Internacionais) ── */}
                            </section>

                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "140ms" }}>
                            <SectionTitle title="3. Bank Details (Dados Bancários)" icon={Landmark} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-4 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="beneficiary_name" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Beneficiar Name (Nome do Beneficiário)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: NINGBO AOJA ELECTRIC APPLIANCE CO.,LTD" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_account" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Beneficiary Account No. (Conta)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: 79969931113510" className="h-8 text-xs bg-background border-border font-mono font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="swift_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Swift Code (Código SWIFT / BIC)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: DHBKHKHH" className="h-8 text-xs bg-background border-border font-mono font-medium uppercase" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="bank_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Bank Code</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: 016" className="h-8 text-xs bg-background border-border font-mono font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="branch_code" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Branch Code</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: 478" className="h-8 text-xs bg-background border-border font-mono font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Beneficiary Bank (Nome da Instituição)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: DBS Bank (Hong Kong) Limited" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_bank_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Beneficiary Bank&apos;s Address (Endereço da Agência Bancária)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: 11th Floor, The Center, 99 Queen's Road Central, Central, Hong Kong" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="beneficiary_address" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Beneficiary Address (Endereço do Beneficiário)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: 9-12-4, Building 17, No. 128, Huizhan Road..." className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            {/* ── 4. Signatory Company & Signatários Autorizados ── */}
                            </section>

                            <section className="motion-safe:animate-enter-smooth motion-reduce:animate-none" style={{ animationDelay: "190ms" }}>
                            <SectionTitle title="4. Signatory Company & Signatários" icon={FileCheck} />
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 bg-muted/10 p-4 rounded-lg border border-border transition-[border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none">
                                <FormField control={form.control} name="signatory_company" render={({ field }) => (
                                    <FormItem className="sm:col-span-2">
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatory Company (Empresa Emissora da Assinatura)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: NINGBO AOJA ELECTRIC APPLIANCE CO.,LTD" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Name of Authorized Signatory (Signatário 1)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: Tao Liu ou Tao" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                                <FormField control={form.control} name="authorized_signatory_2" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[11px] font-medium text-foreground">Signatário Autorizado 2 (Opcional)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: Liu" className="h-8 text-xs bg-background border-border font-medium" {...field} />
                                        </FormControl>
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
                        form="mold-form" 
                        disabled={mutation.isPending}
                        className="h-8 max-sm:h-10 px-4 text-xs font-semibold bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 cursor-pointer transition-[transform,background-color,color,border-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
                    >
                        {mutation.isPending ? 'Salvando...' : isEdit ? 'Salvar Alterações' : 'Cadastrar Molde'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
