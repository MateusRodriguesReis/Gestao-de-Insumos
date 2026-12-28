from tests.conftest import auth_headers


def test_login_sucesso(client, admin_user):
    r = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "senha123"})
    assert r.status_code == 200
    body = r.json()
    assert body["access_token"]
    assert body["usuario"]["email"] == "admin@test.com"
    assert body["usuario"]["perfil"] == "admin"


def test_login_invalido(client, admin_user):
    r = client.post("/api/auth/login", json={"email": "admin@test.com", "senha": "errada"})
    assert r.status_code == 401


def test_me_protegido_e_autenticado(client, admin_user):
    r = client.get("/api/auth/me")
    assert r.status_code in (401, 403)

    headers = auth_headers(client, "admin@test.com", "senha123")
    r2 = client.get("/api/auth/me", headers=headers)
    assert r2.status_code == 200
    assert r2.json()["email"] == "admin@test.com"


def test_reset_senha_retorna_senha_temporaria(client, admin_user, docente_user):
    headers = auth_headers(client, "admin@test.com", "senha123")
    r = client.post(f"/api/usuarios/{docente_user.id}/reset-senha", headers=headers)
    assert r.status_code == 200, r.text
    senha_temporaria = r.json()["senha_temporaria"]
    assert len(senha_temporaria) >= 12

    login = client.post(
        "/api/auth/login",
        json={"email": "docente@test.com", "senha": senha_temporaria},
    )
    assert login.status_code == 200, login.text


def test_permissoes_restritas(client, admin_user, direcao_user, coordenacao_user):
    headers_dir = auth_headers(client, "direcao@test.com", "senha123")
    r_usuarios = client.get("/api/usuarios", headers=headers_dir)
    assert r_usuarios.status_code == 403

    headers_coord = auth_headers(client, "coordenacao@test.com", "senha123")
    r_categoria = client.post(
        "/api/categorias",
        json={"nome": "Categoria proibida"},
        headers=headers_coord,
    )
    assert r_categoria.status_code == 403

    assert client.get("/api/periodos", headers=headers_dir).status_code == 200
    r_periodo_criar = client.post(
        "/api/periodos",
        json={"nome": "Período proibido", "tipo": "diaria"},
        headers=headers_dir,
    )
    assert r_periodo_criar.status_code == 403

    headers_admin = auth_headers(client, "admin@test.com", "senha123")
    assert client.get("/api/usuarios", headers=headers_admin).status_code == 200
    assert client.get("/api/periodos", headers=headers_admin).status_code == 200
