//! Minimal DANFE (NF-e auxiliary document) PDF renderer used by the Correios
//! "nota-fiscal/pdf" route. It parses the NF-e XML stored in the ERP and
//! produces a valid PDF with the invoice identification, parties, totals and
//! item table. The layout is intentionally simpler than the legacy Python
//! fpdf renderer but keeps every fiscal field needed to confer the invoice.

use quick_xml::{events::Event, Reader as XmlReader};
use std::collections::HashMap;

const PAGE_W: f32 = 595.28;
const PAGE_H: f32 = 841.89;
const MARGIN: f32 = 24.0;

#[derive(Default, Debug, Clone)]
struct Item {
    codigo: String,
    descricao: String,
    ncm: String,
    cfop: String,
    unidade: String,
    quantidade: String,
    valor_unitario: String,
    valor_total: String,
}

#[derive(Default, Debug)]
struct Danfe {
    chave: String,
    numero: String,
    serie: String,
    modelo: String,
    natureza: String,
    emissao: String,
    protocolo: String,
    emit_nome: String,
    emit_doc: String,
    emit_ie: String,
    emit_endereco: String,
    dest_nome: String,
    dest_doc: String,
    dest_ie: String,
    dest_endereco: String,
    transp_nome: String,
    transp_doc: String,
    volumes: String,
    peso_bruto: String,
    peso_liquido: String,
    total_produtos: String,
    total_frete: String,
    total_seguro: String,
    total_desconto: String,
    total_icms: String,
    total_ipi: String,
    total_icms_st: String,
    total_nota: String,
    inf_cpl: String,
    items: Vec<Item>,
}

fn local_name(name: &[u8]) -> &[u8] {
    name.rsplit(|byte| *byte == b':').next().unwrap_or(name)
}

fn decode_text(
    event: &quick_xml::events::BytesText<'_>,
    _decoder: quick_xml::encoding::Decoder,
) -> Result<String, String> {
    let decoded = event.decode().map_err(|_| "texto XML inválido")?;
    quick_xml::escape::unescape(&decoded)
        .map(|value| value.into_owned())
        .map_err(|_| "entidade XML inválida".to_owned())
}

fn attr_value(
    event: &quick_xml::events::BytesStart<'_>,
    name: &[u8],
    decoder: quick_xml::encoding::Decoder,
) -> Option<String> {
    for attribute in event.attributes().flatten() {
        if local_name(attribute.key.as_ref()) == name {
            return attribute.decode_and_unescape_value(decoder).ok().map(|v| v.into_owned());
        }
    }
    None
}

fn join_endereco(
    logradouro: &str,
    numero: &str,
    bairro: &str,
    cidade: &str,
    uf: &str,
    cep: &str,
) -> String {
    let mut parts = Vec::new();
    let linha1 = [logradouro.trim(), numero.trim()]
        .into_iter()
        .filter(|v| !v.is_empty())
        .collect::<Vec<_>>()
        .join(", ");
    if !linha1.is_empty() {
        parts.push(linha1);
    }
    if !bairro.trim().is_empty() {
        parts.push(bairro.trim().to_owned());
    }
    let cidade_uf = [cidade.trim(), uf.trim()]
        .into_iter()
        .filter(|v| !v.is_empty())
        .collect::<Vec<_>>()
        .join("/");
    if !cidade_uf.is_empty() {
        parts.push(cidade_uf);
    }
    if !cep.trim().is_empty() {
        parts.push(format!("CEP {}", cep.trim()));
    }
    parts.join(" - ")
}

