//! Spreadsheet layouts shared with the Python operation report generators.
//!
//! Keep the template coordinates here explicit: these are supplier-facing
//! documents and their sheet names, grouped headings and totals are contracts.
use super::*;
use rust_xlsxwriter::Image;
use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    time::Duration,
};
use tokio::sync::Semaphore;

fn text(
    ws: &mut Worksheet,
    r: u32,
    c: u16,
    value: &str,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    ws.write_string_with_format(r, c, value, fmt)
        .map(|_| ())
        .map_err(|_| internal())
}
fn number(
    ws: &mut Worksheet,
    r: u32,
    c: u16,
    value: f64,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    ws.write_number_with_format(r, c, value, fmt)
        .map(|_| ())
        .map_err(|_| internal())
}
fn formula(
    ws: &mut Worksheet,
    r: u32,
    c: u16,
    value: &str,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    ws.write_formula_with_format(r, c, value, fmt)
        .map(|_| ())
        .map_err(|_| internal())
}
fn merge_text(
    ws: &mut Worksheet,
    r: u32,
    c1: u16,
    c2: u16,
    value: &str,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    if c1 == c2 {
        return text(ws, r, c1, value, fmt);
    }
    ws.merge_range(r, c1, r, c2, value, fmt)
        .map(|_| ())
        .map_err(|_| internal())
}
fn merge_number(
    ws: &mut Worksheet,
    r: u32,
    c1: u16,
    c2: u16,
    value: f64,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    ws.merge_range(r, c1, r, c2, "", fmt)
        .map_err(|_| internal())?;
    number(ws, r, c1, value, fmt)
}
fn merge_formula(
    ws: &mut Worksheet,
    r: u32,
    c1: u16,
    c2: u16,
    value: &str,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    ws.merge_range(r, c1, r, c2, "", fmt)
        .map_err(|_| internal())?;
    formula(ws, r, c1, value, fmt)
}
fn vertical_merge(
    ws: &mut Worksheet,
    r1: u32,
    r2: u32,
    c1: u16,
    c2: u16,
    value: &str,
    fmt: &Format,
) -> Result<(), crate::ApiError> {
    ws.merge_range(r1, c1, r2, c2, value, fmt)
        .map(|_| ())
        .map_err(|_| internal())
}
fn count_items(container: &Value) -> usize {
    items(container).len()
}
fn active(containers: &[Value]) -> Vec<&Value> {
    containers.iter().filter(|c| !items(c).is_empty()).collect()
}
fn s(item: &Value, key: &str) -> String {
    string(item, key, "")
}
fn spare(item: &Value) -> bool {
    field(item, "is_spare_part").as_bool().unwrap_or(false)
        || s(item, "product_name").to_lowercase().contains("spare")
        || s(item, "product_name").to_lowercase().contains("peça")
        || s(item, "product_name").to_lowercase().contains("reposição")
}
fn cartons(item: &Value) -> f64 {
    let declared = num(item, "carton_quantity");
    if declared > 0.0 {
        declared
    } else {
        (num(item, "quantity") / num(item, "quantity_per_carton").max(1.0))
            .ceil()
            .max(1.0)
    }
}
fn head() -> Format {
    fmt_header()
        .set_align(rust_xlsxwriter::FormatAlign::Center)
        .set_text_wrap()
}
fn body() -> Format {
    Format::new()
        .set_font_name("Calibri")
        .set_font_size(10)
        .set_border(FormatBorder::Thin)
        .set_text_wrap()
}
fn bold_body() -> Format {
    body().set_bold()
}
fn grouped_usd(value: f64) -> String {
    let rounded = format!("{:.2}", value.abs());
    let (whole, fraction) = rounded.split_once('.').unwrap_or((&rounded, "00"));
    let mut grouped = String::new();
    for (index, digit) in whole.chars().enumerate() {
        if index > 0 && (whole.len() - index) % 3 == 0 {
            grouped.push(',');
        }
        grouped.push(digit);
    }
    format!(
        "{}{}.{fraction}",
        if value < 0.0 { "-" } else { "" },
        grouped
    )
}

