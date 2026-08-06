import re

def refine_styling():
    filepath = 'frontend/src/components/modules/sales/ProductRow.tsx'
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # 1. Left Column (Marketplaces list)
    old_left_mkt = """        {/* Left Column: Marketplaces */}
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

    new_left_mkt = """        {/* Left Column: Marketplaces */}
        <div className="w-full lg:w-[240px] shrink-0 space-y-1">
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
                            "w-full flex items-center justify-between px-4 py-2.5 rounded-xl transition-colors",
                            isActive
                                ? "bg-slate-100 font-semibold text-slate-800"
                                : "font-medium text-slate-700 hover:bg-slate-50"
                        )}
                    >
                        <div className="flex items-center gap-3">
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
                            <span>{formatMarketplaceLabel(mktId)}</span>
                        </div>
                    </button>
                )
            })}

            <div className="relative pt-2 px-4">
                <button
                    className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    onClick={(e) => { e.stopPropagation(); onSetAddingMktGroupId(addingMktGroupId === group.id ? null : group.id); }}
                >
                    Add Marketplace
                </button>"""

    # 2. Day Cards
    old_day_cards = """                        {/* The 7 Day Cards */}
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

    new_day_cards = """                        {/* The 7 Day Cards */}
                        <div className="flex gap-4 overflow-x-auto pb-2">
                            {m.days.map((day: any, i: number) => {
                                const isDayActive = activeDetailedDay === day.date;
                                return (
                                    <div key={day.date} onClick={() => setActiveDetailedDay(isDayActive ? null : day.date)} className={cn("flex flex-col items-center justify-between w-40 min-w-[160px] h-48 rounded-2xl shadow-sm p-5 text-center cursor-pointer transition-colors", isDayActive ? 'bg-slate-50 border-2 border-purple-500' : 'bg-white border border-slate-200 hover:border-slate-300')}>
                                        <div className="space-y-1">
                                            <div className="text-xl font-bold text-slate-900">
                                                <span className={cn("text-xs uppercase tracking-widest mr-1", isDayActive ? "text-purple-600" : "text-slate-400")}>{DAYS_SHORT[i]}</span>
                                                {formatDateLabel(day.date)}
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 w-full gap-2 py-3 border-y border-slate-200/50">
                                            <div className="flex flex-col items-center">
                                                <span className="text-[10px] font-semibold text-slate-500 uppercase">ACOS</span>
                                                <span className={cn("text-sm font-bold", isDayActive ? "text-purple-600" : "text-slate-400")}>{formatOptionalPct(day.acos) || '--'}</span>
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-[10px] font-semibold text-slate-500 uppercase">TACOS</span>
                                                <span className={cn("text-sm font-bold", isDayActive ? "text-green-600" : "text-slate-400")}>{formatOptionalPct(day.tacos) || '--'}</span>
                                            </div>
                                        </div>
                                        <button className={cn("text-xs font-bold uppercase tracking-tight transition-colors", isDayActive ? "text-purple-600" : "text-slate-500 hover:text-purple-600")}>
                                            {isDayActive ? 'Ocultar' : 'Detalhamento'}
                                        </button>
                                    </div>
                                )
                            })}
                        </div>"""

    # 3. Detailed Pane
    old_detailed_pane = """                                <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm animate-in fade-in slide-in-from-top-2">
                                    <div className="flex justify-between items-center mb-4 pb-2 border-b border-slate-100">
                                        <h4 className="text-sm font-bold text-slate-800">
                                            Detalhamento - {DAYS_SHORT[dayIndex]} ({formatDateLabel(activeDay.date)})
                                        </h4>
                                        <button onClick={() => setActiveDetailedDay(null)} className="text-xs text-slate-500 hover:text-slate-700 font-medium">
                                            Ocultar Detalhamento
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-4">
                                        <DailyInputCell serverValue={activeDay.budget} type="spent" label="Investimento" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'budget', v)} />
                                        <DailyInputCell serverValue={activeDay.total_orders} type="orders" label="Total Pedidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'total_orders', v)} />
                                        <DailyInputCell serverValue={activeDay.spent} type="spent" label="Despesas" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'spent', v)} />
                                        <DailyInputCell serverValue={activeDay.items_sold} type="orders" label="Itens Vendidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'items_sold', v)} />
                                        <DailyInputCell serverValue={activeDay.impressions} type="orders" label="Impressões" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'impressions', v)} />
                                        <DailyInputCell serverValue={activeDay.clicks} type="orders" label="Cliques" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'clicks', v)} />
                                        <DailyInputCell serverValue={activeDay.add_to_cart} type="orders" label="Carrinho" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'add_to_cart', v)} />
                                        <DailyInputCell serverValue={activeDay.orders_with_ads} type="orders" label="Pedidos Ads" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'orders_with_ads', v)} />
                                    </div>
                                </div>"""

    new_detailed_pane = """                                <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 mt-2 animate-in fade-in slide-in-from-top-2">
                                    <div className="flex justify-between items-center mb-6">
                                        <h2 className="text-lg font-bold text-slate-900">
                                            Detalhamento - {DAYS_SHORT[dayIndex]} ({formatDateLabel(activeDay.date)})
                                        </h2>
                                        <button onClick={() => setActiveDetailedDay(null)} className="text-sm text-slate-600 hover:text-slate-900 font-medium">
                                            Ocultar Detalhamento
                                        </button>
                                    </div>
                                    <div className="flex flex-wrap gap-x-8 gap-y-4">
                                        <DailyInputCell serverValue={activeDay.budget} type="spent" label="Investimento" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'budget', v)} />
                                        <DailyInputCell serverValue={activeDay.total_orders} type="orders" label="Total Pedidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'total_orders', v)} />
                                        <DailyInputCell serverValue={activeDay.spent} type="spent" label="Despesas" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'spent', v)} />
                                        <DailyInputCell serverValue={activeDay.items_sold} type="orders" label="Itens Vendidos" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'items_sold', v)} />
                                        <DailyInputCell serverValue={activeDay.impressions} type="orders" label="Impressões" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'impressions', v)} />
                                        <DailyInputCell serverValue={activeDay.clicks} type="orders" label="Cliques" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'clicks', v)} />
                                        <DailyInputCell serverValue={activeDay.add_to_cart} type="orders" label="Carrinho" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'add_to_cart', v)} />
                                        <DailyInputCell serverValue={activeDay.orders_with_ads} type="orders" label="Pedidos Ads" step="1" onCommit={(v) => onSaveDailyField(m, activeDay.date, 'orders_with_ads', v)} />
                                    </div>
                                </section>"""

    content = content.replace(old_left_mkt, new_left_mkt)
    content = content.replace(old_day_cards, new_day_cards)
    content = content.replace(old_detailed_pane, new_detailed_pane)

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

    # 4. DailyInputCell.tsx refinement
    filepath_cell = 'frontend/src/components/modules/sales/DailyInputCell.tsx'
    with open(filepath_cell, 'r', encoding='utf-8') as f:
        cell_content = f.read()

    old_cell = """  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
        {label}
      </label>
      {isFocused ? (
        <input
          autoFocus
          type="number"
          step={step}
          value={localValue}
          onChange={handleChange}
          onBlur={handleBlur}
          className={className}
          placeholder="0"
        />
      ) : (
        <div
          onClick={() => setIsFocused(true)}
          className="text-sm font-bold text-slate-900 py-0.5 px-1 -mx-1 rounded hover:bg-slate-100/60 cursor-pointer transition-colors"
          title="Clique para editar"
        >
          {formattedDisplay()}
        </div>
      )}
    </div>
  )"""

    new_cell = """  return (
    <div className="flex flex-col gap-2 min-w-[120px]">
      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">
        {label}
      </span>
      {isFocused ? (
        <input
          autoFocus
          type="number"
          step={step}
          value={localValue}
          onChange={handleChange}
          onBlur={handleBlur}
          className={className}
          placeholder="0"
        />
      ) : (
        <div
          onClick={() => setIsFocused(true)}
          className="text-sm font-bold text-slate-800 cursor-pointer hover:bg-slate-50 transition-colors"
          title="Clique para editar"
        >
          {formattedDisplay()}
        </div>
      )}
    </div>
  )"""

    cell_content = cell_content.replace(old_cell, new_cell)
    with open(filepath_cell, 'w', encoding='utf-8') as f:
        f.write(cell_content)

    print("Success")

refine_styling()
