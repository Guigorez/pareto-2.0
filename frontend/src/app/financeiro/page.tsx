"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowUpRight,
    CalendarDays,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Info,
    Landmark,
    MessageSquare,
    Pencil,
    Plus,
    Ship,
    X,
} from "lucide-react";

import { useUserContext } from "@/context/UserContext";
import { usePostings } from "@/hooks/use-finance";
import { usePatrimonioState } from "@/hooks/use-patrimonio";
import { getOperations, type ImportOperation } from "@/api/purchase";
import type { BankAccount, FinancialPosting } from "@/types/finance";
import {
    buildOperationInstallments,
    getCashWeekIndex,
} from "@/components/modules/purchases/operation-presentation";
import { parseDateOnly } from "@/lib/finance/weekly-agenda";
import { cn } from "@/lib/utils";

import { Spinner } from "@/components/ui/spinner";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { AuroraDrawer } from "@/components/aurora/AuroraMotion";
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale";

import styles from "./financeiro-aurora.module.css";

const AddAccountDialog = dynamic(
    () => import("@/components/modules/finance/AddAccountDialog").then((mod) => mod.AddAccountDialog),
    { ssr: false },
);
const EditAccountDialog = dynamic(
    () => import("@/components/modules/finance/EditAccountDialog").then((mod) => mod.EditAccountDialog),
    { ssr: false },
);
const DeleteAccountDialog = dynamic(
    () => import("@/components/modules/finance/DeleteAccountDialog").then((mod) => mod.DeleteAccountDialog),
    { ssr: false },
);

/**
 * O endpoint de lançamentos devolve no máximo `limit` registros por chamada.
 * Quando a resposta chega nesse teto, os totais podem estar incompletos — por
 * isso a tela avisa (FIN-100..110: corte silencioso de volume).
 */
const POSTINGS_LIMIT = 1000;

/** Meses gerados para a série semanal: 6 para trás e 6 para frente. */
const MONTHS_BACK = 6;
const MONTHS_FORWARD = 6;

const MONTH_NAMES = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
];

const MONTH_SHORT = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
];

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
});

const compactCurrencyFormatter = new Intl.NumberFormat("pt-BR", {
    notation: "compact",
    maximumFractionDigits: 1,
});

function pad2(value: number): string {
    return String(value).padStart(2, "0");
}

function parseAmount(value: number | string | null | undefined): number {
    const amount =
        typeof value === "number" ? value : Number.parseFloat(String(value ?? 0));
    return Number.isFinite(amount) ? amount : 0;
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

function formatMoney(value: number): string {
    const safe = Number.isFinite(value) ? value : 0;
    const normalized = Math.abs(safe) < 0.005 ? 0 : safe;
    const sign = normalized < 0 ? "−" : "";
    return `${sign}${currencyFormatter.format(Math.abs(normalized))}`;
}

function formatCompactMoney(value: number): string {
    const safe = Math.abs(value) < 0.005 ? 0 : value;
    const sign = safe < 0 ? "−" : "";
    return `${sign}R$ ${compactCurrencyFormatter.format(Math.abs(safe))}`;
}

function formatInstallmentCount(count: number): string {
    return count === 1 ? "1 parcela" : `${count} parcelas`;
}

const VALUE_ANIMATION_MS = 520;

function useReducedMotionPreference(): boolean {
    const [reduced, setReduced] = useState(false);

    useEffect(() => {
        if (
            typeof window === "undefined" ||
            typeof window.matchMedia !== "function"
        ) {
            return;
        }
        const mediaQuery = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
        );
        const update = () => setReduced(mediaQuery.matches);
        update();
        if (typeof mediaQuery.addEventListener === "function") {
            mediaQuery.addEventListener("change", update);
            return () => mediaQuery.removeEventListener("change", update);
        }
        return undefined;
    }, []);

    return reduced;
}

/**
 * Interpola números em cubic ease-out (520 ms), no mesmo ritmo do GoalDial.
 * Mudanças durante uma animação partem do valor intermediário atual.
 */
function useAnimatedNumber(
    value: number,
    duration = VALUE_ANIMATION_MS,
): number {
    const reduced = useReducedMotionPreference();
    const safeTarget = Number.isFinite(value) ? value : 0;
    const [display, setDisplay] = useState(safeTarget);
    const displayRef = useRef(safeTarget);
    const frameRef = useRef<number | null>(null);

    useEffect(() => {
        const target = Number.isFinite(value) ? value : 0;
        if (frameRef.current !== null) {
            cancelAnimationFrame(frameRef.current);
            frameRef.current = null;
        }

        const from = displayRef.current;
        if (reduced || from === target) {
            return;
        }

        const start = performance.now();
        const step = (now: number) => {
            const elapsed = Math.min(1, (now - start) / duration);
            if (elapsed >= 1) {
                displayRef.current = target;
                setDisplay(target);
                frameRef.current = null;
                return;
            }
            const eased = 1 - Math.pow(1 - elapsed, 3);
            const next = from + (target - from) * eased;
            displayRef.current = next;
            setDisplay(next);
            frameRef.current = requestAnimationFrame(step);
        };

        frameRef.current = requestAnimationFrame(step);

        return () => {
            if (frameRef.current !== null) {
                cancelAnimationFrame(frameRef.current);
                frameRef.current = null;
            }
        };
    }, [value, duration, reduced]);

    if (reduced) return Number.isFinite(value) ? value : 0;
    return display;
}

function weekName(week: CashWeek): string {
    return `${week.displayDate} · ${week.year}`;
}

