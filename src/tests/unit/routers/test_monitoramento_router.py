"""Rotas de monitoramento: espelho do questionário, restritas ao admin."""

import pytest

from src.routers.monitoramento import router as router_monitoramento

PAYLOAD = {
    "status_monitoramento": "iniciado",
    "json_monitoramento": {"pergunta_1": "resposta_1"},
}


@pytest.fixture
async def admin_cliente(criar_usuario, cliente_api):
    admin = await criar_usuario("admin")
    return admin, await cliente_api([router_monitoramento], admin)


@pytest.mark.asyncio
@pytest.mark.parametrize("perfil", ["incubado", "colaborador", "consultor"])
@pytest.mark.parametrize(
    ("metodo", "rota", "corpo"),
    [
        ("post", "/monitoramento", PAYLOAD),
        ("get", "/monitoramento", None),
        ("put", "/monitoramento", PAYLOAD),
        ("put", "/monitoramento/1", PAYLOAD),
        ("get", "/monitoramento/todos", None),
        ("get", "/monitoramento/1", None),
    ],
)
async def test_rotas_negam_quem_nao_e_admin(
    criar_usuario, cliente_api, perfil, metodo, rota, corpo
):
    usuario = await criar_usuario(perfil)
    cliente = await cliente_api([router_monitoramento], usuario)

    kwargs = {"json": corpo} if corpo is not None else {}
    resposta = await cliente.request(metodo.upper(), rota, **kwargs)

    assert resposta.status_code == 403


@pytest.mark.asyncio
async def test_admin_cria_busca_e_atualiza(admin_cliente):
    admin, cliente = admin_cliente

    criado = await cliente.post("/monitoramento", json=PAYLOAD)
    assert criado.status_code == 200
    corpo = criado.json()
    assert corpo["status_monitoramento"] == "iniciado"
    assert corpo["json_monitoramento"] == {"pergunta_1": "resposta_1"}
    assert corpo["criado_por"] == admin.email

    assert (await cliente.get("/monitoramento")).json()["id"] == corpo["id"]

    atualizado = await cliente.put(
        "/monitoramento",
        json={"status_monitoramento": "pendente", "json_monitoramento": {"a": 1}},
    )
    assert atualizado.status_code == 200
    assert atualizado.json()["status_monitoramento"] == "pendente"
    assert atualizado.json()["json_monitoramento"] == {"a": 1}


@pytest.mark.asyncio
async def test_criar_duas_vezes_da_409(admin_cliente):
    _, cliente = admin_cliente

    await cliente.post("/monitoramento", json=PAYLOAD)

    assert (await cliente.post("/monitoramento", json=PAYLOAD)).status_code == 409


@pytest.mark.asyncio
async def test_sem_monitoramento_da_404(admin_cliente):
    _, cliente = admin_cliente

    assert (await cliente.get("/monitoramento")).status_code == 404
    assert (await cliente.put("/monitoramento", json=PAYLOAD)).status_code == 404
    assert (await cliente.get("/monitoramento/999")).status_code == 404
    assert (await cliente.put("/monitoramento/999", json=PAYLOAD)).status_code == 404


@pytest.mark.asyncio
async def test_por_id_e_todos(admin_cliente):
    _, cliente = admin_cliente
    criado = (await cliente.post("/monitoramento", json=PAYLOAD)).json()

    por_id = await cliente.get(f"/monitoramento/{criado['id']}")
    assert por_id.json()["id"] == criado["id"]

    # Sem `json_monitoramento` no corpo, o JSON gravado é mantido.
    atualizado = await cliente.put(
        f"/monitoramento/{criado['id']}", json={"status_monitoramento": "aprovado"}
    )
    assert atualizado.json()["status_monitoramento"] == "aprovado"
    assert atualizado.json()["json_monitoramento"] == PAYLOAD["json_monitoramento"]

    todos = await cliente.get("/monitoramento/todos")
    assert [m["id"] for m in todos.json()] == [criado["id"]]


@pytest.mark.asyncio
async def test_nota_fora_de_1_a_5_da_422(admin_cliente):
    _, cliente = admin_cliente

    resposta = await cliente.post(
        "/monitoramento",
        json={"status_monitoramento": "iniciado", "json_monitoramento": {"nota": 9}},
    )

    assert resposta.status_code == 422
