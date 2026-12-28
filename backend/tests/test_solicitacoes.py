from datetime import date

from tests.conftest import auth_headers


def _criar_solicitacao_com_item(client, headers, periodo_id, produto_id):
    hoje = date.today()
    r = client.post(
        "/api/solicitacoes",
        json={"mes": hoje.month, "ano": hoje.year, "periodo_id": periodo_id},
        headers=headers,
    )
    assert r.status_code == 201, r.text
    sol = r.json()

    r_item = client.post(
        f"/api/solicitacoes/{sol['id']}/itens",
        json={"produto_id": produto_id, "quantidade_solicitada": 5, "observacao": "teste"},
        headers=headers,
    )
    assert r_item.status_code == 201, r_item.text
    return sol


def test_criar_solicitacao_e_adicionar_item(client, docente_user, base_catalog, periodo_aberto):
    headers = auth_headers(client, "docente@test.com", "senha123")
    sol = _criar_solicitacao_com_item(client, headers, periodo_aberto.id, base_catalog["produto"].id)
    assert sol["status"] == "rascunho"
    assert sol["docente_id"] == docente_user.id

    r_get = client.get(f"/api/solicitacoes/{sol['id']}", headers=headers)
    assert r_get.status_code == 200
    body = r_get.json()
    assert len(body["itens"]) == 1
    assert body["itens"][0]["produto_id"] == base_catalog["produto"].id
    assert float(body["itens"][0]["quantidade_solicitada"]) == 5.0


def test_listar_solicitacoes_do_docente(client, docente_user, base_catalog, periodo_aberto):
    headers = auth_headers(client, "docente@test.com", "senha123")
    _criar_solicitacao_com_item(client, headers, periodo_aberto.id, base_catalog["produto"].id)

    r = client.get("/api/solicitacoes", headers=headers)
    assert r.status_code == 200
    itens = r.json()
    assert len(itens) >= 1
    assert all(s["docente_id"] == docente_user.id for s in itens)


def test_enviar_e_aprovar_solicitacao(client, docente_user, direcao_user, base_catalog, periodo_aberto):
    headers_doc = auth_headers(client, "docente@test.com", "senha123")
    sol = _criar_solicitacao_com_item(client, headers_doc, periodo_aberto.id, base_catalog["produto"].id)

    # docente envia
    r_env = client.put(f"/api/solicitacoes/{sol['id']}/status?status=enviada", headers=headers_doc)
    assert r_env.status_code == 200, r_env.text

    # direção aprova
    headers_dir = auth_headers(client, "direcao@test.com", "senha123")
    r_apr = client.put(f"/api/solicitacoes/{sol['id']}/status?status=aprovada", headers=headers_dir)
    assert r_apr.status_code == 200, r_apr.text

    r_get = client.get(f"/api/solicitacoes/{sol['id']}", headers=headers_dir)
    assert r_get.status_code == 200
    assert r_get.json()["status"] == "aprovada"


def test_docente_nao_pode_aprovar(client, docente_user, base_catalog, periodo_aberto):
    headers_doc = auth_headers(client, "docente@test.com", "senha123")
    sol = _criar_solicitacao_com_item(client, headers_doc, periodo_aberto.id, base_catalog["produto"].id)
    # tenta aprovar direto
    r = client.put(f"/api/solicitacoes/{sol['id']}/status?status=aprovada", headers=headers_doc)
    assert r.status_code == 403


def test_solicitacao_inexistente_404(client, admin_user):
    headers = auth_headers(client, "admin@test.com", "senha123")
    r = client.get("/api/solicitacoes/nao-existe", headers=headers)
    assert r.status_code == 404
