import base64
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.modules.shipping.correios_schemas import (
    CorreiosAddressSchema,
    CorreiosContentItemSchema,
    CorreiosEmbalagemPresetCreate,
    CorreiosPartySchema,
    CorreiosPrepostagemCreateRequest,
)
from app.modules.shipping.correios_service import CorreiosCwsService, CorreiosError


def _make_party(name: str = "Maria Silva", email: str = "maria@example.com") -> CorreiosPartySchema:
    return CorreiosPartySchema(
        nome=name,
        cpf_cnpj="123.456.789-09",
        email=email,
        ddd_celular="47",
        celular="99999-8888",
        endereco=CorreiosAddressSchema(
            cep="88316-001",
            logradouro="Rodovia Antonio Heil",
            numero="1001",
            complemento="Sala 75",
            bairro="Itaipava",
            cidade="Itajai",
            uf="sc",
        ),
    )


def test_build_create_payload_forward_pac():
    req = CorreiosPrepostagemCreateRequest(
        logistica_reversa=False,
        codigo_servico="03298",
        remetente=_make_party("Omnii Fast", "sac@animoshop.com.br"),
        destinatario=_make_party("Joao Souza", "joao@example.com"),
        formato_objeto="2",
        peso_gramas=1500,
        altura_cm=15,
        largura_cm=20,
        comprimento_cm=30,
        solicitar_coleta=False,
        chave_nfe="42261134028316000103990010795125891406128844",
        numero_nota_fiscal="000123",
        valor_declarado=150.0,
        itens_declaracao_conteudo=[
            CorreiosContentItemSchema(conteudo="Air Fryer", quantidade="1", valor="150.00")
        ],
    )

    payload = CorreiosCwsService.build_create_payload(req)
    assert payload["codigoServico"] == "03298"
    assert payload["modalidadePagamento"] == "2"
    assert payload["logisticaReversa"] == "N"
    assert payload["cienteObjetoNaoProibido"] == "1"
    assert payload["pesoInformado"] == "1500"
    assert payload["remetente"]["cpfCnpj"] == "12345678909"
    assert payload["remetente"]["endereco"]["cep"] == "88316001"
    assert payload["remetente"]["endereco"]["uf"] == "SC"
    assert "pais" not in payload["remetente"]["endereco"]
    assert "pais" not in payload["destinatario"]["endereco"]
    assert payload["destinatario"]["dddCelular"] == "47"
    assert payload["destinatario"]["celular"] == "999998888"
    assert payload["chaveNFe"] == "42261134028316000103990010795125891406128844"
    assert payload["listaServicoAdicional"] == [
        {"codigoServicoAdicional": "064", "valorDeclarado": "150.00"}
    ]

    # SEDEX uses 019 and Mini Envios uses 065
    req.codigo_servico = "03220"
    assert CorreiosCwsService.build_create_payload(req)["listaServicoAdicional"][0]["codigoServicoAdicional"] == "019"
    req.codigo_servico = "04227"
    assert CorreiosCwsService.build_create_payload(req)["listaServicoAdicional"][0]["codigoServicoAdicional"] == "065"


def test_build_create_payload_reversa_requires_sender_email_and_formats_dates():
    req = CorreiosPrepostagemCreateRequest(
        logistica_reversa=True,
        codigo_servico="03301",
        remetente=_make_party("Cliente Teste", ""),
        destinatario=_make_party("Omnii Fast", "sac@animoshop.com.br"),
        formato_objeto="2",
        peso_gramas=800,
        altura_cm=10,
        largura_cm=15,
        comprimento_cm=20,
        itens_declaracao_conteudo=[
            CorreiosContentItemSchema(conteudo="Mixer", quantidade="1", valor="89.90")
        ],
        data_validade_log_reversa="2026-12-30",
    )

    with pytest.raises(CorreiosError, match="e-mail do remetente"):
        CorreiosCwsService.build_create_payload(req)

    req.remetente.email = "cliente@example.com"
    payload = CorreiosCwsService.build_create_payload(req)
    assert payload["logisticaReversa"] == "S"
    assert payload["dataValidadeLogReversa"] == "30/12/2026"


