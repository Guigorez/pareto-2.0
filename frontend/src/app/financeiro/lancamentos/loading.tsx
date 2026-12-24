import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonTableCard,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando lançamentos financeiros">
            <SkeletonBanner />
            <SkeletonTabsBar tabs={4} withSearch />
            <SkeletonTableCard rows={8} columns={6} delayMs={160} />
        </AuroraPageSkeletonShell>
    )
}
