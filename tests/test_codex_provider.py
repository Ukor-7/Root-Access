import json
import subprocess

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.ai.providers import codex_provider
from backend.app.ai.providers.codex_provider import CodexProvider
from backend.app.api import ai as ai_api


def _provider(monkeypatch):
    monkeypatch.setattr(
        codex_provider, "_resolve_codex_binary", lambda: "codex.exe"
    )
    return CodexProvider()


def test_command_is_isolated(monkeypatch):
    command = _provider(monkeypatch)._build_command("W", "O", None)
    assert command[command.index("--sandbox") + 1] == "read-only"
    assert command[command.index("--cd") + 1] == "W"
    assert "--ignore-user-config" in command
    assert "--ephemeral" in command
    assert "shell_tool" in command
    assert command[-1] == "-"


def test_tool_usage_is_rejected():
    event = {"type": "item.started", "item": {"type": "command_execution"}}
    with pytest.raises(RuntimeError):
        CodexProvider._verify_isolation(json.dumps(event))

    ok = {"type": "item.completed", "item": {"type": "agent_message"}}
    CodexProvider._verify_isolation(json.dumps(ok))


def test_json_validation():
    assert json.loads(CodexProvider._extract_json('```json\n{"a": 1}\n```'))
    with pytest.raises(ValueError):
        CodexProvider._extract_json("sin json")


def test_timeout(monkeypatch):
    provider = _provider(monkeypatch)

    def fake_run(*args, **kwargs):
        assert kwargs["shell"] is False
        raise subprocess.TimeoutExpired("codex", 1)

    monkeypatch.setattr(codex_provider.subprocess, "run", fake_run)
    with pytest.raises(RuntimeError, match="tiempo limite"):
        provider._run("prompt", None)


def test_secrets_not_forwarded(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "x")
    assert "GEMINI_API_KEY" not in codex_provider._safe_environment()


def test_codex_rejects_non_local_clients(monkeypatch):
    monkeypatch.setattr(ai_api, "AI_PROVIDER", "codex")
    app = FastAPI()
    app.include_router(ai_api.router)
    client = TestClient(app)  # host "testclient": no es localhost
    response = client.post(
        "/api/ai/execute-project", json={"message": "casa de 10 x 8"}
    )
    assert response.status_code == 403


class _FakeProvider:
    def __init__(self, response):
        self.response = response

    async def generate_text(self, system_prompt, user_prompt, model=None):
        assert "No inventes medidas" in system_prompt
        return self.response


def _client(monkeypatch, response, provider="codex"):
    from backend.app.ai.registry import provider_registry
    monkeypatch.setattr(ai_api, "AI_PROVIDER", provider)
    monkeypatch.setattr(provider_registry, "get", lambda name: _FakeProvider(response))
    app = FastAPI()
    app.include_router(ai_api.router)
    return TestClient(app, client=("127.0.0.1", 5000))


def test_improve_prompt_valid(monkeypatch):
    response = json.dumps({
        "improved_request": "Quiero una casa en un terreno de 20 x 30 metros.",
        "dimensions": ["20 x 30 m"], "elements": ["casa"],
        "needs": [], "missing_information": ["Medidas de la casa"],
    })
    r = _client(monkeypatch, response).post(
        "/api/ai/improve-prompt", json={"message": "kiero una casa 20x30"})
    assert r.status_code == 200
    assert r.json()["ai_requests"] == 1
    assert r.json()["suggestion"]["missing_information"]


def test_improve_prompt_invalid_json(monkeypatch):
    r = _client(monkeypatch, "no es json").post(
        "/api/ai/improve-prompt", json={"message": "kiero una casa 20x30"})
    assert r.status_code == 502
