import json
from datetime import datetime, timezone
from uuid import uuid4

from backend.app.services.material_engine import moon_material_engine


class ProjectBuilder:

    SUPPORTED_TOOLS = {
        "calculate_geometry",
        "calculate_fence_materials",
        "generate_lotification",
        "generate_scene",
    }

    def build(self, description, classification, execution):

        project = {
            "id": str(uuid4()),
            "name": "Moon Root Project",
            "description": description,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "pending_input",
            "project_type": classification.get("project_type"),
            "parameters_verified": False,
            "agents": [],
            "geometry": None,
            "lotification": None,
            "fence": None,
            "scene": None,
            "warnings": [],
            "deliverables": [],
            "missing_inputs": classification.get(
                "required_inputs", []
            ),
        }

        collected = {}

        for agent in execution.get("results", []):

            project["agents"].append(agent.get("agent"))

            for item in agent.get("tool_results", []):

                tool = item.get("tool")
                result = item.get("execution", {})

                if tool not in self.SUPPORTED_TOOLS:
                    continue

                if not result.get("success"):

                    project["warnings"].append(
                        f"No se pudo ejecutar {tool}."
                    )

                    continue

                arguments = item.get("arguments", {})
                data = result.get("result")

                if not isinstance(data, dict):
                    continue

                signature = json.dumps(
                    arguments,
                    sort_keys=True,
                )

                collected.setdefault(tool, {})

                collected[tool][signature] = {
                    "parameters": arguments,
                    "data": data,
                }

        mapping = {
            "calculate_geometry": "geometry",
            "calculate_fence_materials": "fence",
            "generate_lotification": "lotification",
            "generate_scene": "scene",
        }

        conflicts = False

        for tool, candidates in collected.items():

            if len(candidates) > 1:

                conflicts = True

                project["warnings"].append(
                    f"Existen parametros contradictorios en {tool}."
                )

                continue

            project[mapping[tool]] = next(
                iter(candidates.values())
            )

        if project["lotification"]:

            project["name"] = "Desarrollo residencial"

            project["deliverables"].append(
                "lotification_data"
            )

        if project["geometry"]:

            project["deliverables"].append(
                "geometry_data"
            )

        if project["fence"]:

            project["deliverables"].append(
                "material_quantities"
            )

            if not project["lotification"]:

                project["name"] = "Cercado perimetral"

        if project["scene"]:

            scene_data = project["scene"]["data"]

            project["name"] = scene_data.get(
                "terrain", {}
            ).get(
                "name", "Proyecto conceptual"
            )

            project["deliverables"].extend([
                "scene_2d",
                "scene_3d",
            ])

            project["warnings"].extend(
                scene_data.get("warnings", [])
            )

        dimensions = []

        for key in ("geometry", "fence", "lotification"):

            component = project[key]

            if component:

                params = component["parameters"]

                if "length" in params and "width" in params:

                    dimensions.append((
                        params["length"],
                        params["width"],
                    ))

        if project["scene"]:

            terrain = project["scene"]["data"]["terrain"]

            dimensions.append((
                terrain["depth"],
                terrain["width"],
            ))

        if len(set(dimensions)) > 1:

            conflicts = True

            project["warnings"].append(
                "Las dimensiones de los componentes no coinciden."
            )

        if execution.get("errors"):

            project["warnings"].append(
                "Uno o varios especialistas no completaron su trabajo."
            )

        if conflicts or classification.get("needs_clarification"):

            project["status"] = "pending_input"

        elif project["deliverables"]:

            project["status"] = "partial"

        elif execution.get("errors"):

            project["status"] = "failed"

        project["warnings"].append(
            "Proyecto preliminar sin certificacion constructiva "
            "ni validacion normativa."
        )

        # Moon Material Engine: determinista, sin solicitudes de IA.
        fence_agent = next(
            (
                agent.get("agent")
                for agent in execution.get("results", [])
                for item in agent.get("tool_results", [])
                if item.get("tool") == "calculate_fence_materials"
            ),
            None,
        )

        try:
            project.update(
                moon_material_engine.build(
                    project, description, fence_agent
                )
            )
        except Exception:
            project.update({
                "materials": [],
                "material_summary": None,
                "material_warnings": [
                    "No fue posible calcular la lista de materiales."
                ],
                "missing_material_inputs": [],
            })

        if project["materials"] and "material_list" not in project[
            "deliverables"
        ]:
            project["deliverables"].append("material_list")

        return project


project_builder = ProjectBuilder()