pub(super) fn commercial_invoice(
    op: &Value,
    containers: &[Value],
) -> Result<Vec<u8>, crate::ApiError> {
    let pages = active(containers);
    let mut wb = Workbook::new();
    let header = head();
    let normal = body();
    let bold = bold_body();
    let all: Vec<&Value> = pages.iter().flat_map(|c| items(c)).collect();
    let totals = [
        "quantity",
        "total_net_weight",
        "total_gross_weight",
        "total_fob",
    ]
    .map(|key| all.iter().map(|i| num(i, key)).sum::<f64>());
    if pages.is_empty() {
        let ws = wb.add_worksheet();
        ws.set_name("CI").map_err(|_| internal())?;
        text(ws, 1, 1, "Nenhum contêiner com itens encontrado.", &normal)?;
        return workbook_bytes(wb);
    }
    for (idx, c) in pages.iter().enumerate() {
        let ws = if idx == 0 {
            wb.add_worksheet()
        } else {
            wb.add_worksheet()
        };
        ws.set_name(if idx == 0 {
            "CI".into()
        } else {
            format!("CI ({})", idx + 1)
        })
        .map_err(|_| internal())?;
        let its = items(c);
        let supplier = string(
            c,
            "supplier",
            &string(&its[0], "supplier", &string(&its[0], "exporter", "—")),
        );
        for (col, width) in [
            0.5, 8., 8., 8.5, 8.5, 34., 11.5, 5.5, 9., 8., 9.5, 8., 11.5, 11.5, 8.5, 8., 11.5,
        ]
        .iter()
        .enumerate()
        {
            ws.set_column_width(col as u16, *width)
                .map_err(|_| internal())?;
        }
        merge_text(ws, 1, 1, 6, "Seller", &bold)?;
        merge_text(ws, 1, 9, 16, "Pages", &normal)?;
        merge_text(
            ws,
            2,
            9,
            16,
            &format!("{} of {}", idx + 1, pages.len()),
            &normal,
        )?;
        merge_text(ws, 3, 9, 16, "", &normal)?;
        merge_text(ws, 2, 1, 6, &format!("Name: {supplier}"), &bold)?;
        merge_text(ws, 3, 1, 6, "Email: —", &normal)?;
        merge_text(ws, 4, 1, 6, "Address: —", &normal)?;
        merge_text(ws, 4, 9, 12, "Invoice Number & Date", &normal)?;
        merge_text(ws, 4, 13, 16, "Bill of Lading", &normal)?;
        merge_text(
            ws,
            5,
            9,
            10,
            &string(op, "invoice_number", &string(op, "name", "—")),
            &bold,
        )?;
        merge_text(ws, 5, 1, 6, "", &bold)?;
        merge_text(
            ws,
            5,
            11,
            12,
            &chrono::Local::now().format("%Y-%m-%d").to_string(),
            &bold,
        )?;
        merge_text(ws, 5, 13, 16, "\u{2014}", &bold)?;
        merge_text(ws, 6, 9, 12, "Reference", &normal)?;
        merge_text(ws, 6, 13, 16, "Buyer Reference", &normal)?;
        merge_text(ws, 7, 9, 12, &string(c, "name", "—"), &bold)?;
        merge_text(ws, 7, 13, 16, "", &bold)?;
        merge_text(ws, 6, 1, 6, "Contact: \u{2014}", &bold)?;
        merge_text(ws, 7, 1, 6, "", &bold)?;
        vertical_merge(ws, 1, 7, 7, 8, "", &normal)?;
        merge_text(ws, 8, 1, 8, "Consignee", &normal)?;
        merge_text(ws, 8, 9, 16, "Buyer", &normal)?;
        let buyer = [
            string(
                &Value::Null,
                "name",
                "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
            ),
            format!(
                "Tax ID: CNPJ: {}",
                string(&Value::Null, "cnpj", "55842202/0002-53")
            ),
            string(
                &Value::Null,
                "address",
                "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102",
            ),
            string(
                &Value::Null,
                "city_state",
                "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000",
            ),
            format!("Tel: {}", string(&Value::Null, "phone", "+55 71 9132-0839")),
            string(&Value::Null, "email", "bruno.pena@animoshop.com.br"),
        ];
        for (i, line) in buyer.iter().enumerate() {
            text(ws, 9 + i as u32, 1, line, &bold)?;
            text(ws, 9 + i as u32, 9, line, &bold)?;
        }
        let labels = [
            "Method of Dispatch",
            "Type of Shipment",
            "Country of Origin of Goods",
            "Country of Final Destination",
            "Vessel / Aircraft",
            "Voyage No",
            "Terms / Method of Payment",
            "Lead Time",
            "Port of Loading",
            "Date of Departure",
            "",
            "Delivery Date",
            "Port of Discharge",
            "Final Destination",
            "",
            "",
        ];
        let values = [
            "Sea".to_owned(),
            "FCL".to_owned(),
            "China".to_owned(),
            "Brazil".to_owned(),
            "\u{2014}".to_owned(),
            "\u{2014}".to_owned(),
            "Swift Transfer".to_owned(),
            "45-50 days".to_owned(),
            "\u{2014}".to_owned(),
            "\u{2014}".to_owned(),
            String::new(),
            "\u{2014}".to_owned(),
            "\u{2014}".to_owned(),
            "\u{2014}".to_owned(),
            String::new(),
            String::new(),
        ];
        for row in 0..4 {
            let lr = 15 + row as u32 * 2;
            let vr = lr + 1;
            for block in 0..4 {
                let c1 = [1, 5, 9, 13][block];
                let c2 = [4, 8, 12, 16][block];
                let k = row * 4 + block;
                merge_text(ws, lr, c1, c2, labels[k], &normal)?;
                merge_text(ws, vr, c1, c2, &values[k], &bold)?;
            }
        }
        for (c1, c2, label) in [
            (1, 2, "Product Code"),
            (3, 5, "Goods Description"),
            (6, 7, "HS Code"),
            (8, 9, "Unit Quantity"),
            (10, 10, "Type"),
            (11, 11, "Unit NW"),
            (12, 12, "N.W."),
            (13, 13, "G.W."),
            (14, 14, "Price"),
            (15, 16, "Amount"),
        ] {
            merge_text(ws, 23, c1, c2, label, &header)?;
        }
        let mut page = [0.0f64; 4];
        for (n, it) in its.iter().enumerate() {
            let r = 24 + n as u32;
            let q = num(it, "quantity");
            let per = num(it, "quantity_per_carton").max(1.);
            let nw = num(it, "total_net_weight");
            let gw = num(it, "total_gross_weight");
            let price = num(it, "unit_fob");
            let amount = num(it, "total_fob");
            let mut desc = s(it, "product_name");
            let volt = s(it, "voltage");
            if !volt.is_empty() {
                desc.push('\n');
                desc.push_str(&volt)
            }
            merge_text(
                ws,
                r,
                1,
                2,
                &string(it, "exporter", &string(it, "supplier", "—")),
                &normal,
            )?;
            merge_text(ws, r, 3, 5, &desc, &normal)?;
            merge_text(ws, r, 6, 7, &s(it, "ncm_code"), &normal)?;
            merge_number(ws, r, 8, 9, q, &normal)?;
            text(ws, r, 10, "pcs", &normal)?;
            number(ws, r, 11, num(it, "carton_net_weight") / per, &normal)?;
            number(ws, r, 12, nw, &normal)?;
            number(ws, r, 13, gw, &normal)?;
            number(ws, r, 14, price, &normal)?;
            merge_number(ws, r, 15, 16, amount, &normal)?;
            page[0] += q;
            page[1] += nw;
            page[2] += gw;
            page[3] += amount;
        }
        let tr = 24 + its.len() as u32;
        let cr = tr + 1;
        for (r, label, vals) in [
            (tr, "Total This Page", page),
            (cr, "Consignment Total", totals),
        ] {
            text(ws, r, 3, label, &normal)?;
            merge_number(ws, r, 8, 9, vals[0], &normal)?;
            number(ws, r, 12, vals[1], &normal)?;
            number(ws, r, 13, vals[2], &normal)?;
            merge_number(ws, r, 15, 16, vals[3], &normal)?;
        }
        let mfg = cr + 1;
        merge_text(ws, mfg, 1, 8, "Manufacturing:", &normal)?;
        merge_text(ws, mfg, 9, 14, "TOTAL:", &bold)?;
        merge_number(ws, mfg, 15, 16, totals[3], &normal)?;
        let mfg_start = mfg + 1;
        vertical_merge(
            ws,
            mfg_start,
            mfg_start + 2,
            1,
            8,
            &format!("Name: {supplier}\nEmail: \u{2014}\nAddress: \u{2014}"),
            &bold,
        )?;
        vertical_merge(
            ws,
            mfg_start,
            mfg_start + 1,
            9,
            16,
            &format!("SAY US DOLLARS {} ONLY", grouped_usd(totals[3])),
            &bold,
        )?;
        let inco = mfg + 3;
        merge_text(ws, inco, 9, 14, "Incoterms\u{00AE} 2020", &normal)?;
        merge_text(ws, inco, 15, 16, "Currency", &normal)?;
        let bank = inco + 1;
        merge_text(ws, bank, 1, 8, "Bank Details", &normal)?;
        merge_text(ws, bank, 9, 14, "FOB", &bold)?;
        merge_text(ws, bank, 15, 16, "USD", &bold)?;
        let bank_start = bank + 1;
        vertical_merge(ws, bank_start, bank_start + 5, 1, 8,
            "Beneficiary Name: \u{2014}\nBeneficiary Address: \u{2014}\nBeneficiary Account Number: \u{2014}\nSwift Code: \u{2014}\nBeneficiary Bank: \u{2014}\nBeneficiary Bank Address: \u{2014}", &bold)?;
        for (offset, value, format) in [
            (0, "Signatory Company", &normal),
            (1, supplier.as_str(), &bold),
            (2, "Name of Authorized Signatory", &normal),
            (3, "\u{2014}", &bold),
            (4, "Signature", &normal),
            (5, "YOUR SIGNATURE AND COMPANY STAMP HERE", &bold),
        ] {
            merge_text(ws, bank_start + offset, 9, 16, value, format)?;
        }
    }
    workbook_bytes(wb)
}

