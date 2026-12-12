
from abc import ABC, abstractmethod


class AIProvider(ABC):

    @abstractmethod
    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
    ) -> str:
        """Genera una respuesta mediante un proveedor de IA."""
        raise NotImplementedError
