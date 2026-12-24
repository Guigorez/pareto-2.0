import {
    AuroraPageSkeletonShell,
    Shimmer,
    SKELETON_ENTER,
    SkeletonBanner,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"

const FORM_CARDS = [
    { titleWidth: "w-40", descriptionWidth: "w-64", fields: 3 },
    { titleWidth: "w-32", descriptionWidth: "w-56", fields: 2 },
    { titleWidth: "w-44", descriptionWidth: "w-72", fields: 2 },
    { titleWidth: "w-36", descriptionWidth: "w-60", fields: 3 },
]

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando configurações">
            <SkeletonBanner actions={2} />
            <SkeletonTabsBar tabs={5} withSearch={false} />

            <div
                className="grid gap-4 lg:grid-cols-2"
                aria-hidden="true"
            >
                {FORM_CARDS.map((card, cardIndex) => (
                    <section
                        key={cardIndex}
                        className={`flex flex-col gap-4 rounded-xl border border-[var(--surface-border)] bg-[var(--card)] p-5 ${SKELETON_ENTER}`}
                        style={{ animationDelay: `${120 + cardIndex * 60}ms` }}
                    >
                        <div className="space-y-2">
                            <Shimmer
                                className={`h-4 ${card.titleWidth}`}
                                delay={-320 - cardIndex * 180}
                            />
                            <Shimmer
                                className={`h-3 ${card.descriptionWidth} max-w-full`}
                                delay={-480 - cardIndex * 180}
                                duration={2.8}
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            {Array.from({ length: card.fields }, (_, fieldIndex) => {
                                const isWide = card.fields === 3 && fieldIndex === 0
                                return (
                                    <div
                                        key={fieldIndex}
                                        className={`space-y-2 ${isWide ? "sm:col-span-2" : ""}`}
                                    >
                                        <Shimmer
                                            className="h-3 w-24"
                                            delay={-620 - cardIndex * 180 - fieldIndex * 140}
                                        />
                                        <Shimmer
                                            className="h-10 w-full rounded-lg"
                                            delay={-740 - cardIndex * 180 - fieldIndex * 140}
                                            duration={2.9}
                                        />
                                    </div>
                                )
                            })}
                        </div>

                        <div className="mt-auto flex items-center justify-end gap-2 border-t border-[var(--surface-border)] pt-4">
                            <Shimmer
                                className="h-9 w-24 rounded-lg"
                                delay={-1040 - cardIndex * 180}
                            />
                            <Shimmer
                                className="h-9 w-28 rounded-lg"
                                delay={-1180 - cardIndex * 180}
                                duration={2.8}
                            />
                        </div>
                    </section>
                ))}
            </div>
        </AuroraPageSkeletonShell>
    )
}