def test_build_create_payload_validation_errors():
    req = CorreiosPrepostagemCreateRequest(
        logistica_reversa=False,
        codigo_servico="03298",
        remetente=_make_party(),
        destinatario=_make_party(),
        formato_objeto="2",
        peso_gramas=500,
        itens_declaracao_conteudo=[
            CorreiosContentItemSchema(conteudo="Produto", quantidade="1", valor="50")
        ],
    )
    with pytest.raises(CorreiosError, match="Altura, largura e comprimento"):
        CorreiosCwsService.build_create_payload(req)

    req.altura_cm = 10
    req.largura_cm = 15
    req.comprimento_cm = 20
    req.chave_nfe = "12345"
    with pytest.raises(CorreiosError, match="44 dígitos"):
        CorreiosCwsService.build_create_payload(req)


@pytest.mark.asyncio
async def test_download_label_pdf_decodes_base64():
    fake_setup = {
        "USUARIO_API": "omniifast",
        "TOKEN_API": "secret",
        "CARTAO_POSTAGEM": "0074736892",
    }
    fake_pdf = b"%PDF-1.4 fake label content"
    b64_pdf = base64.b64encode(fake_pdf).decode("ascii")

    post_resp = MagicMock(status_code=200)
    post_resp.json.return_value = {"idRecibo": "recibo-123"}

    dl_resp = MagicMock(status_code=200, headers={"content-type": "application/json"}, content=b"{}")
    dl_resp.json.return_value = {"nome": "etiqueta_teste.pdf", "dados": b64_pdf}

    with (
        patch.object(CorreiosCwsService, "get_setup_row", new=AsyncMock(return_value=fake_setup)),
        patch.object(
            CorreiosCwsService,
            "_cws_request",
            new=AsyncMock(side_effect=[post_resp, dl_resp]),
        ),
        patch("app.modules.shipping.correios_service.asyncio.sleep", new=AsyncMock()),
    ):
        pdf_bytes, filename = await CorreiosCwsService.download_label_pdf(
            {"server": "x"}, codigo_objeto="AP123456789BR"
        )

    assert pdf_bytes == fake_pdf
    assert filename == "etiqueta_teste.pdf"


@pytest.mark.asyncio
async def test_lookup_erp_order_maps_fields():
    order_row = {
        "PEDIDO": 49425,
        "SEUPEDIDO": "ML-9988",
        "COD_RASTREAMENTO": "AP727538336BR",
        "PESO": 2.5,
        "TOTAL_PEDIDO": 199.90,
        "CLI_NOME": "CARLOS MACHADO",
        "CLI_CPFCNPJ": "044.603.589-05",
        "CLI_EMAIL": "carlos@example.com",
        "CLI_DDD1": "45",
        "CLI_TEL1": "999887766",
        "CLI_DDD2": "",
        "CLI_TEL2": "",
        "CLI_ENDERECO": "RUA LAGEADO",
        "CLI_NUMERO": "100",
        "CLI_COMPL": "CASA",
        "CLI_BAIRRO": "CANADA",
        "CLI_CIDADE": "CASCAVEL",
        "CLI_UF": "PR",
        "CLI_CEP": "85813-590",
        "NF_NUMERO": "79512",
        "CHAVE_NFE": "42261134028316000103990010795125891406128844",
    }
    item_rows = [
        {
            "SKU": "5012",
            "DESCRICAO": "Air Fryer 2.5L",
            "QUANT": 1,
            "VLR_UNIT": 199.90,
            "MAT_PESO": 2.95,
            "MAT_ALTURA": 28.3,
            "MAT_LARGURA": 24.0,
            "MAT_COMPRIMENTO": 31.4,
        }
    ]

    with patch(
        "app.modules.shipping.correios_service.erp_gateway.query_rows",
        side_effect=[[order_row], item_rows],
    ):
        res = await CorreiosCwsService.lookup_erp_order({"server": "x"}, "49425")

    assert res.pedido == "49425"
    assert res.seupedido == "ML-9988"
    assert res.peso_gramas == 2950
    assert res.altura_cm == 29
    assert res.largura_cm == 24
    assert res.comprimento_cm == 32
    assert res.numero_nota_fiscal == "79512"
    assert res.chave_nfe == "42261134028316000103990010795125891406128844"
    assert res.destinatario.nome == "CARLOS MACHADO"
    assert res.destinatario.endereco.cep == "85813590"
    assert len(res.itens_declaracao_conteudo) == 1

    # Missing product dimensions/weight must stay None (left blank in UI)
    order_no_weight = {**order_row, "PESO": 0}
    item_no_dims = [
        {
            "SKU": "9999",
            "DESCRICAO": "Produto Sem Medidas",
            "QUANT": 1,
            "VLR_UNIT": 50.0,
            "MAT_PESO": 0,
            "MAT_ALTURA": 0,
            "MAT_LARGURA": 0,
            "MAT_COMPRIMENTO": 0,
        }
    ]
    with patch(
        "app.modules.shipping.correios_service.erp_gateway.query_rows",
        side_effect=[[order_no_weight], item_no_dims],
    ):
        res_blank = await CorreiosCwsService.lookup_erp_order({"server": "x"}, "49425")

    assert res_blank.peso_gramas is None
    assert res_blank.altura_cm is None
    assert res_blank.largura_cm is None
    assert res_blank.comprimento_cm is None


