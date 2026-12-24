"use client"

import * as React from "react"
import Link from "next/link"
import { motion, useReducedMotion } from "framer-motion"
import { toast } from "sonner"
import type { DateRange } from "react-day-picker"
import { ArrowUp, ArrowUpRight, ChevronDown, Command as CommandIcon, Package, Paperclip, Search, Sparkles } from "lucide-react"
import { PageHeader } from "@/components/layout/page/PageHeader"
import { PageShell } from "@/components/layout/page/PageShell"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { BrandLogo } from "@/components/ui/brand-logo"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { BareButton, Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { CollapsibleRow } from "@/components/ui/collapsible-row"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { EmptyState } from "@/components/ui/empty-state"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { ImageUploadInput } from "@/components/ui/image-upload-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MarginBadge } from "@/components/ui/margin-badge"
import { NativeSelect } from "@/components/ui/native-select"
import { GrowthBadge } from "@/components/ui/growth-badge"
import { NumberTicker } from "@/components/ui/number-ticker"
import { DataTablePagination, Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination"
import { ParetoDelete } from "@/components/ui/pareto-delete"
import { Pill } from "@/components/ui/pill"
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { ProductThumbnail } from "@/components/ui/product-thumbnail"
import { ProgressBar } from "@/components/ui/progress-bar"
import { Progress } from "@/components/ui/progress"
import { PromptComposer, PromptComposerInput, PromptComposerToolbar } from "@/components/ui/prompt-composer"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { RichTextEditor } from "@/components/ui/rich-text-editor"
import { ScrollArea } from "@/components/ui/scroll-area"
import { SearchInput } from "@/components/ui/search-input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Slider } from "@/components/ui/slider"
import { SmartDatePicker, SmartMonthPicker, SmartSingleDatePicker } from "@/components/ui/smart-calendar"
import { SortArrow } from "@/components/ui/sort-arrow"
import { Spinner } from "@/components/ui/spinner"
import { StatusDot } from "@/components/ui/status-dot"
import { StatusBadge } from "@/components/ui/status-badge"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSkeleton, TableEmpty, TableCaption } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger, UnderlineTabs } from "@/components/ui/tabs"
import { TagBadge, TagBadgeButton } from "@/components/ui/tag-badge"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useForm } from "react-hook-form"
import { AURORA_EASE, AURORA_SPRING } from "@/components/aurora/AuroraMotion"

const sections = [
  ["fundacao", "Fundação e identidade"], ["acoes", "Ações e seleção"], ["dados", "Dados e navegação"], ["campos", "Campos e edição"], ["sobreposicoes", "Sobreposições"], ["feedback", "Feedback e estados"],
] as const

function Showcase({ title, description, children, id }: { title: string; description?: string; children: React.ReactNode; id?: string }) {
  const reduced = useReducedMotion()
  return <motion.section
    id={id}
    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 0.12 }}
    transition={reduced ? { duration: 0 } : { duration: 0.52, ease: AURORA_EASE }}
    className="scroll-mt-6 border-b border-border py-8 first:pt-0 last:border-b-0"
  >
    <div className="mb-4"><h2 className="text-sm font-semibold tracking-tight">{title}</h2>{description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}</div>
    <div className="flex min-w-0 flex-wrap items-center gap-3">{children}</div>
  </motion.section>
}

function ShowcasePanel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const reduced = useReducedMotion()
  return <motion.div
    whileHover={reduced ? undefined : { y: -1 }}
    transition={reduced ? { duration: 0 } : AURORA_SPRING}
    className={`min-w-0 rounded-lg border border-border bg-card p-4 transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-foreground/15 ${className}`}
  >{children}</motion.div>
}

