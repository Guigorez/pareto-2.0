from __future__ import annotations

import asyncio
import base64
import json
import math
import re
import time
import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import httpx
import structlog
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core import erp_gateway
from app.core.http_client import get_http_client
from app.modules.config.models import AppConfig

from .correios_schemas import (
    CorreiosAddressSchema,
    CorreiosCepResponse,
    CorreiosContentItemSchema,
    CorreiosCreateResponse,
    CorreiosDefaultDimensions,
    CorreiosEmbalagemPreset,
    CorreiosEmbalagemPresetCreate,
    CorreiosOrderLookupResponse,
    CorreiosPartySchema,
    CorreiosPrepostagemCreateRequest,
    CorreiosPrepostagemItem,
    CorreiosPrepostagemListResponse,
    CorreiosServiceItem,
    CorreiosSetupResponse,
    CorreiosTrackingEvent,
    CorreiosTrackingResponse,
)

from .danfe_pdf import render_danfe_pdf

log = structlog.get_logger("correios_cws")

CORREIOS_BASE_URL = "https://api.correios.com.br"

# Fallback services when /meucontrato/servicos is temporarily unavailable
_DEFAULT_SERVICES: List[CorreiosServiceItem] = [
    CorreiosServiceItem(codigo="03298", descricao="PAC CONTRATO AG", segmento="ENCOMENDA", is_reversa=False),
    CorreiosServiceItem(codigo="03220", descricao="SEDEX CONTRATO AG", segmento="ENCOMENDA", is_reversa=False),
    CorreiosServiceItem(codigo="04227", descricao="CORREIOS MINI ENVIOS CTR AG", segmento="ENCOMENDA", is_reversa=False),
    CorreiosServiceItem(codigo="03140", descricao="SEDEX 12 CONTRATO AG", segmento="ENCOMENDA", is_reversa=False),
    CorreiosServiceItem(codigo="03158", descricao="SEDEX 10 CONTRATO AG", segmento="ENCOMENDA", is_reversa=False),
    CorreiosServiceItem(codigo="03301", descricao="PAC REVERSO", segmento="ENCOMENDA", is_reversa=True),
    CorreiosServiceItem(codigo="03247", descricao="SEDEX REVERSO", segmento="ENCOMENDA", is_reversa=True),
    CorreiosServiceItem(codigo="03174", descricao="SEDEX 12 REVERSO", segmento="ENCOMENDA", is_reversa=True),
    CorreiosServiceItem(codigo="03182", descricao="SEDEX 10 REVERSO", segmento="ENCOMENDA", is_reversa=True),
    CorreiosServiceItem(codigo="06637", descricao="LOGISTICA REVERSA PAC PC", segmento="ENCOMENDA", is_reversa=True),
    CorreiosServiceItem(codigo="05991", descricao="LOGISTICA REVERSA SEDEX PC", segmento="ENCOMENDA", is_reversa=True),
]