pub(super) async fn packing_list(
    op: &Value,
    containers: &[Value],
) -> Result<Vec<u8>, crate::ApiError> {
    let pages = active(containers);
    let mut wb = Workbook::new();
    let header = head();
    let normal = body();
    let bold = bold_body();
    if pages.is_empty() {
        let ws = wb.add_worksheet();
        ws.set_name("PL").map_err(|_| internal())?;
        text(ws, 1, 1, "Nenhum contêiner com itens encontrado.", &normal)?;
        return workbook_bytes(wb);
    }
    let global: Vec<&Value> = pages.iter().flat_map(|c| items(c)).collect();
    for (idx, c) in pages.iter().enumerate() {
        let ws = wb.add_worksheet();
        ws.set_name(if idx == 0 {
            "PL".into()
        } else {
            format!("PL ({})", idx + 1)
        })
        .map_err(|_| internal())?;
        let its = items(c);
        let last = 24 + its.len() as u32;
        let total = last + 1;
        let cons = total + 1;
        let factory = field(op, "factory");
        let company = field(op, "company");
        let seller = string(
            factory,
            "name",
            &string(
                op,
                "supplier",
                &string(
                    c,
                    "supplier",
                    "Ningbo Chendian Electrical Appliance Technology Co.,Ltd.",
                ),
            ),
        );
        merge_text(ws, 1, 1, 12, "Seller", &bold)?;
        merge_text(ws, 1, 17, 32, "Pages", &normal)?;
        merge_text(ws, 2, 1, 12, &format!("Name: {seller}"), &bold)?;
        merge_text(
            ws,
            2,
            17,
            32,
            &format!("{} of {}", idx + 1, pages.len()),
            &normal,
        )?;
        merge_text(
            ws,
            3,
            1,
            12,
            &format!(
                "Email: {}",
                string(factory, "email", "manager@ramllykitchen.com")
            ),
            &normal,
        )?;
        merge_text(
            ws,
            4,
            1,
            12,
            &format!(
                "Adress: {}",
                string(
                    factory,
                    "address",
                    "No. 169 Weiyi Road, Andong, Industrial Park, Qianwan New District"
                )
            ),
            &normal,
        )?;
        merge_text(ws, 4, 17, 24, "Invoice Number & Date", &normal)?;
        merge_text(ws, 4, 25, 32, "Bill of Lading", &normal)?;
        merge_text(ws, 3, 17, 32, "", &normal)?;
        merge_text(
            ws,
            5,
            1,
            12,
            &string(factory, "city", "Ningbo, Zhejiang Province"),
            &normal,
        )?;
        merge_text(
            ws,
            5,
            17,
            20,
            &string(op, "invoice_number", &string(op, "name", "—")),
            &bold,
        )?;
        merge_text(ws, 5, 21, 24, &string(op, "departure_date", ""), &bold)?;
        merge_text(ws, 5, 25, 32, &string(op, "bl_number", "—"), &bold)?;
        merge_text(
            ws,
            6,
            1,
            12,
            &format!("Contact: {}", string(factory, "contact", "+86-13819624981")),
            &normal,
        )?;
        merge_text(ws, 7, 1, 12, "", &normal)?;
        merge_text(ws, 6, 17, 24, "Reference", &normal)?;
        merge_text(ws, 6, 25, 32, "Buyer Reference", &normal)?;
        merge_text(ws, 7, 17, 24, &string(c, "name", "—"), &bold)?;
        merge_text(ws, 7, 25, 32, "", &bold)?;
        vertical_merge(ws, 1, 7, 13, 16, "", &normal)?;
        merge_text(ws, 8, 1, 16, "Consignee", &normal)?;
        merge_text(ws, 8, 17, 32, "Buyer", &normal)?;
        let buyer = [
            string(
                company,
                "name",
                "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
            ),
            format!(
                "Tax ID: CNPJ: {}",
                string(company, "cnpj", "55842202/0002-53")
            ),
            string(
                company,
                "address",
                "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102",
            ),
            string(
                company,
                "city_state",
                "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000",
            ),
            format!("Tel: {}", string(company, "phone", "+55 71 9132-0839")),
            string(company, "email", "bruno.pena@animoshop.com.br"),
        ];
        for (i, line) in buyer.iter().enumerate() {
            merge_text(ws, 9 + i as u32, 1, 16, line, &bold)?;
            merge_text(ws, 9 + i as u32, 17, 32, line, &bold)?;
        }
        for (c1, c2, label, val) in [
            (
                1,
                8,
                "Method of Dispatch",
                string(op, "transport_type", "Sea"),
            ),
            (
                9,
                16,
                "Type of Shipment",
                string(op, "shipment_type", "FCL"),
            ),
            (
                17,
                24,
                "Country of Origin of Goods",
                string(op, "country_origin", "China"),
            ),
            (
                25,
                32,
                "Country of Final Destination",
                string(op, "country_destination", "Brazil"),
            ),
        ] {
            merge_text(ws, 15, c1, c2, label, &normal)?;
            merge_text(ws, 16, c1, c2, &val, &bold)?;
        }
        for (c1, c2, label, val) in [
            (1, 8, "Vessel / Aircraft", string(op, "vessel_name", "—")),
            (9, 16, "Voyage No", string(op, "voyage_number", "—")),
        ] {
            merge_text(ws, 17, c1, c2, label, &normal)?;
            merge_text(ws, 18, c1, c2, &val, &bold)?;
        }
        let packing_info = format!(
            "CONTAINER: {}{}",
            string(c, "name", "—"),
            if s(c, "seal_number").is_empty() {
                String::new()
            } else {
                format!("\nSEAL: {}", s(c, "seal_number"))
            }
        );
        merge_text(ws, 17, 17, 32, "Packing Information", &normal)?;
        vertical_merge(ws, 18, 22, 17, 32, &packing_info, &bold)?;
        for (c1, c2, label, val) in [
            (
                1,
                8,
                "Port of Loading",
                string(op, "dispatch_port", "Ningbo"),
            ),
            (9, 16, "Date of Departure", string(op, "departure_date", "")),
        ] {
            merge_text(ws, 19, c1, c2, label, &normal)?;
            merge_text(ws, 20, c1, c2, &val, &bold)?;
        }
        for (c1, c2, label, val) in [
            (
                1,
                8,
                "Port of Discharge",
                string(op, "dispatch_destination", "Navegantes"),
            ),
            (
                9,
                16,
                "Final Destination",
                string(op, "dispatch_destination", "Navegantes"),
            ),
        ] {
            merge_text(ws, 21, c1, c2, label, &normal)?;
            merge_text(ws, 22, c1, c2, &val, &bold)?;
        }
        for (r1, r2, c1, c2, label) in [
            (23, 24, 1, 3, "Carton ID"),
            (23, 24, 4, 6, "Product Code"),
            (23, 24, 7, 10, "Goods Description"),
            (23, 24, 11, 13, "Quantity"),
            (23, 24, 14, 15, "QTT/CTN"),
            (23, 24, 16, 17, "Cartons"),
            (23, 23, 18, 20, "Measures"),
            (23, 24, 21, 22, "CBM"),
            (23, 24, 23, 24, "TTL CBM"),
            (23, 24, 25, 26, "CTN NW"),
            (23, 24, 27, 28, "CTN GW"),
            (23, 24, 29, 30, "TTL NW"),
            (23, 24, 31, 32, "TTL GW"),
        ] {
            vertical_merge(ws, r1, r2, c1, c2, label, &header)?;
        }
        for (col, label) in [(18, "L"), (19, "W"), (20, "H")] {
            text(ws, 24, col, label, &header)?;
        }
        for (n, it) in its.iter().enumerate() {
            let r = 25 + n as u32;
            let q = num(it, "quantity");
            let qctn = num(it, "quantity_per_carton").max(1.);
            let ctn = cartons(it);
            let l = num(it, "carton_length");
            let w = num(it, "carton_width");
            let h = num(it, "carton_height");
            let cbm = num(it, "cbm").max(l * w * h / 1_000_000.);
            let total_cbm = if num(it, "total_cbm") > 0. {
                num(it, "total_cbm")
            } else {
                cbm * ctn
            };
            let nw = num(it, "total_net_weight");
            let gw = num(it, "total_gross_weight");
            let unit_nw = num(it, "carton_net_weight").max(if ctn > 0. { nw / ctn } else { 0. });
            let unit_gw = num(it, "carton_gross_weight").max(if ctn > 0. { gw / ctn } else { 0. });
            let code = string(
                it,
                "product_code",
                &string(
                    it,
                    "product_sku",
                    &string(it, "exporter", &string(it, "supplier", "")),
                ),
            );
            let mut desc = s(it, "product_name");
            if spare(it) {
                desc = format!("Spare parts\n{}", string(it, "description", &desc));
            } else if !s(it, "voltage").is_empty() && !desc.contains(&s(it, "voltage")) {
                desc = format!("{desc}\n{code} {}", s(it, "voltage"));
            } else if !desc.contains(&code) {
                desc = format!("{desc}\n{code}");
            }
            merge_text(ws, r, 1, 3, &s(it, "carton_id"), &normal)?;
            merge_text(ws, r, 4, 6, &code, &normal)?;
            merge_text(ws, r, 7, 10, &desc, &normal)?;
            merge_number(ws, r, 11, 12, q, &normal)?;
            text(ws, r, 13, &string(it, "unit", "pcs"), &normal)?;
            merge_number(ws, r, 14, 15, qctn, &normal)?;
            merge_formula(ws, r, 16, 17, &format!("=L{}/O{}", r + 1, r + 1), &normal)?;
            number(ws, r, 18, l, &normal)?;
            number(ws, r, 19, w, &normal)?;
            number(ws, r, 20, h, &normal)?;
            if l > 0. && w > 0. && h > 0. {
                merge_formula(
                    ws,
                    r,
                    21,
                    22,
                    &format!("=(S{}*T{}*U{})/1000000", r + 1, r + 1, r + 1),
                    &normal,
                )?;
            } else {
                merge_number(ws, r, 21, 22, cbm, &normal)?;
            }
            if l > 0. && w > 0. && h > 0. {
                merge_formula(ws, r, 23, 24, &format!("=V{}*Q{}", r + 1, r + 1), &normal)?;
            } else {
                merge_number(ws, r, 23, 24, total_cbm, &normal)?;
            }
            merge_number(ws, r, 25, 26, unit_nw, &normal)?;
            merge_number(ws, r, 27, 28, unit_gw, &normal)?;
            merge_formula(ws, r, 29, 30, &format!("=Z{}*Q{}", r + 1, r + 1), &normal)?;
            merge_formula(ws, r, 31, 32, &format!("=Q{}*AB{}", r + 1, r + 1), &normal)?;
        }
        merge_text(ws, total, 1, 4, "", &bold)?;
        merge_text(ws, total, 5, 7, "Total This Page", &bold)?;
        merge_formula(
            ws,
            total,
            11,
            12,
            &format!("=SUM(L26:L{})", last + 1),
            &bold,
        )?;
        merge_formula(
            ws,
            total,
            16,
            17,
            &format!("=SUM(Q26:Q{})", last + 1),
            &bold,
        )?;
        merge_formula(
            ws,
            total,
            23,
            24,
            &format!("=SUM(X26:X{})", last + 1),
            &bold,
        )?;
        merge_formula(
            ws,
            total,
            29,
            30,
            &format!("=SUM(AD26:AD{})", last + 1),
            &bold,
        )?;
        merge_formula(
            ws,
            total,
            31,
            32,
            &format!("=SUM(AF26:AF{})", last + 1),
            &bold,
        )?;
        merge_text(ws, cons, 1, 4, "", &bold)?;
        merge_text(ws, cons, 5, 15, "Consignment Total", &bold)?;
        for (start, end, col) in [(16, 17, "Q"), (23, 24, "X"), (29, 30, "AD"), (31, 32, "AF")] {
            let f = if pages.len() == 1 {
                format!("={col}{}", total + 1)
            } else {
                format!(
                    "={}",
                    pages
                        .iter()
                        .enumerate()
                        .map(|(j, pc)| {
                            let row = 26 + count_items(pc) as u32;
                            if j == idx {
                                format!("{col}{row}")
                            } else if j == 0 {
                                format!("PL!{col}{row}")
                            } else {
                                format!("'PL ({})'!{col}{row}", j + 1)
                            }
                        })
                        .collect::<Vec<_>>()
                        .join(" + ")
                )
            };
            merge_formula(ws, cons, start, end, &f, &bold)?;
        }
        let foot = cons + 1;
        merge_text(ws, foot, 1, 16, "Additional Info", &normal)?;
        merge_text(ws, foot, 17, 32, "Place and Date of Issue", &normal)?;
        let mfg_info = "Manufaturing: Name: NINGBO RUNCHEN INTELLIGENT TECHNOLOGY CO., LTD\nEmail: manager@ramllykitchen.com\nAdress: No. 518, Huan Qu Nan Road Andong Town Industrial Park, Hangzhou Bay New District, Zhejiang Province China";
        vertical_merge(ws, foot + 1, foot + 10, 1, 16, mfg_info, &normal)?;
        merge_text(ws, foot + 1, 17, 24, "Ningbo", &bold)?;
        merge_text(
            ws,
            foot + 1,
            25,
            32,
            &string(op, "departure_date", ""),
            &bold,
        )?;
        merge_text(ws, foot + 2, 17, 32, "Signatory Company", &normal)?;
        merge_text(ws, foot + 3, 17, 32, &seller, &bold)?;
        merge_text(
            ws,
            foot + 4,
            17,
            32,
            "Name of Authorized Signatory",
            &normal,
        )?;
        merge_text(ws, foot + 5, 17, 24, "Jiliang", &bold)?;
        merge_text(ws, foot + 5, 25, 32, "Fan", &bold)?;
        merge_text(ws, foot + 6, 17, 32, "Signature", &normal)?;
        vertical_merge(
            ws,
            foot + 7,
            foot + 10,
            17,
            32,
            "YOUR SIGNATURE AND COMPANY STAMP HERE",
            &bold,
        )?;
        for col in 0..33 {
            ws.set_column_width(col, if col == 0 { 2.0 } else { 10.0 })
                .map_err(|_| internal())?;
        }
    }
    // The source packing generator appends one spare-parts worksheet when at
    // least one item is marked as a spare part. It is rendered below with the
    // same row/column contract as the standalone report.
    if global.iter().any(|i| spare(i)) {
        add_spare_sheet(&mut wb, op, containers).await?;
    }
    workbook_bytes(wb)
}

