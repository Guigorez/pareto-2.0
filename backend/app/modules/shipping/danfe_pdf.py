"""Pure-Python DANFE (NF-e A4 PDF) renderer built with fpdf2 + defusedxml."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple
from xml.etree import ElementTree as ET

from fpdf import FPDF

# Standard ISO/IEC 15417 Code-128 bar/space widths (indices 0..106)
_CODE128_PATTERNS: Tuple[str, ...] = (
    "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
    "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
    "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
    "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
    "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
    "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
    "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
    "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
    "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
    "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
    "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
    "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
    "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412",
    "211214", "211232", "2331112",
)

_MOD_FRETE_LABELS: Dict[str, str] = {
    "0": "0 - Emitente (CIF)",
    "1": "1 - Destinatario (FOB)",
    "2": "2 - Terceiros",
    "3": "3 - Proprio Remetente",
    "4": "4 - Proprio Destinatario",
    "9": "9 - Sem Ocorrencia",
}


def encode_code128c_bars(digits: str) -> List[int]:
    """Return alternating bar/space widths for a 44-digit (even-length) Code 128C barcode."""
    clean = re.sub(r"\D", "", digits or "")
    if not clean or len(clean) % 2 != 0:
        return []
    values = [int(clean[i : i + 2]) for i in range(0, len(clean), 2)]
    checksum = (105 + sum((idx + 1) * val for idx, val in enumerate(values))) % 103
    codes = [105, *values, checksum, 106]
    widths: List[int] = []
    for code in codes:
        for ch in _CODE128_PATTERNS[code]:
            widths.append(int(ch))
    return widths


def _pdf_text(text: str) -> str:
    """Normalize text for Helvetica (Latin-1/WinAnsi) so special chars never fail."""
    if not text:
        return ""
    cleaned = (
        text.replace("\u2013", "-")
        .replace("\u2014", "-")
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("\u00a0", " ")
        .replace("\r\n", "\n")
        .replace("\r", "\n")
    )
    normalized = unicodedata.normalize("NFC", cleaned)
    return normalized.encode("latin-1", "replace").decode("latin-1")


def _localname(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1]
    return tag


def _find(node: Optional[ET.Element], *path: str) -> Optional[ET.Element]:
    cur = node
    for part in path:
        if cur is None:
            return None
        nxt = None
        for child in cur:
            if _localname(child.tag) == part:
                nxt = child
                break
        cur = nxt
    return cur


def _find_all(node: Optional[ET.Element], name: str) -> List[ET.Element]:
    if node is None:
        return []
    return [child for child in node if _localname(child.tag) == name]


def _text(node: Optional[ET.Element], *path: str, default: str = "") -> str:
    found = _find(node, *path) if path else node
    if found is None or found.text is None:
        return default
    return found.text.strip()


def _fmt_cnpj_cpf(doc: str) -> str:
    d = re.sub(r"\D", "", doc or "")
    if len(d) == 14:
        return f"{d[:2]}.{d[2:5]}.{d[5:8]}/{d[8:12]}-{d[12:]}"
    if len(d) == 11:
        return f"{d[:3]}.{d[3:6]}.{d[6:9]}-{d[9:]}"
    return doc or ""


def _fmt_cep(cep: str) -> str:
    d = re.sub(r"\D", "", cep or "")
    if len(d) == 8:
        return f"{d[:5]}-{d[5:]}"
    return cep or ""


def _fmt_phone(fone: str) -> str:
    d = re.sub(r"\D", "", fone or "")
    if len(d) == 11:
        return f"({d[:2]}) {d[2:7]}-{d[7:]}"
    if len(d) == 10:
        return f"({d[:2]}) {d[2:6]}-{d[6:]}"
    return fone or ""


def _fmt_chave(chave: str) -> str:
    d = re.sub(r"\D", "", chave or "")
    return " ".join(d[i : i + 4] for i in range(0, len(d), 4))


def _fmt_num(val: str, decimals: int = 2) -> str:
    if not val:
        return f"0,{ '0' * decimals }" if decimals > 0 else "0"
    try:
        num = float(str(val).replace(",", "."))
    except ValueError:
        return str(val)
    formatted = f"{num:,.{decimals}f}"
    return formatted.replace(",", "X").replace(".", ",").replace("X", ".")


def _fmt_date_time(iso_str: str) -> Tuple[str, str]:
    if not iso_str:
        return "", ""
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?", iso_str.strip())
    if m:
        return f"{m.group(3)}/{m.group(2)}/{m.group(1)}", m.group(4) or ""
    return iso_str[:10], ""


@dataclass
class DanfeItem:
    codigo: str = ""
    descricao: str = ""
    ncm: str = ""
    cst: str = ""
    cfop: str = ""
    un: str = ""
    qtd: str = ""
    v_unit: str = ""
    v_total: str = ""
    bc_icms: str = ""
    v_icms: str = ""
    v_ipi: str = ""
    aliq_icms: str = ""
    aliq_ipi: str = ""


@dataclass
class DanfeData:
    chave: str = ""
    numero: str = ""
    serie: str = ""
    tp_nf: str = "1"
    nat_op: str = ""
    dh_emi: str = ""
    dh_sai: str = ""
    protocolo: str = ""
    dh_prot: str = ""

    emit_nome: str = ""
    emit_fant: str = ""
    emit_cnpj: str = ""
    emit_ie: str = ""
    emit_iest: str = ""
    emit_ender: str = ""
    emit_bairro: str = ""
    emit_mun_uf: str = ""
    emit_cep: str = ""
    emit_fone: str = ""

    dest_nome: str = ""
    dest_doc: str = ""
    dest_ie: str = ""
    dest_ender: str = ""
    dest_bairro: str = ""
    dest_cep: str = ""
    dest_mun: str = ""
    dest_uf: str = ""
    dest_fone: str = ""

    tot_bc_icms: str = "0"
    tot_v_icms: str = "0"
    tot_bc_st: str = "0"
    tot_v_st: str = "0"
    tot_v_prod: str = "0"
    tot_v_frete: str = "0"
    tot_v_seg: str = "0"
    tot_v_desc: str = "0"
    tot_v_outro: str = "0"
    tot_v_ipi: str = "0"
    tot_v_nf: str = "0"

    mod_frete: str = "9"
    transp_nome: str = ""
    transp_doc: str = ""
    transp_ie: str = ""
    transp_ender: str = ""
    transp_mun: str = ""
    transp_uf: str = ""
    placa: str = ""
    placa_uf: str = ""
    rntc: str = ""
    vol_qtd: str = ""
    vol_esp: str = ""
    vol_marca: str = ""
    vol_nvol: str = ""
    vol_peso_b: str = ""
    vol_peso_l: str = ""

    faturas: str = ""
    inf_cpl: str = ""
    items: List[DanfeItem] = field(default_factory=list)


def parse_nfe_xml(xml_text: str) -> DanfeData:
    """Parse an NF-e (<nfeProc> or <NFe>) XML string into structured DANFE fields."""
    if not xml_text or not xml_text.strip():
        raise ValueError("XML da NF-e vazio.")
    raw = xml_text.strip()
    lowered = raw[:512].lower()
    if "<!doctype" in lowered or "<!entity" in lowered:
        raise ValueError("XML da NF-e inválido (DTD/Entity não permitido).")
    root = ET.fromstring(raw.encode("utf-8"))
    if _localname(root.tag) == "nfeProc":
        nfe = _find(root, "NFe")
        prot = _find(root, "protNFe", "infProt")
    elif _localname(root.tag) == "NFe":
        nfe = root
        prot = None
    else:
        nfe = _find(root, "NFe") or root
        prot = _find(root, "protNFe", "infProt")

    inf = _find(nfe, "infNFe")
    if inf is None:
        raise ValueError("Tag <infNFe> não encontrada no XML.")

    ide = _find(inf, "ide")
    emit = _find(inf, "emit")
    dest = _find(inf, "dest")
    icms_tot = _find(inf, "total", "ICMSTot")
    transp = _find(inf, "transp")
    inf_adic = _find(inf, "infAdic")

    chave = _text(prot, "chNFe") or re.sub(r"\D", "", inf.attrib.get("Id", ""))
    emit_end = _find(emit, "enderEmit")
    dest_end = _find(dest, "enderDest")

    e_lgr = _text(emit_end, "xLgr")
    e_nro = _text(emit_end, "nro")
    e_cpl = _text(emit_end, "xCpl")
    emit_ender = ", ".join(p for p in [e_lgr, e_nro, e_cpl] if p)

    d_lgr = _text(dest_end, "xLgr")
    d_nro = _text(dest_end, "nro")
    d_cpl = _text(dest_end, "xCpl")
    dest_ender = ", ".join(p for p in [d_lgr, d_nro, d_cpl] if p)

    items: List[DanfeItem] = []
    for det in _find_all(inf, "det"):
        prod = _find(det, "prod")
        imp = _find(det, "imposto")
        icms_el = _find(imp, "ICMS")
        icms_inner = list(icms_el)[0] if icms_el is not None and len(icms_el) > 0 else None
        ipi_el = _find(imp, "IPI")
        ipi_trib = _find(ipi_el, "IPITrib")
        orig = _text(icms_inner, "orig")
        cst = _text(icms_inner, "CST") or _text(icms_inner, "CSOSN")
        items.append(
            DanfeItem(
                codigo=_text(prod, "cProd"),
                descricao=_text(prod, "xProd"),
                ncm=_text(prod, "NCM"),
                cst=f"{orig}{cst}" if (orig or cst) else "",
                cfop=_text(prod, "CFOP"),
                un=_text(prod, "uCom"),
                qtd=_text(prod, "qCom"),
                v_unit=_text(prod, "vUnCom"),
                v_total=_text(prod, "vProd"),
                bc_icms=_text(icms_inner, "vBC", default="0"),
                v_icms=_text(icms_inner, "vICMS", default="0"),
                v_ipi=_text(ipi_trib, "vIPI", default="0"),
                aliq_icms=_text(icms_inner, "pICMS", default="0"),
                aliq_ipi=_text(ipi_trib, "pIPI", default="0"),
            )
        )

    transporta = _find(transp, "transporta")
    veic = _find(transp, "veicTransp")
    vol = _find(transp, "vol")

    dups = []
    for dup in _find_all(_find(inf, "cobr"), "dup"):
        n_dup = _text(dup, "nDup")
        d_venc, _ = _fmt_date_time(_text(dup, "dVenc"))
        v_dup = _fmt_num(_text(dup, "vDup"))
        dups.append(f"{n_dup} ({d_venc}) R$ {v_dup}".strip())

    return DanfeData(
        chave=chave,
        numero=_text(ide, "nNF"),
        serie=_text(ide, "serie"),
        tp_nf=_text(ide, "tpNF", default="1"),
        nat_op=_text(ide, "natOp"),
        dh_emi=_text(ide, "dhEmi") or _text(ide, "dEmi"),
        dh_sai=_text(ide, "dhSaiEnt") or _text(ide, "dSaiEnt"),
        protocolo=_text(prot, "nProt"),
        dh_prot=_text(prot, "dhRecbto"),
        emit_nome=_text(emit, "xNome"),
        emit_fant=_text(emit, "xFant"),
        emit_cnpj=_fmt_cnpj_cpf(_text(emit, "CNPJ") or _text(emit, "CPF")),
        emit_ie=_text(emit, "IE"),
        emit_iest=_text(emit, "IEST"),
        emit_ender=emit_ender,
        emit_bairro=_text(emit_end, "xBairro"),
        emit_mun_uf=f"{_text(emit_end, 'xMun')}/{_text(emit_end, 'UF')}".strip("/"),
        emit_cep=_fmt_cep(_text(emit_end, "CEP")),
        emit_fone=_fmt_phone(_text(emit_end, "fone")),
        dest_nome=_text(dest, "xNome"),
        dest_doc=_fmt_cnpj_cpf(_text(dest, "CNPJ") or _text(dest, "CPF") or _text(dest, "idEstrangeiro")),
        dest_ie=_text(dest, "IE") or ("ISENTO" if _text(dest, "indIEDest") == "2" else ""),
        dest_ender=dest_ender,
        dest_bairro=_text(dest_end, "xBairro"),
        dest_cep=_fmt_cep(_text(dest_end, "CEP")),
        dest_mun=_text(dest_end, "xMun"),
        dest_uf=_text(dest_end, "UF"),
        dest_fone=_fmt_phone(_text(dest_end, "fone")),
        tot_bc_icms=_text(icms_tot, "vBC", default="0"),
        tot_v_icms=_text(icms_tot, "vICMS", default="0"),
        tot_bc_st=_text(icms_tot, "vBCST", default="0"),
        tot_v_st=_text(icms_tot, "vST", default="0"),
        tot_v_prod=_text(icms_tot, "vProd", default="0"),
        tot_v_frete=_text(icms_tot, "vFrete", default="0"),
        tot_v_seg=_text(icms_tot, "vSeg", default="0"),
        tot_v_desc=_text(icms_tot, "vDesc", default="0"),
        tot_v_outro=_text(icms_tot, "vOutro", default="0"),
        tot_v_ipi=_text(icms_tot, "vIPI", default="0"),
        tot_v_nf=_text(icms_tot, "vNF", default="0"),
        mod_frete=_text(transp, "modFrete", default="9"),
        transp_nome=_text(transporta, "xNome"),
        transp_doc=_fmt_cnpj_cpf(_text(transporta, "CNPJ") or _text(transporta, "CPF")),
        transp_ie=_text(transporta, "IE"),
        transp_ender=_text(transporta, "xEnder"),
        transp_mun=_text(transporta, "xMun"),
        transp_uf=_text(transporta, "UF"),
        placa=_text(veic, "placa"),
        placa_uf=_text(veic, "UF"),
        rntc=_text(veic, "RNTC"),
        vol_qtd=_text(vol, "qVol"),
        vol_esp=_text(vol, "esp"),
        vol_marca=_text(vol, "marca"),
        vol_nvol=_text(vol, "nVol"),
        vol_peso_b=_text(vol, "pesoB"),
        vol_peso_l=_text(vol, "pesoL"),
        faturas="  |  ".join(dups),
        inf_cpl=_text(inf_adic, "infCpl"),
        items=items,
    )


class _DanfeCanvas(FPDF):
    def __init__(self, data: DanfeData):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.danfe = data
        self.margin_x = 6.0
        self.usable_w = 198.0
        self.set_margins(self.margin_x, 6.0, self.margin_x)
        self.set_auto_page_break(auto=True, margin=8.0)
        self.alias_nb_pages()

    def _box(self, x: float, y: float, w: float, h: float, label: str = "", value: str = "", *, align: str = "L", bold_val: bool = False, val_size: float = 7.5):
        self.rect(x, y, w, h)
        if label:
            self.set_font("Helvetica", "B", 5.2)
            self.set_xy(x + 1.0, y + 0.6)
            self.cell(w - 2.0, 2.4, _pdf_text(label.upper()), align="L")
        if value:
            self.set_font("Helvetica", "B" if bold_val else "", val_size)
            self.set_xy(x + 1.0, y + (3.2 if label else 1.2))
            self.cell(w - 2.0, max(3.5, h - 3.6), _pdf_text(value), align=align)

    def _section_title(self, y: float, title: str) -> float:
        self.set_font("Helvetica", "B", 6.5)
        self.set_xy(self.margin_x, y)
        self.cell(self.usable_w, 3.6, _pdf_text(title.upper()), align="L")
        return y + 3.6

    def _draw_barcode(self, x: float, y: float, w: float, h: float, chave: str) -> None:
        widths = encode_code128c_bars(chave)
        if not widths:
            return
        total_modules = sum(widths)
        unit_w = w / total_modules
        cur_x = x
        self.set_fill_color(0, 0, 0)
        for idx, mod in enumerate(widths):
            bar_w = mod * unit_w
            if idx % 2 == 0:
                self.rect(cur_x, y, bar_w, h, style="F")
            cur_x += bar_w

    def draw_header_block(self, include_canhoto: bool) -> float:
        d = self.danfe
        x0 = self.margin_x
        y = 6.0

        if include_canhoto:
            can_w = 160.0
            nfe_w = self.usable_w - can_w
            self.rect(x0, y, can_w, 7.0)
            self.set_font("Helvetica", "", 5.5)
            self.set_xy(x0 + 1.0, y + 0.8)
            self.multi_cell(
                can_w - 2.0,
                2.6,
                _pdf_text(
                    f"RECEBEMOS DE {d.emit_nome} OS PRODUTOS CONSTANTES DA NOTA FISCAL INDICADA AO LADO"
                ),
            )
            self._box(x0, y + 7.0, 40.0, 7.0, "DATA DE RECEBIMENTO")
            self._box(x0 + 40.0, y + 7.0, can_w - 40.0, 7.0, "IDENTIFICACAO E ASSINATURA DO RECEBEDOR")

            self.rect(x0 + can_w, y, nfe_w, 14.0)
            self.set_font("Helvetica", "B", 8.0)
            self.set_xy(x0 + can_w, y + 1.2)
            self.cell(nfe_w, 3.5, "NF-e", align="C")
            self.set_font("Helvetica", "B", 7.5)
            self.set_xy(x0 + can_w, y + 5.2)
            self.cell(nfe_w, 3.5, _pdf_text(f"N. {d.numero.zfill(9) if d.numero else ''}"), align="C")
            self.set_xy(x0 + can_w, y + 9.0)
            self.cell(nfe_w, 3.5, _pdf_text(f"SERIE: {d.serie}"), align="C")

            y += 15.5
            self.set_line_width(0.2)
            for dx in range(0, int(self.usable_w), 3):
                self.line(x0 + dx, y, x0 + min(self.usable_w, dx + 1.5), y)
            y += 2.0

        # Main 3-column DANFE header
        h_main = 32.0
        w_emit = 82.0
        w_mid = 34.0
        w_bar = self.usable_w - w_emit - w_mid

        self.rect(x0, y, w_emit, h_main)
        self.set_font("Helvetica", "B", 6.0)
        self.set_xy(x0 + 1.5, y + 1.2)
        self.cell(w_emit - 3.0, 3.0, "IDENTIFICACAO DO EMITENTE", align="L")
        self.set_font("Helvetica", "B", 8.5)
        self.set_xy(x0 + 2.0, y + 5.0)
        self.multi_cell(w_emit - 4.0, 3.8, _pdf_text(d.emit_nome), align="C")
        self.set_font("Helvetica", "", 6.8)
        emit_lines = [
            d.emit_ender,
            f"{d.emit_bairro} - {d.emit_mun_uf}".strip(" -"),
            f"CEP: {d.emit_cep}" + (f"  Fone: {d.emit_fone}" if d.emit_fone else ""),
        ]
        self.set_xy(x0 + 2.0, y + 15.0)
        self.multi_cell(w_emit - 4.0, 3.3, _pdf_text("\n".join(line for line in emit_lines if line)), align="C")

        # Middle DANFE block
        xm = x0 + w_emit
        self.rect(xm, y, w_mid, h_main)
        self.set_font("Helvetica", "B", 11.0)
        self.set_xy(xm, y + 1.5)
        self.cell(w_mid, 4.5, "DANFE", align="C")
        self.set_font("Helvetica", "", 5.6)
        self.set_xy(xm + 1.0, y + 6.2)
        self.multi_cell(w_mid - 2.0, 2.5, "Documento Auxiliar da Nota Fiscal Eletronica", align="C")
        self.set_font("Helvetica", "", 6.0)
        self.set_xy(xm + 2.0, y + 12.2)
        self.cell(20.0, 2.8, "0 - ENTRADA")
        self.set_xy(xm + 2.0, y + 15.2)
        self.cell(20.0, 2.8, "1 - SAIDA")
        self.rect(xm + 23.0, y + 12.6, 7.0, 5.2)
        self.set_font("Helvetica", "B", 9.0)
        self.set_xy(xm + 23.0, y + 12.8)
        self.cell(7.0, 4.8, _pdf_text(d.tp_nf or "1"), align="C")

        self.set_font("Helvetica", "B", 7.5)
        self.set_xy(xm + 1.0, y + 19.8)
        self.cell(w_mid - 2.0, 3.5, _pdf_text(f"N. {d.numero.zfill(9) if d.numero else ''}"), align="C")
        self.set_xy(xm + 1.0, y + 23.4)
        self.cell(w_mid - 2.0, 3.2, _pdf_text(f"SERIE: {d.serie}"), align="C")
        self.set_font("Helvetica", "", 6.8)
        self.set_xy(xm + 1.0, y + 27.0)
        self.cell(w_mid - 2.0, 3.2, _pdf_text(f"FOLHA {self.page_no()}/{{nb}}"), align="C")

        # Right barcode + Chave de Acesso
        xb = xm + w_mid
        self.rect(xb, y, w_bar, h_main)
        self._draw_barcode(xb + 3.0, y + 2.0, w_bar - 6.0, 11.5, d.chave)
        self.line(xb, y + 15.0, xb + w_bar, y + 15.0)
        self.set_font("Helvetica", "B", 5.2)
        self.set_xy(xb + 1.0, y + 15.4)
        self.cell(w_bar - 2.0, 2.4, "CHAVE DE ACESSO")
        self.set_font("Helvetica", "B", 6.7)
        self.set_xy(xb + 1.0, y + 17.8)
        self.cell(w_bar - 2.0, 3.4, _pdf_text(_fmt_chave(d.chave)), align="C")
        self.line(xb, y + 22.0, xb + w_bar, y + 22.0)
        self.set_font("Helvetica", "", 5.6)
        self.set_xy(xb + 1.5, y + 22.8)
        self.multi_cell(
            w_bar - 3.0,
            2.6,
            "Consulta de autenticidade no portal nacional da NF-e\nwww.nfe.fazenda.gov.br/portal ou no site da Sefaz Autorizadora",
            align="C",
        )

        y += h_main

        # Natureza da Operacao + Protocolo
        w_nat = w_emit + w_mid
        self._box(x0, y, w_nat, 7.0, "NATUREZA DA OPERACAO", d.nat_op)
        _, dh_prot_t = _fmt_date_time(d.dh_prot)
        dh_prot_d, _ = _fmt_date_time(d.dh_prot)
        prot_txt = f"{d.protocolo} - {dh_prot_d} {dh_prot_t}".strip(" -") if d.protocolo else ""
        self._box(x0 + w_nat, y, w_bar, 7.0, "PROTOCOLO DE AUTORIZACAO DE USO", prot_txt, align="C")
        y += 7.0

        # IE / IE ST / CNPJ
        w_ie = 66.0
        self._box(x0, y, w_ie, 7.0, "INSCRICAO ESTADUAL", d.emit_ie)
        self._box(x0 + w_ie, y, w_ie, 7.0, "INSCRICAO ESTADUAL DO SUBST. TRIBUTARIO", d.emit_iest)
        self._box(x0 + 2 * w_ie, y, self.usable_w - 2 * w_ie, 7.0, "CNPJ", d.emit_cnpj)
        y += 8.0
        return y

    def draw_body_summary_blocks(self, y: float) -> float:
        d = self.danfe
        x0 = self.margin_x
        dt_emi, _ = _fmt_date_time(d.dh_emi)
        dt_sai, hr_sai = _fmt_date_time(d.dh_sai or d.dh_emi)

        # DESTINATARIO / REMETENTE
        y = self._section_title(y, "Destinatario / Remetente")
        self._box(x0, y, 114.0, 7.0, "NOME / RAZAO SOCIAL", d.dest_nome)
        self._box(x0 + 114.0, y, 52.0, 7.0, "CNPJ / CPF", d.dest_doc)
        self._box(x0 + 166.0, y, self.usable_w - 166.0, 7.0, "DATA DA EMISSAO", dt_emi, align="C")
        y += 7.0

        self._box(x0, y, 94.0, 7.0, "ENDERECO", d.dest_ender)
        self._box(x0 + 94.0, y, 42.0, 7.0, "BAIRRO / DISTRITO", d.dest_bairro)
        self._box(x0 + 136.0, y, 30.0, 7.0, "CEP", d.dest_cep, align="C")
        self._box(x0 + 166.0, y, self.usable_w - 166.0, 7.0, "DATA DA SAIDA/ENTRADA", dt_sai, align="C")
        y += 7.0

        self._box(x0, y, 66.0, 7.0, "MUNICIPIO", d.dest_mun)
        self._box(x0 + 66.0, y, 36.0, 7.0, "FONE / FAX", d.dest_fone)
        self._box(x0 + 102.0, y, 14.0, 7.0, "UF", d.dest_uf, align="C")
        self._box(x0 + 116.0, y, 50.0, 7.0, "INSCRICAO ESTADUAL", d.dest_ie)
        self._box(x0 + 166.0, y, self.usable_w - 166.0, 7.0, "HORA DA SAIDA", hr_sai, align="C")
        y += 8.0

        if d.faturas:
            y = self._section_title(y, "Fatura / Duplicata")
            self._box(x0, y, self.usable_w, 7.0, "DUPLICATAS", d.faturas)
            y += 8.0

        # CALCULO DO IMPOSTO
        y = self._section_title(y, "Calculo do Imposto")
        w5 = self.usable_w / 5.0
        self._box(x0, y, w5, 7.0, "BASE DE CALCULO DO ICMS", _fmt_num(d.tot_bc_icms), align="R")
        self._box(x0 + w5, y, w5, 7.0, "VALOR DO ICMS", _fmt_num(d.tot_v_icms), align="R")
        self._box(x0 + 2 * w5, y, w5, 7.0, "BASE DE CALC. ICMS ST", _fmt_num(d.tot_bc_st), align="R")
        self._box(x0 + 3 * w5, y, w5, 7.0, "VALOR DO ICMS ST", _fmt_num(d.tot_v_st), align="R")
        self._box(x0 + 4 * w5, y, w5, 7.0, "VALOR TOTAL DOS PRODUTOS", _fmt_num(d.tot_v_prod), align="R", bold_val=True)
        y += 7.0

        w6 = self.usable_w / 6.0
        self._box(x0, y, w6, 7.0, "VALOR DO FRETE", _fmt_num(d.tot_v_frete), align="R")
        self._box(x0 + w6, y, w6, 7.0, "VALOR DO SEGURO", _fmt_num(d.tot_v_seg), align="R")
        self._box(x0 + 2 * w6, y, w6, 7.0, "DESCONTO", _fmt_num(d.tot_v_desc), align="R")
        self._box(x0 + 3 * w6, y, w6, 7.0, "OUTRAS DESPESAS", _fmt_num(d.tot_v_outro), align="R")
        self._box(x0 + 4 * w6, y, w6, 7.0, "VALOR TOTAL DO IPI", _fmt_num(d.tot_v_ipi), align="R")
        self._box(x0 + 5 * w6, y, w6, 7.0, "VALOR TOTAL DA NOTA", _fmt_num(d.tot_v_nf), align="R", bold_val=True)
        y += 8.0

        # TRANSPORTADOR / VOLUMES TRANSPORTADOS
        y = self._section_title(y, "Transportador / Volumes Transportados")
        self._box(x0, y, 76.0, 7.0, "RAZAO SOCIAL", d.transp_nome)
        self._box(x0 + 76.0, y, 36.0, 7.0, "FRETE POR CONTA", _MOD_FRETE_LABELS.get(d.mod_frete, d.mod_frete), val_size=6.5)
        self._box(x0 + 112.0, y, 22.0, 7.0, "CODIGO ANTT", d.rntc)
        self._box(x0 + 134.0, y, 20.0, 7.0, "PLACA DO VEICULO", d.placa, align="C")
        self._box(x0 + 154.0, y, 10.0, 7.0, "UF", d.placa_uf, align="C")
        self._box(x0 + 164.0, y, self.usable_w - 164.0, 7.0, "CNPJ / CPF", d.transp_doc)
        y += 7.0

        self._box(x0, y, 92.0, 7.0, "ENDERECO", d.transp_ender)
        self._box(x0 + 92.0, y, 52.0, 7.0, "MUNICIPIO", d.transp_mun)
        self._box(x0 + 144.0, y, 12.0, 7.0, "UF", d.transp_uf, align="C")
        self._box(x0 + 156.0, y, self.usable_w - 156.0, 7.0, "INSCRICAO ESTADUAL", d.transp_ie)
        y += 7.0

        self._box(x0, y, 24.0, 7.0, "QUANTIDADE", d.vol_qtd, align="R")
        self._box(x0 + 24.0, y, 38.0, 7.0, "ESPECIE", d.vol_esp)
        self._box(x0 + 62.0, y, 38.0, 7.0, "MARCA", d.vol_marca)
        self._box(x0 + 100.0, y, 36.0, 7.0, "NUMERACAO", d.vol_nvol)
        self._box(x0 + 136.0, y, 31.0, 7.0, "PESO BRUTO", _fmt_num(d.vol_peso_b, 3) if d.vol_peso_b else "", align="R")
        self._box(x0 + 167.0, y, self.usable_w - 167.0, 7.0, "PESO LIQUIDO", _fmt_num(d.vol_peso_l, 3) if d.vol_peso_l else "", align="R")
        y += 8.0
        return y

    def _draw_items_table_header(self, y: float) -> Tuple[float, List[Tuple[str, float, str]]]:
        y = self._section_title(y, "Dados dos Produtos / Servicos")
        cols: List[Tuple[str, float, str]] = [
            ("CODIGO", 16.0, "L"),
            ("DESCRICAO DO PRODUTO / SERVICO", 62.0, "L"),
            ("NCM/SH", 15.0, "C"),
            ("CST", 9.0, "C"),
            ("CFOP", 10.0, "C"),
            ("UN", 8.0, "C"),
            ("QUANT.", 13.0, "R"),
            ("V. UNIT", 16.0, "R"),
            ("V. TOTAL", 16.0, "R"),
            ("BC ICMS", 14.0, "R"),
            ("V. ICMS", 11.0, "R"),
            ("ALIQ%", 8.0, "R"),
        ]
        x = self.margin_x
        self.set_font("Helvetica", "B", 5.2)
        for title, w, align in cols:
            self.rect(x, y, w, 5.0)
            self.set_xy(x + 0.5, y + 0.8)
            self.cell(w - 1.0, 3.4, title, align=align)
            x += w
        return y + 5.0, cols

    def draw_items_and_footer(self, y: float) -> None:
        x0 = self.margin_x
        y, cols = self._draw_items_table_header(y)

        for item in self.danfe.items:
            desc = _pdf_text(item.descricao)
            self.set_font("Helvetica", "", 6.2)
            # Estimate wrapped lines in 62mm column (approx 59mm usable)
            lines = self.multi_cell(60.0, 3.0, desc, dry_run=True, output="LINES") or [""]
            row_h = max(5.0, len(lines) * 3.0 + 1.6)

            if y + row_h > 282.0:
                self.add_page()
                y = self.draw_header_block(include_canhoto=False)
                y, cols = self._draw_items_table_header(y)

            vals = [
                (_pdf_text(item.codigo), "L"),
                (desc, "L"),
                (_pdf_text(item.ncm), "C"),
                (_pdf_text(item.cst), "C"),
                (_pdf_text(item.cfop), "C"),
                (_pdf_text(item.un), "C"),
                (_fmt_num(item.qtd, 2), "R"),
                (_fmt_num(item.v_unit, 2), "R"),
                (_fmt_num(item.v_total, 2), "R"),
                (_fmt_num(item.bc_icms, 2), "R"),
                (_fmt_num(item.v_icms, 2), "R"),
                (_fmt_num(item.aliq_icms, 1), "R"),
            ]
            x = x0
            self.set_font("Helvetica", "", 6.2)
            for idx, (_, w, _) in enumerate(cols):
                txt, align = vals[idx]
                self.rect(x, y, w, row_h)
                self.set_xy(x + 0.7, y + 0.8)
                if idx == 1:
                    self.multi_cell(w - 1.4, 3.0, txt, align="L")
                else:
                    self.cell(w - 1.4, 3.2, txt, align=align)
                x += w
            y += row_h

        # Dados Adicionais block
        self.set_font("Helvetica", "", 6.0)
        inf_text = _pdf_text(self.danfe.inf_cpl)
        inf_lines = self.multi_cell(128.0, 3.0, inf_text, dry_run=True, output="LINES") if inf_text else []
        inf_h = max(24.0, len(inf_lines) * 3.0 + 6.0)
        if y + inf_h + 6.0 > 288.0:
            self.add_page()
            y = self.draw_header_block(include_canhoto=False)

        y += 2.0
        y = self._section_title(y, "Dados Adicionais")
        w_inf = 132.0
        w_fisco = self.usable_w - w_inf
        self.rect(x0, y, w_inf, inf_h)
        self.set_font("Helvetica", "B", 5.2)
        self.set_xy(x0 + 1.0, y + 0.6)
        self.cell(w_inf - 2.0, 2.4, "INFORMACOES COMPLEMENTARES")
        if inf_text:
            self.set_font("Helvetica", "", 6.0)
            self.set_xy(x0 + 1.0, y + 3.4)
            self.multi_cell(w_inf - 2.0, 3.0, inf_text, align="L")

        self._box(x0 + w_inf, y, w_fisco, inf_h, "RESERVADO AO FISCO")


def render_danfe_pdf(xml_text: str) -> bytes:
    """Render an NF-e XML string into an A4 DANFE PDF byte payload."""
    data = parse_nfe_xml(xml_text)
    pdf = _DanfeCanvas(data)
    pdf.add_page()
    y = pdf.draw_header_block(include_canhoto=True)
    y = pdf.draw_body_summary_blocks(y)
    pdf.draw_items_and_footer(y)
    return bytes(pdf.output())
