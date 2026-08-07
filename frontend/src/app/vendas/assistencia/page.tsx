"use client"

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import * as stylex from '@stylexjs/stylex';
import { format, isBefore, parseISO, startOfDay } from "date-fns"
import { ptBR } from "date-fns/locale"

import {
  Layout,
  LayoutHeader,
  LayoutContent,
  HStack,
  VStack,
} from '@astryxdesign/core/Layout';
import {Text, Heading} from '@astryxdesign/core/Text';
import {Card} from '@astryxdesign/core/Card';
import {Badge} from '@astryxdesign/core/Badge';
import {Button as AstryxButton} from '@astryxdesign/core/Button';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Icon} from '@astryxdesign/core/Icon';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {MoreMenu} from '@astryxdesign/core/MoreMenu';
import {Selector} from '@astryxdesign/core/Selector';
import {Tooltip} from '@astryxdesign/core/Tooltip';
import {Divider} from '@astryxdesign/core/Divider';
import {Toolbar} from '@astryxdesign/core/Toolbar';
import {Section} from '@astryxdesign/core/Section';
import {DropdownMenu} from '@astryxdesign/core/DropdownMenu';

import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';

import {
  PlusIcon,
  MagnifyingGlassIcon,
  ArrowsUpDownIcon,
  FunnelIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  InboxIcon,
  InformationCircleIcon,
  WrenchIcon,
  PaperAirplaneIcon,
  XCircleIcon,
  UserIcon,
  CalendarIcon,
  TagIcon,
  FolderIcon,
  CubeIcon,
  MagnifyingGlassIcon as ShadcnSearchIcon,
  LinkIcon as ShadcnLinkIcon,
  PhotoIcon as ShadcnPhotoIcon,
  AtSymbolIcon as ShadcnAtSymbolIcon,
  FaceSmileIcon as ShadcnFaceSmileIcon,
  CodeBracketIcon as ShadcnCodeBracketIcon,
  ChevronLeftIcon,
} from '@heroicons/react/24/outline';

import {
  DropdownMenu as ShadcnDropdownMenu,
  DropdownMenuTrigger as ShadcnDropdownMenuTrigger,
  DropdownMenuContent as ShadcnDropdownMenuContent,
  DropdownMenuItem as ShadcnDropdownMenuItem,
  DropdownMenuSeparator as ShadcnDropdownMenuSeparator,
  DropdownMenuShortcut as ShadcnDropdownMenuShortcut,
  DropdownMenuGroup as ShadcnDropdownMenuGroup,
} from "@/components/ui/dropdown-menu";

import {
  Tooltip as ShadcnTooltip,
  TooltipContent as ShadcnTooltipContent,
  TooltipProvider as ShadcnTooltipProvider,
  TooltipTrigger as ShadcnTooltipTrigger,
} from "@/components/ui/tooltip";

const MinimizeIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" {...props}>
    <polyline points="4 14 10 14 10 20" />
    <polyline points="20 10 14 10 14 4" />
    <line x1="14" y1="10" x2="21" y2="3" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

const MaximizeIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" {...props}>
    <polyline points="15 3 21 3 21 9" />
    <polyline points="9 21 3 21 3 15" />
    <line x1="21" y1="3" x2="14" y2="10" />
    <line x1="3" y1="21" x2="10" y2="14" />
  </svg>
);

import {
  RmaTicket,
  RmaTicketPayload,
  useCreateRmaTicket,
  useDeleteRmaTicket,
  useRmaTickets,
  useUpdateRmaTicket,
} from "@/hooks/use-rma"
import { toast } from "sonner"

// Shadcn imports for forms
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Select as ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Button as ShadcnButton } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { Pill } from "@/components/ui/pill"
import { Loader2, Trash2 } from "lucide-react"


type TicketStatus = "estoque" | "bancada" | "aguardando_envio" | "finalizado" | "sucata"
type SortMode = "recentes" | "prazo" | "sku"

type TicketForm = {
  product_sku: string
  product_name: string
  quantity: number
  status: TicketStatus
  customer_info: string
  order_id: string
  technician: string
  scheduled_date: string
  due_date: string
  notes: string
  tags: string[]
  priority: string
}

const EMPTY_FORM: TicketForm = {
  product_sku: "",
  product_name: "",
  quantity: 1,
  status: "estoque",
  customer_info: "",
  order_id: "",
  technician: "",
  scheduled_date: "",
  due_date: "",
  notes: "",
  tags: [],
  priority: "",
}

interface ColumnMeta {
  id: TicketStatus;
  title: string;
  variant: 'neutral' | 'accent' | 'warning' | 'success' | 'error';
  tooltip: string;
  emptyTitle: string;
  emptyDescription: string;
  emptyIcon: any;
}

const COLUMNS: ColumnMeta[] = [
  {
    id: 'estoque',
    title: 'Em estoque',
    variant: 'neutral',
    tooltip: 'Aguardando triagem',
    emptyTitle: 'Nenhum atendimento',
    emptyDescription: 'Arraste um card para cá.',
    emptyIcon: InboxIcon,
  },
  {
    id: 'bancada',
    title: 'Na bancada',
    variant: 'accent',
    tooltip: 'Em diagnóstico ou reparo',
    emptyTitle: 'Nenhum atendimento',
    emptyDescription: 'Arraste um card para cá.',
    emptyIcon: WrenchIcon,
  },
  {
    id: 'aguardando_envio',
    title: 'Aguardando envio',
    variant: 'warning',
    tooltip: 'Pronto para expedição',
    emptyTitle: 'Nenhum atendimento',
    emptyDescription: 'Arraste um card para cá.',
    emptyIcon: PaperAirplaneIcon,
  },
  {
    id: 'finalizado',
    title: 'Finalizado',
    variant: 'success',
    tooltip: 'Atendimento concluído',
    emptyTitle: 'Nenhum atendimento',
    emptyDescription: 'Arraste um card para cá.',
    emptyIcon: CheckCircleIcon,
  },
  {
    id: 'sucata',
    title: 'Sucata',
    variant: 'error',
    tooltip: 'Sem possibilidade de reparo',
    emptyTitle: 'Nenhum atendimento',
    emptyDescription: 'Arraste um card para cá.',
    emptyIcon: XCircleIcon,
  },
];

interface DropTarget {
  column: TicketStatus;
  index: number;
}

interface DragState {
  id: number;
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
  pointerX: number;
  pointerY: number;
  target: DropTarget | null;
}

const DRAG_THRESHOLD = 5;
const COLUMN_WIDTH = 300;

const styles = stylex.create({
  boardColumns: {
    width: '100%',
    overflowX: 'auto',
    overflowY: 'hidden',
    height: '100%',
    padding: 'var(--spacing-4)',
  },
  columnShell: {
    flexShrink: 0,
    flexGrow: 1,
    flexBasis: COLUMN_WIDTH,
    minWidth: COLUMN_WIDTH,
    height: '100%',
    transition: 'flex-basis 0.2s ease, min-width 0.2s ease',
  },
  collapsedColumnShell: {
    flexShrink: 0,
    flexGrow: 0,
    flexBasis: '56px',
    minWidth: '56px',
    height: '100%',
    cursor: 'pointer',
    transition: 'flex-basis 0.2s ease, min-width 0.2s ease',
  },
  verticalHeader: {
    writingMode: 'vertical-rl',
    transform: 'rotate(180deg)',
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--spacing-3)',
    paddingTop: 'var(--spacing-4)',
    paddingBottom: 'var(--spacing-4)',
    height: '100%',
    width: '100%',
  },
  card: {
    cursor: 'grab',
    userSelect: 'none',
    touchAction: 'none',
    transition: 'box-shadow 120ms ease',
    ':hover': {
      boxShadow: 'var(--shadow-med)',
    },
  },
  floating: {
    position: 'fixed',
    insetBlockStart: 0,
    insetInlineStart: 0,
    pointerEvents: 'none',
    cursor: 'grabbing',
    boxShadow: 'var(--shadow-high)',
    zIndex: 1000,
  },
  floatingAt: (x: number, y: number, width: number) => ({
    width,
    transform: `translate(${x}px, ${y}px)`,
  }),
  ghost: (height: number) => ({
    height,
    borderRadius: 'var(--radius-container)',
    backgroundColor: 'var(--color-background-muted)',
  }),
  toolbarDivider: {
    height: 'auto',
    marginBlock: 'var(--spacing-1)',
    alignSelf: 'stretch',
  },
  columnEmptyState: {
    paddingBlock: 'var(--spacing-10)',
  },
  fullHeight: {
    height: 'calc(100dvh - 7.5rem)',
    minHeight: '620px',
    width: '100%',
    maxWidth: '100%',
  }
});