fn parse_nfe(xml_text: &str) -> Result<Danfe, String> {
    let mut reader = XmlReader::from_str(xml_text);
    let mut buffer = Vec::new();
    let mut stack: Vec<String> = Vec::new();
    let mut danfe = Danfe::default();
    let mut emit_end: HashMap<&'static str, String> = HashMap::new();
    let mut dest_end: HashMap<&'static str, String> = HashMap::new();
    let mut current_item: Option<Item> = None;
    let mut in_det = false;

    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) => {
                let name = String::from_utf8_lossy(local_name(event.name().as_ref())).into_owned();
                if name == "infNFe" {
                    if let Some(id) = attr_value(&event, b"Id", reader.decoder()) {
                        danfe.chave = id.chars().filter(char::is_ascii_digit).collect();
                    }
                }
                if name == "det" {
                    in_det = true;
                    current_item = Some(Item::default());
                }
                stack.push(name);
            }
            Ok(Event::Empty(_)) => {}
            Ok(Event::Text(event)) => {
                let text = decode_text(&event, reader.decoder())?;
                let value = text.trim();
                if value.is_empty() {
                    continue;
                }
                let path = stack.join("/");
                if path.ends_with("det/prod") || in_det && path.contains("/det/prod/") {
                    if let Some(item) = current_item.as_mut() {
                        match stack.last().map(String::as_str) {
                            Some("cProd") => item.codigo = value.to_owned(),
                            Some("xProd") => item.descricao = value.to_owned(),
                            Some("NCM") => item.ncm = value.to_owned(),
                            Some("CFOP") => item.cfop = value.to_owned(),
                            Some("uCom") => item.unidade = value.to_owned(),
                            Some("qCom") => item.quantidade = value.to_owned(),
                            Some("vUnCom") => item.valor_unitario = value.to_owned(),
                            Some("vProd") => item.valor_total = value.to_owned(),
                            _ => {}
                        }
                    }
                    continue;
                }
                match path.as_str() {
                    "nfeProc/NFe/infNFe/ide/nNF" | "NFe/infNFe/ide/nNF" => danfe.numero = value.to_owned(),
                    "nfeProc/NFe/infNFe/ide/serie" | "NFe/infNFe/ide/serie" => danfe.serie = value.to_owned(),
                    "nfeProc/NFe/infNFe/ide/mod" | "NFe/infNFe/ide/mod" => danfe.modelo = value.to_owned(),
                    "nfeProc/NFe/infNFe/ide/natOp" | "NFe/infNFe/ide/natOp" => danfe.natureza = value.to_owned(),
                    "nfeProc/NFe/infNFe/ide/dhEmi" | "NFe/infNFe/ide/dhEmi" => danfe.emissao = value.to_owned(),
                    "nfeProc/protNFe/infProt/nProt" | "protNFe/infProt/nProt" => danfe.protocolo = value.to_owned(),
                    "nfeProc/NFe/infNFe/emit/xNome" | "NFe/infNFe/emit/xNome" => danfe.emit_nome = value.to_owned(),
                    "nfeProc/NFe/infNFe/emit/CNPJ" | "NFe/infNFe/emit/CNPJ" => danfe.emit_doc = value.to_owned(),
                    "nfeProc/NFe/infNFe/emit/IE" | "NFe/infNFe/emit/IE" => danfe.emit_ie = value.to_owned(),
                    "nfeProc/NFe/infNFe/dest/xNome" | "NFe/infNFe/dest/xNome" => danfe.dest_nome = value.to_owned(),
                    "nfeProc/NFe/infNFe/dest/CNPJ" | "NFe/infNFe/dest/CNPJ" | "nfeProc/NFe/infNFe/dest/CPF" | "NFe/infNFe/dest/CPF" => danfe.dest_doc = value.to_owned(),
                    "nfeProc/NFe/infNFe/dest/IE" | "NFe/infNFe/dest/IE" => danfe.dest_ie = value.to_owned(),
                    "nfeProc/NFe/infNFe/transp/transporta/xNome" | "NFe/infNFe/transp/transporta/xNome" => danfe.transp_nome = value.to_owned(),
                    "nfeProc/NFe/infNFe/transp/transporta/CNPJ" | "nfeProc/NFe/infNFe/transp/transporta/CPF" | "NFe/infNFe/transp/transporta/CNPJ" | "NFe/infNFe/transp/transporta/CPF" => danfe.transp_doc = value.to_owned(),
                    "nfeProc/NFe/infNFe/transp/vol/qVol" | "NFe/infNFe/transp/vol/qVol" => danfe.volumes = value.to_owned(),
                    "nfeProc/NFe/infNFe/transp/vol/pesoB" | "NFe/infNFe/transp/vol/pesoB" => danfe.peso_bruto = value.to_owned(),
                    "nfeProc/NFe/infNFe/transp/vol/pesoL" | "NFe/infNFe/transp/vol/pesoL" => danfe.peso_liquido = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vProd" | "NFe/infNFe/total/ICMSTot/vProd" => danfe.total_produtos = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vFrete" | "NFe/infNFe/total/ICMSTot/vFrete" => danfe.total_frete = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vSeg" | "NFe/infNFe/total/ICMSTot/vSeg" => danfe.total_seguro = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vDesc" | "NFe/infNFe/total/ICMSTot/vDesc" => danfe.total_desconto = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vICMS" | "NFe/infNFe/total/ICMSTot/vICMS" => danfe.total_icms = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vIPI" | "NFe/infNFe/total/ICMSTot/vIPI" => danfe.total_ipi = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vST" | "NFe/infNFe/total/ICMSTot/vST" => danfe.total_icms_st = value.to_owned(),
                    "nfeProc/NFe/infNFe/total/ICMSTot/vNF" | "NFe/infNFe/total/ICMSTot/vNF" => danfe.total_nota = value.to_owned(),
                    "nfeProc/NFe/infNFe/infAdic/infCpl" | "NFe/infNFe/infAdic/infCpl" => danfe.inf_cpl = value.to_owned(),
                    _ => {
                        if stack.len() >= 2 {
                            let parent = stack[stack.len() - 2].as_str();
                            let leaf = stack.last().map(String::as_str).unwrap_or("");
                            if parent == "enderEmit" {
                                emit_end.insert(
                                    match leaf {
                                        "xLgr" => "xLgr",
                                        "nro" => "nro",
                                        "xBairro" => "xBairro",
                                        "xMun" => "xMun",
                                        "UF" => "UF",
                                        "CEP" => "CEP",
                                        _ => "",
                                    },
                                    value.to_owned(),
                                );
                            } else if parent == "enderDest" {
                                dest_end.insert(
                                    match leaf {
                                        "xLgr" => "xLgr",
                                        "nro" => "nro",
                                        "xBairro" => "xBairro",
                                        "xMun" => "xMun",
                                        "UF" => "UF",
                                        "CEP" => "CEP",
                                        _ => "",
                                    },
                                    value.to_owned(),
                                );
                            }
                        }
                    }
                }
            }
            Ok(Event::End(event)) => {
                let name = String::from_utf8_lossy(local_name(event.name().as_ref())).into_owned();
                if name == "det" {
                    in_det = false;
                    if let Some(item) = current_item.take() {
                        danfe.items.push(item);
                    }
                }
                stack.pop();
            }
            Ok(Event::CData(event)) => {
                let text = event.decode().map_err(|_| "CDATA inválido")?;
                if stack.last().map(String::as_str) == Some("infCpl") {
                    danfe.inf_cpl.push_str(&text);
                }
            }
            Ok(Event::Eof) => break,
            Err(_) => return Err("XML da NF-e inválido".to_owned()),
            _ => {}
        }
        buffer.clear();
    }

    danfe.emit_endereco = join_endereco(
        emit_end.get("xLgr").map(String::as_str).unwrap_or(""),
        emit_end.get("nro").map(String::as_str).unwrap_or(""),
        emit_end.get("xBairro").map(String::as_str).unwrap_or(""),
        emit_end.get("xMun").map(String::as_str).unwrap_or(""),
        emit_end.get("UF").map(String::as_str).unwrap_or(""),
        emit_end.get("CEP").map(String::as_str).unwrap_or(""),
    );
    danfe.dest_endereco = join_endereco(
        dest_end.get("xLgr").map(String::as_str).unwrap_or(""),
        dest_end.get("nro").map(String::as_str).unwrap_or(""),
        dest_end.get("xBairro").map(String::as_str).unwrap_or(""),
        dest_end.get("xMun").map(String::as_str).unwrap_or(""),
        dest_end.get("UF").map(String::as_str).unwrap_or(""),
        dest_end.get("CEP").map(String::as_str).unwrap_or(""),
    );
    if danfe.chave.is_empty() && danfe.items.is_empty() && danfe.numero.is_empty() {
        return Err("XML da NF-e sem dados reconhecíveis".to_owned());
    }
    Ok(danfe)
}

