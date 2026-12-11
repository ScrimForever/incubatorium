"""Rede de segurança: congela as rotas públicas (path, método) da API."""

from src.startapp import app

ROTAS_CONGELADAS = {
    ("/arquivos/questionario/download/{aba}/{todos}", "POST"),
    ("/arquivos/questionario/nome-arquivo/{aba}", "GET"),
    ("/arquivos/questionario/{aba}", "DELETE"),
    ("/arquivos/questionario/{aba}", "POST"),
    ("/auth/forgot-password", "POST"),
    ("/auth/jwt/login", "POST"),
    ("/auth/jwt/logout", "POST"),
    ("/auth/register", "POST"),
    ("/auth/request-verify-token", "POST"),
    ("/auth/reset-password", "POST"),
    ("/auth/verify", "POST"),
    ("/authenticated-route", "GET"),
    ("/avaliadores", "GET"),
    ("/consultorias/agenda", "POST"),
    ("/consultorias/agenda/minha", "GET"),
    ("/consultorias/horarios", "GET"),
    ("/consultorias/horarios/{horario_id}", "DELETE"),
    ("/consultorias/horarios/{horario_id}", "PATCH"),
    ("/consultorias/horarios/{horario_id}/reservar", "POST"),
    ("/consultorias/horarios/{horario_id}/reserva", "DELETE"),
    ("/consultorias/janelas/cancelar", "POST"),
    ("/consultorias/janelas/{janela_id}", "DELETE"),
    ("/consultorias/janelas/{janela_id}", "PATCH"),
    ("/consultorias/minhas", "GET"),
    ("/questionario", "GET"),
    ("/questionario-selecionado-avaliadores", "POST"),
    ("/questionario", "POST"),
    ("/questionario", "PUT"),
    ("/questionario/todos", "GET"),
    ("/questionario/aprovacoes", "GET"),
    ("/questionario/{questionario_id}", "PUT"),
    ("/questionario/{questionario_id}", "GET"),
    ("/monitoramento", "POST"),
    ("/monitoramento", "GET"),
    ("/monitoramento", "PUT"),
    ("/monitoramento/{monitoramento_id}", "PUT"),
    ("/monitoramento/todos", "GET"),
    ("/monitoramento/{monitoramento_id}", "GET"),
    ("/reenviar_codigo/{email}", "POST"),
    ("/users/me", "GET"),
    ("/users/me", "PATCH"),
    ("/users/{id}", "DELETE"),
    ("/users/{id}", "GET"),
    ("/users/{id}", "PATCH"),
    ("/usuarios", "GET"),
    ("/usuarios/todos", "GET"),
    ("/auditoria/acessos", "GET"),
    ("/relatorios/acessos-falha", "GET"),
    ("/relatorios/acessos-sucesso", "GET"),
    ("/relatorios/questionario/{questionario_id}", "GET"),
    ("/usuarios/{email}", "PATCH"),
    ("/usuarios", "POST"),
    ("/usuarios/{email}/plano", "GET"),
    ("/usuarios/{email}/situacao", "PATCH"),
    ("/validar_email/{email}/{code}", "GET"),
}


async def test_rotas_publicas_nao_mudaram():
    async with app.router.lifespan_context(app):
        paths = app.openapi()["paths"]
    atuais = {(p, m.upper()) for p, d in paths.items() for m in d}
    assert atuais == ROTAS_CONGELADAS
