import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonKpiStrip,
    SkeletonTabsBar,
    SkeletonTableCard,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando catálogo">
            <SkeletonBanner actions={3} />
            <SkeletonKpiStrip count={4} />
            <SkeletonTabsBar tabs={2} withSearch />
            <SkeletonTableCard rows={7} columns={5} delayMs={180} />
        </AuroraPageSkeletonShell>
    )
}