/// Encodes a Rust string into a PDF literal string. Characters outside Latin-1
/// are replaced by `?` to keep the PDF valid with the built-in Helvetica font.
fn pdf_escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len() * 2);
    for ch in text.chars() {
        match ch {
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            '\\' => out.push_str("\\\\"),
            '\r' | '\n' => out.push(' '),
            c if (c as u32) < 32 => out.push(' '),
            c if (c as u32) < 127 => out.push(c),
            c if (c as u32) <= 255 => out.push_str(&format!("\\{:03o}", c as u32)),
            _ => out.push('?'),
        }
    }
    out
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        return text.to_owned();
    }
    let mut out = text.chars().take(max_chars.saturating_sub(3)).collect::<String>();
    out.push_str("...");
    out
}

struct Page {
    ops: String,
}

struct Canvas {
    pages: Vec<Page>,
    y: f32,
}

impl Canvas {
    fn new() -> Self {
        Self {
            pages: vec![Page { ops: String::new() }],
            y: MARGIN,
        }
    }

    fn ops(&mut self) -> &mut String {
        &mut self.pages.last_mut().expect("page").ops
    }

    fn ensure_space(&mut self, needed: f32) {
        if self.y + needed > PAGE_H - MARGIN {
            self.pages.push(Page { ops: String::new() });
            self.y = MARGIN;
        }
    }