class CorreiosError(Exception):
    """Domain error for Correios CWS operations."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _digits_only(value: Optional[str]) -> str:
    return re.sub(r"\D", "", value or "")


def _clean_text(value: Optional[str], max_len: int) -> str:
    text = re.sub(r"\s+", " ", (value or "").strip())
    return text[:max_len]


def _format_date_ddmmyyyy(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    raw = value.strip()
    if re.match(r"^\d{2}/\d{2}/\d{4}$", raw):
        return raw
    if re.match(r"^\d{4}-\d{2}-\d{2}$", raw):
        dt = datetime.strptime(raw, "%Y-%m-%d")
        return dt.strftime("%d/%m/%Y")
    raise CorreiosError("Data inválida. Use o formato DD/MM/AAAA ou AAAA-MM-DD.", 400)


def _extract_error_message(response: httpx.Response) -> str:
    try:
        data = response.json()
        if isinstance(data, dict):
            msgs = data.get("msgs")
            if isinstance(msgs, list) and msgs:
                return "; ".join(str(m) for m in msgs)
            for key in ("mensagem", "detail", "title", "message", "causa"):
                if data.get(key):
                    return str(data[key])
    except Exception:
        pass
    text = (response.text or "").strip()
    return text[:300] if text else f"Erro HTTP {response.status_code} nos Correios."


def _split_phone(raw_ddd: Optional[str], raw_phone: Optional[str]) -> Tuple[str, str]:
    ddd = _digits_only(raw_ddd)[:2]
    phone = _digits_only(raw_phone)
    if not ddd and len(phone) >= 10:
        ddd = phone[:2]
        phone = phone[2:]
    return ddd, phone[:9]


def _build_party_from_setup(row: Dict[str, Any], *, reverse: bool = False) -> CorreiosPartySchema:
    if reverse and row.get("NOME_REVERSA"):
        nome = _clean_text(str(row.get("NOME_REVERSA") or ""), 50)
        logradouro = _clean_text(str(row.get("ENDERECO_REVERSA") or ""), 50)
        numero = _clean_text(str(row.get("ENDERECO_NUM_REVERSA") or "S/N"), 6)
        complemento = _clean_text(str(row.get("ENDERECO_COMPL_REVERSA") or ""), 30)
        bairro = _clean_text(str(row.get("BAIRRO_REVERSA") or ""), 30)
        cidade = _clean_text(str(row.get("CIDADE_REVERSA") or ""), 30)
        uf = _clean_text(str(row.get("UF_REVERSA") or ""), 2).upper()
        cep = _digits_only(str(row.get("CEP_REVERSA") or row.get("CEP_ORIGEM") or ""))[:8]
        ddd, tel = _split_phone(row.get("DDD_REVERSA"), row.get("TELEFONE_REVERSA"))
        email = _clean_text(str(row.get("EMAIL_REVERSA") or row.get("REMETENTE_EMAIL") or ""), 255)
    else:
        nome = _clean_text(str(row.get("REMETENTE_NOME") or ""), 50)
        logradouro = _clean_text(str(row.get("REMETENTE_ENDERECO") or ""), 50)
        numero = _clean_text(str(row.get("REMETENTE_ENDERECO_NUM") or "S/N"), 6)
        complemento = _clean_text(str(row.get("REMETENTE_ENDERECO_COMPL") or ""), 30)
        bairro = _clean_text(str(row.get("REMETENTE_ENDERECO_BAIRRO") or ""), 30)
        cidade = _clean_text(str(row.get("REMETENTE_ENDERECO_CIDADE") or ""), 30)
        uf = _clean_text(str(row.get("REMETENTE_ENDERECO_UF") or ""), 2).upper()
        cep = _digits_only(str(row.get("REMETENTE_ENDERECO_CEP") or row.get("CEP_ORIGEM") or ""))[:8]
        ddd, tel = _split_phone(row.get("REMETENTE_DDD"), row.get("REMETENTE_TEL"))
        email = _clean_text(str(row.get("REMETENTE_EMAIL") or ""), 255)

    return CorreiosPartySchema(
        nome=nome or "REMETENTE",
        cpf_cnpj=_digits_only(str(row.get("CNPJ") or ""))[:14],
        email=email,
        ddd_telefone=ddd if len(tel) == 8 else "",
        telefone=tel if len(tel) == 8 else "",
        ddd_celular=ddd if len(tel) == 9 else "",
        celular=tel if len(tel) == 9 else "",
        endereco=CorreiosAddressSchema(
            cep=cep or "88316001",
            logradouro=logradouro or "RODOVIA DEPUTADO ANTONIO HEIL",
            numero=numero or "1001",
            complemento=complemento,
            bairro=bairro or "ITAIPAVA",
            cidade=cidade or "ITAJAÍ",
            uf=uf or "SC",
            pais="Brasil",
        ),
    )


_VALOR_DECLARADO_BY_SERVICE: Dict[str, str] = {
    # PAC / Reversa PAC -> 064
    "03298": "064",
    "03301": "064",
    "03310": "064",
    "04000": "064",
    "06637": "064",
    # Mini Envios -> 065
    "04227": "065",
    "04960": "065",
    # SEDEX / Reversa SEDEX -> 019
    "03220": "019",
    "03247": "019",
    "03271": "019",
    "04090": "019",
    "05991": "019",
}


def _resolve_valor_declarado_codigo(codigo_servico: str) -> str:
    return _VALOR_DECLARADO_BY_SERVICE.get((codigo_servico or "").strip(), "019")


def _party_to_cws_dto(party: CorreiosPartySchema, *, is_destinatario: bool = False) -> Dict[str, Any]:
    _ = is_destinatario
    addr: Dict[str, Any] = {
        "cep": _digits_only(party.endereco.cep)[:8],
        "logradouro": _clean_text(party.endereco.logradouro, 50),
        "numero": _clean_text(party.endereco.numero or "S/N", 6),
        "bairro": _clean_text(party.endereco.bairro, 30),
        "cidade": _clean_text(party.endereco.cidade, 30),
        "uf": _clean_text(party.endereco.uf, 2).upper(),
    }
    if party.endereco.complemento:
        addr["complemento"] = _clean_text(party.endereco.complemento, 30)

    dto: Dict[str, Any] = {
        "nome": _clean_text(party.nome, 50),
        "endereco": addr,
    }
    cpf_cnpj = _digits_only(party.cpf_cnpj)
    if cpf_cnpj:
        dto["cpfCnpj"] = cpf_cnpj[:14]
    elif party.documento_estrangeiro:
        dto["documentoEstrangeiro"] = _clean_text(party.documento_estrangeiro, 30)

    if party.email:
        dto["email"] = _clean_text(party.email, 255)

    ddd_tel = _digits_only(party.ddd_telefone)[:2]
    tel = _digits_only(party.telefone)[:8]
    if len(ddd_tel) == 2 and len(tel) == 8:
        dto["dddTelefone"] = ddd_tel
        dto["telefone"] = tel

    ddd_cel = _digits_only(party.ddd_celular)[:2]
    cel = _digits_only(party.celular)[:9]
    if len(ddd_cel) == 2 and len(cel) == 9:
        dto["dddCelular"] = ddd_cel
        dto["celular"] = cel

    if party.obs:
        dto["obs"] = _clean_text(party.obs, 100)

    return dto


class CorreiosCwsService:
    """Client & business logic for Correios CWS (Pre-postagem, Rotulo, CEP, SRO)."""

    _token_cache: Dict[Tuple[str, str], Tuple[str, float, str]] = {}
    _services_cache: Dict[Tuple[str, str, str], Tuple[List[CorreiosServiceItem], float]] = {}

    @classmethod
    def _load_setup_sync(cls, erp_creds: Dict[str, Any]) -> Dict[str, Any]:
        rows = erp_gateway.query_rows(
            """
            SELECT TOP 1
                ID, CNPJ, ID_CONTRATO, CARTAO_POSTAGEM, CODIGO_ADM, CEP_ORIGEM,
                PESO, COMPRIMENTO, ALTURA, LARGURA, DIAMETRO,
                NOME_REVERSA, ENDERECO_REVERSA, ENDERECO_NUM_REVERSA, ENDERECO_COMPL_REVERSA,
                BAIRRO_REVERSA, CIDADE_REVERSA, UF_REVERSA, CEP_REVERSA,
                DDD_REVERSA, TELEFONE_REVERSA, EMAIL_REVERSA,
                REMETENTE_NOME, REMETENTE_ENDERECO, REMETENTE_ENDERECO_NUM, REMETENTE_ENDERECO_COMPL,
                REMETENTE_ENDERECO_BAIRRO, REMETENTE_ENDERECO_CIDADE, REMETENTE_ENDERECO_UF,
                REMETENTE_ENDERECO_CEP, REMETENTE_DDD, REMETENTE_EMAIL, REMETENTE_TEL,
                USUARIO_API, TOKEN_API
            FROM dbo.ECOM_CORREIOSSETUP WITH (NOLOCK)
            ORDER BY ID ASC
            """,
            creds=erp_creds,
        )
        if not rows:
            raise CorreiosError("Configuração dos Correios (ECOM_CORREIOSSETUP) não encontrada no ERP.", 404)
        return dict(rows[0])

    _CREDENTIALS_CONFIG_KEY = "correios_cws_credentials"

    @classmethod
    async def get_setup_row(
        cls,
        erp_creds: Dict[str, Any],
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        base: Dict[str, Any] = {}
        try:
            base = await asyncio.to_thread(cls._load_setup_sync, erp_creds)
        except CorreiosError:
            if session is None or company_id is None:
                raise

        if session is not None and company_id is not None:
            cfg = (
                await session.execute(
                    select(AppConfig)
                    .where(AppConfig.company_id == company_id)
                    .where(AppConfig.key == cls._CREDENTIALS_CONFIG_KEY)
                )
            ).scalars().first()
            if cfg and cfg.value:
                try:
                    override = json.loads(cfg.value)
                    if isinstance(override, dict):
                        base = {**base, **{k: v for k, v in override.items() if v is not None}}
                except Exception:
                    pass

        if not base:
            raise CorreiosError("Configuração dos Correios não encontrada para esta empresa.", 404)
        return base

    @classmethod
    async def get_token(cls, setup: Dict[str, Any], *, force_refresh: bool = False) -> Tuple[str, str]:
        user_api = str(setup.get("USUARIO_API") or "").strip()
        token_api = str(setup.get("TOKEN_API") or "").strip()
        cartao = str(setup.get("CARTAO_POSTAGEM") or "").strip()
        if not user_api or not token_api or not cartao:
            raise CorreiosError("Credenciais CWS dos Correios incompletas no ERP (USUARIO_API, TOKEN_API ou CARTAO_POSTAGEM).", 400)

        cache_key = (user_api, cartao)
        now = time.time()
        if not force_refresh and cache_key in cls._token_cache:
            tok, expires_at, env_name = cls._token_cache[cache_key]
            if now < expires_at - 300:
                return tok, env_name

        client = get_http_client()
        resp = await client.post(
            f"{CORREIOS_BASE_URL}/token/v1/autentica/cartaopostagem",
            json={"numero": cartao},
            auth=(user_api, token_api),
            headers={"Content-Type": "application/json", "accept": "application/json"},
            timeout=15.0,
        )
        if resp.status_code not in (200, 201):
            raise CorreiosError(
                f"Falha ao autenticar nos Correios CWS: {_extract_error_message(resp)}",
                502,
            )

        data = resp.json()
        tok = str(data.get("token") or "")
        if not tok:
            raise CorreiosError("Correios CWS não retornou token JWT.", 502)

        env_name = str(data.get("ambiente") or "PRODUCAO")
        expires_at = now + 3600 * 12
        expira_em = data.get("expiraEm")
        if expira_em:
            try:
                parsed = datetime.fromisoformat(str(expira_em).replace("Z", "+00:00"))
                expires_at = parsed.timestamp()
            except Exception:
                pass

        cls._token_cache[cache_key] = (tok, expires_at, env_name)
        return tok, env_name

    @classmethod
    async def _cws_request(
        cls,
        setup: Dict[str, Any],
        method: str,
        path: str,
        *,
        params: Optional[Dict[str, Any]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        timeout: float = 25.0,
    ) -> httpx.Response:
        token, _ = await cls.get_token(setup)
        client = get_http_client()
        headers = {
            "Authorization": f"Bearer {token}",
            "accept": "application/json",
        }
        if json_body is not None:
            headers["Content-Type"] = "application/json"

        url = f"{CORREIOS_BASE_URL}{path}"
        resp = await client.request(method, url, params=params, json=json_body, headers=headers, timeout=timeout)
        if resp.status_code == 401:
            token, _ = await cls.get_token(setup, force_refresh=True)
            headers["Authorization"] = f"Bearer {token}"
            resp = await client.request(method, url, params=params, json=json_body, headers=headers, timeout=timeout)
        return resp

    @classmethod
    async def get_contract_services(cls, setup: Dict[str, Any]) -> List[CorreiosServiceItem]:
        cnpj_digits = _digits_only(str(setup.get("CNPJ") or ""))
        contrato = str(setup.get("ID_CONTRATO") or "").strip()
        cartao = str(setup.get("CARTAO_POSTAGEM") or "").strip()
        if not cnpj_digits or not contrato or not cartao:
            return list(_DEFAULT_SERVICES)

        cache_key = (cnpj_digits, contrato, cartao)
        now = time.time()
        cached = cls._services_cache.get(cache_key)
        if cached and now < cached[1]:
            return cached[0]

        try:
            resp = await cls._cws_request(
                setup,
                "GET",
                f"/meucontrato/v1/empresas/{cnpj_digits}/contratos/{contrato}/cartoes/{cartao}/servicos",
                params={"size": 100},
                timeout=15.0,
            )
            if resp.status_code == 200:
                items = resp.json().get("itens", [])
                encomendas: List[CorreiosServiceItem] = []
                for it in items:
                    seg = str(it.get("descSegmento") or "").upper()
                    cod = str(it.get("codigo") or "").strip()
                    desc = str(it.get("descricao") or "").strip()
                    if not cod or seg not in ("ENCOMENDA", "LOGISTICA"):
                        continue
                    is_rev = "REVERS" in desc.upper() or desc.upper().startswith("LR ")
                    encomendas.append(
                        CorreiosServiceItem(
                            codigo=cod,
                            descricao=desc,
                            segmento=seg,
                            is_reversa=is_rev,
                        )
                    )
                if encomendas:
                    encomendas.sort(key=lambda s: (s.is_reversa, s.codigo))
                    cls._services_cache[cache_key] = (encomendas, now + 600)
                    return encomendas
        except Exception as exc:
            log.warning("correios.services_fallback", error=str(exc))

        return list(_DEFAULT_SERVICES)

    @classmethod
    async def get_setup_and_services(
        cls,
        erp_creds: Dict[str, Any],
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> CorreiosSetupResponse:
        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        _, env_name = await cls.get_token(setup)
        services = await cls.get_contract_services(setup)

        return CorreiosSetupResponse(
            ambiente=env_name,
            cnpj=_digits_only(str(setup.get("CNPJ") or "")),
            id_contrato=str(setup.get("ID_CONTRATO") or "").strip(),
            cartao_postagem=str(setup.get("CARTAO_POSTAGEM") or "").strip(),
            cep_origem=_digits_only(str(setup.get("CEP_ORIGEM") or setup.get("REMETENTE_ENDERECO_CEP") or ""))[:8],
            remetente_padrao=_build_party_from_setup(setup, reverse=False),
            reversa_destinatario_padrao=_build_party_from_setup(setup, reverse=True),
            dimensoes_padrao=CorreiosDefaultDimensions(
                peso_gramas=max(1, int(float(setup.get("PESO") or 1.0) * 1000)) if float(setup.get("PESO") or 0) <= 50 else int(float(setup.get("PESO") or 1000)),
                comprimento_cm=max(16, int(float(setup.get("COMPRIMENTO") or 16))),
                largura_cm=max(11, int(float(setup.get("LARGURA") or 11))),
                altura_cm=max(2, int(float(setup.get("ALTURA") or 10))),
                diametro_cm=int(float(setup.get("DIAMETRO") or 0)),
            ),
            servicos=services,
        )

    @classmethod
    async def lookup_cep(
        cls,
        erp_creds: Dict[str, Any],
        cep_raw: str,
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> CorreiosCepResponse:
        cep_digits = _digits_only(cep_raw)
        if len(cep_digits) != 8:
            raise CorreiosError("CEP inválido. Informe 8 dígitos.", 400)

        try:
            setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
            resp = await cls._cws_request(setup, "GET", f"/cep/v2/enderecos/{cep_digits}", timeout=8.0)
            if resp.status_code == 200:
                d = resp.json()
                return CorreiosCepResponse(
                    cep=cep_digits,
                    logradouro=str(d.get("logradouro") or ""),
                    complemento=str(d.get("complemento") or ""),
                    bairro=str(d.get("bairro") or ""),
                    cidade=str(d.get("localidade") or ""),
                    uf=str(d.get("uf") or "").upper(),
                )
        except Exception:
            pass

        client = get_http_client()
        try:
            resp = await client.get(f"https://viacep.com.br/ws/{cep_digits}/json/", timeout=4.0)
            if resp.status_code == 200:
                d = resp.json()
                if "erro" not in d:
                    return CorreiosCepResponse(
                        cep=cep_digits,
                        logradouro=str(d.get("logradouro") or ""),
                        complemento=str(d.get("complemento") or ""),
                        bairro=str(d.get("bairro") or ""),
                        cidade=str(d.get("localidade") or ""),
                        uf=str(d.get("uf") or "").upper(),
                    )
        except Exception:
            pass

        raise CorreiosError(f"CEP {cep_digits} não encontrado.", 404)

    @classmethod
    def _lookup_erp_order_sync(cls, erp_creds: Dict[str, Any], query_text: str) -> Optional[CorreiosOrderLookupResponse]:
        term = (query_text or "").strip()
        if not term:
            return None

        where_parts = [
            "LTRIM(RTRIM(CAST(p.SEUPEDIDO as NVARCHAR(100)))) = %s",
            "LTRIM(RTRIM(CAST(p.INTEGRACAO as NVARCHAR(100)))) = %s",
            "LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO as NVARCHAR(100)))) = %s",
        ]
        params: List[Any] = [term, term, term]
        if term.isdigit():
            where_parts.insert(0, "p.PEDIDO = %s")
            params.insert(0, int(term))

        sql = f"""
            SELECT TOP 1
                p.PEDIDO,
                LTRIM(RTRIM(ISNULL(CAST(p.SEUPEDIDO as NVARCHAR(100)), ''))) as SEUPEDIDO,
                LTRIM(RTRIM(ISNULL(CAST(p.COD_RASTREAMENTO as NVARCHAR(100)), ''))) as COD_RASTREAMENTO,
                COALESCE(p.PESO, 0) as PESO,
                COALESCE(p.TOTAL_PEDIDO, 0) as TOTAL_PEDIDO,
                LTRIM(RTRIM(ISNULL(c.NOME, ''))) as CLI_NOME,
                LTRIM(RTRIM(ISNULL(c.CPF_CNPJ, ISNULL(p.CPFCNPJ, '')))) as CLI_CPFCNPJ,
                LTRIM(RTRIM(ISNULL(c.EMAIL, ''))) as CLI_EMAIL,
                LTRIM(RTRIM(ISNULL(c.DTEL1, ''))) as CLI_DDD1,
                LTRIM(RTRIM(ISNULL(c.TEL1, ''))) as CLI_TEL1,
                LTRIM(RTRIM(ISNULL(c.DTEL2, ''))) as CLI_DDD2,
                LTRIM(RTRIM(ISNULL(c.TEL2, ''))) as CLI_TEL2,
                LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT, ''), c.ENDERECO))) as CLI_ENDERECO,
                LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT_NUM, ''), c.ENDERECO_NUM))) as CLI_NUMERO,
                LTRIM(RTRIM(ISNULL(NULLIF(c.ENDERECO_ENT_COMPL, ''), c.ENDERECO_COMPL))) as CLI_COMPL,
                LTRIM(RTRIM(ISNULL(NULLIF(c.BAIRRO_ENT, ''), c.BAIRRO))) as CLI_BAIRRO,
                LTRIM(RTRIM(ISNULL(NULLIF(c.CIDADE_ENT, ''), c.CIDADE))) as CLI_CIDADE,
                LTRIM(RTRIM(ISNULL(NULLIF(c.UF_ENT, ''), c.UF))) as CLI_UF,
                LTRIM(RTRIM(ISNULL(NULLIF(c.CEP_ENT, ''), c.CEP))) as CLI_CEP,
                CAST(ISNULL(nf.NF_NUMERO, p.NF) as VARCHAR(20)) as NF_NUMERO,
                LTRIM(RTRIM(ISNULL(CAST(nf.NFE_IDNOTA as VARCHAR(60)), ''))) as CHAVE_NFE
            FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
            LEFT JOIN dbo.GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
            LEFT JOIN dbo.NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
            WHERE {" OR ".join(where_parts)}
            ORDER BY p.PEDIDO DESC
        """
        rows = erp_gateway.query_rows(sql, tuple(params), creds=erp_creds)
        if not rows:
            return None

        r = rows[0]
        pedido_id = r["PEDIDO"]
        itens_rows = erp_gateway.query_rows(
            """
            SELECT
                LTRIM(RTRIM(ISNULL(m.COD_INTERNO, ''))) as SKU,
                LTRIM(RTRIM(ISNULL(m.DESCRICAO, m.COD_INTERNO))) as DESCRICAO,
                COALESCE(i.QUANT, 1) as QUANT,
                COALESCE(i.VLR_UNIT, 0) as VLR_UNIT,
                COALESCE(m.PESO, 0) as MAT_PESO,
                COALESCE(m.ALTURA, 0) as MAT_ALTURA,
                COALESCE(m.LARGURA, 0) as MAT_LARGURA,
                COALESCE(m.COMPRIMENTO, 0) as MAT_COMPRIMENTO
            FROM dbo.PEDIDO_MATERIAIS_ITENS_CLIENTE i WITH (NOLOCK)
            LEFT JOIN dbo.MATERIAIS m WITH (NOLOCK) ON i.CODID = m.CODID
            WHERE i.PEDIDO = %s
            """,
            (pedido_id,),
            creds=erp_creds,
        )

        itens: List[CorreiosContentItemSchema] = []
        total_item_peso_g = 0
        all_items_have_peso = bool(itens_rows)
        total_altura = 0.0
        max_largura = 0.0
        max_comprimento = 0.0
        all_items_have_altura = bool(itens_rows)
        all_items_have_largura = bool(itens_rows)
        all_items_have_comprimento = bool(itens_rows)

        for it in itens_rows:
            qty = max(1, int(round(float(it.get("QUANT") or 1))))
            val = float(it.get("VLR_UNIT") or 0)
            itens.append(
                CorreiosContentItemSchema(
                    conteudo=_clean_text(str(it.get("DESCRICAO") or "MERCADORIA"), 60),
                    quantidade=str(qty),
                    valor=f"{val:.2f}",
                )
            )

            m_peso = float(it.get("MAT_PESO") or 0)
            if m_peso > 0:
                unit_g = int(round(m_peso * 1000)) if m_peso <= 50 else int(round(m_peso))
                total_item_peso_g += unit_g * qty
            else:
                all_items_have_peso = False

            m_alt = float(it.get("MAT_ALTURA") or 0)
            m_larg = float(it.get("MAT_LARGURA") or 0)
            m_comp = float(it.get("MAT_COMPRIMENTO") or 0)
            if m_alt > 0:
                total_altura += m_alt * qty
            else:
                all_items_have_altura = False
            if m_larg > 0:
                max_largura = max(max_largura, m_larg)
            else:
                all_items_have_largura = False
            if m_comp > 0:
                max_comprimento = max(max_comprimento, m_comp)
            else:
                all_items_have_comprimento = False

        order_peso = float(r.get("PESO") or 0)
        if all_items_have_peso and total_item_peso_g > 0:
            peso_gramas: Optional[int] = min(30000, max(1, total_item_peso_g))
        elif order_peso > 0:
            converted = int(round(order_peso * 1000)) if order_peso <= 50 else int(round(order_peso))
            peso_gramas = min(30000, max(1, converted))
        else:
            peso_gramas = None

        altura_cm: Optional[int] = math.ceil(total_altura) if all_items_have_altura and total_altura > 0 else None
        largura_cm: Optional[int] = math.ceil(max_largura) if all_items_have_largura and max_largura > 0 else None
        comprimento_cm: Optional[int] = math.ceil(max_comprimento) if all_items_have_comprimento and max_comprimento > 0 else None

        ddd1, tel1 = _split_phone(r.get("CLI_DDD1"), r.get("CLI_TEL1"))
        ddd2, tel2 = _split_phone(r.get("CLI_DDD2"), r.get("CLI_TEL2"))

        ddd_fixo, tel_fixo = ("", "")
        ddd_cel, cel = ("", "")
        for d, t in [(ddd1, tel1), (ddd2, tel2)]:
            if len(t) == 9 and not cel:
                ddd_cel, cel = d, t
            elif len(t) == 8 and not tel_fixo:
                ddd_fixo, tel_fixo = d, t

        chave_nfe = _digits_only(str(r.get("CHAVE_NFE") or ""))
        if len(chave_nfe) != 44:
            chave_nfe = ""

        nf_num = _digits_only(str(r.get("NF_NUMERO") or ""))[:12]

        return CorreiosOrderLookupResponse(
            pedido=str(pedido_id),
            seupedido=str(r.get("SEUPEDIDO") or ""),
            codigo_rastreamento_atual=str(r.get("COD_RASTREAMENTO") or ""),
            numero_nota_fiscal=nf_num,
            chave_nfe=chave_nfe,
            peso_gramas=peso_gramas,
            altura_cm=altura_cm,
            largura_cm=largura_cm,
            comprimento_cm=comprimento_cm,
            valor_total=round(float(r.get("TOTAL_PEDIDO") or 0), 2),
            destinatario=CorreiosPartySchema(
                nome=_clean_text(str(r.get("CLI_NOME") or "DESTINATARIO"), 50),
                cpf_cnpj=_digits_only(str(r.get("CLI_CPFCNPJ") or ""))[:14],
                email=_clean_text(str(r.get("CLI_EMAIL") or ""), 255),
                ddd_telefone=ddd_fixo,
                telefone=tel_fixo,
                ddd_celular=ddd_cel,
                celular=cel,
                endereco=CorreiosAddressSchema(
                    cep=_digits_only(str(r.get("CLI_CEP") or ""))[:8] or "00000000",
                    logradouro=_clean_text(str(r.get("CLI_ENDERECO") or ""), 50) or "NAO INFORMADO",
                    numero=_clean_text(str(r.get("CLI_NUMERO") or "S/N"), 6) or "S/N",
                    complemento=_clean_text(str(r.get("CLI_COMPL") or ""), 30),
                    bairro=_clean_text(str(r.get("CLI_BAIRRO") or ""), 30) or "CENTRO",
                    cidade=_clean_text(str(r.get("CLI_CIDADE") or ""), 30) or "SAO PAULO",
                    uf=_clean_text(str(r.get("CLI_UF") or ""), 2).upper() or "SP",
                    pais="BR",
                ),
            ),
            itens_declaracao_conteudo=itens,
        )

    @classmethod
    async def lookup_erp_order(cls, erp_creds: Dict[str, Any], query_text: str) -> CorreiosOrderLookupResponse:
        result = await asyncio.to_thread(cls._lookup_erp_order_sync, erp_creds, query_text)
        if not result:
            raise CorreiosError(f"Pedido '{query_text}' não encontrado no ERP.", 404)
        return result

    @classmethod
    def _normalize_prepostagem_item(cls, raw: Dict[str, Any]) -> CorreiosPrepostagemItem:
        rem = raw.get("remetente") or {}
        rem_end = rem.get("endereco") or {}
        dest = raw.get("destinatario") or {}
        dest_end = dest.get("endereco") or {}

        rem_cidade = str(rem_end.get("cidade") or "")
        rem_uf = str(rem_end.get("uf") or "")
        dest_cidade = str(dest_end.get("cidade") or "")
        dest_uf = str(dest_end.get("uf") or "")

        return CorreiosPrepostagemItem(
            id=str(raw.get("id") or ""),
            codigo_objeto=str(raw.get("codigoObjeto") or ""),
            eticket=str(raw.get("eticket") or ""),
            codigo_servico=str(raw.get("codigoServico") or ""),
            servico=str(raw.get("servico") or ""),
            status_atual=raw.get("statusAtual"),
            desc_status_atual=str(raw.get("descStatusAtual") or ""),
            data_hora=str(raw.get("dataHora") or ""),
            prazo_postagem=str(raw.get("prazoPostagem") or ""),
            logistica_reversa=str(raw.get("logisticaReversa") or "N"),
            peso_informado=str(raw.get("pesoInformado") or ""),
            altura_informada=str(raw.get("alturaInformada") or ""),
            largura_informada=str(raw.get("larguraInformada") or ""),
            comprimento_informado=str(raw.get("comprimentoInformado") or ""),
            chave_nfe=str(raw.get("chaveNFe") or ""),
            numero_nota_fiscal=str(raw.get("numeroNotaFiscal") or ""),
            observacao=str(raw.get("observacao") or ""),
            remetente_nome=str(rem.get("nome") or ""),
            remetente_cidade_uf=f"{rem_cidade}/{rem_uf}".strip("/") if (rem_cidade or rem_uf) else "",
            destinatario_nome=str(dest.get("nome") or ""),
            destinatario_cidade_uf=f"{dest_cidade}/{dest_uf}".strip("/") if (dest_cidade or dest_uf) else "",
            itens_declaracao_conteudo=list(raw.get("itensDeclaracaoConteudo") or []),
        )

    @classmethod
    async def list_prepostagens(
        cls,
        erp_creds: Dict[str, Any],
        *,
        status: Optional[str] = None,
        codigo_objeto: Optional[str] = None,
        eticket: Optional[str] = None,
        logistica_reversa: Optional[str] = None,
        page: int = 0,
        size: int = 20,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> CorreiosPrepostagemListResponse:
        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        params: Dict[str, Any] = {"page": max(0, page), "size": min(50, max(1, size))}
        if codigo_objeto and codigo_objeto.strip():
            params["codigoObjeto"] = codigo_objeto.strip().upper()
        elif eticket and eticket.strip():
            params["eTicket"] = eticket.strip()
        else:
            params["status"] = (status or "PREPOSTADO").strip().upper()
            if logistica_reversa in ("S", "N"):
                params["logisticaReversa"] = logistica_reversa

        resp = await cls._cws_request(setup, "GET", "/prepostagem/v2/prepostagens", params=params, timeout=20.0)
        if resp.status_code != 200:
            raise CorreiosError(_extract_error_message(resp), 502 if resp.status_code >= 500 else 400)

        data = resp.json()
        itens = [cls._normalize_prepostagem_item(it) for it in (data.get("itens") or [])]
        page_info = data.get("page") or {}
        has_next = bool(page_info.get("next", False)) if isinstance(page_info, dict) else False
        return CorreiosPrepostagemListResponse(
            itens=itens,
            has_next=has_next,
            page=params["page"],
            size=params["size"],
        )

    @classmethod
    def build_create_payload(cls, req: CorreiosPrepostagemCreateRequest) -> Dict[str, Any]:
        if req.logistica_reversa and not (req.remetente.email or "").strip():
            raise CorreiosError("Na Logística Reversa, o e-mail do remetente é obrigatório pelos Correios.", 400)

        if req.formato_objeto == "2":
            if not req.altura_cm or not req.largura_cm or not req.comprimento_cm:
                raise CorreiosError("Altura, largura e comprimento são obrigatórios para Caixa/Pacote.", 400)
        elif req.formato_objeto == "3":
            if not req.comprimento_cm or not req.diametro_cm:
                raise CorreiosError("Comprimento e diâmetro são obrigatórios para Cilindro/Rolo.", 400)

        chave_nfe = _digits_only(req.chave_nfe)
        if chave_nfe and len(chave_nfe) != 44:
            raise CorreiosError("Chave da NF-e deve conter exatamente 44 dígitos numéricos.", 400)

        num_nf = _digits_only(req.numero_nota_fiscal)[:12]

        itens = [
            {
                "conteudo": _clean_text(it.conteudo, 60),
                "quantidade": str(max(1, int(_digits_only(it.quantidade) or "1"))),
                "valor": f"{float(str(it.valor).replace(',', '.')):.2f}",
            }
            for it in req.itens_declaracao_conteudo
        ]
        if not itens:
            if chave_nfe or num_nf:
                itens = [{"conteudo": "MERCADORIA COM NOTA FISCAL", "quantidade": "1", "valor": f"{max(1.0, req.valor_declarado or 1.0):.2f}"}]
            else:
                raise CorreiosError("Informe ao menos 1 item na Declaração de Conteúdo ou uma Nota Fiscal.", 400)

        payload: Dict[str, Any] = {
            "remetente": _party_to_cws_dto(req.remetente, is_destinatario=False),
            "destinatario": _party_to_cws_dto(req.destinatario, is_destinatario=True),
            "codigoServico": req.codigo_servico.strip(),
            "pesoInformado": str(req.peso_gramas),
            "codigoFormatoObjetoInformado": req.formato_objeto,
            "cienteObjetoNaoProibido": "1" if req.ciente_objeto_nao_proibido else "0",
            "solicitarColeta": "S" if req.solicitar_coleta else "N",
            "modalidadePagamento": "2",  # 2 - A faturar
            "logisticaReversa": "S" if req.logistica_reversa else "N",
            "itensDeclaracaoConteudo": itens,
            "emiteDCe": req.emite_dce,
        }

        if req.altura_cm:
            payload["alturaInformada"] = str(req.altura_cm)
        if req.largura_cm:
            payload["larguraInformada"] = str(req.largura_cm)
        if req.comprimento_cm:
            payload["comprimentoInformado"] = str(req.comprimento_cm)
        if req.diametro_cm:
            payload["diametroInformado"] = str(req.diametro_cm)

        if chave_nfe:
            payload["chaveNFe"] = chave_nfe
        if num_nf:
            payload["numeroNotaFiscal"] = num_nf
        if req.observacao:
            payload["observacao"] = _clean_text(req.observacao, 50)
        if req.rfid_objeto:
            payload["rfidObjeto"] = _clean_text(req.rfid_objeto, 30)
        if req.codigo_objeto_ida:
            payload["codigoObjetoIda"] = _clean_text(req.codigo_objeto_ida, 13).upper()
        if req.pedido_externo_origem:
            payload["pedidoExternoOrigem"] = _clean_text(req.pedido_externo_origem, 50)

        prazo_fmt = _format_date_ddmmyyyy(req.prazo_postagem)
        if prazo_fmt:
            payload["prazoPostagem"] = prazo_fmt
        val_lr_fmt = _format_date_ddmmyyyy(req.data_validade_log_reversa)
        if val_lr_fmt:
            payload["dataValidadeLogReversa"] = val_lr_fmt

        if req.valor_declarado and req.valor_declarado > 0:
            payload["listaServicoAdicional"] = [
                {
                    "codigoServicoAdicional": _resolve_valor_declarado_codigo(req.codigo_servico),
                    "valorDeclarado": f"{req.valor_declarado:.2f}",
                }
            ]

        return payload

    @classmethod
    async def create_prepostagem(
        cls,
        erp_creds: Dict[str, Any],
        req: CorreiosPrepostagemCreateRequest,
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> CorreiosCreateResponse:
        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        payload = cls.build_create_payload(req)

        resp = await cls._cws_request(
            setup,
            "POST",
            "/prepostagem/v1/prepostagens",
            json_body=payload,
            timeout=25.0,
        )
        if resp.status_code not in (200, 201):
            status = 502 if resp.status_code == 408 or resp.status_code >= 500 else 400
            raise CorreiosError(_extract_error_message(resp), status)

        data = resp.json()
        return CorreiosCreateResponse(
            id=str(data.get("id") or ""),
            codigo_objeto=str(data.get("codigoObjeto") or ""),
            eticket=str(data.get("eticket") or ""),
            prazo_postagem=str(data.get("prazoPostagem") or ""),
            codigo_servico=str(data.get("codigoServico") or req.codigo_servico),
            servico=str(data.get("servico") or ""),
            raw=data,
        )

    @classmethod
    async def download_label_pdf(
        cls,
        erp_creds: Dict[str, Any],
        *,
        codigo_objeto: Optional[str] = None,
        id_prepostagem: Optional[str] = None,
        tipo_rotulo: str = "P",
        formato_rotulo: str = "ET",
        layout_impressao: str = "PADRAO",
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> Tuple[bytes, str]:
        if not codigo_objeto and not id_prepostagem:
            raise CorreiosError("Informe o código do objeto ou o ID da pré-postagem.", 400)

        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        body: Dict[str, Any] = {
            "tipoRotulo": tipo_rotulo if tipo_rotulo in ("P", "R") else "P",
            "formatoRotulo": formato_rotulo if formato_rotulo in ("ET", "EV") else "ET",
            "imprimeRemetente": "S",
            "layoutImpressao": layout_impressao or "PADRAO",
        }
        if codigo_objeto:
            body["codigosObjeto"] = [codigo_objeto.strip().upper()]
        else:
            body["idsPrePostagem"] = [id_prepostagem.strip()]  # type: ignore[union-attr]

        resp = await cls._cws_request(
            setup,
            "POST",
            "/prepostagem/v1/prepostagens/rotulo/assincrono/pdf",
            json_body=body,
            timeout=20.0,
        )
        if resp.status_code not in (200, 201, 202):
            raise CorreiosError(_extract_error_message(resp), 400 if resp.status_code < 500 else 502)

        recibo = str(resp.json().get("idRecibo") or "").strip()
        if not recibo:
            raise CorreiosError("Correios não retornou idRecibo para geração do rótulo.", 502)

        last_msg = "Rótulo ainda em processamento nos Correios."
        for attempt in range(8):
            await asyncio.sleep(0.8 if attempt == 0 else 1.0)
            dl = await cls._cws_request(
                setup,
                "GET",
                f"/prepostagem/v1/prepostagens/rotulo/download/assincrono/{recibo}",
                timeout=20.0,
            )
            if dl.status_code == 200:
                content_type = (dl.headers.get("content-type") or "").lower()
                if "application/pdf" in content_type or dl.content.startswith(b"%PDF"):
                    fname = f"etiqueta_{codigo_objeto or id_prepostagem}.pdf"
                    return dl.content, fname

                try:
                    data = dl.json()
                except Exception:
                    raise CorreiosError("Resposta inesperada dos Correios ao baixar rótulo.", 502)

                dados_b64 = data.get("dados")
                if dados_b64:
                    pdf_bytes = base64.b64decode(dados_b64)
                    fname = str(data.get("nome") or f"etiqueta_{codigo_objeto or id_prepostagem}.pdf")
                    if not fname.lower().endswith(".pdf"):
                        fname += ".pdf"
                    return pdf_bytes, fname

                if data.get("mensagem"):
                    last_msg = str(data["mensagem"])
                    # If Correios explicitly reports an error (not "em processamento"), stop early
                    if "process" not in last_msg.lower() and "aguard" not in last_msg.lower():
                        raise CorreiosError(last_msg, 400)
            elif dl.status_code >= 400 and dl.status_code != 404:
                raise CorreiosError(_extract_error_message(dl), 400 if dl.status_code < 500 else 502)

        raise CorreiosError(last_msg, 408)

    @classmethod
    def _lookup_nfe_xml_sync(
        cls,
        erp_creds: Dict[str, Any],
        *,
        chave_nfe: Optional[str] = None,
        numero_nota_fiscal: Optional[str] = None,
        codigo_objeto: Optional[str] = None,
    ) -> Optional[Tuple[str, str, str]]:
        clean_chave = _digits_only(chave_nfe)
        clean_num = _digits_only(numero_nota_fiscal)
        clean_obj = (codigo_objeto or "").strip().upper()

        base_select = """
            SELECT TOP 1
                CAST(nf.NF_NUMERO as VARCHAR(20)) as NF_NUMERO,
                LTRIM(RTRIM(CAST(nf.NFE_IDNOTA as VARCHAR(60)))) as CHAVE_NFE,
                CAST(nf.NFE_XML as VARCHAR(MAX)) as NFE_XML
        """
        xml_filter = "nf.NFE_XML IS NOT NULL AND LEN(CAST(nf.NFE_XML as VARCHAR(MAX))) > 50"

        rows: List[Dict[str, Any]] = []
        if len(clean_chave) == 44:
            rows = erp_gateway.query_rows(
                f"""
                {base_select}
                FROM dbo.NOTA_FISCAL nf WITH (NOLOCK)
                WHERE LTRIM(RTRIM(CAST(nf.NFE_IDNOTA as VARCHAR(60)))) = %s
                  AND {xml_filter}
                ORDER BY nf.NF_ID DESC
                """,
                (clean_chave,),
                creds=erp_creds,
            )
        elif clean_obj:
            rows = erp_gateway.query_rows(
                f"""
                {base_select}
                FROM dbo.PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
                INNER JOIN dbo.NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
                WHERE LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO as VARCHAR(100)))) = %s
                  AND {xml_filter}
                ORDER BY nf.NF_ID DESC
                """,
                (clean_obj,),
                creds=erp_creds,
            )
        elif clean_num and clean_num.isdigit():
            rows = erp_gateway.query_rows(
                f"""
                {base_select}
                FROM dbo.NOTA_FISCAL nf WITH (NOLOCK)
                WHERE nf.NF_NUMERO = %s
                  AND {xml_filter}
                ORDER BY nf.NF_ID DESC
                """,
                (int(clean_num),),
                creds=erp_creds,
            )

        if not rows:
            return None
        row = rows[0]
        xml_text = str(row.get("NFE_XML") or "").strip()
        if not xml_text:
            return None
        nf_num = _digits_only(str(row.get("NF_NUMERO") or "")) or clean_num
        nf_chave = _digits_only(str(row.get("CHAVE_NFE") or "")) or clean_chave
        return nf_num, nf_chave, xml_text

    @classmethod
    async def download_nota_fiscal_pdf(
        cls,
        erp_creds: Dict[str, Any],
        *,
        chave_nfe: Optional[str] = None,
        numero_nota_fiscal: Optional[str] = None,
        codigo_objeto: Optional[str] = None,
        session: Optional[AsyncSession] = None,
    ) -> Tuple[bytes, str]:
        clean_chave = _digits_only(chave_nfe)
        clean_num = _digits_only(numero_nota_fiscal)
        clean_obj = (codigo_objeto or "").strip().upper()
        if len(clean_chave) != 44 and not clean_num and not clean_obj:
            raise CorreiosError(
                "Informe a chave da NF-e, o número da nota fiscal ou o código do objeto.",
                400,
            )

        candidate_creds: List[Dict[str, Any]] = [erp_creds]
        seen_keys = {(erp_creds.get("server") or "", erp_creds.get("database") or "")}

        if session is not None:
            try:
                from app.core.company import Company

                res = await session.execute(select(Company).where(Company.is_active == True))  # noqa: E712
                for comp in res.scalars().all():
                    key = (comp.erp_server or "", comp.erp_database or "")
                    if comp.erp_server and comp.erp_database and key not in seen_keys:
                        seen_keys.add(key)
                        candidate_creds.append(
                            {
                                "server": comp.erp_server,
                                "database": comp.erp_database,
                                "user": comp.erp_user,
                                "password": comp.erp_password,
                            }
                        )
            except Exception as exc:
                log.debug("correios.nfe_sibling_company_lookup_skipped", error=str(exc))

        # Run most-specific lookup strategies across all companies before weaker fallbacks
        # so an unrelated same-number NF in the active company never shadows exact chave_nfe.
        strategies: List[Dict[str, Optional[str]]] = []
        if len(clean_chave) == 44:
            strategies.append({"chave_nfe": clean_chave})
        if clean_obj:
            strategies.append({"codigo_objeto": clean_obj})
        if clean_num and len(clean_chave) != 44:
            strategies.append({"numero_nota_fiscal": clean_num})

        found: Optional[Tuple[str, str, str]] = None
        for strategy in strategies:
            for creds in candidate_creds:
                found = await asyncio.to_thread(cls._lookup_nfe_xml_sync, creds, **strategy)
                if found is not None:
                    break
            if found is not None:
                break

        if found is None:
            raise CorreiosError(
                "Nota fiscal (XML/DANFE) não encontrada no ERP para esta pré-postagem.",
                404,
            )

        nf_num, nf_chave, xml_text = found
        try:
            pdf_bytes = await asyncio.to_thread(render_danfe_pdf, xml_text)
        except Exception as exc:
            log.error("correios.danfe_render_failed", nf_num=nf_num, error=str(exc))
            raise CorreiosError("Falha ao gerar o PDF da Nota Fiscal (DANFE).", 500)

        ident = nf_num or nf_chave or clean_obj or "nota_fiscal"
        return pdf_bytes, f"nf_{ident}.pdf"

    @classmethod
    async def get_content_declaration_html(
        cls,
        erp_creds: Dict[str, Any],
        prepostagem_id: str,
        tam_folha: str = "A4",
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> str:
        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        resp = await cls._cws_request(
            setup,
            "GET",
            f"/prepostagem/v1/prepostagens/declaracaoconteudo/{prepostagem_id.strip()}",
            params={"tamFolhaImpressao": tam_folha if tam_folha in ("A4", "100_150") else "A4"},
            timeout=15.0,
        )
        if resp.status_code != 200:
            raise CorreiosError(_extract_error_message(resp), 400 if resp.status_code < 500 else 502)
        return resp.text

    @classmethod
    async def cancel_prepostagem(
        cls,
        erp_creds: Dict[str, Any],
        prepostagem_id: str,
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        resp = await cls._cws_request(
            setup,
            "DELETE",
            f"/prepostagem/v1/prepostagens/{prepostagem_id.strip()}",
            timeout=15.0,
        )
        if resp.status_code not in (200, 202, 204):
            status = 502 if resp.status_code == 408 or resp.status_code >= 500 else 400
            raise CorreiosError(_extract_error_message(resp), status)
        if resp.status_code == 204 or not resp.text:
            return {"resultadoCancelamento": "OK", "mensagem": "Pré-postagem cancelada."}
        return resp.json()

    @classmethod
    async def get_tracking(
        cls,
        erp_creds: Dict[str, Any],
        codigo_objeto: str,
        *,
        session: Optional[AsyncSession] = None,
        company_id: Optional[int] = None,
    ) -> CorreiosTrackingResponse:
        code = codigo_objeto.strip().upper()
        setup = await cls.get_setup_row(erp_creds, session=session, company_id=company_id)
        resp = await cls._cws_request(
            setup,
            "GET",
            f"/srorastro/v1/objetos/{code}",
            params={"resultado": "T"},
            timeout=15.0,
        )
        if resp.status_code != 200:
            raise CorreiosError(_extract_error_message(resp), 400 if resp.status_code < 500 else 502)

        data = resp.json()
        objs = data.get("objetos") or []
        if not objs:
            return CorreiosTrackingResponse(codigo_objeto=code)

        obj = objs[0]
        if obj.get("mensagem"):
            raise CorreiosError(str(obj["mensagem"]), 404)

        eventos = []
        for ev in obj.get("eventos") or []:
            end = (ev.get("unidade") or {}).get("endereco") or {}
            eventos.append(
                CorreiosTrackingEvent(
                    codigo=str(ev.get("codigo") or ""),
                    tipo=str(ev.get("tipo") or ""),
                    descricao=str(ev.get("descricao") or ""),
                    detalhe=str(ev.get("detalhe") or ""),
                    dt_hr_criado=str(ev.get("dtHrCriado") or ""),
                    unidade_local=str(end.get("cidade") or (ev.get("unidade") or {}).get("nome") or ""),
                    unidade_uf=str(end.get("uf") or ""),
                )
            )

        tipo_postal = obj.get("tipoPostal") or {}
        return CorreiosTrackingResponse(
            codigo_objeto=str(obj.get("codObjeto") or code),
            categoria=str(tipo_postal.get("descricao") or tipo_postal.get("categoria") or ""),
            dt_prevista=str(obj.get("dtPrevista") or ""),
            peso=obj.get("peso"),
            eventos=eventos,
        )

    _EMBALAGENS_CONFIG_KEY = "correios_embalagens_presets"
    _DEFAULT_EMBALAGENS: List[Dict[str, Any]] = [
        {"id": "preset-12l", "nome": "12L", "formato_objeto": "2", "altura_cm": 45, "largura_cm": 40, "comprimento_cm": 50, "diametro_cm": 0, "peso_gramas": 8000, "valor_padrao": 449.90},
        {"id": "preset-2l", "nome": "2L", "formato_objeto": "2", "altura_cm": 28, "largura_cm": 25, "comprimento_cm": 25, "diametro_cm": 0, "peso_gramas": 2500, "valor_padrao": 169.90},
        {"id": "preset-2-5l", "nome": "2,5L", "formato_objeto": "2", "altura_cm": 29, "largura_cm": 25, "comprimento_cm": 32, "diametro_cm": 0, "peso_gramas": 3000, "valor_padrao": 199.90},
        {"id": "preset-4-5l", "nome": "4,5L", "formato_objeto": "2", "altura_cm": 35, "largura_cm": 35, "comprimento_cm": 32, "diametro_cm": 0, "peso_gramas": 4300, "valor_padrao": 249.90},
        {"id": "preset-8l", "nome": "8L", "formato_objeto": "2", "altura_cm": 35, "largura_cm": 36, "comprimento_cm": 43, "diametro_cm": 0, "peso_gramas": 6200, "valor_padrao": 329.90},
    ]

    @classmethod
    async def list_embalagens(cls, session: AsyncSession, company_id: int) -> List[CorreiosEmbalagemPreset]:
        cfg = (
            await session.execute(
                select(AppConfig)
                .where(AppConfig.company_id == company_id)
                .where(AppConfig.key == cls._EMBALAGENS_CONFIG_KEY)
            )
        ).scalars().first()

        default_values = {item["id"]: item["valor_padrao"] for item in cls._DEFAULT_EMBALAGENS}

        if cfg and cfg.value:
            try:
                raw_list = json.loads(cfg.value)
                if isinstance(raw_list, list):
                    presets = [CorreiosEmbalagemPreset(**item) for item in raw_list]
                    changed = False
                    for preset in presets:
                        if preset.valor_padrao is None and preset.id in default_values:
                            preset.valor_padrao = default_values[preset.id]
                            changed = True
                    if changed:
                        cfg.value = json.dumps([item.model_dump() for item in presets], ensure_ascii=False)
                        session.add(cfg)
                        await session.commit()
                    return presets
            except Exception:
                pass

        # Seed default presets on first access for this company
        seeded = [CorreiosEmbalagemPreset(**item) for item in cls._DEFAULT_EMBALAGENS]
        serialized = json.dumps([item.model_dump() for item in seeded], ensure_ascii=False)
        if cfg:
            cfg.value = serialized
            session.add(cfg)
        else:
            session.add(
                AppConfig(
                    company_id=company_id,
                    key=cls._EMBALAGENS_CONFIG_KEY,
                    value=serialized,
                    description="Embalagens pre-cadastradas para pre-postagem Correios",
                )
            )
        await session.commit()
        return seeded

    @classmethod
    async def create_embalagem(
        cls,
        session: AsyncSession,
        company_id: int,
        payload: CorreiosEmbalagemPresetCreate,
    ) -> List[CorreiosEmbalagemPreset]:
        current = await cls.list_embalagens(session, company_id)
        new_item = CorreiosEmbalagemPreset(
            id=f"preset-{uuid.uuid4().hex[:10]}",
            **payload.model_dump(),
        )
        updated = [*current, new_item]
        await cls._save_embalagens(session, company_id, updated)
        return updated

    @classmethod
    async def delete_embalagem(
        cls,
        session: AsyncSession,
        company_id: int,
        preset_id: str,
    ) -> List[CorreiosEmbalagemPreset]:
        current = await cls.list_embalagens(session, company_id)
        updated = [item for item in current if item.id != preset_id]
        if len(updated) == len(current):
            raise CorreiosError("Embalagem não encontrada.", 404)
        await cls._save_embalagens(session, company_id, updated)
        return updated

    @classmethod
    async def _save_embalagens(
        cls,
        session: AsyncSession,
        company_id: int,
        items: List[CorreiosEmbalagemPreset],
    ) -> None:
        cfg = (
            await session.execute(
                select(AppConfig)
                .where(AppConfig.company_id == company_id)
                .where(AppConfig.key == cls._EMBALAGENS_CONFIG_KEY)
            )
        ).scalars().first()
        serialized = json.dumps([item.model_dump() for item in items], ensure_ascii=False)
        if cfg:
            cfg.value = serialized
            session.add(cfg)
        else:
            session.add(
                AppConfig(
                    company_id=company_id,
                    key=cls._EMBALAGENS_CONFIG_KEY,
                    value=serialized,
                    description="Embalagens pre-cadastradas para pre-postagem Correios",
                )
            )
        await session.commit()
