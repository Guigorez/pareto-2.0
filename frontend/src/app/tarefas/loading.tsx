import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"
import { cn } from "@/lib/utils"

const COLUMNS = ["Backlog", "Em andamento", "Concluídas"]

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando tarefas">
            <SkeletonBanner actions={3} />
            <SkeletonTabsBar tabs={4} withSearch />

            <div className="grid gap-4 md:grid-cols-3">
                {COLUMNS.map((column, columnIndex) => (
                    <section
                        key={column}
                        aria-label={`Carregando coluna ${column}`}
                        className={cn(
                            "flex flex-col gap-3 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-3 sm:p-4",
                            SKELETON_ENTER
                        )}
                        style={{ animationDelay: `${120 + columnIndex * 60}ms` }}
                    >
                        <div className="flex items-center justify-between gap-3 pb-1">
                            <div className="flex items-center gap-2">
                                <Shimmer
                                    className="size-2.5 rounded-full"
                                    delay={-280 - columnIndex * 160}
                                />
                                <Shimmer
                                    className="h-4 w-28"
                                    delay={-400 - columnIndex * 160}
                                />
                            </div>
                            <Shimmer
                                className="h-5 w-8 rounded-full"
                                delay={-520 - columnIndex * 160}
                            />
                        </div>

                        {Array.from({ length: 3 }, (_, cardIndex) => {
                            const delay = -620 - columnIndex * 160 - cardIndex * 220
                            return (
                                <div
                                    key={cardIndex}
                                    className="flex flex-col gap-3 rounded-lg border border-[var(--surface-border)] bg-[var(--background)]/60 p-3.5"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <Shimmer
                                            className="h-3.5 w-40 max-w-full"
                                            delay={delay}
                                        />
                                        <Shimmer
                                            className="size-6 shrink-0 rounded-md"
                                            delay={delay - 120}
                                        />
                                    </div>
                                    <Shimmer
                                        className="h-3 w-full"
                                        delay={delay - 200}
                                        duration={2.9}
                                    />
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <Shimmer
                                            className="h-5 w-16 rounded-full"
                                            delay={delay - 300}
                                        />
                                        <Shimmer
                                            className="h-5 w-20 rounded-full"
                                            delay={delay - 380}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between gap-2 border-t border-[var(--surface-border)] pt-2.5">
                                        <Shimmer
                                            className="h-3 w-20"
                                            delay={delay - 460}
                                        />
                                        <div className="flex items-center gap-1.5">
                                            <Shimmer
                                                className="size-6 rounded-full"
                                                delay={delay - 540}
                                            />
                                            <Shimmer
                                                className="h-3 w-12"
                                                delay={delay - 620}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )
                        })}

                        <Shimmer
                            className="mt-1 h-9 w-full rounded-lg"
                            delay={-1300 - columnIndex * 180}
                        />
                    </section>
                ))}
            </div>
        </AuroraPageSkeletonShell>
    )
}
