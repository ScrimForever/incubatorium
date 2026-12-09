from sqlalchemy import delete, select
from src.domain.models.questionario import (
    AcaoAvaliadorEnum,
    Questionario,
    QuestionarioAvaliador,
    QuestionarioAvaliadorHistorico,
    QuestionarioHistorico,
)
from src.repository.base import Repositorio


class QuestionarioRepository(Repositorio):
    async def buscar(self, email: str) -> Questionario | None:
        resultado = await self.db.execute(
            select(Questionario).where(Questionario.usuario_email == email)
        )
        return resultado.scalars().first()

    async def buscar_por_id(self, questionario_id: int) -> Questionario | None:
        resultado = await self.db.execute(
            select(Questionario).where(Questionario.id == questionario_id)
        )
        return resultado.scalars().first()

    async def buscar_para_atualizar(self, email: str) -> Questionario | None:
        """Bloqueia a linha até o fim da transação, para o `PUT` não sobrescrever
        uma nota gravada no mesmo instante pelo consultor (que também lê com `FOR UPDATE`)."""
        resultado = await self.db.execute(
            select(Questionario)
            .where(Questionario.usuario_email == email)
            .with_for_update()
        )
        return resultado.scalar_one_or_none()

    async def buscar_por_id_para_atualizar(
        self, questionario_id: int
    ) -> Questionario | None:
        """Como `buscar_para_atualizar`, mas localizando pelo id (edição pelo consultor)."""
        resultado = await self.db.execute(
            select(Questionario)
            .where(Questionario.id == questionario_id)
            .with_for_update()
        )
        return resultado.scalar_one_or_none()

    async def listar_todos(self) -> list[Questionario]:
        resultado = await self.db.execute(
            select(Questionario).order_by(Questionario.id)
        )
        return list(resultado.scalars().all())

    async def listar_avaliados_por(self, email: str) -> list[Questionario]:
        """Questionários já avaliados pelo admin em que `email` foi selecionado."""
        resultado = await self.db.execute(
            select(Questionario)
            .join(
                QuestionarioAvaliador,
                QuestionarioAvaliador.questionario_id == Questionario.id,
            )
            .where(
                QuestionarioAvaliador.avaliador_email == email,
                Questionario.avaliado_admin.is_(True),
            )
            .order_by(Questionario.id)
        )
        return list(resultado.scalars().all())

    async def criar(self, questionario: Questionario) -> Questionario:
        """Grava o questionário e o primeiro registro do histórico na mesma transação."""
        self.db.add(questionario)
        await self.db.flush()
        self.adicionar_historico(
            QuestionarioHistorico(
                questionario_id=questionario.id,
                usuario_email=questionario.usuario_email,
                json_questionario=questionario.json_questionario,
                status_questionario=questionario.status_questionario,
            )
        )
        await self.salvar()
        await self.db.refresh(questionario)
        return questionario

    def adicionar_historico(
        self, historico: QuestionarioHistorico | QuestionarioAvaliadorHistorico
    ) -> None:
        """Inclui o registro na transação corrente (gravado no próximo `salvar()`)."""
        self.db.add(historico)

    async def substituir_avaliadores(
        self, questionario: Questionario, emails: list[str], autor: str
    ) -> None:
        """Troca a seleção de avaliadores pela lista e marca o questionário como avaliado.

        Quem continua selecionado é mantido; cada entrada e saída vai para o histórico."""
        questionario.avaliado_admin = True
        atuais = set(
            (
                await self.db.execute(
                    select(QuestionarioAvaliador.avaliador_email).where(
                        QuestionarioAvaliador.questionario_id == questionario.id
                    )
                )
            ).scalars()
        )
        removidos = sorted(atuais.difference(emails))
        adicionados = [email for email in emails if email not in atuais]
        if removidos:
            await self.db.execute(
                delete(QuestionarioAvaliador).where(
                    QuestionarioAvaliador.questionario_id == questionario.id,
                    QuestionarioAvaliador.avaliador_email.in_(removidos),
                )
            )
        self.db.add_all(
            QuestionarioAvaliador(
                questionario_id=questionario.id,
                avaliador_email=email,
                criado_por=autor,
            )
            for email in adicionados
        )
        self.db.add_all(
            QuestionarioAvaliadorHistorico(
                questionario_id=questionario.id,
                avaliador_email=email,
                acao=acao,
                criado_por=autor,
            )
            for acao, lista in (
                (AcaoAvaliadorEnum.removido, removidos),
                (AcaoAvaliadorEnum.adicionado, adicionados),
            )
            for email in lista
        )
        await self.salvar()

    async def listar_decisoes(
        self, questionario_id: int | None = None
    ) -> list[tuple[QuestionarioAvaliadorHistorico, str]]:
        """Decisões do histórico de avaliadores, com o e-mail do dono do questionário."""
        consulta = (
            select(QuestionarioAvaliadorHistorico, Questionario.usuario_email)
            .join(
                Questionario,
                Questionario.id == QuestionarioAvaliadorHistorico.questionario_id,
            )
            .where(QuestionarioAvaliadorHistorico.acao == AcaoAvaliadorEnum.decisao)
            .order_by(QuestionarioAvaliadorHistorico.id)
        )
        if questionario_id is not None:
            consulta = consulta.where(
                QuestionarioAvaliadorHistorico.questionario_id == questionario_id
            )
        return [tuple(linha) for linha in (await self.db.execute(consulta)).all()]
