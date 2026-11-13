import type * as ExcelJSType from "exceljs"
import { DashboardResponse } from "./types"
import { toLocalDateString } from "./periods"

export async function exportDashboardToExcel(
    data: DashboardResponse,
    filterLabel: string,
): Promise<void> {
    if (!data?.kpis) return

    const ExcelJS = (await import("exceljs")).default
    const workbook = new ExcelJS.Workbook()
    workbook.creator = "Pareto 3.0"
    workbook.created = new Date()

    const headerFill: ExcelJSType.Fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F172A" },
    }
    const headerFont: Partial<ExcelJSType.Font> = {
        name: "Segoe UI",
        size: 11,
        bold: true,
        color: { argb: "FFFFFFFF" },
    }
    const thinBorder: Partial<ExcelJSType.Borders> = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
    }

    // --- Sheet 1: Resumo Geral ---
    const summarySheet = workbook.addWorksheet("Resumo Geral", {
        views: [{ showGridLines: true }],
    })
    summarySheet.columns = [
        { header: "Métrica", key: "metric", width: 30 },
        { header: "Valor", key: "val", width: 25 },
    ]

    const headerRow = summarySheet.getRow(1)
    headerRow.eachCell((cell) => {
        cell.fill = headerFill
        cell.font = headerFont
        cell.alignment = { vertical: "middle", horizontal: "left" }
    })

    const k = data.kpis
    const avgTicket = k.average_ticket || (k.total_orders > 0 ? k.total_revenue / k.total_orders : 0)
    const marginPct = (k.net_margin_percent ?? k.gross_margin_percent) / 100

    const summaryRows = [
        { metric: "Período Analisado", val: filterLabel },
        { metric: "Faturamento Bruto", val: k.total_revenue, format: '"R$" #,##0.00' },
        { metric: "Total de Pedidos", val: k.total_orders, format: "#,##0" },
        { metric: "Total de Itens", val: k.total_items, format: "#,##0" },
        { metric: "Ticket Médio", val: avgTicket, format: '"R$" #,##0.00' },
        { metric: "Custo Médio", val: k.average_cost, format: '"R$" #,##0.00' },
        { metric: "Margem Bruta (%)", val: (k.gross_margin_percent || 0) / 100, format: "0.00%" },
        { metric: "Lucro Líquido", val: k.net_profit, format: '"R$" #,##0.00' },
        { metric: "Margem Líquida (%)", val: marginPct, format: "0.00%" },
    ]

    summaryRows.forEach((r) => {
        const row = summarySheet.addRow({ metric: r.metric, val: r.val })
        row.getCell("metric").border = thinBorder
        const valCell = row.getCell("val")
        valCell.border = thinBorder
        if (r.format) valCell.numFmt = r.format
    })

    // --- Sheet 2: Canais ---
    if (data.channel_performance && data.channel_performance.length > 0) {
        const channelSheet = workbook.addWorksheet("Canais", {
            views: [{ showGridLines: true }],
        })
        channelSheet.columns = [
            { header: "Canal de Venda", key: "channel", width: 30 },
            { header: "Faturamento", key: "revenue", width: 22 },
            { header: "Volume (Itens/Pedidos)", key: "volume", width: 25 },
            { header: "Participação", key: "share", width: 18 },
        ]

        channelSheet.getRow(1).eachCell((cell) => {
            cell.fill = headerFill
            cell.font = headerFont
            cell.alignment = { vertical: "middle", horizontal: "left" }
        })

        data.channel_performance.forEach((c) => {
            const row = channelSheet.addRow({
                channel: c.channel_name,
                revenue: c.revenue,
                volume: c.volume,
                share: (c.share_percent || 0) / 100,
            })
            row.getCell("channel").border = thinBorder
            const revCell = row.getCell("revenue")
            revCell.border = thinBorder
            revCell.numFmt = '"R$" #,##0.00'

            const volCell = row.getCell("volume")
            volCell.border = thinBorder
            volCell.numFmt = "#,##0"

            const shareCell = row.getCell("share")
            shareCell.border = thinBorder
            shareCell.numFmt = "0.00%"
        })
    }

    // --- Sheet 3: Top Produtos ---
    if (data.top_products && data.top_products.length > 0) {
        const productSheet = workbook.addWorksheet("Top Produtos", {
            views: [{ showGridLines: true }],
        })
        productSheet.columns = [
            { header: "SKU", key: "sku", width: 20 },
            { header: "Nome do Produto", key: "name", width: 50 },
            { header: "Faturamento", key: "revenue", width: 22 },
            { header: "Itens Vendidos", key: "items", width: 18 },
            { header: "Pedidos", key: "orders", width: 16 },
            { header: "Margem Real (%)", key: "margin", width: 18 },
        ]

        productSheet.getRow(1).eachCell((cell) => {
            cell.fill = headerFill
            cell.font = headerFont
            cell.alignment = { vertical: "middle", horizontal: "left" }
        })

        const sortedProducts = [...data.top_products].sort((a, b) => b.total_revenue - a.total_revenue)
        sortedProducts.forEach((p) => {
            const row = productSheet.addRow({
                sku: p.product_sku || "S/N",
                name: p.product_name,
                revenue: p.total_revenue,
                items: p.items_sold || p.orders_count,
                orders: p.orders_count,
                margin: (p.margin_percent || 0) / 100,
            })
            row.getCell("sku").border = thinBorder
            row.getCell("name").border = thinBorder

            const revCell = row.getCell("revenue")
            revCell.border = thinBorder
            revCell.numFmt = '"R$" #,##0.00'

            const itemCell = row.getCell("items")
            itemCell.border = thinBorder
            itemCell.numFmt = "#,##0"

            const ordCell = row.getCell("orders")
            ordCell.border = thinBorder
            ordCell.numFmt = "#,##0"

            const marginCell = row.getCell("margin")
            marginCell.border = thinBorder
            marginCell.numFmt = "0.00%"
        })
    }

    // --- Sheet 4: Localização ---
    if (data.city_performance && data.city_performance.length > 0) {
        const citySheet = workbook.addWorksheet("Localização", {
            views: [{ showGridLines: true }],
        })
        citySheet.columns = [
            { header: "Cidade / Local", key: "city", width: 35 },
            { header: "UF", key: "uf", width: 12 },
            { header: "Faturamento", key: "revenue", width: 22 },
            { header: "Pedidos", key: "orders", width: 16 },
        ]

        citySheet.getRow(1).eachCell((cell) => {
            cell.fill = headerFill
            cell.font = headerFont
            cell.alignment = { vertical: "middle", horizontal: "left" }
        })

        data.city_performance.forEach((c) => {
            const row = citySheet.addRow({
                city: c.city_name,
                uf: c.uf || "",
                revenue: c.revenue,
                orders: c.orders_count,
            })
            row.getCell("city").border = thinBorder
            row.getCell("uf").border = thinBorder

            const revCell = row.getCell("revenue")
            revCell.border = thinBorder
            revCell.numFmt = '"R$" #,##0.00'

            const ordCell = row.getCell("orders")
            ordCell.border = thinBorder
            ordCell.numFmt = "#,##0"
        })
    }

    // Generate buffer & trigger download
    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `vendas-dashboard-${toLocalDateString(new Date())}.xlsx`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
}

