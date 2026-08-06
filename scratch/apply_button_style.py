import re

def apply_button_style():
    filepath = 'frontend/src/components/modules/sales/ProductRow.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Add ChevronRight to lucide-react imports
    if "ChevronRight" not in content:
        content = content.replace(
            "ChevronDown, ChevronUp, Pencil, Trash2, Store, Plus",
            "ChevronDown, ChevronUp, ChevronRight, Pencil, Trash2, Store, Plus"
        )

    # 2. Fix Horizontal Tabs
    old_horizontal_tab = """                                              <AstryxButton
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

    new_horizontal_tab = """                                              <AstryxButton
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); onSelectMarketplace(group.id, mktId); }}
                                                  variant={isActive ? 'secondary' : 'ghost'}
                                                  size="sm"
                                                  style={{ borderRadius: '9999px' }}
                                                  icon={
                                                      isDeleting ? (
                                                          <input
                                                              type="checkbox"
                                                              checked={isSelected}
                                                              onChange={(e) => {
                                                                  e.stopPropagation();
                                                                  onToggleDeleteSelection(rowId);
                                                              }}
                                                              className="h-3.5 w-3.5 rounded border-slate-300 bg-white text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                                          />
                                                      ) : (
                                                          <Store className="h-4 w-4" />
                                                      )
                                                  }
                                                  endContent={<ChevronRight className="h-4 w-4 opacity-50" />}
                                                  label={formatMarketplaceLabel(mktId)}
                                              />"""


    # 3. Fix Vertical Tabs
    old_vertical_tab = """                    <AstryxButton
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
                    
    new_vertical_tab = """                    <AstryxButton
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        variant={isActive ? 'secondary' : 'ghost'}
                        width="100%"
                        style={{ borderRadius: '9999px', justifyContent: 'flex-start' }}
                        icon={
                            isDeleting ? (
                                <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={(e) => {
                                        e.stopPropagation();
                                        onToggleDeleteSelection(rowId);
                                    }}
                                    className="h-4 w-4 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                                />
                            ) : (
                                <Store className="h-4 w-4" />
                            )
                        }
                        endContent={<div style={{ marginLeft: 'auto' }}><ChevronRight className="h-4 w-4 opacity-50" /></div>}
                        label={formatMarketplaceLabel(mktId)}
                    />"""

    content = content.replace(old_horizontal_tab, new_horizontal_tab)
    content = content.replace(old_vertical_tab, new_vertical_tab)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
        print("Success")

apply_button_style()