    fn text(&mut self, x: f32, y_top: f32, size: f32, bold: bool, text: &str) {
        let font = if bold { "/F2" } else { "/F1" };
        let y = PAGE_H - y_top - size;
        let escaped = pdf_escape(text);
        self.ops().push_str(&format!(
            "BT {font} {size:.1} Tf 1 0 0 1 {x:.2} {y:.2} Tm ({escaped}) Tj ET\n"
        ));
    }

    fn line(&mut self, x1: f32, y_top1: f32, x2: f32, y_top2: f32) {
        let y1 = PAGE_H - y_top1;
        let y2 = PAGE_H - y_top2;
        self.ops().push_str(&format!(
            "0.6 w {x1:.2} {y1:.2} m {x2:.2} {y2:.2} l S\n"
        ));
    }

    fn rect(&mut self, x: f32, y_top: f32, w: f32, h: f32) {
        let y = PAGE_H - y_top - h;
        self.ops().push_str(&format!("0.6 w {x:.2} {y:.2} {w:.2} {h:.2} re S\n"));
    }

    fn section(&mut self, title: &str) {
        self.ensure_space(36.0);
        self.y += 6.0;
        self.rect(MARGIN, self.y, PAGE_W - MARGIN * 2.0, 16.0);
        self.text(MARGIN + 4.0, self.y + 3.0, 8.5, true, title);
        self.y += 20.0;
    }

    fn line_text(&mut self, label: &str, value: &str) {
        self.ensure_space(12.0);
        let line = if label.is_empty() {
            value.to_owned()
        } else {
            format!("{label}: {value}")
        };
        self.text(MARGIN + 2.0, self.y, 8.0, false, &truncate_chars(&line, 118));
        self.y += 11.0;
    }

