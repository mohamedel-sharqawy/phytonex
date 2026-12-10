def register(client, email, roles=("farmer",), name="Test User", password="password123"):
    """Create an account and return (auth headers, user json)."""
    r = client.post("/api/v1/auth/register", json={
        "name": name, "email": email, "password": password, "roles": list(roles),
    })
    assert r.status_code == 201, r.text
    body = r.json()
    return {"Authorization": f"Bearer {body['token']}"}, body["user"]
