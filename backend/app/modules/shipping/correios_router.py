from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.capability_guard import require_capability
from app.core.dependencies import get_tenant_db
from app.modules.audit.service import audit_request_context, record_audit_event

from .correios_schemas import (
    CorreiosCepResponse,
    CorreiosCreateResponse,
    CorreiosEmbalagemPreset,
    CorreiosEmbalagemPresetCreate,
    CorreiosOrderLookupResponse,
    CorreiosPrepostagemCreateRequest,
    CorreiosPrepostagemListResponse,
    CorreiosSetupResponse,
    CorreiosTrackingResponse,
)
from .correios_service import CorreiosCwsService, CorreiosError

router = APIRouter()


def _resolve_erp_creds(request: Request) -> dict:
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    server = company.get("erp_server")
    database = company.get("erp_database")
    user = company.get("erp_user")
    password = company.get("erp_password")
    if not server or not database or not user or not password:
        raise HTTPException(status_code=400, detail="Credenciais do ERP não configuradas para esta empresa.")
    return {
        "server": server,
        "database": database,
        "user": user,
        "password": password,
    }


def _handle_correios_error(exc: CorreiosError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/setup", response_model=CorreiosSetupResponse)
async def get_correios_setup(
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        return await CorreiosCwsService.get_setup_and_services(creds, session=session, company_id=company_id)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.get("/cep/{cep}", response_model=CorreiosCepResponse)
async def lookup_cep(
    cep: str,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        return await CorreiosCwsService.lookup_cep(creds, cep, session=session, company_id=company_id)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.get("/pedidos/buscar", response_model=CorreiosOrderLookupResponse)
async def lookup_erp_order(
    q: str = Query(..., min_length=1, description="Número do pedido ERP, SeuPedido, Integração ou Rastreio"),
    request: Request = None,  # type: ignore[assignment]
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    try:
        return await CorreiosCwsService.lookup_erp_order(creds, q)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.get("/prepostagens", response_model=CorreiosPrepostagemListResponse)
async def list_prepostagens(
    request: Request,
    status: Optional[str] = Query(default="PREPOSTADO"),
    codigo_objeto: Optional[str] = Query(default=None),
    eticket: Optional[str] = Query(default=None),
    logistica_reversa: Optional[str] = Query(default=None),
    page: int = Query(default=0, ge=0),
    size: int = Query(default=20, ge=1, le=50),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        return await CorreiosCwsService.list_prepostagens(
            creds,
            status=status,
            codigo_objeto=codigo_objeto,
            eticket=eticket,
            logistica_reversa=logistica_reversa,
            page=page,
            size=size,
            session=session,
            company_id=company_id,
        )
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.post("/prepostagens", response_model=CorreiosCreateResponse)
async def create_prepostagem(
    payload: CorreiosPrepostagemCreateRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    actor = await require_capability(request, session, "operations.manage", allow_any_active_team=True)
    created = await record_prepostagem_creation(payload, request, session, actor_id=actor["id"])
    await session.commit()
    return created


async def record_prepostagem_creation(
    payload: CorreiosPrepostagemCreateRequest,
    request: Request,
    session: AsyncSession,
    *,
    actor_id: str,
    source_client: str = "web",
) -> CorreiosCreateResponse:
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        created = await CorreiosCwsService.create_prepostagem(creds, payload, session=session, company_id=company_id)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)

    ctx = audit_request_context(request)
    record_audit_event(
        session,
        company_id=company_id,
        actor_type="agent" if source_client == "mcp" else "user",
        actor_id=actor_id,
        actor_name_snapshot=ctx["actor_name_snapshot"],
        action="correios.prepostagem_created",
        entity_type="correios_prepostagem",
        entity_id=created.id,
        entity_label_snapshot=created.codigo_objeto or created.eticket or created.id,
        changes={
            "codigo_servico": payload.codigo_servico,
            "logistica_reversa": payload.logistica_reversa,
            "codigo_objeto": created.codigo_objeto,
            "eticket": created.eticket,
            "destinatario": payload.destinatario.nome,
        },
        metadata={"route": "operacoes/correios"},
        source_client=source_client,
        request_id=ctx["request_id"],
        deployment_sha=ctx["deployment_sha"],
    )
    return created


@router.get("/prepostagens/rotulo/pdf")
async def download_rotulo_pdf(
    request: Request,
    codigo_objeto: Optional[str] = Query(default=None),
    id_prepostagem: Optional[str] = Query(default=None),
    tipo_rotulo: str = Query(default="P"),
    formato_rotulo: str = Query(default="ET"),
    layout_impressao: str = Query(default="PADRAO"),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        pdf_bytes, filename = await CorreiosCwsService.download_label_pdf(
            creds,
            codigo_objeto=codigo_objeto,
            id_prepostagem=id_prepostagem,
            tipo_rotulo=tipo_rotulo,
            formato_rotulo=formato_rotulo,
            layout_impressao=layout_impressao,
            session=session,
            company_id=company_id,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.get("/prepostagens/nota-fiscal/pdf")
async def download_nota_fiscal_pdf(
    request: Request,
    chave_nfe: Optional[str] = Query(default=None),
    numero_nota_fiscal: Optional[str] = Query(default=None),
    codigo_objeto: Optional[str] = Query(default=None),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    try:
        pdf_bytes, filename = await CorreiosCwsService.download_nota_fiscal_pdf(
            creds,
            chave_nfe=chave_nfe,
            numero_nota_fiscal=numero_nota_fiscal,
            codigo_objeto=codigo_objeto,
            session=session,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.get("/prepostagens/{prepostagem_id}/declaracao")
async def get_declaracao_conteudo(
    prepostagem_id: str,
    request: Request,
    tam_folha: str = Query(default="A4"),
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        html = await CorreiosCwsService.get_content_declaration_html(
            creds, prepostagem_id, tam_folha=tam_folha, session=session, company_id=company_id
        )
        return HTMLResponse(content=html)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.delete("/prepostagens/{prepostagem_id}")
async def cancel_prepostagem(
    prepostagem_id: str,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    actor = await require_capability(request, session, "operations.manage", allow_any_active_team=True)
    result = await record_prepostagem_cancellation(prepostagem_id, request, session, actor_id=actor["id"])
    await session.commit()
    return result


async def record_prepostagem_cancellation(
    prepostagem_id: str,
    request: Request,
    session: AsyncSession,
    *,
    actor_id: str,
    source_client: str = "web",
) -> dict:
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        res = await CorreiosCwsService.cancel_prepostagem(creds, prepostagem_id, session=session, company_id=company_id)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)

    ctx = audit_request_context(request)
    record_audit_event(
        session,
        company_id=company_id,
        actor_type="agent" if source_client == "mcp" else "user",
        actor_id=actor_id,
        actor_name_snapshot=ctx["actor_name_snapshot"],
        action="correios.prepostagem_cancelled",
        entity_type="correios_prepostagem",
        entity_id=prepostagem_id,
        entity_label_snapshot=prepostagem_id,
        changes={"resultado": res},
        metadata={"route": "operacoes/correios"},
        source_client=source_client,
        request_id=ctx["request_id"],
        deployment_sha=ctx["deployment_sha"],
    )
    return res


@router.get("/rastreio/{codigo_objeto}", response_model=CorreiosTrackingResponse)
async def track_objeto(
    codigo_objeto: str,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    creds = _resolve_erp_creds(request)
    company_id = request.state.company["id"]
    try:
        return await CorreiosCwsService.get_tracking(creds, codigo_objeto, session=session, company_id=company_id)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)


@router.get("/embalagens", response_model=List[CorreiosEmbalagemPreset])
async def list_embalagens(
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.view", allow_any_active_team=True)
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return await CorreiosCwsService.list_embalagens(session, company["id"])


@router.post("/embalagens", response_model=List[CorreiosEmbalagemPreset])
async def create_embalagem(
    payload: CorreiosEmbalagemPresetCreate,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.manage", allow_any_active_team=True)
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    return await CorreiosCwsService.create_embalagem(session, company["id"], payload)


@router.delete("/embalagens/{preset_id}", response_model=List[CorreiosEmbalagemPreset])
async def delete_embalagem(
    preset_id: str,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    await require_capability(request, session, "operations.manage", allow_any_active_team=True)
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or not company.get("id"):
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    try:
        return await CorreiosCwsService.delete_embalagem(session, company["id"], preset_id)
    except CorreiosError as exc:
        raise _handle_correios_error(exc)