    fn finalize(self) -> Vec<u8> {
        let mut objects: Vec<Vec<u8>> = Vec::new();
        // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
        objects.push(b"<< /Type /Catalog /Pages 2 0 R >>".to_vec());
        objects.push(Vec::new()); // pages placeholder
        objects.push(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>".to_vec());
        objects.push(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>".to_vec());
        let mut page_ids = Vec::new();
        for page in &self.pages {
            let page_id = objects.len() + 1;
            let content_id = page_id + 1;
            page_ids.push(page_id);
            let content = page.ops.as_bytes().to_vec();
            objects.push(format!(
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_W:.2} {PAGE_H:.2}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_id} 0 R >>"
            ).into_bytes());
            let mut stream = format!("<< /Length {} >>\nstream\n", content.len()).into_bytes();
            stream.extend_from_slice(&content);
            stream.extend_from_slice(b"\nendstream");
            objects.push(stream);
        }
        let kids = page_ids.iter().map(|id| format!("{id} 0 R")).collect::<Vec<_>>().join(" ");
        objects[1] = format!("<< /Type /Pages /Kids [ {kids} ] /Count {} >>", page_ids.len()).into_bytes();

        let mut pdf: Vec<u8> = b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n".to_vec();
        let mut offsets = Vec::with_capacity(objects.len());
        for (idx, obj) in objects.iter().enumerate() {
            offsets.push(pdf.len());
            pdf.extend_from_slice(format!("{} 0 obj\n", idx + 1).as_bytes());
            pdf.extend_from_slice(obj);
            pdf.extend_from_slice(b"\nendobj\n");
        }
        let xref_offset = pdf.len();
        pdf.extend_from_slice(format!("xref\n0 {}\n", objects.len() + 1).as_bytes());
        pdf.extend_from_slice(b"0000000000 65535 f \n");
        for offset in offsets {
            pdf.extend_from_slice(format!("{offset:010} 00000 n \n").as_bytes());
        }
        pdf.extend_from_slice(format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
            objects.len() + 1
        ).as_bytes());
        pdf
    }
}

fn format_chave(chave: &str) -> String {
    chave
        .as_bytes()
        .chunks(4)
        .filter_map(|chunk| std::str::from_utf8(chunk).ok())
        .collect::<Vec<_>>()
        .join(" ")
}

