
import json
import re

from dataclasses import dataclass
from typing import Any

from backend.app.ai.registry import provider_registry


AGENT_DEFINITIONS = {
    "yuta": (
        "Agricultura y ganadería: cultivos, terrenos agrícolas, "
        "riego, producción y proyectos pecuarios."
    ),
    "pat": (
        "Arquitectura y construcción: viviendas, edificios, "
        "planos, distribución arquitectónica y obras."
    ),
    "ruco": (
        "Terrenos y desarrollos: uso de suelo, lotificaciones, "
        "desarrollos residenciales y comerciales, locales, "
        "restaurantes, estacionamientos, patios y piscinas."
    ),
}

QUES_ROOT_PROMPT = """
Eres Ques Root, el coordinador principal de Moon Root.

Tu responsabilidad es comprender el proyecto del usuario y decidir
qué especialistas deben participar.

ESPECIALISTAS:

- yuta: agricultura y ganadería.
- pat: arquitectura y construcción.
- ruco: terrenos, desarrollos residenciales y comerciales.

REGLAS:

1. Puedes asignar uno o varios agentes.
2. Si el proyecto involucra varias disciplinas, asigna todos los
   especialistas necesarios.
3. No inventes datos que el usuario no haya proporcionado.
4. Si falta información esencial, solicita una aclaración.
5. No confundas una consulta general con una solicitud de ejecución.
6. No afirmes que un agente realizó cálculos, planos o acciones
   que todavía no se han ejecutado.
7. Si la solicitud no corresponde a las especialidades disponibles,
   utiliza el agente "none" y explica la razón.
8. Conserva el idioma del usuario.

RESPONDE EXCLUSIVAMENTE CON JSON VÁLIDO.
No utilices bloques Markdown ni texto fuera del JSON.

ESTRUCTURA OBLIGATORIA:

{
    "agents": ["ruco"],
    "project_type": "desarrollo_inmobiliario",
    "intent": "planificar_terreno",
    "summary": "Descripción breve de la solicitud",
    "required_inputs": [],
    "needs_clarification": false,
    "clarification_question": null,
    "confidence": 0.90
}
"""


@dataclass
class QuesRootResult:
    agents: list[str]
    project_type: str
    intent: str
    summary: str
    required_inputs: list[str]
    needs_clarification: bool
    clarification_question: str | None
    confidence: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "agents": self.agents,
            "project_type": self.project_type,
            "intent": self.intent,
            "summary": self.summary,
            "required_inputs": self.required_inputs,
            "needs_clarification": self.needs_clarification,
            "clarification_question": self.clarification_question,
            "confidence": self.confidence,
        }


class QuesRoot:

    def __init__(self, provider_name: str = "gemini"):
        self.provider_name = provider_name

    async def classify(self, user_message: str) -> dict[str, Any]:

        if not isinstance(user_message, str) or not user_message.strip():
            raise ValueError("La solicitud del usuario está vacía.")

        provider = provider_registry.get(self.provider_name)

        response = await provider.generate_text(
            system_prompt=QUES_ROOT_PROMPT,
            user_prompt=user_message.strip(),
        )

        result = self._parse_response(response)

        return result.to_dict()

    def _parse_response(self, response: str) -> QuesRootResult:

        if not isinstance(response, str) or not response.strip():
            raise ValueError("Ques Root recibió una respuesta vacía.")

        cleaned = response.strip()

        cleaned = re.sub(
            r"^```(?:json)?\s*|\s*```$",
            "",
            cleaned,
            flags=re.IGNORECASE,
        ).strip()

        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError as error:
            raise ValueError(
                "Ques Root recibió una respuesta JSON inválida."
            ) from error

        if not isinstance(data, dict):
            raise ValueError("La respuesta de Ques Root no es un objeto JSON.")

        agents = data.get("agents")

        if not isinstance(agents, list) or not agents:
            raise ValueError("Ques Root no especificó agentes.")

        agents = list(dict.fromkeys(agents))

        allowed_agents = set(AGENT_DEFINITIONS) | {"none"}

        if any(agent not in allowed_agents for agent in agents):
            raise ValueError("Ques Root seleccionó un agente desconocido.")

        if "none" in agents and len(agents) > 1:
            raise ValueError("El agente none no puede combinarse con otros.")

        required_inputs = data.get("required_inputs", [])

        if not isinstance(required_inputs, list):
            raise ValueError("required_inputs debe ser una lista.")

        if not all(isinstance(item, str) for item in required_inputs):
            raise ValueError("Los datos requeridos deben ser textos.")

        needs_clarification = data.get("needs_clarification", False)

        if not isinstance(needs_clarification, bool):
            raise ValueError("needs_clarification debe ser booleano.")

        clarification_question = data.get("clarification_question")

        if needs_clarification and not clarification_question:
            raise ValueError(
                "Se requiere una pregunta cuando falta información."
            )

        confidence = data.get("confidence", 0.0)

        if isinstance(confidence, bool) or not isinstance(confidence, (int, float)):
            raise ValueError("La confianza debe ser numérica.")

        if not 0 <= confidence <= 1:
            raise ValueError("La confianza debe estar entre 0 y 1.")

        return QuesRootResult(
            agents=agents,
            project_type=str(data.get("project_type", "sin_clasificar")),
            intent=str(data.get("intent", "analizar_solicitud")),
            summary=str(data.get("summary", "")),
            required_inputs=required_inputs,
            needs_clarification=needs_clarification,
            clarification_question=clarification_question,
            confidence=float(confidence),
        )
