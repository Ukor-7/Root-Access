from fastapi.testclient import TestClient

import main
from backend.app.ai import registry


def test_codex_disabled_by_default(monkeypatch):
    monkeypatch.delenv("CODEX_DEMO_ENABLED", raising=False)
    fresh = registry.ProviderRegistry()
    monkeypatch.setattr(registry, "provider_registry", fresh)
    registry.initialize_providers()
    assert "codex" not in fresh.available()


def test_vision_rejects_remote_clients_when_codex_active(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "codex")
    client = TestClient(main.app)  # host "testclient": no es localhost
    r = client.post("/api/vision/analyze", files={"image": ("a.jpg", b"x", "image/jpeg")})
    assert r.status_code == 403


def test_global_request_size_limit():
    client = TestClient(main.app)
    r = client.post("/api/vision/analyze", content=b"0",
                    headers={"content-length": str(31 * 1024 * 1024), "content-type": "application/octet-stream"})
    assert r.status_code == 413


def test_agricultural_upload_is_bounded():
    client = TestClient(main.app)
    big = b"\xff" * (20 * 1024 * 1024 + 10)
    r = client.post("/api/agricultural/images/upload", files={"file": ("a.jpg", big, "image/jpeg")})
    assert r.status_code == 400
