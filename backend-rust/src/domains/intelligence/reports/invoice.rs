//! Proforma and mold invoices. Kept separate so the other reports module stays
//! stable while these templates preserve the expected workbook layout.
use super::*;
use chrono::Datelike;
use rust_xlsxwriter::{FormatAlign, Image};
use std::collections::HashMap;
use tokio::sync::Semaphore;

fn err() -> crate::ApiError {
    crate::ApiError::Internal
}
fn text(v: &Value, key: &str, fallback: &str) -> String {
    v.get(key)
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .unwrap_or(fallback)
        .to_owned()
}
fn number(v: &Value, key: &str, fallback: f64) -> f64 {
    v.get(key).and_then(Value::as_f64).unwrap_or(fallback)
}
fn rounded(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}
fn fmt(font_size: f64, bold: bool, align: FormatAlign) -> Format {
    let f = Format::new()
        .set_font_name("Calibri")
        .set_font_size(font_size)
        .set_text_wrap()
        .set_align(align)
        .set_border(FormatBorder::Thin);
    if bold {
        f.set_bold()
    } else {
        f
    }
}
fn merged(
    ws: &mut Worksheet,
    r: u32,
    c1: u16,
    c2: u16,
    value: &str,
    f: &Format,
) -> Result<(), crate::ApiError> {
    ws.merge_range(r, c1, r, c2, value, f)
        .map(|_| ())
        .map_err(|_| err())
}
fn put(ws: &mut Worksheet, r: u32, c: u16, value: &str, f: &Format) -> Result<(), crate::ApiError> {
    ws.write_string_with_format(r, c, value, f)
        .map(|_| ())
        .map_err(|_| err())
}
fn putn(ws: &mut Worksheet, r: u32, c: u16, value: f64, f: &Format) -> Result<(), crate::ApiError> {
    ws.write_number_with_format(r, c, value, f)
        .map(|_| ())
        .map_err(|_| err())
}
fn money(bold: bool) -> Format {
    fmt(10.0, bold, FormatAlign::Right).set_num_format("$ #,##0.00")
}
fn val_date(value: &str, full: bool) -> String {
    let date = value
        .get(..10)
        .and_then(|s| chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").ok());
    let Some(d) = date else {
        return value.to_owned();
    };
    let month = d.format(if full { "%B" } else { "%b" }).to_string();
    if full {
        format!("{:02} {month} {}", d.day(), d.year())
    } else {
        let suffix = match d.day() {
            1 | 21 | 31 => "st",
            2 | 22 => "nd",
            3 | 23 => "rd",
            _ => "th",
        };
        format!("{:02}{suffix} {month} {}", d.day(), d.year())
    }
}
fn report_asset_roots() -> Vec<std::path::PathBuf> {
    let mut roots = Vec::new();
    let mut push = |root: std::path::PathBuf| {
        if !roots.contains(&root) {
            roots.push(root);
        }
    };
    if let Ok(cwd) = std::env::current_dir() {
        push(cwd.join("assets").join("reports"));
        push(cwd.join("backend-rust").join("assets").join("reports"));
    }
    push(
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("assets")
            .join("reports"),
    );
    roots
}

fn report_asset_path(file_name: &str) -> Option<std::path::PathBuf> {
    report_asset_roots()
        .into_iter()
        .map(|root| root.join(file_name))
        .find(|path| path.is_file())
}

fn all_items<'a>(containers: &'a [Value]) -> Vec<&'a Value> {
    containers
        .iter()
        .flat_map(|c| {
            c.get("items")
                .and_then(Value::as_array)
                .into_iter()
                .flatten()
        })
        .collect()
}
fn item_amount(it: &Value, multiplier: f64) -> f64 {
    let qty = number(it, "quantity", 0.0);
    let unit_exw = number(it, "unit_exw", 0.0);
    let unit = if unit_exw == 0.0 || multiplier == 0.7 {
        rounded(number(it, "unit_fob", 0.0) * multiplier)
    } else {
        rounded(unit_exw)
    };
    if let Some(vars) = it
        .get("variants")
        .and_then(Value::as_array)
        .filter(|v| !v.is_empty())
    {
        rounded(
            vars.iter()
                .map(|v| {
                    let price = number(v, "fob_unit_price", number(it, "unit_fob", 0.0));
                    let unit_price = if price > 0.0 {
                        rounded(price * multiplier)
                    } else {
                        unit
                    };
                    rounded(number(v, "quantity", 0.0) * unit_price)
                })
                .sum(),
        )
    } else {
        rounded(qty * unit)
    }
}
fn factory<'a>(containers: &'a [Value], key: &str) -> &'a Value {
    containers
        .iter()
        .find_map(|c| c.get(key).filter(|v| v.is_object()))
        .unwrap_or(&Value::Null)
}
fn buyer_lines(b: &Value, mold: bool) -> Vec<String> {
    vec![
        text(
            b,
            "company_name",
            "NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA",
        ),
        format!(
            "Tax ID: CNPJ: {}",
            text(
                b,
                "tax_id",
                if mold {
                    "55842202/0001-72"
                } else {
                    "55842202/0002-53"
                }
            )
        ),
        text(
            b,
            "address_line1",
            if mold {
                "Rodovia Deputado Antonio Heil, 1001. Km: 01 ARMZ: G3 Sala: 91"
            } else {
                "Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102"
            },
        ),
        text(
            b,
            "address_line2",
            if mold {
                "Itajaí / SC"
            } else {
                "Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000"
            },
        ),
        format!("Tel: {}", text(b, "phone", "+55 71 9132-0839")),
        text(b, "email", "bruno.pena@animoshop.com.br"),
    ]
}

