import os
import re

def modify_weekly_planner():
    filepath = 'frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Pass onSelectWeek to AdsTableAstryx
    target = 'currentMonday={currentMonday}'
    replacement = 'currentMonday={currentMonday}\n      onSelectWeek={setCurrentMonday}'
    if 'onSelectWeek={' not in content:
        content = content.replace(target, replacement)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)


def modify_astryx_table():
    filepath = 'frontend/src/components/modules/sales/AdsTableAstryx.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Import DropdownMenu components and getMonday
    imports = """
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from "@/components/ui/dropdown-menu";
import { getMonday } from './ads-utils';
"""
    if 'DropdownMenu' not in content:
        content = content.replace("import { ChevronDown, ChevronRight, ChevronLeft, Search, SlidersHorizontal, Plus } from 'lucide-react';", 
                                  "import { ChevronDown, ChevronRight, ChevronLeft, Search, SlidersHorizontal, Plus } from 'lucide-react';\n" + imports)


    # Update props
    if 'onSelectWeek?: (date: Date) => void;' not in content:
        content = content.replace(
            "onPreviousWeek?: () => void;\n  onNextWeek?: () => void;\n}",
            "onPreviousWeek?: () => void;\n  onNextWeek?: () => void;\n  onSelectWeek?: (date: Date) => void;\n}"
        )
        content = content.replace(
            "onNextWeek,\n}: AdsTableAstryxProps)",
            "onNextWeek,\n  onSelectWeek,\n}: AdsTableAstryxProps)"
        )


    # Build the dropdown JSX
    # We replace the whole HStack that has the Seletor de Periodo.
    target_period = """          {/* Seletor de Período */}
          <HStack gap={1} vAlign="center">
            <Button
              label=""
              icon={<ChevronLeft style={{ width: 14, height: 14 }} />}
              variant="ghost"
              size="sm"
              onClick={onPreviousWeek}
            />
            <div style={{ padding: '6px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#fff' }}>
              <Text type="supporting" weight="bold">
                {`${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`}
              </Text>
            </div>
            <Button
              label=""
              icon={<ChevronRight style={{ width: 14, height: 14 }} />}
              variant="ghost"
              size="sm"
              onClick={onNextWeek}
            />
          </HStack>"""

    dropdown_jsx = """          {/* Seletor de Período via DropdownMenu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <div style={{ padding: '6px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Text type="supporting" weight="bold">
                  {`${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`}
                </Text>
                <ChevronDown style={{ width: 14, height: 14, color: '#64748b' }} />
              </div>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 bg-white">
              {(() => {
                const todayMonday = getMonday(new Date());
                const dates = [
                  new Date(todayMonday.getTime() - 7 * 3 * 24 * 60 * 60 * 1000), // -3
                  new Date(todayMonday.getTime() - 7 * 2 * 24 * 60 * 60 * 1000), // -2
                  new Date(todayMonday.getTime() - 7 * 1 * 24 * 60 * 60 * 1000), // -1
                  todayMonday,                                                   // atual
                  new Date(todayMonday.getTime() + 7 * 1 * 24 * 60 * 60 * 1000), // +1
                ];
                
                // Historico: de -4 a -15 semanas
                const historyDates = Array.from({ length: 12 }, (_, i) => 
                  new Date(todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000)
                );

                const formatRange = (monday: Date) => {
                  const sunday = new Date(monday);
                  sunday.setDate(sunday.getDate() + 6);
                  return `${monday.toLocaleDateString('pt-BR')} - ${sunday.toLocaleDateString('pt-BR')}`;
                };

                return (
                  <>
                    {dates.map((date, idx) => (
                      <DropdownMenuItem 
                        key={idx} 
                        onClick={() => onSelectWeek && onSelectWeek(date)}
                        className="cursor-pointer"
                        style={{ fontWeight: currentMonday.getTime() === date.getTime() ? 'bold' : 'normal' }}
                      >
                        {formatRange(date)}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger className="cursor-pointer">
                        Histórico
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className="bg-white max-h-[300px] overflow-y-auto">
                        {historyDates.map((date, idx) => (
                          <DropdownMenuItem 
                            key={idx} 
                            onClick={() => onSelectWeek && onSelectWeek(date)}
                            className="cursor-pointer"
                            style={{ fontWeight: currentMonday.getTime() === date.getTime() ? 'bold' : 'normal' }}
                          >
                            {formatRange(date)}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  </>
                );
              })()}
            </DropdownMenuContent>
          </DropdownMenu>"""

    if target_period in content:
        content = content.replace(target_period, dropdown_jsx)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

modify_weekly_planner()
modify_astryx_table()
