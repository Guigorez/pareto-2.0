import re

def modify_astryx_table():
    filepath = 'frontend/src/components/modules/sales/AdsTableAstryx.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # The block to replace is the old historyDates and return block inside the DropdownMenu
    old_logic_start = "              const historyDates = Array.from({ length: 12 }, (_, i) => "
    old_logic_end = """                  </DropdownMenuSubMenu>
                </>
              );"""
    
    start_idx = content.find(old_logic_start)
    if start_idx == -1:
        print("Could not find start")
        return
    
    end_idx = content.find(old_logic_end) + len(old_logic_end)
    
    old_block = content[start_idx:end_idx]

    new_block = """              const historyDates = Array.from({ length: 52 }, (_, i) => 
                new Date(todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000)
              );

              const groupedHistory: Record<number, Record<string, Date[]>> = {};
              historyDates.forEach(date => {
                const year = date.getFullYear();
                const month = date.toLocaleDateString('pt-BR', { month: 'long' });
                const monthCap = month.charAt(0).toUpperCase() + month.slice(1);
                
                if (!groupedHistory[year]) groupedHistory[year] = {};
                if (!groupedHistory[year][monthCap]) groupedHistory[year][monthCap] = [];
                groupedHistory[year][monthCap].push(date);
              });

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
                    {Object.entries(groupedHistory).map(([year, months]) => (
                      <DropdownMenuSubMenu key={year} label={year}>
                        {Object.entries(months).map(([month, monthDates]) => (
                          <DropdownMenuSubMenu key={month} label={month}>
                            {monthDates.map((date, idx) => (
                              <DropdownMenuItem 
                                key={idx} 
                                onClick={() => onSelectWeek && onSelectWeek(date)}
                                label={<span style={{ fontWeight: currentMonday.getTime() === date.getTime() ? 'bold' : 'normal' }}>{formatRange(date)}</span>}
                              />
                            ))}
                          </DropdownMenuSubMenu>
                        ))}
                      </DropdownMenuSubMenu>
                    ))}
                  </DropdownMenuSubMenu>
                </>
              );"""
          
    content = content.replace(old_block, new_block)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
        print("Success")

modify_astryx_table()
