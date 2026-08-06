import re

def replace_export():
    with open('frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx', 'r', encoding='utf-8') as f:
        content = f.read()
        
    start_str = "    // === ABA \"Dados\" (hidden data source) ==="
    end_str = "    const buffer = await workbook.xlsx.writeBuffer();"
    
    # Locate the chunk
    start_idx = content.find(start_str)
    end_idx = content.find(end_str)
    
    if start_idx == -1 or end_idx == -1:
        print("Could not find start or end bounds.")
        return
        
    new_code = """    // === ABA "Dados" (hidden data source) ===
    const wsDados = workbook.addWorksheet('Dados');
    wsDados.state = 'hidden';

    const dayOptions = DAYS_SHORT.map((ds, i) => {
      const dayDate = refRow?.days[i]?.date || '';
      const dateLabel = dayDate ? formatDateLabel(dayDate) : '';
      return `${DAYS_FULL[i]} ${dateLabel}`.trim();
    });

    dayOptions.forEach((dayStr, i) => {
      const startCol = 3 + (i * 7);
      wsDados.getRow(1).getCell(startCol).value = dayStr;
    });

    const categories = new Map<string, { row: typeof activeData[0], originalIndex: number }[]>();

    activeData.forEach((row, pIdx) => {
      const dr = wsDados.getRow(pIdx + 2);
      const title = row.product_name || row.group_code || row.product_sku;
      dr.getCell(1).value = title;
      dr.getCell(2).value = row.marketplace || row.channel || '-';

      DAYS_SHORT.forEach((_ds, dayIdx) => {
        const day = row.days[dayIdx];
        const startCol = 3 + (dayIdx * 7);
        if (day) {
          dr.getCell(startCol).value = day.spent;
          dr.getCell(startCol + 1).value = day.orders_with_ads;
          dr.getCell(startCol + 2).value = day.total_orders || 0;
          
          dr.getCell(startCol + 3).value = day.acos != null ? day.acos / 100 : ((day.spent > 0 && day.orders_with_ads === 0) ? 0 : '--');
          dr.getCell(startCol + 4).value = day.tacos != null ? day.tacos / 100 : ((day.spent > 0 && day.total_orders === 0) ? 0 : '--');
          
          const adsRev = (day.acos && day.acos > 0) ? (day.spent / (day.acos / 100)) : 0;
          const totRev = (day.tacos && day.tacos > 0) ? (day.spent / (day.tacos / 100)) : 0;
          dr.getCell(startCol + 5).value = adsRev;
          dr.getCell(startCol + 6).value = totRev;
        } else {
          dr.getCell(startCol).value = 0;
          dr.getCell(startCol + 1).value = 0;
          dr.getCell(startCol + 2).value = 0;
          dr.getCell(startCol + 3).value = '--';
          dr.getCell(startCol + 4).value = '--';
          dr.getCell(startCol + 5).value = 0;
          dr.getCell(startCol + 6).value = 0;
        }
      });

      const isCampanha = row.ads_category === 'CAMPANHA';
      let categoryName = 'Ads Diário';
      if (isCampanha && row.ads_group_id) {
        categoryName = adsGroups.find(g => g.id === row.ads_group_id)?.name || `Campanha ${row.ads_group_id}`;
      }
      const safeName = categoryName.replace(/[\\\\/?*[\\]]/g, '').substring(0, 31);
      
      if (!categories.has(safeName)) {
        categories.set(safeName, []);
      }
      categories.get(safeName)!.push({ row, originalIndex: pIdx });
    });

    categories.forEach((items, categoryName) => {
      const wsConsulta = workbook.addWorksheet(categoryName);

      wsConsulta.getRow(1).getCell(1).value = '🔽 SELECIONE O DIA:';
      wsConsulta.getRow(1).getCell(1).font = { bold: true, size: 12 };
      const selectorCell = wsConsulta.getRow(1).getCell(2);
      selectorCell.value = dayOptions[0];
      selectorCell.font = { bold: true, size: 12, color: { argb: 'FF1D4ED8' } };
      selectorCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };

      selectorCell.dataValidation = {
        type: 'list',
        allowBlank: false,
        formulae: [`"${dayOptions.join(',')}"`],
        showErrorMessage: true,
        errorTitle: 'Dia inválido',
        error: 'Selecione um dia da lista.',
      };

      wsConsulta.getRow(1).getCell(weeklyStartCol).value = '📊 RESUMO SEMANAL';
      wsConsulta.getRow(1).getCell(weeklyStartCol).font = { bold: true, size: 14 };

      const cr = 3;
      const hRow = wsConsulta.getRow(cr);
      
      headers.forEach((h, i) => {
        const c = hRow.getCell(i + 1);
        c.value = h;
        c.font = whiteBold;
        c.fill = darkBg;
        c.alignment = { horizontal: 'center' };
      });

      weeklyHeaders.forEach((h, i) => {
        const c = hRow.getCell(weeklyStartCol + i);
        c.value = h;
        c.font = whiteBold;
        c.fill = darkBg;
        c.alignment = { horizontal: 'center' };
      });

      wsConsulta.getColumn(50).hidden = true;
      wsConsulta.getColumn(51).hidden = true;

      const numRows = items.length;
      let wTotalSpent = 0;
      let wTotalSalesAds = 0;
      let wTotalOrders = 0;
      let wTotalAdsRevenue = 0;
      let wTotalRevenue = 0;

      items.forEach((item, pIdx) => {
        const { row, originalIndex } = item;
        const rowNum = cr + 1 + pIdx;
        const dr = wsConsulta.getRow(rowNum);
        const title = row.product_name || row.group_code || row.product_sku;
        
        dr.getCell(1).value = title;
        dr.getCell(2).value = row.marketplace || row.channel || '-';

        const matchFormula = `MATCH($B$1, Dados!$C$1:$BZ$1, 0)`;
        dr.getCell(3).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 0)` };
        dr.getCell(3).numFmt = '"R$" #,##0.00';
        
        dr.getCell(4).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 1)` };
        dr.getCell(5).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 2)` };
        dr.getCell(6).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 3)` };
        dr.getCell(6).numFmt = '0.0%';
        dr.getCell(7).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 4)` };
        dr.getCell(7).numFmt = '0.0%';
        
        dr.getCell(50).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 5)` };
        dr.getCell(51).value = { formula: `OFFSET(Dados!$B${originalIndex + 2}, 0, ${matchFormula} + 6)` };
        
        const bg = pIdx % 2 === 0 ? 'FFF8FAFC' : 'FFF1F5F9';
        for (let c = 1; c <= 7; c++) {
          if (!dr.getCell(c).fill || (dr.getCell(c).fill as ExcelJS.FillPattern).fgColor === undefined) {
            dr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
          }
          if (c >= 2) dr.getCell(c).alignment = { horizontal: 'center' };
        }

        const totalSpent = row.days.reduce((s, d) => s + (d?.spent || 0), 0);
        const totalSales = row.days.reduce((s, d) => s + (d?.orders_with_ads || 0), 0);
        const totalOrders = row.days.reduce((s, d) => s + (d?.total_orders || 0), 0);
        const wAvgAcos = row.weekly_acos;
        const wAvgTacos = row.weekly_tacos;

        const rowAdsRevenue = (wAvgAcos && wAvgAcos > 0) ? (totalSpent / (wAvgAcos / 100)) : 0;
        const rowTotalRevenue = (wAvgTacos && wAvgTacos > 0) ? (totalSpent / (wAvgTacos / 100)) : 0;

        wTotalSpent += totalSpent;
        wTotalSalesAds += totalSales;
        wTotalOrders += totalOrders;
        wTotalAdsRevenue += rowAdsRevenue;
        wTotalRevenue += rowTotalRevenue;

        dr.getCell(weeklyStartCol).value = title;
        dr.getCell(weeklyStartCol + 1).value = row.marketplace || row.channel || '-';
        dr.getCell(weeklyStartCol + 2).value = totalSpent;
        dr.getCell(weeklyStartCol + 2).numFmt = '"R$" #,##0.00';
        dr.getCell(weeklyStartCol + 3).value = totalSales;
        dr.getCell(weeklyStartCol + 4).value = totalOrders;
        dr.getCell(weeklyStartCol + 5).value = wAvgAcos != null ? `${wAvgAcos.toFixed(1)}%` : '--';
        dr.getCell(weeklyStartCol + 6).value = wAvgTacos != null ? `${wAvgTacos.toFixed(1)}%` : '--';

        if (wAvgAcos != null && wAvgAcos < 5) dr.getCell(weeklyStartCol + 5).fill = greenBg;
        else if (wAvgAcos != null && wAvgAcos < 7) dr.getCell(weeklyStartCol + 5).fill = yellowBg;
        else if (wAvgAcos != null && totalSales > 0) dr.getCell(weeklyStartCol + 5).fill = redBg;

        if (wAvgTacos != null && wAvgTacos < 3) dr.getCell(weeklyStartCol + 6).fill = greenBg;
        else if (wAvgTacos != null && wAvgTacos < 5) dr.getCell(weeklyStartCol + 6).fill = yellowBg;
        else if (wAvgTacos != null) dr.getCell(weeklyStartCol + 6).fill = redBg;

        for (let c = weeklyStartCol; c <= weeklyStartCol + 6; c++) {
          if (!dr.getCell(c).fill || (dr.getCell(c).fill as ExcelJS.FillPattern).fgColor === undefined) {
            dr.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
          }
          if (c >= weeklyStartCol + 1) dr.getCell(c).alignment = { horizontal: 'center' };
        }
      });

      wsConsulta.addConditionalFormatting({
        ref: `F4:F${cr + 1 + numRows - 1}`,
        rules: [
          { type: 'expression', formulae: ['AND(ISNUMBER(F4), F4>=0, F4<0.05)'], style: { fill: greenBg, font: { color: { argb: 'FF000000' } } }, priority: 1 },
          { type: 'expression', formulae: ['AND(ISNUMBER(F4), F4>=0.05, F4<0.07)'], style: { fill: yellowBg, font: { color: { argb: 'FF000000' } } }, priority: 2 },
          { type: 'expression', formulae: ['AND(ISNUMBER(F4), F4>=0.07)'], style: { fill: redBg, font: { color: { argb: 'FF000000' } } }, priority: 3 }
        ]
      });
      wsConsulta.addConditionalFormatting({
        ref: `G4:G${cr + 1 + numRows - 1}`,
        rules: [
          { type: 'expression', formulae: ['AND(ISNUMBER(G4), G4>=0, G4<0.03)'], style: { fill: greenBg, font: { color: { argb: 'FF000000' } } }, priority: 1 },
          { type: 'expression', formulae: ['AND(ISNUMBER(G4), G4>=0.03, G4<0.05)'], style: { fill: yellowBg, font: { color: { argb: 'FF000000' } } }, priority: 2 },
          { type: 'expression', formulae: ['AND(ISNUMBER(G4), G4>=0.05)'], style: { fill: redBg, font: { color: { argb: 'FF000000' } } }, priority: 3 }
        ]
      });

      const sumRowNum = cr + 1 + numRows;
      const sumRow = wsConsulta.getRow(sumRowNum);
      sumRow.getCell(1).value = 'TOTAL DO DIA';
      sumRow.getCell(1).font = { bold: true };
      sumRow.getCell(3).value = { formula: `SUM(C4:C${sumRowNum - 1})` };
      sumRow.getCell(3).numFmt = '"R$" #,##0.00';
      sumRow.getCell(4).value = { formula: `SUM(D4:D${sumRowNum - 1})` };
      sumRow.getCell(5).value = { formula: `SUM(E4:E${sumRowNum - 1})` };
      sumRow.getCell(6).value = { formula: `IF(SUM(AX4:AX${sumRowNum - 1})>0, SUM(C4:C${sumRowNum - 1})/SUM(AX4:AX${sumRowNum - 1}), "--")` };
      sumRow.getCell(6).numFmt = '0.0%';
      sumRow.getCell(7).value = { formula: `IF(SUM(AY4:AY${sumRowNum - 1})>0, SUM(C4:C${sumRowNum - 1})/SUM(AY4:AY${sumRowNum - 1}), "--")` };
      sumRow.getCell(7).numFmt = '0.0%';

      for (let c = 1; c <= 7; c++) {
        sumRow.getCell(c).fill = summaryBg;
        sumRow.getCell(c).font = { ...sumRow.getCell(c).font, bold: true };
        if (c >= 2) sumRow.getCell(c).alignment = { horizontal: 'center' };
      }

      sumRow.getCell(weeklyStartCol).value = 'TOTAL DA SEMANA';
      sumRow.getCell(weeklyStartCol).font = { bold: true };
      sumRow.getCell(weeklyStartCol + 2).value = wTotalSpent;
      sumRow.getCell(weeklyStartCol + 2).numFmt = '"R$" #,##0.00';
      sumRow.getCell(weeklyStartCol + 3).value = wTotalSalesAds;
      sumRow.getCell(weeklyStartCol + 4).value = wTotalOrders;
      const gAvgAcos = wTotalAdsRevenue > 0 ? (wTotalSpent / wTotalAdsRevenue * 100) : 0;
      const gAvgTacos = wTotalRevenue > 0 ? (wTotalSpent / wTotalRevenue * 100) : 0;
      sumRow.getCell(weeklyStartCol + 5).value = wTotalAdsRevenue > 0 ? `${gAvgAcos.toFixed(1)}%` : '--';
      sumRow.getCell(weeklyStartCol + 6).value = wTotalRevenue > 0 ? `${gAvgTacos.toFixed(1)}%` : '--';
      for (let c = weeklyStartCol; c <= weeklyStartCol + 6; c++) {
        sumRow.getCell(c).fill = summaryBg;
        sumRow.getCell(c).font = { ...sumRow.getCell(c).font, bold: true };
        if (c >= weeklyStartCol + 1) sumRow.getCell(c).alignment = { horizontal: 'center' };
      }

      let wCr = sumRowNum + 3;
      wsConsulta.getRow(wCr).getCell(1).value = '📊 DETALHAMENTO DA SEMANA';
      wsConsulta.getRow(wCr).getCell(1).font = { bold: true, size: 14 };
      wCr += 2;

      const maxProductsPerTable = 3;
      const chunks: typeof items[] = [];
      for (let i = 0; i < items.length; i += maxProductsPerTable) {
        chunks.push(items.slice(i, i + maxProductsPerTable));
      }

      chunks.forEach((chunk, chunkIdx) => {
        if (chunkIdx > 0) wCr += 2;

        const superRow = wsConsulta.getRow(wCr);
        superRow.getCell(1).value = 'Dia';
        superRow.getCell(1).fill = darkBg;
        superRow.getCell(1).font = whiteBold;

        let wCol = 2;
        chunk.forEach(({ row }, pIdx) => {
          const startCol = wCol;
          const endCol = wCol + 4;
          wsConsulta.mergeCells(wCr, startCol, wCr, endCol);
          const title = row.product_name || row.group_code || row.product_sku;
          const cell = superRow.getCell(startCol);
          cell.value = title;
          cell.alignment = { horizontal: 'center' };
          cell.font = whiteBold;
          cell.fill = pIdx % 2 === 0 ? darkBg : accentBg;
          wCol = endCol + 1;
        });
        wCr++;

        const subRow = wsConsulta.getRow(wCr);
        subRow.getCell(1).value = '';
        let sc = 2;
        chunk.forEach(() => {
          subRow.getCell(sc).value = 'Gasto';
          subRow.getCell(sc).font = { bold: true, size: 9 };
          subRow.getCell(sc + 1).value = 'Vendas por Ads';
          subRow.getCell(sc + 1).font = { bold: true, size: 9 };
          subRow.getCell(sc + 2).value = 'Vendas Totais';
          subRow.getCell(sc + 2).font = { bold: true, size: 9 };
          subRow.getCell(sc + 3).value = 'ACOS';
          subRow.getCell(sc + 3).font = { bold: true, size: 9 };
          subRow.getCell(sc + 4).value = 'TACOS';
          subRow.getCell(sc + 4).font = { bold: true, size: 9 };
          for (let i = 0; i < 5; i++) subRow.getCell(sc + i).alignment = { horizontal: 'center' };
          sc += 5;
        });
        wCr++;

        DAYS_SHORT.forEach((wDayLabel, wDayIdx) => {
          const dataRow = wsConsulta.getRow(wCr);
          const wDayDate = refRow?.days[wDayIdx]?.date || '';
          dataRow.getCell(1).value = `${wDayLabel} ${wDayDate ? formatDateLabel(wDayDate) : ''}`;

          let dc = 2;
          chunk.forEach(({ row }) => {
            const wDay = row.days[wDayIdx];
            if (wDay) {
              dataRow.getCell(dc).value = wDay.spent;
              dataRow.getCell(dc).numFmt = '"R$" #,##0.00';
              dataRow.getCell(dc + 1).value = wDay.orders_with_ads;
              dataRow.getCell(dc + 2).value = wDay.total_orders;
              dataRow.getCell(dc + 3).value = getAcosDisplay(wDay.acos, wDay.spent, wDay.orders_with_ads);
              if (wDay.acos != null) {
                if (wDay.acos < 5) dataRow.getCell(dc + 3).fill = greenBg;
                else if (wDay.acos < 7) dataRow.getCell(dc + 3).fill = yellowBg;
                else dataRow.getCell(dc + 3).fill = redBg;
              }
              if (wDay.spent > 0 && wDay.orders_with_ads === 0) dataRow.getCell(dc + 3).fill = redBg;
              
              dataRow.getCell(dc + 4).value = getAcosDisplay(wDay.tacos, wDay.spent, wDay.total_orders);
              if (wDay.tacos != null) {
                if (wDay.tacos < 3) dataRow.getCell(dc + 4).fill = greenBg;
                else if (wDay.tacos < 5) dataRow.getCell(dc + 4).fill = yellowBg;
                else dataRow.getCell(dc + 4).fill = redBg;
              }
              if (wDay.spent > 0 && (wDay.total_orders || 0) === 0) dataRow.getCell(dc + 4).fill = redBg;
              
              for (let i = 0; i < 5; i++) dataRow.getCell(dc + i).alignment = { horizontal: 'center' };
            }
            dc += 5;
          });
          wCr++;
        });
      });

      wsConsulta.columns.forEach(c => { c.width = 16; });
      wsConsulta.getColumn(1).width = 28;
      wsConsulta.getColumn(weeklyStartCol).width = 28;
    });

"""

    content = content[:start_idx] + new_code + content[end_idx:]
    with open('frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx', 'w', encoding='utf-8') as f:
        f.write(content)

replace_export()
