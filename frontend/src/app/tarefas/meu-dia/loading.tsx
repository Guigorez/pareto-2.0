import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

const DAYS = 7
const TASKS = 6

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando meu dia">
            <SkeletonBanner actions={2} />

            <section
                className={cn(
                    "flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-4 sm:p-5",
                    SKELETON_ENTER
                )}
                style={{ animationDelay: "80ms" }}
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Shimmer className="h-4 w-36" delay={-360} />
                    <div className="flex items-center gap-2">
                        <Shimmer className="h-8 w-8 rounded-lg" delay={-600} />
                        <Shimmer className="h-8 w-8 rounded-lg" delay={-760} />
                    </div>
                </div>

                <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                    {Array.from({ length: DAYS }, (_, dayIndex) => (
                        <div
                            key={`day-${dayIndex}`}
                            className="flex flex-col items-center gap-2 rounded-lg border border-[var(--surface-border)] px-1 py-2.5"
                        >
                            <Shimmer
                                className="h-2.5 w-8 max-w-full"
                                delay={-440 - dayIndex * 130}
                            />
                            <Shimmer
                                className="size-8 rounded-full"
                                delay={-560 - dayIndex * 130}
                            />
                            <Shimmer
                                className="size-1.5 rounded-full"
                                delay={-680 - dayIndex * 130}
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
                style={{ animationDelay: "140ms" }}
            >
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Shimmer className="h-4 w-40" delay={-420} />
                        <Shimmer className="h-5 w-8 rounded-full" delay={-600} />
                    </div>
                    <Shimmer className="h-8 w-44 rounded-lg" delay={-820} />
                </div>

                <div className="space-y-2 border-y border-[var(--surface-border)] py-3">
                    <div className="flex items-center justify-between gap-3">
                        <Shimmer className="h-3 w-32" delay={-700} />
                        <Shimmer className="h-3 w-12" delay={-860} />
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-border)]">
                        <Shimmer
                            className="h-full w-2/5 rounded-full"
                            delay={-1000}
                            duration={3.1}
                        />
                    </div>
                </div>

                <div className="divide-y divide-[var(--surface-border)]">
                    {Array.from({ length: TASKS }, (_, i) => (
                        <div
                            key={`task-${i}`}
                            className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                        >
                            <Shimmer
                                className="mt-0.5 size-6 shrink-0 rounded-full"
                                delay={-560 - i * 220}
                            />
                            <div className="min-w-0 flex-1 space-y-2">
                                <Shimmer
                                    className="h-3.5 w-52 max-w-full"
                                    delay={-700 - i * 220}
                                />
                                <div className="flex flex-wrap items-center gap-2">
                                    <Shimmer
                                        className="h-5 w-24 rounded-full"
                                        delay={-840 - i * 220}
                                        duration={2.9}
                                    />
                                    <Shimmer
                                        className="h-3 w-20"
                                        delay={-980 - i * 220}
                                    />
                                </div>
                            </div>
                            <Shimmer
                                className="h-8 w-16 shrink-0 rounded-lg"
                                delay={-1120 - i * 220}
                            />
                        </div>
                    ))}
                </div>
            </section>
        </AuroraPageSkeletonShell>
    )
}
