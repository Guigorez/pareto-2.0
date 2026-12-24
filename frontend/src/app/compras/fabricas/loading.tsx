import {
    AuroraPageSkeletonShell,
    SkeletonBanner,
    SkeletonCardGrid,
    SkeletonTabsBar,
} from "@/components/skeletons/PageSkeletonPrimitives"

export default function Loading() {
    return (
        <AuroraPageSkeletonShell label="Carregando fábricas">
            <SkeletonBanner actions={3} />
            <SkeletonTabsBar tabs={2} withSearch />
            <SkeletonCardGrid count={6} columns={3} delayMs={180} />
        </AuroraPageSkeletonShell>
    )
}
