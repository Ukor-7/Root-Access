import logging
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.app.schemas.geometry import GeometryRequest
from backend.app.services.geometry_engine import calculate_geometry
from backend.app.services.material_calculator import calculate_fence_materials
from backend.app.services.agent_guard import validate_agent_action
from backend.app.schemas.lotification import LotificationRequest
from backend.app.services.lotification_engine import generate_lotification
from backend.app.schemas.scene import SceneRequest
from backend.app.services.scene_engine import generate_scene
from backend.app.services.scene_layout import optimize_scene_layout
from backend.app.services.site_context import (
    current_site,
    confirmed_obstacles,
)

logger = logging.getLogger(__name__)


class FenceToolRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )

    length: float = Field(gt=0, le=1000000)
    width: float = Field(gt=0, le=1000000)
    fence_height: float = Field(gt=0, le=100)
    post_spacing: float = Field(ge=0.01, le=100)
    material_type: Literal["mesh", "wood", "stone"]


class GeometryToolRequest(GeometryRequest):

    model_config = ConfigDict(
        extra="forbid",
        allow_inf_nan=False,
    )


class ToolRegistry:

    def __init__(self):

        self._tools = {
            "generate_scene": {
    "description": (
        "Genera una propuesta visual conceptual 2D y 3D "
        "de un terreno con casas, edificios, cocheras, "
        "piscinas, jardines, caminos, cultivos, "
        "invernaderos y corrales. "
        "Las coordenadas y dimensiones estan en metros. "
        "La posicion representa el centro del objeto. "
        "El origen esta en la esquina superior izquierda. "
        "Los objetos deben quedar dentro del terreno "
        "y no deben superponerse."
    ),
    "schema": SceneRequest,
    "handler": self._generate_scene,
    "agents": {"yuta", "pat", "ruco"},
},
            "calculate_geometry": {
                "description": (
                    "Calcula area, perimetro y lados "
                    "de un terreno rectangular o irregular."
                ),
                "schema": GeometryToolRequest,
                "handler": self._calculate_geometry,
                "agents": {"yuta", "pat", "ruco"},
            },
            "calculate_fence_materials": {
                "description": (
                    "Calcula postes y materiales necesarios "
                    "para cercar un terreno rectangular."
                ),
                "schema": FenceToolRequest,
                "handler": self._calculate_fence_materials,
                "agents": {"yuta", "pat", "ruco"},
            },
            "generate_lotification": {
    "description": (
        "Genera una distribucion residencial de lotes "
        "con vialidad central, coordenadas individuales, "
        "superficies y areas disponibles. "
        "Todas las dimensiones se expresan en metros. "
        "Requiere dimensiones del terreno, frente y "
        "profundidad de los lotes y ancho de vialidad."
    ),
    "schema": LotificationRequest,
    "handler": self._generate_lotification,
    "agents": {"ruco"},
},
        }

    def available(self, agent_name: str) -> list[dict]:

        return [
            {
                "name": name,
                "description": tool["description"],
                "parameters": tool["schema"].model_json_schema(),
            }
            for name, tool in self._tools.items()
            if agent_name in tool["agents"]
        ]

    def execute(
        self,
        agent_name: str,
        tool_name: str,
        arguments: dict[str, Any],
        user_input: str | None = None,
    ) -> dict[str, Any]:

        tool = self._tools.get(tool_name)

        if tool is None:
            return {
                "success": False,
                "error": "Herramienta no registrada.",
            }

        if agent_name not in tool["agents"]:
            return {
                "success": False,
                "error": "Especialista no autorizado.",
            }

        guard = validate_agent_action(
            action=tool_name,
            user_input=user_input,
        )

        if not guard.allowed:
            return {
                "success": False,
                "requires_approval": guard.requires_approval,
                "error": guard.message,
            }

        try:
            validated = tool["schema"].model_validate(arguments)

            result = tool["handler"](validated)

            return {
                "success": True,
                "agent": agent_name,
                "tool": tool_name,
                "execution_mode": "deterministic",
                "result": result,
            }

        except ValueError:
            return {
                "success": False,
                "tool": tool_name,
                "error": "Parametros invalidos para la herramienta.",
            }

        except Exception:
            logger.exception("Error ejecutando herramienta %s", tool_name)

            return {
                "success": False,
                "tool": tool_name,
                "error": "Error interno de la herramienta.",
            }

    @staticmethod
    def _calculate_geometry(request: GeometryToolRequest):

        return calculate_geometry(request).model_dump()

    @staticmethod
    def _calculate_fence_materials(request: FenceToolRequest):

        return calculate_fence_materials(
            **request.model_dump()
        )

    @staticmethod
    def _generate_lotification(request: LotificationRequest):
        return generate_lotification(request)

    @staticmethod
    def _generate_scene(request: SceneRequest):

        optimized = optimize_scene_layout(request)

        scene = generate_scene(optimized)

        adjustments = []

        for original, corrected in zip(
            request.objects,
            optimized.objects,
        ):

            if original.position != corrected.position:

                adjustments.append({
                    "object_id": original.id,
                    "name": original.name,
                    "original_position": (
                        original.position.model_dump()
                    ),
                    "corrected_position": (
                        corrected.position.model_dump()
                    ),
                })

        scene["layout_optimized"] = bool(adjustments)
        scene["layout_adjustments"] = adjustments

        # Elementos existentes del terreno (no son construcciones nuevas
        # ni se contabilizan como materiales).
        obstacles = confirmed_obstacles(current_site.get())
        scene["existing_obstacles"] = obstacles

        if obstacles:
            scene["warnings"].append(
                "Moon Smart Layout respeto "
                f"{len(obstacles)} elemento(s) existente(s) confirmados."
            )

        if adjustments:

            scene["warnings"].append(
                "Moon Smart Layout ajusto posiciones "
                "conceptuales para evitar colisiones "
                "y respetar los limites del terreno. "
                "Confirma las nuevas ubicaciones."
            )

        return scene
    
    
tool_registry = ToolRegistry()
