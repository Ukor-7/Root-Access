import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class ProviderConfig:
    name: str
    api_key: str | None
    default_model: str | None
    enabled: bool


def get_provider_config(name: str) -> ProviderConfig:
    prefix = name.upper()

    api_key = os.getenv(f"{prefix}_API_KEY")
    model = os.getenv(f"{prefix}_MODEL")

    if name.lower() == "ollama":
        enabled = bool(model)
    else:
        enabled = bool(api_key and model)

    return ProviderConfig(
        name=name,
        api_key=api_key,
        default_model=model,
        enabled=enabled,
    )