from sqlalchemy import select
from src.domain.models.monitoramento import Monitoramento
from src.repository.base import Repositorio


class MonitoramentoRepository(Repositorio):
    async def buscar(self, email: str) -> Monitoramento | None:
        resultado = await self.db.execute(
            select(Monitoramento).where(Monitoramento.usuario_email == email)
        )
        return resultado.scalars().first()

    async def buscar_por_id(self, monitoramento_id: int) -> Monitoramento | None:
        resultado = await self.db.execute(
            select(Monitoramento).where(Monitoramento.id == monitoramento_id)
        )
        return resultado.scalars().first()

    async def buscar_para_atualizar(self, email: str) -> Monitoramento | None:
        """Bloqueia a linha até o fim da transação (`FOR UPDATE`)."""
        resultado = await self.db.execute(
            select(Monitoramento)
            .where(Monitoramento.usuario_email == email)
            .with_for_update()
        )
        return resultado.scalar_one_or_none()

    async def buscar_por_id_para_atualizar(
        self, monitoramento_id: int
    ) -> Monitoramento | None:
        resultado = await self.db.execute(
            select(Monitoramento)
            .where(Monitoramento.id == monitoramento_id)
            .with_for_update()
        )
        return resultado.scalar_one_or_none()

    async def listar_todos(self) -> list[Monitoramento]:
        resultado = await self.db.execute(
            select(Monitoramento).order_by(Monitoramento.id)
        )
        return list(resultado.scalars().all())

    async def criar(self, monitoramento: Monitoramento) -> Monitoramento:
        self.db.add(monitoramento)
        await self.salvar()
        await self.db.refresh(monitoramento)
        return monitoramento
