"use client";

import React from "react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { TagBadge } from "@/components/ui/tag-badge";

interface GrowthBadgeProps {
    deltaPct: number;
    inverse?: boolean;
    className?: string;
}

export function GrowthBadge({ deltaPct, inverse = false, className }: GrowthBadgeProps) {
    const isZero = Math.abs(deltaPct) < 0.01;
    const isPositive = deltaPct > 0;
    const isGood = inverse ? !isPositive : isPositive;

    if (isZero) {
        return (
            <TagBadge color="#64748b" className={`font-semibold tabular-nums ${className || ""}`} title="Comparado ao mês anterior">
                0.0%
            </TagBadge>
        );
    }

    if (isGood) {
        return (
            <TagBadge
                color="#059669"
                className={`gap-0.5 font-semibold tabular-nums hover:[&_svg]:-translate-y-px hover:[&_svg]:translate-x-px motion-reduce:hover:[&_svg]:translate-x-0 motion-reduce:hover:[&_svg]:translate-y-0 ${className || ""}`}
                title={`${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}% vs. mês anterior`}
            >
                <ArrowUpRight className="w-3 h-3" />
                {deltaPct >= 0 ? "+" : ""}
                {deltaPct.toFixed(1)}%
            </TagBadge>
        );
    }

    return (
        <TagBadge
            color="#f43f5e"
            className={`gap-0.5 font-semibold tabular-nums hover:[&_svg]:translate-y-px hover:[&_svg]:translate-x-px motion-reduce:hover:[&_svg]:translate-x-0 motion-reduce:hover:[&_svg]:translate-y-0 ${className || ""}`}
            title={`${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}% vs. mês anterior`}
        >
            <ArrowDownRight className="w-3 h-3" />
            {deltaPct >= 0 ? "+" : ""}
            {deltaPct.toFixed(1)}%
        </TagBadge>
    );
}
