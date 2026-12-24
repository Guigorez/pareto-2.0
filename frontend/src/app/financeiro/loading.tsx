import {
    AuroraPageSkeletonShell,
    SKELETON_ENTER,
    Shimmer,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando painel financeiro">
            <SkeletonBanner />
            <SkeletonKpiStrip count={4} />

            <div
                className={cn(
                    "grid gap-4 lg:grid-cols-2",
                    SKELETON_ENTER
                )}
                style={{ animationDelay: "100ms" }}
            >
                <section className="flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-2">
                            <Shimmer className="h-4 w-36" delay={-420} />
                            <Shimmer className="h-3 w-28" delay={-620} duration={2.9} />
                        </div>
                        <Shimmer className="h-8 w-32 rounded-lg" delay={-900} />
                    </div>
                    <Shimmer
                        className="h-64 w-full rounded-lg"
                        delay={-1080}
                        duration={3.1}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                        {[0, 1, 2, 3, 4, 5].map((item) => (
                            <Shimmer
                                key={item}
                                className="h-3 w-16"
                                delay={-1260 - item * 120}
                                duration={2.8}
                            />
                        ))}
                    </div>
                </section>

                <section className="flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="space-y-2">
                            <Shimmer className="h-4 w-32" delay={-520} />
                            <Shimmer className="h-3 w-40" delay={-720} duration={2.9} />
                        </div>
                        <Shimmer className="h-6 w-20 rounded-full" delay={-980} />
                    </div>

                    <div className="divide-y divide-[var(--surface-border)]">
                        {[0, 1, 2, 3, 4].map((row) => (
                            <div
                                key={row}
                                className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                            >
                                <div className="min-w-0 flex-1 space-y-2">
                                    <Shimmer
                                        className="h-3.5 w-36 max-w-full"
                                        delay={-620 - row * 220}
                                    />
                                    <Shimmer
                                        className="h-2.5 w-24 max-w-full"
                                        delay={-780 - row * 220}
                                        duration={2.8}
                                    />
                                </div>
                                <Shimmer
                                    className="h-4 w-24 shrink-0"
                                    delay={-900 - row * 220}
                                    duration={3}
                                />
                            </div>
                        ))}
                    </div>
                </section>
            </div>

            <SkeletonTableCard rows={6} columns={4} delayMs={180} />
        </AuroraPageSkeletonShell>
    )
}
