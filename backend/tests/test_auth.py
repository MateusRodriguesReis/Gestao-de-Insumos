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