function toInputDate(value?: string | null) {
  return value ? format(parseISO(value), "yyyy-MM-dd'T'HH:mm") : ""
}

function toForm(ticket: RmaTicket): TicketForm {
  return {
    product_sku: ticket.product_sku,
    product_name: ticket.product_name ?? "",
    quantity: ticket.quantity,
    status: ticket.status as TicketStatus,
    customer_info: ticket.customer_info ?? "",
    order_id: ticket.order_id ?? "",
    technician: ticket.technician || "",
    scheduled_date: ticket.scheduled_date || "",
    due_date: ticket.due_date || "",
    notes: ticket.notes || "",
    tags: ticket.tags || [],
    priority: ticket.priority || "",
  }
}

function toPayload(form: TicketForm): RmaTicketPayload {
  return {
    product_sku: form.product_sku.trim(),
    product_name: form.product_name.trim() || null,
    quantity: form.quantity,
    status: form.status,
    customer_info: form.customer_info.trim() || null,
    order_id: form.order_id.trim() || null,
    technician: form.technician || null,
    scheduled_date: form.scheduled_date || null,
    due_date: form.due_date || null,
    notes: form.notes || null,
    tags: form.tags,
    priority: form.priority || null,
  }
}

function isTicketOverdue(ticket: RmaTicket) {
  if (!ticket.due_date || ticket.status === "finalizado" || ticket.status === "sucata") return false
  return isBefore(parseISO(ticket.due_date), startOfDay(new Date()))
}

function formatDate(value?: string | null) {
  return value ? format(parseISO(value), "dd MMM, HH:mm", { locale: ptBR }) : "Sem prazo"
}


