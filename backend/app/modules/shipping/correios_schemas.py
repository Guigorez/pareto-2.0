from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class CorreiosAddressSchema(BaseModel):
    cep: str = Field(..., min_length=8, max_length=12)
    logradouro: str = Field(..., min_length=1, max_length=50)
    numero: str = Field(..., min_length=1, max_length=6)
    complemento: Optional[str] = Field(default="", max_length=30)
    bairro: str = Field(..., min_length=1, max_length=30)
    cidade: str = Field(..., min_length=1, max_length=30)
    uf: str = Field(..., min_length=2, max_length=2)
    pais: Optional[str] = Field(default="Brasil", max_length=50)


class CorreiosPartySchema(BaseModel):
    nome: str = Field(..., min_length=3, max_length=50)
    cpf_cnpj: Optional[str] = Field(default="", max_length=18)
    documento_estrangeiro: Optional[str] = Field(default="", max_length=30)
    email: Optional[str] = Field(default="", max_length=255)
    ddd_telefone: Optional[str] = Field(default="", max_length=3)
    telefone: Optional[str] = Field(default="", max_length=10)
    ddd_celular: Optional[str] = Field(default="", max_length=3)
    celular: Optional[str] = Field(default="", max_length=10)
    obs: Optional[str] = Field(default="", max_length=100)
    endereco: CorreiosAddressSchema


class CorreiosContentItemSchema(BaseModel):
    conteudo: str = Field(..., min_length=1, max_length=60)
    quantidade: str = Field(default="1", min_length=1, max_length=6)
    valor: str = Field(..., min_length=1, max_length=16)


class CorreiosPrepostagemCreateRequest(BaseModel):
    logistica_reversa: bool = False
    codigo_servico: str = Field(..., min_length=4, max_length=8)
    remetente: CorreiosPartySchema
    destinatario: CorreiosPartySchema
    formato_objeto: Literal["1", "2", "3"] = "2"  # 1=Envelope, 2=Caixa/Pacote, 3=Cilindro/Rolo
    peso_gramas: int = Field(..., ge=1, le=30000)
    altura_cm: Optional[int] = Field(default=None, ge=0, le=200)
    largura_cm: Optional[int] = Field(default=None, ge=0, le=200)
    comprimento_cm: Optional[int] = Field(default=None, ge=0, le=200)
    diametro_cm: Optional[int] = Field(default=None, ge=0, le=200)
    solicitar_coleta: bool = False
    observacao: Optional[str] = Field(default="", max_length=50)
    rfid_objeto: Optional[str] = Field(default="", max_length=30)
    chave_nfe: Optional[str] = Field(default="", max_length=44)
    numero_nota_fiscal: Optional[str] = Field(default="", max_length=12)
    valor_declarado: Optional[float] = Field(default=0.0, ge=0)
    itens_declaracao_conteudo: List[CorreiosContentItemSchema] = Field(default_factory=list)
    ciente_objeto_nao_proibido: bool = True
    prazo_postagem: Optional[str] = Field(default=None, description="dd/MM/yyyy ou YYYY-MM-DD")
    data_validade_log_reversa: Optional[str] = Field(default=None, description="dd/MM/yyyy ou YYYY-MM-DD")
    codigo_objeto_ida: Optional[str] = Field(default=None, max_length=13)
    pedido_externo_origem: Optional[str] = Field(default=None, max_length=50)
    emite_dce: Literal["S", "N"] = "N"


class CorreiosServiceItem(BaseModel):
    codigo: str
    descricao: str
    segmento: str = ""
    is_reversa: bool = False


class CorreiosDefaultDimensions(BaseModel):
    peso_gramas: int = 1000
    comprimento_cm: int = 16
    largura_cm: int = 11
    altura_cm: int = 10
    diametro_cm: int = 0


class CorreiosSetupResponse(BaseModel):
    ambiente: str = "PRODUCAO"
    cnpj: str
    id_contrato: str
    cartao_postagem: str
    cep_origem: str
    remetente_padrao: CorreiosPartySchema
    reversa_destinatario_padrao: CorreiosPartySchema
    dimensoes_padrao: CorreiosDefaultDimensions
    servicos: List[CorreiosServiceItem] = Field(default_factory=list)