pub(super) fn proforma_xlsx(
    op: &Value,
    containers: &[Value],
    ov: &Value,
    images: &HashMap<String, Vec<u8>>,
) -> Result<Vec<u8>, crate::ApiError> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("PI").map_err(|_| err())?;
    let title = fmt(14.0, true, FormatAlign::Center);
    let regular = fmt(10.0, false, FormatAlign::Left);
    let bold = fmt(10.0, true, FormatAlign::Left);
    let center = fmt(9.5, false, FormatAlign::Center);
    let center_bold = fmt(9.5, true, FormatAlign::Center);
    let blue = fmt(9.0, true, FormatAlign::Left).set_font_color("#0563C1");
    let rows = [
        0.5, 8.0, 8.0, 8.5, 8.5, 34.0, 11.5, 5.5, 9.0, 8.0, 9.5, 8.0, 11.5, 11.5, 8.5, 8.0, 11.5,
    ];
    for (c, w) in rows.iter().enumerate() {
        ws.set_column_width(c as u16, *w).map_err(|_| err())?;
    }
    merged(ws, 0, 1, 16, &text(ov, "title", "PROFORMA INVOICE"), &title)?;
    let its = all_items(containers);
    if its.is_empty() {
        put(ws, 1, 1, "Nenhum contêiner com itens encontrado.", &regular)?;
        return wb.save_to_buffer().map_err(|_| err());
    }
    let amount: f64 = its.iter().map(|it| item_amount(it, 0.3)).sum::<f64>();
    let factory = factory(containers, "factory_data");
    let supplier = containers
        .iter()
        .find_map(|c| {
            c.get("supplier")
                .and_then(Value::as_str)
                .filter(|s| !s.is_empty())
        })
        .unwrap_or("");
    let ship = ov.get("shipper").unwrap_or(&Value::Null);
    let ship_name = text(ship, "name", &text(factory, "shipper_name", supplier));
    let ship_addr = text(ship, "address", &text(factory, "shipper_address", "—"));
    let ship_contact = text(ship, "contact", &text(factory, "shipper_contact", "—"));
    let ship_email = text(ship, "email", &text(factory, "shipper_email", "—"));
    merged(
        ws,
        1,
        1,
        6,
        &format!(
            "Shipper: {ship_name}\nADD: {ship_addr}\nContact: {ship_contact}\nMail: {ship_email}"
        ),
        &fmt(10.0, true, FormatAlign::Left),
    )?;
    merged(ws, 1, 9, 16, "Pages", &regular)?;
    merged(ws, 2, 9, 16, "1 of 1", &regular)?;
    merged(ws, 4, 9, 12, "Invoice Number", &regular)?;
    merged(ws, 4, 13, 16, "Issue Date", &regular)?;
    let inv = text(ov, "invoice_number", &text(op, "invoice_number", ""));
    let issue = text(
        ov,
        "issue_date",
        &chrono::Utc::now().date_naive().to_string(),
    );
    let due_default = chrono::NaiveDate::parse_from_str(&issue, "%Y-%m-%d")
        .ok()
        .map(|d| (d + chrono::Duration::days(90)).to_string())
        .unwrap_or_default();
    merged(ws, 5, 9, 12, &inv, &fmt(10.0, true, FormatAlign::Left))?;
    merged(
        ws,
        5,
        13,
        16,
        &val_date(&issue, false),
        &fmt(10.0, true, FormatAlign::Left),
    )?;
    merged(ws, 6, 9, 12, "Buyer Reference", &regular)?;
    merged(ws, 6, 13, 16, "Due Date", &regular)?;
    merged(ws, 7, 9, 12, &text(ov, "buyer_reference", ""), &bold)?;
    merged(
        ws,
        7,
        13,
        16,
        &val_date(&text(ov, "due_date", &due_default), false),
        &bold,
    )?;
    merged(ws, 1, 7, 8, "", &regular)?;
    merged(ws, 8, 1, 8, "Consignee", &regular)?;
    merged(ws, 8, 9, 16, "Buyer", &regular)?;
    for (i, line) in buyer_lines(ov.get("buyer").unwrap_or(&Value::Null), false)
        .iter()
        .enumerate()
    {
        let f = if i >= 4 { &blue } else { &bold };
        put(ws, 9 + i as u32, 1, line, f)?;
        put(ws, 9 + i as u32, 9, line, f)?;
    }
    let shipping = ov.get("shipping").unwrap_or(&Value::Null);
    let p1 = number(
        shipping,
        "pct_primeiro",
        number(op, "financeiro_pct_primeiro", 0.0),
    );
    let p2 = number(
        shipping,
        "pct_segundo",
        number(op, "financeiro_pct_segundo", 0.0),
    );
    let (p1, p2) = if p1 == 0.0 && p2 == 0.0 {
        (100.0, 0.0)
    } else {
        (p1, p2)
    };
    let pay = text(shipping, "payment_text", "");
    let payment = if !pay.is_empty() {
        pay
    } else if p1 > 0.0 && p2 > 0.0 {
        format!(
            "Swift Transfer\n{}% DEPOSIT (USD {:.2}), {}% (USD {:.2}) BEFORE DELIVERY",
            p1,
            amount * p1 / 100.0,
            p2,
            amount * p2 / 100.0
        )
    } else if p1 > 0.0 && p1 < 100.0 {
        format!(
            "Swift Transfer\n{}% DEPOSIT (USD {:.2}), {:.0}% (USD {:.2}) BEFORE DELIVERY",
            p1,
            amount * p1 / 100.0,
            100.0 - p1,
            amount * (100.0 - p1) / 100.0
        )
    } else if p2 > 0.0 {
        format!(
            "Swift Transfer\n{}% (USD {:.2}) BEFORE DELIVERY",
            p2,
            amount * p2 / 100.0
        )
    } else {
        format!("Swift Transfer\n100% DEPOSIT (USD {amount:.2})")
    };
    let dispatch = text(shipping, "method_of_dispatch", "Sea");
    let shipment = text(shipping, "type_of_shipment", "FCL");
    let lead = text(shipping, "lead_time", "45-50 days");
    let loading = text(
        shipping,
        "port_of_loading",
        &text(factory, "port_of_loading", "Ningbo"),
    );
    let discharge = text(
        shipping,
        "port_of_discharge",
        &text(op, "dispatch_port", "Navegantes"),
    );
    let delivery = text(shipping, "delivery_date", &text(op, "date_entregue", ""));
    for (col, label) in [
        (1, "Method of Dispatch"),
        (5, "Type of Shipment"),
        (9, "Terms / Method of Payment"),
        (13, "Lead Time"),
    ] {
        merged(ws, 15, col, col + 3, label, &regular)?;
    }
    merged(ws, 16, 1, 4, &dispatch, &bold)?;
    merged(ws, 16, 5, 8, &shipment, &bold)?;
    merged(ws, 16, 9, 12, &payment, &bold)?;
    merged(ws, 16, 13, 16, &lead, &bold)?;
    for (col, label) in [
        (1, "Port of Loanding"),
        (5, "Port of Discharge"),
        (13, "Delivery Date"),
    ] {
        merged(ws, 17, col, col + 3, label, &regular)?;
    }
    merged(ws, 18, 1, 4, &loading, &bold)?;
    merged(ws, 18, 5, 8, &discharge, &bold)?;
    merged(ws, 18, 13, 16, &val_date(&delivery, false), &bold)?;
    let hr = 19;
    for (c, label) in [
        (1, "Product Code"),
        (3, "Reference Photos"),
        (5, "Goods Description"),
        (9, ""),
        (11, "Unit Type"),
        (13, "Price"),
        (15, "Amount"),
    ] {
        merged(ws, hr, c, c + 1, label, &center)?;
    }
    let mut total = 0.0;
    let mut r = 20;
    for it in &its {
        let vars = it
            .get("variants")
            .and_then(Value::as_array)
            .filter(|v| !v.is_empty());
        let n = vars.map(|v| v.len().max(1)).unwrap_or(1);
        merged(ws, r, 1, 2, &text(it, "product_code", "—"), &center_bold)?;
        merged(ws, r, 3, 4, "", &center)?;
        if let Some(url) = it
            .get("photo_url")
            .and_then(Value::as_str)
            .and_then(|u| images.get(u))
        {
            if let Ok(image) = Image::new_from_buffer(url) {
                let image = image.set_scale_to_size(95, 85, true);
                ws.insert_image(r, 3, &image).map_err(|_| err())?;
            }
        }
        if let Some(vs) = vars {
            for (idx, v) in vs.iter().enumerate() {
                let row = r + idx as u32;
                merged(
                    ws,
                    row,
                    5,
                    8,
                    &text(it, "description", &text(it, "product_name", "")),
                    &center,
                )?;
                merged(
                    ws,
                    row,
                    9,
                    10,
                    &number(v, "quantity", 0.0).to_string(),
                    &center,
                )?;
                merged(ws, row, 11, 12, "pcs", &center)?;
                let p = number(v, "fob_unit_price", number(it, "unit_fob", 0.0));
                let p = if p > 0.0 {
                    rounded(p * 0.3)
                } else {
                    rounded(number(it, "unit_exw", 0.0))
                };
                let a = rounded(number(v, "quantity", 0.0) * p);
                putn(ws, row, 13, p, &money(false))?;
                putn(ws, row, 15, a, &money(false))?;
                total += a;
            }
        } else {
            let q = number(it, "quantity", 0.0);
            let p = if number(it, "unit_exw", 0.0) == 0.0 {
                rounded(number(it, "unit_fob", 0.0) * 0.3)
            } else {
                rounded(number(it, "unit_exw", 0.0))
            };
            let a = rounded(q * p);
            merged(
                ws,
                r,
                5,
                8,
                &text(it, "description", &text(it, "product_name", "")),
                &center,
            )?;
            merged(ws, r, 9, 10, &q.to_string(), &center)?;
            merged(ws, r, 11, 12, &text(it, "unit_type", "pcs"), &center)?;
            putn(ws, r, 13, p, &money(false))?;
            putn(ws, r, 15, a, &money(false))?;
            total += a;
        }
        r += n as u32;
    }
    merged(ws, r, 1, 12, "Total This Page", &bold)?;
    putn(ws, r, 15, total, &money(true))?;
    r += 1;
    merged(ws, r, 1, 14, "Consignment Total", &bold)?;
    putn(ws, r, 15, total, &money(true))?;
    r += 2;
    let mfg = ov.get("manufacturer").unwrap_or(&Value::Null);
    merged(
        ws,
        r,
        1,
        8,
        &format!(
            "Manufacturer\n{}\n{}\n{}",
            text(mfg, "name", ""),
            text(mfg, "address", ""),
            text(mfg, "email", "")
        ),
        &regular,
    )?;
    merged(ws, r, 9, 14, "TOTAL:", &bold)?;
    putn(ws, r, 15, total, &money(true))?;
    r += 1;
    merged(ws, r, 9, 16, &amount_to_words_usd(total), &bold)?;
    r += 2;
    let incoterm = text(ov, "incoterm", &text(op, "incoterms", "FOB"));
    merged(
        ws,
        r,
        1,
        8,
        &format!("Incoterms® 2020\n{incoterm}"),
        &regular,
    )?;
    merged(ws, r, 9, 14, "Currency", &regular)?;
    merged(ws, r, 15, 16, &text(ov, "currency", "USD"), &bold)?;
    r += 1;
    let bank = ov.get("bank").unwrap_or(&Value::Null);
    let sig = ov.get("signatory").unwrap_or(&Value::Null);
    merged(ws,r,1,8,&format!("Bank Details\nBeneficiar Name: {}\nBeneficiary Account No.: {}\nBeneficiary Address: {}\nSwift Code: {}\nBeneficiary Bank: {}\nBeneficiary Bank's Address: {} Bank Code: {}\nBranch Code: {}",text(bank,"beneficiary_name",&ship_name),text(bank,"beneficiary_account_number","—"),text(bank,"beneficiary_address",&ship_addr),text(bank,"swift_code","—"),text(bank,"beneficiary_bank","—"),text(bank,"beneficiary_bank_address","—"),text(bank,"bank_code",""),text(bank,"branch_code","—")),&regular)?;
    merged(
        ws,
        r,
        9,
        16,
        &format!(
            "Signatory Company\n{}\nName of Authorized Signatory\n{}    {}\n\nSignature",
            text(sig, "signatory_company", &ship_name),
            text(sig, "authorized_signatory", ""),
            text(sig, "authorized_signatory_2", "")
        ),
        &regular,
    )?;
    wb.save_to_buffer().map_err(|_| err())
}

