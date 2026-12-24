import { SalesDashboardSkeleton } from "@/components/skeletons/SalesDashboardSkeleton"

export default function Loading() {
    return (
        <div className="min-w-0 w-full">
            <SalesDashboardSkeleton />
        </div>
    )
}