export default function ComponentSandboxPage() {
  const reduced = useReducedMotion()
  const [segmented, setSegmented] = React.useState("semana")
  const [underlineTab, setUnderlineTab] = React.useState("resumo")
  const [checked, setChecked] = React.useState(true)
  const [switchOn, setSwitchOn] = React.useState(true)
  const [range, setRange] = React.useState([42])
  const [date, setDate] = React.useState<Date | undefined>(new Date())
  const [singleDate, setSingleDate] = React.useState<Date | undefined>(new Date())
  const [month, setMonth] = React.useState<Date | undefined>(new Date())
  const [dateRange, setDateRange] = React.useState<DateRange | undefined>()
  const [page, setPage] = React.useState(2)
  const [expanded, setExpanded] = React.useState(false)
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [uploadValue, setUploadValue] = React.useState("")
  const [query, setQuery] = React.useState("")
  const [prompt, setPrompt] = React.useState("")
  const [commandOpen, setCommandOpen] = React.useState(false)
  const [editorValue, setEditorValue] = React.useState("<p>Edite este conteúdo de exemplo.</p>")
  const form = useForm({ defaultValues: { email: "dana@pareto.com" } })

  return <PageShell className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
    <PageHeader title="Laboratório de componentes" subtitle="Catálogo interativo dos componentes globais da aplicação. Os exemplos usam dados locais e servem para comparar estados e variantes." actions={<Badge variant="secondary">UI global</Badge>} />
    <div className="grid gap-8 xl:grid-cols-[190px_minmax(0,1fr)]">
      <aside className="hidden xl:block"><nav aria-label="Seções do catálogo" className="sticky top-6 space-y-1 border-l border-border pl-3">
        {sections.map(([id, label]) => <a key={id} href={`#${id}`} className="block rounded px-2 py-1.5 text-xs text-muted-foreground transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 hover:bg-muted hover:text-foreground motion-reduce:transform-none">{label}</a>)}
      </nav></aside>
      <div className="min-w-0">
        <motion.div
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.32, ease: AURORA_EASE, delay: 0.08 }}
          className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 px-4 py-3"
        >
          <p className="text-xs text-muted-foreground">Experimente os controles; ações, seleção e conteúdo ficam restritos a esta página.</p>
          <Button variant="outline" size="sm" onClick={() => toast.success("Notificação de exemplo", { description: "O toast global está conectado." })}>Testar toast</Button>
        </motion.div>

        <Showcase id="fundacao" title="Fundação e identidade" description="Estrutura visual, identidade de marca, tipografia contextual e status.">
          <ShowcasePanel className="w-full sm:w-[320px]"><Card className="border-0 shadow-none"><CardHeader className="p-0"><CardTitle>Card global</CardTitle><CardDescription>Header, descrição, ação, conteúdo e footer.</CardDescription><CardAction><Button size="icon-sm" variant="ghost" aria-label="Abrir">↗</Button></CardAction></CardHeader><CardContent className="px-0 py-4"><p className="text-sm">Conteúdo com <strong>ênfase</strong> e texto secundário.</p></CardContent><CardFooter className="border-t border-border px-0 pt-3 text-xs text-muted-foreground">Atualizado agora</CardFooter></Card></ShowcasePanel>
          <ShowcasePanel><div className="flex items-center gap-3"><Avatar><AvatarImage src="/avatars/dana.png" alt="Dana Walker" /><AvatarFallback>DW</AvatarFallback><AvatarBadge /></Avatar><div><p className="text-sm font-medium">Dana Walker</p><p className="text-xs text-muted-foreground">Avatar, imagem, fallback e badge</p></div></div><AvatarGroup className="mt-4"><Avatar><AvatarFallback>DW</AvatarFallback></Avatar><Avatar><AvatarFallback>ST</AvatarFallback></Avatar><Avatar><AvatarFallback>RB</AvatarFallback></Avatar><AvatarGroupCount>+4</AvatarGroupCount></AvatarGroup></ShowcasePanel>
          <ShowcasePanel><div className="flex items-center gap-4"><BrandLogo brand="amazon" size={28} /><BrandLogo brand="mercado-livre" size={28} /><BrandLogo brand="shopee" size={28} /><ProductThumbnail size="md" alt="Produto de exemplo" /><div><p className="text-sm font-medium">Produto de exemplo</p><p className="text-xs text-muted-foreground">BrandLogo e ProductThumbnail</p></div></div></ShowcasePanel>
          <ShowcasePanel><div className="flex flex-wrap gap-2"><Badge>Default</Badge><Badge variant="secondary">Secondary</Badge><Badge variant="outline">Outline</Badge><Badge variant="destructive">Destructive</Badge><TagBadge color="#4f46e5">Manter</TagBadge><TagBadge color="#f97316">Shopee</TagBadge><TagBadge color="#3b82f6">Magalu</TagBadge><TagBadge color="#fb923c">Mercado Livre</TagBadge><TagBadge color="#71717a">Amazon</TagBadge><TagBadgeButton color="#059669" onClick={() => toast.message("Tag acionada")}>Tag clicável</TagBadgeButton><Pill label="Filtro ativo" /></div><div className="mt-3 flex flex-wrap items-center gap-2"><Badge variant="secondary" size="xs">5 execuções</Badge><Badge size="xs">Novo</Badge><Badge variant="indigo" size="xs">Beta</Badge><StatusBadge status="completed" size="xs">Concluído</StatusBadge><StatusBadge status="scheduled" size="xs">Agendado</StatusBadge><StatusBadge status="failed" size="xs">Falhou</StatusBadge></div><div className="mt-3 flex flex-wrap items-center gap-2"><Badge variant="amber" size="xs">Dashboard</Badge><Badge variant="indigo" size="xs">Métricas</Badge><StatusBadge status="healthy" size="xs">Saudável</StatusBadge><StatusBadge status="failing" size="xs">Falhando</StatusBadge><StatusBadge status="paused" size="xs">Pausado</StatusBadge></div><div className="mt-3 flex flex-wrap items-center gap-3 text-xs"><GrowthBadge deltaPct={12.4} /><GrowthBadge deltaPct={-3.2} /><MarginBadge value={18.6} /><StatusDot label="Online" /><StatusDot variant="warning" label="Atenção" /><StatusDot variant="critical" label="Crítico" /></div></ShowcasePanel>
          <ShowcasePanel className="w-full"><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="#fundacao">Início</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink href="#dados">Componentes</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Laboratório</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb></ShowcasePanel>
        </Showcase>

        <Showcase id="acoes" title="Ações e seleção" description="Botões, agrupamentos e estados de seleção reutilizados nas telas.">
          <ShowcasePanel className="space-y-3"><div className="flex flex-wrap gap-2"><Button>Primário</Button><Button variant="secondary">Secundário</Button><Button variant="outline">Contorno</Button><Button variant="ghost">Discreto</Button><Button variant="destructive">Destrutivo</Button><Button disabled>Desabilitado</Button></div><div className="flex gap-2"><Button size="xs">XS</Button><Button size="sm">Pequeno</Button><Button size="default">Padrão</Button><Button size="icon" aria-label="Mais">+</Button></div><div className="flex gap-3 text-xs"><BareButton type="button" className="text-primary hover:underline">Ação sem moldura</BareButton><span className="text-muted-foreground">BareButton preserva tratamentos específicos sob a base global.</span></div></ShowcasePanel>
          <ShowcasePanel className="flex flex-wrap items-center gap-x-5 gap-y-3"><Label className="flex items-center gap-2 text-xs"><Checkbox size="sm" checked={checked} onCheckedChange={(value) => setChecked(value === true)} />Resumo semanal</Label><RadioGroup defaultValue="monthly" className="flex items-center"><Label className="flex items-center gap-2 text-xs"><RadioGroupItem size="sm" value="monthly" />Faturamento mensal</Label></RadioGroup><Label className="flex items-center gap-2 text-xs"><Switch size="sm" checked={switchOn} onCheckedChange={setSwitchOn} />Atualização automática</Label></ShowcasePanel>
          <ShowcasePanel><p className="mb-2 text-xs text-muted-foreground">SegmentedControl</p><SegmentedControl size="sm" fullWidth className="w-56" value={segmented} onChange={setSegmented} items={[{id:"dia",label:"Dia"},{id:"semana",label:"Semana"},{id:"mês",label:"Mês"}]} /></ShowcasePanel>
          <ShowcasePanel><p className="mb-2 text-xs text-muted-foreground">ToggleGroup</p><ToggleGroup type="single" defaultValue="left" aria-label="Alinhamento"><ToggleGroupItem value="left" aria-label="À esquerda">Esq.</ToggleGroupItem><ToggleGroupItem value="center" aria-label="Centralizado">Centro</ToggleGroupItem><ToggleGroupItem value="right" aria-label="À direita">Dir.</ToggleGroupItem></ToggleGroup></ShowcasePanel>
          <ShowcasePanel><Tabs defaultValue="visao"><TabsList><TabsTrigger value="visao">Visão</TabsTrigger><TabsTrigger value="detalhes">Detalhes</TabsTrigger></TabsList><TabsContent value="visao" className="pt-3 text-xs text-muted-foreground">Tabs com painel de conteúdo.</TabsContent><TabsContent value="detalhes" className="pt-3 text-xs text-muted-foreground">Estado selecionado localmente.</TabsContent></Tabs></ShowcasePanel>
          <ShowcasePanel className="w-full"><UnderlineTabs tabs={[{id:"resumo",label:"Resumo",count:3},{id:"atividade",label:"Atividade",count:8}]} activeTab={underlineTab} onTabChange={setUnderlineTab}/></ShowcasePanel>
          <ShowcasePanel className="space-y-3"><div className="flex items-center gap-2"><Checkbox checked={checked} onCheckedChange={(value) => setChecked(value === true)} id="sample-check" /><Label htmlFor="sample-check">Checkbox selecionável</Label></div><RadioGroup defaultValue="compacto"><Label className="flex items-center gap-2"><RadioGroupItem value="compacto" /> Compacto</Label><Label className="flex items-center gap-2"><RadioGroupItem value="confortavel" /> Confortável</Label></RadioGroup><div className="flex items-center gap-2"><Switch checked={switchOn} onCheckedChange={setSwitchOn} id="sample-switch" /><Label htmlFor="sample-switch">Notificações {switchOn ? "ativas" : "pausadas"}</Label></div><Slider value={range} onValueChange={setRange} max={100} step={1} className="w-56"/><span className="text-xs text-muted-foreground">Valor: {range[0]}</span></ShowcasePanel>
        </Showcase>

        <Showcase id="dados" title="Dados e navegação" description="Tabelas, paginação, estados expansíveis e scroll.">
          <ShowcasePanel className="w-full overflow-hidden p-0"><Table><TableCaption>Exemplo local para validar alinhamento e densidade de tabela.</TableCaption><TableHeader><TableRow><TableHead>Produto / SKU <SortArrow /></TableHead><TableHead>Unidades</TableHead><TableHead className="text-right">Margem</TableHead></TableRow></TableHeader><TableBody><TableRow onClick={() => setExpanded(!expanded)} className="cursor-pointer"><TableCell><span className="inline-flex items-center gap-2"><ChevronDown className={`size-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} /><ProductThumbnail size="xs" />Air Fryer 4,5L <span className="text-xs text-muted-foreground">5017</span></span></TableCell><TableCell>23 un.</TableCell><TableCell className="text-right"><MarginBadge value={18.6}/></TableCell></TableRow><CollapsibleRow isExpanded={expanded} colSpan={3}><div className="bg-muted/40 px-10 py-3 text-xs text-muted-foreground">Detalhes expandíveis da linha (estado local).</div></CollapsibleRow><TableRow><TableCell>Air Fryer 8L <span className="text-xs text-muted-foreground">5014</span></TableCell><TableCell>18 un.</TableCell><TableCell className="text-right"><MarginBadge value={24.1}/></TableCell></TableRow></TableBody></Table><div className="border-t border-border p-3"><Table><TableBody><TableSkeleton rows={1} columns={3} /></TableBody></Table><Table><TableBody><TableEmpty colSpan={3} title="Nenhum resultado" description="Estado vazio de tabela." /></TableBody></Table></div></ShowcasePanel>
          <ShowcasePanel className="w-full"><div className="flex flex-wrap items-center justify-between gap-4"><Pagination><PaginationContent><PaginationItem><PaginationPrevious onClick={() => setPage(Math.max(1,page-1))} /></PaginationItem><PaginationItem><PaginationLink isActive onClick={() => setPage(1)}>1</PaginationLink></PaginationItem><PaginationItem><PaginationLink onClick={() => setPage(2)}>2</PaginationLink></PaginationItem><PaginationItem><PaginationEllipsis /></PaginationItem><PaginationItem><PaginationNext onClick={() => setPage(page+1)} /></PaginationItem></PaginationContent></Pagination><span className="text-xs text-muted-foreground">Página {page}</span></div><Separator className="my-4"/><DataTablePagination currentPage={page} totalPages={8} totalItems={74} pageSize={10} onPageChange={setPage} /></ShowcasePanel>
          <ShowcasePanel className="w-full"><p className="mb-3 text-xs font-medium">ScrollArea</p><ScrollArea className="h-24 rounded-md border border-border p-3"><div className="space-y-2 text-xs">{Array.from({length:8},(_,i)=><p key={i}>Item rolável {i+1} · conteúdo de demonstração do catálogo.</p>)}</div></ScrollArea></ShowcasePanel>
          <ShowcasePanel><p className="text-xs text-muted-foreground">NumberTicker</p><p className="text-2xl font-semibold tabular-nums"><NumberTicker value={12480} duration={900}/></p><p className="mt-2 text-xs text-muted-foreground">SortArrow <SortArrow active direction="desc" /></p></ShowcasePanel>
        </Showcase>

        <Showcase id="campos" title="Campos e edição" description="Entradas de dados, filtros, seletores e editores.">
          <ShowcasePanel className="w-full max-w-md space-y-3"><div className="space-y-1.5"><Label htmlFor="sample-input">Input</Label><Input id="sample-input" placeholder="Digite aqui" /></div><div className="space-y-1.5"><Label htmlFor="sample-area">Textarea</Label><Textarea id="sample-area" placeholder="Escreva uma observação" /></div><SearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Pesquisar componentes" className="w-full" /></ShowcasePanel>
          <ShowcasePanel className="w-full max-w-md"><p className="mb-2 text-xs font-medium">PromptComposer</p><PromptComposer><PromptComposerInput value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Pergunte sobre seus dados..." rows={2} /><PromptComposerToolbar><div className="flex items-center gap-1"><Button type="button" variant="ghost" size="icon-sm" aria-label="Anexar arquivo"><Paperclip /></Button><Select defaultValue="auto"><SelectTrigger size="sm" className="w-20"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">Auto</SelectItem><SelectItem value="fast">Rápido</SelectItem></SelectContent></Select></div><Button type="button" size="icon-sm" aria-label="Enviar pergunta" disabled={!prompt.trim()} onClick={() => setPrompt("")}><ArrowUp /></Button></PromptComposerToolbar></PromptComposer></ShowcasePanel>
          <ShowcasePanel className="w-full max-w-md"><Form {...form}><form onSubmit={form.handleSubmit(() => undefined)} className="space-y-3"><FormField control={form.control} name="email" render={({ field }) => <FormItem><FormLabel>Campo de formulário</FormLabel><FormControl><Input {...field} /></FormControl><FormDescription>Form, FormField, FormItem e mensagem.</FormDescription><FormMessage /></FormItem>} /><Button type="submit" size="sm" variant="outline">Validar formulário</Button></form></Form></ShowcasePanel>
          <ShowcasePanel><Label className="mb-1.5 block">Select</Label><Select defaultValue="produto"><SelectTrigger className="w-52"><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent><SelectItem value="produto">Produto</SelectItem><SelectItem value="vendas">Vendas</SelectItem><SelectItem value="estoque">Estoque</SelectItem></SelectContent></Select><p className="mt-3 text-xs text-muted-foreground">Selecionado localmente</p><Label className="mb-1.5 mt-4 block">NativeSelect</Label><NativeSelect defaultValue="produto" className="w-52"><option value="produto">Produto</option><option value="vendas">Vendas</option><option value="estoque">Estoque</option></NativeSelect></ShowcasePanel>
          <ShowcasePanel className="w-full"><p className="mb-2 text-xs font-medium">Calendários globais</p><div className="flex flex-wrap items-start gap-4"><Calendar mode="single" selected={date} onSelect={setDate} className="rounded-md border border-border"/><div className="space-y-3"><SmartDatePicker value={dateRange} onChange={(value)=>setDateRange(value)} hideSidebar/><SmartSingleDatePicker value={singleDate} onChange={setSingleDate}/><SmartMonthPicker value={month} onChange={setMonth}/></div></div></ShowcasePanel>
          <ShowcasePanel className="w-full"><p className="mb-2 text-xs font-medium">RichTextEditor</p><RichTextEditor value={editorValue} onChange={setEditorValue} minHeight="130px" /></ShowcasePanel>
          <ShowcasePanel className="w-full"><p className="mb-2 text-xs font-medium">ImageUploadInput (isolado)</p><fieldset disabled className="pointer-events-none opacity-60"><ImageUploadInput value={uploadValue} onChange={setUploadValue} label="Prévia do uploader" /></fieldset><p className="mt-2 text-[11px] text-muted-foreground">Desativado nesta galeria para impedir envio de arquivos ao backend.</p></ShowcasePanel>
        </Showcase>

        <Showcase id="sobreposicoes" title="Sobreposições" description="Diálogos e menus para inspecionar conteúdo fora do fluxo da página.">
          <ShowcasePanel><Dialog open={dialogOpen} onOpenChange={setDialogOpen}><DialogTrigger asChild><Button variant="outline">Abrir dialog</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Dialog global</DialogTitle><DialogDescription>Estrutura de título, descrição e ações.</DialogDescription></DialogHeader><Input placeholder="Campo de exemplo"/><DialogFooter><Button variant="outline" onClick={()=>setDialogOpen(false)}>Cancelar</Button><Button onClick={()=>setDialogOpen(false)}>Aplicar</Button></DialogFooter></DialogContent></Dialog></ShowcasePanel>
          <ShowcasePanel><AlertDialog><AlertDialogTrigger asChild><Button variant="outline">Alert dialog</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar ação de exemplo?</AlertDialogTitle><AlertDialogDescription>Este exemplo não altera nenhum dado.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction>Confirmar</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></ShowcasePanel>
          <ShowcasePanel><Sheet><SheetTrigger asChild><Button variant="outline">Abrir sheet</Button></SheetTrigger><SheetContent><SheetHeader><SheetTitle>Sheet global</SheetTitle><SheetDescription>Painel lateral de exemplo.</SheetDescription></SheetHeader><div className="py-6 text-sm text-muted-foreground">Conteúdo do painel lateral.</div><SheetFooter><Button>Concluir</Button></SheetFooter></SheetContent></Sheet></ShowcasePanel>
          <ShowcasePanel><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Dropdown <ChevronDown className="ml-1 size-3"/></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuLabel>Ações</DropdownMenuLabel><DropdownMenuItem onSelect={()=>toast.message("Ação local")}>Abrir item</DropdownMenuItem><DropdownMenuCheckboxItem checked>Mostrar detalhes</DropdownMenuCheckboxItem><DropdownMenuSeparator/><DropdownMenuItem disabled>Indisponível</DropdownMenuItem></DropdownMenuContent></DropdownMenu></ShowcasePanel>
          <ShowcasePanel><Popover><PopoverTrigger asChild><Button variant="outline">Popover</Button></PopoverTrigger><PopoverContent><PopoverHeader><PopoverTitle>Filtro rápido</PopoverTitle><PopoverDescription>Popover com conteúdo contextual.</PopoverDescription></PopoverHeader><Input className="mt-3" placeholder="Buscar"/></PopoverContent></Popover></ShowcasePanel>
          <ShowcasePanel><TooltipProvider><Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label="Ajuda"><span aria-hidden>?</span></Button></TooltipTrigger><TooltipContent>Dica contextual (Tooltip)</TooltipContent></Tooltip></TooltipProvider><span className="ml-2 text-xs text-muted-foreground">Passe o cursor sobre o ícone</span></ShowcasePanel>
          <ShowcasePanel><Button variant="outline" onClick={()=>setCommandOpen(true)}><CommandIcon className="mr-2 size-3.5"/>Command</Button><Dialog open={commandOpen} onOpenChange={setCommandOpen}><DialogContent className="p-0"><Command><CommandInput placeholder="Digite um comando..."/><CommandList><CommandEmpty>Nenhum resultado.</CommandEmpty><CommandGroup heading="Sugestões"><CommandItem onSelect={()=>setCommandOpen(false)}><Search className="mr-2 size-4"/>Pesquisar<CommandShortcut>⌘ K</CommandShortcut></CommandItem><CommandItem onSelect={()=>setCommandOpen(false)}><Package className="mr-2 size-4"/>Produtos</CommandItem></CommandGroup></CommandList></Command></DialogContent></Dialog></ShowcasePanel>
        </Showcase>

        <Showcase id="feedback" title="Feedback e estados" description="Mensagens, progresso, carregamento, estados vazios e exclusão controlada.">
          <ShowcasePanel className="w-full space-y-3"><Alert><Sparkles className="size-4"/><AlertTitle>Informação</AlertTitle><AlertDescription>Alert global com título e descrição.</AlertDescription></Alert><Alert variant="destructive"><AlertTitle>Falha na operação</AlertTitle><AlertDescription>Variante destrutiva para comunicar erro.</AlertDescription></Alert></ShowcasePanel>
          <ShowcasePanel className="w-full max-w-sm space-y-4"><div><div className="mb-1 flex justify-between text-xs"><span>Progress</span><span>68%</span></div><Progress value={68}/></div><div><div className="mb-1 flex justify-between text-xs"><span>ProgressBar</span><span>42%</span></div><ProgressBar value={42} color="success"/></div><div className="flex items-center gap-3"><Spinner/><Spinner size="md" variant="primary"/><Spinner size="lg" variant="warning"/><span className="text-xs text-muted-foreground">Spinner</span></div></ShowcasePanel>
          <ShowcasePanel className="w-full max-w-sm"><p className="mb-3 text-xs font-medium">Skeleton</p><div className="flex items-center gap-3"><Skeleton className="size-10 rounded-full"/><div className="flex-1 space-y-2"><Skeleton className="h-3 w-3/4"/><Skeleton className="h-3 w-1/2"/></div></div></ShowcasePanel>
          <ShowcasePanel className="w-full max-w-sm"><EmptyState size="compact" icon={<Package/>} title="Nenhum produto encontrado" description="Ajuste os filtros para ver outros resultados." action={<Button size="sm" variant="outline" onClick={()=>setQuery("")}>Limpar filtros</Button>}/></ShowcasePanel>
          <ShowcasePanel><Button variant="destructive" onClick={()=>setDeleteOpen(true)}>ParetoDelete (demo)</Button><ParetoDelete open={deleteOpen} onOpenChange={setDeleteOpen} onConfirm={()=>{toast.success("Exclusão simulada; nenhum dado foi removido.")}} itemName="item de demonstração" title="Excluir exemplo?" description="A ação é simulada e não remove dados reais." severity="medium"/></ShowcasePanel>
        </Showcase>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground"><span>Componentes compartilhados de <code className="font-mono">src/components/ui</code></span><Link href="/home" className="group inline-flex items-center gap-1 transition-colors duration-200 hover:text-foreground">Voltar ao início <ArrowUpRight className="size-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none"/></Link></footer>
      </div>
    </div>
  </PageShell>
}