fn amount_to_words_usd(amount: f64) -> String {
    const U: [&str; 20] = [
        "",
        "ONE",
        "TWO",
        "THREE",
        "FOUR",
        "FIVE",
        "SIX",
        "SEVEN",
        "EIGHT",
        "NINE",
        "TEN",
        "ELEVEN",
        "TWELVE",
        "THIRTEEN",
        "FOURTEEN",
        "FIFTEEN",
        "SIXTEEN",
        "SEVENTEEN",
        "EIGHTEEN",
        "NINETEEN",
    ];
    const T: [&str; 10] = [
        "", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY",
    ];
    fn words(n: i64, top: bool) -> String {
        if n == 0 {
            return String::new();
        }
        let mut n = n;
        let mut p = Vec::new();
        if n >= 1_000_000 {
            p.push(format!("{} MILLION", words(n / 1_000_000, false)));
            n %= 1_000_000;
            if n > 0 {
                p.push(",".into())
            }
        }
        if n >= 1_000 {
            p.push(format!("{} THOUSAND", words(n / 1_000, false)));
            n %= 1_000;
            if n > 0 {
                p.push(",".into())
            }
        }
        if n >= 100 {
            p.push(format!("{} HUNDRED", U[(n / 100) as usize]));
            n %= 100;
            if n > 0 {
                p.push("AND".into())
            }
        } else if top && n > 0 && !p.is_empty() {
            p.push("AND".into())
        }
        if n > 0 {
            if n < 20 {
                p.push(U[n as usize].into())
            } else {
                let u = n % 10;
                p.push(if u > 0 {
                    format!("{}-{}", T[(n / 10) as usize], U[u as usize])
                } else {
                    T[(n / 10) as usize].into()
                })
            }
        }
        p.join(" ").replace(" ,", ",")
    }
    if amount <= 0.0 {
        return "SAY US DOLLARS ZERO ONLY".into();
    }
    let cents = (amount * 100.0).round() as i64;
    let dollars = cents / 100;
    let cents = cents % 100;
    let mut out = format!(
        "SAY US DOLLARS {}",
        if dollars == 0 {
            "ZERO".into()
        } else {
            words(dollars, true)
        }
    );
    if cents > 0 {
        out.push_str(&format!(" AND {} CENTS", words(cents, false)))
    }
    out.push_str(" ONLY");
    out
}

