from datetime import UTC, datetime

from src.domain.models.monitoramento import Monitoramento
from src.domain.models.usuario import User
from src.domain.schemas.monitoramento_schema import MonitoramentoInputSchema
from src.logger import logger
from src.repository.monitoramento import MonitoramentoRepository
from src.shared.exceptions import ConflitoError, NaoEncontradoError


class MonitoramentoService:
    def __init__(self, repository: MonitoramentoRepository):
        self.repository = repository

    async def buscar(self, user: User) -> Monitoramento:
        return _existente(await self.repository.buscar(user.email))

    async def buscar_por_id(self, monitoramento_id: int) -> Monitoramento:
        return _existente(await self.repository.buscar_por_id(monitoramento_id))

    async def listar_todos(self) -> list[Monitoramento]:
        return await self.repository.listar_todos()

    async def criar(
        self, user: User, entrada: MonitoramentoInputSchema
    ) -> Monitoramento:
        """Grava o primeiro monitoramento do usuário (409 se ele já existir)."""
        if await self.repository.buscar(user.email) is not None:
            logger.warning(f"Monitoramento existe para usuário: {user.email}")
            raise ConflitoError(
                "Monitoramento já existe. Não é possível criar um novo monitoramento."
            )
        return await self.repository.criar(
            Monitoramento(
                **entrada.model_dump(),
                usuario_email=user.email,
                criado_por=user.email,
            )
        )

    async def atualizar(
        self, user: User, entrada: MonitoramentoInputSchema
    ) -> Monitoramento:
        monitoramento = await self.repository.buscar_para_atualizar(user.email)
        return await self._gravar(monitoramento, user, entrada)

    async def atualizar_por_id(
        self, autor: User, monitoramento_id: int, entrada: MonitoramentoInputSchema
    ) -> Monitoramento:
        monitoramento = await self.repository.buscar_por_id_para_atualizar(
            monitoramento_id
        )
        return await self._gravar(monitoramento, autor, entrada)

    async def _gravar(
        self,
        monitoramento: Monitoramento | None,
        autor: User,
        entrada: MonitoramentoInputSchema,
    ) -> Monitoramento:
        """Só `json_monitoramento`, `status_monitoramento` e a assinatura da
        atualização mudam; `usuario_email`, `criado_por` e `criado_em` nunca."""
        monitoramento = _existente(monitoramento)
        if "json_monitoramento" in entrada.model_fields_set:
            monitoramento.json_monitoramento = entrada.json_monitoramento
        monitoramento.status_monitoramento = entrada.status_monitoramento
        monitoramento.atualizado_por = autor.email
        monitoramento.atualizado_em = datetime.now(UTC)
        await self.repository.salvar()
        return monitoramento


def _existente(monitoramento: Monitoramento | None) -> Monitoramento:
    if monitoramento is None:
        raise NaoEncontradoError("Monitoramento não encontrado.")
    return monitoramento
