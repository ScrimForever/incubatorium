"""Monitoramento: mesmas rotas do questionário, todas restritas ao admin."""

from fastapi import APIRouter, Depends

from src.domain.models.usuario import User
from src.domain.schemas.monitoramento_schema import (
    MonitoramentoInputSchema,
    MonitoramentoOutputSchema,
)
from src.logger import logger
from src.routers.dependencias import get_monitoramento_service
from src.services.monitoramento.monitoramento_service import MonitoramentoService
from src.shared.permissoes import somente_admin

router = APIRouter(prefix="/monitoramento", tags=["monitoramento"])


@router.post("", response_model=MonitoramentoOutputSchema)
async def inserir_monitoramento(
    monitoramento: MonitoramentoInputSchema,
    user: User = Depends(somente_admin),
    service: MonitoramentoService = Depends(get_monitoramento_service),
):
    logger.info(f"Gravando novo monitoramento para usuário: {user.email}")
    gravado = await service.criar(user, monitoramento)
    logger.success(f"Monitoramento gravado com sucesso para usuário: {user.email}")
    return gravado


@router.get("", response_model=MonitoramentoOutputSchema)
async def buscar_monitoramento(
    user: User = Depends(somente_admin),
    service: MonitoramentoService = Depends(get_monitoramento_service),
):
    return await service.buscar(user)


@router.put("", response_model=MonitoramentoOutputSchema)
async def atualizar_monitoramento(
    monitoramento: MonitoramentoInputSchema,
    user: User = Depends(somente_admin),
    service: MonitoramentoService = Depends(get_monitoramento_service),
):
    return await service.atualizar(user, monitoramento)


@router.put("/{monitoramento_id}", response_model=MonitoramentoOutputSchema)
async def atualizar_monitoramento_por_id(
    monitoramento_id: int,
    monitoramento: MonitoramentoInputSchema,
    user: User = Depends(somente_admin),
    service: MonitoramentoService = Depends(get_monitoramento_service),
):
    return await service.atualizar_por_id(user, monitoramento_id, monitoramento)


@router.get("/todos", response_model=list[MonitoramentoOutputSchema])
async def buscar_todos_monitoramentos(
    user: User = Depends(somente_admin),
    service: MonitoramentoService = Depends(get_monitoramento_service),
):
    return await service.listar_todos()


@router.get("/{monitoramento_id}", response_model=MonitoramentoOutputSchema)
async def buscar_monitoramento_por_id(
    monitoramento_id: int,
    user: User = Depends(somente_admin),
    service: MonitoramentoService = Depends(get_monitoramento_service),
):
    return await service.buscar_por_id(monitoramento_id)
