import re

def modify_astryx_table():
    filepath = 'frontend/src/components/modules/sales/AdsTableAstryx.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # We need to replace the DropdownMenu imports to include DropdownMenuSubMenu
    old_import = """import { DropdownMenu, DropdownMenuItem } from '@astryxdesign/core/DropdownMenu';"""
    new_import = """import { DropdownMenu, DropdownMenuItem, DropdownMenuSubMenu } from '@astryxdesign/core/DropdownMenu';"""
    content = content.replace(old_import, new_import)

    # We need to remove the dropdownView state
    state_hook = """  const [dropdownView, setDropdownView] = useState<'main' | 'history'>('main');"""
    content = content.replace(state_hook, "")

    # Now replace the Dropdown JSX
    dropdown_jsx_start = "          {/* Seletor de Período via DropdownMenu Astryx */}"
    dropdown_jsx_end = "          </DropdownMenu>"
    
    start_idx = content.find(dropdown_jsx_start)
    end_idx = content.find(dropdown_jsx_end) + len(dropdown_jsx_end)
    
    old_dropdown = content[start_idx:end_idx]

    new_dropdown = """          {/* Seletor de Período via DropdownMenu Astryx */}
          <DropdownMenu
            button={{
              variant: 'ghost',
              children: (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Text type="supporting" weight="bold">
                    {`${currentMonday.toLocaleDateString('pt-BR')} - ${weekEnd.toLocaleDateString('pt-BR')}`}
                  </Text>
                  <ChevronDown style={{ width: 14, height: 14, color: '#64748b' }} />
                </div>
              ),
              style: { padding: '6px 12px', border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#fff', height: 'auto' }
            }}
          >
            {(() => {
              const todayMonday = getMonday(new Date());
              const formatRange = (monday: Date) => {
                const sunday = new Date(monday);
                sunday.setDate(sunday.getDate() + 6);
                return `${monday.toLocaleDateString('pt-BR')} - ${sunday.toLocaleDateString('pt-BR')}`;
              };

              const dates = [
                new Date(todayMonday.getTime() - 7 * 3 * 24 * 60 * 60 * 1000), // -3
                new Date(todayMonday.getTime() - 7 * 2 * 24 * 60 * 60 * 1000), // -2
                new Date(todayMonday.getTime() - 7 * 1 * 24 * 60 * 60 * 1000), // -1
                todayMonday,                                                   // atual
                new Date(todayMonday.getTime() + 7 * 1 * 24 * 60 * 60 * 1000), // +1
              ];

              const historyDates = Array.from({ length: 12 }, (_, i) => 
                new Date(todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000)
              );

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
                  <DropdownMenuSubMenu label="Histórico">
                    {historyDates.map((date, idx) => (
                      <DropdownMenuItem 
                        key={idx} 
                        onClick={() => onSelectWeek && onSelectWeek(date)}
                        label={<span style={{ fontWeight: currentMonday.getTime() === date.getTime() ? 'bold' : 'normal' }}>{formatRange(date)}</span>}
                      />
                    ))}
                  </DropdownMenuSubMenu>
                </>
              );
            })()}
          </DropdownMenu>"""
          
    content = content.replace(old_dropdown, new_dropdown)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

modify_astryx_table()
