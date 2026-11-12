"use client";

import { Input } from "@/components/ui/input"
import { BareButton } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  ExternalLink,
  Gauge,
  HeartPulse,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { PERMISSIONS } from "@/config/permissions";
import {
  flattenNavigationItems,
  NAVIGATION_GROUPS,
} from "@/config/navigation";
import { useRBAC } from "@/hooks/useRBAC";
import { cn } from "@/lib/utils";
import api from "@/services/api";
import { useUserContext } from "@/context/UserContext";

type HealthStatus = "healthy" | "warning" | "critical" | "unknown";

type RouteTarget = {
  id: string;
  label: string;
  href: string;
  area: string;
};

type ProbeSample = {
  checkedAt: number;
  durationMs: number;
  ok: boolean;
  statusCode: number | null;
};

type BackendSample = ProbeSample & {
  processTimeMs: number | null;
};

type BackendRouteMetric = {
  method: string;
  path: string;
  samples: number;
  errors: number;
  client_errors: number;
  error_rate: number;
  p50_ms: number | null;
  p95_ms: number | null;
  last_status: number;
  last_seen: string;
};

type BackendOverview = {
  generated_at: string;
  window_seconds: number;
  sample_limit_per_route: number;
  scope: string;
  storage: string;
  sampled_requests: number;
  sampled_errors: number;
  sampled_client_errors: number;
  routes: BackendRouteMetric[];
};

type StatusFilter = "all" | "attention" | "healthy";
type RefreshInterval = 0 | 60_000 | 300_000;

const SAMPLE_LIMIT = 24;
const PROBE_CONCURRENCY = 4;
const PROBE_TIMEOUT_MS = 8_000;

const STATUS_META: Record<
  HealthStatus,
  { label: string; text: string; dot: string; background: string }
> = {
  healthy: {
    label: "Saudável",
    text: "text-emerald-300",
    dot: "bg-emerald-400",
    background: "bg-emerald-400/10 border-emerald-400/20",
  },
  warning: {
    label: "Atenção",
    text: "text-amber-300",
    dot: "bg-amber-400",
    background: "bg-amber-400/10 border-amber-400/20",
  },
  critical: {
    label: "Crítico",
    text: "text-rose-300",
    dot: "bg-rose-400",
    background: "bg-rose-400/10 border-rose-400/20",
  },
  unknown: {
    label: "Sem amostra",
    text: "text-zinc-400",
    dot: "bg-zinc-500",
    background: "bg-zinc-500/10 border-zinc-500/20",
  },
};

function areaFromHref(href: string): string {
  if (href.startsWith("/tarefas") || href.startsWith("/widget")) return "Trabalho";
  if (href.startsWith("/vendas")) return "Comercial";
  if (href.startsWith("/marketing")) return "Marketing";
  if (href.startsWith("/compras")) return "Suprimentos";
  if (href.startsWith("/financeiro")) return "Financeiro";
  if (href.startsWith("/configuracoes")) return "Administração";
  return "Geral";
}

const MONITORED_ROUTES: RouteTarget[] = (() => {
  const seen = new Set<string>();
  const routes: RouteTarget[] = [];

  for (const item of flattenNavigationItems(NAVIGATION_GROUPS)) {
    if (!item.href || !item.href.startsWith("/") || item.href.startsWith("/technical")) {
      continue;
    }

    const normalizedHref = item.href;
    if (seen.has(normalizedHref)) continue;
    seen.add(normalizedHref);
    routes.push({
      id: item.id ?? normalizedHref,
      label: item.label,
      href: normalizedHref,
      area: areaFromHref(normalizedHref),
    });
  }

  return routes;
})();

function statusFromSample(sample?: ProbeSample): HealthStatus {
  if (!sample) return "unknown";
  if (!sample.ok || sample.durationMs >= 2_500) return "critical";
  if (sample.durationMs >= 1_200) return "warning";
  return "healthy";
}

function percentile(values: number[], fraction: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1);
  return sorted[Math.max(0, index)];
}