function TicketFormFields({ form, onChange }: { form: TicketForm; onChange: (form: TicketForm) => void }) {
  const update = <K extends keyof TicketForm>(key: K, value: TicketForm[K]) => onChange({ ...form, [key]: value })

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <div className="grid gap-2">
          <Label htmlFor="ticket-sku">SKU da peça</Label>
          <Input id="ticket-sku" value={form.product_sku} onChange={(event) => update("product_sku", event.target.value)} placeholder="MOTOR-AIR-FRYER" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ticket-quantity">Quantidade</Label>
          <Input id="ticket-quantity" type="number" min={1} value={form.quantity} onChange={(event) => update("quantity", Math.max(1, Number(event.target.value) || 1))} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ticket-product">Produto</Label>
        <Input id="ticket-product" value={form.product_name} onChange={(event) => update("product_name", event.target.value)} placeholder="Nome comercial do produto" />
      </div>
      <div className="grid gap-2">
        <Label>Status</Label>
        <ShadcnSelect value={form.status} onValueChange={(value) => update("status", value as TicketStatus)}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{COLUMNS.map((column) => <SelectItem key={column.id} value={column.id}>{column.title}</SelectItem>)}</SelectContent>
        </ShadcnSelect>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="ticket-customer">Cliente</Label>
          <Input id="ticket-customer" value={form.customer_info} onChange={(event) => update("customer_info", event.target.value)} placeholder="Nome do cliente" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ticket-order">Pedido</Label>
          <Input id="ticket-order" value={form.order_id} onChange={(event) => update("order_id", event.target.value)} placeholder="#1234" />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ticket-technician">Técnico responsável</Label>
        <Input id="ticket-technician" value={form.technician} onChange={(event) => update("technician", event.target.value)} placeholder="Nome do responsável" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="ticket-scheduled">Agendamento</Label>
          <Input id="ticket-scheduled" type="datetime-local" value={form.scheduled_date} onChange={(event) => update("scheduled_date", event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ticket-due">Prazo</Label>
          <Input id="ticket-due" type="datetime-local" value={form.due_date} onChange={(event) => update("due_date", event.target.value)} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ticket-notes">Motivo e observações</Label>
        <Textarea id="ticket-notes" className="min-h-28 resize-none" value={form.notes} onChange={(event) => update("notes", event.target.value)} placeholder="Defeito informado, diagnóstico e pendências" />
      </div>
    </div>
  )
}

function BoardCardBody({
  ticket,
  onOpen,
  onMove,
}: {
  ticket: RmaTicket;
  onOpen: () => void;
  onMove: (id: number, to: TicketStatus) => void;
}) {
  const overdue = isTicketOverdue(ticket)
  
  const moveTargets = COLUMNS.filter(c => c.id !== ticket.status).map(c => ({
    label: `Mover para ${c.title}`,
    onClick: () => onMove(ticket.id, c.id),
  }));

  return (
    <VStack gap={2}>
      <HStack hAlign="between" vAlign="start">
        <HStack gap={1} vAlign="center" wrap="wrap">
          <Badge label={ticket.product_sku} variant="neutral" />
          <Badge label={`${ticket.quantity} un.`} variant={overdue ? "error" : "teal"} />
        </HStack>
        <MoreMenu
          label="Ações do atendimento"
          size="sm"
          items={[
            {label: 'Abrir atendimento', onClick: onOpen},
            {type: 'divider'},
            ...moveTargets,
          ]}
        />
      </HStack>

      <VStack gap={1}>
        <Heading level={4}>{ticket.product_name || "Peça sem descrição"}</Heading>
        <Text type="supporting" color="secondary" maxLines={2}>
          {ticket.notes || "Nenhuma observação registrada."}
        </Text>
      </VStack>

      <Text type="supporting" color="secondary">
        {ticket.customer_info ? `${ticket.customer_info} ┬╖ ` : ''}
        Prazo: {formatDate(ticket.due_date)}
      </Text>
    </VStack>
  );
}

function BoardCard({
  ticket,
  cardRef,
  onPointerDown,
  onOpen,
  onMove,
}: {
  ticket: RmaTicket;
  cardRef: (el: HTMLDivElement | null) => void;
  onPointerDown: (e: ReactPointerEvent, id: number) => void;
  onOpen: () => void;
  onMove: (id: number, to: TicketStatus) => void;
}) {
  return (
    <Card
      ref={cardRef}
      padding={3}
      xstyle={styles.card}
      onPointerDown={e => onPointerDown(e, ticket.id)}>
      <BoardCardBody ticket={ticket} onMove={onMove} onOpen={onOpen} />
    </Card>
  );
}

function BoardColumn({
  meta,
  count,
  isCollapsed,
  onToggle,
  onAddCard,
  contentRef,
  children,
}: {
  meta: ColumnMeta;
  count: number;
  isCollapsed: boolean;
  onToggle: () => void;
  onAddCard: () => void;
  contentRef: (el: HTMLDivElement | null) => void;
  children: ReactNode;
}) {
  if (isCollapsed) {
    return (
      <Card variant="muted" padding={0} xstyle={styles.collapsedColumnShell}>
        <div {...stylex.props(styles.verticalHeader)} onClick={onToggle}>
          <StatusDot variant={meta.variant} label={`${meta.title} status`} />
          <Heading level={4}>{meta.title}</Heading>
          <Text type="supporting" color="secondary" hasTabularNumbers>{count}</Text>
          <IconButton
            icon={<Icon icon={MaximizeIcon as any} size="sm" />}
            label="Expandir"
            onClick={(e) => { e.stopPropagation(); onToggle(); }}
          />
        </div>
      </Card>
    );
  }

  return (
    <Card variant="muted" padding={0} xstyle={styles.columnShell}>
      <Layout
        height="fill"
        header={
          <LayoutHeader hasDivider padding={3}>
            <HStack hAlign="between" vAlign="center">
              <HStack gap={2} vAlign="center">
                <StatusDot
                  variant={meta.variant}
                  label={`${meta.title} status`}
                />
                <Heading level={4}>{meta.title}</Heading>
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {count}
                </Text>
              </HStack>
              <HStack gap={1} vAlign="center">
                <IconButton
                  icon={<Icon icon={MinimizeIcon as any} size="sm" />}
                  label="Minimizar"
                  onClick={onToggle}
                />
                <IconButton
                  icon={<Icon icon={PlusIcon} size="sm" />}
                  label="Adicionar card"
                  onClick={onAddCard}
                />
              </HStack>
            </HStack>
          </LayoutHeader>
        }
        content={
          <LayoutContent ref={contentRef} padding={2}>
            {children ?? (
              <EmptyState
                isCompact
                xstyle={styles.columnEmptyState}
                icon={
                  <Icon icon={meta.emptyIcon} size="lg" color="secondary" />
                }
                title={meta.emptyTitle}
                description={meta.emptyDescription}
              />
            )}
          </LayoutContent>
        }
      />
    </Card>
  );
}

const MOCK_TICKETS: RmaTicket[] = [
  {
    id: 101,
    product_sku: "PLACA-MAE-B550",
    product_name: "Placa-Mãe ASUS TUF Gaming B550-Plus",
    quantity: 1,
    status: "estoque",
    customer_info: "Cliente: João Silva (Pedido #1042)",
    order_id: "1042",
    technician: "Carlos Santos",
    scheduled_date: "2026-08-07",
    due_date: "2026-08-10",
    notes: "Aguardando início do teste de bancada",
    created_at: "2026-08-06T10:00:00Z",
    updated_at: "2026-08-06T10:00:00Z"
  },
  {
    id: 102,
    product_sku: "GPU-RTX4070-8G",
    product_name: "Placa de Vídeo RTX 4070 Dual 12GB",
    quantity: 1,
    status: "bancada",
    customer_info: "Cliente: Maria Oliveira (Pedido #1088)",
    order_id: "1088",
    technician: "Roberto Almeida",
    scheduled_date: "2026-08-06",
    due_date: "2026-08-08",
    notes: "Artefato na tela. Testando chip de memória.",
    created_at: "2026-08-05T14:30:00Z",
    updated_at: "2026-08-06T09:15:00Z"
  },
  {
    id: 103,
    product_sku: "FONTE-CORSAIR-750",
    product_name: "Fonte Corsair RM750x 750W 80 Plus Gold",
    quantity: 1,
    status: "aguardando_envio",
    customer_info: "Cliente: Tech Solutions LTDA (Pedido #1015)",
    order_id: "1015",
    technician: "Carlos Santos",
    scheduled_date: "2026-08-04",
    due_date: "2026-08-07",
    notes: "Substituída por unidade nova. Pronta para envio.",
    created_at: "2026-08-04T11:20:00Z",
    updated_at: "2026-08-06T11:00:00Z"
  },
  {
    id: 104,
    product_sku: "MONITOR-LG-27",
    product_name: "Monitor LG UltraGear 27' Full HD 144Hz",
    quantity: 1,
    status: "finalizado",
    customer_info: "Cliente: Pedro Henrique (Pedido #992)",
    order_id: "992",
    technician: "Ana Paula",
    scheduled_date: "2026-08-01",
    due_date: "2026-08-05",
    notes: "Troca da placa lógica concluída e testada.",
    created_at: "2026-08-01T09:00:00Z",
    updated_at: "2026-08-05T16:00:00Z"
  },
  {
    id: 105,
    product_sku: "HD-SEAGATE-2TB",
    product_name: "HD Interno Seagate BarraCuda 2TB",
    quantity: 2,
    status: "sucata",
    customer_info: "Cliente: Oficina de PCs (Pedido #950)",
    order_id: "950",
    technician: "Roberto Almeida",
    scheduled_date: "2026-07-28",
    due_date: "2026-07-30",
    notes: "Dano físico irreparável nas agulhas.",
    created_at: "2026-07-28T08:30:00Z",
    updated_at: "2026-07-30T17:00:00Z"
  }
];

export default function AssistenciaKanbanPage() {
  const { data, isLoading, isError, refetch } = useRmaTickets()
  const createTicket = useCreateRmaTicket()
  const updateTicket = useUpdateRmaTicket()
  const deleteTicket = useDeleteRmaTicket()
  const [mockTickets, setMockTickets] = useState<RmaTicket[]>(MOCK_TICKETS)
  
  const tickets = (data && data.length > 0) ? data : mockTickets
  
  const [drag, setDrag] = useState<DragState | null>(null);
  
  
  const [form, setForm] = useState<TicketForm>(EMPTY_FORM)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [initialNotes, setInitialNotes] = useState<string>('')
  const [showNotesActions, setShowNotesActions] = useState(false)
  const [isStatusOpen, setIsStatusOpen] = useState(false)
  
  const [savedTechnicians, setSavedTechnicians] = useState<string[]>([])
  const isInitialMountTech = useRef(true);
  
  // Load saved technicians on mount
  useEffect(() => {
    const saved = localStorage.getItem('pareto_saved_technicians')
    if (saved) {
      try {
        setSavedTechnicians(JSON.parse(saved))
      } catch (e) {}
    }
  }, [])

  // Save when changed
  useEffect(() => {
    if (isInitialMountTech.current) {
      isInitialMountTech.current = false;
      return;
    }
    localStorage.setItem('pareto_saved_technicians', JSON.stringify(savedTechnicians))
  }, [savedTechnicians])
  
  const [savedTags, setSavedTags] = useState<{name: string, color: string}[]>([])
  const isInitialMountTags = useRef(true);
  const [newTagSearch, setNewTagSearch] = useState("")
  const [isTagsOpen, setIsTagsOpen] = useState(false)
  const [tagViewMode, setTagViewMode] = useState<'list' | 'create' | 'edit'>('list')
  const [tagDraft, setTagDraft] = useState<{name: string, color: string, originalName?: string}>({name: '', color: '#4ade80'})

  const TAG_COLORS = [
    '#4ade80', '#facc15', '#f97316', '#f87171', 
    '#c084fc', '#d8b4fe', '#60a5fa', '#38bdf8'
  ];

  const EXTENDED_TAG_COLORS = [
    '#bbf7d0', '#fef08a', '#fed7aa', '#fecaca', '#e9d5ff',
    '#4ade80', '#facc15', '#fb923c', '#f87171', '#c084fc',
    '#16a34a', '#ca8a04', '#ea580c', '#dc2626', '#9333ea',
    '#bfdbfe', '#bae6fd', '#d9f99d', '#fbcfe8', '#e5e7eb',
    '#60a5fa', '#38bdf8', '#a3e635', '#f472b6', '#9ca3af',
    '#2563eb', '#0284c7', '#65a30d', '#db2777', '#4b5563',
  ];

  useEffect(() => {
    const saved = localStorage.getItem('pareto_saved_tags_v2')
    if (saved) {
      try {
        setSavedTags(JSON.parse(saved))
      } catch (e) {}
    } else {
      // Migrate old tags if present
      const oldSaved = localStorage.getItem('pareto_saved_tags')
      if (oldSaved) {
        try {
          const parsed = JSON.parse(oldSaved);
          if (parsed.length > 0 && typeof parsed[0] === 'string') {
            const migrated = parsed.map((t: string, i: number) => ({ name: t, color: TAG_COLORS[i % TAG_COLORS.length] }));
            setSavedTags(migrated);
          }
        } catch(e) {}
      }
    }
  }, [])

  useEffect(() => {
    if (isInitialMountTags.current) {
      isInitialMountTags.current = false;
      return;
    }
    localStorage.setItem('pareto_saved_tags_v2', JSON.stringify(savedTags))
  }, [savedTags])
  
  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Adicione uma descrição...',
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
      }),
      Image,
    ],
    content: form.notes,
    editorProps: {
      attributes: {
        style: 'flex: 1; outline: none; padding: 16px; font-size: 14px; color: #1f2937; min-height: 120px;',
        class: 'tiptap-editor'
      }
    },
    onUpdate: ({ editor }) => {
      setForm(prev => ({ ...prev, notes: editor.getHTML() }));
      setShowNotesActions(true);
    },
  });

  // Sync editor content when form.notes changes externally (e.g. on edit)
  useEffect(() => {
    if (editor && editor.getHTML() !== form.notes) {
      editor.commands.setContent(form.notes);
    }
  }, [form.notes, editor]);

  // Update initialNotes when modal opens
  useEffect(() => {
    if (isCreateOpen) {
      setInitialNotes(form.notes);
      setShowNotesActions(false);
    }
  }, [isCreateOpen]);

  const handleCancelNotes = () => {
    setForm(prev => ({ ...prev, notes: initialNotes }));
    // editor.commands.setContent is handled by the useEffect sync below
    setShowNotesActions(false);
  };

  const handleSaveNotes = () => {
    setInitialNotes(form.notes);
    setShowNotesActions(false);
  };

  const setLink = () => {
    const previousUrl = editor?.getAttributes('link').href;
    const url = window.prompt('URL do link:', previousUrl);

    if (url === null) return;

    if (url === '') {
      editor?.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }

    editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        editor?.chain().focus().setImage({ src: base64 }).run();
      }
    };
    reader.readAsDataURL(file);
  };

  const triggerFileUpload = () => {
    fileInputRef.current?.click();
  };

  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null)
  const [collapsedColumns, setCollapsedColumns] = useState<Set<TicketStatus>>(new Set())

  const toggleColumn = (id: TicketStatus) => {
    setCollapsedColumns(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  
  const openCreateForColumn = (status: TicketStatus) => {
    setForm({ ...EMPTY_FORM, status })
    setIsCreateOpen(true)
  }
  
  // Ref tracking
  const columnEls = useRef(new Map<TicketStatus, HTMLElement>());
  const cardEls = useRef(new Map<number, HTMLElement>());
  const columnRefCbs = useRef(new Map<TicketStatus, (el: HTMLDivElement | null) => void>());
  const cardRefCbs = useRef(new Map<number, (el: HTMLDivElement | null) => void>());
  const teardownRef = useRef<(() => void) | null>(null);

  const getColumnRef = (id: TicketStatus) => {
    let cb = columnRefCbs.current.get(id);
    if (!cb) {
      cb = el => {
        if (el) columnEls.current.set(id, el);
        else columnEls.current.delete(id);
      };
      columnRefCbs.current.set(id, cb);
    }
    return cb;
  };

  const getCardRef = (id: number) => {
    let cb = cardRefCbs.current.get(id);
    if (!cb) {
      cb = el => {
        if (el) cardEls.current.set(id, el);
        else cardEls.current.delete(id);
      };
      cardRefCbs.current.set(id, cb);
    }
    return cb;
  };

  const ticketsByColumn = useMemo(() => {
    const map: Record<TicketStatus, RmaTicket[]> = {
      estoque: [],
      bancada: [],
      aguardando_envio: [],
      finalizado: [],
      sucata: [],
    };
    for (const ticket of tickets) {
      if (map[ticket.status as TicketStatus]) {
        map[ticket.status as TicketStatus].push(ticket);
      }
    }
    return map;
  }, [tickets]);

  const moveItem = async (id: number, to: TicketStatus) => {
    const ticket = tickets.find(t => t.id === id)
    if (!ticket || ticket.status === to) return

    // Suporte para testar com mock tickets
    if (!data || data.length === 0) {
      setMockTickets(prev => prev.map(t => t.id === id ? { ...t, status: to } : t));
      return;
    }

    try {
      await updateTicket.mutateAsync({ id, status: to })
    } catch {
      toast.error("Erro ao mover atendimento")
    }
  };

  const computeTarget = (px: number, py: number, draggedId: number): DropTarget | null => {
    for (const [colId, el] of Array.from(columnEls.current.entries())) {
      if (collapsedColumns.has(colId)) continue;
      const r = el.getBoundingClientRect();
      if (px < r.left || px > r.right || py < r.top || py > r.bottom) continue;

      const ids = ticketsByColumn[colId]
        .filter(it => it.id !== draggedId)
        .map(it => it.id);

      let index = ids.length;
      for (let i = 0; i < ids.length; i++) {
        const cardEl = cardEls.current.get(ids[i]);
        if (!cardEl) continue;
        const cr = cardEl.getBoundingClientRect();
        if (py < cr.top + cr.height / 2) {
          index = i;
          break;
        }
      }
      return {column: colId, index};
    }
    return null;
  };

  const onCardPointerDown = (e: ReactPointerEvent, id: number) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, [role="menuitem"], [role="menu"]')) return;

    const el = cardEls.current.get(id);
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const offsetX = startX - rect.left;
    const offsetY = startY - rect.top;
    const {width, height} = rect;

    let started = false;
    let target: DropTarget | null = null;

    const onMove = (ev: PointerEvent) => {
      if (!started && Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) < DRAG_THRESHOLD) {
        return;
      }
      started = true;
      target = computeTarget(ev.clientX, ev.clientY, id);
      setDrag({ id, width, height, offsetX, offsetY, pointerX: ev.clientX, pointerY: ev.clientY, target });
    };

    const onUp = () => {
      teardownRef.current?.();
      if (started && target) {
        moveItem(id, target.column);
      } else if (!started) {
        setSelectedTicketId(id);
      }
      setDrag(null);
    };

    const teardown = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      teardownRef.current = null;
    };
    teardownRef.current = teardown;

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const draggedItem = drag ? tickets.find(it => it.id === drag.id) : undefined;
  const isDragging = drag !== null;

  useEffect(() => {
    if (!isDragging) return;
    const previous = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    return () => { document.body.style.userSelect = previous; };
  }, [isDragging]);

  useEffect(() => () => teardownRef.current?.(), []);

  const renderColumnCards = (colId: TicketStatus): ReactNode => {
    const colItems = ticketsByColumn[colId];
    const visible = drag ? colItems.filter(it => it.id !== drag.id) : colItems;
    const ghostTarget = drag && drag.target && drag.target.column === colId ? drag : null;

    if (visible.length === 0 && !ghostTarget) return null;

    const nodes: ReactNode[] = visible.map(it => (
      <BoardCard
        key={it.id}
        ticket={it}
        cardRef={getCardRef(it.id)}
        onPointerDown={onCardPointerDown}
        onMove={moveItem}
        onOpen={() => setSelectedTicketId(it.id)}
      />
    ));

    if (ghostTarget && ghostTarget.target) {
      const index = Math.min(ghostTarget.target.index, nodes.length);
      nodes.splice(
        index,
        0,
        <VStack key="drag-ghost" xstyle={styles.ghost(ghostTarget.height)} />,
      );
    }

    return <VStack gap={2}>{nodes}</VStack>;
  };
  
  const create = async () => {
    if (!form.product_sku.trim()) return
    try {
      await createTicket.mutateAsync(toPayload(form))
      setIsCreateOpen(false)
      setForm(EMPTY_FORM)
      toast.success("Atendimento criado")
    } catch {
      toast.error("Não foi possível criar o atendimento")
    }
  }

  const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId)
  
  const saveSelected = async () => {
    if (!selectedTicket || !form.product_sku.trim()) return
    try {
      await updateTicket.mutateAsync({ id: selectedTicket.id, ...toPayload(form) })
      toast.success("Atendimento atualizado")
    } catch {
      toast.error("Não foi possível salvar o atendimento")
    }
  }

  const removeSelected = async () => {
    if (!selectedTicket) return
    try {
      await deleteTicket.mutateAsync(selectedTicket.id)
      setSelectedTicketId(null)
      toast.success("Atendimento excluído")
    } catch {
      toast.error("Não foi possível excluir o atendimento")
    }
  }

  if (isLoading) return <div className="flex h-screen items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-slate-400" /></div>

  return (
    <div {...stylex.props(styles.fullHeight)}>
      <style dangerouslySetInnerHTML={{__html: `
        .tiptap-container .ProseMirror img {
          max-width: 100%;
          max-height: 320px;
          object-fit: contain;
          object-position: left;
          border-radius: 8px;
          margin-top: 16px;
          margin-bottom: 16px;
          border: 1px solid #e5e7eb;
          background-color: #f9fafb;
        }
        .tiptap-container .ProseMirror {
          outline: none;
        }
        .toolbar-btn {
          background-color: transparent !important;
          color: #4b5563 !important;
          border: none !important;
          cursor: pointer !important;
          padding: 4px 6px !important;
          border-radius: 4px !important;
          transition: all 0.1s !important;
        }
        .toolbar-btn:hover {
          background-color: #f3f4f6 !important;
          color: #111827 !important;
        }
        .toolbar-btn.is-active, .toolbar-btn[data-state="open"] {
          background-color: #dbeafe !important;
          color: #1d4ed8 !important;
        }
      `}} />
      <Layout
        height="fill"
        header={
          <LayoutHeader hasDivider padding={4}>
            <Toolbar
              label="Board actions"
              gap={2}
              startContent={
                <>
                  <Heading level={3}>Quadro de Assistência</Heading>
                  <Badge label={String(tickets.length)} variant="neutral" />
                </>
              }
              endContent={
                <HStack gap={2}>
                  <Selector
                    label="Ordenar"
                    width={200}
                    isLabelHidden
                    value="recentes"
                    onChange={() => {}}
                    options={[
                      {value: 'recentes', label: 'Mais recentes'},
                      {value: 'prazo', label: 'Por prazo'},
                    ]}
                  />
                  <Divider
                    variant="strong"
                    orientation="vertical"
                    xstyle={styles.toolbarDivider}
                  />
                  <HStack gap={1} vAlign="center">
                    <IconButton
                      icon={<Icon icon={ArrowsUpDownIcon} size="sm" />}
                      label="Ordenar"
                    />
                    <IconButton
                      icon={<Icon icon={FunnelIcon} size="sm" />}
                      label="Filtrar"
                    />
                    <IconButton
                      icon={<Icon icon={MagnifyingGlassIcon} size="sm" />}
                      label="Buscar"
                    />
                  </HStack>
                  <AstryxButton
                    label="Novo atendimento"
                    variant="primary"
                    icon={<Icon icon={PlusIcon} size="sm" />}
                    onClick={() => setIsCreateOpen(true)}
                  />
                </HStack>
              }
            />
          </LayoutHeader>
        }
        content={
          <LayoutContent padding={0}>
            <HStack gap={4} xstyle={styles.boardColumns}>
              {COLUMNS.map(meta => (
                <BoardColumn
                  key={meta.id}
                  meta={meta}
                  count={ticketsByColumn[meta.id].length}
                  isCollapsed={collapsedColumns.has(meta.id)}
                  onToggle={() => toggleColumn(meta.id)}
                  onAddCard={() => openCreateForColumn(meta.id)}
                  contentRef={getColumnRef(meta.id)}>
                  {renderColumnCards(meta.id)}
                </BoardColumn>
              ))}
            </HStack>
          </LayoutContent>
        }
      />
      {drag && draggedItem ? (
        <Card
          padding={3}
          xstyle={[
            styles.floating,
            styles.floatingAt(
              drag.pointerX - drag.offsetX,
              drag.pointerY - drag.offsetY,
              drag.width,
            ),
          ]}>
          <BoardCardBody ticket={draggedItem} onMove={() => {}} onOpen={() => {}} />
        </Card>
      ) : null}

      {/* Sheets/Dialogs using Shadcn */}
      <Sheet open={selectedTicketId !== null} onOpenChange={(open) => { if (!open) setSelectedTicketId(null) }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader className="border-b border-slate-100 px-6 py-5 dark:border-white/[0.06]">
            <SheetTitle>{selectedTicket?.product_sku ?? "Atendimento"}</SheetTitle>
            <SheetDescription>Dados, responsável, prazo e status do serviço.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 px-6 py-5">
            <TicketFormFields form={form} onChange={setForm} />
          </div>
          <SheetFooter className="sticky bottom-0 border-t border-slate-100 bg-background px-6 py-4 dark:border-white/[0.06]">
            <div className="flex w-full items-center justify-between gap-3">
              <AlertDialog>
                <AlertDialogTrigger asChild><ShadcnButton variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10"><Trash2 className="mr-2 h-4 w-4" />Excluir</ShadcnButton></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Excluir este atendimento?</AlertDialogTitle><AlertDialogDescription>Essa ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={removeSelected}>Excluir atendimento</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <ShadcnButton onClick={saveSelected} disabled={!form.product_sku.trim() || updateTicket.isPending}>{updateTicket.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Salvar</ShadcnButton>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={isCreateOpen} onOpenChange={(open) => { setIsCreateOpen(open); if (!open) setForm(EMPTY_FORM) }}>
        <DialogContent className="sm:max-w-3xl p-0 gap-0 border-0 shadow-2xl" style={{borderRadius: '8px', overflow: 'hidden'}}>
          <DialogTitle className="sr-only">Criar novo item de trabalho</DialogTitle>
          <div style={{display: 'flex', flexDirection: 'column', backgroundColor: '#fff', borderRadius: '8px', overflow: 'hidden'}}>

            {/* Header */}
            <header style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', borderBottom: '1px solid transparent'}}>
              <h2 style={{fontSize: '20px', fontWeight: 600, color: '#1f2937', margin: 0}}>Criar novo item de trabalho</h2>
            </header>

            {/* Content */}
            <main style={{padding: '16px 24px', flexGrow: 1, display: 'flex', flexDirection: 'column', gap: '16px'}}>

              {/* Row 1: Nome da Cliente + Contato */}
              <div style={{display: 'flex', gap: '16px'}}>
                <div style={{flex: 1}}>
                  <input
                    type="text"
                    placeholder="Nome da Cliente"
                    value={form.customer_info}
                    onChange={e => setForm({...form, customer_info: e.target.value})}
                    autoFocus
                    style={{width: '100%', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px 12px', fontSize: '16px', color: '#1f2937', outline: 'none', backgroundColor: '#fff'}}
                    onFocus={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.boxShadow = '0 0 0 1px #3b82f6'; }}
                    onBlur={e => { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.boxShadow = 'none'; }}
                  />
                </div>
                <div style={{width: '22%'}}>
                  <input
                    type="text"
                    placeholder="Contato"
                    style={{width: '100%', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px 12px', fontSize: '16px', color: '#1f2937', outline: 'none', backgroundColor: '#fff'}}
                    onFocus={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.boxShadow = '0 0 0 1px #3b82f6'; }}
                    onBlur={e => { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.boxShadow = 'none'; }}
                  />
                </div>
              </div>

              {/* Row 2: Produto + Pedido */}
              <div style={{display: 'flex', gap: '16px'}}>
                <div style={{flex: 1}}>
                  <input
                    type="text"
                    placeholder="Produto"
                    value={form.product_name}
                    onChange={e => setForm({...form, product_name: e.target.value})}
                    style={{width: '100%', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px 12px', fontSize: '16px', color: '#1f2937', outline: 'none', backgroundColor: '#fff'}}
                    onFocus={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.boxShadow = '0 0 0 1px #3b82f6'; }}
                    onBlur={e => { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.boxShadow = 'none'; }}
                  />
                </div>
                <div style={{width: '22%'}}>
                  <input
                    type="text"
                    placeholder="Pedido"
                    value={form.order_id}
                    onChange={e => setForm({...form, order_id: e.target.value})}
                    style={{width: '100%', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '8px 12px', fontSize: '16px', color: '#1f2937', outline: 'none', backgroundColor: '#fff'}}
                    onFocus={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.boxShadow = '0 0 0 1px #3b82f6'; }}
                    onBlur={e => { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.boxShadow = 'none'; }}
                  />
                </div>
              </div>

              <div style={{display: 'flex', flexDirection: 'column', gap: 0}}>
              {/* Description Editor */}
              <div style={{border: '1px solid #d1d5db', borderRadius: '6px', minHeight: '150px', display: 'flex', flexDirection: 'column', backgroundColor: '#fff', overflow: 'hidden'}}>
                {/* Toolbar */}
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f3f4f6', color: '#374151', padding: '8px 16px', borderBottom: '1px solid #e5e7eb'}}>
                  <div style={{display: 'flex', alignItems: 'center', gap: '16px'}}>
                    
                    {/* Tt Dropdown */}
                    <ShadcnDropdownMenu>
                      <ShadcnDropdownMenuTrigger asChild>
                        <button className={`toolbar-btn flex items-center gap-1 ${editor?.isActive('heading') ? 'is-active' : ''}`}>
                          <span style={{fontWeight: 600, fontSize: '15px'}}>Tt</span>
                          <svg style={{width: '12px', height: '12px', marginTop: '2px'}} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                        </button>
                      </ShadcnDropdownMenuTrigger>
                      <ShadcnDropdownMenuContent align="start" className="w-56 bg-[#f9fafb] text-[#1f2937] border border-[#e5e7eb] shadow-lg">
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().setParagraph().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between">
                          <span className="text-sm">Texto normal</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+0</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-xl font-bold">Título 1</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+1</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-lg font-bold">Título 2</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+2</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-base font-bold">Título 3</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+3</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 4 }).run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-sm font-bold">Título 4</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+4</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 5 }).run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-sm font-semibold">Título 5</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+5</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleHeading({ level: 6 }).run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-sm font-medium text-gray-500">Título 6</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Alt+6</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                      </ShadcnDropdownMenuContent>
                    </ShadcnDropdownMenu>

                    <div style={{height: '16px', width: '1px', backgroundColor: '#d1d5db'}} />
                    
                    <button onClick={() => editor?.chain().focus().toggleBold().run()} className={`toolbar-btn font-bold ${editor?.isActive('bold') ? 'is-active' : ''}`}>B</button>
                    <button onClick={() => editor?.chain().focus().toggleItalic().run()} className={`toolbar-btn italic ${editor?.isActive('italic') ? 'is-active' : ''}`}>I</button>
                    
                    {/* More Formatting Dropdown */}
                    <ShadcnDropdownMenu>
                      <ShadcnDropdownMenuTrigger asChild>
                        <button className={`toolbar-btn font-serif tracking-widest ${editor?.isActive('strike') || editor?.isActive('code') ? 'is-active' : ''}`}>...</button>
                      </ShadcnDropdownMenuTrigger>
                      <ShadcnDropdownMenuContent align="start" className="w-56 bg-[#f9fafb] text-[#1f2937] border border-[#e5e7eb] shadow-lg">
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleStrike().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between">
                          <span className="text-sm">Tachado</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Shift+S</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleCode().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-sm">Código</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Shift+M</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuSeparator className="bg-[#e5e7eb] my-2" />
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between">
                          <span className="text-sm">Limpar formatação</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+\</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                      </ShadcnDropdownMenuContent>
                    </ShadcnDropdownMenu>

                    <div style={{height: '16px', width: '1px', backgroundColor: '#d1d5db'}} />
                    
                    {/* List Dropdown */}
                    <ShadcnDropdownMenu>
                      <ShadcnDropdownMenuTrigger asChild>
                        <div style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', padding: '4px 6px', borderRadius: '4px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6'}}>
                          <svg style={{width: '16px', height: '16px'}} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                          <svg style={{width: '12px', height: '12px'}} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                        </div>
                      </ShadcnDropdownMenuTrigger>
                      <ShadcnDropdownMenuContent align="start" className="w-56 bg-[#f9fafb] text-[#1f2937] border border-[#e5e7eb] shadow-lg">
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleBulletList().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between">
                          <span className="text-sm">Lista de marcadores</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Shift+8</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                        <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleOrderedList().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex justify-between mt-1">
                          <span className="text-sm">Lista numerada</span>
                          <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+Shift+7</ShadcnDropdownMenuShortcut>
                        </ShadcnDropdownMenuItem>
                      </ShadcnDropdownMenuContent>
                    </ShadcnDropdownMenu>

                    <div style={{height: '16px', width: '1px', backgroundColor: '#d1d5db'}} />
                    
                    {/* Insert (+) Dropdown */}
                    <ShadcnDropdownMenu>
                      <ShadcnDropdownMenuTrigger asChild>
                        <div style={{display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer', padding: '4px 6px', borderRadius: '4px', background: 'transparent'}} onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,0,0,0.05)'} onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                          <svg style={{width: '16px', height: '16px'}} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4v16m8-8H4" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                          <svg style={{width: '12px', height: '12px'}} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M19 9l-7 7-7-7" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                        </div>
                      </ShadcnDropdownMenuTrigger>
                      <ShadcnDropdownMenuContent align="start" className="w-64 bg-[#f9fafb] text-[#1f2937] border border-[#e5e7eb] shadow-lg p-2">
                        <div className="text-xs font-semibold text-gray-500 mb-2 px-2 uppercase tracking-wider">Anexar</div>
                        <ShadcnDropdownMenuGroup>
                          <ShadcnDropdownMenuItem onClick={setLink} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex gap-3 py-2 items-center">
                            <div className="bg-gray-200 p-1.5 rounded text-gray-600">
                              <ShadcnLinkIcon className="w-4 h-4" />
                            </div>
                            <div className="flex-1">
                              <div className="text-sm font-medium">Link</div>
                              <div className="text-xs text-gray-500">Insira um link</div>
                            </div>
                            <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">Ctrl+K</ShadcnDropdownMenuShortcut>
                          </ShadcnDropdownMenuItem>
                          
                          <ShadcnDropdownMenuItem onClick={triggerFileUpload} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex gap-3 py-2 items-center mt-1">
                            <div className="bg-gray-200 p-1.5 rounded text-gray-600">
                              <ShadcnPhotoIcon className="w-4 h-4" />
                            </div>
                            <div className="flex-1">
                              <div className="text-sm font-medium">Imagem</div>
                              <div className="text-xs text-gray-500">Inserir do seu computador</div>
                            </div>
                          </ShadcnDropdownMenuItem>
                        </ShadcnDropdownMenuGroup>
                        
                        <ShadcnDropdownMenuGroup>
                          <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleCodeBlock().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex gap-3 py-2 items-center mt-1">
                            <div className="bg-gray-200 p-1.5 rounded text-gray-600">
                              <ShadcnCodeBracketIcon className="w-4 h-4" />
                            </div>
                            <div className="flex-1">
                              <div className="text-sm font-medium">Trecho de código</div>
                              <div className="text-xs text-gray-500">Exibir código com destaque</div>
                            </div>
                            <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">```</ShadcnDropdownMenuShortcut>
                          </ShadcnDropdownMenuItem>

                          <ShadcnDropdownMenuItem onClick={() => editor?.chain().focus().toggleBlockquote().run()} className="focus:bg-[#e5e7eb] focus:text-[#1f2937] rounded-md cursor-pointer flex gap-3 py-2 items-center mt-1">
                            <div className="bg-gray-200 p-1.5 rounded text-gray-600 flex items-center justify-center font-serif text-lg leading-none">
                              "
                            </div>
                            <div className="flex-1">
                              <div className="text-sm font-medium">Citar</div>
                              <div className="text-xs text-gray-500">Inserir citação</div>
                            </div>
                            <ShadcnDropdownMenuShortcut className="text-xs text-gray-400">{'>'}</ShadcnDropdownMenuShortcut>
                          </ShadcnDropdownMenuItem>
                        </ShadcnDropdownMenuGroup>
                      </ShadcnDropdownMenuContent>
                    </ShadcnDropdownMenu>
                  </div>
                  <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                    <ShadcnTooltipProvider delayDuration={100}>
                      <ShadcnTooltip>
                        <ShadcnTooltipTrigger asChild>
                          <button onClick={triggerFileUpload} className="toolbar-btn flex items-center">
                            <svg style={{width: '16px', height: '16px'}} fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.414a4 4 0 00-5.656-5.656l-6.415 6.414a6 6 0 108.486 8.486L20.5 13" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          </button>
                        </ShadcnTooltipTrigger>
                        <ShadcnTooltipContent sideOffset={6} className="bg-[#e5e7eb] text-[#1f2937] border border-[#d1d5db] font-medium text-[13px] px-2.5 py-1.5 shadow-sm rounded-md">
                          Anexe e insira um link.
                        </ShadcnTooltipContent>
                      </ShadcnTooltip>

                      <ShadcnTooltip>
                        <ShadcnTooltipTrigger asChild>
                          <button className="toolbar-btn flex items-center">
                            <svg style={{width: '16px', height: '16px'}} fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          </button>
                        </ShadcnTooltipTrigger>
                        <ShadcnTooltipContent sideOffset={6} className="bg-[#e5e7eb] text-[#1f2937] border border-[#d1d5db] font-medium text-[13px] px-2.5 py-1.5 shadow-sm rounded-md">
                          Abrir janela de ajuda
                        </ShadcnTooltipContent>
                      </ShadcnTooltip>
                    </ShadcnTooltipProvider>
                  </div>
                </div>
                {/* Textarea */}
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  style={{ display: 'none' }} 
                  accept="image/*" 
                  onChange={handleFileUpload} 
                />
                <EditorContent 
                  editor={editor} 
                  className="flex-1 h-full min-h-[120px] bg-transparent flex flex-col tiptap-container" 
                />
              </div>
              {showNotesActions && (
                <div style={{display: 'flex', justifyContent: 'flex-start', gap: '8px', marginTop: '0'}}>
                  <button 
                    onClick={handleCancelNotes} 
                    style={{padding: '4px 8px', fontSize: '12px', color: '#374151', backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#fff')}
                  >
                    Cancelar
                  </button>
                  <button 
                    onClick={handleSaveNotes} 
                    style={{padding: '4px 8px', fontSize: '12px', fontWeight: 500, color: '#fff', backgroundColor: '#0066b2', border: 'none', borderRadius: '6px', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}
                    onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#1d4ed8')}
                    onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#0066b2')}
                  >
                    Salvar
                  </button>
                </div>
              )}
              </div>
            </main>

            {/* Pills */}
            <div style={{padding: '0 24px 16px 24px', display: 'flex', flexWrap: 'wrap', gap: '8px'}}>
              {/* Status */}
              <Popover open={isStatusOpen} onOpenChange={setIsStatusOpen}>
                <PopoverTrigger asChild>
                  <Pill
                    icon={<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" strokeWidth="2" /></svg>}
                    label={COLUMNS.find(c => c.id === form.status)?.title || "Status"}
                  />
                </PopoverTrigger>
                <PopoverContent className="w-[200px] p-0 rounded-lg shadow-md" align="start">
                  <Command>
                    <CommandInput placeholder="Pesquisar status..." className="h-9" />
                    <CommandList>
                      <CommandEmpty>Nenhum resultado.</CommandEmpty>
                      <CommandGroup>
                        {COLUMNS.map((column) => (
                          <CommandItem
                            key={column.id}
                            value={column.title}
                            onSelect={() => {
                              setForm({...form, status: column.id as TicketStatus});
                              setIsStatusOpen(false);
                            }}
                            className="flex items-center gap-2 px-2 py-1.5 cursor-pointer rounded-sm data-[selected=true]:bg-gray-100 data-[selected=true]:text-gray-900"
                          >
                            <StatusDot variant={column.variant} label={`${column.title} status`} />
                            <span className="flex-1 text-sm text-gray-800">{column.title}</span>
                            {form.status === column.id && (
                              <svg className="w-4 h-4 text-gray-700 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                            )}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>

              {/* Responsáveis */}
              <Popover>
                <PopoverTrigger asChild>
                  <Pill
                    icon={<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>}
                    label={form.technician || "Responsáveis"}
                  />
                </PopoverTrigger>
                <PopoverContent className="w-60 p-3 rounded-lg" align="start">
                  <Label className="text-xs mb-2 block">Nome do Responsável</Label>
                  <div className="flex gap-2 mb-3">
                    <Input 
                      value={form.technician} 
                      onChange={e => setForm({...form, technician: e.target.value})} 
                      placeholder="Ex: Carlos" 
                      className="h-8 text-sm" 
                    />
                    <button
                      onClick={() => {
                        if (form.technician.trim() && !savedTechnicians.includes(form.technician.trim())) {
                          setSavedTechnicians([...savedTechnicians, form.technician.trim()]);
                        }
                      }}
                      className="h-8 w-8 flex items-center justify-center border border-gray-200 rounded-md bg-white text-gray-600 hover:bg-gray-50 hover:text-blue-600 transition-colors shadow-sm"
                      title="Salvar responsável"
                    >
                      <PlusIcon className="w-4 h-4" />
                    </button>
                  </div>
                  
                  {savedTechnicians.length > 0 && (
                    <div className="flex flex-col gap-1 border-t border-gray-100 pt-2">
                      <span className="text-[10px] uppercase font-semibold text-gray-400 mb-1 px-1">Salvos</span>
                      {savedTechnicians.map(tech => (
                        <div key={tech} className="flex items-center justify-between group px-2 py-1.5 hover:bg-gray-100 rounded-md cursor-pointer transition-colors" onClick={() => setForm({...form, technician: tech})}>
                          <span className="text-sm text-gray-700 flex-1">{tech}</span>
                          <button 
                            className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSavedTechnicians(savedTechnicians.filter(t => t !== tech));
                            }}
                            title="Remover"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </PopoverContent>
              </Popover>

              {/* Etiquetas */}
              <Popover open={isTagsOpen} onOpenChange={(open) => {
                setIsTagsOpen(open);
                if (!open) setTagViewMode('list');
              }}>
                <PopoverTrigger asChild>
                  <Pill
                    icon={<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>}
                    label={form.tags.length > 0 ? (form.tags.length === 1 ? form.tags[0] : `${form.tags.length} etiquetas`) : "Etiquetas"}
                  />
                </PopoverTrigger>
                <PopoverContent className="w-[280px] p-4 rounded-xl shadow-lg" align="start">
                  {tagViewMode === 'list' ? (
                    <div key="list" className="w-full">
                      <div className="flex items-center justify-center pb-3 border-b border-gray-100 mb-3 relative">
                        <span className="font-semibold text-sm text-gray-800">Etiquetas</span>
                        <button onClick={() => setIsTagsOpen(false)} className="absolute right-0 text-gray-400 hover:text-gray-700 hover:bg-gray-100 p-1 rounded-md transition-colors">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                      
                      <div style={{ position: 'relative', marginBottom: '12px' }}>
                        <svg 
                          style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', width: '16px', height: '16px', color: '#6b778c' }} 
                          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        <input 
                          value={newTagSearch} 
                          onChange={e => setNewTagSearch(e.target.value)} 
                          placeholder="Buscar etiquetas..." 
                          style={{ 
                            width: '100%', 
                            height: '36px', 
                            padding: '8px 12px 8px 32px', 
                            fontSize: '14px', 
                            lineHeight: '20px',
                            color: '#172b4d', 
                            backgroundColor: '#fafbfc', 
                            border: '2px solid #dfe1e6', 
                            borderRadius: '3px',
                            outline: 'none',
                            transition: 'background-color 0.2s ease-in-out, border-color 0.2s ease-in-out'
                          }}
                          onFocus={(e) => {
                            e.currentTarget.style.backgroundColor = '#fff';
                            e.currentTarget.style.borderColor = '#4c9aff';
                          }}
                          onBlur={(e) => {
                            e.currentTarget.style.backgroundColor = '#fafbfc';
                            e.currentTarget.style.borderColor = '#dfe1e6';
                          }}
                        />
                      </div>

                      <div className="mb-2 mt-1">
                        <span className="text-xs font-semibold text-gray-600">Etiquetas</span>
                      </div>

                      <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto pr-1">
                        {savedTags.length === 0 && (
                          <span className="text-xs text-gray-500 px-1 py-2 text-center">Nenhuma etiqueta encontrada. Digite para criar.</span>
                        )}
                        {savedTags.filter(t => t.name.toLowerCase().includes(newTagSearch.toLowerCase())).map((tag, i) => {
                          const isSelected = form.tags.includes(tag.name);
                          return (
                            <div key={tag.name} className="flex items-center gap-3 group">
                              <Checkbox 
                                checked={isSelected}
                                onCheckedChange={(checked) => {
                                  if (checked) setForm({...form, tags: [...form.tags, tag.name]});
                                  else setForm({...form, tags: form.tags.filter(t => t !== tag.name)});
                                }}
                              />
                              
                              <div 
                                className="flex-1 rounded-md px-3 py-1.5 cursor-pointer text-sm font-semibold text-slate-800 transition-opacity hover:opacity-80"
                                style={{ backgroundColor: tag.color }}
                                onClick={() => {
                                  if (isSelected) setForm({...form, tags: form.tags.filter(t => t !== tag.name)});
                                  else setForm({...form, tags: [...form.tags, tag.name]});
                                }}
                              >
                                <span className="drop-shadow-sm">{tag.name}</span>
                              </div>
                              
                              <button 
                                className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-md transition-colors shrink-0"
                                title="Editar etiqueta"
                                onClick={() => {
                                  setTagDraft({ name: tag.name, color: tag.color, originalName: tag.name });
                                  setTagViewMode('edit');
                                }}
                              >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <button
                          style={{
                            display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 8px', width: '100%',
                            fontSize: '12px', color: '#374151', backgroundColor: '#fff', border: '1px solid #e5e7eb',
                            borderRadius: '6px', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', cursor: 'pointer', transition: 'background-color 0.15s'
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#fff')}
                          onClick={() => {
                            setTagDraft({ 
                              name: newTagSearch.trim() || `Nova Etiqueta ${savedTags.length + 1}`, 
                              color: EXTENDED_TAG_COLORS[5] // default green
                            });
                            setTagViewMode('create');
                          }}
                        >
                          <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                          {newTagSearch.trim() ? `Criar etiqueta "${newTagSearch.trim()}"` : "Criar nova etiqueta"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key="edit" className="w-full">
                      {/* Create/Edit View */}
                      <div className="flex items-center justify-between pb-4 relative">
                        <button onClick={() => setTagViewMode('list')} className="text-gray-500 hover:bg-gray-100 p-1 rounded-md">
                          <ChevronLeftIcon className="w-5 h-5" />
                        </button>
                        <span className="font-semibold text-gray-700 absolute left-1/2 -translate-x-1/2">
                          {tagViewMode === 'create' ? 'Criar Etiqueta' : 'Editar Etiqueta'}
                        </span>
                        <button onClick={() => setIsTagsOpen(false)} className="text-gray-500 hover:bg-gray-100 p-1 rounded-md">
                          <XCircleIcon className="w-5 h-5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-center mb-6 mt-2">
                        <div 
                          className="h-8 rounded-full flex items-center px-4 shadow-sm border border-black/5 transition-all duration-300" 
                          style={{ backgroundColor: tagDraft.color || '#e5e7eb' }}
                        >
                          <span className="text-sm font-semibold text-slate-800">{tagDraft.name || 'Nova Etiqueta'}</span>
                        </div>
                      </div>

                      <div className="mb-4">
                        <Label className="text-xs mb-2 block font-semibold text-gray-700">Título</Label>
                        <Input 
                          value={tagDraft.name} 
                          onChange={e => setTagDraft({...tagDraft, name: e.target.value})} 
                          className="h-9 text-sm" 
                        />
                      </div>

                      <div className="mb-4">
                        <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4 block">Cor da Etiqueta</Label>
                        <div className="flex flex-col gap-4">
                          {/* Hue Slider */}
                          <div 
                            className="relative h-6 w-full rounded-lg overflow-hidden cursor-pointer shadow-sm border border-slate-200" 
                            style={{ background: 'linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)' }}
                            onPointerDown={(e) => {
                              const target = e.currentTarget;
                              const updateColor = (ev: React.PointerEvent | PointerEvent) => {
                                const rect = target.getBoundingClientRect();
                                const x = Math.max(0, Math.min(ev.clientX - rect.left, rect.width));
                                const hue = Math.round((x / rect.width) * 360);
                                
                                const hslToHex = (h: number, s: number, l: number) => {
                                  l /= 100;
                                  const a = s * Math.min(l, 1 - l) / 100;
                                  const f = (n: number) => {
                                    const k = (n + h / 30) % 12;
                                    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
                                    return Math.round(255 * color).toString(16).padStart(2, '0');
                                  };
                                  return `#${f(0)}${f(8)}${f(4)}`;
                                };
                                
                                setTagDraft(prev => ({...prev, color: hslToHex(hue, 100, 50)}));
                              };
                              updateColor(e);
                              
                              const handleMove = (ev: PointerEvent) => updateColor(ev);
                              const handleUp = () => {
                                window.removeEventListener('pointermove', handleMove);
                                window.removeEventListener('pointerup', handleUp);
                              };
                              window.addEventListener('pointermove', handleMove);
                              window.addEventListener('pointerup', handleUp);
                            }}
                          >
                            <div 
                              className="absolute top-0 bottom-0 w-2 bg-white border border-slate-400 shadow-sm rounded-sm -ml-1 pointer-events-none" 
                              style={{ 
                                left: `${(() => {
                                  const hex = tagDraft.color || '#e5e7eb';
                                  let r = 0, g = 0, b = 0;
                                  if (hex.length === 4) {
                                    r = parseInt(hex[1] + hex[1], 16); g = parseInt(hex[2] + hex[2], 16); b = parseInt(hex[3] + hex[3], 16);
                                  } else if (hex.length === 7) {
                                    r = parseInt(hex.substring(1, 3), 16); g = parseInt(hex.substring(3, 5), 16); b = parseInt(hex.substring(5, 7), 16);
                                  }
                                  r /= 255; g /= 255; b /= 255;
                                  const max = Math.max(r, g, b), min = Math.min(r, g, b);
                                  let h = 0;
                                  if (max !== min) {
                                    if (max === r) h = (60 * ((g - b) / (max - min)) + 360) % 360;
                                    else if (max === g) h = (60 * ((b - r) / (max - min)) + 120);
                                    else if (max === b) h = (60 * ((r - g) / (max - min)) + 240);
                                  }
                                  return (h / 360) * 100;
                                })()}%` 
                              }}
                            />
                          </div>
                        </div>
                      </div>

                      <div style={{display: 'flex', alignItems: 'center', gap: '8px', marginTop: '16px'}}>

                        <button 
                          onClick={() => {
                            if (!tagDraft.name.trim()) return;
                            
                            const newTags = [...savedTags];
                            const formTags = [...form.tags];
                            
                            if (tagViewMode === 'edit' && tagDraft.originalName) {
                              const idx = newTags.findIndex(t => t.name === tagDraft.originalName);
                              if (idx >= 0) newTags[idx] = { name: tagDraft.name.trim(), color: tagDraft.color };
                              
                              const formIdx = formTags.findIndex(t => t === tagDraft.originalName);
                              if (formIdx >= 0) formTags[formIdx] = tagDraft.name.trim();
                            } else {
                              if (!newTags.find(t => t.name.toLowerCase() === tagDraft.name.trim().toLowerCase())) {
                                newTags.push({ name: tagDraft.name.trim(), color: tagDraft.color });
                              }
                              if (!formTags.includes(tagDraft.name.trim())) {
                                formTags.push(tagDraft.name.trim());
                              }
                            }
                            
                            setSavedTags(newTags);
                            setForm({...form, tags: formTags});
                            setTagViewMode('list');
                          }}
                          style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px 8px', fontSize: '12px', fontWeight: 500, color: '#fff', backgroundColor: '#0066b2', border: 'none', borderRadius: '6px', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}
                          onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#1d4ed8')}
                          onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#0066b2')}
                        >
                          {tagViewMode === 'create' ? 'Criar' : 'Salvar'}
                        </button>

                        {tagViewMode === 'edit' && (
                          <button 
                            onClick={() => {
                              setSavedTags(savedTags.filter(t => t.name !== tagDraft.originalName));
                              setForm({...form, tags: form.tags.filter(t => t !== tagDraft.originalName)});
                              setTagViewMode('list');
                            }}
                            style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6px 8px', fontSize: '12px', fontWeight: 500, color: '#fff', backgroundColor: '#dc2626', border: 'none', borderRadius: '6px', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}
                            onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#b91c1c')}
                            onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#dc2626')}
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </PopoverContent>
              </Popover>

              {/* Data */}
              <Popover>
                <PopoverTrigger asChild>
                  <Pill
                    icon={<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>}
                    label={form.due_date ? formatDate(form.due_date).split(',')[0] : "Data"}
                  />
                </PopoverTrigger>
                <PopoverContent className="w-60 p-3 rounded-lg" align="start">
                  <Label className="text-xs mb-2 block">Agendamento</Label>
                  <Input type="datetime-local" value={form.scheduled_date} onChange={e => setForm({...form, scheduled_date: e.target.value})} className="h-8 text-sm mb-3" />
                  <Label className="text-xs mb-2 block">Vencimento (Prazo)</Label>
                  <Input type="datetime-local" value={form.due_date} onChange={e => setForm({...form, due_date: e.target.value})} className="h-8 text-sm" />
                </PopoverContent>
              </Popover>

              {/* Prioridade */}
              <Popover>
                <PopoverTrigger asChild>
                  <Pill
                    icon={<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>}
                    label={form.priority || "Prioridade"}
                  />
                </PopoverTrigger>
                <PopoverContent className="w-[160px] p-1 rounded-lg" align="start">
                  <div className="flex flex-col bg-white">
                    {['Baixa', 'Normal', 'Alta', 'Urgente'].map((prio) => (
                      <button
                        key={prio}
                        onClick={() => setForm({...form, priority: prio})}
                        className="flex items-center justify-between w-full px-2 py-1.5 text-sm text-gray-700 hover:bg-gray-100 rounded-md text-left"
                      >
                        <span>{prio}</span>
                        {form.priority === prio && <svg className="w-4 h-4 text-gray-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
                      </button>
                    ))}
                  </div>
                </PopoverContent>
              </Popover>

              {/* Outros */}
              <Pill
                icon={<svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>}
                label="Outros"
              />
            </div>

            {/* Footer */}
            <footer style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-end', padding: '16px 24px', borderTop: '1px solid #f3f4f6', gap: '16px'}}>
              <label style={{display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer'}}>
                <Switch id="create-more" />
                <span style={{fontSize: '12px', color: '#374151'}}>Criar mais</span>
              </label>
              <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
                <button
                  onClick={() => setIsCreateOpen(false)}
                  style={{padding: '4px 8px', fontSize: '12px', color: '#374151', backgroundColor: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#f9fafb')}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#fff')}
                >
                  Descartar
                </button>
                <button
                  onClick={create}
                  disabled={!form.product_sku.trim() || createTicket.isPending}
                  style={{padding: '4px 8px', fontSize: '12px', fontWeight: 500, color: '#fff', backgroundColor: '#0066b2', border: 'none', borderRadius: '6px', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)'}}
                  onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#1d4ed8')}
                  onMouseLeave={e => (e.currentTarget.style.backgroundColor = '#0066b2')}
                >
                  {createTicket.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" style={{display: 'inline'}} /> : null}
                  Salvar
                </button>
              </div>
            </footer>

          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
