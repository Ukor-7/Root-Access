import os

from backend.app.ai.provider import AIProvider
from backend.app.ai.config import get_provider_config


class ProviderRegistry:

    def __init__(self):
        self._providers: dict[str, AIProvider] = {}

    def register(self, name: str, provider: AIProvider):
        self._providers[name.lower()] = provider

    def get(self, name: str) -> AIProvider:
        provider = self._providers.get(name.lower())

        if provider is None:
            raise ValueError(
                f"Proveedor de IA no registrado: {name}"
            )

        return provider

    def available(self) -> list[str]:
        return list(self._providers.keys())


provider_registry = ProviderRegistry()


def initialize_providers():
    from backend.app.ai.providers.openai_provider import OpenAIProvider
    from backend.app.ai.providers.gemini_provider import GeminiProvider
    from backend.app.ai.providers.ollama_provider import OllamaProvider

    providers = {
        "openai": OpenAIProvider,
        "gemini": GeminiProvider,
    }

    for name, provider_class in providers.items():
        try:
            provider_registry.register(name, provider_class())
            print(
                f"[MOON ROOT] {name.upper()} registrado correctamente."
            )

        except ValueError as error:
            print(
                f"[MOON ROOT] {name.upper()} no configurado: {error}"
            )

    config = get_provider_config("ollama")

    if config.enabled:
        provider_registry.register(
            "ollama",
            OllamaProvider(
                model=config.default_model,
                base_url=os.getenv(
                    "OLLAMA_BASE_URL",
                    "http://127.0.0.1:11434"
                ),
            ),
        )

        print("[MOON ROOT] OLLAMA registrado correctamente.")

    # Codex CLI: experimental, solo demo local, desactivado por defecto.
    if os.getenv("CODEX_DEMO_ENABLED", "false").lower() == "true":
        from backend.app.ai.providers.codex_provider import CodexProvider

        try:
            provider_registry.register("codex", CodexProvider())
            print(
                "[MOON ROOT] CODEX (demo local experimental) registrado."
            )
        except ValueError as error:
            print(f"[MOON ROOT] CODEX no disponible: {error}")