pub(super) fn mold_xlsx(
    op: &Value,
    containers: &[Value],
    ov: &Value,
) -> Result<Vec<u8>, crate::ApiError> {
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name("PROFORMA INVOICE").map_err(|_| err())?;
    for (c, w) in [3.0, 14.0, 18.0, 38.0, 14.0, 12.0, 16.0, 16.0]
        .iter()
        .enumerate()
    {
        ws.set_column_width(c as u16, *w).map_err(|_| err())?;
    }
    let border = fmt(9.5, false, FormatAlign::Left);
    let center = fmt(9.5, false, FormatAlign::Center);
    let bold = fmt(9.5, true, FormatAlign::Left);
    let curr = money(false);
    merged(
        ws,
        0,
        1,
        7,
        "PROFORMA INVOICE",
        &fmt(16.0, true, FormatAlign::Center),
    )?;
    let fac = if op.get("mold_factory_data").is_some() {
        op.get("mold_factory_data").unwrap()
    } else {
        factory(containers, "mold_factory_data")
    };
    let inv = text(ov, "invoice_number", &text(op, "invoice_number", ""));
    let issue = text(
        ov,
        "issue_date",
        &chrono::Utc::now().date_naive().to_string(),
    );
    let seller = ov
        .get("seller")
        .or_else(|| ov.get("shipper"))
        .unwrap_or(&Value::Null);
    let seller_name = text(
        seller,
        "name",
        &text(fac, "seller_name", &text(fac, "name", "—")),
    );
    let seller_addr = text(seller, "address", &text(fac, "seller_address", ""));
    let seller_phone = text(
        seller,
        "phone",
        &text(seller, "contact", &text(fac, "seller_phone", "")),
    );
    merged(
        ws,
        1,
        1,
        3,
        &format!("Seller: {seller_name}\nAddres: {seller_addr}\nTel/Mobile: {seller_phone}"),
        &border,
    )?;
    // Resolve only shipped assets or files beneath frontend/public; never let
    // a saved logo path escape those roots.
    let logo = text(ov, "logo_url", &text(fac, "logo_url", ""));
    let asset_roots = report_asset_roots();
    let public = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../frontend/public");
    let aoja = seller_name.to_lowercase().contains("aoja") || logo.to_lowercase().contains("aoja");
    let candidates = if aoja {
        asset_roots
            .iter()
            .map(|root| root.join("aoja_logo.png"))
            .collect::<Vec<_>>()
    } else if !logo.is_empty() {
        let base = std::path::Path::new(&logo).file_name().unwrap_or_default();
        let mut candidates: Vec<_> = asset_roots
            .iter()
            .map(|root| root.join(base))
            .collect();
        candidates.push(public.join(logo.trim_start_matches(&['/', '\\'][..])));
        candidates
    } else {
        Vec::new()
    };
    let mut allowed_roots = asset_roots;
    allowed_roots.push(public);
    if let Some(path) = candidates.into_iter().find(|p| {
        p.canonicalize().ok().is_some_and(|resolved| {
            allowed_roots.iter().any(|root| {
                root.canonicalize()
                    .ok()
                    .is_some_and(|allowed| resolved.starts_with(allowed))
            })
        })
    }) {
        if let Ok(image) = Image::new(&path) {
            let image = image.set_scale_to_size(95, 45, true);
            ws.insert_image(1, 4, &image).map_err(|_| err())?;
        }
    }
    merged(ws, 1, 5, 7, "Page\n1 of 1", &border)?;
    merged(ws, 2, 5, 6, "Invoice Number", &border)?;
    put(ws, 2, 7, "Issue Date", &border)?;
    merged(ws, 3, 5, 6, &inv, &border)?;
    put(ws, 3, 7, &val_date(&issue, true), &border)?;
    merged(ws, 4, 5, 6, "Buyer Reference", &border)?;
    put(ws, 4, 7, "Due Date", &border)?;
    merged(ws, 5, 5, 6, &text(ov, "buyer_reference", ""), &border)?;
    put(
        ws,
        5,
        7,
        &val_date(&text(ov, "due_date", ""), true),
        &border,
    )?;
    let buyer = buyer_lines(ov.get("buyer").unwrap_or(&Value::Null), true).join("\n");
    merged(ws, 6, 1, 4, &format!("Buyer\n{buyer}"), &border)?;
    let custom = ov
        .get("mold_items")
        .and_then(Value::as_array)
        .filter(|v| !v.is_empty());
    let mut items: Vec<Value> = Vec::new();
    if let Some(list) = custom {
        items.extend(list.iter().cloned());
    } else {
        let mut grouped: std::collections::BTreeMap<String, (String, f64)> =
            std::collections::BTreeMap::new();
        for it in all_items(containers) {
            let name = text(it, "product_name", &text(it, "description", ""));
            let lower = name.to_lowercase();
            let mut code = text(it, "product_code", "");
            if code.is_empty() || code == "—" {
                code = if ["3l", "2.5l", "ra311"].iter().any(|s| lower.contains(s)) {
                    "RA311M".into()
                } else if ["8l", "ra862", "ra861"].iter().any(|s| lower.contains(s)) {
                    "RA862D".into()
                } else if ["12l", "rc008"].iter().any(|s| lower.contains(s)) {
                    "RC008".into()
                } else {
                    name.clone()
                };
            }
            let description = if lower.contains("12") || code == "RC008" {
                "High Quality Steel 12l air fryer Injection Mold".to_owned()
            } else if lower.contains('8') || lower.contains('4') || code == "RA862D" {
                "High Quality Steel 4,5l air fryer Injection Mold".to_owned()
            } else if lower.contains('3') || lower.contains('2') || code == "RA311M" {
                "High Quality Steel 2l air fryer Injection Mold".to_owned()
            } else {
                format!("High Quality Steel {name} Injection Mold")
            };
            let entry = grouped.entry(code).or_insert((description, 0.0));
            entry.1 += number(it, "unit_fob", 0.0) * number(it, "quantity", 0.0);
        }
        for (_, (description, fob_total)) in grouped {
            let price = if fob_total > 0.0 {
                rounded(fob_total * 0.70)
            } else {
                10271.0
            };
            items.push(json!({"product_code":"","description":description,"quantity":1,"unit_type":"mold","price":price,"amount":price}));
        }
        if items.is_empty() {
            items.extend([json!({"description":"High Quality Steel 2l air fryer Injection Mold","quantity":1,"unit_type":"mold","price":10271.0,"amount":10271.0}),json!({"description":"High Quality Steel 4,5l air fryer Injection Mold","quantity":1,"unit_type":"mold","price":10271.0,"amount":10271.0}),json!({"description":"High Quality Steel 12l air fryer Injection Mold","quantity":1,"unit_type":"mold","price":10271.0,"amount":10271.0})]);
        }
    }
    let table_total: f64 = items
        .iter()
        .map(|i| {
            number(
                i,
                "amount",
                number(i, "quantity", 1.0) * number(i, "price", 0.0),
            )
        })
        .sum();
    let ship = ov.get("shipping").unwrap_or(&Value::Null);
    let custom_pay = text(ov, "custom_payment_text", &text(ship, "payment_text", ""));
    let contract = number(ov, "contract_value", 0.0);
    let contract_no = text(ov, "contract_number", &inv);
    let installment = text(ov, "installment_label", "SECOND INSTALLMENT");
    let pay = if !custom_pay.is_empty() {
        custom_pay
    } else if contract > 0.0 {
        format!("SWIFT TRANSFER\n{installment} IN THE VALUE OF USD $ {table_total:.2}\nFOR THE PAYMENT OF CONTRACT NO. {contract_no} CONTRACT VALUE: USD {contract:.2}\nBALANCE AFTER PAYMENT: USD {:.2}",(contract-table_total).max(0.0))
    } else {
        format!("SWIFT TRANSFER\n{installment} IN THE VALUE OF USD $ {table_total:.2}\nFOR THE PAYMENT OF CONTRACT NO. {contract_no}")
    };
    merged(
        ws,
        6,
        5,
        7,
        &format!("Terms / Method of Payment\n{pay}"),
        &border,
    )?;
    let hdr = 11;
    for (c, h) in [
        (1, "Product Code"),
        (2, "Reference Photos"),
        (3, "Goods Description"),
        (4, "Unit Quantity"),
        (5, "Unit Type"),
        (6, "Price"),
        (7, "Amount"),
    ] {
        put(ws, hdr, c, h, &center)?;
    }
    let mold_image = if let Some(photo) = report_asset_path("mold_tool_photo.png") {
        Some(
            Image::new(&photo)
                .map_err(|_| err())?
                .set_scale_to_size(75, 48, true),
        )
    } else {
        None
    };
    for (ix, it) in items.iter().enumerate() {
        let r = 12 + ix as u32;
        ws.set_row_height(r, 55.0).map_err(|_| err())?;
        put(ws, r, 1, &text(it, "product_code", ""), &center)?;
        put(ws, r, 2, "", &center)?;
        put(ws, r, 3, &text(it, "description", ""), &center)?;
        putn(ws, r, 4, number(it, "quantity", 1.0), &center)?;
        put(ws, r, 5, &text(it, "unit_type", "mold"), &center)?;
        let p = number(it, "price", 0.0);
        putn(ws, r, 6, p, &curr)?;
        putn(
            ws,
            r,
            7,
            number(it, "amount", number(it, "quantity", 1.0) * p),
            &curr,
        )?;
        if let Some(image) = &mold_image {
            ws.insert_image(r, 2, image).map_err(|_| err())?;
        }
    }
    let mut r = 12 + items.len() as u32;
    for _ in 0..3 {
        ws.set_row_height(r, 24.0).map_err(|_| err())?;
        for c in 1..=7 {
            put(ws, r, c, "", &border)?;
        }
        putn(ws, r, 7, 0.0, &money(false))?;
        r += 1;
    }
    for (label, val) in [
        ("Total This Page", table_total),
        ("Consignment Total", table_total),
    ] {
        merged(ws, r, 1, 6, label, &border)?;
        putn(ws, r, 7, val, &money(false))?;
        r += 1;
    }
    let add=text(ov,"additional_info",&format!("THIRD INSTALLMENT : USD  ${table_total:.2}\nPayment to be made according to updated banking details as per Amendment No. 3 to Contract {inv}"));
    merged(ws, r, 1, 4, &format!("Additional Info\n{add}"), &border)?;
    merged(ws, r, 5, 6, "TOTAL:", &bold)?;
    putn(ws, r, 7, table_total, &money(true))?;
    r += 1;
    merged(ws, r, 5, 7, &amount_to_words_usd(table_total), &bold)?;
    r += 1;
    merged(
        ws,
        r,
        5,
        7,
        &format!("Currency\n{}", text(ov, "currency", "USD")),
        &border,
    )?;
    r += 1;
    let bank = ov.get("bank").unwrap_or(&Value::Null);
    let sig = ov.get("signatory").unwrap_or(&Value::Null);
    merged(ws,r,1,4,&format!("Bank Details\nBeneficiar Name : {}\nBeneficiary Account No.: {}\nBeneficiary Address: {}\nSwift Code: {}\nBeneficiary Bank: {}\nBeneficiary Bank's Address: {} Bank Code: {}\nBranch Code: {}",text(bank,"beneficiary_name",&seller_name),text(bank,"beneficiary_account_number",&text(bank,"beneficiary_account","—")),text(bank,"beneficiary_address",&seller_addr),text(bank,"swift_code","—"),text(bank,"beneficiary_bank","—"),text(bank,"beneficiary_bank_address","—"),text(bank,"bank_code",""),text(bank,"branch_code","—")),&border)?;
    merged(
        ws,
        r,
        5,
        7,
        &format!(
            "Signatory Company\n{}\nName of Authorized Signatory\n{}    {}\nSignature",
            text(sig, "signatory_company", &seller_name),
            text(sig, "authorized_signatory", ""),
            text(sig, "authorized_signatory_2", "")
        ),
        &border,
    )?;
    wb.save_to_buffer().map_err(|_| err())
}

