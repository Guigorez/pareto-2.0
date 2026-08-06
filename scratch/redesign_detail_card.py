import re

def redesign_detail_card():
    filepath = 'frontend/src/components/modules/sales/ProductRow.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Left Column (Marketplaces list)
    # Replace AstryxButton in left column with clean text button matching Image 1
    old_left_mkt = """        {/* Left Column: Marketplaces */}
        <div className="w-full lg:w-[240px] shrink-0 space-y-2">
            {group.marketplaces.map((m: any) => {
                const mktId = m.marketplace ?? m.channel;
                const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);
                const rowId = getRowId(m);
                const isSelected = selectedForDelete.has(rowId);
                return (
                    <AstryxButton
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
                    />
                )
            })}

            <div className="relative pt-2">
                <AstryxButton
                    variant="ghost"
                    width="100%"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                    label="+ Add Marketplace"
                />"""

    new_left_mkt = """        {/* Left Column: Marketplaces */}
        <div className="w-full lg:w-[200px] shrink-0 space-y-3 pt-2">
            {group.marketplaces.map((m: any) => {
                const mktId = m.marketplace ?? m.channel;
                const isActive = activeMarketplace === mktId || (group.marketplaces[0] === m && !activeMarketplace);
                const rowId = getRowId(m);
                const isSelected = selectedForDelete.has(rowId);
                return (
                    <button
                        key={mktId}
                        onClick={(e) => { e.stopPropagation(); setActiveDetailedDay(null); onSelectMarketplace(group.id, mktId); }}
                        className={cn(
                            "w-full text-left px-3 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2",
                            isActive
                                ? "text-slate-900 font-bold bg-white/80 shadow-sm"
                                : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/50"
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
                        {formatMarketplaceLabel(mktId)}
                    </button>
                )
            })}

            <div className="relative pt-2">
                <button
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                >
                    Add Marketplace
                </button>"""

    # 2. Day Cards (Matching Image 1: SEG 27/07 on one line, ACOS/TACOS, divider, OCULTAR/DETALHAMENTO in uppercase)
    old_day_cards = """                        {/* The 7 Day Cards */}
                        <div className="grid grid-cols-7 gap-2">
                            {m.days.map((day: any, i: number) => {
                                const isDayActive = activeDetailedDay === day.date;
                                return (
                                    <div key={day.date} className={cn("border rounded-lg flex flex-col bg-white overflow-hidden transition-all", isDayActive ? 'ring-2 ring-purple-500 border-transparent shadow-md' : 'border-slate-200')}>
                                        <div className="p-3 text-center border-b border-slate-100 flex flex-col items-center">
                                            <span className="text-xs font-bold text-slate-700">{DAYS_SHORT[i]}</span>
                                            <span className="text-[11px] font-bold text-slate-900">{formatDateLabel(day.date)}</span>
                                        </div>
                                        <div className="p-2 flex flex-col gap-1 items-center flex-1 justify-center min-h-[60px]">
                                            <div className="flex justify-between w-full text-[9px] uppercase font-bold text-slate-400">
                                                <span className="flex-1 text-center">ACOS</span>
                                                <span className="flex-1 text-center">TACOS</span>
                                            </div>
                                            <div className="flex justify-between w-full text-xs font-bold">
                                                <span className="flex-1 text-center text-[#0070f3]">{formatOptionalPct(day.acos) || '--'}</span>
                                                <span className="flex-1 text-center text-[#4ade80]">{formatOptionalPct(day.tacos) || '--'}</span>
                                            </div>
                                        </div>
                                        <button 
                                            onClick={() => setActiveDetailedDay(isDayActive ? null : day.date)}
                                            className="w-full text-[10px] font-bold text-slate-500 py-2 border-t border-slate-100 hover:bg-slate-50 hover:text-slate-800 transition-colors"
                                        >
                                            {isDayActive ? 'Ocultar' : 'Detalhamento'}
                                        </button>
                                    </div>
                                )
                            })}
                        </div>"""

    new_day_cards = """                        {/* The 7 Day Cards */}
                        <div className="grid grid-cols-7 gap-3">
                            {m.days.map((day: any, i: number) => {
                                const isDayActive = activeDetailedDay === day.date;
                                return (
                                    <div key={day.date} className={cn("border rounded-xl flex flex-col bg-white overflow-hidden transition-all shadow-sm", isDayActive ? 'border-slate-400 ring-1 ring-slate-400 shadow-md' : 'border-slate-200/80 hover:border-slate-300')}>
                                        <div className="py-3 px-2 text-center flex items-center justify-center gap-1.5 border-b border-slate-100">
                                            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{DAYS_SHORT[i]}</span>
                                            <span className="text-sm font-extrabold text-slate-900">{formatDateLabel(day.date)}</span>
                                        </div>
                                        <div className="p-3 flex flex-col gap-2 items-center flex-1 justify-center min-h-[60px]">
                                            <div className="flex justify-between w-full text-[9px] uppercase font-semibold text-slate-400 tracking-wider">
                                                <span className="flex-1 text-center">ACOS</span>
                                                <span className="flex-1 text-center">TACOS</span>
                                            </div>
                                            <div className="flex justify-between w-full text-xs font-medium text-slate-400">
                                                <span className="flex-1 text-center">{formatOptionalPct(day.acos) || '--'}</span>
                                                <span className="flex-1 text-center">{formatOptionalPct(day.tacos) || '--'}</span>
                                            </div>
                                        </div>
                                        <div className="border-t border-slate-100" />
                                        <button 
                                            onClick={() => setActiveDetailedDay(isDayActive ? null : day.date)}
                                            className="w-full text-[10px] font-bold uppercase tracking-wider text-slate-600 py-2.5 hover:bg-slate-50 hover:text-slate-900 transition-colors text-center"
                                        >
                                            {isDayActive ? 'OCULTAR' : 'DETALHAMENTO'}
                                        </button>
                                    </div>
                                )
                            })}
                        </div>"""

    # 3. Fix duplicated labels in Detailed Pane
    old_detailed_pane = """                                    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-4">
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Investimento</label>
                                            <DailyInputCell serverValue={activeDay.budget} type="spent" label="Investimento" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'budget', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Total Pedidos</label>
                                            <DailyInputCell serverValue={activeDay.total_orders} type="orders" label="Total Pedidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'total_orders', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Despesas</label>
                                            <DailyInputCell serverValue={activeDay.spent} type="spent" label="Despesas" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'spent', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Itens Vendidos</label>
                                            <DailyInputCell serverValue={activeDay.items_sold} type="orders" label="Itens Vendidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'items_sold', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Impressões</label>
                                            <DailyInputCell serverValue={activeDay.impressions} type="orders" label="Impressões" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'impressions', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Cliques</label>
                                            <DailyInputCell serverValue={activeDay.clicks} type="orders" label="Cliques" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'clicks', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Carrinho</label>
                                            <DailyInputCell serverValue={activeDay.add_to_cart} type="orders" label="Carrinho" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'add_to_cart', v)} />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Pedidos Ads</label>
                                            <DailyInputCell serverValue={activeDay.orders_with_ads} type="orders" label="Pedidos Ads" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'orders_with_ads', v)} />
                                        </div>
                                    </div>"""

    new_detailed_pane = """                                    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-4">
                                        <DailyInputCell serverValue={activeDay.budget} type="spent" label="Investimento" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'budget', v)} />
                                        <DailyInputCell serverValue={activeDay.total_orders} type="orders" label="Total Pedidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'total_orders', v)} />
                                        <DailyInputCell serverValue={activeDay.spent} type="spent" label="Despesas" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'spent', v)} />
                                        <DailyInputCell serverValue={activeDay.items_sold} type="orders" label="Itens Vendidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'items_sold', v)} />
                                        <DailyInputCell serverValue={activeDay.impressions} type="orders" label="Impressões" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'impressions', v)} />
                                        <DailyInputCell serverValue={activeDay.clicks} type="orders" label="Cliques" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'clicks', v)} />
                                        <DailyInputCell serverValue={activeDay.add_to_cart} type="orders" label="Carrinho" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'add_to_cart', v)} />
                                        <DailyInputCell serverValue={activeDay.orders_with_ads} type="orders" label="Pedidos Ads" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'orders_with_ads', v)} />
                                    </div>"""

    content = content.replace(old_left_mkt, new_left_mkt)
    content = content.replace(old_day_cards, new_day_cards)
    content = content.replace(old_detailed_pane, new_detailed_pane)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
        print("Success")

redesign_detail_card()