@pytest.mark.asyncio
async def test_embalagens_presets_seed_create_and_delete():
    stored = {}

    class _FakeScalarResult:
        def __init__(self, item):
            self._item = item

        def first(self):
            return self._item

    class _FakeExecResult:
        def __init__(self, item):
            self._item = item

        def scalars(self):
            return _FakeScalarResult(self._item)

    class _FakeSession:
        def add(self, obj):
            stored["cfg"] = obj

        async def execute(self, stmt):
            return _FakeExecResult(stored.get("cfg"))

        async def commit(self):
            return None

    session = _FakeSession()
    presets = await CorreiosCwsService.list_embalagens(session, company_id=1)
    assert [p.nome for p in presets] == ["12L", "2L", "2,5L", "4,5L", "8L"]
    assert presets[0].altura_cm == 45 and presets[0].peso_gramas == 8000
    assert [p.valor_padrao for p in presets] == [449.90, 169.90, 199.90, 249.90, 329.90]

    updated = await CorreiosCwsService.create_embalagem(
        session,
        company_id=1,
        payload=CorreiosEmbalagemPresetCreate(
            nome="6L",
            formato_objeto="2",
            altura_cm=36,
            largura_cm=34,
            comprimento_cm=38,
            diametro_cm=0,
            peso_gramas=5100,
        ),
    )
    assert len(updated) == 6
    created_id = updated[-1].id
    assert updated[-1].nome == "6L"

    after_del = await CorreiosCwsService.delete_embalagem(session, company_id=1, preset_id=created_id)
    assert len(after_del) == 5
    assert all(p.id != created_id for p in after_del)


@pytest.mark.asyncio
async def test_get_setup_row_applies_company_override_without_touching_default():
    import json
    from types import SimpleNamespace

    override_cfg = SimpleNamespace(
        value=json.dumps({
            "CNPJ": "55842202000172",
            "ID_CONTRATO": "9912683038",
            "CARTAO_POSTAGEM": "0078992311",
            "USUARIO_API": "55842202000172",
            "TOKEN_API": "novoon-token",
        })
    )

    class _FakeScalarResult:
        def __init__(self, item):
            self._item = item

        def first(self):
            return self._item

    class _FakeExecResult:
        def __init__(self, item):
            self._item = item

        def scalars(self):
            return _FakeScalarResult(self._item)

    class _FakeSession:
        def __init__(self, cfg):
            self._cfg = cfg

        async def execute(self, stmt):
            return _FakeExecResult(self._cfg)

    erp_base = {
        "CNPJ": "23.126.607/0001-18",
        "ID_CONTRATO": "9912460466",
        "CARTAO_POSTAGEM": "0074736892",
        "USUARIO_API": "omniifast",
        "TOKEN_API": "animo-token",
    }

    with patch.object(CorreiosCwsService, "_load_setup_sync", return_value=dict(erp_base)):
        animo = await CorreiosCwsService.get_setup_row({"server": "x"}, session=_FakeSession(None), company_id=1)
        novoon = await CorreiosCwsService.get_setup_row({"server": "x"}, session=_FakeSession(override_cfg), company_id=2)

    assert animo["USUARIO_API"] == "omniifast"
    assert animo["ID_CONTRATO"] == "9912460466"
    assert novoon["USUARIO_API"] == "55842202000172"
    assert novoon["ID_CONTRATO"] == "9912683038"
    assert novoon["CARTAO_POSTAGEM"] == "0078992311"