pub(super) async fn spare_parts(
    op: &Value,
    containers: &[Value],
) -> Result<Vec<u8>, crate::ApiError> {
    let mut wb = Workbook::new();
    add_spare_sheet(&mut wb, op, containers).await?;
    workbook_bytes(wb)
}

async fn add_spare_sheet(
    wb: &mut Workbook,
    op: &Value,
    containers: &[Value],
) -> Result<(), crate::ApiError> {
    let ws = wb.add_worksheet();
    ws.set_name("Spare Parts Details").map_err(|_| internal())?;
    let head = head();
    let normal = body();
    let bold = bold_body();
    let headers = [
        "生产单号",
        "Voltage",
        "型号（model）",
        "Spare parts list",
        "配件照片",
        "QTY （pcs）",
        "出货箱数(CARTON)",
        "外箱尺寸(SIZE)",
        "",
        "",
        "体积(CBM)",
        "净重(N.W)",
        "毛重(G.W)",
        "总净重(TOTAI N.W)",
        "总毛重(TOTAL G.W.)",
        "唛头 \nshipping Mark",
    ];
    for (c, h) in headers.iter().enumerate() {
        text(ws, 0, c as u16, h, &head)?;
    }
    text(ws, 1, 7, "长(L)", &head)?;
    text(ws, 1, 8, "宽(W)", &head)?;
    text(ws, 1, 9, "高(H)", &head)?;
    for (r, c1, c2) in [
        (0, 0, 0),
        (0, 1, 1),
        (0, 2, 2),
        (0, 3, 3),
        (0, 4, 4),
        (0, 5, 5),
        (0, 6, 6),
        (0, 7, 9),
        (0, 10, 10),
        (0, 15, 15),
    ] {
        if c1 != c2 {
            ws.merge_range(r, c1, r, c2, headers[c1 as usize], &head)
                .map_err(|_| internal())?;
        } else {
            vertical_merge(ws, 0, 1, c1, c2, headers[c1 as usize], &head)?;
        }
    }
    for c in 11..=14 {
        text(ws, 1, c, "KGS", &head)?;
    }
    let photo_urls: Vec<String> = containers
        .iter()
        .flat_map(|c| items(c))
        .filter(|it| spare(it))
        .map(|it| string(it, "photo_url", ""))
        .collect();
    let photos = public_images(&photo_urls).await;
    let mut r = 2;
    let (mut qsum, mut csum, mut cbms, mut nws, mut gws) = (0., 0., 0., 0., 0.);
    let mut found = false;
    for c in containers {
        for it in items(c) {
            if !spare(it) {
                continue;
            }
            found = true;
            let q = num(it, "quantity");
            let ct = cartons(it);
            let l = num(it, "carton_length");
            let w = num(it, "carton_width");
            let h = num(it, "carton_height");
            let cbm = if num(it, "total_cbm") > 0. {
                num(it, "total_cbm")
            } else {
                l * w * h / 1_000_000. * ct
            };
            let nw = if num(it, "total_net_weight") > 0. {
                num(it, "total_net_weight")
            } else {
                num(it, "carton_net_weight") * ct
            };
            let gw = if num(it, "total_gross_weight") > 0. {
                num(it, "total_gross_weight")
            } else {
                num(it, "carton_gross_weight") * ct
            };
            let model = string(it, "product_code", &string(it, "product_name", "—"));
            let po = string(
                it,
                "product_sku",
                &string(
                    it,
                    "product_code",
                    &string(c, "name", &string(op, "name", "—")),
                ),
            );
            let parts = field(it, "spare_parts_json")
                .as_str()
                .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
                .and_then(|value| value.as_array().cloned())
                .map(|parts| {
                    parts
                        .iter()
                        .filter_map(|part| {
                            let name = string(part, "name", "");
                            (!name.is_empty()).then(|| {
                                format!(
                                    "{}\u{FF1A}{}pcs",
                                    name,
                                    field(part, "quantity").as_i64().unwrap_or(0)
                                )
                            })
                        })
                        .collect::<Vec<_>>()
                        .join("\n")
                })
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| {
                    string(it, "description", &string(it, "product_name", "\u{2014}"))
                });
            let shipping = format!(
                "Spare parts \nModel {} {}\n{}\n\nTotal\u{FF1A}{}pcs",
                model,
                s(it, "voltage"),
                parts,
                q as i64
            );
            for (col, v) in [
                (0, po),
                (1, string(it, "voltage", "—")),
                (2, model),
                (
                    3,
                    if parts.is_empty() {
                        s(it, "product_name")
                    } else {
                        parts
                    },
                ),
            ] {
                text(ws, r, col, v.as_str(), &normal)?;
            }
            let photo = string(it, "photo_url", "");
            if let Some(bytes) = photos.get(&photo) {
                if let Ok(image) = Image::new_from_buffer(bytes) {
                    ws.insert_image_fit_to_cell(r, 4, &image, false)
                        .map_err(|_| internal())?;
                } else {
                    text(ws, r, 4, "—", &normal)?;
                }
            } else {
                text(ws, r, 4, "—", &normal)?;
            }
            for (col, v) in [
                (5, q),
                (6, ct),
                (7, l),
                (8, w),
                (9, h),
                (10, cbm),
                (11, num(it, "carton_net_weight")),
                (12, num(it, "carton_gross_weight")),
                (13, nw),
                (14, gw),
            ] {
                number(ws, r, col, v, &normal)?;
            }
            text(ws, r, 15, &shipping, &normal)?;
            qsum += q;
            csum += ct;
            cbms += cbm;
            nws += nw;
            gws += gw;
            r += 1;
        }
    }
    if !found {
        text(ws, 2, 0, "—", &normal)?;
        text(ws, 2, 2, "Nenhuma peça de reposição cadastrada", &normal)?;
    } else {
        text(ws, r, 4, "合计  Total", &bold)?;
        for (c, v) in [(5, qsum), (6, csum), (10, cbms), (13, nws), (14, gws)] {
            number(ws, r, c, v, &bold)?;
        }
    }
    for col in 0..16 {
        ws.set_column_width(col, if col == 15 { 34. } else { 16. })
            .map_err(|_| internal())?;
    }
    Ok(())
}

