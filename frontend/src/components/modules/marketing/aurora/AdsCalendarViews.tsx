"use client";

import { memo, useMemo, useState, type CSSProperties } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
} from "lucide-react";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import {
  marketplaceEvents,
  type MarketplaceEvent,
} from "@/data/marketplace-calendar";
import type { AdSpendWeeklyGrid } from "@/hooks/use-ads";
import {
  fmtMoney,
  getAdsChannelMeta,
  normalizeAdsChannel,
} from "./central-ads.types";
import styles from "./central-ads.module.css";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

type AdsChannelMeta = ReturnType<typeof getAdsChannelMeta>;

interface DayPlanItem {
  row: AdSpendWeeklyGrid;
  day: AdSpendWeeklyGrid["days"][number];
  meta: AdsChannelMeta;
  label: string;
  sku: string;
}

const MODAL_ACTIONS_STYLE: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 10,
  paddingTop: 16,
  borderTop:
    "1px solid var(--aurora-line, var(--line, var(--border, rgba(120, 110, 140, 0.18))))",
};

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function todayIso(): string {
  return isoDate(new Date());
}

function parseIso(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

function offsetIso(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}

function weekOf(iso: string): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    offsetIso(iso, index - ((parseIso(iso).getDay() + 6) % 7)),
  );
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function shortDate(iso: string): string {
  return parseIso(iso)
    .toLocaleDateString("pt-BR", { day: "numeric", month: "short" })
    .replace(" de ", " ")
    .replace(".", "");
}

function weekdayLong(iso: string, stripFeira = false): string {
  const label = parseIso(iso).toLocaleDateString("pt-BR", {
    weekday: "long",
  });
  return stripFeira ? label.replace("-feira", "") : label;
}

function relativeDayLabel(iso: string): string {
  const today = todayIso();
  if (iso === today) return "Hoje";
  const dayDiff = Math.round(
    (parseIso(iso).getTime() - parseIso(today).getTime()) / 86_400_000,
  );
  if (dayDiff === 1) return "Amanhã";
  if (dayDiff > 1) return `Em ${dayDiff} dias`;
  return shortDate(iso);
}

function ticketDateLabel(iso: string): string {
  const tomorrow = offsetIso(todayIso(), 1);
  if (iso === tomorrow) return "Amanhã";
  return shortDate(iso);
}

function eventName(event: MarketplaceEvent): string {
  return event.title
    .replace(" — data dupla", "")
    .replace(" — data a confirmar", "");
}

function eventChannelMetas(event: MarketplaceEvent): AdsChannelMeta[] {
  const seen = new Set<string>();
  const metas: AdsChannelMeta[] = [];
  for (const name of event.marketplaces) {
    const id = normalizeAdsChannel(name, name);
    if (seen.has(id)) continue;
    seen.add(id);
    metas.push(getAdsChannelMeta(id));
  }
  return metas;
}

const eventsByDate = (() => {
  const map = new Map<string, MarketplaceEvent[]>();
  for (const event of marketplaceEvents) {
    const current = map.get(event.date);
    if (current) current.push(event);
    else map.set(event.date, [event]);
  }
  return map;
})();

