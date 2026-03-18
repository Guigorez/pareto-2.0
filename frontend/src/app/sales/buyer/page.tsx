'use client'

import { BuyerDashboard } from "@/components/modules/sales/buyer/BuyerDashboard"

function BuyerProfilePageContent() {
    return <BuyerDashboard />
}

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
export default function BuyerProfilePage() {
    return (
        <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 text-blue-600 animate-spin" /></div>}>
            <BuyerProfilePageContent />
        </Suspense>
    );
}
