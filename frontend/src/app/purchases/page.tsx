'use client'

import React from 'react';
import OperationsList from '@/components/modules/purchases/OperationsList';

export default function PurchasesPage() {
    return (
        <div className="container mx-auto py-6 min-h-screen">
            <OperationsList />
        </div>
    );
}
