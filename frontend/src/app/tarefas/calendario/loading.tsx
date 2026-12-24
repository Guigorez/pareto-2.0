import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

const WEEKDAYS = 7
const WEEKS = 5
const AGENDA_ROWS = 5

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando calendário">
            <SkeletonBanner actions={3} />

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
                <section
                    className={cn(
                        "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                        SKELETON_ENTER
                    )}
                    style={{ animationDelay: "100ms" }}
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--surface-border)] pb-3">
                        <Shimmer className="h-5 w-40" delay={-360} />
                        <div className="flex items-center gap-2">
                            <Shimmer className="h-8 w-8 rounded-lg" delay={-620} />
                            <Shimmer className="h-8 w-24 rounded-lg" delay={-780} />
                            <Shimmer className="h-8 w-8 rounded-lg" delay={-940} />
                            <Shimmer className="h-8 w-28 rounded-lg" delay={-1100} />
                        </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                        {Array.from({ length: WEEKDAYS }, (_, dayIndex) => (
                            <Shimmer
                                key={`weekday-${dayIndex}`}
                                className="mx-auto h-3 w-10 max-w-full"
                                delay={-420 - dayIndex * 120}
                            />
                        ))}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                        {Array.from({ length: WEEKS * WEEKDAYS }, (_, cellIndex) => {
                            const delay = -560 - cellIndex * 70
                            return (
                                <div
                                    key={`cell-${cellIndex}`}
                                    className="flex min-h-20 flex-col gap-1.5 rounded-lg border border-[var(--surface-border)] p-1.5 sm:min-h-24 sm:p-2"
                                >
                                    <Shimmer
                                        className="size-5 rounded-md"
                                        delay={delay}
                                    />
                                    <div className="hidden flex-1 flex-col gap-1 sm:flex">
                                        <Shimmer
                                            className="h-3.5 w-full rounded-sm"
                                            delay={delay - 100}
                                        />
                                        {cellIndex % 3 === 0 && (
                                            <Shimmer
                                                className="h-3.5 w-4/5 rounded-sm"
                                                delay={delay - 160}
                                                duration={2.9}
                                            />
                                        )}
                                    </div>
                                    <Shimmer
                                        className="h-1.5 w-8 rounded-full sm:hidden"
                                        delay={delay - 140}
                                    />
                                </div>
                            )
                        })}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-[var(--surface-border)] pt-3">
                        {Array.from({ length: 3 }, (_, legendIndex) => (
                            <div
                                key={`legend-${legendIndex}`}
                                className="flex items-center gap-1.5"
                            >
                                <Shimmer
                                    className="size-2 rounded-full"
                                    delay={-1500 - legendIndex * 140}
                                />
                                <Shimmer
                                    className="h-3 w-16"
                                    delay={-1600 - legendIndex * 140}
                                />
                            </div>
                        ))}
                    </div>
                </section>

                <aside
                    className={cn(
                        "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                        SKELETON_ENTER
                    )}
                    style={{ animationDelay: "160ms" }}
                >
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--surface-border)] pb-3">
                        <div className="space-y-2">
                            <Shimmer className="h-4 w-32" delay={-460} />
                            <Shimmer className="h-3 w-24" delay={-680} duration={2.9} />
                        </div>
                        <Shimmer className="h-8 w-8 rounded-lg" delay={-900} />
                    </div>

                    <div className="flex flex-col gap-2">
                        {Array.from({ length: AGENDA_ROWS }, (_, i) => (
                            <div
                                key={`agenda-${i}`}
                                className="flex items-start gap-3 rounded-lg border border-[var(--surface-border)] p-3"
                            >
                                <Shimmer
                                    className="mt-0.5 h-3 w-10 shrink-0"
                                    delay={-560 - i * 240}
                                />
                                <div className="min-w-0 flex-1 space-y-2">
                                    <Shimmer
                                        className="h-3.5 w-40 max-w-full"
                                        delay={-680 - i * 240}
                                    />
                                    <Shimmer
                                        className="h-2.5 w-28 max-w-full"
                                        delay={-800 - i * 240}
                                        duration={2.9}
                                    />
                                </div>
                                <Shimmer
                                    className="size-2 shrink-0 rounded-full"
                                    delay={-920 - i * 240}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="space-y-2 border-t border-[var(--surface-border)] pt-4">
                        <Shimmer className="h-4 w-28" delay={-1500} />
                        <Shimmer className="h-3 w-full" delay={-1650} duration={2.9} />
                        <Shimmer className="h-3 w-3/4" delay={-1800} />
                    </div>
                </aside>
            </div>
        </AuroraPageSkeletonShell>
    )
}
