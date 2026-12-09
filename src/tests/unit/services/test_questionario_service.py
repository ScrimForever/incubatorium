import pytest
from pydantic import ValidationError
from sqlalchemy import select

from src.domain.models.questionario import (
    AcaoAvaliadorEnum,
    Questionario,
    QuestionarioAvaliador,
    QuestionarioAvaliadorHistorico,
    QuestionarioHistorico,
    StatusEnum,
)
from src.domain.schemas.questionario_schema import QuestionarioInputSchema
from src.repository.questionario import QuestionarioRepository
from src.services.questionario.questionario_service import QuestionarioService
from src.shared.exceptions import ConflitoError, NaoEncontradoError


@pytest.fixture
async def user_with_email(criar_usuario, sample_email):
    return await criar_usuario("incubado", sample_email)


@pytest.fixture
def service(async_db):
    return QuestionarioService(QuestionarioRepository(async_db))


class TestCriar:
    @pytest.mark.asyncio
    async def test_grava_o_json_como_enviado(self, service, user_with_email):
        json = {"2": {"business_canvas": "x", "nota": {"valor": 5}, "arquivos": []}}
        entrada = QuestionarioInputSchema(
            status_questionario=StatusEnum.pendente, json_questionario=json
        )

        questionario = await service.criar(user_with_email, entrada)

        assert questionario.id is not None
        assert questionario.json_questionario == json
        assert questionario.usuario_email == user_with_email.email
        assert questionario.criado_por == user_with_email.email

    @pytest.mark.asyncio
    async def test_criar_grava_historico_inicial(
        self, async_db, service, user_with_email
    ):
        questionario = await service.criar(
            user_with_email,
            QuestionarioInputSchema(status_questionario=StatusEnum.iniciado),
        )

        [historico] = (
            (await async_db.execute(select(QuestionarioHistorico))).scalars().all()
        )
        assert historico.questionario_id == questionario.id
        assert historico.usuario_email == user_with_email.email
        assert historico.status_questionario == StatusEnum.iniciado

    @pytest.mark.asyncio
    async def test_criar_duas_vezes_da_conflito(self, service, user_with_email):
        entrada = QuestionarioInputSchema(status_questionario=StatusEnum.pendente)
        await service.criar(user_with_email, entrada)

        with pytest.raises(ConflitoError) as erro:
            await service.criar(user_with_email, entrada)
        assert erro.value.mensagem == (
            "Questionario já existe. Não é possível criar um novo questionario."
        )

    @pytest.mark.asyncio
    async def test_questionario_existente_da_conflito(
        self, async_db, service, user_with_email, sample_email
    ):
        async_db.add(
            Questionario(
                usuario_email=sample_email,
                status_questionario=StatusEnum.iniciado,
                json_questionario={},
                criado_por=sample_email,
            )
        )
        await async_db.commit()

        with pytest.raises(ConflitoError):
            await service.criar(
                user_with_email,
                QuestionarioInputSchema(status_questionario=StatusEnum.pendente),
            )


class TestBuscar:
    @pytest.mark.asyncio
    async def test_devolve_o_questionario_do_usuario(
        self, async_db, service, user_with_email, sample_email
    ):
        async_db.add(
            Questionario(
                usuario_email=sample_email,
                status_questionario=StatusEnum.iniciado,
                json_questionario={},
                criado_por=sample_email,
            )
        )
        await async_db.commit()

        encontrado = await service.buscar(user_with_email)

        assert encontrado.usuario_email == sample_email

    @pytest.mark.asyncio
    async def test_sem_questionario_levanta_nao_encontrado(
        self, service, user_with_email
    ):
        with pytest.raises(NaoEncontradoError):
            await service.buscar(user_with_email)

    @pytest.mark.asyncio
    async def test_listar_avaliados_por_usa_o_usuario_da_requisicao(
        self, async_db, service, criar_usuario
    ):
        avaliador = await criar_usuario("consultor", "av@x.com")
        questionario = Questionario(
            usuario_email="ana@x.com",
            status_questionario=StatusEnum.iniciado,
            json_questionario={},
            criado_por="ana@x.com",
            avaliado_admin=True,
        )
        async_db.add(questionario)
        await async_db.commit()
        async_db.add(
            QuestionarioAvaliador(
                questionario_id=questionario.id,
                avaliador_email=avaliador.email,
                criado_por="adm",
            )
        )
        await async_db.commit()

        listados = await service.listar_para(avaliador)

        assert [q.usuario_email for q in listados] == ["ana@x.com"]


