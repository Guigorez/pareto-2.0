import re

def modify_astryx_table():
    filepath = 'frontend/src/components/modules/sales/AdsTableAstryx.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Replace Shadcn import with Astryx
    shadcn_import = """import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from "@/components/ui/dropdown-menu";"""
    astryx_import = """import { DropdownMenu, DropdownMenuItem } from '@astryxdesign/core/DropdownMenu';
import { Divider } from '@astryxdesign/core/Divider';"""
    content = content.replace(shadcn_import, astryx_import)

    # Now replace the DropdownMenu usage
    # We need to use Astryx DropdownMenu compound mode and drill-down state.
    # We will add a state `menuView` to AdsTableAstryx to toggle between 'main' and 'history'
    state_hook = """  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);"""
    new_state_hook = """  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);
  const [dropdownView, setDropdownView] = useState<'main' | 'history'>('main');"""
    content = content.replace(state_hook, new_state_hook)

    # Find the Dropdown JSX
    dropdown_jsx_start = "          {/* Seletor de Período via DropdownMenu */}"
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
              variant: 'outline',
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
