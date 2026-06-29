'use client'

import { useState } from 'react'
import { Task } from './types'
import { LEGACY_MOCK_TASKS as MOCK_TASKS } from './mockData'

export function TimelineView({ onTaskClick }: { onTaskClick?: (task: Task) => void }) {
    // Hardcoded static view to match the reference image exactly for now
    // In a real app, this would be dynamic based on dates.

    return (
        <div className="relative w-full overflow-x-auto select-none">
            {/* Dates Header */}
            <div className="flex justify-between min-w-[800px] mb-8 relative text-sm font-medium text-gray-500">
                <div className="w-1/7 text-center">11 Feb</div>
                <div className="w-1/7 text-center">12 Feb</div>
                <div className="w-1/7 text-center">13 Feb</div>
                <div className="w-1/7 text-center text-black font-bold relative">
                    14 Feb
                    {/* Today Indicator Dot */}
                    <div className="absolute -bottom-9 left-1/2 transform -translate-x-1/2 w-2 h-2 bg-black rounded-full z-20"></div>
                </div>
                <div className="w-1/7 text-center">15 Feb</div>
                <div className="w-1/7 text-center">16 Feb</div>
                <div className="w-1/7 text-center">17 Feb</div>
                <div className="w-1/7 text-center">18 Feb</div>
            </div>

            {/* Timeline Grid Area */}
            <div className="relative h-48 min-w-[800px]">
                {/* Vertical Guideline for 'Today' (14 Feb) */}
                <div className="absolute left-[47%] top-0 bottom-0 border-l-2 border-black z-10"></div>

                {/* Vertical grid lines */}
                <div className="absolute inset-0 flex justify-between pointer-events-none">
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                    <div className="border-r border-gray-100 w-1/8 h-full"></div>
                </div>

                {/* Task Pills - Manually positioned to match the screenshot 'pixel-perfect'ish */}

                {/* 11 Feb Group */}
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[0])} className="absolute top-2 left-[2%] bg-gray-100 hover:bg-gray-200 cursor-pointer text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm transition-colors">
                    <span className="font-bold mr-1">11 Feb</span> Submit Final Screens
                </div>
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[1])} className="absolute top-14 left-[2%] bg-gray-100 hover:bg-gray-200 cursor-pointer text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm transition-colors">
                    <span className="font-bold mr-1">11 Feb</span> Client Feedback
                </div>
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[2])} className="absolute top-26 left-[0%] bg-gray-100 hover:bg-gray-200 cursor-pointer text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm transition-colors">
                    <span className="font-bold mr-1">1 Feb</span> Draft Client Proposal
                </div>

                {/* 12 Feb */}
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[3] || MOCK_TASKS[0])} className="absolute top-20 left-[20%] bg-gray-100 hover:bg-gray-200 cursor-pointer text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm transition-colors">
                    <span className="font-bold mr-1">12 Feb</span> Client Feedback Meeting
                </div>

                {/* 13 Feb */}
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[4] || MOCK_TASKS[1])} className="absolute top-8 left-[35%] bg-gray-100 hover:bg-gray-200 cursor-pointer text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm transition-colors">
                    <span className="font-bold mr-1">13 Feb</span> UI Testing
                </div>

                {/* 14 Feb (Prototype Testing - Black) */}
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[1])} className="absolute top-6 left-[48%] bg-black hover:bg-gray-800 cursor-pointer text-white text-xs px-4 py-2 rounded-full font-medium whitespace-nowrap shadow-lg z-30 transition-colors">
                    <span className="font-bold mr-1 text-gray-300">14 Feb</span> Prototype Testing
                </div>

                {/* 15-16 Feb Block (Hatched Background) */}
                <div className="absolute top-0 bottom-0 left-[60%] w-[13%] z-0 border-l border-r border-dashed border-gray-300 opacity-60"
                    style={{ backgroundImage: 'repeating-linear-gradient(45deg, #f3f4f6, #f3f4f6 10px, #ffffff 10px, #ffffff 20px)' }}>
                </div>

                {/* 15 Feb Pill */}
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[5] || MOCK_TASKS[2])} className="absolute top-24 left-[61%] bg-white border border-gray-200 text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm cursor-pointer"
                    style={{ background: 'repeating-linear-gradient(45deg, #f9fafb, #f9fafb 5px, #e5e7eb 5px, #e5e7eb 10px)' }}>
                    <span className="font-bold mr-1">15 Feb</span> Finalize UI Screens
                </div>

                {/* 17 Feb */}
                <div onClick={() => onTaskClick && onTaskClick(MOCK_TASKS[0])} className="absolute top-10 left-[80%] bg-gray-100 hover:bg-gray-200 cursor-pointer text-gray-700 text-xs px-3 py-1.5 rounded-full font-medium whitespace-nowrap z-20 shadow-sm transition-colors">
                    <span className="font-bold mr-1">17 Feb</span> Update Style
                </div>
            </div>
        </div>
    )
}