_SAMPLE_NFE_XML = """<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe xmlns="http://www.portalfiscal.inf.br/nfe">
    <infNFe Id="NFe42261155842202000172550010000162161000451450" versao="4.00">
      <ide>
        <natOp>VENDA PARA CONSUMIDOR FINAL</natOp>
        <serie>1</serie>
        <nNF>16216</nNF>
        <dhEmi>2026-11-29T23:25:21-03:00</dhEmi>
        <dhSaiEnt>2026-11-29T23:25:21-03:00</dhSaiEnt>
        <tpNF>1</tpNF>
      </ide>
      <emit>
        <CNPJ>55842202000172</CNPJ>
        <xNome>NOVOON COMERCIO VAREJISTA DE ELETRODOMESTICOS LTDA</xNome>
        <enderEmit>
          <xLgr>RODOVIA DEPUTADO ANTONIO HEIL</xLgr>
          <nro>1001</nro>
          <xCpl>KM 01 ARM G3</xCpl>
          <xBairro>ITAIPAVA</xBairro>
          <xMun>ITAJAI</xMun>
          <UF>SC</UF>
          <CEP>88316000</CEP>
        </enderEmit>
        <IE>263026620</IE>
      </emit>
      <dest>
        <CPF>01384587403</CPF>
        <xNome>GUILHERME ANDRADE OLIVEIRA</xNome>
        <enderDest>
          <xLgr>RUA TESTE — CENTRO</xLgr>
          <nro>143</nro>
          <xBairro>CENTRO</xBairro>
          <xMun>Cruz</xMun>
          <UF>CE</UF>
          <CEP>62595000</CEP>
        </enderDest>
        <indIEDest>9</indIEDest>
      </dest>
      <det nItem="1">
        <prod>
          <cProd>5013</cProd>
          <xProd>Air Fryer 2.5L RA311M 1000W - 220V</xProd>
          <NCM>85166000</NCM>
          <CFOP>6108</CFOP>
          <uCom>UN</uCom>
          <qCom>1.0000</qCom>
          <vUnCom>199.9000</vUnCom>
          <vProd>199.90</vProd>
        </prod>
        <imposto>
          <ICMS>
            <ICMS00>
              <orig>0</orig>
              <CST>00</CST>
              <vBC>199.90</vBC>
              <pICMS>7.00</pICMS>
              <vICMS>13.99</vICMS>
            </ICMS00>
          </ICMS>
        </imposto>
      </det>
      <total>
        <ICMSTot>
          <vBC>199.90</vBC>
          <vICMS>13.99</vICMS>
          <vBCST>0.00</vBCST>
          <vST>0.00</vST>
          <vProd>199.90</vProd>
          <vFrete>0.00</vFrete>
          <vSeg>0.00</vSeg>
          <vDesc>0.00</vDesc>
          <vIPI>0.00</vIPI>
          <vOutro>0.00</vOutro>
          <vNF>199.90</vNF>
        </ICMSTot>
      </total>
      <transp><modFrete>0</modFrete></transp>
      <infAdic><infCpl>PEDIDO 15726</infCpl></infAdic>
    </infNFe>
  </NFe>
  <protNFe versao="4.00">
    <infProt>
      <chNFe>42261155842202000172550010000162161000451450</chNFe>
      <dhRecbto>2026-11-29T23:25:50-03:00</dhRecbto>
      <nProt>242260580093689</nProt>
    </infProt>
  </protNFe>
</nfeProc>"""


