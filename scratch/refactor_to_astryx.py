import re

def refactor_to_astryx():
    filepath = 'frontend/src/components/modules/sales/ProductRow.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Add AstryxButton import
    if "import { Button as AstryxButton }" not in content:
        content = content.replace(
            "import { Badge } from '@astryxdesign/core/Badge'",
            "import { Badge } from '@astryxdesign/core/Badge'\nimport { Button as AstryxButton } from '@astryxdesign/core/Button'"
        )

    # 2. Refactor Horizontal Tab
    old_horizontal_tab = """                                              <button
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); onSelectMarketplace(group.id, mktId); }}
                                                  className={cn(
                                                      "flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold transition-all",
                                                      isActive
                                                          ? "bg-slate-900 text-white shadow-md"
                                                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                                                  )}
                                              >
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
                                              </button>"""
                                              
    new_horizontal_tab = """                                              <AstryxButton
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

    # 3. Refactor Horizontal Add Button
    old_horizontal_add = """                                          <button
                                              className="flex items-center px-4 py-2 rounded-full border border-dashed border-slate-300 text-slate-500 text-xs font-semibold uppercase tracking-widest hover:border-slate-400 hover:text-slate-800 hover:bg-slate-50 transition-all"
                                              onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                                          >
                                              + Add Marketplace
                                          </button>"""
                                          
    new_horizontal_add = """                                          <AstryxButton
                                              variant="ghost"
                                              size="sm"
                                              onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                                              label="+ Add Marketplace"
                                          />"""

    # 4. Refactor Vertical Tab
    old_vertical_tab = """                    <button
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        className={cn(
                            "w-full flex items-center justify-start px-4 py-2.5 rounded-md text-sm font-medium transition-colors",
                            isActive
                                ? "bg-slate-900 text-white shadow-md"
                                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        )}
                    >
                        {isDeleting && (
                            <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                    e.stopPropagation();
                                    onToggleDeleteSelection(rowId);
                                }}
                                className="h-4 w-4 mr-3 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                            />
                        )}
                        {formatMarketplaceLabel(mktId)}
                    </button>"""
                    
    new_vertical_tab = """                    <AstryxButton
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

    # 5. Refactor Vertical Add Button
    old_vertical_add = """                <button
                    className="w-full text-left px-4 py-2 mt-2 text-xs font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-900 transition-colors"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                >
                    + Add Marketplace
                </button>"""
                
    new_vertical_add = """                <AstryxButton
                    variant="ghost"
                    width="100%"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                    label="+ Add Marketplace"
                />"""

    content = content.replace(old_horizontal_tab, new_horizontal_tab)
    content = content.replace(old_horizontal_add, new_horizontal_add)
    content = content.replace(old_vertical_tab, new_vertical_tab)
    content = content.replace(old_vertical_add, new_vertical_add)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
        print("Success")

refactor_to_astryx()