pub(crate) fn render_danfe_pdf(xml_text: &str) -> Result<Vec<u8>, String> {
    let d = parse_nfe(xml_text)?;
    let mut c = Canvas::new();

    c.text(MARGIN, c.y, 13.0, true, "DANFE - Documento Auxiliar da Nota Fiscal Eletronica");
    c.y += 18.0;
    c.text(MARGIN, c.y, 8.5, false, &format!("NF-e {}", d.numero));
    c.text(MARGIN + 140.0, c.y, 8.5, false, &format!("Serie {}", d.serie));
    c.text(MARGIN + 240.0, c.y, 8.5, false, &format!("Modelo {}", if d.modelo.is_empty() { "55" } else { d.modelo.as_str() }));
    if !d.protocolo.is_empty() {
        c.text(MARGIN + 340.0, c.y, 8.5, false, &format!("Protocolo {}", d.protocolo));
    }
    c.y += 13.0;
    c.text(MARGIN, c.y, 8.0, true, &format!("CHAVE DE ACESSO: {}", format_chave(&d.chave)));
    c.y += 12.0;
    if !d.natureza.is_empty() || !d.emissao.is_empty() {
        c.text(
            MARGIN,
            c.y,
            8.0,
            false,
            &truncate_chars(&format!("Natureza da operacao: {}  |  Emissao: {}", d.natureza, d.emissao), 130),
        );
        c.y += 12.0;
    }

    c.section("EMITENTE");
    c.line_text("Razao social", &d.emit_nome);
    c.line_text("CNPJ", &d.emit_doc);
    if !d.emit_ie.is_empty() {
        c.line_text("Inscricao estadual", &d.emit_ie);
    }
    c.line_text("Endereco", &d.emit_endereco);

    c.section("DESTINATARIO / REMETENTE");
    c.line_text("Nome", &d.dest_nome);
    c.line_text("CPF/CNPJ", &d.dest_doc);
    if !d.dest_ie.is_empty() {
        c.line_text("Inscricao estadual", &d.dest_ie);
    }
    c.line_text("Endereco", &d.dest_endereco);

    if !d.transp_nome.is_empty() || !d.volumes.is_empty() {
        c.section("TRANSPORTADOR / VOLUMES");
        if !d.transp_nome.is_empty() {
            c.line_text("Transportador", &d.transp_nome);
        }
        if !d.transp_doc.is_empty() {
            c.line_text("CNPJ/CPF", &d.transp_doc);
        }
        if !d.volumes.is_empty() {
            c.line_text("Quantidade de volumes", &d.volumes);
        }
        if !d.peso_bruto.is_empty() {
            c.line_text("Peso bruto", &d.peso_bruto);
        }
        if !d.peso_liquido.is_empty() {
            c.line_text("Peso liquido", &d.peso_liquido);
        }
    }

    c.section("ITENS");
    c.ensure_space(14.0);
    c.text(MARGIN + 2.0, c.y, 7.5, true, "Codigo");
    c.text(MARGIN + 55.0, c.y, 7.5, true, "Descricao");
    c.text(MARGIN + 285.0, c.y, 7.5, true, "NCM");
    c.text(MARGIN + 325.0, c.y, 7.5, true, "CFOP");
    c.text(MARGIN + 360.0, c.y, 7.5, true, "Un");
    c.text(MARGIN + 385.0, c.y, 7.5, true, "Qtd");
    c.text(MARGIN + 435.0, c.y, 7.5, true, "Vl.Unit");
    c.text(MARGIN + 500.0, c.y, 7.5, true, "Vl.Total");
    c.y += 10.0;
    c.line(MARGIN, c.y, PAGE_W - MARGIN, c.y);
    c.y += 4.0;
    for item in &d.items {
        c.ensure_space(14.0);
        c.text(MARGIN + 2.0, c.y, 7.2, false, &truncate_chars(&item.codigo, 10));
        c.text(MARGIN + 55.0, c.y, 7.2, false, &truncate_chars(&item.descricao, 42));
        c.text(MARGIN + 285.0, c.y, 7.2, false, &truncate_chars(&item.ncm, 8));
        c.text(MARGIN + 325.0, c.y, 7.2, false, &truncate_chars(&item.cfop, 4));
        c.text(MARGIN + 360.0, c.y, 7.2, false, &truncate_chars(&item.unidade, 4));
        c.text(MARGIN + 385.0, c.y, 7.2, false, &truncate_chars(&item.quantidade, 8));
        c.text(MARGIN + 435.0, c.y, 7.2, false, &truncate_chars(&item.valor_unitario, 10));
        c.text(MARGIN + 500.0, c.y, 7.2, false, &truncate_chars(&item.valor_total, 10));
        c.y += 10.5;
        c.line(MARGIN, c.y - 2.0, PAGE_W - MARGIN, c.y - 2.0);
    }
    c.y += 4.0;

    c.section("TOTAIS");
    c.line_text(
        "Produtos / Frete / Seguro / Desconto",
        &format!(
            "{} / {} / {} / {}",
            d.total_produtos, d.total_frete, d.total_seguro, d.total_desconto
        ),
    );
    c.line_text(
        "ICMS / IPI / ICMS ST",
        &format!("{} / {} / {}", d.total_icms, d.total_ipi, d.total_icms_st),
    );
    c.line_text("Valor total da nota", &d.total_nota);

    if !d.inf_cpl.trim().is_empty() {
        c.section("INFORMACOES COMPLEMENTARES");
        let text = d.inf_cpl.trim();
        for chunk in text.as_bytes().chunks(110) {
            let part = String::from_utf8_lossy(chunk);
            c.line_text("", &part);
        }
    }

    Ok(c.finalize())
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe35261212345678000199550010000123451000123456" versao="4.00">
      <ide>
        <natOp>VENDA DE MERCADORIA</natOp>
        <mod>55</mod>
        <serie>1</serie>
        <nNF>12345</nNF>
        <dhEmi>2026-12-22T10:00:00-03:00</dhEmi>
      </ide>
      <emit>
        <CNPJ>12345678000199</CNPJ>
        <xNome>EMPRESA EMITENTE LTDA</xNome>
        <enderEmit>
          <xLgr>RUA A</xLgr>
          <nro>100</nro>
          <xBairro>CENTRO</xBairro>
          <xMun>ITAJAI</xMun>
          <UF>SC</UF>
          <CEP>88316001</CEP>
        </enderEmit>
        <IE>123456789</IE>
      </emit>
      <dest>
        <CPF>12345678900</CPF>
        <xNome>CLIENTE DESTINATARIO</xNome>
        <enderDest>
          <xLgr>RUA B</xLgr>
          <nro>200</nro>
          <xBairro>SE</xBairro>
          <xMun>SAO PAULO</xMun>
          <UF>SP</UF>
          <CEP>01001000</CEP>
        </enderDest>
      </dest>
      <det nItem="1">
        <prod>
          <cProd>SKU1</cProd>
          <xProd>PRODUTO TESTE</xProd>
          <NCM>12345678</NCM>
          <CFOP>5102</CFOP>
          <uCom>UN</uCom>
          <qCom>2.0000</qCom>
          <vUnCom>75.25</vUnCom>
          <vProd>150.50</vProd>
        </prod>
      </det>
      <total>
        <ICMSTot>
          <vProd>150.50</vProd>
          <vFrete>20.00</vFrete>
          <vDesc>0.00</vDesc>
          <vICMS>0.00</vICMS>
          <vNF>170.50</vNF>
        </ICMSTot>
      </total>
      <transp>
        <transporta>
          <CNPJ>99888777000166</CNPJ>
          <xNome>TRANSPORTADORA TESTE</xNome>
        </transporta>
        <vol>
          <qVol>1</qVol>
          <pesoB>0.500</pesoB>
        </vol>
      </transp>
      <infAdic>
        <infCpl>Informacao complementar de teste</infCpl>
      </infAdic>
    </infNFe>
  </NFe>
  <protNFe>
    <infProt>
      <nProt>135260000000001</nProt>
    </infProt>
  </protNFe>
</nfeProc>"#;

    #[test]
    fn parses_nfe_xml_fields() {
        let data = parse_nfe(SAMPLE).expect("parse");
        assert_eq!(data.numero, "12345");
        assert_eq!(data.serie, "1");
        assert_eq!(data.modelo, "55");
        assert_eq!(data.emit_nome, "EMPRESA EMITENTE LTDA");
        assert_eq!(data.emit_doc, "12345678000199");
        assert_eq!(data.dest_nome, "CLIENTE DESTINATARIO");
        assert_eq!(data.protocolo, "135260000000001");
        assert_eq!(data.total_nota, "170.50");
        assert_eq!(data.items.len(), 1);
        assert_eq!(data.items[0].descricao, "PRODUTO TESTE");
        assert!(data.chave.ends_with("1000123456"));
        assert_eq!(data.inf_cpl, "Informacao complementar de teste");
    }

    #[test]
    fn renders_valid_pdf_header_and_sections() {
        let pdf = render_danfe_pdf(SAMPLE).expect("pdf");
        assert!(pdf.starts_with(b"%PDF-1.4"));
        assert!(pdf.ends_with(b"%%EOF\n"));
        let text = String::from_utf8_lossy(&pdf);
        assert!(text.contains("DANFE"));
        assert!(text.contains("EMPRESA EMITENTE LTDA"));
        assert!(text.contains("CLIENTE DESTINATARIO"));
        assert!(text.contains("PRODUTO TESTE"));
        assert!(text.contains("xref"));
    }
}