class TestAtualizar:
    @pytest.mark.asyncio
    async def test_sem_questionario_da_nao_encontrado(self, service, user_with_email):
        with pytest.raises(NaoEncontradoError) as erro:
            await service.atualizar(
                user_with_email,
                QuestionarioInputSchema(status_questionario=StatusEnum.pendente),
            )
        assert erro.value.mensagem == "Questionário não encontrado."

    @pytest.mark.asyncio
    async def test_grava_json_status_autor_e_historico(
        self, async_db, service, user_with_email, sample_email
    ):
        async_db.add(
            Questionario(
                usuario_email=sample_email,
                status_questionario=StatusEnum.iniciado,
                json_questionario={},
                criado_por=sample_email,
            )
        )
        await async_db.commit()
        json = {"2": {"business_canvas": "Canvas"}}

        atualizado = await service.atualizar(
            user_with_email,
            QuestionarioInputSchema(
                status_questionario=StatusEnum.pendente, json_questionario=json
            ),
        )

        assert atualizado.json_questionario == json
        assert atualizado.status_questionario == StatusEnum.pendente
        assert atualizado.atualizado_por == sample_email
        assert atualizado.atualizado_em is not None
        [historico] = (
            (await async_db.execute(select(QuestionarioHistorico))).scalars().all()
        )
        assert historico.questionario_id == atualizado.id
        assert historico.json_questionario == json
        assert historico.status_questionario == StatusEnum.pendente

    @pytest.mark.asyncio
    async def test_sem_json_so_muda_status_e_nao_grava_historico(
        self, async_db, service, user_with_email, sample_email
    ):
        async_db.add(
            Questionario(
                usuario_email=sample_email,
                status_questionario=StatusEnum.iniciado,
                json_questionario={"1": "a"},
                criado_por=sample_email,
            )
        )
        await async_db.commit()

        atualizado = await service.atualizar(
            user_with_email,
            QuestionarioInputSchema(status_questionario=StatusEnum.pendente),
        )

        assert atualizado.json_questionario == {"1": "a"}
        assert atualizado.status_questionario == StatusEnum.pendente
        assert (
            await async_db.execute(select(QuestionarioHistorico))
        ).scalars().all() == []


class TestAtualizarPorAvaliador:
    @pytest.mark.asyncio
    async def test_cada_gravacao_entra_no_historico_do_avaliador(
        self, async_db, service, criar_usuario, sample_email
    ):
        consultor = await criar_usuario("consultor", "av@x.com")
        questionario = Questionario(
            usuario_email=sample_email,
            status_questionario=StatusEnum.pendente,
            json_questionario={"1": "a"},
            criado_por=sample_email,
        )
        async_db.add(questionario)
        await async_db.commit()
        json = {"2": {"nota": {"valor": 4}}}

        await service.atualizar_por_id(
            consultor,
            questionario.id,
            QuestionarioInputSchema(
                status_questionario=StatusEnum.pendente, json_questionario=json
            ),
        )
        await service.atualizar_por_id(
            consultor,
            questionario.id,
            QuestionarioInputSchema(status_questionario=StatusEnum.aprovado),
        )

        historico = (
            (
                await async_db.execute(
                    select(QuestionarioAvaliadorHistorico).order_by(
                        QuestionarioAvaliadorHistorico.id
                    )
                )
            )
            .scalars()
            .all()
        )
        assert [
            (h.avaliador_email, h.acao, h.json_questionario, h.status_questionario)
            for h in historico
        ] == [
            ("av@x.com", AcaoAvaliadorEnum.avaliacao, json, StatusEnum.pendente),
            ("av@x.com", AcaoAvaliadorEnum.decisao, json, StatusEnum.aprovado),
        ]
        assert {h.criado_por for h in historico} == {"av@x.com"}

    @pytest.mark.asyncio
    async def test_salvar_ja_aprovado_e_avaliacao_nao_nova_decisao(
        self, async_db, service, criar_usuario, sample_email
    ):
        consultor = await criar_usuario("consultor", "av@x.com")
        questionario = Questionario(
            usuario_email=sample_email,
            status_questionario=StatusEnum.aprovado,
            json_questionario={},
            criado_por=sample_email,
        )
        async_db.add(questionario)
        await async_db.commit()

        await service.atualizar_por_id(
            consultor,
            questionario.id,
            QuestionarioInputSchema(status_questionario=StatusEnum.aprovado),
        )

        [historico] = (
            (await async_db.execute(select(QuestionarioAvaliadorHistorico)))
            .scalars()
            .all()
        )
        assert historico.acao == AcaoAvaliadorEnum.avaliacao

    @pytest.mark.asyncio
    async def test_questionario_inexistente_nao_grava_historico(
        self, async_db, service, criar_usuario
    ):
        consultor = await criar_usuario("consultor", "av@x.com")

        with pytest.raises(NaoEncontradoError):
            await service.atualizar_por_id(
                consultor,
                999999,
                QuestionarioInputSchema(status_questionario=StatusEnum.pendente),
            )
        assert (
            await async_db.execute(select(QuestionarioAvaliadorHistorico))
        ).scalars().all() == []


class TestNotas:
    @pytest.mark.parametrize(
        "nota", [0, 6, -1, 2.5, "3", True, {"valor": 9}, {"valor": "x"}]
    )
    def test_nota_fora_de_1_a_5_e_recusada(self, nota):
        with pytest.raises(ValidationError):
            QuestionarioInputSchema(
                status_questionario=StatusEnum.pendente,
                json_questionario={"2": {"dados": [{"nota": nota}]}},
            )

    @pytest.mark.parametrize("nota", [None, 1, 5, {"valor": None}, {"valor": 3}])
    def test_nota_valida_ou_nula_e_aceita(self, nota):
        entrada = QuestionarioInputSchema(
            status_questionario=StatusEnum.pendente,
            json_questionario={"2": {"nota": nota}},
        )

        assert entrada.json_questionario["2"]["nota"] == nota
