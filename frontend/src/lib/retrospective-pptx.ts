import type { MonthlyRetrospectiveResponse } from '@/types/retrospective'

// Color palette (hex without # as required by pptxgenjs)
const COLORS = {
  bgDark: '0F172A',      // Slate 900
  cardBg: '1E293B',      // Slate 800
  cardBorder: '334155',  // Slate 700
  primary: '6366F1',     // Indigo 500
  primaryLight: '818CF8',// Indigo 400
  emerald: '10B981',     // Emerald 500
  emeraldLight: '34D399',// Emerald 400
  emeraldMuted: '064E3B',// Emerald 900
  amber: 'F59E0B',       // Amber 500
  amberLight: 'FCD34D',  // Amber 300
  rose: 'F43F5E',        // Rose 500
  textWhite: 'FFFFFF',   // White
  textMuted: '94A3B8',   // Slate 400
  textDim: '64748B',     // Slate 500
  heat0: '1E293B',       // Slate 800 (no orders)
  heat1: '064E3B',       // Dark green
  heat2: '047857',       // Medium green
  heat3: '059669',       // Bright green
  heat4: '10B981',       // Peak green
}

const FONT_TITLE = 'Arial'
const FONT_BODY = 'Arial'

function formatBrl(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(val)
}

export async function generateRetrospectivePptx(
  data: MonthlyRetrospectiveResponse
): Promise<void> {
  const pptxgen = (await import('pptxgenjs')).default
  const pres = new pptxgen()

  pres.layout = 'LAYOUT_16x9' // 10" x 5.625"
  pres.author = 'Pareto 3.0'
  pres.company = 'Pareto Operações & Vendas'
  pres.title = `Retrospectiva ${data.period.month_name}`
  pres.subject = 'Fechamento Mensal e Performance Operacional'

  // Helper for adding slide header
  const addSlideHeader = (
    slide: any,
    category: string,
    title: string,
    subtitle: string
  ) => {
    slide.background = { color: COLORS.bgDark }

    // Category pill
    slide.addText(category.toUpperCase(), {
      x: 0.8,
      y: 0.4,
      w: 4.0,
      h: 0.25,
      fontSize: 9,
      fontFace: FONT_BODY,
      color: COLORS.primaryLight,
      bold: true,
      charSpacing: 2,
      margin: 0,
    })

    // Slide Title
    slide.addText(title, {
      x: 0.8,
      y: 0.65,
      w: 7.0,
      h: 0.45,
      fontSize: 20,
      fontFace: FONT_TITLE,
      color: COLORS.textWhite,
      bold: true,
      margin: 0,
    })

    // Subtitle
    slide.addText(subtitle, {
      x: 0.8,
      y: 1.1,
      w: 8.4,
      h: 0.3,
      fontSize: 10,
      fontFace: FONT_BODY,
      color: COLORS.textMuted,
      margin: 0,
    })

    // Month Badge (Right)
    slide.addShape(pres.ShapeType.roundRect, {
      x: 7.8,
      y: 0.45,
      w: 1.4,
      h: 0.35,
      rectRadius: 0.1,
      fill: { color: COLORS.cardBg },
      line: { color: COLORS.cardBorder, width: 1 },
    })
    slide.addText(data.period.month_name, {
      x: 7.8,
      y: 0.45,
      w: 1.4,
      h: 0.35,
      fontSize: 9,
      fontFace: FONT_BODY,
      color: COLORS.textMuted,
      bold: true,
      align: 'center',
      valign: 'middle',
      margin: 0,
    })
  }

  // =========================================================================
  // SLIDE 1: CAPA EXECUTIVA
  // =========================================================================
  {
    const slide = pres.addSlide()
    slide.background = { color: COLORS.bgDark }

    // Decorative glow shape top-left
    slide.addShape(pres.ShapeType.ellipse, {
      x: -1,
      y: -1,
      w: 5,
      h: 5,
      fill: { color: COLORS.primary, transparency: 85 },
      line: { color: COLORS.primary, transparency: 100 },
    })

    // Tag
    slide.addText('PARETO 3.0 • FECHAMENTO MENSAL', {
      x: 1.0,
      y: 1.2,
      w: 8.0,
      h: 0.3,
      fontSize: 11,
      fontFace: FONT_BODY,
      color: COLORS.emeraldLight,
      bold: true,
      charSpacing: 3,
      margin: 0,
    })

    // Title
    slide.addText(`Retrospectiva\n${data.period.month_name}`, {
      x: 1.0,
      y: 1.6,
      w: 8.0,
      h: 1.4,
      fontSize: 34,
      fontFace: FONT_TITLE,
      color: COLORS.textWhite,
      bold: true,
      lineSpacingMultiple: 1.1,
      margin: 0,
    })

    // Description
    slide.addText(
      'Visão consolidada de vendas, mapa de calor de pedidos (7x24), catálogo de produtos, tráfego e saúde operacional.',
      {
        x: 1.0,
        y: 3.1,
        w: 6.5,
        h: 0.5,
        fontSize: 12,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        margin: 0,
      }
    )

    // 3 Highlight KPI Cards at bottom
    const kpis = [
      {
        label: 'FATURAMENTO DO MÊS',
        val: formatBrl(data.summary.total_revenue),
        sub: data.summary.revenue_growth_pct !== null
          ? `${data.summary.revenue_growth_pct >= 0 ? '+' : ''}${data.summary.revenue_growth_pct}% vs mês anterior`
          : 'Consolidado',
        color: COLORS.emeraldLight,
      },
      {
        label: 'VOLUME DE PEDIDOS',
        val: data.summary.total_orders.toLocaleString('pt-BR'),
        sub: `${data.summary.total_items.toLocaleString('pt-BR')} itens enviados`,
        color: COLORS.primaryLight,
      },
      {
        label: 'SCORE DE SAÚDE',
        val: `${data.verdict.operational_score}/100`,
        sub: data.verdict.score_label,
        color: COLORS.amberLight,
      },
    ]

    kpis.forEach((kpi, idx) => {
      const cardX = 1.0 + idx * 2.75
      slide.addShape(pres.ShapeType.roundRect, {
        x: cardX,
        y: 3.8,
        w: 2.55,
        h: 1.3,
        rectRadius: 0.12,
        fill: { color: COLORS.cardBg },
        line: { color: COLORS.cardBorder, width: 1 },
      })

      slide.addText(kpi.label, {
        x: cardX + 0.2,
        y: 4.0,
        w: 2.15,
        h: 0.2,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        bold: true,
        margin: 0,
      })

      slide.addText(kpi.val, {
        x: cardX + 0.2,
        y: 4.25,
        w: 2.15,
        h: 0.4,
        fontSize: 18,
        fontFace: FONT_TITLE,
        color: kpi.color,
        bold: true,
        margin: 0,
      })

      slide.addText(kpi.sub, {
        x: cardX + 0.2,
        y: 4.7,
        w: 2.15,
        h: 0.25,
        fontSize: 9,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        margin: 0,
      })
    })
  }

  // =========================================================================
  // SLIDE 2: O GRANDE PANORAMA (KPIS MACRO & DIA DE OURO)
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Visão Geral',
      'O Grande Panorama do Mês',
      'Receita líquida, atingimento da meta estipulada, ticket médio e o dia de ouro das vendas.'
    )

    // 4 KPI Cards in a row
    const macroKpis = [
      {
        label: 'RECEITA LÍQUIDA',
        value: formatBrl(data.summary.total_revenue),
        extra: data.summary.revenue_growth_pct !== null
          ? `${data.summary.revenue_growth_pct >= 0 ? '+' : ''}${data.summary.revenue_growth_pct}% vs mês anterior`
          : 'Total faturado',
        color: COLORS.textWhite,
      },
      {
        label: 'PEDIDOS ENTREGUES',
        value: data.summary.total_orders.toLocaleString('pt-BR'),
        extra: `Ticket Médio: ${formatBrl(data.summary.avg_ticket)}`,
        color: COLORS.textWhite,
      },
      {
        label: 'META MENSAL',
        value: data.summary.target_achievement_pct ? `${data.summary.target_achievement_pct}%` : 'N/A',
        extra: data.summary.target_revenue ? `Meta: ${formatBrl(data.summary.target_revenue)}` : 'Sem meta definida',
        color: (data.summary.target_achievement_pct || 0) >= 100 ? COLORS.emeraldLight : COLORS.amberLight,
      },
      {
        label: 'UNIDADES VENDIDAS',
        value: data.summary.total_items.toLocaleString('pt-BR'),
        extra: `${(data.summary.total_items / Math.max(data.summary.total_orders, 1)).toFixed(1)} itens/pedido`,
        color: COLORS.textWhite,
      },
    ]

    macroKpis.forEach((kpi, i) => {
      const cardX = 0.8 + i * 2.15
      slide.addShape(pres.ShapeType.roundRect, {
        x: cardX,
        y: 1.6,
        w: 2.0,
        h: 1.35,
        rectRadius: 0.1,
        fill: { color: COLORS.cardBg },
        line: { color: COLORS.cardBorder, width: 1 },
      })

      slide.addText(kpi.label, {
        x: cardX + 0.15,
        y: 1.75,
        w: 1.7,
        h: 0.2,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        bold: true,
        margin: 0,
      })

      slide.addText(kpi.value, {
        x: cardX + 0.15,
        y: 2.0,
        w: 1.7,
        h: 0.4,
        fontSize: 17,
        fontFace: FONT_TITLE,
        color: kpi.color,
        bold: true,
        margin: 0,
      })

      slide.addText(kpi.extra, {
        x: cardX + 0.15,
        y: 2.5,
        w: 1.7,
        h: 0.3,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        margin: 0,
      })
    })

    // Big Trophy Card: "Dia de Ouro"
    if (data.summary.best_day) {
      slide.addShape(pres.ShapeType.roundRect, {
        x: 0.8,
        y: 3.2,
        w: 8.4,
        h: 1.8,
        rectRadius: 0.15,
        fill: { color: '1C1917' }, // Deep warm dark
        line: { color: COLORS.amber, width: 1.5 },
      })

      // Trophy Tag
      slide.addText('🏆 O DIA DE OURO DO MÊS', {
        x: 1.1,
        y: 3.45,
        w: 5.0,
        h: 0.25,
        fontSize: 10,
        fontFace: FONT_BODY,
        color: COLORS.amberLight,
        bold: true,
        charSpacing: 2,
        margin: 0,
      })

      slide.addText(
        `${data.summary.best_day.weekday}, dia ${data.summary.best_day.day_of_month} de ${data.period.month_name.split(' ')[0]}`,
        {
          x: 1.1,
          y: 3.75,
          w: 5.0,
          h: 0.4,
          fontSize: 18,
          fontFace: FONT_TITLE,
          color: COLORS.textWhite,
          bold: true,
          margin: 0,
        }
      )

      slide.addText(
        `Nesse dia a sua operação bateu o recorde mensal com ${data.summary.best_day.orders_count} pedidos processados e entregues.`,
        {
          x: 1.1,
          y: 4.25,
          w: 5.0,
          h: 0.4,
          fontSize: 10,
          fontFace: FONT_BODY,
          color: COLORS.textMuted,
          margin: 0,
        }
      )

      // Right Side Value
      slide.addText(formatBrl(data.summary.best_day.revenue), {
        x: 6.2,
        y: 3.65,
        w: 2.7,
        h: 0.5,
        fontSize: 24,
        fontFace: FONT_TITLE,
        color: COLORS.amberLight,
        bold: true,
        align: 'right',
        margin: 0,
      })

      slide.addText(`${data.summary.best_day.orders_count} pedidos em 24h`, {
        x: 6.2,
        y: 4.25,
        w: 2.7,
        h: 0.3,
        fontSize: 10,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        align: 'right',
        margin: 0,
      })
    }
  }

  // =========================================================================
  // SLIDE 3: O RITMO DO NEGÓCIO (MAPA DE CALOR 7x24 ESTILO GITHUB)
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Padrão Temporal',
      'Ritmo de Vendas & Horários de Pico (GitHub-Style)',
      'Densidade de pedidos distribuídos por dia da semana e hora (7x24) para calibrar lances de Ads e SAC.'
    )

    // Build Native PowerPoint Table for the Heatmap
    // 8 columns (Day Name + 7 hour blocks or 24 hour slots)
    // To fit cleanly on slide: 24 hourly columns + 1 day label column
    const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
    const headerRow: any[] = [{ text: 'Dia', options: { fontSize: 7, color: COLORS.textMuted, bold: true, align: 'center', fill: { color: COLORS.bgDark } } }]
    for (let h = 0; h < 24; h++) {
      headerRow.push({
        text: h % 2 === 0 ? `${h}h` : '',
        options: {
          fontSize: 6,
          color: COLORS.textMuted,
          align: 'center',
          fill: { color: COLORS.bgDark },
        },
      })
    }

    const tableRows: any[][] = [headerRow]

    data.heatmap.matrix.forEach((row, wIdx) => {
      const cells: any[] = [
        {
          text: weekdays[wIdx],
          options: {
            fontSize: 7,
            color: COLORS.textWhite,
            bold: true,
            align: 'center',
            valign: 'middle',
            fill: { color: COLORS.bgDark },
          },
        },
      ]

      row.forEach((cell) => {
        let cellColor = COLORS.heat0
        if (cell.intensity_level === 4) cellColor = COLORS.heat4
        else if (cell.intensity_level === 3) cellColor = COLORS.heat3
        else if (cell.intensity_level === 2) cellColor = COLORS.heat2
        else if (cell.intensity_level === 1) cellColor = COLORS.heat1

        cells.push({
          text: cell.orders_count > 0 ? `${cell.orders_count}` : '',
          options: {
            fontSize: 5,
            color: cell.intensity_level >= 3 ? COLORS.textWhite : COLORS.textMuted,
            bold: cell.intensity_level >= 3,
            align: 'center',
            valign: 'middle',
            fill: { color: cellColor },
          },
        })
      })
      tableRows.push(cells)
    })

    // Add table to slide
    slide.addTable(tableRows, {
      x: 0.8,
      y: 1.55,
      w: 8.4,
      h: 2.0,
      border: { pt: 0.5, color: COLORS.bgDark },
    })

    // 3 Insights below heatmap
    const heatCards = [
      {
        label: 'HORÁRIO DE OURO',
        val: data.heatmap.peak_slot
          ? `${data.heatmap.peak_slot.weekday_name.split('-')[0]}, ${data.heatmap.peak_slot.hour}h`
          : 'N/A',
        sub: data.heatmap.peak_slot ? `${data.heatmap.peak_slot.orders} pedidos no pico` : '',
      },
      {
        label: 'VENDAS NOTURNAS',
        val: `${data.heatmap.night_orders_pct}%`,
        sub: 'Compras entre 18h e 06h',
      },
      {
        label: 'FIM DE SEMANA',
        val: `${data.heatmap.weekend_orders_pct}%`,
        sub: 'Sábados e domingos somados',
      },
    ]

    heatCards.forEach((c, i) => {
      const cx = 0.8 + i * 2.85
      slide.addShape(pres.ShapeType.roundRect, {
        x: cx,
        y: 3.75,
        w: 2.7,
        h: 0.95,
        rectRadius: 0.1,
        fill: { color: COLORS.cardBg },
        line: { color: COLORS.cardBorder, width: 1 },
      })
      slide.addText(c.label, {
        x: cx + 0.15,
        y: 3.85,
        w: 2.4,
        h: 0.2,
        fontSize: 7,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        bold: true,
        margin: 0,
      })
      slide.addText(c.val, {
        x: cx + 0.15,
        y: 4.05,
        w: 2.4,
        h: 0.35,
        fontSize: 15,
        fontFace: FONT_TITLE,
        color: COLORS.emeraldLight,
        bold: true,
        margin: 0,
      })
      slide.addText(c.sub, {
        x: cx + 0.15,
        y: 4.4,
        w: 2.4,
        h: 0.2,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        margin: 0,
      })
    })

    // Dayparting Insight Line
    if (data.heatmap.dayparting_insight) {
      slide.addShape(pres.ShapeType.roundRect, {
        x: 0.8,
        y: 4.85,
        w: 8.4,
        h: 0.55,
        rectRadius: 0.08,
        fill: { color: COLORS.emeraldMuted },
        line: { color: COLORS.emerald, width: 1 },
      })
      slide.addText(
        `💡 Insight de Dayparting: ${data.heatmap.dayparting_insight}`,
        {
          x: 0.95,
          y: 4.9,
          w: 8.1,
          h: 0.45,
          fontSize: 8,
          fontFace: FONT_BODY,
          color: COLORS.textWhite,
          valign: 'middle',
          margin: 0,
        }
      )
    }
  }

  // =========================================================================
  // SLIDE 4: O PÓDIO DOS PRODUTOS
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Performance de Catálogo',
      'O Pódio dos SKUs do Mês',
      'Os campeões que puxaram o faturamento, o volume de unidades e a margem bruta nominal.'
    )

    data.podium.slice(0, 4).forEach((item, idx) => {
      const col = idx % 2
      const row = Math.floor(idx / 2)
      const cx = 0.8 + col * 4.3
      const cy = 1.65 + row * 1.7

      slide.addShape(pres.ShapeType.roundRect, {
        x: cx,
        y: cy,
        w: 4.1,
        h: 1.5,
        rectRadius: 0.12,
        fill: { color: COLORS.cardBg },
        line: { color: COLORS.cardBorder, width: 1 },
      })

      // Badge
      const badgeColor =
        idx === 0
          ? COLORS.amber
          : idx === 1
            ? COLORS.primary
            : idx === 2
              ? COLORS.emerald
              : COLORS.rose

      slide.addText(item.metric_label.toUpperCase(), {
        x: cx + 0.2,
        y: cy + 0.15,
        w: 3.7,
        h: 0.2,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: badgeColor,
        bold: true,
        charSpacing: 1,
        margin: 0,
      })

      // Product Name
      slide.addText(item.name, {
        x: cx + 0.2,
        y: cy + 0.4,
        w: 3.7,
        h: 0.35,
        fontSize: 12,
        fontFace: FONT_TITLE,
        color: COLORS.textWhite,
        bold: true,
        margin: 0,
      })

      // SKU Code
      slide.addText(`SKU: ${item.sku}`, {
        x: cx + 0.2,
        y: cy + 0.75,
        w: 3.7,
        h: 0.2,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: COLORS.textDim,
        margin: 0,
      })

      // Value
      slide.addText(item.metric_value, {
        x: cx + 0.2,
        y: cy + 0.95,
        w: 3.7,
        h: 0.3,
        fontSize: 16,
        fontFace: FONT_TITLE,
        color: COLORS.textWhite,
        bold: true,
        margin: 0,
      })

      if (item.secondary_info) {
        slide.addText(item.secondary_info, {
          x: cx + 0.2,
          y: cy + 1.25,
          w: 3.7,
          h: 0.2,
          fontSize: 8,
          fontFace: FONT_BODY,
          color: COLORS.textMuted,
          margin: 0,
        })
      }
    })
  }

  // =========================================================================
  // SLIDE 5: BATALHA DE CANAIS
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Canais & Marketplaces',
      'Batalha de Canais de Venda',
      'Distribuição de receita, volume de pedidos e ticket médio entre os canais integrados.'
    )

    const tableRows: any[][] = [
      [
        { text: 'Canal de Venda', options: { fontSize: 9, color: COLORS.textMuted, bold: true, fill: { color: COLORS.cardBg } } },
        { text: 'Faturamento', options: { fontSize: 9, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
        { text: 'Participação', options: { fontSize: 9, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
        { text: 'Pedidos', options: { fontSize: 9, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
        { text: 'Ticket Médio', options: { fontSize: 9, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
      ],
    ]

    data.channels.forEach((ch) => {
      tableRows.push([
        { text: ch.channel, options: { fontSize: 10, color: COLORS.textWhite, bold: true, fill: { color: COLORS.bgDark } } },
        { text: formatBrl(ch.revenue), options: { fontSize: 10, color: COLORS.textWhite, align: 'right', fill: { color: COLORS.bgDark } } },
        { text: `${ch.share_pct}%`, options: { fontSize: 10, color: COLORS.emeraldLight, bold: true, align: 'right', fill: { color: COLORS.bgDark } } },
        { text: ch.orders_count.toLocaleString('pt-BR'), options: { fontSize: 10, color: COLORS.textMuted, align: 'right', fill: { color: COLORS.bgDark } } },
        { text: formatBrl(ch.avg_ticket), options: { fontSize: 10, color: COLORS.textMuted, align: 'right', fill: { color: COLORS.bgDark } } },
      ])
    })

    slide.addTable(tableRows, {
      x: 0.8,
      y: 1.65,
      w: 8.4,
      h: 3.2,
      border: { pt: 0.5, color: COLORS.cardBorder },
    })
  }

  // =========================================================================
  // SLIDE 6: RAIO-X DO BRASIL & GEOGRAFIA
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Logística & Geografia',
      'Para onde o Brasil comprou de você?',
      'Concentração regional dos envios, custo de frete declarado e DIFAL acumulado.'
    )

    // Left Column: Top States Table
    const geoRows: any[][] = [
      [
        { text: 'UF', options: { fontSize: 8, color: COLORS.textMuted, bold: true, fill: { color: COLORS.cardBg } } },
        { text: 'Estado', options: { fontSize: 8, color: COLORS.textMuted, bold: true, fill: { color: COLORS.cardBg } } },
        { text: 'Pedidos', options: { fontSize: 8, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
        { text: 'Receita', options: { fontSize: 8, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
        { text: 'Share', options: { fontSize: 8, color: COLORS.textMuted, bold: true, align: 'right', fill: { color: COLORS.cardBg } } },
      ],
    ]

    data.geography.top_states.forEach((st) => {
      geoRows.push([
        { text: st.uf, options: { fontSize: 9, color: COLORS.primaryLight, bold: true, fill: { color: COLORS.bgDark } } },
        { text: st.name, options: { fontSize: 9, color: COLORS.textWhite, fill: { color: COLORS.bgDark } } },
        { text: `${st.orders_count}`, options: { fontSize: 9, color: COLORS.textMuted, align: 'right', fill: { color: COLORS.bgDark } } },
        { text: formatBrl(st.revenue), options: { fontSize: 9, color: COLORS.textWhite, align: 'right', fill: { color: COLORS.bgDark } } },
        { text: `${st.share_pct}%`, options: { fontSize: 9, color: COLORS.emeraldLight, bold: true, align: 'right', fill: { color: COLORS.bgDark } } },
      ])
    })

    slide.addTable(geoRows, {
      x: 0.8,
      y: 1.65,
      w: 4.8,
      h: 3.2,
      border: { pt: 0.5, color: COLORS.cardBorder },
    })

    // Right Column: Logistics Summary Cards
    const logCards = [
      {
        label: 'ESTADOS ALCANÇADOS',
        val: `${data.geography.states_count} UFs`,
        sub: 'Cobertura nacional de entrega',
      },
      {
        label: 'FRETE TOTAL DECLARADO',
        val: formatBrl(data.geography.total_freight),
        sub: 'Valor de frete nos pedidos',
      },
      {
        label: 'DIFAL INTERESTADUAL',
        val: formatBrl(data.geography.total_difal),
        sub: 'ICMS diferencial de alíquota',
      },
    ]

    logCards.forEach((c, idx) => {
      const cy = 1.65 + idx * 1.1
      slide.addShape(pres.ShapeType.roundRect, {
        x: 5.8,
        y: cy,
        w: 3.4,
        h: 0.95,
        rectRadius: 0.1,
        fill: { color: COLORS.cardBg },
        line: { color: COLORS.cardBorder, width: 1 },
      })

      slide.addText(c.label, {
        x: 6.0,
        y: cy + 0.1,
        w: 3.0,
        h: 0.2,
        fontSize: 7,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        bold: true,
        margin: 0,
      })

      slide.addText(c.val, {
        x: 6.0,
        y: cy + 0.3,
        w: 3.0,
        h: 0.35,
        fontSize: 16,
        fontFace: FONT_TITLE,
        color: COLORS.textWhite,
        bold: true,
        margin: 0,
      })

      slide.addText(c.sub, {
        x: 6.0,
        y: cy + 0.65,
        w: 3.0,
        h: 0.2,
        fontSize: 8,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        margin: 0,
      })
    })
  }

  // =========================================================================
  // SLIDE 7: TRÁFEGO PAGO & PÓS-VENDA
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Eficiência & Qualidade',
      'Motor de Ads & Saúde de Pós-Venda',
      'Retorno sobre o investimento em anúncios e controle de trocas e devoluções.'
    )

    // Left Block: Ads
    slide.addShape(pres.ShapeType.roundRect, {
      x: 0.8,
      y: 1.65,
      w: 4.1,
      h: 3.2,
      rectRadius: 0.12,
      fill: { color: COLORS.cardBg },
      line: { color: COLORS.cardBorder, width: 1 },
    })

    slide.addText('MOTOR DE ADS & TRÁFEGO', {
      x: 1.0,
      y: 1.85,
      w: 3.7,
      h: 0.25,
      fontSize: 9,
      fontFace: FONT_BODY,
      color: COLORS.primaryLight,
      bold: true,
      charSpacing: 2,
      margin: 0,
    })

    if (data.ads.has_ads_data) {
      slide.addText(`Investimento: ${formatBrl(data.ads.total_spend)}`, {
        x: 1.0,
        y: 2.2,
        w: 3.7,
        h: 0.3,
        fontSize: 12,
        fontFace: FONT_TITLE,
        color: COLORS.textWhite,
        bold: true,
        margin: 0,
      })

      slide.addText(`ROAS: ${data.ads.roas}x`, {
        x: 1.0,
        y: 2.6,
        w: 3.7,
        h: 0.4,
        fontSize: 22,
        fontFace: FONT_TITLE,
        color: COLORS.emeraldLight,
        bold: true,
        margin: 0,
      })

      slide.addText(
        `ACOS Médio: ${data.ads.acos_pct}%\nReceita Atribuída: ${formatBrl(data.ads.attributed_revenue)}`,
        {
          x: 1.0,
          y: 3.1,
          w: 3.7,
          h: 0.6,
          fontSize: 10,
          fontFace: FONT_BODY,
          color: COLORS.textMuted,
          lineSpacingMultiple: 1.2,
          margin: 0,
        }
      )
    } else {
      slide.addText(
        'Sem campanhas com custos consolidados neste período.\nOs lances podem ser otimizados com base nos horários de pico.',
        {
          x: 1.0,
          y: 2.5,
          w: 3.7,
          h: 1.0,
          fontSize: 10,
          fontFace: FONT_BODY,
          color: COLORS.textMuted,
          margin: 0,
        }
      )
    }

    // Right Block: Post-sales & Refunds
    slide.addShape(pres.ShapeType.roundRect, {
      x: 5.1,
      y: 1.65,
      w: 4.1,
      h: 3.2,
      rectRadius: 0.12,
      fill: { color: COLORS.cardBg },
      line: { color: COLORS.cardBorder, width: 1 },
    })

    slide.addText('PÓS-VENDA & REEMBOLSOS', {
      x: 5.3,
      y: 1.85,
      w: 3.7,
      h: 0.25,
      fontSize: 9,
      fontFace: FONT_BODY,
      color: COLORS.amberLight,
      bold: true,
      charSpacing: 2,
      margin: 0,
    })

    if (data.post_sales.has_refund_data) {
      slide.addText(`Taxa de Devolução: ${data.post_sales.refund_rate_pct}%`, {
        x: 5.3,
        y: 2.2,
        w: 3.7,
        h: 0.3,
        fontSize: 12,
        fontFace: FONT_TITLE,
        color: COLORS.textWhite,
        bold: true,
        margin: 0,
      })

      slide.addText(formatBrl(data.post_sales.total_refunds_value), {
        x: 5.3,
        y: 2.6,
        w: 3.7,
        h: 0.4,
        fontSize: 22,
        fontFace: FONT_TITLE,
        color: COLORS.amberLight,
        bold: true,
        margin: 0,
      })

      slide.addText(
        `Total de Casos: ${data.post_sales.total_refunds_count}\nPrincipal Motivo: ${data.post_sales.top_reason || 'Outros'}`,
        {
          x: 5.3,
          y: 3.1,
          w: 3.7,
          h: 0.6,
          fontSize: 10,
          fontFace: FONT_BODY,
          color: COLORS.textMuted,
          lineSpacingMultiple: 1.2,
          margin: 0,
        }
      )
    } else {
      slide.addText('Zero devoluções críticas registradas!', {
        x: 5.3,
        y: 2.5,
        w: 3.7,
        h: 0.4,
        fontSize: 14,
        fontFace: FONT_TITLE,
        color: COLORS.emeraldLight,
        bold: true,
        margin: 0,
      })

      slide.addText(
        'Nenhum estorno ou mediação de cancelamento pendente. A qualidade dos produtos e embalagens preservou o caixa.',
        {
          x: 5.3,
          y: 3.0,
          w: 3.7,
          h: 0.8,
          fontSize: 10,
          fontFace: FONT_BODY,
          color: COLORS.textMuted,
          margin: 0,
        }
      )
    }
  }

  // =========================================================================
  // SLIDE 8: O VEREDITO DO MÊS & PLANO DE AÇÃO
  // =========================================================================
  {
    const slide = pres.addSlide()
    addSlideHeader(
      slide,
      'Conclusão & Estratégia',
      'O Veredito do Mês & Prioridades',
      'Score de saúde operacional consolidado e as 3 diretrizes essenciais para o próximo mês.'
    )

    // Score Banner
    slide.addShape(pres.ShapeType.roundRect, {
      x: 0.8,
      y: 1.6,
      w: 8.4,
      h: 1.25,
      rectRadius: 0.12,
      fill: { color: COLORS.cardBg },
      line: { color: COLORS.primary, width: 1.5 },
    })

    slide.addText('SCORE DE SAÚDE OPERACIONAL PARETO', {
      x: 1.0,
      y: 1.75,
      w: 5.5,
      h: 0.2,
      fontSize: 8,
      fontFace: FONT_BODY,
      color: COLORS.primaryLight,
      bold: true,
      charSpacing: 2,
      margin: 0,
    })

    slide.addText(data.verdict.score_label, {
      x: 1.0,
      y: 2.0,
      w: 5.5,
      h: 0.35,
      fontSize: 16,
      fontFace: FONT_TITLE,
      color: COLORS.textWhite,
      bold: true,
      margin: 0,
    })

    slide.addText(
      'Avaliação holística ponderando atingimento de metas, crescimento de receita, margens e pós-venda.',
      {
        x: 1.0,
        y: 2.4,
        w: 5.5,
        h: 0.3,
        fontSize: 9,
        fontFace: FONT_BODY,
        color: COLORS.textMuted,
        margin: 0,
      }
    )

    // Score Number Circle on Right
    slide.addShape(pres.ShapeType.ellipse, {
      x: 7.7,
      y: 1.75,
      w: 0.95,
      h: 0.95,
      fill: { color: COLORS.bgDark },
      line: { color: COLORS.primary, width: 2 },
    })

    slide.addText(`${data.verdict.operational_score}`, {
      x: 7.7,
      y: 1.75,
      w: 0.95,
      h: 0.95,
      fontSize: 20,
      fontFace: FONT_TITLE,
      color: COLORS.primaryLight,
      bold: true,
      align: 'center',
      valign: 'middle',
      margin: 0,
    })

    // 3 Recommended Actions
    slide.addText('3 DIRETRIZES RECOMENDADAS PARA O PRÓXIMO MÊS', {
      x: 0.8,
      y: 3.05,
      w: 8.4,
      h: 0.2,
      fontSize: 9,
      fontFace: FONT_BODY,
      color: COLORS.textMuted,
      bold: true,
      charSpacing: 1,
      margin: 0,
    })

    data.verdict.recommendations.forEach((rec, idx) => {
      const cy = 3.35 + idx * 0.62
      slide.addShape(pres.ShapeType.roundRect, {
        x: 0.8,
        y: cy,
        w: 8.4,
        h: 0.52,
        rectRadius: 0.08,
        fill: { color: COLORS.cardBg },
        line: { color: COLORS.cardBorder, width: 0.8 },
      })

      // Number badge
      slide.addText(`${idx + 1}`, {
        x: 1.0,
        y: cy + 0.1,
        w: 0.3,
        h: 0.3,
        fontSize: 11,
        fontFace: FONT_TITLE,
        color: COLORS.primaryLight,
        bold: true,
        align: 'center',
        valign: 'middle',
        margin: 0,
      })

      slide.addText(rec, {
        x: 1.4,
        y: cy + 0.08,
        w: 7.6,
        h: 0.36,
        fontSize: 9,
        fontFace: FONT_BODY,
        color: COLORS.textWhite,
        valign: 'middle',
        margin: 0,
      })
    })
  }

  // Save the PPTX file
  const fileName = `Retrospectiva_Pareto_${data.period.month_name.replace(/\s+/g, '_')}.pptx`
  await pres.writeFile({ fileName })
}
