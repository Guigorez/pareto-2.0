"use client";

import { useState } from "react";
import { PostingsVarA } from "./components/PostingsVarA";
import { PostingsVarB } from "./components/PostingsVarB";
import { PostingsVarC } from "./components/PostingsVarC";
import { PostingsVarD } from "./components/PostingsVarD";
import { PostingsVarE } from "./components/PostingsVarE";
import { PostingsVarF } from "./components/PostingsVarF";

export default function SandboxPostingsPage() {
    const [version, setVersion] = useState<"A" | "B" | "C" | "D" | "E" | "F">("A");

    return (
        <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/30 animate-in fade-in duration-700">
            {/* Vercel Navbar */}
            <header className="sticky top-0 z-50 backdrop-blur-md bg-black/90 border-b border-white/[0.08]">
                <div className="max-w-7xl mx-auto px-6 py-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full border border-white/20 flex items-center justify-center bg-gradient-to-tr from-white/10 to-transparent">
                                <div className="w-2 h-2 rounded-full bg-white" />
                            </div>
                            <span className="font-medium text-[14px]">Acme Corp</span>
                            <span className="text-white/30">/</span>
                            <span className="font-medium text-[14px]">Postings</span>
                        </div>
                    </div>
                    
                    <div className="flex flex-wrap gap-1 bg-white/5 p-1 rounded-lg border border-white/[0.08]">
                        {(["A", "B", "C", "D", "E", "F"] as const).map((v) => {
                            const labels = {
                                A: "A (Data Table)",
                                B: "B (Split View)",
                                C: "C (Monthly)",
                                D: "D (Ledger)",
                                E: "E (Grouped)",
                                F: "F (Analytical)"
                            };
                            return (
                                <button
                                    key={v}
                                    onClick={() => setVersion(v)}
                                    className={`px-3 py-1.5 text-[12px] font-medium rounded-md transition-colors ${
                                        version === v 
                                            ? "bg-white/10 text-white shadow-sm" 
                                            : "text-white/50 hover:text-white"
                                    }`}
                                >
                                    {labels[v]}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </header>

            {/* Content Area */}
            <main className="max-w-7xl mx-auto px-6 py-12 relative">
                {/* Global Ambient Glow */}
                <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none" />
                
                <div className="relative z-10">
                    {version === "A" && <PostingsVarA />}
                    {version === "B" && <PostingsVarB />}
                    {version === "C" && <PostingsVarC />}
                    {version === "D" && <PostingsVarD />}
                    {version === "E" && <PostingsVarE />}
                    {version === "F" && <PostingsVarF />}
                </div>
            </main>
        </div>
    );
}
