from datetime import date

from tests.conftest import auth_headers


def _fluxo_aprovado(client, docente_user, base_catalog, periodo_aberto):
    headers_doc = auth_headers(client, "docente@test.com", "senha123")
    hoje = date.today()
    r = client.post(
        "/api/solicitacoes",
        json={"mes": hoje.month, "ano": hoje.year, "periodo_id": periodo_aberto.id},
        headers=headers_doc,
    )
    assert r.status_code == 201
    sol = r.json()

    r_item = client.post(
        f"/api/solicitacoes/{sol['id']}/itens",
        json={"produto_id": base_catalog["produto"].id, "quantidade_solicitada": 3},
        headers=headers_doc,
    )
    assert r_item.status_code == 201

    r_env = client.put(f"/api/solicitacoes/{sol['id']}/status?status=enviada", headers=headers_doc)
    assert r_env.status_code == 200

    headers_dir = auth_headers(client, "direcao@test.com", "senha123")
    r_apr = client.put(f"/api/solicitacoes/{sol['id']}/status?status=aprovada", headers=headers_dir)
    assert r_apr.status_code == 200
    return sol, headers_dir


def test_consolidado_periodo(client, docente_user, direcao_user, base_catalog, periodo_aberto):
    _fluxo_aprovado(client, docente_user, base_catalog, periodo_aberto)
    headers_dir = auth_headers(client, "direcao@test.com", "senha123")

    r = client.get(f"/api/periodos/{periodo_aberto.id}/consolidado", headers=headers_dir)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["periodo"]["id"] == periodo_aberto.id
    assert len(body["itens"]) >= 1
    nomes = [i["produto_nome"] for i in body["itens"]]
    assert "Arroz" in nomes
    # item aprovado deve gerar necessidade de compra
    arroz = next(i for i in body["itens"] if i["produto_nome"] == "Arroz")
    assert float(arroz["quantidade_comprar"]) == 3.0
    assert body["pode_enviar"] is True


def test_enviar_fornecedores_periodo(client, docente_user, direcao_user, fornecedor_user, base_catalog, periodo_aberto):
    _, headers_dir = _fluxo_aprovado(client, docente_user, base_catalog, periodo_aberto)
    _, forn = fornecedor_user

    r = client.post(
        f"/api/periodos/{periodo_aberto.id}/enviar-fornecedores",
        json={"fornecedor_ids": [forn.id]},
        headers=headers_dir,
    )
    assert r.status_code == 200, r.text
    envios = r.json()
    assert len(envios) == 1
    assert envios[0]["fornecedor_id"] == forn.id
    assert envios[0]["status"] == "enviada"
    assert len(envios[0]["itens"]) >= 1


def test_enviar_fornecedores_exige_fornecedor(client, docente_user, direcao_user, base_catalog, periodo_aberto):
    _fluxo_aprovado(client, docente_user, base_catalog, periodo_aberto)
    headers_dir = auth_headers(client, "direcao@test.com", "senha123")

    r = client.post(
        f"/api/periodos/{periodo_aberto.id}/enviar-fornecedores",
        json={"fornecedor_ids": []},
        headers=headers_dir,
    )
    assert r.status_code == 422
