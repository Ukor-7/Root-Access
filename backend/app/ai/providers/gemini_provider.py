
import asyncio

from google import genai

from backend.app.ai.config import get_provider_config
from backend.app.ai.provider import AIProvider


class GeminiProvider(AIProvider):

    def __init__(self):
        config = get_provider_config("gemini")

        if not config.enabled:
            raise ValueError(
                "Gemini no está configurado. "
                "Revisa GEMINI_API_KEY y GEMINI_MODEL."
            )

        self.model = config.default_model
        self.client = genai.Client(api_key=config.api_key)

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
    ) -> str:

        def generate():
            response = self.client.interactions.create(
                model=model or self.model,
                system_instruction=system_prompt,
                input=user_prompt,
            )
            return response.output_text

        return await asyncio.to_thread(generate)