function GiftArt() {
  return (
    <svg
      className={styles.giftArt}
      viewBox="0 0 157 118"
      aria-hidden="true"
    >
      <g fill="#945acc">
        <path d="M22 18l2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM123 91l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" />
        <path d="M137 19l1 4 5 1-5 2-1 4-1-4-5-2 5-1Z" />
      </g>
      <g fill="none" strokeWidth="3" strokeLinecap="round">
        <path
          d="M12 66q12-4 12 3t9 2M113 28q-5-12 5-12t0-12"
          stroke="#f88f68"
        />
        <path
          d="M39 13l4 9 M139 70l-7 6M26 91l-4 6M146 38l-6 7"
          stroke="#be93ec"
        />
        <path d="M127 48l6-9M40 43l-8-3M63 13l-1-7" stroke="#ffad49" />
      </g>
      <g transform="rotate(-13 85 61)">
        <path fill="#a95d90" opacity=".18" d="M36 91l55-14 42 23-58 20Z" />
        <path fill="#fe8054" d="M46 52l40 11v46l-40-13Z" />
        <path fill="#d34859" d="M86 63l33-14v44l-33 16Z" />
        <path fill="#ffdb75" d="M59 57l12 2v45l-12-4Z" />
        <path fill="#ffad49" d="M99 56l9-3v46l-9 4Z" />
        <path
          fill="#933058"
          opacity=".29"
          d="M46 53l40 10 33-14v19L86 78 46 67Z"
        />
        <path fill="#fa675b" d="M42 45l44 12v15L42 59Z" />
        <path fill="#b5395d" d="M86 57l37-14v13L86 72Z" />
        <path fill="#ffab72" d="M42 45l37-13 44 11-37 14Z" />
        <path fill="#ffe193" d="M57 49l36-14 12 3-36 15v14l-12-3Z" />
        <path fill="#ffbd52" d="M56 40l12-4 43 11v14l-11 5V52Z" />
        <path
          fill="#ef8d32"
          d="M80 43C51 40 45 13 61 15q12 1 19 28M81 43q7-27 21-26 22 7-21 26"
        />
        <path
          fill="#ffdd73"
          fillRule="evenodd"
          d="M81 43C60 44 41 19 60 14Q75 10 81 43ZM75 38Q66 18 59 21Q52 26 75 38ZM80 43Q87 9 104 17Q121 28 80 43ZM87 36Q102 33 102 23Q94 19 87 36Z"
        />
        <path
          fill="#ffe697"
          d="M78 40Q62 38 56 46L68 45 70 51 83 44 97 51 98 46 111 45Q98 37 78 40Z"
        />
        <rect x="75" y="36" width="13" height="10" rx="4" fill="#ffb845" />
      </g>
    </svg>
  );
}

function ChannelMark({
  meta,
  circle = false,
  decorative = false,
}: {
  meta: AdsChannelMeta;
  circle?: boolean;
  decorative?: boolean;
}) {
  const className = [
    styles.marketMark,
    meta.darkBg ? styles.marketMarkDark : "",
    circle ? styles.marketMarkCircle : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span
      className={className}
      title={decorative ? undefined : meta.label}
      aria-hidden={decorative || undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={meta.logo} alt="" width={20} height={20} />
    </span>
  );
}

function ChannelStack({ event }: { event: MarketplaceEvent }) {
  const metas = eventChannelMetas(event);
  if (metas.length === 0) return null;
  const labels = metas.map((meta) => meta.label).join(", ");
  return (
    <span
      className={styles.adStores}
      title={labels}
      aria-label={`Lojas: ${labels}`}
      role="img"
    >
      {metas.map((meta) => (
        <ChannelMark key={meta.id} meta={meta} circle decorative />
      ))}
    </span>
  );
}

function staggerDelay(index: number, step = 0.045, max = 0.26): number {
  return Math.min(Math.max(index, 0) * step, max);
}

function EventTicket({
  event,
  onClick,
  motionIndex = 0,
}: {
  event: MarketplaceEvent;
  onClick?: () => void;
  motionIndex?: number;
}) {
  const reducedMotion = useReducedMotion();
  const cleanName = eventName(event);
  const double = event.title.includes("data dupla");
  const className = [
    styles.adTicket,
    cleanName.length > 10 ? styles.adTicketLong : "",
  ]
    .filter(Boolean)
    .join(" ");
  const content = (
    <>
      <span className={styles.ticketCopy}>
        <small>
          {ticketDateLabel(event.date)} · {weekdayLong(event.date, true)}
        </small>
        <b>
          {cleanName}
          {double ? <em>Data dupla</em> : null}
        </b>
        <ChannelStack event={event} />
      </span>
      <GiftArt />
      <span className={styles.ticketEdge}>
        <ChevronRight size={16} />
      </span>
    </>
  );
  const entry = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 0 },
      }
    : {
        initial: { opacity: 0, y: 12, scale: 0.985 },
        animate: { opacity: 1, y: 0, scale: 1 },
        transition: {
          duration: 0.42,
          ease: AURORA_EASE,
          delay: staggerDelay(motionIndex),
        },
      };

  if (!onClick) {
    return (
      <motion.div className={className} {...entry}>
        {content}
      </motion.div>
    );
  }

  return (
    <motion.button
      type="button"
      className={className}
      onClick={onClick}
      title={`Ver ${event.title}`}
      aria-label={`Ver ${event.title} em ${relativeDayLabel(event.date)}, ${weekdayLong(event.date)}`}
      aria-haspopup="dialog"
      {...entry}
      whileHover={
        reducedMotion
          ? undefined
          : { y: -2, transition: { duration: 0.2, ease: AURORA_EASE } }
      }
      whileTap={
        reducedMotion
          ? undefined
          : { scale: 0.985, transition: { duration: 0.12, ease: AURORA_EASE } }
      }
    >
      {content}
    </motion.button>
  );
}

