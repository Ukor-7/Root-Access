import asyncio
import json
import urllib.request
import urllib.error

from backend.app.ai.provider import AIProvider


class OllamaProvider(AIProvider):

    def __init__(
        self,
        model: str = "qwen3.5:latest",
        base_url: str = "http://127.0.0.1:11434",
    ):
        self.model = model
        self.base_url = base_url.rstrip("/")

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
    ) -> str:

        payload = {
            "model": model or self.model,
            "messages": [
                {
                    "role": "system",
                    "content": system_prompt,
                },
                {
                    "role": "user",
                    "content": user_prompt,
                },
            ],
            "stream": False,
            "think": False,
            "keep_alive": "30m",
            "options": {
                "temperature": 0,
                "num_ctx": 4096,
                "num_predict": 2048,
            },
        }

        def request_ollama():

            request = urllib.request.Request(
                url=f"{self.base_url}/api/chat",
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Content-Type": "application/json"
                },
                method="POST",
            )

            try:
                with urllib.request.urlopen(request, timeout=600) as response:

                    data = json.loads(
                        response.read().decode("utf-8")
                    )

            except urllib.error.HTTPError as exc:

                detail = exc.read().decode(
                    "utf-8",
                    errors="replace",
                )

                raise RuntimeError(
                    f"Ollama HTTP {exc.code}: {detail[:2000]}"
                ) from exc

            except urllib.error.URLError as exc:

                raise RuntimeError(
                    f"No fue posible conectar con Ollama: {exc.reason}"
                ) from exc

            content = data.get("message", {}).get("content", "")

            if not isinstance(content, str) or not content.strip():
                raise RuntimeError(
                    "Ollama devolvio una respuesta vacia."
                )

            return content.strip()

        return await asyncio.to_thread(request_ollama)