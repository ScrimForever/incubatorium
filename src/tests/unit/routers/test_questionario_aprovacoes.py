"""GET /questionario/aprovacoes: histórico de decisões com quem decidiu."""

import pytest

from src.domain.models.questionario import Questionario, StatusEnum
from src.routers.questionario import router

URL = "/questionario/aprovacoes"


async def _questionario(async_db, email: str) -> Questionario:
    questionario = Questionario(
        usuario_email=email,
        status_questionario=StatusEnum.aguardando_aprovacao,
        json_questionario={},
        criado_por=email,
    )
    async_db.add(questionario)
    await async_db.commit()
    return questionario


async def _decidir(cliente, questionario_id: int, status: str, justificativa=""):
    resposta = await cliente.put(
        f"/questionario/{questionario_id}",
        json={
            "status_questionario": status,
            "json_questionario": {
                "decisao": {"status": status, "justificativa": justificativa}
            },
        },
    )
    assert resposta.status_code == 200


@pytest.mark.asyncio
async def test_lista_decisoes_com_aprovador_e_filtra_por_questionario(
    async_db, criar_usuario, cliente_api
):
    c1 = await criar_usuario("consultor", "c1@example.com")
    c2 = await criar_usuario("consultor", "c2@example.com")
    q1 = await _questionario(async_db, "inc1@example.com")
    q2 = await _questionario(async_db, "inc2@example.com")
    cliente_c1 = await cliente_api([router], c1)
    await _decidir(cliente_c1, q1.id, "rejeitado", "Falta o canvas.")
    cliente_c2 = await cliente_api([router], c2)
    await _decidir(cliente_c2, q2.id, "aprovado")
    # Nova gravação sem mudar o status não é outra decisão.
    await _decidir(cliente_c2, q2.id, "aprovado")

    todas = (await cliente_c2.get(URL)).json()
    so_q1 = (await cliente_c2.get(URL, params={"questionario_id": q1.id})).json()

    assert [
        (
            a["questionario_id"],
            a["usuario_email"],
            a["aprovador_email"],
            a["status_questionario"],
            a["justificativa"],
        )
        for a in todas
    ] == [
        (q1.id, "inc1@example.com", "c1@example.com", "rejeitado", "Falta o canvas."),
        (q2.id, "inc2@example.com", "c2@example.com", "aprovado", None),
    ]
    assert all(a["decidido_em"] for a in todas)
    assert [a["questionario_id"] for a in so_q1] == [q1.id]


@pytest.mark.asyncio
@pytest.mark.parametrize("perfil", ["incubado", "colaborador"])
async def test_so_consultor_ou_admin_consulta(perfil, criar_usuario, cliente_api):
    cliente = await cliente_api([router], await criar_usuario(perfil))

    assert (await cliente.get(URL)).status_code == 403


@pytest.mark.asyncio
async def test_admin_consulta_lista_vazia(criar_usuario, cliente_api):
    cliente = await cliente_api([router], await criar_usuario("admin"))

    resposta = await cliente.get(URL)

    assert resposta.status_code == 200
    assert resposta.json() == []
