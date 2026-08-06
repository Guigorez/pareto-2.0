import re

def apply_ui():
    with open('frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx', 'r', encoding='utf-8') as f:
        content = f.read()
        
    # Apply 1: groupedProducts filter
    target_1 = """    // Convert to array and filter by activeTab
    return Array.from(map.values())
      .filter((group) => {
        // Find the dominant category for this group based on its marketplaces
        const isCampanha = group.marketplaces.some(m => m.ads_category === 'CAMPANHA');
        if (activeTab === 'DIARIO') return !isCampanha;
        return group.id.startsWith(`group-${activeTab}-sku-`);
      })
      .map((group) => ({"""
    replacement_1 = """    return Array.from(map.values())
      .map((group) => ({"""
    content = content.replace(target_1, replacement_1, 1)
    
    # Apply 2: groupedProducts deps
    target_2 = "  }, [filteredGrid, activeTab, catalogMap])"
    replacement_2 = "  }, [filteredGrid, catalogMap])"
    content = content.replace(target_2, replacement_2, 1)

    # Apply 3: astryxData
    target_3 = """  const astryxData = useMemo<AdsItem[]>(() => {
    return groupedProducts.flatMap(gp => {
      const categoryLabel = activeTab === 'DIARIO' ? 'Ads Diário' : gp.product_name;
      const rowId = gp.id;"""
    replacement_3 = """  const astryxData = useMemo<AdsItem[]>(() => {
    return groupedProducts.flatMap(gp => {
      let categoryLabel = 'Ads Diário';
      const isCampanha = gp.marketplaces.some(m => m.ads_category === 'CAMPANHA');
      if (isCampanha) {
        const groupId = gp.marketplaces.find(m => m.ads_category === 'CAMPANHA')?.ads_group_id;
        if (groupId) {
          categoryLabel = adsGroups.find(g => g.id === groupId)?.name || `Campanha ${groupId}`;
        }
      }
      const rowId = gp.id;"""
    content = content.replace(target_3, replacement_3, 1)
    
    # Apply 4: astryxData deps
    target_4 = "  }, [groupedProducts, activeTab, expandedProducts, currentMonday, catalogMap]);"
    replacement_4 = "  }, [groupedProducts, expandedProducts, currentMonday, catalogMap, adsGroups]);"
    content = content.replace(target_4, replacement_4, 1)
    
    # Apply 5: Tabs UI removal
    target_5 = """  if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#0070f3]" /></div>
  return <div className="w-full space-y-4 text-slate-900">
    <div className="flex flex-wrap gap-1 p-1 bg-slate-50 rounded-lg mb-4 w-fit border border-slate-200">
      <div
        onClick={() => setActiveTab('DIARIO')}
        className={cn(
          "px-6 py-2.5 text-xs font-bold rounded-md transition-all duration-200 ease-in-out cursor-pointer select-none",
          activeTab === 'DIARIO' 
            ? "bg-white text-slate-950 shadow-sm border border-slate-200" 
            : "text-slate-500 hover:text-slate-950 hover:bg-slate-100/50"
        )}
      >
        Ads Diário
      </div>
      {campaignTabs.map((group) => {
        const tabKey = String(group.id);
        return (
          <div
            key={tabKey}
            onClick={() => setActiveTab(tabKey)}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-md transition-all duration-200 ease-in-out cursor-pointer select-none",
              activeTab === tabKey 
                ? "bg-white text-slate-950 shadow-sm border border-slate-200" 
                : "text-slate-500 hover:text-slate-950 hover:bg-slate-100/50"
            )}
          >
            <span>{group.name}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleDeleteGroup(group.id, group.name);
              }}
              className="text-slate-400 hover:text-rose-600 hover:bg-rose-50 p-0.5 rounded transition-all ml-1"
              title="Excluir campanha"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>

    <Dialog open={nameCampaignOpen} onOpenChange={setNameCampaignOpen}>"""
    
    replacement_5 = """  if (isLoading) return <div className="flex h-48 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#0070f3]" /></div>
  return <div className="w-full space-y-4 text-slate-900">

    <Dialog open={nameCampaignOpen} onOpenChange={setNameCampaignOpen}>"""
    content = content.replace(target_5, replacement_5, 1)
    
    with open('frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx', 'w', encoding='utf-8') as f:
        f.write(content)

apply_ui()