function weekIdForDate(year: number, monthIndex: number, day: number): string {
    const weekNumber = getCashWeekIndex(day) ?? 4;
    return `${year}-${pad2(monthIndex + 1)}-W${weekNumber}`;
}

type InstallmentStatus = "paid" | "scheduled";

interface ContainerInstallment {
    key: string;
    operationId: number;
    operationName: string;
    label: string;
    dateIso: string;
    weekId: string;
    weekDisplay: string;
    amountBrl: number;
    status: InstallmentStatus;
}

interface CashWeek {
    id: string;
    monthKey: string;
    monthName: string;
    year: number;
    weekNumber: number;
    weekLabel: string;
    displayDate: string;
    inflows: number;
    specialInflows: number;
    operatingExpenses: number;
    containerOutflow: number;
    containerInstallments: ContainerInstallment[];
    net: number;
    initialBalance: number;
    finalBalance: number;
}

interface CashWeeksData {
    weeks: CashWeek[];
    installments: ContainerInstallment[];
    todayWeekId: string;
}

function buildCashWeeks(params: {
    now: Date;
    postings: FinancialPosting[] | undefined;
    importOperations: ImportOperation[] | undefined;
    currentBankBalance: number;
}): CashWeeksData {
    const { now, postings, importOperations, currentBankBalance } = params;

    const monthBase = new Date(now.getFullYear(), now.getMonth(), 1);
    const todayIso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const todayWeekId = weekIdForDate(now.getFullYear(), now.getMonth(), now.getDate());

    const weeks: CashWeek[] = [];
    const weekById = new Map<string, CashWeek>();

    for (let offset = -MONTHS_BACK; offset <= MONTHS_FORWARD; offset += 1) {
        const monthDate = new Date(
            monthBase.getFullYear(),
            monthBase.getMonth() + offset,
            1,
        );
        const year = monthDate.getFullYear();
        const monthIndex = monthDate.getMonth();
        const monthKey = `${year}-${pad2(monthIndex + 1)}`;
        const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

        for (let weekNumber = 1; weekNumber <= 4; weekNumber += 1) {
            const endDay =
                weekNumber === 1
                    ? 7
                    : weekNumber === 2
                      ? 14
                      : weekNumber === 3
                        ? 21
                        : daysInMonth;
            const displayDate = `${pad2(endDay)}/${MONTH_SHORT[monthIndex]}`;
            const week: CashWeek = {
                id: `${monthKey}-W${weekNumber}`,
                monthKey,
                monthName: `${MONTH_NAMES[monthIndex]} ${year}`,
                year,
                weekNumber,
                weekLabel: `Sem ${weekNumber} (${displayDate})`,
                displayDate,
                inflows: 0,
                specialInflows: 0,
                operatingExpenses: 0,
                containerOutflow: 0,
                containerInstallments: [],
                net: 0,
                initialBalance: 0,
                finalBalance: 0,
            };
            weeks.push(week);
            weekById.set(week.id, week);
        }
    }

    // Entradas e despesas operacionais reais, agrupadas pela data de vencimento.
    for (const posting of postings ?? []) {
        const amount = parseAmount(posting.amount);
        if (Math.abs(amount) < 0.005) continue;

        const date = parseDateOnly(posting.due_date);
        if (!date) continue;

        const id = weekIdForDate(
            date.getUTCFullYear(),
            date.getUTCMonth(),
            date.getUTCDate(),
        );
        const week = weekById.get(id);
        if (!week) continue;

        if (posting.type === "receivable") {
            week.inflows += amount;
        } else if (posting.type === "payable") {
            week.operatingExpenses += Math.abs(amount);
        }
    }

    // Parcelas de importação derivadas dos campos reais da operação.
    const installments: ContainerInstallment[] = [];

    for (const operation of importOperations ?? []) {
        const operationName =
            operation.name?.trim() || `Contêiner #${operation.id}`;
        const operationInstallments = buildOperationInstallments(operation);

        for (const installment of operationInstallments) {
            const amount = Number(installment.amountBrl);
            if (!Number.isFinite(amount) || Math.abs(amount) < 0.005) continue;

            const date = parseDateOnly(installment.date);
            if (!date) continue;

            const year = date.getUTCFullYear();
            const monthIndex = date.getUTCMonth();
            const day = date.getUTCDate();
            const id = weekIdForDate(year, monthIndex, day);
            const week = weekById.get(id);
            if (!week) continue;

            const dateIso = `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
            const item: ContainerInstallment = {
                key: `installment:${operation.id}:${installment.id}`,
                operationId: operation.id,
                operationName,
                label: installment.label,
                dateIso,
                weekId: week.id,
                weekDisplay: weekName(week),
                amountBrl: amount,
                status: dateIso < todayIso ? "paid" : "scheduled",
            };

            week.containerOutflow += amount;
            week.containerInstallments.push(item);
            installments.push(item);
        }
    }

    for (const week of weeks) {
        week.inflows = round2(week.inflows);
        week.specialInflows = round2(week.specialInflows);
        week.operatingExpenses = round2(week.operatingExpenses);
        week.containerOutflow = round2(week.containerOutflow);
        week.net = round2(
            week.inflows +
                week.specialInflows -
                week.operatingExpenses -
                week.containerOutflow,
        );
        week.containerInstallments.sort(
            (a, b) =>
                a.dateIso.localeCompare(b.dateIso) ||
                a.operationName.localeCompare(b.operationName, "pt-BR"),
        );
    }

    // O saldo informado pelas contas bancárias ancora o fechamento da semana
    // atual; os demais fechamentos são encadeados para frente e para trás.
    let anchorIndex = weeks.findIndex((week) => week.id === todayWeekId);
    if (anchorIndex < 0) anchorIndex = 0;

    const finalBalances = new Array<number>(weeks.length).fill(0);
    finalBalances[anchorIndex] = round2(currentBankBalance);

    for (let index = anchorIndex + 1; index < weeks.length; index += 1) {
        finalBalances[index] = round2(
            finalBalances[index - 1] + weeks[index].net,
        );
    }
    for (let index = anchorIndex - 1; index >= 0; index -= 1) {
        finalBalances[index] = round2(
            finalBalances[index + 1] - weeks[index + 1].net,
        );
    }

    weeks.forEach((week, index) => {
        week.finalBalance = finalBalances[index];
        week.initialBalance = round2(week.finalBalance - week.net);
    });

    return { weeks, installments, todayWeekId };
}

export default function FinanceDashboardPage() {
    const { activeCompanySlug, activeCompany } = useUserContext();
    const auroraScale = useAuroraViewportScale();
    const chartId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const [now] = useState(() => new Date());

    const {
        data: postings,
        isLoading,
        isError,
        error,
    } = usePostings({ limit: POSTINGS_LIMIT });

    const {
        accounts,
        initialized: patrimonioInitialized,
        companyMissing: patrimonioCompanyMissing,
        isError: patrimonioError,
        errorMessage: patrimonioErrorMessage,
        saveAccounts,
    } = usePatrimonioState();

    const { data: importOperations } = useQuery({
        queryKey: ["import-operations", activeCompanySlug],
        queryFn: () => getOperations(),
        enabled: !patrimonioCompanyMissing,
    });

    const companyLabel =
        (activeCompany?.name ?? activeCompanySlug) || "empresa não resolvida";
    const postingsLimitReached = (postings?.length ?? 0) >= POSTINGS_LIMIT;

    const [selectedWeekId, setSelectedWeekId] = useState<string | null>(null);
    const [chartRange, setChartRange] = useState<8 | 12>(12);
    const [weekPickerOpen, setWeekPickerOpen] = useState(false);
    const [accountsOpen, setAccountsOpen] = useState(false);

    const [isAddOpen, setIsAddOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(
        null,
    );

    const currentBankBalance = useMemo(
        () => accounts.reduce((sum, account) => sum + account.balance, 0),
        [accounts],
    );

    const cashData = useMemo(
        () =>
            buildCashWeeks({
                now,
                postings,
                importOperations,
                currentBankBalance,
            }),
        [now, postings, importOperations, currentBankBalance],
    );

    const { weeks, installments, todayWeekId } = cashData;

    const selectedWeek =
        weeks.find((week) => week.id === selectedWeekId) ??
        weeks.find((week) => week.id === todayWeekId) ??
        weeks[0];

    const selectedIndex = Math.max(
        0,
        weeks.findIndex((week) => week.id === selectedWeek.id),
    );
    const previousWeek = selectedIndex > 0 ? weeks[selectedIndex - 1] : null;
    const nextWeek =
        selectedIndex < weeks.length - 1 ? weeks[selectedIndex + 1] : null;

    const monthGroups = useMemo(() => {
        const groups: {
            monthKey: string;
            monthName: string;
            weeks: CashWeek[];
        }[] = [];

        weeks.forEach((week) => {
            const last = groups[groups.length - 1];
            if (last && last.monthKey === week.monthKey) {
                last.weeks.push(week);
            } else {
                groups.push({
                    monthKey: week.monthKey,
                    monthName: week.monthName,
                    weeks: [week],
                });
            }
        });

        return groups;
    }, [weeks]);

    const selectedMonthWeeks = useMemo(
        () => weeks.filter((week) => week.monthKey === selectedWeek.monthKey),
        [weeks, selectedWeek.monthKey],
    );
    const monthClosing =
        selectedMonthWeeks[selectedMonthWeeks.length - 1]?.finalBalance ??
        selectedWeek.finalBalance;

    const monthPayments = useMemo(
        () =>
            installments
                .filter((item) => item.weekId.startsWith(selectedWeek.monthKey))
                .slice()
                .sort(
                    (a, b) =>
                        a.dateIso.localeCompare(b.dateIso) ||
                        a.operationName.localeCompare(b.operationName, "pt-BR") ||
                        a.label.localeCompare(b.label, "pt-BR"),
                ),
        [installments, selectedWeek.monthKey],
    );

    const chartWindow = useMemo(() => {
        const start = Math.max(
            0,
            Math.min(
                weeks.length - chartRange,
                selectedIndex - Math.floor(chartRange / 3),
            ),
        );
        return weeks.slice(start, start + chartRange);
    }, [weeks, selectedIndex, chartRange]);

    const activeChartIndex = chartWindow.findIndex(
        (week) => week.id === selectedWeek.id,
    );
    const chartColumnWidth = 100 / Math.max(chartWindow.length, 1);

    const chartHi = Math.max(
        0,
        ...chartWindow.map((week) => week.finalBalance),
    );
    const chartLo = Math.min(
        0,
        ...chartWindow.map((week) => week.finalBalance),
    );
    const chartPad = Math.max(chartHi - chartLo, 1) * 0.12;
    const chartY = (value: number) =>
        (100 * (chartHi + chartPad - value)) / (chartHi - chartLo + chartPad * 2);
    const chartX = (index: number) =>
        ((index + 0.5) * 100) / Math.max(chartWindow.length, 1);
    const chartPoints = chartWindow.map((week, index) => [
        chartX(index),
        chartY(week.finalBalance),
    ] as const);
    const chartPath = chartPoints
        .map(
            ([x, y], index) =>
                `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`,
        )
        .join(" ");
    const chartZero = chartY(0);
    const chartAreaPath =
        chartWindow.length > 0
            ? `${chartPath}L${chartX(chartWindow.length - 1).toFixed(2)} ${chartZero.toFixed(2)}H${chartX(0).toFixed(2)}Z`
            : "";

    const animatedFinalBalance = useAnimatedNumber(
        selectedWeek.finalBalance,
    );
    const animatedOperatingGeneration = useAnimatedNumber(
        selectedWeek.inflows - selectedWeek.operatingExpenses,
    );
    const animatedContainerOutflow = useAnimatedNumber(
        selectedWeek.containerOutflow,
    );
    const animatedMonthClosing = useAnimatedNumber(monthClosing);
    const animatedInitialBalance = useAnimatedNumber(
        selectedWeek.initialBalance,
    );
    const animatedInflows = useAnimatedNumber(selectedWeek.inflows);
    const animatedSpecialInflows = useAnimatedNumber(
        selectedWeek.specialInflows,
    );
    const animatedOperatingExpenses = useAnimatedNumber(
        selectedWeek.operatingExpenses,
    );
    const animatedBankBalance = useAnimatedNumber(currentBankBalance);

    const toneClass = (value: number) => {
        if (value < -0.005) return styles.amountNeg;
        if (value > 0.005) return styles.amountPos;
        return undefined;
    };

    const handleShiftWeek = (direction: -1 | 1) => {
        const target = direction === -1 ? previousWeek : nextWeek;
        if (target) setSelectedWeekId(target.id);
    };

    const handleAddAccount = (newAccount: BankAccount) => {
        saveAccounts([...accounts, newAccount]);
    };

    const handleEditAccount = (updatedAccount: BankAccount) => {
        saveAccounts(
            accounts.map((account) =>
                account.id === updatedAccount.id ? updatedAccount : account,
            ),
        );
    };

    const handleDeleteAccount = () => {
        if (!selectedAccount) return;
        saveAccounts(
            accounts.filter((account) => account.id !== selectedAccount.id),
        );
    };

    const openEdit = (account: BankAccount) => {
        setSelectedAccount(account);
        setIsEditOpen(true);
    };

    const openDelete = (account: BankAccount) => {
        setSelectedAccount(account);
        setIsDeleteOpen(true);
    };

    const apiError = error as {
        response?: { data?: { detail?: string } };
        message?: string;
    } | null;

    const patrimonioStatusLabel = patrimonioCompanyMissing
        ? "sem empresa"
        : patrimonioError
          ? "sem conexão"
          : !patrimonioInitialized
            ? "sem registro"
            : `${accounts.length} conta(s)`;

    return (
        <div
            className={styles.page}
            data-aurora-full-bleed="true"
            data-size={auroraScale.size}
            style={
                auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined
            }
        >
            <header className={styles.coast}>
                <div className={styles.coastVista} aria-hidden="true">
                    <div
                        style={{
                            backgroundImage:
                                "url(/aurora/paisagens/financeiro-claro.svg)",
                        }}
                    />
                    <div
                        style={{
                            backgroundImage:
                                "url(/aurora/paisagens/financeiro-escuro.svg)",
                        }}
                    />
                </div>
                <div className={styles.coastScrim} aria-hidden="true" />

                <div className={styles.coastCopy}>
                    <div className={styles.coastTitle}>
                        <h1>Financeiro</h1>
                        <span className={styles.coastDivider} aria-hidden="true" />
                        <Link
                            href="/tarefas?tab=colaboracao&canal=financeiro"
                            className={styles.teamButton}
                            title="Conversar em #financeiro"
                        >
                            <MessageSquare
                                className="size-3.5 shrink-0"
                                aria-hidden="true"
                            />
                            <span>financeiro</span>
                        </Link>
                    </div>

                    <div className={styles.coastTools}>
                        <Popover
                            open={weekPickerOpen}
                            onOpenChange={setWeekPickerOpen}
                        >
                            <PopoverTrigger asChild>
                                <button
                                    type="button"
                                    className={styles.coastButton}
                                    aria-label="Selecionar semana"
                                    title="Escolher semana"
                                >
                                    <CalendarDays
                                        className="size-[15px]"
                                        aria-hidden="true"
                                    />
                                    <span>
                                        {selectedWeek.weekLabel} ·{" "}
                                        {selectedWeek.year}
                                    </span>
                                    <ChevronDown
                                        className="size-3.5 opacity-60"
                                        aria-hidden="true"
                                    />
                                </button>
                            </PopoverTrigger>
                            <PopoverContent
                                align="start"
                                className={styles.weekPopover}
                            >
                                <div className={styles.weekPopoverHead}>
                                    <strong>Escolher semana</strong>
                                    <span>Semanas da projeção de caixa</span>
                                </div>
                                <div className={styles.weekPickerList}>
                                    {monthGroups.map((group) => (
                                        <div
                                            key={group.monthKey}
                                            className={styles.weekPick}
                                        >
                                            <span
                                                className={styles.weekPickMonth}
                                            >
                                                {group.monthName}
                                            </span>
                                            {group.weeks.map((week) => {
                                                const isSelected =
                                                    week.id === selectedWeek.id;
                                                return (
                                                    <button
                                                        key={week.id}
                                                        type="button"
                                                        className={cn(
                                                            styles.weekPickBtn,
                                                            isSelected &&
                                                                styles.chosenWeek,
                                                        )}
                                                        aria-pressed={
                                                            isSelected
                                                        }
                                                        title={`${week.weekLabel} · ${week.year}`}
                                                        onClick={() => {
                                                            setSelectedWeekId(
                                                                week.id,
                                                            );
                                                            setWeekPickerOpen(
                                                                false,
                                                            );
                                                        }}
                                                    >
                                                        {week.displayDate}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    ))}
                                </div>
                            </PopoverContent>
                        </Popover>

                        <button
                            type="button"
                            className={styles.coastButton}
                            onClick={() => setAccountsOpen(true)}
                            aria-label="Abrir Contas & Tesouraria"
                        >
                            <Landmark
                                className="size-[15px]"
                                aria-hidden="true"
                            />
                            <span>Contas &amp; Tesouraria</span>
                        </button>

                        <Link
                            href="/compras/embarques"
                            className={styles.coastButton}
                            title="Abrir embarques"
                        >
                            <Ship className="size-[15px]" aria-hidden="true" />
                            <span>Embarques</span>
                        </Link>
                    </div>
                </div>
            </header>

            <div id="financeiro" className={styles.body}>
                {patrimonioCompanyMissing ? (
                    <div className={styles.stateBox}>
                        <Info className="size-6" aria-hidden="true" />
                        <strong>Empresa ativa não resolvida.</strong>
                        <p>
                            Nenhum dado é exibido para impedir a mistura entre
                            empresas. A tela não carrega lançamentos, contas nem
                            projeção até a empresa ativa ser confirmada.
                        </p>
                    </div>
                ) : isLoading ? (
                    <div className={styles.stateBox}>
                        <Spinner size="lg" variant="primary" />
                        <p>
                            Carregando painel financeiro e tesouraria...
                        </p>
                    </div>
                ) : isError && !postings ? (
                    <div className={styles.stateBox}>
                        <strong>
                            Não foi possível carregar os lançamentos financeiros.
                        </strong>
                        <p>
                            {apiError?.response?.data?.detail ||
                                apiError?.message ||
                                "Erro de conexão com o servidor."}
                        </p>
                        <button
                            type="button"
                            className={styles.stateButton}
                            onClick={() => window.location.reload()}
                        >
                            Tentar novamente
                        </button>
                    </div>
                ) : (
                    <>
                        {/* Faixa de 4 KPIs editoriais */}
                        <div className={styles.kpiStrip}>
                            <div className={styles.kpiItem}>
                                <span>Projeção de saldo</span>
                                <strong
                                    className={cn(
                                        toneClass(selectedWeek.finalBalance),
                                    )}
                                >
                                    {formatMoney(animatedFinalBalance)}
                                </strong>
                                <small>{weekName(selectedWeek)}</small>
                            </div>
                            <div className={styles.kpiItem}>
                                <span>Geração operacional</span>
                                <strong>
                                    {formatMoney(animatedOperatingGeneration)}
                                </strong>
                                <small>Entradas menos despesas</small>
                            </div>
                            <div className={styles.kpiItem}>
                                <span>Contêineres</span>
                                <strong>
                                    {formatMoney(animatedContainerOutflow)}
                                </strong>
                                <small>
                                    {formatInstallmentCount(
                                        selectedWeek.containerInstallments
                                            .length,
                                    )}{" "}
                                    na semana
                                </small>
                            </div>
                            <div className={styles.kpiItem}>
                                <span>Fechamento do mês</span>
                                <strong className={cn(toneClass(monthClosing))}>
                                    {formatMoney(animatedMonthClosing)}
                                </strong>
                                <small>{selectedWeek.monthName}</small>
                            </div>
                        </div>

                        {/* Saldo em caixa + quebra da semana */}
                        <div className={styles.hubSplit}>
                            <section>
                                <div className={styles.sectionHead}>
                                    <h2 className={styles.sectionTitle}>
                                        Saldo em caixa
                                    </h2>
                                    <div
                                        className={styles.choice}
                                        role="tablist"
                                        aria-label="Janela do gráfico"
                                    >
                                        <button
                                            type="button"
                                            role="tab"
                                            aria-selected={chartRange === 8}
                                            className={cn(
                                                chartRange === 8 &&
                                                    styles.chosen,
                                            )}
                                            onClick={() => setChartRange(8)}
                                        >
                                            8 sem.
                                        </button>
                                        <button
                                            type="button"
                                            role="tab"
                                            aria-selected={chartRange === 12}
                                            className={cn(
                                                chartRange === 12 &&
                                                    styles.chosen,
                                            )}
                                            onClick={() => setChartRange(12)}
                                        >
                                            12 sem.
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.cashPlot}>
                                    <div
                                        className={styles.balanceGrid}
                                        data-weeks={chartRange}
                                    >
                                        <div
                                            className={styles.zeroBalance}
                                            style={{ top: `${chartZero}%` }}
                                        >
                                            <span>0</span>
                                        </div>
                                        {chartHi !== 0 && (
                                            <div
                                                className={styles.balanceGuide}
                                                style={{
                                                    top: `${chartY(chartHi)}%`,
                                                }}
                                            >
                                                <span>
                                                    {formatCompactMoney(
                                                        chartHi,
                                                    )}
                                                </span>
                                            </div>
                                        )}
                                        {chartLo !== 0 && (
                                            <div
                                                className={styles.balanceGuide}
                                                style={{
                                                    top: `${chartY(chartLo)}%`,
                                                }}
                                            >
                                                <span>
                                                    {formatCompactMoney(
                                                        chartLo,
                                                    )}
                                                </span>
                                            </div>
                                        )}

                                        <svg aria-hidden="true">
                                            {activeChartIndex >= 0 && (
                                                <rect
                                                    className={
                                                        styles.cashHighlight
                                                    }
                                                    x={`${activeChartIndex * chartColumnWidth}%`}
                                                    y="0"
                                                    width={`${chartColumnWidth}%`}
                                                    height="100%"
                                                    rx={6}
                                                    ry={6}
                                                />
                                            )}

                                            <svg
                                                viewBox="0 0 100 100"
                                                preserveAspectRatio="none"
                                                x="0"
                                                y="0"
                                                width="100%"
                                                height="100%"
                                            >
                                                <defs>
                                                    <linearGradient
                                                        id={`${chartId}-up`}
                                                        x1="0"
                                                        y1="0"
                                                        x2="0"
                                                        y2="1"
                                                    >
                                                        <stop
                                                            stopColor="#53bbad"
                                                            stopOpacity="0.49"
                                                        />
                                                        <stop
                                                            offset="1"
                                                            stopColor="#53bbad"
                                                            stopOpacity="0.04"
                                                        />
                                                    </linearGradient>
                                                    <linearGradient
                                                        id={`${chartId}-down`}
                                                        x1="0"
                                                        y1="0"
                                                        x2="0"
                                                        y2="1"
                                                    >
                                                        <stop
                                                            stopColor="#ed8791"
                                                            stopOpacity="0.49"
                                                        />
                                                        <stop
                                                            offset="1"
                                                            stopColor="#ed8791"
                                                            stopOpacity="0.04"
                                                        />
                                                    </linearGradient>
                                                    <clipPath
                                                        id={`${chartId}-above`}
                                                    >
                                                        <rect
                                                            width="100"
                                                            height={chartZero}
                                                        />
                                                    </clipPath>
                                                    <clipPath
                                                        id={`${chartId}-below`}
                                                    >
                                                        <rect
                                                            y={chartZero}
                                                            width="100"
                                                            height={
                                                                100 - chartZero
                                                            }
                                                        />
                                                    </clipPath>
                                                </defs>

                                                <path
                                                    d={`M0 ${chartZero.toFixed(2)}H100`}
                                                    fill="none"
                                                    stroke="var(--aurora-soft, #8a8696)"
                                                    strokeWidth="1"
                                                    vectorEffect="non-scaling-stroke"
                                                />
                                                {chartHi !== 0 && (
                                                    <path
                                                        d={`M0 ${chartY(chartHi).toFixed(2)}H100`}
                                                        fill="none"
                                                        stroke="var(--aurora-line, #eae8ee)"
                                                        strokeWidth="1"
                                                        strokeDasharray="3 3"
                                                        vectorEffect="non-scaling-stroke"
                                                    />
                                                )}
                                                {chartLo !== 0 && (
                                                    <path
                                                        d={`M0 ${chartY(chartLo).toFixed(2)}H100`}
                                                        fill="none"
                                                        stroke="var(--aurora-line, #eae8ee)"
                                                        strokeWidth="1"
                                                        strokeDasharray="3 3"
                                                        vectorEffect="non-scaling-stroke"
                                                    />
                                                )}

                                                <g
                                                    clipPath={`url(#${chartId}-above)`}
                                                >
                                                    <path
                                                        d={chartAreaPath}
                                                        fill={`url(#${chartId}-up)`}
                                                    />
                                                    <path
                                                        d={chartPath}
                                                        fill="none"
                                                        stroke="#36a996"
                                                        strokeWidth="2.6"
                                                        vectorEffect="non-scaling-stroke"
                                                        strokeLinejoin="round"
                                                    />
                                                </g>
                                                <g
                                                    clipPath={`url(#${chartId}-below)`}
                                                >
                                                    <path
                                                        d={chartAreaPath}
                                                        fill={`url(#${chartId}-down)`}
                                                    />
                                                    <path
                                                        d={chartPath}
                                                        fill="none"
                                                        stroke="#e17886"
                                                        strokeWidth="2.6"
                                                        vectorEffect="non-scaling-stroke"
                                                        strokeLinejoin="round"
                                                    />
                                                </g>
                                            </svg>

                                            {chartWindow.map((week, index) => {
                                                const isCurrent =
                                                    week.id ===
                                                    selectedWeek.id;
                                                const balance =
                                                    week.finalBalance;
                                                const pointClass =
                                                    balance < -0.005
                                                        ? styles.pointDebit
                                                        : styles.pointCredit;
                                                const [cx, cy] =
                                                    chartPoints[index];
                                                return (
                                                    <g
                                                        key={week.id}
                                                        className={pointClass}
                                                    >
                                                        {isCurrent && (
                                                            <circle
                                                                className={
                                                                    styles.cashPointHalo
                                                                }
                                                                cx={`${cx}%`}
                                                                cy={`${cy}%`}
                                                                r={9.5}
                                                            />
                                                        )}
                                                        <circle
                                                            className={cn(
                                                                styles.cashPointCore,
                                                                isCurrent &&
                                                                    styles.cashPointActive,
                                                            )}
                                                            cx={`${cx}%`}
                                                            cy={`${cy}%`}
                                                            r={
                                                                isCurrent
                                                                    ? 5.5
                                                                    : 4
                                                            }
                                                        />
                                                    </g>
                                                );
                                            })}
                                        </svg>

                                        {chartWindow.map((week) => {
                                            const isCurrent =
                                                week.id === selectedWeek.id;
                                            const balance =
                                                week.finalBalance;
                                            const label = `${weekName(week)} · ${formatMoney(balance)}`;
                                            return (
                                                <button
                                                    key={week.id}
                                                    type="button"
                                                    className={cn(
                                                        styles.balanceColumn,
                                                        isCurrent &&
                                                            styles.current,
                                                    )}
                                                    aria-pressed={isCurrent}
                                                    aria-label={label}
                                                    title={label}
                                                    onClick={() =>
                                                        setSelectedWeekId(
                                                            week.id,
                                                        )
                                                    }
                                                >
                                                    <small>
                                                        {week.displayDate
                                                            .replace(
                                                                "/",
                                                                " ",
                                                            )
                                                            .toLowerCase()}
                                                    </small>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className={styles.hubKey}>
                                    <span>
                                        <i
                                            className={cn(
                                                styles.cashDot,
                                                styles.cashDotCredit,
                                            )}
                                            aria-hidden="true"
                                        />
                                        Positivo
                                    </span>
                                    <span>
                                        <i
                                            className={cn(
                                                styles.cashDot,
                                                styles.cashDotDebit,
                                            )}
                                            aria-hidden="true"
                                        />
                                        Negativo
                                    </span>
                                    <span>Em reais</span>
                                </div>
                            </section>

                            <section>
                                <div className={styles.sectionHead}>
                                    <h2 className={styles.sectionTitle}>
                                        Semana de{" "}
                                        {selectedWeek.displayDate.toLowerCase()}
                                    </h2>
                                    <div className={styles.shiftWeek}>
                                        <button
                                            type="button"
                                            className={styles.shiftBtn}
                                            onClick={() => handleShiftWeek(-1)}
                                            disabled={!previousWeek}
                                            aria-label="Semana anterior"
                                            title="Semana anterior"
                                        >
                                            <ChevronLeft
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        </button>
                                        <button
                                            type="button"
                                            className={styles.shiftBtn}
                                            onClick={() => handleShiftWeek(1)}
                                            disabled={!nextWeek}
                                            aria-label="Próxima semana"
                                            title="Próxima semana"
                                        >
                                            <ChevronRight
                                                className="size-4"
                                                aria-hidden="true"
                                            />
                                        </button>
                                    </div>
                                </div>

                                <div className={styles.cashLines}>
                                    <div>
                                        <span>Saldo inicial</span>
                                        <b>
                                            {formatMoney(
                                                animatedInitialBalance,
                                            )}
                                        </b>
                                    </div>
                                    <div>
                                        <span>Entradas</span>
                                        <b>{formatMoney(animatedInflows)}</b>
                                    </div>
                                    <div>
                                        <span>Entradas extras</span>
                                        <b>
                                            {formatMoney(
                                                animatedSpecialInflows,
                                            )}
                                        </b>
                                    </div>
                                    <div>
                                        <span>Despesas operacionais</span>
                                        <b>
                                            {formatMoney(
                                                -animatedOperatingExpenses,
                                            )}
                                        </b>
                                    </div>
                                    <div>
                                        <span>Contêineres</span>
                                        <b>
                                            {formatMoney(
                                                -animatedContainerOutflow,
                                            )}
                                        </b>
                                    </div>
                                    <div>
                                        <span>Saldo final</span>
                                        <b
                                            className={cn(
                                                toneClass(
                                                    selectedWeek.finalBalance,
                                                ),
                                            )}
                                        >
                                            {formatMoney(
                                                animatedFinalBalance,
                                            )}
                                        </b>
                                    </div>
                                </div>
                            </section>
                        </div>

                        {/* Parcelas de importação do mês selecionado */}
                        <section className={styles.planRanking}>
                            <div className={styles.sectionHead}>
                                <h2 className={styles.sectionTitle}>
                                    Parcelas de{" "}
                                    {selectedWeek.monthName.toLowerCase()}
                                </h2>
                                <Link
                                    href="/financeiro/lancamentos"
                                    className={styles.nextLink}
                                >
                                    Ver lançamentos
                                    <ArrowUpRight
                                        className="size-[15px]"
                                        aria-hidden="true"
                                    />
                                </Link>
                            </div>

                            {monthPayments.length === 0 ? (
                                <p className={styles.emptyNote}>
                                    Nenhuma parcela de contêiner neste período.
                                </p>
                            ) : (
                                <div className={styles.tableScroll}>
                                    <div className={styles.entryTable}>
                                        <div
                                            className={styles.entryHead}
                                            role="row"
                                        >
                                            <span>Contêiner</span>
                                            <span>Etapa</span>
                                            <span>Semana</span>
                                            <span>Situação</span>
                                            <span>Valor</span>
                                            <span aria-hidden="true" />
                                        </div>
                                        {monthPayments.map((payment) => (
                                            <Link
                                                key={payment.key}
                                                href="/compras/planejamento"
                                                className={styles.entryRow}
                                                title={`${payment.operationName} · ${payment.label} · ${payment.weekDisplay}`}
                                            >
                                                <span
                                                    className={
                                                        styles.entryCode
                                                    }
                                                >
                                                    <Ship
                                                        className="size-4 shrink-0"
                                                        aria-hidden="true"
                                                    />
                                                    <span>
                                                        {payment.operationName}
                                                    </span>
                                                </span>
                                                <span data-label="Etapa">
                                                    {payment.label}
                                                </span>
                                                <span data-label="Semana">
                                                    {payment.weekDisplay}
                                                </span>
                                                <span
                                                    className={cn(
                                                        styles.tag,
                                                        payment.status ===
                                                            "paid"
                                                            ? styles.tagPaid
                                                            : styles.tagScheduled,
                                                    )}
                                                >
                                                    {payment.status === "paid"
                                                        ? "Pago"
                                                        : "Agendado"}
                                                </span>
                                                <b
                                                    className={
                                                        styles.entryValue
                                                    }
                                                >
                                                    {formatMoney(
                                                        payment.amountBrl,
                                                    )}
                                                </b>
                                                <ChevronRight
                                                    className={cn(
                                                        "size-4 shrink-0",
                                                        styles.entryBack,
                                                    )}
                                                    aria-hidden="true"
                                                />
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </section>

                        {patrimonioError && (
                            <div className={styles.notice}>
                                <Info
                                    className="size-3.5 shrink-0"
                                    aria-hidden="true"
                                />
                                <span>
                                    {patrimonioErrorMessage ||
                                        "Posição patrimonial indisponível."}{" "}
                                    Nenhuma conta local ou de exemplo é exibida
                                    no lugar do servidor.
                                </span>
                            </div>
                        )}

                        {postingsLimitReached && (
                            <div className={styles.notice}>
                                <Info
                                    className="size-3.5 shrink-0"
                                    aria-hidden="true"
                                />
                                <span>
                                    O carregamento atingiu o limite de{" "}
                                    <strong>
                                        {POSTINGS_LIMIT}
                                    </strong>{" "}
                                    lançamentos. Entradas, despesas e a projeção
                                    podem estar incompletas; refine o período em{" "}
                                    <strong>Lançamentos</strong> para conferir o
                                    total real.
                                </span>
                            </div>
                        )}
                    </>
                )}
            </div>

            {!patrimonioCompanyMissing && (
                <>
                    <AuroraDrawer
                        open={accountsOpen}
                        onClose={() => setAccountsOpen(false)}
                        labelledBy="finance-accounts-title"
                        className={styles.accountsDrawer}
                    >
                        <div className={styles.drawerHead}>
                            <div>
                                <p className={styles.drawerEyebrow}>
                                    Tesouraria
                                </p>
                                <h2
                                    id="finance-accounts-title"
                                    className={styles.drawerTitle}
                                >
                                    Contas &amp; Tesouraria
                                </h2>
                            </div>
                            <button
                                type="button"
                                className={styles.drawerClose}
                                onClick={() => setAccountsOpen(false)}
                                aria-label="Fechar contas e tesouraria"
                            >
                                <X className="size-4" aria-hidden="true" />
                            </button>
                        </div>

                        <div className={styles.drawerBody}>
                            <div className={styles.drawerSummary}>
                                <span>Saldo total em contas</span>
                                <strong>{formatMoney(animatedBankBalance)}</strong>
                                <small>
                                    {patrimonioStatusLabel} · {companyLabel}
                                </small>
                            </div>

                            <div className={styles.accountHeading}>
                                <h3>Contas bancárias</h3>
                                <button
                                    type="button"
                                    className={styles.addAccountBtn}
                                    onClick={() => setIsAddOpen(true)}
                                >
                                    <Plus
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Adicionar conta
                                </button>
                            </div>

                            {accounts.length === 0 ? (
                                <div className={styles.accountEmpty}>
                                    <Landmark
                                        className="size-5"
                                        aria-hidden="true"
                                    />
                                    <p>Nenhuma conta cadastrada nesta empresa.</p>
                                    <small>
                                        Cadastre uma conta para registrar o saldo
                                        bancário. Nenhum saldo de exemplo é
                                        exibido.
                                    </small>
                                </div>
                            ) : (
                                <ul className={styles.accountList}>
                                    {accounts.map((account) => {
                                        const meta = [
                                            account.description,
                                            account.accountNumber,
                                        ]
                                            .filter(Boolean)
                                            .join(" · ");
                                        return (
                                            <li
                                                key={account.id}
                                                className={styles.accountRow}
                                            >
                                                <span
                                                    className={styles.accountDot}
                                                    style={{
                                                        backgroundColor:
                                                            account.color ||
                                                            "var(--aurora-purple)",
                                                    }}
                                                    aria-hidden="true"
                                                />
                                                <span
                                                    className={
                                                        styles.accountInfo
                                                    }
                                                >
                                                    <b>{account.bankName}</b>
                                                    <small>
                                                        {meta ||
                                                            "Conta bancária"}
                                                    </small>
                                                </span>
                                                <span
                                                    className={
                                                        styles.accountBalance
                                                    }
                                                >
                                                    {formatMoney(
                                                        account.balance,
                                                    )}
                                                </span>
                                                <button
                                                    type="button"
                                                    className={
                                                        styles.accountEdit
                                                    }
                                                    onClick={() =>
                                                        openEdit(account)
                                                    }
                                                    aria-label={`Editar conta ${account.bankName}`}
                                                    title="Editar conta"
                                                >
                                                    <Pencil
                                                        className="size-3.5"
                                                        aria-hidden="true"
                                                    />
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </AuroraDrawer>

                    {isAddOpen && (
                        <AddAccountDialog
                            isOpen={isAddOpen}
                            onClose={() => setIsAddOpen(false)}
                            onAdd={handleAddAccount}
                        />
                    )}

                    {isEditOpen && (
                        <EditAccountDialog
                            isOpen={isEditOpen}
                            account={selectedAccount}
                            onClose={() => setIsEditOpen(false)}
                            onSave={handleEditAccount}
                            onDelete={openDelete}
                        />
                    )}

                    {isDeleteOpen && (
                        <DeleteAccountDialog
                            isOpen={isDeleteOpen}
                            account={selectedAccount}
                            onClose={() => setIsDeleteOpen(false)}
                            onConfirm={handleDeleteAccount}
                        />
                    )}
                </>
            )}
        </div>
    );
}