def test_danfe_code128c_and_pdf_render():
    from pypdf import PdfReader
    import io
    from app.modules.shipping.danfe_pdf import _CODE128_PATTERNS, encode_code128c_bars, render_danfe_pdf

    assert len(_CODE128_PATTERNS) == 107
    assert all(len(p) == 6 and sum(int(c) for c in p) == 11 for p in _CODE128_PATTERNS[:106])
    assert len(_CODE128_PATTERNS[106]) == 7 and sum(int(c) for c in _CODE128_PATTERNS[106]) == 13

    bars = encode_code128c_bars("42261155842202000172550010000162161000451450")
    # 1 start + 22 pairs + 1 checksum = 24*6 widths + 7 stop widths = 151 elements
    assert len(bars) == 151

    pdf_bytes = render_danfe_pdf(_SAMPLE_NFE_XML)
    assert pdf_bytes.startswith(b"%PDF")
    reader = PdfReader(io.BytesIO(pdf_bytes))
    assert len(reader.pages) >= 1
    extracted = reader.pages[0].extract_text() or ""
    assert "DANFE" in extracted
    assert "GUILHERME ANDRADE OLIVEIRA" in extracted
    assert "16216" in extracted


@pytest.mark.asyncio
async def test_download_nota_fiscal_pdf_lookup_and_errors():
    with pytest.raises(CorreiosError) as err_bad:
        await CorreiosCwsService.download_nota_fiscal_pdf({"server": "x"})
    assert err_bad.value.status_code == 400

    with patch("app.modules.shipping.correios_service.erp_gateway.query_rows", return_value=[]):
        with pytest.raises(CorreiosError) as err_missing:
            await CorreiosCwsService.download_nota_fiscal_pdf(
                {"server": "x"},
                chave_nfe="42261155842202000172550010000162161000451450",
            )
    assert err_missing.value.status_code == 404

    erp_row = {
        "NF_NUMERO": "16216",
        "CHAVE_NFE": "42261155842202000172550010000162161000451450",
        "NFE_XML": _SAMPLE_NFE_XML,
    }
    with patch("app.modules.shipping.correios_service.erp_gateway.query_rows", return_value=[erp_row]):
        pdf_bytes, filename = await CorreiosCwsService.download_nota_fiscal_pdf(
            {"server": "x"},
            chave_nfe="42261155842202000172550010000162161000451450",
        )

    assert pdf_bytes.startswith(b"%PDF")
    assert filename == "nf_16216.pdf"

    # Tenant isolation: sibling company ERP credentials must never be queried.
    class _FakeComp:
        def __init__(self, server: str, database: str):
            self.erp_server = server
            self.erp_database = database
            self.erp_user = "u"
            self.erp_password = "p"

    class _FakeScalarAll:
        def all(self):
            return [_FakeComp("s1", "db_animo"), _FakeComp("s2", "db_novoon")]

    class _FakeExecCompanies:
        def scalars(self):
            return _FakeScalarAll()

    class _FakeSessionCompanies:
        async def execute(self, stmt):
            return _FakeExecCompanies()

    queried_databases = []

    def _fake_query(sql, params=(), creds=None):
        if creds:
            queried_databases.append(creds.get("database"))
        if creds and creds.get("database") == "db_novoon" and "NFE_IDNOTA" in sql:
            return [erp_row]
        return []

    with patch("app.modules.shipping.correios_service.erp_gateway.query_rows", side_effect=_fake_query):
        with pytest.raises(CorreiosError) as err_cross:
            await CorreiosCwsService.download_nota_fiscal_pdf(
                {"server": "s1", "database": "db_animo"},
                chave_nfe="42261155842202000172550010000162161000451450",
                numero_nota_fiscal="16216",
                session=_FakeSessionCompanies(),
            )
    assert err_cross.value.status_code == 404
    assert queried_databases
    assert set(queried_databases) == {"db_animo"}