class CorreiosCepResponse(BaseModel):
    cep: str
    logradouro: str = ""
    complemento: str = ""
    bairro: str = ""
    cidade: str = ""
    uf: str = ""


class CorreiosOrderLookupResponse(BaseModel):
    pedido: str
    seupedido: str = ""
    codigo_rastreamento_atual: str = ""
    numero_nota_fiscal: str = ""
    chave_nfe: str = ""
    peso_gramas: Optional[int] = None
    altura_cm: Optional[int] = None
    largura_cm: Optional[int] = None
    comprimento_cm: Optional[int] = None
    valor_total: float = 0.0
    destinatario: CorreiosPartySchema
    itens_declaracao_conteudo: List[CorreiosContentItemSchema] = Field(default_factory=list)


class CorreiosPrepostagemItem(BaseModel):
    id: str
    codigo_objeto: str = ""
    eticket: str = ""
    codigo_servico: str = ""
    servico: str = ""
    status_atual: Optional[int] = None
    desc_status_atual: str = ""
    data_hora: str = ""
    prazo_postagem: str = ""
    logistica_reversa: str = "N"
    peso_informado: str = ""
    altura_informada: str = ""
    largura_informada: str = ""
    comprimento_informado: str = ""
    chave_nfe: str = ""
    numero_nota_fiscal: str = ""
    observacao: str = ""
    remetente_nome: str = ""
    remetente_cidade_uf: str = ""
    destinatario_nome: str = ""
    destinatario_cidade_uf: str = ""
    itens_declaracao_conteudo: List[dict] = Field(default_factory=list)


class CorreiosPrepostagemListResponse(BaseModel):
    itens: List[CorreiosPrepostagemItem] = Field(default_factory=list)
    has_next: bool = False
    page: int = 0
    size: int = 20


class CorreiosCreateResponse(BaseModel):
    id: str
    codigo_objeto: str = ""
    eticket: str = ""
    prazo_postagem: str = ""
    codigo_servico: str = ""
    servico: str = ""
    raw: dict = Field(default_factory=dict)


class CorreiosTrackingEvent(BaseModel):
    codigo: str = ""
    tipo: str = ""
    descricao: str = ""
    detalhe: str = ""
    dt_hr_criado: str = ""
    unidade_local: str = ""
    unidade_uf: str = ""


class CorreiosTrackingResponse(BaseModel):
    codigo_objeto: str
    categoria: str = ""
    dt_prevista: str = ""
    peso: Optional[float] = None
    eventos: List[CorreiosTrackingEvent] = Field(default_factory=list)


class CorreiosEmbalagemPreset(BaseModel):
    id: str = Field(..., min_length=1, max_length=60)
    nome: str = Field(..., min_length=1, max_length=60)
    formato_objeto: Literal["1", "2", "3"] = "2"
    altura_cm: int = Field(default=0, ge=0, le=200)
    largura_cm: int = Field(default=0, ge=0, le=200)
    comprimento_cm: int = Field(default=0, ge=0, le=200)
    diametro_cm: int = Field(default=0, ge=0, le=200)
    peso_gramas: int = Field(..., ge=1, le=30000)
    valor_padrao: Optional[float] = Field(default=None, ge=0)


class CorreiosEmbalagemPresetCreate(BaseModel):
    nome: str = Field(..., min_length=1, max_length=60)
    formato_objeto: Literal["1", "2", "3"] = "2"
    altura_cm: int = Field(default=0, ge=0, le=200)
    largura_cm: int = Field(default=0, ge=0, le=200)
    comprimento_cm: int = Field(default=0, ge=0, le=200)
    diametro_cm: int = Field(default=0, ge=0, le=200)
    peso_gramas: int = Field(..., ge=1, le=30000)
    valor_padrao: Optional[float] = Field(default=None, ge=0)
