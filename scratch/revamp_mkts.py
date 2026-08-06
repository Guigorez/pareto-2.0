import re

def revamp_marketplaces():
    filepath = 'frontend/src/components/modules/sales/ProductRow.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # --- 1. Replace Horizontal Tabs ---
    old_horizontal_tab = """                                              <button
                                                  key={mktId}
                                                  onClick={(e) => { e.stopPropagation(); onSelectMarketplace(group.id, mktId); }}
                                                  className={cn(
                                                      "flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold transition-all",
                                                      isActive
                                                          ? "bg-white border-slate-200 text-slate-900 shadow-sm"
                                                          : "bg-transparent border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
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
                                                  <Store className="h-4 w-4 shrink-0" />
                                                  {formatMarketplaceLabel(mktId)}
                                              </button>"""
    
    new_horizontal_tab = """                                              <button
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

    old_horizontal_add = """                                          <button
                                              className="flex items-center gap-2 px-4 py-2 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-widest hover:border-[#0070f3] hover:text-[#0070f3] hover:bg-[#0070f3]/5 transition-all"
                                              onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                                          >
                                              <Plus className="h-4 w-4" /> Add Marketplace
                                          </button>"""
                                          
    new_horizontal_add = """                                          <button
                                              className="flex items-center px-4 py-2 rounded-full border border-dashed border-slate-300 text-slate-500 text-xs font-semibold uppercase tracking-widest hover:border-slate-400 hover:text-slate-800 hover:bg-slate-50 transition-all"
                                              onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                                          >
                                              + Add Marketplace
                                          </button>"""

    # --- 2. Replace Vertical Tabs (Expanded) ---
    old_vertical_tab = """                    <button
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        className={cn(
                            "w-full flex items-center justify-start gap-3 px-4 py-3 rounded-lg border text-sm font-bold transition-all",
                            isActive
                                ? "bg-purple-50 border-purple-100 text-purple-900 shadow-sm"
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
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
                                className="h-4 w-4 rounded border-slate-300 text-[#0070f3] focus:ring-[#0070f3] cursor-pointer shrink-0"
                            />
                        )}
                        <Store className={cn("h-5 w-5 shrink-0", isActive ? "text-purple-600" : "text-slate-400")} />
                        {formatMarketplaceLabel(mktId)}
                    </button>"""
                    
    new_vertical_tab = """                    <button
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

    old_vertical_add = """                <button
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-dashed border-slate-300 text-slate-500 text-xs font-bold uppercase tracking-widest hover:border-[#0070f3] hover:text-[#0070f3] hover:bg-[#0070f3]/5 transition-all bg-white"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                >
                    <Plus className="h-4 w-4" /> Add Marketplace
                </button>"""
                
    new_vertical_add = """                <button
                    className="w-full text-left px-4 py-2 mt-2 text-xs font-semibold text-slate-400 uppercase tracking-wider hover:text-slate-900 transition-colors"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                >
                    + Add Marketplace
                </button>"""

    content = content.replace(old_horizontal_tab, new_horizontal_tab)
    content = content.replace(old_horizontal_add, new_horizontal_add)
    content = content.replace(old_vertical_tab, new_vertical_tab)
    content = content.replace(old_vertical_add, new_vertical_add)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
        print("Success")

revamp_marketplaces()
