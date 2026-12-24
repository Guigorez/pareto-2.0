import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonKpiStrip,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

const ACTIVITY_ROWS = 3
const TASK_ROWS = 5

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando visão geral">
            <SkeletonBanner />
            <SkeletonKpiStrip count={4} />

            <div className="grid gap-4 lg:grid-cols-2">
                <section
                    className={cn(
                        "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                        SKELETON_ENTER
                    )}
                    style={{ animationDelay: "100ms" }}
                >
                    <div className="flex items-center justify-between gap-3">
                        <div className="space-y-2">
                            <Shimmer className="h-4 w-40" delay={-400} />
                            <Shimmer className="h-3 w-28" delay={-620} duration={2.9} />
                        </div>
                        <Shimmer className="h-8 w-36 rounded-lg" delay={-900} />
                    </div>

                    <Shimmer
                        className="h-56 w-full rounded-lg sm:h-64"
                        delay={-1050}
                        duration={3.1}
                    />

                    <div className="space-y-3 border-t border-[var(--surface-border)] pt-4">
                        {Array.from({ length: ACTIVITY_ROWS }, (_, i) => (
                            <div
                                key={i}
                                className="flex items-center gap-3"
                                style={{ animationDelay: `${140 + i * 40}ms` }}
                            >
                                <Shimmer
                                    className="size-8 shrink-0 rounded-full"
                                    delay={-500 - i * 220}
                                />
                                <div className="min-w-0 flex-1 space-y-1.5">
                                    <Shimmer
                                        className="h-3 w-48 max-w-full"
                                        delay={-640 - i * 220}
                                    />
                                    <Shimmer
                                        className="h-2.5 w-32 max-w-full"
                                        delay={-760 - i * 220}
                                        duration={2.9}
                                    />
                                </div>
                                <Shimmer
                                    className="h-3 w-14 shrink-0"
                                    delay={-880 - i * 220}
                                />
                            </div>
                        ))}
                    </div>
                </section>

                <section
                    className={cn(
                        "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                        SKELETON_ENTER
                    )}
                    style={{ animationDelay: "160ms" }}
                >
                    <div className="flex items-center justify-between gap-3">
                        <div className="space-y-2">
                            <Shimmer className="h-4 w-36" delay={-460} />
                            <Shimmer className="h-3 w-24" delay={-680} duration={2.9} />
                        </div>
                        <Shimmer className="h-8 w-24 rounded-lg" delay={-960} />
                    </div>

                    <div className="divide-y divide-[var(--surface-border)]">
                        {Array.from({ length: TASK_ROWS }, (_, i) => (
                            <div
                                key={i}
                                className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                            >
                                <Shimmer
                                    className="mt-0.5 size-5 shrink-0 rounded-full"
                                    delay={-520 - i * 240}
                                />
                                <div className="min-w-0 flex-1 space-y-2">
                                    <Shimmer
                                        className="h-3.5 w-56 max-w-full"
                                        delay={-660 - i * 240}
                                    />
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Shimmer
                                            className="h-5 w-20 rounded-full"
                                            delay={-800 - i * 240}
                                            duration={2.9}
                                        />
                                        <Shimmer
                                            className="h-3 w-24"
                                            delay={-920 - i * 240}
                                        />
                                    </div>
                                </div>
                                <Shimmer
                                    className="h-6 w-14 shrink-0 rounded-md"
                                    delay={-1060 - i * 240}
                                />
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </AuroraPageSkeletonShell>
    )
}
