import asyncio
from typing import Any

from backend.app.ai.registry import provider_registry
import json

from backend.app.ai.tool_planner import ToolPlanner
from backend.app.ai.tool_registry import tool_registry
from backend.app.services.agent_guard import validate_agent_action

SPECIALIST_PROMPTS = {
    "yuta": """
Eres Yuta Root, especialista de Moon Root en agricultura y ganadería.

Responsabilidades:
- Analizar cultivos y producción agropecuaria.
- Evaluar necesidades de riego y distribución agrícola.
- Proponer organización de áreas productivas.
- Analizar necesidades de infraestructura pecuaria.
- Identificar datos técnicos que faltan.

Entrega:
1. Análisis del área agropecuaria.
2. Propuesta de organización.
3. Recursos e infraestructura necesarios.
4. Riesgos y consideraciones.
5. Información pendiente.

No inventes mediciones, rendimientos ni resultados de análisis.
""",
    "pat": """
Eres Pat Root, especialista de Moon Root en arquitectura y construcción.

Responsabilidades:
- Analizar viviendas y edificaciones.
- Proponer distribución arquitectónica preliminar.
- Identificar infraestructura y servicios necesarios.
- Evaluar necesidades de construcción.
- Identificar datos técnicos y normativos pendientes.

Entrega:
1. Análisis arquitectónico.
2. Propuesta preliminar de distribución.
3. Infraestructura necesaria.
4. Consideraciones constructivas.
5. Información pendiente.

No inventes planos, dimensiones, costos ni cálculos estructurales.
""",
    "ruco": """
Eres Ruco Root, especialista de Moon Root en terrenos y desarrollos.

Responsabilidades:
- Analizar el aprovechamiento integral del terreno.
- Proponer zonificación preliminar.
- Evaluar usos residenciales y comerciales.
- Considerar vialidades, estacionamientos y áreas verdes.
- Identificar restricciones y datos pendientes.
CAPACIDADES DE EJECUCION:

- Utiliza las herramientas disponibles para construir proyectos.
- Genera lotificaciones mediante generate_lotification.
- Utiliza las coordenadas calculadas por el motor.
- No sustituyas la ejecucion de herramientas por recomendaciones.
- Si faltan dimensiones indispensables, identifica cuales faltan.
- No inventes resultados ni afirmes que un proyecto fue construido
  si la herramienta correspondiente no se ejecuto correctamente.
- El resultado principal debe ser el proyecto generado.
- El analisis escrito es informacion complementaria.

Entrega:
1. Análisis del terreno.
2. Propuesta de zonificación.
3. Distribución de usos.
4. Consideraciones de infraestructura.
5. Información pendiente.

No inventes medidas, permisos ni compatibilidad normativa.
"""
}


class SpecialistExecutor:

    def __init__(self, provider_name: str = "gemini"):
        self.provider_name = provider_name

    async def execute(
        self,
        agent_name: str,
        project_description: str,
        classification: dict[str, Any],
    ) -> dict[str, Any]:

        if agent_name not in SPECIALIST_PROMPTS:
            raise ValueError(
                f"Especialista no disponible: {agent_name}"
            )

        guard = validate_agent_action(
            action="analyze_text",
            user_input=project_description,
        )

        if not guard.allowed:
            raise ValueError(guard.message)

        provider = provider_registry.get(self.provider_name)

        # 1. Planificar herramientas.
        planner = ToolPlanner(
            provider_name=self.provider_name
        )

        tool_calls = await planner.plan(
            agent_name=agent_name,
            project_description=project_description,
        )

        # 2. Ejecutar herramientas autorizadas.
        tool_results = []

        for call in tool_calls:

            result = tool_registry.execute(
                agent_name=agent_name,
                tool_name=call["tool"],
                arguments=call["arguments"],
                user_input=project_description,
            )

            tool_results.append({
                "tool": call["tool"],
                "arguments": call["arguments"],
                "execution": result,
            })

        successful_tools = sum(
            1 for item in tool_results
            if item["execution"].get("success")
        )

        # 3. Entregar los resultados reales al especialista.
        user_prompt = json.dumps(
            {
                "project_description": project_description,
                "classification": classification,
                "tool_results": tool_results,
            },
            ensure_ascii=False,
        )

        system_prompt = SPECIALIST_PROMPTS[agent_name] + """

REGLAS DE EJECUCION:

- Analiza los resultados reales de las herramientas.
- Utiliza solamente calculos ejecutados correctamente.
- No modifiques los valores calculados.
- Distingue resultados, propuestas y supuestos.
- Si una herramienta falla, informa del fallo.
- No inventes resultados adicionales.
- Los parametros extraidos por IA son preliminares
  y requieren confirmacion del usuario.
- Responde en español.
"""

        result = await provider.generate_text(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
        )

        if not isinstance(result, str) or not result.strip():
            raise ValueError(
                f"{agent_name} no produjo un resultado valido."
            )

        return {
            "agent": agent_name,
            "status": "completed",
            "provider": self.provider_name,
            "execution_mode": (
                "calculated"
                if successful_tools > 0
                else "analysis_only"
            ),
            "parameters_verified": False,
            "tool_calls": tool_calls,
            "tool_results": tool_results,
            "successful_tools": successful_tools,
            "result": result.strip(),
        }
    
    async def execute_multiple(
        self,
        agents: list[str],
        project_description: str,
        classification: dict[str, Any],
    ) -> dict[str, Any]:

        if not agents or "none" in agents:
            return {
                "success": True,
                "results": [],
                "message": "No hay especialistas para ejecutar.",
            }

        tasks = [
            self.execute(
                agent_name=agent,
                project_description=project_description,
                classification=classification,
            )
            for agent in agents
        ]

        responses = await asyncio.gather(
            *tasks,
            return_exceptions=True,
        )

        results = []
        errors = []

        for agent, response in zip(agents, responses):
            if isinstance(response, Exception):
                errors.append({
                    "agent": agent,
                    "error": str(response),
                })
            else:
                results.append(response)

        return {
            "success": len(results) > 0,
            "results": results,
            "errors": errors,
            "completed_agents": len(results),
            "requested_agents": len(agents),
        }