function formatDuration(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

function formatClock(timestamp: number | null | undefined): string {
  if (!timestamp) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(timestamp);
}

function formatIsoClock(timestamp: string | null | undefined): string {
  if (!timestamp) return "—";
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) ? formatClock(parsed) : "—";
}

async function probeRoute(target: RouteTarget): Promise<ProbeSample> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const startedAt = performance.now();

  try {
    const response = await fetch(target.href, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { "X-Pareto-Synthetic-Probe": "technical-console" },
      signal: controller.signal,
    });
    const durationMs = performance.now() - startedAt;
    if (response.body) {
      await response.body.cancel().catch(() => undefined);
    }
    return {
      checkedAt: Date.now(),
      durationMs,
      ok: response.ok,
      statusCode: response.status,
    };
  } catch {
    return {
      checkedAt: Date.now(),
      durationMs: performance.now() - startedAt,
      ok: false,
      statusCode: null,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function probeBackend(): Promise<BackendSample> {
  const startedAt = performance.now();
  try {
    const response = await api.get("/health", {
      timeout: PROBE_TIMEOUT_MS,
      validateStatus: () => true,
    });
    const processTime = Number(response.headers["x-process-time"]);
    return {
      checkedAt: Date.now(),
      durationMs: performance.now() - startedAt,
      ok: response.status === 200 && response.data?.status === "ok",
      statusCode: response.status,
      processTimeMs: Number.isFinite(processTime) ? processTime * 1_000 : null,
    };
  } catch {
    return {
      checkedAt: Date.now(),
      durationMs: performance.now() - startedAt,
      ok: false,
      statusCode: null,
      processTimeMs: null,
    };
  }
}

async function fetchBackendOverview(): Promise<BackendOverview | null> {
  try {
    const response = await api.get<BackendOverview>("/observability/overview", {
      timeout: PROBE_TIMEOUT_MS,
      validateStatus: () => true,
    });
    return response.status === 200 ? response.data : null;
  } catch {
    return null;
  }
}

function Sparkline({
  values,
  status,
  className,
}: {
  values: number[];
  status: HealthStatus;
  className?: string;
}) {
  if (values.length === 0) {
    return <div className={cn("h-8 rounded bg-white/[0.025]", className)} />;
  }

  const width = 120;
  const height = 32;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const range = Math.max(1, maximum - minimum);
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width;
      const y = height - 4 - ((value - minimum) / range) * (height - 8);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
  const color =
    status === "critical"
      ? "#fb7185"
      : status === "warning"
        ? "#fbbf24"
        : "#5eead4";

  return (
    <svg
      aria-label={`Histórico de ${values.length} amostras`}
      className={cn("h-8 w-[120px]", className)}
      role="img"
      viewBox={`0 0 ${width} ${height}`}
    >
      <path d={`M0 ${height - 1} H${width}`} stroke="rgba(255,255,255,.05)" />
      <polyline
        fill="none"
        points={points}
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.75"
      />
    </svg>
  );
}

function MetricCard({
  label,
  value,
  detail,
  status,
  values,
  icon: Icon,
}: {
  label: string;
  value: string;
  detail: string;
  status: HealthStatus;
  values?: number[];
  icon: typeof Activity;
}) {
  const meta = STATUS_META[status];
  return (
    <section className="min-w-[220px] flex-1 border-r border-white/[0.07] bg-[#11141a] px-4 py-3 last:border-r-0">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
          <Icon className="size-3.5" />
          {label}
        </div>
        <span className={cn("size-1.5 rounded-full", meta.dot)} />
      </div>
      <div className="mt-2 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-xl font-medium tracking-tight text-zinc-100">{value}</p>
          <p className="mt-0.5 truncate text-[11px] text-zinc-500">{detail}</p>
        </div>
        {values ? <Sparkline className="shrink-0 opacity-80" status={status} values={values} /> : null}
      </div>
    </section>
  );
}

function AccessDenied() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#090b0f] p-6 text-zinc-100">
      <section className="w-full max-w-md rounded-xl border border-white/10 bg-[#12151b] p-6 shadow-2xl">
        <div className="flex size-10 items-center justify-center rounded-lg border border-amber-400/20 bg-amber-400/10 text-amber-300">
          <ShieldCheck className="size-5" />
        </div>
        <h1 className="mt-5 text-lg font-semibold">Central Técnica restrita</h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          Esta superfície exige a permissão Sistema / Observabilidade. O bloqueio é intencional porque os sinais técnicos podem revelar detalhes da aplicação.
        </p>
        <Link
          className="mt-6 inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-100 px-3 text-xs font-medium text-zinc-950 hover:bg-white"
          href="/home"
        >
          <ArrowLeft className="size-3.5" />
          Voltar ao Pareto
        </Link>
      </section>
    </main>
  );
}

