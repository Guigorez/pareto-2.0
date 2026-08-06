import re

def fix_astryx_button_props():
    filepath = 'frontend/src/components/modules/sales/ProductRow.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Fix Horizontal Tabs
    old_horizontal_tab = """                                              <AstryxButton
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); onSelectMarketplace(group.id, mktId); }}
                                                  variant={isActive ? 'primary' : 'secondary'}
                                                  size="sm"
                                                  label={
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        {isDeleting && (
                                                          <input
                                                              type="checkbox"
                                                              checked={isSelected}
                                                              onChange={(e) => {
                                                                  e.stopPropagation();
                                                                  onToggleDeleteSelection(rowId);
                                                              }}
                                                              className="h-3.5 w-3.5 rounded border-slate-300 bg-white text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                                          />
                                                      )}
                                                      {formatMarketplaceLabel(mktId)}
                                                    </div>
                                                  }
                                              />"""

    new_horizontal_tab = """                                              <AstryxButton
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); onSelectMarketplace(group.id, mktId); }}
                                                  variant={isActive ? 'primary' : 'secondary'}
                                                  size="sm"
                                                  label={formatMarketplaceLabel(mktId)}
                                                  children={
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        {isDeleting && (
                                                          <input
                                                              type="checkbox"
                                                              checked={isSelected}
                                                              onChange={(e) => {
                                                                  e.stopPropagation();
                                                                  onToggleDeleteSelection(rowId);
                                                              }}
                                                              className="h-3.5 w-3.5 rounded border-slate-300 bg-white text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                                          />
                                                      )}
                                                      {formatMarketplaceLabel(mktId)}
                                                    </div>
                                                  }
                                              />"""


    # Fix Vertical Tabs
    old_vertical_tab = """                    <AstryxButton
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        variant={isActive ? 'primary' : 'ghost'}
                        width="100%"
                        label={
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {isDeleting && (
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={(e) => {
                                            e.stopPropagation();
                                            onToggleDeleteSelection(rowId);
                                        }}
                                        className="h-4 w-4 mr-1 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                    />
                                )}
                                <span style={{ textAlign: 'left', width: '100%' }}>
                                    {formatMarketplaceLabel(mktId)}
                                </span>
                            </div>
                        }
                    />"""
                    
    new_vertical_tab = """                    <AstryxButton
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        variant={isActive ? 'primary' : 'ghost'}
                        width="100%"
                        label={formatMarketplaceLabel(mktId)}
                        children={
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                                {isDeleting && (
                                    <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={(e) => {
                                            e.stopPropagation();
                                            onToggleDeleteSelection(rowId);
                                        }}
                                        className="h-4 w-4 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                    />
                                )}
                                <span style={{ textAlign: 'left', width: '100%' }}>
                                    {formatMarketplaceLabel(mktId)}
                                </span>
                            </div>
                        }
                    />"""

    content = content.replace(old_horizontal_tab, new_horizontal_tab)
    content = content.replace(old_vertical_tab, new_vertical_tab)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
        print("Success")

fix_astryx_button_props()