/// Fetch only safe public HTTP(S) product images, mirroring the Python report
/// image guard: no local/private addresses, redirects, or oversized payloads.
pub(super) async fn fetch_public_images(containers: &[Value]) -> HashMap<String, Vec<u8>> {
    let client = match reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_secs(5))
        .build()
    {
        Ok(v) => v,
        Err(_) => return HashMap::new(),
    };
    let mut urls = std::collections::HashSet::new();
    for it in all_items(containers) {
        if let Some(u) = it
            .get("photo_url")
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
        {
            urls.insert(u.to_owned());
        }
    }
    let mut targets = Vec::new();
    for raw in urls {
        let Ok(url) = reqwest::Url::parse(&raw) else {
            continue;
        };
        if !matches!(url.scheme(), "http" | "https") {
            continue;
        }
        let Some(host) = url.host_str() else { continue };
        if host.eq_ignore_ascii_case("localhost") || host.ends_with(".local") {
            continue;
        }
        let port = url.port_or_known_default().unwrap_or(443);
        let Ok(addrs) = tokio::net::lookup_host((host, port)).await else {
            continue;
        };
        let addrs: Vec<_> = addrs.collect();
        let public = !addrs.is_empty()
            && addrs.into_iter().all(|a| {
                let ip = a.ip();
                match ip {
                    std::net::IpAddr::V4(v) => {
                        !(v.is_private()
                            || v.is_loopback()
                            || v.is_link_local()
                            || v.is_broadcast()
                            || v.is_unspecified()
                            || v.is_multicast())
                    }
                    std::net::IpAddr::V6(v) => {
                        !(v.is_loopback()
                            || v.is_unique_local()
                            || v.is_unicast_link_local()
                            || v.is_unspecified()
                            || v.is_multicast())
                    }
                }
            });
        if !public {
            continue;
        }
        targets.push((raw, url));
    }
    let semaphore = std::sync::Arc::new(Semaphore::new(8));
    let mut tasks = tokio::task::JoinSet::new();
    for (raw, url) in targets {
        let client = client.clone();
        let semaphore = std::sync::Arc::clone(&semaphore);
        tasks.spawn(async move {
            let _permit = semaphore.acquire_owned().await.ok()?;
            let resp = client
                .get(url)
                .header(reqwest::header::USER_AGENT, "Pareto-Reports/3.0")
                .send()
                .await
                .ok()?;
            if !resp.status().is_success() || resp.content_length().unwrap_or(0) > 5_000_000 {
                return None;
            }
            let bytes = resp.bytes().await.ok()?;
            if bytes.len() <= 5_000_000 && Image::new_from_buffer(&bytes).is_ok() {
                Some((raw, bytes.to_vec()))
            } else {
                None
            }
        });
    }
    let mut out = HashMap::new();
    while let Some(joined) = tasks.join_next().await {
        if let Ok(Some((raw, bytes))) = joined {
            out.insert(raw, bytes);
        }
    }
    out
}

