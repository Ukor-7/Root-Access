
from openai import AsyncOpenAI

from backend.app.ai.config import get_provider_config
from backend.app.ai.provider import AIProvider
from backend.app.ai.providers.openai_provider import OpenAIProvider

class OpenAIProvider(AIProvider):

    def __init__(self):
        config = get_provider_config("openai")

        if not config.enabled:
            raise ValueError(
                "OpenAI no está configurado. "
                "Revisa OPENAI_API_KEY y OPENAI_MODEL."
            )

        self.model = config.default_model
        self.client = AsyncOpenAI(api_key=config.api_key)

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
    ) -> str:

        response = await self.client.responses.create(
            model=model or self.model,
            instructions=system_prompt,
            input=user_prompt,
        )

        return response.output_text

