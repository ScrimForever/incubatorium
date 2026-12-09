from fastapi import APIRouter, Depends

from src.domain.models.usuario import User
from src.domain.schemas.questionario_schema import (
    AprovacaoOutputSchema,
    QuestionarioInputSchema,
    QuestionarioOutputSchema,
)
from src.logger import logger
from src.routers.dependencias import get_questionario_service
from src.services.questionario.questionario_service import QuestionarioService
from src.shared.permissoes import (
    avaliador_questionario,
    editor_questionario,
    editor_questionario_de_incubado,
)

router = APIRouter(prefix="/questionario", tags=["questionario"])


@router.post("", response_model=QuestionarioOutputSchema)
async def inserir_questionario(
    questionario: QuestionarioInputSchema,
    user: User = Depends(editor_questionario),
    service: QuestionarioService = Depends(get_questionario_service),
):
    logger.info(f"Gravando novo questionário para usuário: {user.email}")
    gravado = await service.criar(user, questionario)
    logger.success(f"Questionario gravado com sucesso para usuário: {user.email}")
    return gravado


@router.get("", response_model=QuestionarioOutputSchema)
async def buscar_questionario(
    user: User = Depends(editor_questionario),
    service: QuestionarioService = Depends(get_questionario_service),
):
    return await service.buscar(user)


@router.put("", response_model=QuestionarioOutputSchema)
async def atualizar_questionario(
    questionario: QuestionarioInputSchema,
    user: User = Depends(editor_questionario),
    service: QuestionarioService = Depends(get_questionario_service),
):
    return await service.atualizar(user, questionario)


@router.put("/{questionario_id}", response_model=QuestionarioOutputSchema)
async def atualizar_questionario_de_incubado(
    questionario_id: int,
    questionario: QuestionarioInputSchema,
    user: User = Depends(editor_questionario_de_incubado),
    service: QuestionarioService = Depends(get_questionario_service),
):
    """Consultor edita o questionário (por id) de um incubado, assinando a atualização."""
    return await service.atualizar_por_id(user, questionario_id, questionario)


@router.get("/todos")
async def buscar_todos_questionarios(
    user: User = Depends(avaliador_questionario),
    service: QuestionarioService = Depends(get_questionario_service),
):
    """Admin: todos os questionários. Avaliador: os avaliados pelo admin em que foi selecionado."""
    return await service.listar_para(user)


@router.get("/aprovacoes", response_model=list[AprovacaoOutputSchema])
async def historico_de_aprovacoes(
    questionario_id: int | None = None,
    user: User = Depends(editor_questionario_de_incubado),
    service: QuestionarioService = Depends(get_questionario_service),
):
    """Consultor (ou admin): aprovações e devoluções, com quem decidiu.

    Sem `questionario_id`, lista as de todos os questionários."""
    return await service.listar_aprovacoes(questionario_id)


@router.get("/{questionario_id}", response_model=QuestionarioOutputSchema)
async def buscar_questionario_por_id(
    questionario_id: int,
    user: User = Depends(editor_questionario_de_incubado),
    service: QuestionarioService = Depends(get_questionario_service),
):
    """Consultor (ou admin) consulta um questionário pelo id."""
    return await service.buscar_por_id(questionario_id)