#[cfg(test)]
mod parity_fixtures {
    use super::*;

    #[test]
    fn write_synthetic_invoice_workbooks_for_python_parity_check() {
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("target/invoice-parity");
        std::fs::create_dir_all(&dir).unwrap();
        let op =
            json!({"name":"SYNTHETIC-PI","invoice_number":"BASE-PI","dispatch_port":"Navegantes"});
        let photo_path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("assets/reports/mold_tool_photo.png");
        let photo = std::fs::read(photo_path).unwrap();
        let containers = vec![
            json!({"supplier":"Fixture Factory","factory_data":{"shipper_name":"Fixture Seller","shipper_address":"Fixture Road 1","shipper_contact":"+1 555 0100","shipper_email":"seller@example.test","port_of_loading":"Ningbo"},"mold_factory_data":{"seller_name":"Fixture Tooling","seller_address":"Tool Road","seller_phone":"+1 555 0101"},"items":[{"product_name":"Fixture kettle","product_code":"FK-1","description":"Fixture description","quantity":2,"unit_fob":100.0,"unit_exw":80.0,"photo_url":"https://fixture.invalid/photo.png","variants":[{"quantity":2,"fob_unit_price":100.0,"sku":"FK-1-B"}]}]}),
        ];
        let proforma = json!({"title":"PROFORMA FIXTURE","invoice_number":"EDITED-PI-42","issue_date":"2026-01-15","due_date":"2026-04-15","buyer_reference":"BUYER-REF-42","buyer":{"company_name":"Fixture Buyer Ltd","tax_id":"11/222","address_line1":"Buyer Road 2","address_line2":"Fixture City","phone":"+1 555 0102","email":"buyer@example.test"},"shipper":{"name":"Edited Seller","address":"Edited Road","contact":"+1 555 0103","email":"edited@example.test"},"shipping":{"method_of_dispatch":"Air","type_of_shipment":"LCL","port_of_loading":"Shanghai","port_of_discharge":"Itajai","lead_time":"14 days","delivery_date":"2026-05-01","payment_text":"Fixture payment terms","pct_primeiro":30.0,"pct_segundo":70.0},"manufacturer":{"name":"Fixture Manufacturer","address":"Factory Road","email":"mfg@example.test"},"bank":{"beneficiary_name":"Fixture Beneficiary","beneficiary_account_number":"123-456","swift_code":"FIXTURESWIFT","beneficiary_bank":"Fixture Bank","beneficiary_bank_address":"Bank Road","bank_code":"F01","branch_code":"B01"},"signatory":{"signatory_company":"Fixture Signatory Ltd","authorized_signatory":"Signer One","authorized_signatory_2":"Signer Two"},"currency":"USD","incoterm":"FOB"});
        let mut images = HashMap::new();
        images.insert("https://fixture.invalid/photo.png".to_owned(), photo);
        std::fs::write(
            dir.join("rust_proforma.xlsx"),
            proforma_xlsx(&op, &containers, &proforma, &images).unwrap(),
        )
        .unwrap();
        let mold = json!({"title":"MOLD FIXTURE","invoice_number":"EDITED-MOLD-42","issue_date":"2026-01-15","due_date":"2026-04-15","buyer_reference":"MOLD-REF-42","buyer":{"company_name":"Fixture Buyer Ltd","tax_id":"11/222","address_line1":"Buyer Road 2","address_line2":"Fixture City","phone":"+1 555 0102","email":"buyer@example.test"},"seller":{"name":"Fixture Tooling Ltd","address":"Tool Road 7","phone":"+1 555 0101"},"shipping":{"payment_text":"Fixture mold payment"},"contract_number":"CONTRACT-42","contract_value":1000.0,"installment_label":"THIRD INSTALLMENT","custom_payment_text":"Fixture mold payment","additional_info":"Fixture additional info","currency":"USD","mold_items":[{"product_code":"MOLD-7","description":"Fixture mold tool","quantity":2,"unit_type":"set","price":125.5,"amount":251.0}],"bank":{"beneficiary_name":"Fixture Beneficiary","beneficiary_account_number":"123-456","swift_code":"FIXTURESWIFT","beneficiary_bank":"Fixture Bank","beneficiary_bank_address":"Bank Road","bank_code":"F01","branch_code":"B01"},"signatory":{"signatory_company":"Fixture Signatory Ltd","authorized_signatory":"Signer One","authorized_signatory_2":"Signer Two"}});
        std::fs::write(
            dir.join("rust_mold.xlsx"),
            mold_xlsx(&op, &containers, &mold).unwrap(),
        )
        .unwrap();
    }
}