export async function exportDashboardToImage(
    elementId = "dashboard-content",
): Promise<void> {
    const element = document.getElementById(elementId)
    if (!element) throw new Error("O conteúdo de vendas não está disponível para captura.")

    await document.fonts.ready
    const htmlToImage = await import("html-to-image")
    const computedStyle = getComputedStyle(element)
    // html-to-image enumerates styles from <html>, which misses variables
    // scoped to this dashboard and used by the chart's SVG attributes.
    const blob = await htmlToImage.toBlob(element, {
        pixelRatio: 2,
        backgroundColor: computedStyle.getPropertyValue("--sales-surface").trim() || "#ffffff",
        includeStyleProperties: Array.from(computedStyle),
        includeQueryParams: true,
        filter: (node) => !(node instanceof HTMLElement && node.hasAttribute("data-capture-ignore")),
        // A blocked product thumbnail must not cancel the entire dashboard.
        imagePlaceholder: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'/%3E",
    })
    if (!blob) throw new Error("Não foi possível gerar a imagem de vendas.")

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.download = `dashboard_${toLocalDateString(new Date())}.png`
    link.href = url
    try {
        document.body.appendChild(link)
        link.click()
    } finally {
        link.remove()
        // Keep the object URL alive until the browser starts the download.
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
}