function AgendaRow({
  event,
  onClick,
  motionIndex = 0,
}: {
  event: MarketplaceEvent;
  onClick: () => void;
  motionIndex?: number;
}) {
  const reducedMotion = useReducedMotion();
  const [day, month] = shortDate(event.date).split(" ");
  return (
    <motion.button
      type="button"
      className={styles.agendaRow}
      onClick={onClick}
      title={`Ver ${event.title}`}
      aria-label={`Ver ${event.title} em ${relativeDayLabel(event.date)}, ${weekdayLong(event.date)}`}
      aria-haspopup="dialog"
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : {
              duration: 0.36,
              ease: AURORA_EASE,
              delay: staggerDelay(motionIndex, 0.05, 0.3),
            }
      }
      whileHover={
        reducedMotion
          ? undefined
          : { x: 2, transition: { duration: 0.2, ease: AURORA_EASE } }
      }
      whileTap={
        reducedMotion
          ? undefined
          : { scale: 0.99, transition: { duration: 0.12, ease: AURORA_EASE } }
      }
    >
      <span className={styles.dayStamp}>
        <b>{day}</b>
        <small>{month}</small>
      </span>
      <span className={styles.agendaLabel}>
        <b>{event.title.replace(" — data dupla", " · Data dupla")}</b>
        <small>{capitalize(weekdayLong(event.date))}</small>
      </span>
      <span className={styles.push} />
      <ChannelStack event={event} />
      <ChevronRight size={14} />
    </motion.button>
  );
}