async fn public_images(raw_urls: &[String]) -> HashMap<String, Vec<u8>> {
    let mut out = HashMap::new();
    let mut seen = std::collections::HashSet::new();
    let mut targets: Vec<(String, reqwest::Url, String, SocketAddr)> = Vec::new();
    for raw in raw_urls {
        if raw.is_empty() || !seen.insert(raw.clone()) {
            continue;
        }
        #[cfg(test)]
        if raw == "https://fixture.invalid/report-photo.png" {
            let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../backend/app/modules/reports/assets/mold_tool_photo.png");
            if let Ok(bytes) = std::fs::read(path) {
                out.insert(raw.clone(), bytes);
            }
            continue;
        }
        let Some(url) = reqwest::Url::parse(raw).ok() else {
            continue;
        };
        if !matches!(url.scheme(), "http" | "https")
            || !url.username().is_empty()
            || url.password().is_some()
        {
            continue;
        }
        let Some(host) = url.host_str().map(str::to_owned) else {
            continue;
        };
        let Some(port) = url.port_or_known_default() else {
            continue;
        };
        let Ok(addresses) = tokio::net::lookup_host((host.as_str(), port)).await else {
            continue;
        };
        let addresses: Vec<SocketAddr> = addresses.collect();
        if addresses.is_empty() || addresses.iter().any(|a| !public_ip(a.ip())) {
            continue;
        }
        targets.push((raw.clone(), url, host, addresses[0]));
    }
    if targets.is_empty() {
        return out;
    }
    let mut builder = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(3));
    let mut resolved_hosts = std::collections::HashSet::new();
    for (_, _, host, address) in &targets {
        if resolved_hosts.insert(host.clone()) {
            builder = builder.resolve(host, *address);
        }
    }
    let Ok(client) = builder.build() else {
        return out;
    };
    let semaphore = std::sync::Arc::new(Semaphore::new(8));
    let mut tasks = tokio::task::JoinSet::new();
    for (raw, url, _, _) in targets {
        let client = client.clone();
        let semaphore = std::sync::Arc::clone(&semaphore);
        tasks.spawn(async move {
            let _permit = semaphore.acquire_owned().await.ok()?;
            let response = client
                .get(url)
                .header(reqwest::header::USER_AGENT, "Pareto report exporter")
                .send()
                .await
                .ok()?;
            if !response.status().is_success() {
                return None;
            }
            if response
                .content_length()
                .is_some_and(|len| len > 5 * 1024 * 1024)
            {
                return None;
            }
            let bytes = response.bytes().await.ok()?;
            if bytes.len() > 5 * 1024 * 1024 {
                return None;
            }
            Some((raw, bytes.to_vec()))
        });
    }
    while let Some(joined) = tasks.join_next().await {
        if let Ok(Some((raw, bytes))) = joined {
            if Image::new_from_buffer(&bytes).is_ok() {
                out.insert(raw, bytes);
            }
        }
    }
    out
}
fn public_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v) => {
            let o = v.octets();
            !(o[0] == 0
                || o[0] == 10
                || o[0] == 127
                || o[0] >= 224
                || (o[0] == 100 && (64..=127).contains(&o[1]))
                || (o[0] == 169 && o[1] == 254)
                || (o[0] == 172 && (16..=31).contains(&o[1]))
                || (o[0] == 192 && (o[1] == 0 || o[1] == 168))
                || (o[0] == 198 && (o[1] == 18 || o[1] == 19 || o[1] == 51))
                || (o[0] == 203 && o[1] == 0))
        }
        IpAddr::V6(v) => {
            let o = v.octets();
            !(v.is_unspecified()
                || v.is_loopback()
                || o[0] == 0xff
                || (o[0] & 0xfe) == 0xfc
                || (o[0] == 0xfe && (o[1] & 0xc0) == 0x80)
                || v.to_ipv4_mapped()
                    .is_some_and(|v4| !public_ip(IpAddr::V4(v4))))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{Cursor, Read};
    use zip::ZipArchive;

    fn workbook_text(bytes: Vec<u8>) -> String {
        let mut archive = ZipArchive::new(Cursor::new(bytes)).expect("xlsx zip");
        let mut text = String::new();
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i).unwrap();
            if entry.name().ends_with(".xml") {
                let mut part = String::new();
                entry.read_to_string(&mut part).unwrap();
                text.push_str(&part);
            }
        }
        text
    }

    // This fixture intentionally has multiple line items and containers. The
    // assertions pin semantic cells/formulas from the Python report contracts.
    #[tokio::test]
    async fn five_operation_reports_keep_python_content_contract_for_multi_container_fixture() {
        let op = json!({"name":"IMP-42","status":"fabricacao","created_at":"2026-01-15","exchange_rate":5.1,"freight_value":80,"insurance_value":12,"invoice_number":"PI-42","departure_date":"2026-02-01","company":{"name":"Buyer Ltd"}});
        let item1 = json!({"product_name":"Air Fryer","product_code":"AF01","product_sku":"SKU-1","supplier":"Factory A","exporter":"Exporter A","ncm_code":"8516","quantity":10,"quantity_per_carton":5,"carton_quantity":2,"carton_length":40,"carton_width":30,"carton_height":20,"cbm":0.024,"total_cbm":0.048,"carton_net_weight":8,"carton_gross_weight":9,"total_net_weight":16,"total_gross_weight":18,"unit_fob":120,"total_fob":1200,"customs_value":6000,"ii_value":60,"ipi_value":20,"pis_value":10,"cofins_value":30,"unit_import_cost":40,"unit_final_cost":50,"margin_contribution_percent":22.5,"is_spare_part":false});
        let item2 = json!({"product_name":"Spare parts","product_code":"AF02","product_sku":"SKU-2","supplier":"Factory B","ncm_code":"8516","quantity":4,"quantity_per_carton":2,"carton_quantity":2,"carton_length":20,"carton_width":10,"carton_height":10,"total_cbm":0.004,"carton_net_weight":1,"carton_gross_weight":1.5,"total_net_weight":2,"total_gross_weight":3,"unit_fob":5,"total_fob":20,"customs_value":100,"ii_value":1,"ipi_value":2,"pis_value":3,"cofins_value":4,"unit_import_cost":2,"unit_final_cost":7,"margin_contribution_percent":12.5,"is_spare_part":true,"description":"Filter","spare_parts_json":"[{\"name\":\"Filter\",\"quantity\":2}]"});
        let containers = vec![
            json!({"id":1,"name":"C-42","supplier":"Factory A","total_products_value":1200,"final_total_cost":1500,"items":[item1,item2]}),
            json!({"id":2,"name":"C-43","supplier":"Factory B","total_products_value":300,"final_total_cost":450,"items":[item1]}),
        ];
        let summary = workbook_text(super::super::summary_xlsx(&op, &containers).unwrap());
        assert!(summary.contains("RESUMO DE OPERA"));
        assert!(summary.contains("C-43"));
        assert!(summary.contains("1500"));
        let unit = workbook_text(super::super::unit_cost_xlsx(&containers).unwrap());
        assert!(unit.contains("CUSTO UNIT"));
        assert!(unit.contains("Factory B"));
        assert!(unit.contains("Air Fryer"));
        let sp = workbook_text(spare_parts(&op, &containers).await.unwrap());
        assert!(sp.contains("Spare Parts Details"));
        assert!(sp.contains("SKU-2"));
        assert!(sp.contains("Filter"));
        let pl = workbook_text(packing_list(&op, &containers).await.unwrap());
        assert!(pl.contains("PL (2)"));
        assert!(pl.contains("Consignment Total"));
        assert!(pl.contains("SUM(L26:L27)"));
        assert!(pl.contains("C-43"));
        assert!(pl.contains("Spare Parts Details"));
        let ci = workbook_text(commercial_invoice(&op, &containers).unwrap());
        assert!(ci.contains("CI (2)"));
        assert!(ci.contains("Total This Page"));
        assert!(ci.contains("Consignment Total"));
        assert!(ci.contains("Exporter A"));
        assert!(ci.contains("PI-42"));
    }
}
