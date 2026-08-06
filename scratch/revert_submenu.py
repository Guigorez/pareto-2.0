import re

def modify_astryx_table():
    filepath = 'frontend/src/components/modules/sales/AdsTableAstryx.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Revert to the drill-down state because DropdownMenuSubMenu doesn't exist in this version
    old_import = """import { DropdownMenu, DropdownMenuItem, DropdownMenuSubMenu } from '@astryxdesign/core/DropdownMenu';"""
    new_import = """import { DropdownMenu, DropdownMenuItem } from '@astryxdesign/core/DropdownMenu';"""
    content = content.replace(old_import, new_import)

    # Add the dropdownView state back
    state_hook = """  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);"""
    new_state_hook = """  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);
  const [dropdownView, setDropdownView] = useState<'main' | 'history'>('main');"""
    content = content.replace(state_hook, new_state_hook)

    # Now replace the Dropdown JSX
    dropdown_jsx_start = "          {/* Seletor de Período via DropdownMenu Astryx */}"
    dropdown_jsx_end = "          </DropdownMenu>"
    
    start_idx = content.find(dropdown_jsx_start)
    end_idx = content.find(dropdown_jsx_end) + len(dropdown_jsx_end)
    
    old_dropdown = content[start_idx:end_idx]

    new_dropdown = """          {/* Seletor de Período via DropdownMenu Astryx */}
          <DropdownMenu
            onOpenChange={(isOpen) => {
              if (!isOpen) setTimeout(() => setDropdownView('main'), 200);
            }}
            button={{
              variant: 'ghost',
              label: `${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`
            }}
          >
            {(() => {
              const todayMonday = getMonday(new Date());
              const formatRange = (monday: Date) => {
                const sunday = new Date(monday);
                sunday.setDate(sunday.getDate() + 6);
                return `${monday.toLocaleDateString('pt-BR')} - ${sunday.toLocaleDateString('pt-BR')}`;
              };

              if (dropdownView === 'history') {
                const historyDates = Array.from({ length: 12 }, (_, i) => 
                  new Date(todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000)
                );
                return (
                  <>
                    <DropdownMenuItem 
                      label="Voltar" 
                      icon={<ChevronLeft style={{ width: 14, height: 14 }} />} 
                      onClick={() => setDropdownView('main')} 
                    />
                    <Divider />
                    {historyDates.map((date, idx) => (
                      <DropdownMenuItem 
                        key={idx} 
                        onClick={() => onSelectWeek && onSelectWeek(date)}
                        label={<span style={{ fontWeight: currentMonday.getTime() === date.getTime() ? 'bold' : 'normal' }}>{formatRange(date)}</span>}
                      />
                    ))}
                  </>
                );
              }

              const dates = [
                new Date(todayMonday.getTime() - 7 * 3 * 24 * 60 * 60 * 1000), // -3
                new Date(todayMonday.getTime() - 7 * 2 * 24 * 60 * 60 * 1000), // -2
                new Date(todayMonday.getTime() - 7 * 1 * 24 * 60 * 60 * 1000), // -1
                todayMonday,                                                   // atual
                new Date(todayMonday.getTime() + 7 * 1 * 24 * 60 * 60 * 1000), // +1
              ];

              return (
                <>
                  {dates.map((date, idx) => (
                    <DropdownMenuItem 
                      key={idx} 
                      onClick={() => onSelectWeek && onSelectWeek(date)}
                      label={<span style={{ fontWeight: currentMonday.getTime() === date.getTime() ? 'bold' : 'normal' }}>{formatRange(date)}</span>}
                    />
                  ))}
                  <Divider />
                  <DropdownMenuItem 
                    label="Histórico" 
                    endContent={<ChevronRight style={{ width: 14, height: 14 }} />} 
                    onClick={() => setDropdownView('history')}
                  />
                </>
              );
            })()}
          </DropdownMenu>"""
          
    content = content.replace(old_dropdown, new_dropdown)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

modify_astryx_table()