export function TechnicalConsole() {
  const { currentUser, isLoading, activeCompany } = useUserContext();
  const { hasPermission } = useRBAC();
  const [samples, setSamples] = useState<Record<string, ProbeSample[]>>({});
  const [backendSamples, setBackendSamples] = useState<BackendSample[]>([]);
  const [backendOverview, setBackendOverview] = useState<BackendOverview | null>(null);
  const [selectedId, setSelectedId] = useState(MONITORED_ROUTES[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [refreshInterval, setRefreshInterval] = useState<RefreshInterval>(300_000);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const scanGeneration = useRef(0);

  const canAccess = Boolean(
    currentUser &&
      (currentUser.is_superuser || hasPermission(PERMISSIONS.PAGE_SYSTEM_OBSERVABILITY)),
  );

  const runScan = useCallback(async () => {
    const generation = ++scanGeneration.current;
    setIsScanning(true);
    setScanProgress(0);

    const backendPromise = probeBackend();
    const backendOverviewPromise = fetchBackendOverview();
    const results: Array<{ target: RouteTarget; sample: ProbeSample }> = [];
    let cursor = 0;

    async function worker() {
      while (cursor < MONITORED_ROUTES.length) {
        const currentIndex = cursor;
        cursor += 1;
        const target = MONITORED_ROUTES[currentIndex];
        const sample = await probeRoute(target);
        results.push({ target, sample });
        if (generation === scanGeneration.current) {
          setScanProgress((current) => current + 1);
        }
      }
    }

    const workerCount = Math.min(PROBE_CONCURRENCY, MONITORED_ROUTES.length);
    const workers = Array.from({ length: workerCount }, () => worker());
    await Promise.all(workers);
    const [backend, nextBackendOverview] = await Promise.all([
      backendPromise,
      backendOverviewPromise,
    ]);

    if (generation !== scanGeneration.current) return;

    setBackendSamples((current) => [...current, backend].slice(-SAMPLE_LIMIT));
    setBackendOverview(nextBackendOverview);
    setSamples((current) => {
      const next = { ...current };
      for (const result of results) {
        next[result.target.id] = [
          ...(next[result.target.id] ?? []),
          result.sample,
        ].slice(-SAMPLE_LIMIT);
      }
      return next;
    });
    setIsScanning(false);
  }, []);

  useEffect(() => {
    if (!canAccess) return;
    const initialScan = window.setTimeout(() => void runScan(), 0);
    return () => {
      window.clearTimeout(initialScan);
      scanGeneration.current += 1;
    };
  }, [canAccess, runScan]);

  useEffect(() => {
    if (!canAccess || refreshInterval === 0) return;
    const interval = window.setInterval(() => void runScan(), refreshInterval);
    return () => window.clearInterval(interval);
  }, [canAccess, refreshInterval, runScan]);

  const routeRows = useMemo(
    () =>
      MONITORED_ROUTES.map((target) => {
        const history = samples[target.id] ?? [];
        const latest = history.at(-1);
        const status = statusFromSample(latest);
        const durations = history.map((sample) => sample.durationMs);
        const failed = history.filter((sample) => !sample.ok).length;
        return {
          ...target,
          history,
          latest,
          status,
          durations,
          errorRate: history.length ? (failed / history.length) * 100 : null,
          p50: percentile(durations, 0.5),
          p95: percentile(durations, 0.95),
        };
      }),
    [samples],
  );

  const visibleRows = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("pt-BR");
    return routeRows.filter((row) => {
      const matchesSearch =
        !normalizedSearch ||
        `${row.label} ${row.href} ${row.area}`.toLocaleLowerCase("pt-BR").includes(normalizedSearch);
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "attention" && ["warning", "critical"].includes(row.status)) ||
        (statusFilter === "healthy" && row.status === "healthy");
      return matchesSearch && matchesStatus;
    });
  }, [routeRows, search, statusFilter]);

  const selected = routeRows.find((row) => row.id === selectedId) ?? routeRows[0];
  const latestBackend = backendSamples.at(-1);
  const backendStatus = statusFromSample(latestBackend);
  const backendOverviewStatus: HealthStatus = !backendOverview
    ? "unknown"
    : backendOverview.sampled_errors > 0
      ? "critical"
      : backendOverview.routes.some((route) => (route.p95_ms ?? 0) >= 2_500)
        ? "warning"
        : "healthy";
  const sampledRows = routeRows.filter((row) => row.latest);
  const healthyRows = sampledRows.filter((row) => row.status === "healthy");
  const criticalRows = sampledRows.filter((row) => row.status === "critical");
  const warningRows = sampledRows.filter((row) => row.status === "warning");
  const latestDurations = sampledRows
    .map((row) => row.latest?.durationMs)
    .filter((value): value is number => value !== undefined);
  const medianLatency = percentile(latestDurations, 0.5);
  const overallStatus: HealthStatus =
    backendStatus === "critical" ||
    backendOverviewStatus === "critical" ||
    criticalRows.length > 0
      ? "critical"
      : backendStatus === "warning" ||
          backendOverviewStatus === "warning" ||
          warningRows.length > 0
        ? "warning"
        : sampledRows.length === 0
          ? "unknown"
          : "healthy";

  if (isLoading) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#090b0f] text-zinc-400">
        <Spinner size="md" variant="muted" />
        <span className="ml-2 text-sm">Validando acesso técnico…</span>
      </main>
    );
  }

  if (!canAccess) return <AccessDenied />;

  return (
    <main className="min-h-dvh bg-[#090b0f] text-zinc-200 selection:bg-teal-300/20">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0c0f14]/95 backdrop-blur-xl">
        <div className="flex min-h-14 items-center gap-3 px-4 sm:px-6">
          <Link
            aria-label="Voltar ao Pareto"
            className="flex size-8 items-center justify-center rounded-md border border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-100"
            href="/home"
          >
            <ArrowLeft className="size-3.5" />
          </Link>
          <div className="flex size-8 items-center justify-center rounded-md bg-teal-300/10 text-teal-300">
            <HeartPulse className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold text-zinc-100">Central Técnica</h1>
              <span className="hidden rounded border border-teal-300/20 bg-teal-300/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-teal-300 sm:inline">
                Preview
              </span>
            </div>
            <p className="truncate text-[10px] text-zinc-500">
              {activeCompany?.name ?? activeCompany?.trading_name ?? "Pareto 2.0"} · observabilidade isolada
            </p>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-md border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[10px] text-zinc-500 lg:flex">
              <span className={cn("size-1.5 rounded-full", STATUS_META[overallStatus].dot)} />
              Estado geral: <strong className={STATUS_META[overallStatus].text}>{STATUS_META[overallStatus].label}</strong>
            </div>
            <Select
              value={String(refreshInterval)}
              onValueChange={(value) => setRefreshInterval(Number(value) as RefreshInterval)}
            >
              <SelectTrigger
                id="technical-refresh-interval"
                aria-label="Intervalo de atualização"
                size="sm"
                className="h-8 w-[96px] border-white/10 bg-[#11141a] text-[11px] text-zinc-300 focus-visible:border-teal-300/40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-white/10 bg-[#11141a] text-zinc-200">
                <SelectItem value="0" className="text-xs">Manual</SelectItem>
                <SelectItem value="60000" className="text-xs">1 min</SelectItem>
                <SelectItem value="300000" className="text-xs">5 min</SelectItem>
              </SelectContent>
            </Select>
            <BareButton
              className="inline-flex h-8 items-center gap-2 rounded-md border border-white/10 bg-white/[0.04] px-3 text-[11px] font-medium text-zinc-300 hover:bg-white/[0.08] disabled:cursor-wait disabled:opacity-60"
              disabled={isScanning}
              onClick={() => void runScan()}
              type="button"
            >
              <RefreshCw className={cn("size-3.5", isScanning && "animate-spin")} />
              <span className="hidden sm:inline">{isScanning ? `Verificando ${scanProgress}/${MONITORED_ROUTES.length}` : "Verificar agora"}</span>
            </BareButton>
          </div>
        </div>
      </header>

      <div className="overflow-x-auto border-b border-white/[0.08]">
        <div className="flex min-w-max">
          <MetricCard
            detail={latestBackend ? `HTTP ${latestBackend.statusCode ?? "—"} · app ${formatDuration(latestBackend.processTimeMs)}` : "Verificando endpoint público"}
            icon={Server}
            label="Backend API"
            status={backendStatus}
            value={formatDuration(latestBackend?.durationMs)}
            values={backendSamples.map((sample) => sample.durationMs)}
          />
          <MetricCard
            detail={`${sampledRows.length} de ${routeRows.length} rotas verificadas`}
            icon={CheckCircle2}
            label="Páginas saudáveis"
            status={criticalRows.length ? "critical" : warningRows.length ? "warning" : sampledRows.length ? "healthy" : "unknown"}
            value={sampledRows.length ? `${healthyRows.length}/${sampledRows.length}` : "—"}
          />
          <MetricCard
            detail="TTFB sintético desta sessão"
            icon={Gauge}
            label="Latência mediana"
            status={medianLatency === null ? "unknown" : medianLatency >= 2_500 ? "critical" : medianLatency >= 1_200 ? "warning" : "healthy"}
            value={formatDuration(medianLatency)}
            values={latestDurations}
          />
          <MetricCard
            detail={criticalRows.length ? "Exigem investigação" : "Nenhuma falha na última amostra"}
            icon={TriangleAlert}
            label="Rotas críticas"
            status={criticalRows.length ? "critical" : sampledRows.length ? "healthy" : "unknown"}
            value={sampledRows.length ? String(criticalRows.length) : "—"}
          />
          <MetricCard
            detail={backendOverview ? "HTTP + API agregada · RUM pendente" : "HTTP ativo · API agregada indisponível"}
            icon={Activity}
            label="Cobertura técnica"
            status={backendOverview ? "warning" : sampledRows.length ? "warning" : "unknown"}
            value={`${backendOverview ? 2 : 1}/3 fontes`}
          />
        </div>
      </div>

      <section className="border-b border-white/[0.08] bg-[#0e1117]">
        <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-6">
          <SegmentedControl<StatusFilter>
            size="xs"
            aria-label="Filtrar rotas por status"
            value={statusFilter}
            onChange={setStatusFilter}
            className="border border-white/[0.07] bg-[#090b0f] text-zinc-500 shadow-none dark:bg-[#090b0f]"
            itemClassName="px-2.5 text-[11px]"
            items={[
              { id: "all", label: "Todas", selectedClassName: "text-zinc-100 dark:text-zinc-100", indicatorClassName: "bg-white/[0.09] ring-white/[0.08] shadow-none dark:bg-white/[0.09] dark:ring-white/[0.08]" },
              { id: "attention", label: "Atenção", selectedClassName: "text-zinc-100 dark:text-zinc-100", indicatorClassName: "bg-white/[0.09] ring-white/[0.08] shadow-none dark:bg-white/[0.09] dark:ring-white/[0.08]" },
              { id: "healthy", label: "Saudáveis", selectedClassName: "text-zinc-100 dark:text-zinc-100", indicatorClassName: "bg-white/[0.09] ring-white/[0.08] shadow-none dark:bg-white/[0.09] dark:ring-white/[0.08]" },
            ]}
          />
          <div className="relative sm:ml-auto sm:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-zinc-600" />
            <label className="sr-only" htmlFor="technical-route-search">Buscar página</label>
            <Input
              className="h-9 w-full rounded-md border border-white/[0.08] bg-[#090b0f] pl-8 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-teal-300/30 focus:outline-none"
              id="technical-route-search"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar página, rota ou área…"
              type="search"
              value={search}
            />
          </div>
        </div>
      </section>

      <section className="overflow-x-auto border-b border-white/[0.08]">
        <Table className="w-full min-w-[980px] border-collapse text-left">
          <TableHeader className="bg-[#0c0f14] text-[11px] text-zinc-400">
            <TableRow className="border-b border-white/[0.07]">
              <TableHead className="px-5 py-2.5 font-medium">Página</TableHead>
              <TableHead className="px-4 py-2.5 font-medium">Estado</TableHead>
              <TableHead className="px-4 py-2.5 text-right font-medium">TTFB</TableHead>
              <TableHead className="px-4 py-2.5 font-medium">Histórico</TableHead>
              <TableHead className="px-4 py-2.5 text-right font-medium">Falhas</TableHead>
              <TableHead className="px-4 py-2.5 text-right font-medium">Amostras</TableHead>
              <TableHead className="px-4 py-2.5 text-right font-medium">Última leitura</TableHead>
              <TableHead className="w-10 px-3 py-2.5"><span className="sr-only">Detalhes</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-white/[0.055]">
            {visibleRows.map((row) => {
              const selectedRow = row.id === selected?.id;
              return (
                <TableRow
                  className={cn(
                    "group bg-[#0f1218] transition-colors [content-visibility:auto] hover:bg-white/[0.035]",
                    selectedRow && "bg-teal-300/[0.07] hover:bg-teal-300/[0.08]",
                  )}
                  key={row.id}
                >
                  <TableCell className="px-5 py-3">
                    <BareButton
                      className="flex w-full items-center gap-3 text-left"
                      onClick={() => setSelectedId(row.id)}
                      type="button"
                    >
                      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md border", STATUS_META[row.status].background, STATUS_META[row.status].text)}>
                        {row.status === "healthy" ? <CheckCircle2 className="size-3.5" /> : row.status === "critical" ? <XCircle className="size-3.5" /> : row.status === "warning" ? <AlertTriangle className="size-3.5" /> : <CircleHelp className="size-3.5" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-zinc-200">{row.label}</span>
                        <span className="mt-0.5 block truncate font-mono text-[10px] text-zinc-600">{row.href}</span>
                      </span>
                    </BareButton>
                  </TableCell>
                  <TableCell className="px-4 py-3"><StatusBadge status={row.status}>{STATUS_META[row.status].label}</StatusBadge></TableCell>
                  <TableCell className="px-4 py-3 text-right font-mono text-xs text-zinc-300">{formatDuration(row.latest?.durationMs)}</TableCell>
                  <TableCell className="px-4 py-3"><Sparkline status={row.status} values={row.durations} /></TableCell>
                  <TableCell className={cn("px-4 py-3 text-right font-mono text-xs", row.errorRate ? "text-rose-300" : "text-zinc-500")}>
                    {row.errorRate === null ? "—" : `${row.errorRate.toFixed(1)}%`}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right font-mono text-xs text-zinc-500">{row.history.length}</TableCell>
                  <TableCell className="px-4 py-3 text-right font-mono text-[11px] text-zinc-500">{formatClock(row.latest?.checkedAt)}</TableCell>
                  <TableCell className="px-3 py-3">
                    <BareButton
                      aria-label={`Ver detalhes de ${row.label}`}
                      className="flex size-7 items-center justify-center rounded text-zinc-600 group-hover:text-zinc-300"
                      onClick={() => setSelectedId(row.id)}
                      type="button"
                    >
                      <ChevronRight className="size-3.5" />
                    </BareButton>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {visibleRows.length === 0 ? (
          <div className="flex h-40 items-center justify-center bg-[#0f1218] text-xs text-zinc-600">
            Nenhuma rota corresponde aos filtros atuais.
          </div>
        ) : null}
      </section>

      <section className="border-b border-white/[0.08] bg-[#0c0f14]">
        <div className="flex flex-col gap-1 border-b border-white/[0.07] px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <Server className="size-4 text-sky-300" />
              <h2 className="text-xs font-semibold text-zinc-200">Servidor — rotas agregadas</h2>
              <StatusBadge status={backendOverviewStatus}>{STATUS_META[backendOverviewStatus].label}</StatusBadge>
            </div>
            <p className="mt-1 text-[11px] text-zinc-600">
              {backendOverview
                ? `Últimos ${Math.round(backendOverview.window_seconds / 60)} min · ${backendOverview.sampled_requests} amostras retidas · ${backendOverview.sampled_errors} erros 5xx`
                : "Aguardando a fonte protegida do backend; o health check continua independente."}
            </p>
          </div>
          {backendOverview ? (
            <span className="font-mono text-[10px] text-zinc-600">
              p95 mais alto: {formatDuration(backendOverview.routes[0]?.p95_ms)}
            </span>
          ) : null}
        </div>
        {backendOverview ? (
          backendOverview.routes.length > 0 ? (
            <div className="overflow-x-auto">
              <Table className="w-full min-w-[760px] border-collapse text-left">
                <TableHeader className="bg-[#0f1218] text-[11px] text-zinc-400">
                  <TableRow className="border-b border-white/[0.07]">
                    <TableHead className="px-5 py-2.5 font-medium">Endpoint</TableHead>
                    <TableHead className="px-4 py-2.5 text-right font-medium">Amostras</TableHead>
                    <TableHead className="px-4 py-2.5 text-right font-medium">p50</TableHead>
                    <TableHead className="px-4 py-2.5 text-right font-medium">p95</TableHead>
                    <TableHead className="px-4 py-2.5 text-right font-medium">5xx</TableHead>
                    <TableHead className="px-4 py-2.5 text-right font-medium">Último status</TableHead>
                    <TableHead className="px-4 py-2.5 text-right font-medium">Última leitura</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-white/[0.055]">
                  {backendOverview.routes.slice(0, 12).map((route) => (
                    <TableRow className="bg-[#0f1218]" key={`${route.method}:${route.path}`}>
                      <TableCell className="px-5 py-3">
                        <span className="mr-2 rounded border border-sky-300/15 bg-sky-300/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-sky-200">{route.method}</span>
                        <span className="font-mono text-[11px] text-zinc-300">{route.path}</span>
                        {route.client_errors > 0 ? <span className="ml-2 text-[10px] text-amber-300">{route.client_errors} 4xx</span> : null}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-xs text-zinc-400">{route.samples}</TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-xs text-zinc-400">{formatDuration(route.p50_ms)}</TableCell>
                      <TableCell className={cn("px-4 py-3 text-right font-mono text-xs", (route.p95_ms ?? 0) >= 2_500 ? "text-rose-300" : (route.p95_ms ?? 0) >= 1_200 ? "text-amber-300" : "text-zinc-400")}>{formatDuration(route.p95_ms)}</TableCell>
                      <TableCell className={cn("px-4 py-3 text-right font-mono text-xs", route.errors > 0 ? "text-rose-300" : "text-zinc-500")}>{route.errors} <span className="text-[10px]">({route.error_rate.toFixed(1)}%)</span></TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-xs text-zinc-500">{route.last_status}</TableCell>
                      <TableCell className="px-4 py-3 text-right font-mono text-[11px] text-zinc-600">{formatIsoClock(route.last_seen)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {backendOverview.routes.length > 12 ? <p className="border-t border-white/[0.07] px-5 py-3 text-[10px] text-zinc-600">Mostrando 12 das {backendOverview.routes.length} rotas mais lentas ou com mais erros.</p> : null}
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-xs text-zinc-600">Ainda não há tráfego observado para esta empresa na janela atual.</div>
          )
        ) : (
          <div className="px-5 py-8 text-center text-xs text-zinc-600">A fonte agregada aparecerá quando o backend atualizado estiver publicado e o usuário tiver a permissão técnica.</div>
        )}
      </section>

      {selected ? (
        <section className="bg-[#0b0e13] px-4 py-5 sm:px-6">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(360px,.8fr)]">
            <div className="rounded-lg border border-white/[0.08] bg-[#11141a]">
              <div className="flex flex-col gap-3 border-b border-white/[0.07] px-4 py-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3">
                  <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg border", STATUS_META[selected.status].background, STATUS_META[selected.status].text)}>
                    <Activity className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-zinc-100">{selected.label}</h2>
                      <StatusBadge status={selected.status}>{STATUS_META[selected.status].label}</StatusBadge>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-600">{selected.href}</p>
                  </div>
                </div>
                <Link
                  className="inline-flex h-8 items-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-3 text-[11px] text-zinc-300 hover:bg-white/[0.07] sm:ml-auto"
                  href={selected.href}
                  target="_blank"
                >
                  Abrir página <ExternalLink className="size-3" />
                </Link>
              </div>

              <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.07] sm:grid-cols-4 sm:divide-y-0">
                {[
                  ["Última amostra", formatDuration(selected.latest?.durationMs)],
                  ["Mediana", formatDuration(selected.p50)],
                  ["p95 da sessão", formatDuration(selected.p95)],
                  ["Falhas", selected.errorRate === null ? "—" : `${selected.errorRate.toFixed(1)}%`],
                ].map(([label, value]) => (
                  <div className="px-4 py-4" key={label}>
                    <p className="text-[11px] text-zinc-500">{label}</p>
                    <p className="mt-1.5 font-mono text-base tabular-nums text-zinc-200">{value}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-white/[0.07] p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-medium text-zinc-400">Histórico da sessão</p>
                    <p className="mt-1 text-[11px] text-zinc-500">Até {SAMPLE_LIMIT} verificações sintéticas, sem persistência no servidor.</p>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-600">{selected.history.length} amostras</span>
                </div>
                <Sparkline className="mt-4 h-20 w-full" status={selected.status} values={selected.durations} />
              </div>
            </div>

            <aside className="rounded-lg border border-white/[0.08] bg-[#11141a] p-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-teal-300" />
                <h2 className="text-xs font-semibold text-zinc-200">Leitura correta dos sinais</h2>
              </div>
              <div className="mt-4 space-y-3 text-[11px] leading-5 text-zinc-500">
                <div className="rounded-md border border-teal-300/15 bg-teal-300/[0.06] p-3">
                  <p className="font-medium text-teal-200">Ativo agora: HTTP sintético</p>
                  <p className="mt-1">Mede disponibilidade e tempo até os cabeçalhos da página no navegador atual.</p>
                </div>
                <div className="rounded-md border border-white/[0.07] bg-black/10 p-3">
                  <p className="font-medium text-zinc-300">Sentry: operado pelo Guardian</p>
                  <p className="mt-1">Erros e traces continuam protegidos no Sentry; nenhum token é exposto neste frontend.</p>
                </div>
                <div className="rounded-md border border-sky-300/15 bg-sky-300/[0.05] p-3">
                  <p className="font-medium text-sky-200">Ativo agora: API agregada</p>
                  <p className="mt-1">Mostra p50, p95 e erros 5xx por endpoint na empresa ativa, em uma janela curta e volátil do processo.</p>
                </div>
                <div className="rounded-md border border-amber-300/15 bg-amber-300/[0.05] p-3">
                  <p className="font-medium text-amber-200">Pendente: experiência real</p>
                  <p className="mt-1">LCP, INP, CLS, erros JavaScript e impacto por usuário exigem RUM agregado.</p>
                </div>
              </div>
              <div className="mt-4 flex items-start gap-2 border-t border-white/[0.07] pt-4 text-[10px] leading-4 text-zinc-600">
                <Clock3 className="mt-0.5 size-3 shrink-0" />
                A varredura usa no máximo {PROBE_CONCURRENCY} requisições simultâneas e interrompe o corpo após receber os cabeçalhos para reduzir carga.
              </div>
            </aside>
          </div>
        </section>
      ) : null}
    </main>
  );
}