function EventPreviewDialog({
  event,
  onClose,
  onPlan,
  onOpenCalendar,
  auroraZoom,
}: {
  event: MarketplaceEvent | null;
  onClose: () => void;
  onPlan: (event: MarketplaceEvent) => void;
  onOpenCalendar?: (date: string) => void;
  auroraZoom?: number;
}) {
  const modalDayEvents = event
    ? (eventsByDate.get(event.date) ?? [event])
    : [];
  const reducedMotion = useReducedMotion();

  const previewContainer: Variants = {
    hidden: {},
    visible: {
      transition: reducedMotion
        ? {}
        : { staggerChildren: 0.045, delayChildren: 0.03 },
    },
  };
  const previewItem: Variants = {
    hidden: { opacity: 0, y: reducedMotion ? 0 : 8 },
    visible: {
      opacity: 1,
      y: 0,
      transition: reducedMotion
        ? { duration: 0 }
        : { duration: 0.3, ease: AURORA_EASE },
    },
  };

  const modalChannels = useMemo(() => {
    if (!event) return [];
    const dayEvents = eventsByDate.get(event.date) ?? [event];
    const seen = new Set<string>();
    const channels: AdsChannelMeta[] = [];
    for (const dayEvent of dayEvents) {
      for (const meta of eventChannelMetas(dayEvent)) {
        if (seen.has(meta.id)) continue;
        seen.add(meta.id);
        channels.push(meta);
      }
    }
    return channels;
  }, [event]);

  return (
    <Dialog
      open={event !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        overlayClassName="bg-[#1c1828]/35 backdrop-blur-[3px]"
        style={auroraZoom && auroraZoom !== 1 ? { zoom: auroraZoom } : undefined}
        className="max-w-[500px] gap-0 overflow-y-auto overscroll-contain rounded-[16px] border border-black/5 bg-white p-4 text-[#24212e] shadow-2xl shadow-black/20 outline-none dark:border-white/10 dark:bg-[#231f33] dark:text-white md:max-w-[500px] md:p-6"
      >
        <DialogDescription className="sr-only">
          Detalhes da data comercial, canais participantes e ações de
          planejamento.
        </DialogDescription>
        <div className="flex flex-col gap-[17px]">
          <div className="flex items-start justify-between gap-3">
            <DialogTitle asChild>
              <h3 className="text-[20px] font-semibold leading-none tracking-[-0.025em] text-[#24212e] dark:text-white">
                Calendário comercial
              </h3>
            </DialogTitle>
            <motion.button
              type="button"
              onClick={onClose}
              className="-mr-1 -mt-1 flex size-8 items-center justify-center rounded-full text-[#8b8794] transition-colors hover:bg-black/[0.05] hover:text-[#24212e] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#7753d9] dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
              aria-label="Fechar"
              whileTap={
                reducedMotion
                  ? undefined
                  : { scale: 0.9, transition: { duration: 0.12, ease: AURORA_EASE } }
              }
            >
              <X className="size-4" aria-hidden="true" />
            </motion.button>
          </div>

          {event ? (
            <motion.div
              key={event.date}
              className={styles.eventPreview}
              variants={previewContainer}
              initial="hidden"
              animate="visible"
            >
              <EventTicket
                event={event}
                onClick={onOpenCalendar ? () => onOpenCalendar(event.date) : undefined}
              />
              <motion.p variants={previewItem}>
                <time dateTime={event.date}>
                  {parseIso(event.date).toLocaleDateString("pt-BR", {
                    dateStyle: "full",
                  })}
                </time>
              </motion.p>
              {modalDayEvents.map((dayEvent, index) => (
                <motion.strong
                  key={`${dayEvent.date}-${index}`}
                  variants={previewItem}
                >
                  {dayEvent.title}
                </motion.strong>
              ))}
              <motion.div
                className={styles.eventChannels}
                role="list"
                aria-label="Canais participantes"
                variants={previewItem}
              >
                {modalChannels.map((meta) => (
                  <span key={meta.id} role="listitem">
                    <ChannelMark meta={meta} />
                    {meta.label}
                  </span>
                ))}
              </motion.div>
              <motion.div style={MODAL_ACTIONS_STYLE} variants={previewItem}>
                {onOpenCalendar ? (
                  <motion.button
                    type="button"
                    className={`${styles.plainButton} max-md:flex-1`}
                    onClick={() => onOpenCalendar(event.date)}
                    whileTap={
                      reducedMotion
                        ? undefined
                        : {
                            scale: 0.97,
                            transition: { duration: 0.12, ease: AURORA_EASE },
                          }
                    }
                  >
                    <CalendarDays size={16} /> Abrir calendário
                  </motion.button>
                ) : null}
                <span className={styles.push} />
                <motion.button
                  type="button"
                  className={`${styles.primaryButton} max-md:flex-1`}
                  onClick={() => onPlan(event)}
                  whileTap={
                    reducedMotion
                      ? undefined
                      : {
                          scale: 0.97,
                          transition: { duration: 0.12, ease: AURORA_EASE },
                        }
                  }
                >
                  <Plus size={15} /> Planejar campanha
                </motion.button>
              </motion.div>
            </motion.div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface AdsUpcomingPanelProps {
  onOpenCalendar: (initialDate?: string) => void;
  onPlanForEvent: (event: MarketplaceEvent) => void;
  auroraZoom?: number;
}

export const AdsUpcomingPanel = memo(function AdsUpcomingPanel({
  onOpenCalendar,
  onPlanForEvent,
  auroraZoom,
}: AdsUpcomingPanelProps) {
  const [modalEvent, setModalEvent] = useState<MarketplaceEvent | null>(null);
  const reducedMotion = useReducedMotion();

  const pool = useMemo(() => {
    const today = todayIso();
    const upcoming = marketplaceEvents.filter(
      (event) => event.date >= today,
    );
    return upcoming.length > 0 ? upcoming : marketplaceEvents;
  }, []);

  const featured = pool[0];
  const nextEvents = pool.slice(1, 3);

  function closeModalForCalendar(date: string) {
    setModalEvent(null);
    onOpenCalendar(date);
  }

  function handlePlanCampaign(event: MarketplaceEvent) {
    setModalEvent(null);
    onPlanForEvent(event);
  }

  return (
    <motion.section
      className={styles.coming}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: 0.4, ease: AURORA_EASE }
      }
    >
      <div className={styles.sectionHead}>
        <h2 className={styles.sectionTitle}>Próximas datas</h2>
        <span className={styles.push} />
        <motion.button
          type="button"
          className={styles.linkAction}
          onClick={() => onOpenCalendar()}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.97, transition: { duration: 0.12, ease: AURORA_EASE } }
          }
        >
          Ver calendário <ArrowUpRight size={15} />
        </motion.button>
      </div>

      {featured ? (
        <div className={styles.adAgenda}>
          <EventTicket
            event={featured}
            onClick={() => setModalEvent(featured)}
            motionIndex={0}
          />
          {nextEvents.map((event, index) => (
            <AgendaRow
              key={`${event.date}-${event.title}`}
              event={event}
              motionIndex={index + 1}
              onClick={() => setModalEvent(event)}
            />
          ))}
        </div>
      ) : (
        <p className={styles.subtle}>Sem datas cadastradas.</p>
      )}

      <EventPreviewDialog
        event={modalEvent}
        onClose={() => setModalEvent(null)}
        onPlan={handlePlanCampaign}
        onOpenCalendar={closeModalForCalendar}
        auroraZoom={auroraZoom}
      />
    </motion.section>
  );
});

export interface AdsCommercialCalendarProps {
  initialDate?: string | null;
  performanceGrid: AdSpendWeeklyGrid[];
  onPlanForDate: (isoDate: string, event?: MarketplaceEvent) => void;
  onSelectCampaignSku?: (sku: string) => void;
  auroraZoom?: number;
}

const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export const AdsCommercialCalendar = memo(function AdsCommercialCalendar({
  initialDate,
  performanceGrid,
  onPlanForDate,
  onSelectCampaignSku,
  auroraZoom,
}: AdsCommercialCalendarProps) {
  const today = useMemo(() => todayIso(), []);
  const startDate = initialDate || today;

  return (
    <CommercialCalendarBody
      key={startDate}
      startDate={startDate}
      today={today}
      performanceGrid={performanceGrid}
      onPlanForDate={onPlanForDate}
      onSelectCampaignSku={onSelectCampaignSku}
      auroraZoom={auroraZoom}
    />
  );
});

interface CommercialCalendarBodyProps {
  startDate: string;
  today: string;
  performanceGrid: AdSpendWeeklyGrid[];
  onPlanForDate: (isoDate: string, event?: MarketplaceEvent) => void;
  onSelectCampaignSku?: (sku: string) => void;
  auroraZoom?: number;
}

function CommercialCalendarBody({
  startDate,
  today,
  performanceGrid,
  onPlanForDate,
  onSelectCampaignSku,
  auroraZoom,
}: CommercialCalendarBodyProps) {
  const [selectedDay, setSelectedDay] = useState(startDate);
  const [viewMonth, setViewMonth] = useState(startDate.slice(0, 7));
  const [previewEvent, setPreviewEvent] = useState<MarketplaceEvent | null>(null);
  const reducedMotion = useReducedMotion();

  function selectDay(date: string) {
    setSelectedDay(date);
    setViewMonth(date.slice(0, 7));
  }

  function shiftMonth(direction: number) {
    const date = parseIso(`${viewMonth}-01`);
    date.setMonth(date.getMonth() + direction);
    const nextMonth = isoDate(date).slice(0, 7);
    const eventInMonth = marketplaceEvents.find((event) =>
      event.date.startsWith(nextMonth),
    );
    selectDay(eventInMonth?.date ?? isoDate(date));
  }

  const firstDayOfMonth = `${viewMonth}-01`;
  const monthDate = parseIso(firstDayOfMonth);
  const monthTitle = capitalize(
    monthDate.toLocaleDateString("pt-BR", {
      month: "long",
      year: "numeric",
    }),
  );

  const dates = useMemo(() => {
    const first = `${viewMonth}-01`;
    const month = parseIso(first);
    const start = weekOf(first)[0];
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const offset = (month.getDay() + 6) % 7;
    const count = Math.ceil((last.getDate() + offset) / 7) * 7;
    return Array.from({ length: count }, (_, index) =>
      offsetIso(start, index),
    );
  }, [viewMonth]);

  const planCountByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of performanceGrid) {
      const seenDates = new Set<string>();
      for (const day of row.days ?? []) {
        if (seenDates.has(day.date)) continue;
        if ((day.budget ?? 0) > 0 || (day.spent ?? 0) > 0) {
          seenDates.add(day.date);
          counts.set(day.date, (counts.get(day.date) ?? 0) + 1);
        }
      }
    }
    return counts;
  }, [performanceGrid]);

  const dayEvents = eventsByDate.get(selectedDay) ?? [];

  const dayPlans = useMemo<DayPlanItem[]>(() => {
    const items: DayPlanItem[] = [];
    for (const row of performanceGrid) {
      const day = (row.days ?? []).find(
        (entry) =>
          entry.date === selectedDay &&
          ((entry.budget ?? 0) > 0 || (entry.spent ?? 0) > 0),
      );
      if (!day) continue;
      const meta = getAdsChannelMeta(
        normalizeAdsChannel(row.channel, row.marketplace ?? null),
      );
      const label =
        row.product_name?.trim() ||
        row.product_sku ||
        row.group_code ||
        meta.label;
      items.push({
        row,
        day,
        meta,
        label,
        sku: row.product_sku || row.group_code || "",
      });
    }
    return items;
  }, [performanceGrid, selectedDay]);

  const nextEvents = useMemo(
    () =>
      marketplaceEvents
        .filter((event) => event.date > selectedDay)
        .slice(0, 3),
    [selectedDay],
  );

  const selectedDayLabel = parseIso(selectedDay).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
  });

  return (
    <motion.div
      className={styles.calendarLayout}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: 0.42, ease: AURORA_EASE }
      }
    >
      <div className={styles.monthFrame}>
        <div className={styles.sectionHead}>
          <motion.h2
            key={viewMonth}
            className={styles.sectionTitle}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.32, ease: AURORA_EASE }
            }
          >
            {monthTitle}
          </motion.h2>
          <span className={styles.push} />
          <motion.button
            type="button"
            className={styles.plainButton}
            onClick={() => selectDay(today)}
            title="Ir para o mês atual e selecionar hoje"
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.96, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            Hoje
          </motion.button>
          <motion.button
            type="button"
            className={styles.squareButton}
            onClick={() => shiftMonth(-1)}
            aria-label="Mês anterior"
            title="Mês anterior"
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.9, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            <ChevronLeft size={16} />
          </motion.button>
          <motion.button
            type="button"
            className={styles.squareButton}
            onClick={() => shiftMonth(1)}
            aria-label="Próximo mês"
            title="Próximo mês"
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.9, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            <ChevronRight size={16} />
          </motion.button>
        </div>

        <div className={styles.monthGrid}>
          {WEEKDAYS.map((weekday) => (
            <small key={weekday} className={styles.weekdayHead}>
              {weekday}
            </small>
          ))}
          {dates.map((date, index) => {
            const cellEvents = eventsByDate.get(date) ?? [];
            const planCount = planCountByDate.get(date) ?? 0;
            const weekday = parseIso(date).getDay();
            const weekend = weekday === 0 || weekday === 6;
            const faded = date.slice(0, 7) !== viewMonth;
            const longDate = parseIso(date).toLocaleDateString("pt-BR", {
              dateStyle: "long",
            });
            const className = [
              styles.adDay,
              date === selectedDay ? styles.adDaySelected : "",
              date === today ? styles.adDayToday : "",
              weekend ? styles.adDayWeekend : "",
              faded ? styles.adDayFaded : "",
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <motion.button
                key={`${viewMonth}-${date}`}
                type="button"
                className={className}
                onClick={() => selectDay(date)}
                title={longDate}
                aria-label={`${longDate}${date === today ? " (hoje)" : ""}${cellEvents.length > 0 ? `: ${cellEvents.map((event) => eventName(event)).join(", ")}` : ""}`}
                aria-pressed={date === selectedDay}
                aria-current={date === today ? "date" : undefined}
                initial={
                  reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.3,
                        ease: AURORA_EASE,
                        delay: Math.min(index * 0.012, 0.18),
                      }
                }
                whileTap={
                  reducedMotion
                    ? undefined
                    : { scale: 0.96, transition: { duration: 0.1, ease: AURORA_EASE } }
                }
              >
                <b>{Number(date.slice(-2))}</b>
                {cellEvents.map((event, eventIndex) => (
                  <span
                    key={`${date}-event-${eventIndex}`}
                    className={styles.eventPill}
                  >
                    {eventName(event)}
                  </span>
                ))}
                {planCount > 0 ? (
                  <span className={styles.planPill}>
                    {planCount} {planCount === 1 ? "plano" : "planos"}
                  </span>
                ) : null}
              </motion.button>
            );
          })}
        </div>

        <div className={styles.calendarKey}>
          <span>Eventos</span>
          <span>Campanhas planejadas</span>
        </div>
      </div>

      <aside className={styles.dayFocus}>
        <div className={styles.sectionHead}>
          <motion.h2
            key={selectedDay}
            className={styles.sectionTitle}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.3, ease: AURORA_EASE }
            }
          >
            {selectedDayLabel}
          </motion.h2>
          <span className={styles.push} />
          <motion.button
            type="button"
            className={styles.linkAction}
            onClick={() => onPlanForDate(selectedDay, dayEvents[0])}
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.96, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            <Plus size={15} /> Planejar
          </motion.button>
        </div>

        {dayEvents.map((event, index) => (
          <EventTicket
            key={`${selectedDay}-${event.date}-${index}`}
            event={event}
            motionIndex={index}
            onClick={() => setPreviewEvent(event)}
          />
        ))}

        {dayPlans.map((plan, index) => {
          const planValue = fmtMoney(plan.day.budget || plan.day.spent || 0);
          const planTitle = plan.row.product_name
            ? `${plan.row.product_name}${plan.sku ? ` · ${plan.sku}` : ""}`
            : plan.sku || plan.label;
          return (
            <motion.button
              key={`${selectedDay}-${plan.sku}-${plan.row.channel}-${index}`}
              type="button"
              className={styles.scheduledRow}
              onClick={() => {
                if (plan.sku) onSelectCampaignSku?.(plan.sku);
              }}
              title={`Abrir detalhe de ${planTitle} · ${planValue}`}
              aria-label={`Abrir detalhe de ${plan.label}${plan.sku ? ` (${plan.sku})` : ""}, ${planValue}`}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.32,
                      ease: AURORA_EASE,
                      delay: staggerDelay(dayEvents.length + index, 0.04, 0.22),
                    }
              }
              whileHover={
                reducedMotion
                  ? undefined
                  : { x: 2, transition: { duration: 0.18, ease: AURORA_EASE } }
              }
              whileTap={
                reducedMotion
                  ? undefined
                  : { scale: 0.99, transition: { duration: 0.12, ease: AURORA_EASE } }
              }
            >
              <ChannelMark meta={plan.meta} />
              <span>{plan.label}</span>
              <b className="tabular-nums">{planValue}</b>
            </motion.button>
          );
        })}

        {dayPlans.length === 0 && dayEvents.length === 0 ? (
          <motion.p
            key={`empty-${selectedDay}`}
            className={styles.subtle}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.3, ease: AURORA_EASE }
            }
          >
            Dia livre para novas campanhas.
          </motion.p>
        ) : null}

        <div className={styles.upNext}>
          <h3>Próximas datas</h3>
          {nextEvents.length > 0 ? (
            nextEvents.map((event, index) => (
              <AgendaRow
                key={`${event.date}-${event.title}`}
                event={event}
                motionIndex={index}
                onClick={() => {
                  selectDay(event.date);
                  setPreviewEvent(event);
                }}
              />
            ))
          ) : (
            <p className={styles.subtle}>Sem outras datas cadastradas.</p>
          )}
        </div>
      </aside>

      <EventPreviewDialog
        event={previewEvent}
        onClose={() => setPreviewEvent(null)}
        onPlan={(event) => {
          setPreviewEvent(null);
          onPlanForDate(event.date, event);
        }}
        auroraZoom={auroraZoom}
      />
    </motion.div>
  );
}
